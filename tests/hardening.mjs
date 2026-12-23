// Scénarios de sécurité et de bout en bout, exécutés par tests/run.mjs sur la base locale en mémoire.
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { createServer } from 'node:http';

import { neon } from '@neondatabase/serverless';

const api = process.env.KREYA_TEST_API_URL;
if (!process.env.DATABASE_URL?.includes('kreya-local.test')) throw new Error('Ce scénario ne s’exécute que sur la base locale : lance « npm run test:api ».');
const sql = neon(process.env.DATABASE_URL);
const PASSWORD = 'Kreya-test-2026';
let counter = 0;

// Faux prestataires : ce que leur API répond quand Kreya vérifie un paiement.
const providerReplies = new Map();
const pushed = [];
const mock = createServer((request, response) => {
  let body = '';
  request.on('data', (chunk) => { body += chunk; });
  request.on('end', () => {
    if (request.url.startsWith('/exp.host')) pushed.push(...JSON.parse(body));
    const key = [...providerReplies.keys()].find((prefix) => request.url.startsWith(prefix));
    response.setHeader('Content-Type', 'application/json');
    response.statusCode = key || request.url.startsWith('/exp.host') ? 200 : 404;
    response.end(JSON.stringify(key ? providerReplies.get(key) : { data: [] }));
  });
});
await new Promise((resolve) => mock.listen(Number(process.env.KREYA_MOCK_PORT), '127.0.0.1', resolve));

