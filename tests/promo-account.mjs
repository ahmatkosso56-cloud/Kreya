// Codes promo et suppression de compte : exécuté par tests/run.mjs sur la base locale en mémoire.
import assert from 'node:assert/strict';

import { neon } from '@neondatabase/serverless';

const api = process.env.KREYA_TEST_API_URL;
if (!process.env.DATABASE_URL?.includes('kreya-local.test')) throw new Error('Ce scénario ne s’exécute que sur la base locale : lance « npm run test:api ».');
const sql = neon(process.env.DATABASE_URL);
const PASSWORD = 'Kreya-test-2026';
let counter = 0;

async function request(path, { token, method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(`${api}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json().catch(() => null) };
}

async function expectStatus(status, path, options) {
  const result = await request(path, options);
  assert.equal(result.status, status, `${options?.method ?? 'GET'} ${path} → ${result.status} ${JSON.stringify(result.data)}`);
  return result.data;
}

async function expectCode(code, path, options) {
  const result = await request(path, options);
  assert.equal(result.data?.code, code, `${path} → ${result.status} ${JSON.stringify(result.data)}`);
  return result;
}

async function register(role, name = role) {
  counter += 1;
  const email = `promo-${name}-${Date.now()}-${counter}@example.com`;
  const session = await expectStatus(201, '/v1/auth/register', { method: 'POST', body: { name: `Test ${name}`, email, password: PASSWORD, role } });
  return { id: session.user.id, email, token: session.accessToken };
}

async function publishProduct(creator, price = 10_000) {
  const { product } = await expectStatus(201, '/v1/products', { method: 'POST', token: creator.token, body: { title: `Guide ${Date.now()}-${counter += 1}`, description: 'Un produit créé pour les tests automatiques.', category: 'business', price, isFree: price === 0, coverUri: null, attachment: null } });
  const key = `users/${creator.id}/product_file/${product.id}.pdf`;
  await sql`UPDATE products SET attachment = ${JSON.stringify({ name: 'guide.pdf', uri: `r2://${key}`, storageKey: key, mimeType: 'application/pdf', size: 1024 })}::jsonb WHERE id = ${product.id}`;
  await expectStatus(200, `/v1/products/${product.id}`, { method: 'PUT', token: creator.token, body: { status: 'published' } });
  return product.id;
}

function intent(buyer, itemId, promoCode) {
  return request('/v1/payments/intents', {
    method: 'POST', token: buyer.token, headers: { 'X-Idempotency-Key': `promo-${counter += 1}-${Date.now()}` },
    // Montant volontairement faux : le serveur doit le recalculer.
    body: { itemType: 'product', itemId, itemTitle: 'x', productId: itemId, productTitle: 'x', creatorName: 'x', buyerId: 'x', countryCode: 'SN', currency: 'XOF', amount: 1, method: { id: 'card' }, customerEmail: buyer.email, promoCode },
  });
}

async function buy(buyer, itemId, promoCode) {
  const created = await intent(buyer, itemId, promoCode);
  assert.equal(created.status, 201, JSON.stringify(created.data));
  await expectStatus(200, '/v1/payments/demo-confirm', { method: 'POST', token: buyer.token, body: { reference: created.data.providerReference } });
  return created.data.providerReference;
}

const check = (buyer, itemId, code) => request('/v1/promo-codes/check', { method: 'POST', token: buyer.token, body: { itemType: 'product', itemId, code } });
const createCode = (creator, body) => request('/v1/creator/promo-codes', { method: 'POST', token: creator.token, body });

const scenarios = {
  async 'codes promo : création, prix recalculé, limites'() {
    const creator = await register('creator');
    const other = await register('creator', 'autre');
    const buyer = await register('client');
    const productId = await publishProduct(creator);
    const otherProduct = await publishProduct(other);

    await expectStatus(403, '/v1/creator/promo-codes', { token: buyer.token });
    assert.equal((await createCode(creator, { code: 'a', percentOff: 10 })).status, 400);
    assert.equal((await createCode(creator, { code: 'TROP', percentOff: 95 })).status, 400);
    assert.equal((await createCode(creator, { code: 'VOLE', percentOff: 10, contentType: 'product', contentId: otherProduct })).status, 404, 'pas de code sur le contenu d’un autre');
    const created = await createCode(creator, { code: ' bienvenue20 ', percentOff: 20 });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.promoCode.code, 'BIENVENUE20');
    assert.equal(created.data.promoCode.status, 'active');
    assert.equal((await createCode(creator, { code: 'BIENVENUE20', percentOff: 30 })).status, 409);

    const quote = await check(buyer, productId, 'bienvenue20');
    assert.equal(quote.status, 200, JSON.stringify(quote.data));
    assert.deepEqual(quote.data, { code: 'BIENVENUE20', percentOff: 20, originalAmount: 10_000, amount: 8_000, currency: 'XOF' });
    await expectCode('PROMO_INVALID', '/v1/promo-codes/check', { method: 'POST', token: buyer.token, body: { itemType: 'product', itemId: productId, code: 'INCONNU' } });
    await expectCode('PROMO_INVALID', '/v1/promo-codes/check', { method: 'POST', token: buyer.token, body: { itemType: 'product', itemId: otherProduct, code: 'BIENVENUE20' } });
    assert.equal((await intent(buyer, productId, 'INCONNU')).status, 400, 'un code faux bloque le paiement');

    const reference = await buy(buyer, productId, 'BIENVENUE20');
    const [payment] = await sql`SELECT amount, platform_fee, creator_net, metadata FROM payments WHERE provider_reference = ${reference}`;
    assert.equal(Number(payment.amount), 8_000);
    assert.equal(Number(payment.platform_fee), 960, 'commission sur le prix réduit');
    assert.equal(Number(payment.creator_net), 7_040);
    assert.equal(payment.metadata.promoCode, 'BIENVENUE20');
    assert.equal(payment.metadata.originalAmount, 10_000);
    const [wallet] = await sql`SELECT pending_balance FROM creator_wallets WHERE creator_id = ${creator.id}`;
    assert.equal(Number(wallet.pending_balance), 7_040);
    const list = await expectStatus(200, '/v1/creator/promo-codes', { token: creator.token });
    assert.equal(list.promoCodes[0].uses, 1);

    const second = await publishProduct(creator, 5_000);
    await expectCode('PROMO_ALREADY_USED', '/v1/promo-codes/check', { method: 'POST', token: buyer.token, body: { itemType: 'product', itemId: second, code: 'BIENVENUE20' } });

    const single = await createCode(creator, { code: 'UNSEUL', percentOff: 50, contentType: 'product', contentId: second, maxUses: 1 });
    assert.equal(single.status, 201);
    await expectCode('PROMO_NOT_APPLICABLE', '/v1/promo-codes/check', { method: 'POST', token: (await register('client', 'c2')).token, body: { itemType: 'product', itemId: productId, code: 'UNSEUL' } });
    await buy(buyer, second, 'UNSEUL');
    const late = await register('client', 'tard');
    await expectCode('PROMO_EXHAUSTED', '/v1/promo-codes/check', { method: 'POST', token: late.token, body: { itemType: 'product', itemId: second, code: 'UNSEUL' } });
    const exhausted = await expectStatus(200, '/v1/creator/promo-codes', { token: creator.token });
    assert.equal(exhausted.promoCodes.find((item) => item.code === 'UNSEUL').status, 'exhausted');

    const expiring = await createCode(creator, { code: 'FLASH', percentOff: 10 });
    await sql`UPDATE promo_codes SET expires_at = now() - interval '1 minute' WHERE id = ${expiring.data.promoCode.id}`;
    await expectCode('PROMO_EXPIRED', '/v1/promo-codes/check', { method: 'POST', token: late.token, body: { itemType: 'product', itemId: productId, code: 'FLASH' } });

    const paused = await expectStatus(200, `/v1/creator/promo-codes/${created.data.promoCode.id}`, { method: 'PATCH', token: creator.token, body: { active: false } });
    assert.equal(paused.promoCode.status, 'disabled');
    await expectCode('PROMO_INVALID', '/v1/promo-codes/check', { method: 'POST', token: late.token, body: { itemType: 'product', itemId: productId, code: 'BIENVENUE20' } });
    await expectStatus(404, `/v1/creator/promo-codes/${created.data.promoCode.id}`, { method: 'PATCH', token: other.token, body: { active: true } });
  },

  async 'suppression de compte'() {
    const deleteAccount = (user, body) => request('/v1/account-security', { method: 'POST', token: user.token, body: { action: 'delete_account', ...body } });
    const creator = await register('creator', 'vendeuse');
    const buyer = await register('client', 'partante');
    const productId = await publishProduct(creator);
    await buy(buyer, productId);
    assert.equal((await expectStatus(200, '/v1/favorites', { method: 'POST', token: buyer.token, body: { productId } })).favorited, true);
    assert.equal((await sql`SELECT 1 FROM product_favorites WHERE user_id = ${buyer.id}`).length, 1);

    assert.equal((await deleteAccount(buyer, { password: PASSWORD })).status, 400, 'confirmation obligatoire');
    assert.equal((await deleteAccount(buyer, { password: 'mauvais-mot-2026', confirmation: 'SUPPRIMER' })).status, 400);
    assert.equal((await deleteAccount(buyer, { password: PASSWORD, confirmation: 'SUPPRIMER' })).status, 200);

    assert.equal((await request('/v1/auth/me', { token: buyer.token })).status, 401, 'la session est coupée');
    assert.equal((await request('/v1/auth/login', { method: 'POST', body: { email: buyer.email, password: PASSWORD } })).status, 401);
    const [gone] = await sql`SELECT name, email, phone, status, deleted_at FROM users WHERE id = ${buyer.id}`;
    assert.equal(gone.status, 'deleted');
    assert.equal(gone.name, 'Compte supprimé');
    assert.notEqual(gone.email, buyer.email);
    assert.ok(gone.deleted_at);
    assert.equal((await sql`SELECT 1 FROM product_favorites WHERE user_id = ${buyer.id}`).length, 0);
    assert.equal((await sql`SELECT 1 FROM payments WHERE buyer_id = ${buyer.id}`).length, 1, 'les paiements restent pour la comptabilité');
    await expectStatus(201, '/v1/auth/register', { method: 'POST', body: { name: 'Nouvelle vie', email: buyer.email, password: PASSWORD, role: 'client' } });

    await expectCode('FUNDS_PENDING', '/v1/account-security', { method: 'POST', token: creator.token, body: { action: 'delete_account', password: PASSWORD, confirmation: 'SUPPRIMER' } });
    await sql`UPDATE creator_wallets SET pending_balance = 0, available_balance = 500 WHERE creator_id = ${creator.id}`;
    await expectCode('FUNDS_AVAILABLE', '/v1/account-security', { method: 'POST', token: creator.token, body: { action: 'delete_account', password: PASSWORD, confirmation: 'SUPPRIMER' } });
    await sql`UPDATE creator_wallets SET available_balance = 0 WHERE creator_id = ${creator.id}`;
    assert.equal((await deleteAccount(creator, { password: PASSWORD, confirmation: 'SUPPRIMER' })).status, 200);
    const [product] = await sql`SELECT status FROM products WHERE id = ${productId}`;
    assert.equal(product.status, 'archived', 'les contenus ne sont plus vendus');

    const admin = await register('client', 'admin');
    await sql`UPDATE users SET role = 'admin' WHERE id = ${admin.id}`;
    assert.equal((await deleteAccount(admin, { password: PASSWORD, confirmation: 'SUPPRIMER' })).status, 403);
  },
};

let failed = 0;
for (const [name, run] of Object.entries(scenarios)) {
  try { await run(); console.log(`  ✔ ${name}`); }
  catch (error) { failed += 1; console.error(`  ✖ ${name}\n`, error); }
}
if (failed) process.exit(1);
