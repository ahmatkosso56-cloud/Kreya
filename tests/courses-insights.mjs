// Formations (aperçus, programme, certificats) et outils créateur (clients, trophées).
// Exécuté par tests/run.mjs sur la base locale en mémoire.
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

async function register(role, name = role) {
  counter += 1;
  const email = `course-${name}-${Date.now()}-${counter}@example.com`;
  const session = await expectStatus(201, '/v1/auth/register', { method: 'POST', body: { name: `Test ${name}`, email, password: PASSWORD, role } });
  return { id: session.user.id, name: `Test ${name}`, email, token: session.accessToken };
}

/** Formation publiée avec deux leçons ; la première est en aperçu gratuit. */
async function publishCourse(creator, price = 15_000) {
  const { course } = await expectStatus(201, '/v1/courses', {
    method: 'POST', token: creator.token,
    body: { title: `Vendre sur WhatsApp ${counter += 1}`, description: 'Une formation créée pour les tests automatiques.', price, learningOutcomes: ['Créer un catalogue WhatsApp', '  Répondre vite aux clients  ', ''], requirements: ['Avoir un smartphone'] },
  });
  assert.deepEqual(course.learningOutcomes, ['Créer un catalogue WhatsApp', 'Répondre vite aux clients'], 'les points sont nettoyés');
  const base = `/v1/courses/${course.id}/modules`;
  const { module } = await expectStatus(201, base, { method: 'POST', token: creator.token, body: { title: 'Les bases' } });
  const lessons = [];
  for (const title of ['Bienvenue', 'Le catalogue']) {
    const created = await expectStatus(201, `${base}/${module.id}/lessons`, { method: 'POST', token: creator.token, body: { title, description: '', videoUri: 'https://videos.example.com/lecon.mp4', videoName: 'lecon.mp4' } });
    lessons.push(created.lesson.id);
  }
  await expectStatus(200, `${base}/${module.id}/lessons/${lessons[0]}`, { method: 'PATCH', token: creator.token, body: { isPreview: true } });
  return { courseId: course.id, moduleId: module.id, lessons, publish: () => expectStatus(200, `/v1/courses/${course.id}`, { method: 'PUT', token: creator.token, body: { status: 'published' } }) };
}