async function request(path, { token, method = 'GET', body, headers = {}, raw } = {}) {
  const response = await fetch(`${api}${path}`, {
    method,
    headers: { ...(raw === undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  return { status: response.status, headers: response.headers, data: await response.json().catch(() => null) };
}

async function expectStatus(status, path, options) {
  const result = await request(path, options);
  assert.equal(result.status, status, `${options?.method ?? 'GET'} ${path} → ${result.status} ${JSON.stringify(result.data)}`);
  return result.data;
}

async function register(role, name = role) {
  counter += 1;
  const email = `hardening-${name}-${Date.now()}-${counter}@example.com`;
  const session = await expectStatus(201, '/v1/auth/register', { method: 'POST', body: { name: `Test ${name}`, email, password: PASSWORD, role } });
  return { id: session.user.id, email, token: session.accessToken, refreshToken: session.refreshToken };
}

async function publishProduct(creator, price = 10_000) {
  const { product } = await expectStatus(201, '/v1/products', { method: 'POST', token: creator.token, body: { title: `Guide ${Date.now()}-${counter += 1}`, description: 'Un produit créé pour les tests automatiques.', category: 'business', price, isFree: price === 0, coverUri: null, attachment: null } });
  const key = `users/${creator.id}/product_file/${product.id}.pdf`;
  await sql`UPDATE products SET attachment = ${JSON.stringify({ name: 'guide.pdf', uri: `r2://${key}`, storageKey: key, mimeType: 'application/pdf', size: 1024 })}::jsonb WHERE id = ${product.id}`;
  await expectStatus(200, `/v1/products/${product.id}`, { method: 'PUT', token: creator.token, body: { status: 'published' } });
  return product.id;
}

function intent(buyer, itemId, { key = `hardening-${counter += 1}-${Date.now()}`, itemType = 'product', countryCode = 'SN', method = 'card', phone } = {}) {
  return request('/v1/payments/intents', {
    method: 'POST', token: buyer.token, headers: { 'X-Idempotency-Key': key },
    body: { itemType, itemId, itemTitle: 'x', productId: itemId, productTitle: 'x', creatorName: 'x', buyerId: 'x', countryCode, currency: 'XOF', amount: 1, method: { id: method }, customerEmail: buyer.email, customerPhone: phone },
  });
}

async function buy(buyer, itemId, options) {
  const created = await intent(buyer, itemId, options);
  assert.equal(created.status, 201, JSON.stringify(created.data));
  await expectStatus(200, '/v1/payments/demo-confirm', { method: 'POST', token: buyer.token, body: { reference: created.data.providerReference } });
  return created.data.providerReference;
}

const paymentStatus = async (reference) => (await sql`SELECT status FROM payments WHERE provider_reference = ${reference}`)[0].status;
const setProvider = (reference, provider, providerPaymentId = null) => sql`UPDATE payments SET method = jsonb_set(method, '{provider}', to_jsonb(${provider}::text)), provider_payment_id = ${providerPaymentId} WHERE provider_reference = ${reference}`;
const form = (fields) => ({ raw: new URLSearchParams(fields).toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });

const scenarios = {
  async 'session révoquée et compte suspendu'() {
    const user = await register('client');
    await expectStatus(200, '/v1/library', { token: user.token });
    await expectStatus(200, '/v1/auth/logout', { method: 'POST', body: { refreshToken: user.refreshToken } });
    await expectStatus(401, '/v1/library', { token: user.token });

    const other = await register('client');
    await sql`UPDATE users SET status = 'suspended' WHERE id = ${other.id}`;
    await expectStatus(401, '/v1/library', { token: other.token });
    await expectStatus(401, '/v1/auth/refresh', { method: 'POST', body: { refreshToken: other.refreshToken } });
  },

  async 'un refresh token ne sert qu’une fois'() {
    const user = await register('client');
    const results = await Promise.all([1, 2, 3].map(() => request('/v1/auth/refresh', { method: 'POST', body: { refreshToken: user.refreshToken } })));
    assert.deepEqual(results.map((item) => item.status).sort(), [200, 401, 401]);
  },

  async 'erreurs de saisie en 400 et CORS complet'() {
    const user = await register('client');
    assert.equal((await request('/v1/auth/login', { method: 'POST', raw: '{oups', headers: { 'Content-Type': 'application/json' } })).status, 400);
    await expectStatus(400, '/v1/course-lesson?id=pas-un-uuid', { token: user.token });
    const preflight = await fetch(`${api}/v1/admin/users/x`, { method: 'OPTIONS', headers: { Origin: api, 'Access-Control-Request-Method': 'PATCH' } });
    assert.match(preflight.headers.get('access-control-allow-methods') ?? '', /PATCH/);
  },

  async 'vérification email par simple lien'() {
    const user = await register('client');
    const { verificationToken } = await expectStatus(200, '/v1/account-security', { method: 'POST', token: user.token, body: { action: 'request_verification' } });
    await expectStatus(400, '/v1/auth/verify-email', { method: 'POST', body: { token: 'faux' } });
    await expectStatus(200, '/v1/auth/verify-email', { method: 'POST', body: { token: verificationToken } });
    await expectStatus(400, '/v1/auth/verify-email', { method: 'POST', body: { token: verificationToken } });
    assert.ok((await sql`SELECT email_verified_at FROM users WHERE id = ${user.id}`)[0].email_verified_at);
  },

  async 'un client peut devenir créateur'() {
    const user = await register('client');
    const product = { title: 'Mon premier produit', description: 'Une description suffisante.', category: 'business', price: 1000, isFree: false };
    await expectStatus(403, '/v1/products', { method: 'POST', token: user.token, body: product });
    const { user: upgraded } = await expectStatus(200, '/v1/auth/activate-creator', { method: 'POST', token: user.token });
    assert.equal(upgraded.role, 'creator');
    await expectStatus(201, '/v1/products', { method: 'POST', token: user.token, body: product });
    await expectStatus(200, '/v1/creator/shop', { token: user.token });
  },

  async 'webhooks falsifiés refusés'() {
    const creator = await register('creator');
    const buyer = await register('client');
    const reference = (await intent(buyer, await publishProduct(creator))).data.providerReference;

    // Un autre prestataire ne peut pas confirmer ce paiement, même avec une signature valide.
    const body = JSON.stringify({ reference, status: 'succeeded' });
    const signature = createHmac('sha256', 'card-test-secret').update(body).digest('hex');
    await expectStatus(403, '/v1/payments/webhooks/card_gateway', { method: 'POST', raw: body, headers: { 'X-Kreya-Signature': signature } });

    await setProvider(reference, 'card_gateway');
    await expectStatus(401, '/v1/payments/webhooks/card_gateway', { method: 'POST', raw: body });
    await expectStatus(401, '/v1/payments/webhooks/card_gateway', { method: 'POST', raw: body, headers: { 'X-Kreya-Signature': 'card-test-secret' } });
    await setProvider(reference, 'crypto_gateway'); // aucun secret configuré
    await expectStatus(401, '/v1/payments/webhooks/crypto_gateway', { method: 'POST', raw: body, headers: { 'X-Kreya-Signature': signature } });
    await setProvider(reference, 'flutterwave');
    await expectStatus(401, '/v1/payments/webhooks/flutterwave', { method: 'POST', body: { data: { tx_ref: reference, status: 'successful' } } });
    await setProvider(reference, 'paydunya');
    await expectStatus(401, '/v1/payments/webhooks/paydunya', { method: 'POST', ...form({ 'data[status]': 'completed', 'data[custom_data][kreya_reference]': reference }) });
    assert.equal(await paymentStatus(reference), 'pending');
  },

  async 'CinetPay : seule la vérification serveur fait foi'() {
    const creator = await register('creator');
    const buyer = await register('client');
    const reference = (await intent(buyer, await publishProduct(creator))).data.providerReference;
    await setProvider(reference, 'cinetpay');
    const hook = () => request('/v1/payments/webhooks/cinetpay', { method: 'POST', ...form({ cpm_trans_id: reference, cpm_result: '00', status: 'ACCEPTED' }) });
    const reply = (data) => providerReplies.set('/api-checkout.cinetpay.com/v2/payment/check', { code: '00', data });

    reply({ status: 'PENDING' });
    assert.equal((await hook()).status, 200);
    assert.notEqual(await paymentStatus(reference), 'succeeded');
    reply({ status: 'ACCEPTED', amount: '100', currency: 'XOF' });
    assert.equal((await hook()).status, 409);
    reply({ status: 'ACCEPTED', amount: '10000', currency: 'GNF' });
    assert.equal((await hook()).status, 409);
    assert.notEqual(await paymentStatus(reference), 'succeeded');
    reply({ status: 'ACCEPTED', amount: '10000', currency: 'XOF' });
    assert.equal((await hook()).status, 200);
    assert.equal(await paymentStatus(reference), 'succeeded');
  },

  async 'PayDunya et Flutterwave confirmés par leur API'() {
    const creator = await register('creator');
    const buyer = await register('client');
    const paydunya = (await intent(buyer, await publishProduct(creator))).data.providerReference;
    await setProvider(paydunya, 'paydunya', 'token-test');
    providerReplies.set('/app.paydunya.com/api/v1/checkout-invoice/confirm/token-test', { status: 'completed', invoice: { total_amount: 10000 }, custom_data: { kreya_reference: paydunya } });
    const hash = createHash('sha512').update('test').digest('hex');
    await expectStatus(200, '/v1/payments/webhooks/paydunya', { method: 'POST', ...form({ 'data[hash]': hash, 'data[status]': 'completed', 'data[custom_data][kreya_reference]': paydunya }) });
    assert.equal(await paymentStatus(paydunya), 'succeeded');

    // Webhook perdu : la consultation du statut par l’acheteur rattrape le paiement.
    const flutterwave = (await intent(buyer, await publishProduct(creator))).data.providerReference;
    await setProvider(flutterwave, 'flutterwave');
    providerReplies.set('/api.flutterwave.com/v3/transactions/verify_by_reference', { data: { tx_ref: flutterwave, status: 'successful', amount: 10000, currency: 'XOF', app_fee: 250 } });
    const { status } = await expectStatus(200, `/v1/payments/status/${flutterwave}`, { token: buyer.token });
    assert.equal(status, 'succeeded');
    const [commission] = await sql`SELECT platform_net, payment_provider_fee FROM platform_commissions pc JOIN payments p ON p.id = pc.payment_id WHERE p.provider_reference = ${flutterwave}`;
    assert.deepEqual([Number(commission.payment_provider_fee), Number(commission.platform_net)], [250, 950]);
  },

  async 'intentions : clé d’un autre acheteur, concurrence, devise'() {
    const creator = await register('creator');
    const [buyer, thief] = [await register('client'), await register('client')];
    const productId = await publishProduct(creator);
    const key = `cle-partagee-${Date.now()}`;
    const created = await Promise.all([1, 2, 3].map(() => intent(buyer, productId, { key })));
    assert.equal(new Set(created.map((item) => item.data.providerReference)).size, 1, JSON.stringify(created.map((item) => item.data)));
    assert.equal((await sql`SELECT COUNT(*)::int AS count FROM orders WHERE buyer_id = ${buyer.id}`)[0].count, 1);
    assert.equal((await intent(thief, productId, { key })).status, 409);

    assert.equal((await intent(buyer, productId, { countryCode: 'GN', method: 'orange-gn', phone: '+224620000000' })).status, 400);
    const cameroon = await intent(buyer, productId, { countryCode: 'CM', method: 'orange-cm', phone: '+237690000000' });
    assert.equal(cameroon.status, 201);
    const [row] = await sql`SELECT currency, metadata->>'chargeCurrency' AS charge FROM payments WHERE provider_reference = ${cameroon.data.providerReference}`;
    assert.deepEqual([row.currency, row.charge], ['XOF', 'XAF']);

    const { payments } = await expectStatus(200, '/v1/payments', { token: buyer.token });
    assert.equal(payments.length, 2);
    assert.ok(!('idempotencyKey' in payments[0]) && !('metadata' in payments[0]) && !('platformFee' in payments[0]));
  },

  async 'vente : une seule notification, push et préférences'() {
    const creator = await register('creator');
    const buyer = await register('client');
    const productId = await publishProduct(creator);
    await expectStatus(200, '/v1/push-token', { method: 'POST', token: creator.token, body: { token: 'ExponentPushToken[hardening]', platform: 'android' } });
    const { data } = await intent(buyer, productId);
    await Promise.all([1, 2, 3].map(() => request('/v1/payments/demo-confirm', { method: 'POST', token: buyer.token, body: { reference: data.providerReference } })));
    const sales = async () => (await sql`SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = ${creator.id} AND category = 'sale'`)[0].count;
    assert.equal(await sales(), 1);
    assert.equal(pushed.filter((item) => item.to === 'ExponentPushToken[hardening]').length, 1);
    assert.equal(pushed[0].data.url, '/wallet');

    await expectStatus(200, '/v1/notification-preferences', { method: 'PUT', token: creator.token, body: { courseReminders: true, communityActivity: true, sales: false, productNews: false } });
    await buy(buyer, await publishProduct(creator));
    assert.equal(await sales(), 1);
  },

  async 'remboursement admin et journal'() {
    const admin = await register('client', 'admin');
    await sql`UPDATE users SET role = 'admin' WHERE id = ${admin.id}`;
    const creator = await register('creator');
    const buyer = await register('client');
    const productId = await publishProduct(creator);
    const reference = await buy(buyer, productId);
    const { payments } = await expectStatus(200, `/v1/admin/payments?q=${reference}`, { token: admin.token });
    assert.equal(payments.length, 1);
    const path = `/v1/admin/payments/${payments[0].id}`;
    await expectStatus(403, path, { method: 'PATCH', token: buyer.token, body: { action: 'refund', reason: 'test' } });
    await expectStatus(400, path, { method: 'PATCH', token: admin.token, body: { action: 'refund' } });
    const refunded = await expectStatus(200, path, { method: 'PATCH', token: admin.token, body: { action: 'refund', reason: 'Fichier illisible' } });
    assert.equal(refunded.payment.status, 'refunded');
    await expectStatus(409, path, { method: 'PATCH', token: admin.token, body: { action: 'refund', reason: 'Encore' } });
    await expectStatus(403, `/v1/product-downloads?id=${productId}`, { token: buyer.token });
    const wallet = await expectStatus(200, '/v1/wallet', { token: creator.token });
    assert.deepEqual([wallet.pendingBalance, wallet.total], [0, 0]);
    const commissions = await expectStatus(200, '/v1/admin/commissions', { token: admin.token });
    assert.ok(!commissions.byCreator.some((item) => item.creatorId === creator.id));
    const { events } = await expectStatus(200, '/v1/admin/audit?q=payment_refunded', { token: admin.token });
    assert.ok(events.some((event) => event.entityId === payments[0].id && event.actor.email === admin.email));
  },

  async 'retrait : libération automatique, devise, destination, double paiement'() {
    const admin = await register('client', 'admin');
    await sql`UPDATE users SET role = 'admin' WHERE id = ${admin.id}`;
    const creator = await register('creator');
    const buyer = await register('client');
    await buy(buyer, await publishProduct(creator));
    const withdraw = (body) => request('/v1/withdrawals', { method: 'POST', token: creator.token, body: { amount: 3000, method: 'wave', destination: '+221770001122', ...body } });
    assert.equal((await withdraw()).status, 409);

    await expectStatus(401, '/v1/cron/release-funds');
    await expectStatus(401, '/v1/cron/release-funds', { token: 'faux' });
    await sql`UPDATE wallet_entries SET available_at = now() - interval '1 minute' WHERE user_id = ${creator.id}`;
    assert.equal((await expectStatus(200, '/v1/wallet', { token: creator.token })).available, 8800);
    await expectStatus(200, '/v1/cron/release-funds', { token: process.env.CRON_SECRET });

    assert.equal((await withdraw({ currency: 'EUR' })).status, 400);
    const first = (await withdraw()).data;
    const second = (await withdraw()).data;
    assert.equal(first.currency, 'XOF');
    await expectStatus(403, `/v1/admin/withdrawals/${first.id}`, { token: creator.token });
    const { destination } = await expectStatus(200, `/v1/admin/withdrawals/${first.id}`, { token: admin.token });
    assert.equal(destination, '+221770001122');

    const paid = await Promise.all([1, 2, 3].map(() => request(`/v1/admin/withdrawals/${first.id}`, { method: 'PATCH', token: admin.token, body: { action: 'mark_paid' } })));
    assert.deepEqual(paid.map((item) => item.status).sort(), [200, 409, 409]);
    await expectStatus(200, `/v1/admin/withdrawals/${second.id}`, { method: 'PATCH', token: admin.token, body: { action: 'reject', rejectionReason: 'Numéro invalide' } });
    const wallet = await expectStatus(200, '/v1/wallet', { token: creator.token });
    assert.deepEqual([wallet.available, wallet.pending, wallet.totalWithdrawn], [5800, 0, 3000]);
    const audit = await sql`SELECT action, actor_user_id FROM financial_audit_events WHERE entity_id = ${first.id}`;
    assert.ok(audit.some((item) => item.action === 'withdrawal_destination_viewed'));
    assert.ok(audit.every((item) => item.actor_user_id === admin.id));
  },

  async 'contenu archivé, puis restreint'() {
    const admin = await register('client', 'admin');
    await sql`UPDATE users SET role = 'admin' WHERE id = ${admin.id}`;
    const creator = await register('creator');
    const [buyer, stranger] = [await register('client'), await register('client')];
    const productId = await publishProduct(creator);
    await buy(buyer, productId);
    await expectStatus(204, `/v1/products/${productId}`, { method: 'DELETE', token: creator.token });
    assert.equal((await intent(stranger, productId)).status, 404);
    await expectStatus(200, `/v1/product-downloads?id=${productId}`, { token: buyer.token });
    assert.ok((await expectStatus(200, '/v1/library', { token: buyer.token })).productIds.includes(productId));

    const live = await publishProduct(creator);
    const visible = async () => (await request(`/v1/catalog-item?type=product&id=${live}`)).status;
    assert.equal(await visible(), 200);
    const report = (user) => expectStatus(201, '/v1/content-reports', { method: 'POST', token: user.token, body: { targetType: 'product', targetId: live, reason: 'scam' } });
    await report(buyer);
    const { reports } = await expectStatus(200, `/v1/admin/reports?q=${live}`, { token: admin.token });
    const act = (action) => expectStatus(200, `/v1/admin/reports/${reports[0].id}`, { method: 'PATCH', token: admin.token, body: { action } });
    await act('action');
    assert.equal(await visible(), 404);
    assert.equal((await intent(stranger, live)).status, 404);
    await report(stranger); // un nouveau signalement ne lève pas la restriction
    assert.equal(await visible(), 404);
    await act('dismiss');
    assert.equal(await visible(), 200);
  },

  async 'formation : vidéo privée, accès, modification'() {
    const creator = await register('creator');
    const [learner, stranger] = [await register('client'), await register('client')];
    const { course } = await expectStatus(201, '/v1/courses', { method: 'POST', token: creator.token, body: { title: 'Formation test', description: 'Une formation de test complète.', price: 0 } });
    const { module } = await expectStatus(201, `/v1/courses/${course.id}/modules`, { method: 'POST', token: creator.token, body: { title: 'Module 1' } });
    const lessons = `/v1/courses/${course.id}/modules/${module.id}/lessons`;
    const key = `users/${creator.id}/lesson_video/${course.id}.mp4`;
    const addLesson = (videoUri, title = 'Leçon 1') => request(lessons, { method: 'POST', token: creator.token, body: { title, description: '', videoUri, videoName: 'lecon.mp4' } });
    assert.equal((await addLesson(`r2://${key}`)).status, 403);
    assert.equal((await addLesson('file:///data/video.mp4')).status, 400);
    await sql`INSERT INTO uploads (user_id, object_key, original_name, content_type, size, kind, status, expires_at) VALUES (${creator.id}, ${key}, 'lecon.mp4', 'video/mp4', 1000, 'lesson_video', 'uploaded', now())`;
    const { data: { lesson } } = await addLesson(`r2://${key}`);
    assert.deepEqual([lesson.hasVideo, lesson.videoUri], [true, '']);

    await expectStatus(200, `/v1/courses/${course.id}`, { method: 'PUT', token: creator.token, body: { status: 'published' } });
    const open = (user) => request(`/v1/course-lesson?id=${lesson.id}`, { token: user.token });
    assert.equal((await open(stranger)).status, 403);
    await expectStatus(200, '/v1/free-course-enrollment', { method: 'POST', token: learner.token, body: { courseId: course.id } });
    assert.match((await open(learner)).data.lesson.videoUri, /^https:\/\/.*X-Amz-Signature=/);

    const { course: renamed } = await expectStatus(200, `/v1/courses/${course.id}`, { method: 'PUT', token: creator.token, body: { title: 'Nouveau titre', description: 'Une description toute neuve.', price: 5000 } });
    assert.equal(renamed.title, 'Nouveau titre');
    await expectStatus(409, `${lessons}/${lesson.id}`, { method: 'DELETE', token: creator.token });
    const { data: second } = await addLesson('', 'Leçon 2');
    await expectStatus(404, `${lessons}/${second.lesson.id}`, { method: 'DELETE', token: (await register('creator')).token });
    await expectStatus(204, `${lessons}/${second.lesson.id}`, { method: 'DELETE', token: creator.token });

    await expectStatus(204, `/v1/courses/${course.id}`, { method: 'DELETE', token: creator.token });
    assert.equal((await open(learner)).status, 200);
    const { courses } = await expectStatus(200, '/v1/courses?scope=learning', { token: learner.token });
    assert.ok(courses.some((item) => item.id === course.id));
  },

  async 'groupe privé : demande, accord, départ'() {
    const owner = await register('creator');
    const [member, refused] = [await register('client'), await register('client')];
    const { group } = await expectStatus(201, '/v1/groups', { method: 'POST', token: owner.token, body: { name: 'Cercle privé', description: 'Un groupe privé pour les tests.', visibility: 'private' } });
    const join = (user, method = 'POST') => request(`/v1/groups/${group.id}/join`, { method, token: user.token });
    const post = (user) => request(`/v1/groups/${group.id}/posts`, { method: 'POST', token: user.token, body: { content: 'Bonjour à tous' } });
    const view = async (user) => (await expectStatus(200, '/v1/groups', { token: user.token })).groups.find((item) => item.id === group.id);
    const review = (user, userId, action) => request(`/v1/groups/${group.id}/requests`, { method: 'POST', token: user.token, body: { userId, action } });

    assert.equal((await join(member)).data.status, 'requested');
    await join(refused);
    assert.equal((await post(member)).status, 403);
    assert.deepEqual([(await view(member)).joinRequested, (await view(member)).joinRequests.length], [true, 0]);
    assert.equal((await view(owner)).joinRequests.length, 2);
    assert.equal((await review(member, member.id, 'approve')).status, 403);
    assert.equal((await review(owner, member.id, 'approve')).status, 200);
    assert.equal((await review(owner, refused.id, 'reject')).status, 200);
    assert.equal((await review(owner, refused.id, 'approve')).status, 404);
    assert.equal((await post(member)).status, 201);
    assert.equal((await post(refused)).status, 403);
    assert.equal((await join(member, 'DELETE')).status, 204);
    assert.equal((await post(member)).status, 403);
    assert.equal((await join(owner, 'DELETE')).status, 400);
  },

  async 'comptes administrateurs protégés'() {
    const [admin, peer] = [await register('client', 'admin'), await register('client', 'pair')];
    await sql`UPDATE users SET role = 'admin' WHERE id = ANY(${[admin.id, peer.id]}::uuid[])`;
    await expectStatus(400, `/v1/admin/users/${peer.id}`, { method: 'PATCH', token: admin.token, body: { action: 'suspend' } });
    const { users } = await expectStatus(200, `/v1/admin/users?q=${encodeURIComponent(peer.email)}`, { token: admin.token });
    assert.deepEqual([users.length, users[0].isAdmin], [1, true]);
    assert.equal((await expectStatus(200, '/v1/admin/users?q=%25&limit=5', { token: admin.token })).users.length, 0);
    assert.equal((await expectStatus(200, '/v1/admin/users?limit=3', { token: admin.token })).users.length, 3);
  },
};

let failed = 0;
const only = process.env.KREYA_TEST_ONLY;
for (const [name, run] of Object.entries(scenarios)) {
  if (only && !name.includes(only)) continue;
  providerReplies.clear();
  pushed.length = 0;
  try {
    await run();
    console.log(`  ✔ ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`  ✖ ${name}\n    ${error.stack?.split('\n').slice(0, 12).join('\n    ') ?? error}`);
  }
}
mock.close();
mock.closeAllConnections();
process.exitCode = failed ? 1 : 0;
