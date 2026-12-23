import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { neon } from '@neondatabase/serverless';

const api = process.env.KREYA_TEST_API_URL ?? 'http://127.0.0.1:8081';
const stamp = Date.now();
const sql = neon(process.env.DATABASE_URL);
const userIds = [];
const uploadIds = [];
const objectKeys = [];
const paymentIds = [];
let productId;

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} manquant.`);
  return value;
}

const r2 = new S3Client({
  region: 'auto',
  endpoint: `https://${requiredEnv('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: requiredEnv('R2_ACCESS_KEY_ID'),
    secretAccessKey: requiredEnv('R2_SECRET_ACCESS_KEY'),
  },
});
const bucket = requiredEnv('R2_BUCKET_NAME');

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
    body: JSON.stringify({ name: `Test R2 ${suffix}`, email: `r2-real-${suffix}-${stamp}@example.com`, password: 'Kreya-test-2026', role }),
  });
  userIds.push(session.user.id);
  return { id: session.user.id, email: session.user.email, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.accessToken}` } };
}

async function uploadViaPresignedUrl(creator, { name, contentType, kind, body }) {
  const presign = await call('/v1/uploads/presign', {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({ name, contentType, kind, size: body.byteLength }),
  });
  uploadIds.push(presign.uploadId);
  objectKeys.push(presign.objectKey);

  const uploaded = await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: presign.headers,
    body,
  });
  if (!uploaded.ok) throw new Error(`PUT R2 refusé (${uploaded.status}) ${await uploaded.text().catch(() => '')}`);

  const confirmed = await call('/v1/uploads/confirm', {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({ uploadId: presign.uploadId }),
  });
  return confirmed.asset;
}

const tinyPdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
const tinyPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
  'base64',
);

try {
  const creator = await register('creator', 'creator');
  const buyer = await register('client', 'buyer');

  const cover = await uploadViaPresignedUrl(creator, {
    name: `cover-${stamp}.png`,
    contentType: 'image/png',
    kind: 'cover',
    body: tinyPng,
  });
  if (!cover.uri?.startsWith('https://')) throw new Error(`Couverture non publique : ${JSON.stringify(cover)}`);

  const attachment = await uploadViaPresignedUrl(creator, {
    name: `atelier-r2-${stamp}.pdf`,
    contentType: 'application/pdf',
    kind: 'product_file',
    body: tinyPdf,
  });
  if (!attachment.uri?.startsWith('r2://')) throw new Error(`Fichier produit non privé : ${JSON.stringify(attachment)}`);

  const created = await call('/v1/products', {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({
      title: `Produit R2 réel ${stamp}`,
      description: 'Produit temporaire pour valider upload R2, vente et téléchargement signé.',
      category: 'business',
      price: 12500,
      isFree: false,
      coverUri: cover.uri,
      attachment: {
        name: attachment.name,
        uri: attachment.uri,
        storageKey: attachment.storageKey,
        mimeType: attachment.mimeType,
        size: attachment.size,
      },
    }),
  });
  productId = created.product.id;
  await call(`/v1/products/${productId}`, { method: 'PUT', headers: creator.headers, body: JSON.stringify({ status: 'published' }) });

  const payment = await call('/v1/payments/intents', {
    method: 'POST',
    headers: { ...buyer.headers, 'X-Idempotency-Key': `r2-real-${stamp}` },
    body: JSON.stringify({
      itemType: 'product',
      itemId: productId,
      itemTitle: created.product.title,
      productId,
      productTitle: created.product.title,
      creatorName: creator.email,
      buyerId: buyer.id,
      countryCode: 'SN',
      currency: 'XOF',
      amount: 12500,
      method: { id: 'card', label: 'Carte de test', kind: 'card', provider: 'card_gateway' },
      customerEmail: buyer.email,
    }),
  });
  if (payment.status !== 'succeeded') throw new Error(`Paiement démo non confirmé : ${JSON.stringify(payment)}`);
  const paymentRows = await sql`SELECT id FROM payments WHERE provider_reference = ${payment.providerReference}`;
  paymentIds.push(...paymentRows.map((row) => String(row.id)));

  const download = await call(`/v1/product-downloads?id=${productId}`, { headers: buyer.headers });
  if (!download.download?.url?.includes('X-Amz-Signature')) throw new Error(`URL signée invalide : ${JSON.stringify(download)}`);
  const downloaded = await fetch(download.download.url);
  if (!downloaded.ok) throw new Error(`GET signé refusé (${downloaded.status})`);
  const bytes = Buffer.from(await downloaded.arrayBuffer());
  if (!bytes.equals(tinyPdf)) throw new Error('Le fichier téléchargé ne correspond pas au PDF envoyé.');

  process.stdout.write('R2 réel : presign, PUT, confirm, produit, paiement, accès et téléchargement signé validés.\n');
} finally {
  if (paymentIds.length) {
    await sql`DELETE FROM payment_webhook_events WHERE provider_reference IN (SELECT provider_reference FROM payments WHERE id = ANY(${paymentIds}::uuid[]))`;
    await sql`DELETE FROM wallet_entries WHERE payment_id = ANY(${paymentIds}::uuid[]) OR order_id IN (SELECT order_id FROM payments WHERE id = ANY(${paymentIds}::uuid[]))`;
    await sql`DELETE FROM access_grants WHERE purchase_id IN (SELECT id FROM purchases WHERE payment_id = ANY(${paymentIds}::uuid[]))`;
    await sql`DELETE FROM library_items WHERE payment_id = ANY(${paymentIds}::uuid[])`;
    await sql`DELETE FROM platform_commissions WHERE payment_id = ANY(${paymentIds}::uuid[])`;
    await sql`DELETE FROM purchases WHERE payment_id = ANY(${paymentIds}::uuid[])`;
    await sql`DELETE FROM payments WHERE id = ANY(${paymentIds}::uuid[])`;
    await sql`DELETE FROM orders WHERE payment_id = ANY(${paymentIds}::uuid[])`;
  }
  if (productId) await sql`DELETE FROM products WHERE id = ${productId}`;
  if (uploadIds.length) await sql`DELETE FROM uploads WHERE id = ANY(${uploadIds}::uuid[])`;
  if (userIds.length) {
    await sql`DELETE FROM wallet_entries WHERE user_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM withdrawals WHERE user_id = ANY(${userIds}::uuid[]) OR creator_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM creator_wallets WHERE creator_id = ANY(${userIds}::uuid[])`;
  }
  for (const id of userIds.reverse()) await sql`DELETE FROM users WHERE id = ${id}`;
  await Promise.all(objectKeys.map((Key) => r2.send(new DeleteObjectCommand({ Bucket: bucket, Key })).catch(() => undefined)));
}
