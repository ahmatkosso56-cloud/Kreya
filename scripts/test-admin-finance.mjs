import { neon } from '@neondatabase/serverless';

const api = process.env.KREYA_TEST_API_URL ?? 'http://127.0.0.1:8084';
const sql = neon(process.env.DATABASE_URL);
const adminEmail = 'kreya-finance-admin-test@example.com';
const stamp = Date.now();
const userIds = [];
let productId;
const paymentIds = [];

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
    body: JSON.stringify({ name: `Finance Test ${role}`, email, password: 'Kreya-test-2026', role }),
  });
  userIds.push(session.user.id);
  if (email === adminEmail) await sql`UPDATE users SET role = 'admin' WHERE id = ${session.user.id}`;
  return { id: session.user.id, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.accessToken}` } };
}

try {
  await sql`DELETE FROM users WHERE email = ${adminEmail}`;
  const admin = await register(adminEmail, 'client');
  const creator = await register(`finance-creator-${stamp}@example.com`, 'creator');
  const buyer = await register(`finance-buyer-${stamp}@example.com`, 'client');

  const product = await call('/v1/products', {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({
      title: `Produit Finance ${stamp}`,
      description: 'Produit de test pour admin payments et commissions.',
      category: 'business',
      price: 10000,
      isFree: false,
      coverUri: null,
      attachment: null,
    }),
  });
  productId = product.product.id;
  await sql`
    UPDATE products
    SET attachment = ${JSON.stringify({
      name: 'finance-test.pdf',
      uri: `r2://users/${creator.id}/product_file/${stamp}.pdf`,
      storageKey: `users/${creator.id}/product_file/${stamp}.pdf`,
      mimeType: 'application/pdf',
      size: 1024,
    })}::jsonb
    WHERE id = ${productId}
  `;
  await call(`/v1/products/${productId}`, { method: 'PUT', headers: creator.headers, body: JSON.stringify({ status: 'published' }) });

  const payment = await call('/v1/payments/intents', {
    method: 'POST',
    headers: { ...buyer.headers, 'X-Idempotency-Key': `finance-${stamp}-idempotent` },
    body: JSON.stringify({
      itemType: 'product',
      itemId: productId,
      itemTitle: 'Titre falsifié',
      productId,
      productTitle: 'Titre falsifié',
      creatorName: 'Faux créateur',
      buyerId: buyer.id,
      countryCode: 'SN',
      currency: 'XOF',
      amount: 1,
      method: { id: 'card', label: 'Carte', kind: 'card', provider: 'card_gateway' },
      customerEmail: buyer.id + '@example.com',
    }),
  });
  const rows = await sql`SELECT id FROM payments WHERE provider_reference = ${payment.providerReference}`;
  paymentIds.push(...rows.map((row) => String(row.id)));
  if (payment.status !== 'pending') throw new Error('Un paiement démo doit commencer en attente.');
  const confirmation = await call('/v1/payments/demo-confirm', { method: 'POST', headers: buyer.headers, body: JSON.stringify({ reference: payment.providerReference }) });
  if (confirmation.status !== 'succeeded') throw new Error('Paiement démo non confirmé.');

  await call('/v1/admin/payments', { headers: buyer.headers }, 403);
  const adminPayments = await call('/v1/admin/payments', { headers: admin.headers });
  const found = adminPayments.payments.find((entry) => entry.providerReference === payment.providerReference);
  if (!found) throw new Error('Paiement absent de l’admin.');
  if (found.amount !== 10000 || found.platformFee !== 1200 || found.creatorNet !== 8800 || found.platformNet !== 1200) throw new Error(`Montants admin incorrects : ${JSON.stringify(found)}`);

  const commissions = await call('/v1/admin/commissions', { headers: admin.headers });
  const content = commissions.byContent.find((entry) => entry.contentId === productId);
  if (!content || content.gross !== 1200 || content.net !== 1200 || content.providerFees !== 0) throw new Error(`Commission contenu incorrecte : ${JSON.stringify(content)}`);
  const creatorLine = commissions.byCreator.find((entry) => entry.creatorId === creator.id);
  if (!creatorLine || creatorLine.gross !== 1200) throw new Error(`Commission créateur incorrecte : ${JSON.stringify(creatorLine)}`);

  process.stdout.write('Admin finance : payments et commissions validés.\n');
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
  if (userIds.length) {
    await sql`DELETE FROM wallet_entries WHERE user_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM withdrawals WHERE user_id = ANY(${userIds}::uuid[]) OR creator_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM creator_wallets WHERE creator_id = ANY(${userIds}::uuid[])`;
  }
  for (const id of userIds.reverse()) await sql`DELETE FROM users WHERE id = ${id}`;
}
