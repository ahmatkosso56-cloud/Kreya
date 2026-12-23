import { neon } from '@neondatabase/serverless';

const api = process.env.KREYA_TEST_API_URL ?? 'http://127.0.0.1:8081';
const stamp = Date.now();
const sql = neon(process.env.DATABASE_URL);
const userIds = [];
let productId;
let draftProductId;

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

async function register(role, suffix) {
  const session = await call('/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: `Test R2 ${suffix}`, email: `r2-${suffix}-${stamp}@example.com`, password: 'Kreya-test-2026', role }),
  });
  userIds.push(session.user.id);
  return { id: session.user.id, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.accessToken}` } };
}

try {
  const creator = await register('creator', 'creator');
  const buyer = await register('client', 'buyer');
  const stranger = await register('client', 'stranger');

  const draft = await call('/v1/products', {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({
      title: `Produit sans fichier ${stamp}`,
      description: 'Produit temporaire pour verifier le verrou de publication.',
      category: 'business',
      price: 15000,
      isFree: false,
      coverUri: null,
      attachment: null,
    }),
  });
  draftProductId = draft.product.id;
  await call(`/v1/products/${draftProductId}`, {
    method: 'PUT',
    headers: creator.headers,
    body: JSON.stringify({ status: 'published' }),
  }, 400);

  productId = crypto.randomUUID();
  const legitimateKey = `users/${creator.id}/product_file/${stamp}.pdf`;
  const forgedKey = `users/${stranger.id}/product_file/forged-${stamp}.pdf`;
  const attachment = {
    name: 'atelier-prive.pdf',
    uri: `r2://${legitimateKey}`,
    storageKey: forgedKey,
    mimeType: 'application/pdf',
    size: 1024,
  };
  await sql`
    INSERT INTO products (id, creator_id, title, description, category, price, is_free, status, cover_url, attachment)
    VALUES (${productId}, ${creator.id}, ${`Produit privé ${stamp}`}, 'Produit de test avec fichier R2 privé.', 'business', 15000, false, 'published', null, ${JSON.stringify(attachment)}::jsonb)
  `;

  await call(`/v1/product-downloads?id=${productId}`, { headers: buyer.headers }, 403);
  await call(`/v1/product-downloads?id=${productId}`, { headers: stranger.headers }, 403);

  const creatorDownload = await call(`/v1/product-downloads?id=${productId}`, { headers: creator.headers });
  const signedPath = decodeURIComponent(new URL(creatorDownload.download.url).pathname);
  if (!signedPath.includes(legitimateKey) || signedPath.includes(forgedKey)) throw new Error(`Cle R2 signee incorrecte : ${signedPath}`);
  if (!creatorDownload.download?.url?.includes('X-Amz-Signature')) throw new Error(`Lien créateur non signé : ${JSON.stringify(creatorDownload)}`);

  await sql`
    INSERT INTO access_grants (user_id, content_type, content_id, source)
    VALUES (${buyer.id}, 'product', ${productId}, 'admin')
  `;
  const buyerDownload = await call(`/v1/product-downloads?id=${productId}`, { headers: buyer.headers });
  if (!buyerDownload.download?.url?.includes('X-Amz-Signature') || buyerDownload.download.fileName !== attachment.name) throw new Error(`Lien acheteur invalide : ${JSON.stringify(buyerDownload)}`);

  const catalog = await call('/v1/products');
  const publicProduct = catalog.products.find((item) => item.id === productId);
  if (!publicProduct || publicProduct.attachment !== null) throw new Error(`Attachment exposé dans le catalogue public : ${JSON.stringify(publicProduct)}`);

  process.stdout.write('Téléchargements privés : refus sans accès, lien signé après accès et catalogue public protégé validés.\n');
} finally {
  if (productId) {
    await sql`DELETE FROM access_grants WHERE content_type = 'product' AND content_id = ${productId}`;
    await sql`DELETE FROM library_items WHERE product_id = ${productId}`;
    await sql`DELETE FROM products WHERE id = ${productId}`;
  }
  if (draftProductId) await sql`DELETE FROM products WHERE id = ${draftProductId}`;
  for (const id of userIds.reverse()) await sql`DELETE FROM users WHERE id = ${id}`;
}
