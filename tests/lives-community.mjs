// Lives (agenda, inscription, salle, paiement, rappels, replay) et communautés (classement, épingles).
// Exécuté par tests/run.mjs sur la base locale en mémoire.
import assert from 'node:assert/strict';

import { neon } from '@neondatabase/serverless';

const api = process.env.KREYA_TEST_API_URL;
if (!process.env.DATABASE_URL?.includes('kreya-local.test')) throw new Error('Ce scénario ne s’exécute que sur la base locale : lance « npm run test:api ».');
const sql = neon(process.env.DATABASE_URL);
const PASSWORD = 'Kreya-test-2026';
const MINUTE = 60_000;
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
  const email = `live-${name}-${Date.now()}-${counter}@example.com`;
  const session = await expectStatus(201, '/v1/auth/register', { method: 'POST', body: { name: `Test ${name} ${counter}`, email, password: PASSWORD, role } });
  return { id: session.user.id, name: `Test ${name} ${counter}`, email, token: session.accessToken };
}

const inMinutes = (minutes) => new Date(Date.now() + minutes * MINUTE).toISOString();
const liveBody = (overrides = {}) => ({ title: `Live questions-réponses ${counter += 1}`, description: 'On répond à toutes vos questions en direct.', startsAt: inMinutes(120), durationMinutes: 60, price: 0, meeting: 'kreya', ...overrides });
const createLive = (creator, overrides) => request('/v1/creator/lives', { method: 'POST', token: creator.token, body: liveBody(overrides) });
const getLive = (id, user) => expectStatus(200, `/v1/lives/${id}`, { token: user?.token }).then((data) => data.live);
const registerFor = (user, id) => request(`/v1/lives/${id}/registration`, { method: 'POST', token: user.token });
const moveStart = (id, minutes) => sql`UPDATE live_events SET starts_at = now() + ${`${minutes} minutes`}::interval WHERE id = ${id}`;
const notificationCount = async (user, text) => (await sql`SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = ${user.id} AND (title ILIKE ${`%${text}%`} OR body ILIKE ${`%${text}%`})`)[0].count;

async function buyLive(buyer, liveId, extra = {}) {
  return request('/v1/payments/intents', {
    method: 'POST', token: buyer.token, headers: { 'X-Idempotency-Key': `live-${counter += 1}-${Date.now()}` },
    body: { itemType: 'live', itemId: liveId, itemTitle: 'x', productId: liveId, productTitle: 'x', creatorName: 'x', buyerId: 'x', countryCode: 'SN', currency: 'XOF', amount: 1, method: { id: 'card' }, customerEmail: buyer.email, ...extra },
  });
}

