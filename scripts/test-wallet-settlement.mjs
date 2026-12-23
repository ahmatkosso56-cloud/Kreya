import { createHmac } from 'node:crypto';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { neon } from '@neondatabase/serverless';

const execFileAsync = promisify(execFile);
const api = process.env.KREYA_TEST_API_URL ?? 'http://127.0.0.1:8085';
const stamp = Date.now();
const sql = neon(process.env.DATABASE_URL);
const userIds = [];
const adminEmail = `settlement-admin-${stamp}@example.com`;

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

async function register(role, suffix, emailOverride) {
  const email = emailOverride ?? `settlement-${suffix}-${stamp}-${Math.random().toString(36).slice(2)}@example.com`;
  const session = await call('/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: `Settlement ${suffix}`, email, password: 'Kreya-test-2026', role }),
  });
  userIds.push(session.user.id);
  return { id: session.user.id, email, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.accessToken}` } };
}

async function createAdmin() {
  const admin = await register('client', 'admin', adminEmail);
  await sql`UPDATE users SET role = 'admin' WHERE id = ${admin.id}`;
  return admin;
}

async function createPublishedProduct(creator, suffix, price = 10000) {
  const product = await call('/v1/products', {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({
      title: `Produit Settlement ${suffix} ${stamp}`,
      description: 'Produit temporaire pour tester le settlement wallet.',
      category: 'business',
      price,
      isFree: false,
      coverUri: null,
      attachment: null,
    }),
  });
  await sql`
    UPDATE products
    SET attachment = ${JSON.stringify({
      name: `settlement-${suffix}.pdf`,
      uri: `r2://users/${creator.id}/product_file/settlement-${suffix}-${stamp}.pdf`,
      storageKey: `users/${creator.id}/product_file/settlement-${suffix}-${stamp}.pdf`,
      mimeType: 'application/pdf',
      size: 1024,
    })}::jsonb
    WHERE id = ${product.product.id}
  `;
  await call(`/v1/products/${product.product.id}`, { method: 'PUT', headers: creator.headers, body: JSON.stringify({ status: 'published' }) });
  return product.product.id;
}

function paymentBody(productId, buyer) {
  return {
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
    method: { id: 'card', label: 'Carte test', kind: 'card', provider: 'card_gateway' },
    customerEmail: buyer.email,
  };
}

async function buyProduct(creator, buyer, suffix) {
  const productId = await createPublishedProduct(creator, suffix);
  const intent = await call('/v1/payments/intents', {
    method: 'POST',
    headers: { ...buyer.headers, 'X-Idempotency-Key': `settlement-${suffix}-${stamp}` },
    body: JSON.stringify(paymentBody(productId, buyer)),
  });
  if (intent.status !== 'pending') throw new Error('Le paiement démo doit commencer pending.');
  const confirmed = await call('/v1/payments/demo-confirm', {
    method: 'POST',
    headers: buyer.headers,
    body: JSON.stringify({ reference: intent.providerReference }),
  });
  if (confirmed.status !== 'succeeded') throw new Error('Confirmation démo échouée.');
  const rows = await sql`SELECT id, order_id FROM payments WHERE provider_reference = ${intent.providerReference} LIMIT 1`;
  return { productId, reference: intent.providerReference, paymentId: String(rows[0].id), orderId: String(rows[0].order_id) };
}

async function refund(reference) {
  const body = JSON.stringify({ reference, status: 'refunded' });
  const signature = createHmac('sha256', process.env.DEMO_WEBHOOK_SECRET).update(body).digest('hex');
  return call('/v1/payments/webhooks/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Kreya-Signature': signature },
    body,
  });
}

function releaseFunds() {
  const output = execFileSync(process.execPath, ['scripts/release-eligible-funds.mjs'], {
    cwd: process.cwd(),
    env: process.env,
    encoding: 'utf8',
  });
  return output.trim();
}

async function releaseFundsAsync() {
  return execFileAsync(process.execPath, ['scripts/release-eligible-funds.mjs'], {
    cwd: process.cwd(),
    env: process.env,
  });
}

async function makeActors(label) {
  const creator = await register('creator', `${label}-creator`);
  const buyer = await register('client', `${label}-buyer`);
  return { creator, buyer };
}

async function forceReleaseDate(paymentId) {
  await sql`UPDATE wallet_entries SET available_at = now() - interval '1 minute' WHERE payment_id = ${paymentId} AND kind = 'sale_pending'`;
}

async function assertWallet(creator, expected, label) {
  const wallet = await call('/v1/wallet', { headers: creator.headers });
  for (const [key, value] of Object.entries(expected)) {
    if (wallet[key] !== value) throw new Error(`${label}: wallet.${key}=${wallet[key]}, attendu ${value}. Wallet=${JSON.stringify(wallet)}`);
  }
  return wallet;
}

try {
  const admin = await createAdmin();

  {
    const { creator, buyer } = await makeActors('case-a');
    const sale = await buyProduct(creator, buyer, 'case-a');
    await assertWallet(creator, { pendingBalance: 8800, available: 0 }, 'Cas A après vente');
    releaseFunds();
    await assertWallet(creator, { pendingBalance: 8800, available: 0 }, 'Cas A release avant date');
    await forceReleaseDate(sale.paymentId);
    releaseFunds();
    await assertWallet(creator, { pendingBalance: 0, available: 8800 }, 'Cas A release après date');
    releaseFunds();
    const entries = await sql`SELECT COUNT(*)::int AS count FROM wallet_entries WHERE payment_id = ${sale.paymentId} AND kind = 'sale_released'`;
    if (Number(entries[0].count) !== 1) throw new Error('Cas A double libération détectée.');
  }

  {
    const { creator, buyer } = await makeActors('case-b');
    const sale = await buyProduct(creator, buyer, 'case-b');
    await refund(sale.reference);
    await assertWallet(creator, { pendingBalance: 0, available: 0, debtBalance: 0 }, 'Cas B refund avant release');
  }

  {
    const { creator, buyer } = await makeActors('case-c');
    const sale = await buyProduct(creator, buyer, 'case-c');
    await forceReleaseDate(sale.paymentId);
    releaseFunds();
    await assertWallet(creator, { available: 8800, pendingBalance: 0 }, 'Cas C après release');
    await refund(sale.reference);
    await assertWallet(creator, { available: 0, debtBalance: 0 }, 'Cas C refund avec disponible suffisant');
  }

  {
    const { creator, buyer } = await makeActors('case-d');
    const sale = await buyProduct(creator, buyer, 'case-d-1');
    await forceReleaseDate(sale.paymentId);
    releaseFunds();
    const withdrawal = await call('/v1/withdrawals', {
      method: 'POST',
      headers: creator.headers,
      body: JSON.stringify({ amount: 8800, currency: 'XOF', method: 'wave', destination: '+221770009900' }),
    });
    await call(`/v1/admin/withdrawals/${withdrawal.id}`, {
      method: 'PATCH',
      headers: admin.headers,
      body: JSON.stringify({ action: 'mark_paid', adminNote: 'Settlement test paid' }),
    });
    await assertWallet(creator, { available: 0, pendingWithdrawalBalance: 0, totalWithdrawn: 8800 }, 'Cas D après retrait payé');
    await refund(sale.reference);
    await assertWallet(creator, { available: 0, debtBalance: 8800 }, 'Cas D dette après refund post-retrait');
    await call('/v1/withdrawals', {
      method: 'POST',
      headers: creator.headers,
      body: JSON.stringify({ amount: 100, currency: 'XOF', method: 'wave', destination: '+221770009901' }),
    }, 409);
    const nextSale = await buyProduct(creator, buyer, 'case-d-2');
    await forceReleaseDate(nextSale.paymentId);
    releaseFunds();
    await assertWallet(creator, { available: 0, pendingBalance: 0, debtBalance: 0 }, 'Cas D prochaine vente rembourse dette');
  }

  {
    const { creator, buyer } = await makeActors('case-e');
    const sale = await buyProduct(creator, buyer, 'case-e');
    await forceReleaseDate(sale.paymentId);
    await Promise.all([releaseFundsAsync(), releaseFundsAsync()]);
    await assertWallet(creator, { pendingBalance: 0, available: 8800 }, 'Cas E release concurrente');
    const entries = await sql`SELECT COUNT(*)::int AS count FROM wallet_entries WHERE payment_id = ${sale.paymentId} AND kind = 'sale_released'`;
    if (Number(entries[0].count) !== 1) throw new Error('Cas E double crédit concurrent détecté.');
  }

  {
    const { creator, buyer } = await makeActors('case-f');
    await buyProduct(creator, buyer, 'case-f');
    await call('/v1/withdrawals', {
      method: 'POST',
      headers: creator.headers,
      body: JSON.stringify({ amount: 1, currency: 'XOF', method: 'wave', destination: '+221770009902' }),
    }, 409);
  }

  process.stdout.write('Wallet settlement : cas A, B, C, D, E, F validés.\n');
} finally {
  if (userIds.length) {
    await sql`DELETE FROM payment_webhook_events WHERE provider_reference IN (SELECT provider_reference FROM payments WHERE buyer_id = ANY(${userIds}::uuid[]) OR creator_id = ANY(${userIds}::uuid[]))`;
    await sql`DELETE FROM financial_audit_events WHERE actor_user_id = ANY(${userIds}::uuid[]) OR metadata->>'creatorId' = ANY(${userIds}::text[])`;
    await sql`DELETE FROM wallet_entries WHERE user_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM withdrawals WHERE user_id = ANY(${userIds}::uuid[]) OR creator_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM access_grants WHERE user_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM library_items WHERE user_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM course_enrollments WHERE user_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM platform_commissions WHERE buyer_id = ANY(${userIds}::uuid[]) OR creator_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM purchases WHERE buyer_id = ANY(${userIds}::uuid[]) OR creator_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM payments WHERE buyer_id = ANY(${userIds}::uuid[]) OR creator_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM orders WHERE buyer_id = ANY(${userIds}::uuid[]) OR creator_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM products WHERE creator_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM creator_wallets WHERE creator_id = ANY(${userIds}::uuid[])`;
  }
  for (const id of userIds.reverse()) await sql`DELETE FROM users WHERE id = ${id}`;
}
