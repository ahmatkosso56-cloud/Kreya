import { neon } from '@neondatabase/serverless';

const api = process.env.KREYA_TEST_API_URL ?? 'http://127.0.0.1:8085';
const sql = neon(process.env.DATABASE_URL);
const adminEmail = 'kreya-users-reports-admin-test@example.com';
const stamp = Date.now();
const userIds = [];
let productId;
let reportId;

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
    body: JSON.stringify({ name: `Admin Test ${role}`, email, password: 'Kreya-test-2026', role }),
  });
  userIds.push(session.user.id);
  if (email === adminEmail) await sql`UPDATE users SET role = 'admin' WHERE id = ${session.user.id}`;
  return { id: session.user.id, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.accessToken}` } };
}

try {
  await sql`DELETE FROM users WHERE email = ${adminEmail}`;
  const admin = await register(adminEmail, 'client');
  const creator = await register(`users-reports-creator-${stamp}@example.com`, 'creator');
  const client = await register(`users-reports-client-${stamp}@example.com`, 'client');

  const product = await call('/v1/products', {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({
      title: `Produit signalé ${stamp}`,
      description: 'Produit temporaire pour tester les signalements admin.',
      category: 'business',
      price: 4500,
      isFree: false,
      coverUri: null,
      attachment: null,
    }),
  });
  productId = product.product.id;

  await call('/v1/admin/users', { headers: client.headers }, 403);
  const users = await call('/v1/admin/users', { headers: admin.headers });
  if (!users.users.some((item) => item.id === creator.id)) throw new Error('Utilisateur créateur absent admin.');
  if (!users.users.some((item) => item.id === client.id)) throw new Error('Utilisateur client absent admin.');

  const suspended = await call(`/v1/admin/users/${client.id}`, { method: 'PATCH', headers: admin.headers, body: JSON.stringify({ action: 'suspend' }) });
  if (suspended.user.status !== 'suspended') throw new Error('Suspension utilisateur échouée.');
  const reactivated = await call(`/v1/admin/users/${client.id}`, { method: 'PATCH', headers: admin.headers, body: JSON.stringify({ action: 'reactivate' }) });
  if (reactivated.user.status !== 'active') throw new Error('Réactivation utilisateur échouée.');
  // La suspension a fermé les sessions : il faut se reconnecter.
  await call('/v1/library', { headers: client.headers }, 401);
  const login = await call('/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `users-reports-client-${stamp}@example.com`, password: 'Kreya-test-2026' }) });
  client.headers.Authorization = `Bearer ${login.accessToken}`;
  await call(`/v1/admin/users/${admin.id}`, { method: 'PATCH', headers: admin.headers, body: JSON.stringify({ action: 'suspend' }) }, 400);

  await call('/v1/content-reports', {
    method: 'POST',
    headers: client.headers,
    body: JSON.stringify({ targetType: 'product', targetId: productId, reason: 'scam', details: 'Test admin report.' }),
  }, 201);

  const reports = await call('/v1/admin/reports', { headers: admin.headers });
  const report = reports.reports.find((item) => item.targetType === 'product' && item.targetId === productId);
  if (!report) throw new Error('Signalement absent admin.');
  reportId = report.id;
  if (report.status !== 'pending') throw new Error('Statut initial du signalement invalide.');

  const reviewed = await call(`/v1/admin/reports/${reportId}`, { method: 'PATCH', headers: admin.headers, body: JSON.stringify({ action: 'review' }) });
  if (reviewed.report.status !== 'reviewed') throw new Error('Revue du signalement échouée.');
  const actioned = await call(`/v1/admin/reports/${reportId}`, { method: 'PATCH', headers: admin.headers, body: JSON.stringify({ action: 'action' }) });
  if (actioned.report.status !== 'actioned' || actioned.report.moderationStatus !== 'restricted') throw new Error('Action de modération échouée.');

  process.stdout.write('Admin users/reports : utilisateurs, signalements et modération validés.\n');
} finally {
  if (reportId) await sql`DELETE FROM content_reports WHERE id = ${reportId}`;
  if (productId) {
    await sql`DELETE FROM content_moderation WHERE target_type = 'product' AND target_id = ${productId}`;
    await sql`DELETE FROM products WHERE id = ${productId}`;
  }
  for (const id of userIds.reverse()) await sql`DELETE FROM users WHERE id = ${id}`;
}