async function buyCourse(buyer, courseId) {
  const created = await request('/v1/payments/intents', {
    method: 'POST', token: buyer.token, headers: { 'X-Idempotency-Key': `course-${counter += 1}-${Date.now()}` },
    body: { itemType: 'course', itemId: courseId, itemTitle: 'x', productId: courseId, productTitle: 'x', creatorName: 'x', buyerId: 'x', countryCode: 'SN', currency: 'XOF', amount: 1, method: { id: 'card' }, customerEmail: buyer.email },
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  await expectStatus(200, '/v1/payments/demo-confirm', { method: 'POST', token: buyer.token, body: { reference: created.data.providerReference } });
  return created.data.providerReference;
}

const complete = (user, lessonId, completed = true) => expectStatus(200, '/v1/course-progress', { method: 'POST', token: user.token, body: { lessonId, completed } });

const scenarios = {
  async 'formations : objectifs, programme public et aperçus gratuits'() {
    const creator = await register('creator');
    const other = await register('creator', 'autre');
    const tooMany = Array.from({ length: 9 }, (_, index) => `Point numéro ${index + 1}`);
    await expectStatus(400, '/v1/courses', { method: 'POST', token: creator.token, body: { title: 'Trop de points', description: 'Une description assez longue.', price: 0, learningOutcomes: tooMany } });
    await expectStatus(400, '/v1/courses', { method: 'POST', token: creator.token, body: { title: 'Mauvais type', description: 'Une description assez longue.', price: 0, requirements: 'pas une liste' } });

    const course = await publishCourse(creator);
    await expectStatus(404, `/v1/course-outline?id=${course.courseId}`);
    await expectStatus(404, `/v1/course-lesson-preview?id=${course.lessons[0]}`, {});
    await course.publish();

    const { outline } = await expectStatus(200, `/v1/course-outline?id=${course.courseId}`);
    assert.deepEqual(outline.requirements, ['Avoir un smartphone']);
    assert.equal(outline.modules[0].lessons.length, 2);
    assert.deepEqual(outline.modules[0].lessons.map((lesson) => lesson.isPreview), [true, false]);
    assert.ok(!JSON.stringify(outline).includes('videos.example.com'), 'le programme public ne donne aucune vidéo');

    const preview = await expectStatus(200, `/v1/course-lesson-preview?id=${course.lessons[0]}`);
    assert.equal(preview.courseId, course.courseId);
    assert.equal(preview.lesson.videoUri, 'https://videos.example.com/lecon.mp4');
    await expectStatus(404, `/v1/course-lesson-preview?id=${course.lessons[1]}`);
    await expectStatus(404, '/v1/course-lesson-preview?id=pas-un-id');

    const path = `/v1/courses/${course.courseId}/modules/${course.moduleId}/lessons/${course.lessons[1]}`;
    await expectStatus(404, path, { method: 'PATCH', token: other.token, body: { isPreview: true } });
    await expectStatus(400, path, { method: 'PATCH', token: creator.token, body: { isPreview: 'oui' } });

    // Modifier la présentation sans envoyer les listes les garde ; les envoyer les remplace.
    const details = { title: 'Vendre sur WhatsApp', description: 'Une formation créée pour les tests automatiques.', price: 15_000 };
    let updated = await expectStatus(200, `/v1/courses/${course.courseId}`, { method: 'PUT', token: creator.token, body: details });
    assert.deepEqual(updated.course.requirements, ['Avoir un smartphone']);
    updated = await expectStatus(200, `/v1/courses/${course.courseId}`, { method: 'PUT', token: creator.token, body: { ...details, requirements: [] } });
    assert.deepEqual(updated.course.requirements, []);
  },

  async 'certificat : délivré à la fin, public, retiré au remboursement'() {
    const creator = await register('creator');
    const buyer = await register('client');
    const stranger = await register('client', 'curieux');
    const course = await publishCourse(creator);
    await course.publish();

    await expectStatus(403, '/v1/course-progress', { method: 'POST', token: stranger.token, body: { lessonId: course.lessons[0], completed: true } });
    const reference = await buyCourse(buyer, course.courseId);

    assert.equal((await complete(buyer, course.lessons[0])).certificate, null, 'pas de certificat à mi-parcours');
    await expectStatus(409, '/v1/certificates', { method: 'POST', token: buyer.token, body: { courseId: course.courseId } });
    const { certificate } = await complete(buyer, course.lessons[1]);
    assert.ok(certificate?.id, 'certificat délivré à la dernière leçon');
    assert.equal(certificate.learnerName, buyer.name);
    assert.equal(certificate.lessonCount, 2);

    // Décocher puis recocher une leçon ne crée pas de doublon.
    await complete(buyer, course.lessons[1], false);
    assert.equal((await complete(buyer, course.lessons[1])).certificate.id, certificate.id);
    assert.equal((await expectStatus(200, '/v1/certificates', { method: 'POST', token: buyer.token, body: { courseId: course.courseId } })).certificate.id, certificate.id);

    // Progression : leçons dans l’ordre et dates d’activité récentes (série de jours).
    const progress = await expectStatus(200, '/v1/course-progress', { token: buyer.token });
    assert.deepEqual(progress.completedLessonIds, [course.lessons[0], course.lessons[1]]);
    assert.equal(progress.activity.length, 2);
    assert.ok(progress.activity.every((iso) => Date.now() - Date.parse(iso) < 60_000), 'dates ISO récentes');
    await sql`UPDATE course_progress SET completed_at = now() - interval '90 days' WHERE user_id = ${buyer.id} AND lesson_id = ${course.lessons[0]}`;
    assert.equal((await expectStatus(200, '/v1/course-progress', { token: buyer.token })).activity.length, 1, 'au-delà de 60 jours : plus dans l’activité');
    assert.deepEqual((await expectStatus(200, '/v1/course-progress', { token: stranger.token })).activity, []);

    const mine = await expectStatus(200, '/v1/certificates', { token: buyer.token });
    assert.deepEqual(mine.certificates.map((item) => item.id), [certificate.id]);
    assert.equal((await expectStatus(200, '/v1/certificates', { token: stranger.token })).certificates.length, 0);

    // La vérification publique marche sans compte et n’expose rien d’autre que le certificat.
    const verified = await expectStatus(200, `/v1/certificates/${certificate.id}`);
    assert.equal(verified.certificate.courseTitle.startsWith('Vendre sur WhatsApp'), true);
    assert.ok(!JSON.stringify(verified).includes(buyer.email));
    await expectStatus(404, '/v1/certificates/pas-un-id');
    await expectStatus(404, '/v1/certificates/00000000-0000-4000-8000-000000000000');

    // Le créateur ne se délivre pas de certificat sur sa propre formation.
    await complete(creator, course.lessons[0]);
    assert.equal((await complete(creator, course.lessons[1])).certificate, null);

    const admin = await register('client', 'admin');
    await sql`UPDATE users SET role = 'admin' WHERE id = ${admin.id}`;
    const { payments } = await expectStatus(200, `/v1/admin/payments?q=${reference}`, { token: admin.token });
    await expectStatus(200, `/v1/admin/payments/${payments[0].id}`, { method: 'PATCH', token: admin.token, body: { action: 'refund', reason: 'Test certificat' } });
    await expectStatus(404, `/v1/certificates/${certificate.id}`);
  },

  async 'créateur : liste de clients sans e-mail et trophées'() {
    const creator = await register('creator');
    const buyer = await register('client', 'fidele');
    const course = await publishCourse(creator, 10_000);
    await course.publish();

    await expectStatus(403, '/v1/creator/customers', { token: buyer.token });
    await expectStatus(403, '/v1/creator/trophies', { token: buyer.token });
    assert.equal((await expectStatus(200, '/v1/creator/customers', { token: creator.token })).customers.length, 0);

    await buyCourse(buyer, course.courseId);
    const { customers } = await expectStatus(200, '/v1/creator/customers', { token: creator.token });
    assert.equal(customers.length, 1);
    assert.equal(customers[0].name, buyer.name);
    assert.equal(customers[0].itemCount, 1);
    assert.deepEqual(customers[0].spent, [{ currency: 'XOF', amount: 10_000 }]);
    assert.ok(!JSON.stringify(customers).includes(buyer.email), 'l’e-mail du client n’est jamais transmis');

    for (const lessonId of course.lessons) await complete(buyer, lessonId);
    const { trophies } = await expectStatus(200, '/v1/creator/trophies', { token: creator.token });
    const unlocked = trophies.filter((trophy) => trophy.achieved).map((trophy) => trophy.id);
    assert.deepEqual(unlocked.sort(), ['first-content', 'first-graduate', 'first-sale']);
    const sales10 = trophies.find((trophy) => trophy.id === 'sales-10');
    assert.equal(sales10.current, 1);
    assert.equal(sales10.target, 10);

    // Un compte supprimé disparaît de la liste.
    await sql`UPDATE users SET deleted_at = now() WHERE id = ${buyer.id}`;
    assert.equal((await expectStatus(200, '/v1/creator/customers', { token: creator.token })).customers.length, 0);
  },
};

let failed = 0;
for (const [name, run] of Object.entries(scenarios)) {
  try { await run(); console.log(`  ✔ ${name}`); }
  catch (error) { failed += 1; console.error(`  ✖ ${name}\n`, error); }
}
if (failed) process.exit(1);