const scenarios = {
  async 'live gratuit : création, agenda, inscription, salle et places'() {
    const creator = await register('creator');
    const client = await register('client');
    const late = await register('client', 'retard');

    await expectStatus(403, '/v1/creator/lives', { method: 'POST', token: client.token, body: liveBody() });
    await expectCode('DATE_IN_PAST', '/v1/creator/lives', { method: 'POST', token: creator.token, body: liveBody({ startsAt: inMinutes(-10) }) });
    await expectCode('INVALID_URL', '/v1/creator/lives', { method: 'POST', token: creator.token, body: liveBody({ meeting: 'external', meetingUrl: 'http://zoom.us/j/1' }) });
    await expectCode('INVALID_DURATION', '/v1/creator/lives', { method: 'POST', token: creator.token, body: liveBody({ durationMinutes: 5 }) });

    const created = await createLive(creator, { capacity: 1 });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    const live = created.data.live;
    assert.match(live.meetingUrl, /^https:\/\/meet\.jit\.si\/Kreya-[0-9a-f]{24}$/);
    assert.equal(live.meeting, 'kreya');

    // L’agenda est public, mais le lien de la salle n’y figure jamais.
    const { lives } = await expectStatus(200, '/v1/lives');
    const listed = lives.find((item) => item.id === live.id);
    assert.ok(listed, 'le live apparaît dans l’agenda');
    assert.equal(listed.joinUrl, null);
    assert.ok(!JSON.stringify(lives).includes('meet.jit.si'));
    assert.equal(listed.phase, 'upcoming');

    const registered = (await expectStatus(200, `/v1/lives/${live.id}/registration`, { method: 'POST', token: client.token })).live;
    assert.equal(registered.isRegistered, true);
    assert.equal(registered.registeredCount, 1);
    assert.equal(registered.joinUrl, null, 'trop tôt pour entrer');
    await expectCode('LIVE_FULL', `/v1/lives/${live.id}/registration`, { method: 'POST', token: late.token });
    await expectCode('OWN_LIVE', `/v1/lives/${live.id}/registration`, { method: 'POST', token: creator.token });
    assert.equal(await notificationCount(client, 'Inscription confirmée'), 1);

    // 10 minutes avant : la salle s’ouvre pour l’inscrit et l’animateur, pas pour les autres.
    await moveStart(live.id, 10);
    assert.match((await getLive(live.id, client)).joinUrl, /meet\.jit\.si/);
    assert.match((await getLive(live.id, creator)).joinUrl, /meet\.jit\.si/);
    assert.equal((await getLive(live.id, late)).joinUrl, null);
    assert.equal((await getLive(live.id)).joinUrl, null);

    const mine = await expectStatus(200, '/v1/lives?scope=registered', { token: client.token });
    assert.deepEqual(mine.lives.map((item) => item.id), [live.id]);
    await expectStatus(401, '/v1/lives?scope=registered');

    const left = await expectStatus(200, `/v1/lives/${live.id}/registration`, { method: 'DELETE', token: client.token });
    assert.equal(left.live.isRegistered, false);
    assert.equal((await registerFor(late, live.id)).status, 200, 'la place libérée est reprise');
  },

  async 'live de communauté : réservé aux membres, annoncé, agenda du groupe'() {
    const creator = await register('creator');
    const member = await register('client', 'membre');
    const outsider = await register('client', 'dehors');
    const { group } = await expectStatus(201, '/v1/groups', { method: 'POST', token: creator.token, body: { name: 'Cercle des vendeuses', description: 'Un groupe public pour les tests.', visibility: 'public' } });
    await expectStatus(200, `/v1/groups/${group.id}/join`, { method: 'POST', token: member.token });

    const other = await register('creator', 'autre');
    const { group: foreign } = await expectStatus(201, '/v1/groups', { method: 'POST', token: other.token, body: { name: 'Pas à moi', description: 'Un autre groupe pour les tests.', visibility: 'public' } });
    await expectCode('GROUP_NOT_FOUND', '/v1/creator/lives', { method: 'POST', token: creator.token, body: liveBody({ communityId: foreign.id }) });

    const { live } = (await createLive(creator, { communityId: group.id })).data;
    assert.equal(live.community.id, group.id);
    assert.equal(await notificationCount(member, 'Nouveau live dans Cercle des vendeuses'), 1, 'les membres sont prévenus');

    assert.ok(!(await expectStatus(200, '/v1/lives')).lives.some((item) => item.id === live.id), 'pas dans l’agenda public');
    assert.ok((await expectStatus(200, '/v1/lives', { token: member.token })).lives.some((item) => item.id === live.id), 'dans l’agenda du membre');
    assert.deepEqual((await expectStatus(200, `/v1/groups/${group.id}/lives`, { token: member.token })).lives.map((item) => item.id), [live.id]);

    await expectCode('MEMBERS_ONLY', `/v1/lives/${live.id}/registration`, { method: 'POST', token: outsider.token });
    await expectStatus(200, `/v1/lives/${live.id}/registration`, { method: 'POST', token: member.token });
  },

  async 'live payant : réservation, paiement au créateur après le live, remboursement'() {
    const creator = await register('creator');
    const buyer = await register('client', 'acheteuse');
    const { live } = (await createLive(creator, { price: 5000, meeting: 'external', meetingUrl: 'https://zoom.us/j/123456789' })).data;
    assert.equal(live.meeting, 'external');

    await expectCode('PAYMENT_REQUIRED', `/v1/lives/${live.id}/registration`, { method: 'POST', token: buyer.token });
    assert.equal((await buyLive(buyer, live.id, { promoCode: 'NOEL' })).data.code, 'PROMO_NOT_APPLICABLE');
    const intent = await buyLive(buyer, live.id);
    assert.equal(intent.status, 201, JSON.stringify(intent.data));
    await expectStatus(200, '/v1/payments/demo-confirm', { method: 'POST', token: buyer.token, body: { reference: intent.data.providerReference } });

    assert.equal((await getLive(live.id, buyer)).isRegistered, true, 'le paiement inscrit automatiquement');
    assert.equal((await buyLive(buyer, live.id)).data.code, 'ALREADY_OWNED');
    await expectCode('PAID_REGISTRATION', `/v1/lives/${live.id}/registration`, { method: 'DELETE', token: buyer.token });

    const [entry] = await sql`SELECT we.available_at, le.starts_at + le.duration_minutes * interval '1 minute' AS ends_at FROM wallet_entries we JOIN payments p ON p.id = we.payment_id JOIN live_events le ON le.id::text = p.item_id WHERE p.provider_reference = ${intent.data.providerReference} AND we.kind = 'sale_pending'`;
    assert.ok(new Date(entry.available_at) > new Date(entry.ends_at), 'le créateur est payé après la fin du live');

    // Le prix ne change plus une fois des places vendues.
    await expectCode('LIVE_HAS_BUYERS', `/v1/creator/lives/${live.id}`, { method: 'PUT', token: creator.token, body: liveBody({ price: 9000, meeting: 'external', meetingUrl: 'https://zoom.us/j/123456789' }) });

    const admin = await register('client', 'admin');
    await sql`UPDATE users SET role = 'admin' WHERE id = ${admin.id}`;
    const { payments } = await expectStatus(200, `/v1/admin/payments?q=${intent.data.providerReference}`, { token: admin.token });
    await expectStatus(200, `/v1/admin/payments/${payments[0].id}`, { method: 'PATCH', token: admin.token, body: { action: 'refund', reason: 'Live annulé' } });
    assert.equal((await getLive(live.id, buyer)).isRegistered, false, 'le remboursement retire la place');
  },

  async 'live : changement d’horaire, rappel, annulation et replay'() {
    const creator = await register('creator');
    const client = await register('client');
    const { live } = (await createLive(creator)).data;
    await registerFor(client, live.id);

    const moved = await expectStatus(200, `/v1/creator/lives/${live.id}`, { method: 'PUT', token: creator.token, body: liveBody({ title: live.title, startsAt: inMinutes(30) }) });
    assert.equal(moved.live.meetingUrl, live.meetingUrl, 'la salle Kreya est gardée');
    assert.equal(await notificationCount(client, 'change d’horaire'), 1);

    const cron = (token) => request('/v1/cron/live-reminders', { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {} });
    assert.equal((await cron('mauvais')).status, 401);
    const first = await cron(process.env.CRON_SECRET);
    assert.equal(first.status, 200, JSON.stringify(first.data));
    assert.ok(first.data.lives >= 1);
    assert.equal(await notificationCount(client, 'commence dans'), 1);
    await cron(process.env.CRON_SECRET);
    assert.equal(await notificationCount(client, 'commence dans'), 1, 'un seul rappel');

    await expectCode('LIVE_NOT_STARTED', `/v1/creator/lives/${live.id}`, { method: 'PATCH', token: creator.token, body: { action: 'replay', replayUrl: 'https://youtu.be/abc' } });
    await sql`UPDATE live_events SET starts_at = now() - interval '2 hours' WHERE id = ${live.id}`;
    assert.equal((await getLive(live.id, client)).phase, 'ended');
    await expectStatus(200, `/v1/creator/lives/${live.id}`, { method: 'PATCH', token: creator.token, body: { action: 'replay', replayUrl: 'https://youtu.be/abc' } });
    assert.equal((await getLive(live.id, client)).replayUrl, 'https://youtu.be/abc');
    assert.equal((await getLive(live.id)).replayUrl, null, 'le replay est réservé aux inscrits');
    assert.equal(await notificationCount(client, 'replay est disponible'), 1);

    const { live: other } = (await createLive(creator)).data;
    await registerFor(client, other.id);
    await expectStatus(200, `/v1/creator/lives/${other.id}`, { method: 'PATCH', token: creator.token, body: { action: 'cancel' } });
    assert.equal((await getLive(other.id, client)).phase, 'cancelled');
    assert.equal(await notificationCount(client, 'Live annulé'), 1);
    assert.ok(!(await expectStatus(200, '/v1/lives')).lives.some((item) => item.id === other.id));
    await expectCode('LIVE_CANCELLED', `/v1/creator/lives/${other.id}`, { method: 'PUT', token: creator.token, body: liveBody() });
  },

  async 'communauté : classement par points et publications épinglées'() {
    const owner = await register('creator', 'animatrice');
    const alice = await register('client', 'alice');
    const bob = await register('client', 'bob');
    const { group } = await expectStatus(201, '/v1/groups', { method: 'POST', token: owner.token, body: { name: 'Club des créatrices', description: 'Un groupe privé pour les tests.', visibility: 'private' } });
    for (const user of [alice, bob]) {
      await expectStatus(200, `/v1/groups/${group.id}/join`, { method: 'POST', token: user.token });
      await expectStatus(200, `/v1/groups/${group.id}/requests`, { method: 'POST', token: owner.token, body: { userId: user.id, action: 'approve' } });
    }
    const outsider = await register('client', 'dehors');
    await expectStatus(403, `/v1/groups/${group.id}/leaderboard`, { token: outsider.token });

    const post = async (user, content) => (await expectStatus(201, `/v1/groups/${group.id}/posts`, { method: 'POST', token: user.token, body: { content } })).post.id;
    const alicePost = await post(alice, 'Ma première vente aujourd’hui !');
    await post(alice, 'Merci pour vos conseils.');
    await expectStatus(200, `/v1/groups/${group.id}/posts/${alicePost}/like`, { method: 'POST', token: bob.token });
    await expectStatus(200, `/v1/groups/${group.id}/posts/${alicePost}/like`, { method: 'POST', token: alice.token });
    await expectStatus(201, `/v1/groups/${group.id}/posts/${alicePost}/comments`, { method: 'POST', token: bob.token, body: { content: 'Bravo !' } });

    const { leaderboard } = await expectStatus(200, `/v1/groups/${group.id}/leaderboard?period=7d`, { token: bob.token });
    assert.deepEqual(leaderboard.entries.map((entry) => [entry.name, entry.points, entry.rank]), [[alice.name, 5, 1], [bob.name, 1, 2]], '2 publications + 1 j’aime reçu (pas le sien)');
    assert.equal(leaderboard.entries[0].level, 2, '5 points : niveau 2');
    assert.equal(leaderboard.me.userId, bob.id);
    assert.equal(leaderboard.levels.length, 9);
    const ownerView = (await expectStatus(200, `/v1/groups/${group.id}/leaderboard?period=all`, { token: owner.token })).leaderboard;
    assert.equal(ownerView.me, null, 'pas encore de points');

    // Les points de la période ne comptent que l’activité récente.
    await sql`UPDATE community_posts SET created_at = now() - interval '20 days' WHERE group_id = ${group.id}`;
    await sql`UPDATE community_post_likes SET created_at = now() - interval '20 days' WHERE post_id = ${alicePost}`;
    await sql`UPDATE community_comments SET created_at = now() - interval '20 days' WHERE post_id = ${alicePost}`;
    assert.equal((await expectStatus(200, `/v1/groups/${group.id}/leaderboard?period=7d`, { token: bob.token })).leaderboard.entries.length, 0);
    assert.equal((await expectStatus(200, `/v1/groups/${group.id}/leaderboard?period=30d`, { token: bob.token })).leaderboard.entries.length, 2);

    const pin = (user, postId, pinned = true) => request(`/v1/groups/${group.id}/posts/${postId}`, { method: 'PATCH', token: user.token, body: { pinned } });
    assert.equal((await pin(alice, alicePost)).status, 403, 'un membre n’épingle pas');
    assert.equal((await pin(owner, alicePost)).status, 200);
    for (let index = 0; index < 2; index += 1) assert.equal((await pin(owner, await post(owner, `Règle numéro ${index + 1}`))).status, 200);
    assert.equal((await pin(owner, await post(owner, 'Une de trop'))).data.code, 'TOO_MANY_PINNED');
    const view = (await expectStatus(200, '/v1/groups', { token: alice.token })).groups.find((item) => item.id === group.id);
    assert.equal(view.posts[0].pinned, true, 'les épinglées passent en tête');
  },
  async 'boutique publique : chiffres, lives publics, avis et contenus'() {
    const creator = await register('creator', 'vitrine');
    const [ana, ben] = [await register('client', 'ana'), await register('client', 'ben')];
    const slug = (await expectStatus(200, '/v1/creator/shop', { token: creator.token })).profile.slug;

    const productId = `shop-test-${Date.now()}`;
    await sql`INSERT INTO products (id, creator_id, title, description, price, status) VALUES (${productId}, ${creator.id}, 'Guide du budget', 'Un guide simple pour gérer son budget.', 5000, 'published')`;
    await sql`INSERT INTO products (id, creator_id, title, description, price, status) VALUES (${`${productId}-brouillon`}, ${creator.id}, 'Brouillon caché', 'Pas encore publié.', 1000, 'draft')`;
    const [course] = await sql`INSERT INTO courses (creator_id, title, description, price, status) VALUES (${creator.id}, 'Vendre sur WhatsApp', 'Une formation complète pour vendre en ligne.', 15000, 'published') RETURNING id`;
    const [module] = await sql`INSERT INTO course_modules (course_id, title, position) VALUES (${course.id}, 'Les bases', 0) RETURNING id`;
    await sql`INSERT INTO course_lessons (module_id, title, position) VALUES (${module.id}, 'Leçon 1', 0), (${module.id}, 'Leçon 2', 1)`;
    // Ana achète le produit et suit la formation ; Ben ne suit que la formation : 2 clients.
    await sql`INSERT INTO library_items (user_id, product_id) VALUES (${ana.id}, ${productId})`;
    await sql`INSERT INTO course_enrollments (user_id, course_id) VALUES (${ana.id}, ${course.id}), (${ben.id}, ${course.id})`;
    await sql`INSERT INTO reviews (user_id, item_type, item_id, rating, comment) VALUES (${ana.id}, 'product', ${productId}, 5, 'Très clair, je recommande !'), (${ben.id}, 'course', ${course.id}, 4, '')`;

    const group = (await expectStatus(201, '/v1/groups', { method: 'POST', token: creator.token, body: { name: 'Club vitrine', description: 'Un groupe pour tester la vitrine.', visibility: 'public' } })).group;
    await expectStatus(200, `/v1/groups/${group.id}/join`, { method: 'POST', token: ana.token });
    const publicLive = (await createLive(creator)).data.live;
    assert.ok(publicLive?.id, 'live public créé');
    assert.equal((await createLive(creator, { communityId: group.id })).status, 201, 'live réservé à la communauté');

    const shop = (await expectStatus(200, `/v1/shops/${slug}`)).shop;
    assert.deepEqual(shop.products.map((item) => item.title), ['Guide du budget'], 'le brouillon reste caché');
    assert.equal(shop.products[0].buyerCount, 1);
    assert.deepEqual(shop.products[0].rating, { average: 5, count: 1 });
    assert.equal(shop.courses[0].lessonCount, 2);
    assert.equal(shop.courses[0].studentCount, 2);
    assert.deepEqual(shop.stats, { customers: 2, communityMembers: 1, rating: { average: 4.5, count: 2 } });
    assert.deepEqual(shop.lives.map((live) => live.id), [publicLive.id], 'seuls les lives publics sont affichés');
    assert.equal(shop.lives[0].isRegistered, false);
    assert.equal(shop.groups[0].memberCount, 2, 'même total que la page du groupe (animateur compris)');
    assert.equal(shop.reviews.length, 1, 'seuls les avis avec un commentaire');
    assert.equal(shop.reviews[0].firstName, 'Test', 'prénom seulement');
    assert.equal(shop.reviews[0].itemTitle, 'Guide du budget');
    assert.ok(!JSON.stringify(shop).includes(ana.email), 'aucun e-mail dans la boutique');
    assert.ok(Date.parse(shop.memberSince) > 0);

    // Connectée, Ana voit qu’elle est inscrite au live.
    assert.equal((await registerFor(ana, publicLive.id)).status, 200);
    assert.equal((await expectStatus(200, `/v1/shops/${slug}`, { token: ana.token })).shop.lives[0].isRegistered, true);
  },
  async 'recherche globale : créateurs, communautés et lives, sans accents'() {
    const creator = await register('creator', 'aïssatou');
    const viewer = await register('client', 'lectrice');
    await expectStatus(200, '/v1/creator/shop', { token: creator.token });
    const word = `Élégance${counter += 1}`;
    const folded = word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const group = (await expectStatus(201, '/v1/groups', { method: 'POST', token: creator.token, body: { name: `Club ${word}`, description: 'Un groupe public pour la recherche.', visibility: 'public' } })).group;
    await expectStatus(201, '/v1/groups', { method: 'POST', token: creator.token, body: { name: `Cercle secret ${word}`, description: 'Un groupe privé pour la recherche.', visibility: 'private' } });
    const live = (await createLive(creator, { title: `Atelier ${word}` })).data.live;
    assert.equal((await createLive(creator, { title: `Réservé ${word}`, communityId: group.id })).status, 201);
    await sql`INSERT INTO products (id, creator_id, title, description, price, status) VALUES (${`search-${Date.now()}`}, ${creator.id}, ${`Guide ${word}`}, 'Un produit pour la recherche.', 2000, 'published')`;

    // Sans compte, sans accents et en minuscules.
    const found = await expectStatus(200, `/v1/search?q=${encodeURIComponent(folded)}`);
    assert.deepEqual(found.groups.map((item) => item.id), [group.id], 'le groupe privé n’apparaît pas');
    assert.equal(found.groups[0].ownerName, creator.name);
    assert.deepEqual(found.lives.map((item) => item.id), [live.id], 'le live réservé à la communauté n’apparaît pas');
    const byName = await expectStatus(200, `/v1/search?q=${encodeURIComponent('AISSATOU')}`);
    assert.ok(byName.creators.some((item) => item.userId === creator.id && item.contentCount === 1), 'le créateur est trouvé sans accent');
    const catalog = await expectStatus(200, `/v1/catalog?q=${encodeURIComponent(folded)}`);
    assert.deepEqual(catalog.items.map((item) => item.title), [`Guide ${word}`], 'le catalogue ignore aussi les accents');

    // Les caractères spéciaux ne servent pas de joker, et une seule lettre ne cherche rien.
    assert.deepEqual(await expectStatus(200, `/v1/search?q=${encodeURIComponent('%%')}`), { creators: [], groups: [], lives: [] });
    assert.equal((await expectStatus(200, `/v1/catalog?q=${encodeURIComponent('_%')}`)).items.length, 0);
    assert.deepEqual(await expectStatus(200, '/v1/search?q=a'), { creators: [], groups: [], lives: [] });

    // Une personne bloquée disparaît des résultats.
    await expectStatus(200, '/v1/user-blocks', { method: 'POST', token: viewer.token, body: { userId: creator.id, blocked: true } });
    const hidden = await expectStatus(200, `/v1/search?q=${encodeURIComponent(folded)}`, { token: viewer.token });
    assert.equal(hidden.groups.length, 0);
    assert.equal(hidden.lives.length, 0);
    assert.ok(!(await expectStatus(200, '/v1/search?q=aissatou', { token: viewer.token })).creators.some((item) => item.userId === creator.id));
  },

  async 'communauté premium : accès payé une fois, contenu réservé, remboursement'() {
    const creator = await register('creator', 'premium');
    const [buyer, visitor] = [await register('client', 'acheteuse'), await register('client', 'curieuse')];
    const create = (body, token = creator.token) => request('/v1/groups', { method: 'POST', token, body: { name: 'Cercle des pros', description: 'Coaching et entraide pour vendre plus.', visibility: 'premium', ...body } });
    assert.equal((await create({ price: 100 })).data.code, 'INVALID_PRICE');
    assert.equal((await create({ price: 5000 }, buyer.token)).data.code, 'CREATOR_REQUIRED');
    const { group } = (await create({ price: 7500 })).data;
    assert.equal(group.price, 7500);
    assert.equal(group.ownerName, creator.name);
    await expectStatus(201, `/v1/groups/${group.id}/posts`, { method: 'POST', token: creator.token, body: { content: 'Bienvenue dans le cercle premium !' } });

    // Avant paiement : la page se lit sans les messages, et rejoindre demande de payer.
    const outside = (await expectStatus(200, `/v1/groups/${group.id}`, { token: buyer.token })).group;
    assert.equal(outside.posts.length, 0);
    assert.equal(outside.price, 7500);
    await expectCode('PREMIUM_ACCESS_REQUIRED', `/v1/groups/${group.id}/join`, { method: 'POST', token: buyer.token });
    const shop = await sql`SELECT slug FROM creator_profiles WHERE user_id = ${creator.id}`;
    if (shop[0]) assert.equal((await expectStatus(200, `/v1/shops/${shop[0].slug}`)).shop.groups.find((item) => item.id === group.id)?.price, 7500, 'la boutique affiche le prix');

    // Paiement : prix fixé par le serveur, pas de code promo, accès ouvert.
    const buy = (user, extra = {}) => request('/v1/payments/intents', {
      method: 'POST', token: user.token, headers: { 'X-Idempotency-Key': `group-${counter += 1}-${Date.now()}` },
      body: { itemType: 'community', itemId: group.id, itemTitle: 'x', productId: group.id, productTitle: 'x', creatorName: 'x', buyerId: 'x', countryCode: 'SN', currency: 'XOF', amount: 1, method: { id: 'card' }, customerEmail: user.email, ...extra },
    });
    assert.equal((await buy(creator)).data.code, 'OWN_CONTENT');
    assert.equal((await buy(buyer, { promoCode: 'NOEL' })).data.code, 'PROMO_NOT_APPLICABLE');
    const intent = await buy(buyer);
    assert.equal(intent.status, 201, JSON.stringify(intent.data));
    await expectStatus(200, '/v1/payments/demo-confirm', { method: 'POST', token: buyer.token, body: { reference: intent.data.providerReference } });
    const [payment] = await sql`SELECT amount, item_type FROM payments WHERE provider_reference = ${intent.data.providerReference}`;
    assert.deepEqual([Number(payment.amount), payment.item_type], [7500, 'community']);
    const inside = (await expectStatus(200, `/v1/groups/${group.id}`, { token: buyer.token })).group;
    assert.equal(inside.myRole, 'member');
    assert.equal(inside.posts[0].content, 'Bienvenue dans le cercle premium !');
    assert.equal((await buy(buyer)).data.code, 'ALREADY_OWNED');

    // Quitter puis revenir : l’accès payé reste, sans repayer.
    await expectStatus(204, `/v1/groups/${group.id}/join`, { method: 'DELETE', token: buyer.token });
    assert.equal((await expectStatus(200, `/v1/groups/${group.id}`, { token: buyer.token })).group.hasPaidAccess, true, 'l’app sait que l’accès est payé');
    assert.equal(outside.hasPaidAccess, false);
    assert.equal((await buy(buyer)).data.code, 'ALREADY_OWNED');
    await expectStatus(200, `/v1/groups/${group.id}/join`, { method: 'POST', token: buyer.token });
    assert.equal((await expectStatus(200, `/v1/groups/${group.id}`, { token: buyer.token })).group.myRole, 'member');

    // Le visiteur sans accès reste dehors ; un banni ne peut pas acheter.
    await expectCode('PREMIUM_ACCESS_REQUIRED', `/v1/groups/${group.id}/join`, { method: 'POST', token: visitor.token });
    await sql`INSERT INTO community_bans (group_id, user_id, banned_by) VALUES (${group.id}, ${visitor.id}, ${creator.id})`;
    assert.equal((await buy(visitor)).data.code, 'BANNED');

    // Remboursement : la personne quitte la communauté et doit repayer pour revenir.
    const admin = await register('client', 'admin-premium');
    await sql`UPDATE users SET role = 'admin' WHERE id = ${admin.id}`;
    const { payments } = await expectStatus(200, `/v1/admin/payments?q=${intent.data.providerReference}`, { token: admin.token });
    await expectStatus(200, `/v1/admin/payments/${payments[0].id}`, { method: 'PATCH', token: admin.token, body: { action: 'refund', reason: 'Test communauté' } });
    assert.equal((await expectStatus(200, `/v1/groups/${group.id}`, { token: buyer.token })).group.myRole, null, 'le remboursement retire le membre');
    await expectCode('PREMIUM_ACCESS_REQUIRED', `/v1/groups/${group.id}/join`, { method: 'POST', token: buyer.token });
  },

  async 'premiers pas du créateur : chaque étape se coche toute seule'() {
    const creator = await register('creator', 'debutante');
    const client = await register('client', 'premiere');
    const state = async () => Object.fromEntries((await expectStatus(200, '/v1/creator/onboarding', { token: creator.token })).steps.map((step) => [step.id, step.done]));
    await expectStatus(403, '/v1/creator/onboarding', { token: client.token });
    const start = await expectStatus(200, '/v1/creator/onboarding', { token: creator.token });
    assert.ok(start.shopSlug, 'la boutique a un lien à partager');
    assert.deepEqual(await state(), { profile: false, content: false, community: false, live: false, sale: false });

    await sql`UPDATE creator_profiles SET bio = 'Court' WHERE user_id = ${creator.id}`;
    assert.equal((await state()).profile, false, 'une bio trop courte ne compte pas');
    await sql`UPDATE creator_profiles SET bio = 'Je partage mes astuces pour vendre en ligne depuis Dakar.' WHERE user_id = ${creator.id}`;
    const productId = `onboarding-${Date.now()}`;
    await sql`INSERT INTO products (id, creator_id, title, description, price, status) VALUES (${productId}, ${creator.id}, 'Brouillon', 'Pas encore publié.', 1000, 'draft')`;
    assert.equal((await state()).content, false, 'un brouillon ne compte pas');
    await sql`UPDATE products SET status = 'published' WHERE id = ${productId}`;
    await expectStatus(201, '/v1/groups', { method: 'POST', token: creator.token, body: { name: 'Mes clientes', description: 'On échange chaque semaine sur nos ventes.', visibility: 'public' } });
    assert.equal((await createLive(creator)).status, 201);
    assert.deepEqual(await state(), { profile: true, content: true, community: true, live: true, sale: false });
    await sql`INSERT INTO library_items (user_id, product_id) VALUES (${client.id}, ${productId})`;
    assert.equal((await state()).sale, true);
  },
  async 'admin : fiche créateur complète et badge vérifié retirable'() {
    const creator = await register('creator', 'fiche-admin');
    const reporter = await register('client', 'signaleuse');
    const admin = await register('client', 'admin-fiche');
    await sql`UPDATE users SET role = 'admin' WHERE id = ${admin.id}`;
    const { group } = await expectStatus(201, '/v1/groups', { method: 'POST', token: creator.token, body: { name: 'Le salon des pros', description: 'On partage nos meilleures astuces de vente.', visibility: 'public' } });
    await expectStatus(200, `/v1/groups/${group.id}/join`, { method: 'POST', token: reporter.token });
    const { post } = await expectStatus(201, `/v1/groups/${group.id}/posts`, { method: 'POST', token: creator.token, body: { content: 'Bienvenue à toutes et tous dans le salon !' } });
    await expectStatus(201, '/v1/content-reports', { method: 'POST', token: reporter.token, body: { targetType: 'community_post', targetId: post.id, reason: 'harassment' } });

    const path = `/v1/admin/creators/${creator.id}`;
    await expectStatus(403, path, { token: reporter.token });
    const { detail } = await expectStatus(200, path, { token: admin.token });
    assert.deepEqual(detail.communities.map((item) => [item.name, item.memberCount, item.postCount]), [['Le salon des pros', 2, 1]]);
    assert.ok(detail.reports.some((report) => report.targetType === 'community_post' && report.targetId === post.id), 'un signalement sur sa publication apparaît sur sa fiche');
    assert.equal(typeof detail.creator.debtBalance, 'number');
    assert.ok(Array.isArray(detail.nextReleases) && Array.isArray(detail.refunds));

    // Badge vérifié : ajouté, puis retiré, avec notification et journal.
    assert.equal((await expectStatus(200, path, { method: 'PATCH', token: admin.token, body: { action: 'verify' } })).creator.verified, true);
    const removed = (await expectStatus(200, path, { method: 'PATCH', token: admin.token, body: { action: 'unverify' } })).creator;
    assert.equal(removed.verified, false);
    assert.equal(await notificationCount(creator, 'Badge vérifié retiré'), 1);
    assert.equal((await sql`SELECT COUNT(*)::int AS count FROM financial_audit_events WHERE action = 'creator_unverified' AND entity_id = ${creator.id}`)[0].count, 1);
    // Retirer un badge absent ne fait rien de plus.
    await expectStatus(200, path, { method: 'PATCH', token: admin.token, body: { action: 'unverify' } });
    assert.equal(await notificationCount(creator, 'Badge vérifié retiré'), 1);
    await expectStatus(400, path, { method: 'PATCH', token: admin.token, body: { action: 'supprimer' } });
    await expectStatus(403, path, { method: 'PATCH', token: creator.token, body: { action: 'verify' } });
  },
};

let failed = 0;
for (const [name, run] of Object.entries(scenarios)) {
  try { await run(); console.log(`  ✔ ${name}`); }
  catch (error) { failed += 1; console.error(`  ✖ ${name}\n`, error); }
}
if (failed) process.exit(1);
