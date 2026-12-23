import { neon } from '@neondatabase/serverless';

const api = process.env.KREYA_TEST_API_URL ?? 'http://127.0.0.1:8085';
const sql = neon(process.env.DATABASE_URL);
const adminEmail = 'kreya-content-admin-test@example.com';
const stamp = Date.now();
const userIds = [];
let productId;
let courseId;

async function call(path, options = {}, expectedStatus) {
  const response = await fetch(`${api}${path}`, options);
  const data = await response.json().catch(() => null);
  if (expectedStatus) {
    if (response.status !== expectedStatus) throw new Error(`${path}: ${response.status}, attendu ${expectedStatus} ${JSON.stringify(data)}`);
    return data;
  }
  if (!response.ok) throw new Error(`${path}: ${response.status} ${JSON.stringify(data)}`);
  return data;
}

async function register(email, role) {
  const session = await call('/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: `Content Test ${role}`, email, password: 'Kreya-test-2026', role }),
  });
  userIds.push(session.user.id);
  if (email === adminEmail) await sql`UPDATE users SET role = 'admin' WHERE id = ${session.user.id}`;
  return { id: session.user.id, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.accessToken}` } };
}

try {
  await sql`DELETE FROM users WHERE email = ${adminEmail}`;
  const admin = await register(adminEmail, 'client');
  const creator = await register(`content-creator-${stamp}@example.com`, 'creator');
  const stranger = await register(`content-stranger-${stamp}@example.com`, 'client');

  const product = await call('/v1/products', {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({
      title: `Produit Admin ${stamp}`,
      description: 'Produit temporaire pour tester le contrôle admin.',
      category: 'business',
      price: 5000,
      isFree: false,
      coverUri: null,
      attachment: null,
    }),
  });
  productId = product.product.id;

  const course = await call('/v1/courses', {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({ title: `Formation Admin ${stamp}`, description: 'Formation temporaire pour tester le contrôle admin.', price: 7000 }),
  });
  courseId = course.course.id;

  await call('/v1/admin/creators', { headers: stranger.headers }, 403);

  const creators = await call('/v1/admin/creators', { headers: admin.headers });
  if (!creators.creators.some((item) => item.id === creator.id)) throw new Error('Créateur absent admin.');
  const verified = await call(`/v1/admin/creators/${creator.id}`, { method: 'PATCH', headers: admin.headers, body: JSON.stringify({ action: 'verify' }) });
  if (!verified.creator.verified) throw new Error('Vérification créateur échouée.');
  const detail = await call(`/v1/admin/creators/${creator.id}`, { headers: admin.headers });
  if (!detail.detail?.creator || detail.detail.creator.id !== creator.id) throw new Error('Détail créateur absent admin.');
  const suspended = await call(`/v1/admin/creators/${creator.id}`, { method: 'PATCH', headers: admin.headers, body: JSON.stringify({ action: 'suspend' }) });
  if (suspended.creator.status !== 'suspended') throw new Error('Suspension créateur échouée.');
  const reactivated = await call(`/v1/admin/creators/${creator.id}`, { method: 'PATCH', headers: admin.headers, body: JSON.stringify({ action: 'reactivate' }) });
  if (reactivated.creator.status !== 'active') throw new Error('Réactivation créateur échouée.');

  const products = await call('/v1/admin/products', { headers: admin.headers });
  if (!products.products.some((item) => item.id === productId)) throw new Error('Produit absent admin.');
  await call(`/v1/admin/products/${productId}`, { method: 'PATCH', headers: admin.headers, body: JSON.stringify({ action: 'publish' }) }, 400);
  await sql`
    UPDATE products
    SET attachment = ${JSON.stringify({
      name: 'admin-test.pdf',
      uri: `r2://users/${creator.id}/product_file/${stamp}.pdf`,
      storageKey: `users/${creator.id}/product_file/${stamp}.pdf`,
      mimeType: 'application/pdf',
      size: 1024,
    })}::jsonb
    WHERE id = ${productId}
  `;
  const publishedProduct = await call(`/v1/admin/products/${productId}`, { method: 'PATCH', headers: admin.headers, body: JSON.stringify({ action: 'publish' }) });
  if (publishedProduct.product.status !== 'published') throw new Error('Publication produit échouée.');
  const archivedProduct = await call(`/v1/admin/products/${productId}`, { method: 'PATCH', headers: admin.headers, body: JSON.stringify({ action: 'archive' }) });
  if (archivedProduct.product.status !== 'archived') throw new Error('Archivage produit échoué.');

  const courses = await call('/v1/admin/courses', { headers: admin.headers });
  if (!courses.courses.some((item) => item.id === courseId)) throw new Error('Formation absente admin.');
  await call(`/v1/admin/courses/${courseId}`, { method: 'PATCH', headers: admin.headers, body: JSON.stringify({ action: 'publish' }) }, 400);
  await sql`WITH module AS (INSERT INTO course_modules (course_id, title, position) VALUES (${courseId}, 'Module', 0) RETURNING id) INSERT INTO course_lessons (module_id, title, position) SELECT id, 'Leçon', 0 FROM module`;
  const publishedCourse = await call(`/v1/admin/courses/${courseId}`, { method: 'PATCH', headers: admin.headers, body: JSON.stringify({ action: 'publish' }) });
  if (publishedCourse.course.status !== 'published') throw new Error('Publication formation échouée.');
  const archivedCourse = await call(`/v1/admin/courses/${courseId}`, { method: 'PATCH', headers: admin.headers, body: JSON.stringify({ action: 'archive' }) });
  if (archivedCourse.course.status !== 'archived') throw new Error('Archivage formation échoué.');

  process.stdout.write('Admin content : creators, products, courses et actions validés.\n');
} finally {
  if (productId) await sql`DELETE FROM products WHERE id = ${productId}`;
  if (courseId) await sql`DELETE FROM courses WHERE id = ${courseId}`;
  if (userIds.length) {
    await sql`DELETE FROM wallet_entries WHERE user_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM withdrawals WHERE user_id = ANY(${userIds}::uuid[]) OR creator_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM creator_wallets WHERE creator_id = ANY(${userIds}::uuid[])`;
  }
  for (const id of userIds.reverse()) await sql`DELETE FROM users WHERE id = ${id}`;
}
