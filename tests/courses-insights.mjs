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
  async 'questions-réponses : inscrits seulement, créateur prévenu, boîte du créateur'() {
    const creator = await register('creator', 'prof');
    const [ana, ben, stranger] = [await register('client', 'ana'), await register('client', 'ben'), await register('client', 'curieux')];
    const course = await publishCourse(creator);
    await course.publish();
    await buyCourse(ana, course.courseId);
    await buyCourse(ben, course.courseId);
    const lesson = course.lessons[1];
    const base = `/v1/lessons/${lesson}/questions`;
    const notes = async (user, text) => (await sql`SELECT title, route FROM notifications WHERE user_id = ${user.id} AND title ILIKE ${`%${text}%`}`);

    await expectStatus(403, base, { token: stranger.token });
    await expectStatus(403, base, { method: 'POST', token: stranger.token, body: { content: 'Je peux poser une question ?' } });
    await expectStatus(401, base);
    await expectStatus(404, '/v1/lessons/pas-un-id/questions', { token: ana.token });
    assert.equal((await request(base, { method: 'POST', token: ana.token, body: { content: 'a' } })).data.code, 'INVALID_CONTENT');

    const { question } = await expectStatus(201, base, { method: 'POST', token: ana.token, body: { content: '  Comment créer un catalogue avec plus de 50 produits ?  ' } });
    assert.equal(question.content, 'Comment créer un catalogue avec plus de 50 produits ?');
    assert.equal(question.resolved, false);
    assert.equal((await notes(creator, 'Nouvelle question')).length, 1, 'le créateur est prévenu');
    assert.equal((await notes(creator, 'Nouvelle question'))[0].route, '/creator-questions');

    // Boîte du créateur : la question attend une réponse.
    const inbox = (await expectStatus(200, '/v1/creator/questions', { token: creator.token })).questions;
    assert.deepEqual(inbox.map((item) => [item.id, item.lessonTitle]), [[question.id, 'Le catalogue']]);
    await expectStatus(403, '/v1/creator/questions', { token: ana.token });

    // Ben, autre apprenant, répond : Ana est prévenue, la question reste dans la boîte du créateur.
    await expectStatus(201, `${base}/${question.id}/answers`, { method: 'POST', token: ben.token, body: { content: 'Moi j’utilise les collections.' } });
    assert.equal((await notes(ana, 'a répondu')).length, 1);
    assert.equal((await expectStatus(200, '/v1/creator/questions', { token: creator.token })).questions.length, 1);

    // Le créateur répond : sa réponse est marquée, la question sort de sa boîte.
    const { answer } = await expectStatus(201, `${base}/${question.id}/answers`, { method: 'POST', token: creator.token, body: { content: 'Crée des collections par thème, je le montre dans la leçon 3.' } });
    assert.equal(answer.byCreator, true);
    const fromCreator = await notes(ana, '(créateur) a répondu');
    assert.equal(fromCreator.length, 1);
    assert.equal(fromCreator[0].route, `/lesson-player?courseId=${course.courseId}&lessonId=${lesson}`);
    assert.equal((await expectStatus(200, '/v1/creator/questions', { token: creator.token })).questions.length, 0);

    const listed = await expectStatus(200, base, { token: ben.token });
    assert.equal(listed.canManage, false);
    assert.deepEqual(listed.questions[0].answers.map((item) => item.byCreator), [false, true]);
    assert.equal((await expectStatus(200, base, { token: creator.token })).canManage, true);
    assert.equal((await expectStatus(200, `/v1/lessons/${course.lessons[0]}/questions`, { token: ana.token })).questions.length, 0, 'chaque leçon a ses questions');

    // Résoudre : l’auteur ou le créateur, pas un autre apprenant.
    await expectStatus(403, `${base}/${question.id}`, { method: 'PATCH', token: ben.token, body: { resolved: true } });
    await expectStatus(200, `${base}/${question.id}`, { method: 'PATCH', token: ana.token, body: { resolved: true } });
    const { question: open } = await expectStatus(201, base, { method: 'POST', token: ben.token, body: { content: 'Et pour les prix en plusieurs devises ?' } });
    const order = (await expectStatus(200, base, { token: ana.token })).questions;
    assert.deepEqual(order.map((item) => item.resolved), [false, true], 'les questions ouvertes d’abord');

    // Supprimer : sa propre réponse, ou tout pour le créateur.
    const benAnswer = order[1].answers.find((item) => !item.byCreator);
    await expectStatus(403, `${base}/${question.id}/answers/${benAnswer.id}`, { method: 'DELETE', token: ana.token });
    await expectStatus(204, `${base}/${question.id}/answers/${benAnswer.id}`, { method: 'DELETE', token: ben.token });
    await expectStatus(403, `${base}/${open.id}`, { method: 'DELETE', token: ana.token });
    await expectStatus(204, `${base}/${open.id}`, { method: 'DELETE', token: creator.token });
    const after = (await expectStatus(200, base, { token: ana.token })).questions;
    assert.deepEqual(after.map((item) => [item.id, item.answers.length]), [[question.id, 1]]);

    // Signaler à l’équipe Kreya : jamais son propre message ; masqué si l’admin retient le signalement.
    const reportQa = (user, targetType, targetId) => request('/v1/content-reports', { method: 'POST', token: user.token, body: { targetType, targetId, reason: 'harassment' } });
    assert.equal((await reportQa(ana, 'lesson_question', question.id)).data.code, 'CANNOT_REPORT_OWN_CONTENT');
    assert.equal((await reportQa(ben, 'lesson_question', question.id)).status, 201);
    assert.equal((await reportQa(ben, 'lesson_answer', after[0].answers[0].id)).status, 201);
    assert.equal((await reportQa(ben, 'lesson_answer', '00000000-0000-0000-0000-000000000000')).status, 404);
    const moderator = await register('client', 'modo');
    await sql`UPDATE users SET role = 'admin' WHERE id = ${moderator.id}`;
    const queue = (await expectStatus(200, `/v1/admin/reports?q=${question.id}`, { token: moderator.token })).reports;
    assert.equal(queue.length, 1);
    assert.equal(queue[0].targetTitle, question.content);
    assert.equal(queue[0].owner.id, ana.id);
    const answerReport = (await expectStatus(200, `/v1/admin/reports?q=${after[0].answers[0].id}`, { token: moderator.token })).reports[0];
    assert.equal(answerReport.owner.id, creator.id);
    await expectStatus(200, `/v1/admin/reports/${answerReport.id}`, { method: 'PATCH', token: moderator.token, body: { action: 'action' } });
    assert.equal((await expectStatus(200, base, { token: ben.token })).questions[0].answers.length, 0, 'la réponse masquée disparaît');
    await expectStatus(200, `/v1/admin/reports/${queue[0].id}`, { method: 'PATCH', token: moderator.token, body: { action: 'action' } });
    assert.equal((await expectStatus(200, base, { token: ben.token })).questions.length, 0, 'la question masquée disparaît');
    assert.equal((await notes(ana, 'Contenu retiré')).length, 1, 'l’autrice est prévenue');
    await expectStatus(200, `/v1/admin/reports/${queue[0].id}`, { method: 'PATCH', token: moderator.token, body: { action: 'dismiss' } });
    assert.equal((await expectStatus(200, base, { token: ben.token })).questions.length, 1, 'classé sans suite : elle revient');

    // Limite : 10 questions par heure (la question supprimée ne compte plus).
    for (let index = 0; index < 10; index += 1) await expectStatus(201, base, { method: 'POST', token: ben.token, body: { content: `Question numéro ${index + 2}` } });
    assert.equal((await request(base, { method: 'POST', token: ben.token, body: { content: 'Une de trop ?' } })).status, 429);
  },

  async 'quiz : bonnes réponses cachées, note, leçon validée et certificat'() {
    const creator = await register('creator', 'quizprof');
    const [ana, stranger] = [await register('client', 'quizana'), await register('client', 'quizcurieux')];
    const course = await publishCourse(creator);
    await course.publish();
    await buyCourse(ana, course.courseId);
    const lesson = course.lessons[1];
    const base = `/v1/lessons/${lesson}/quiz`;
    const quiz = [
      { prompt: 'Combien de photos pour commencer ?', options: ['1', '5 à 8', '50'], correctIndex: 1, explanation: 'Tes meilleures ventes d’abord.' },
      { prompt: 'Où mettre le prix ?', options: ['Dans la description', 'Nulle part'], correctIndex: 0, explanation: '' },
      { prompt: 'Faut-il répondre vite ?', options: ['Oui', 'Non', 'Peu importe'], correctIndex: 0, explanation: 'Un client attend rarement.' },
    ];
    const code = async (body, token = creator.token) => (await request(base, { method: 'PUT', token, body })).data.code;

    assert.equal(await code({ questions: [{ ...quiz[0], correctIndex: 3 }] }), 'INVALID_QUIZ_ANSWER');
    assert.equal(await code({ questions: [{ ...quiz[0], options: ['Oui', ' oui '] }] }), 'DUPLICATE_QUIZ_OPTIONS');
    assert.equal(await code({ questions: [{ ...quiz[0], options: ['Seule'] }] }), 'INVALID_QUIZ_OPTIONS');
    assert.equal(await code({ questions: Array(21).fill(quiz[0]) }), 'QUIZ_TOO_LONG');
    assert.equal(await code({ questions: quiz }, ana.token), 'NOT_COURSE_OWNER');
    await expectStatus(403, base, { token: stranger.token });
    const saved = await expectStatus(200, base, { method: 'PUT', token: creator.token, body: { questions: quiz } });
    assert.equal(saved.questions[1].correctIndex, 0, 'le créateur voit les bonnes réponses');

    // L’apprenant ne reçoit ni les bonnes réponses ni les explications.
    const seen = await expectStatus(200, base, { token: ana.token });
    assert.equal(seen.canManage, false);
    assert.equal(seen.passPercent, 70);
    assert.equal(seen.result, null);
    assert.ok(seen.questions.every((item) => item.correctIndex === undefined && item.explanation === undefined));
    const outline = (await expectStatus(200, `/v1/course-outline?id=${course.courseId}`)).outline;
    assert.deepEqual(outline.modules[0].lessons.map((item) => item.quizCount), [0, 3], 'le programme signale le quiz');

    // Premier essai raté : correction complète, la leçon n’est pas cochée.
    const attempts = `${base}/attempts`;
    assert.equal((await request(attempts, { method: 'POST', token: ana.token, body: { answers: [1, 0] } })).data.code, 'INVALID_QUIZ_ANSWERS');
    assert.equal((await request(attempts, { method: 'POST', token: ana.token, body: { answers: [1, 0, 9] } })).data.code, 'INVALID_QUIZ_ANSWERS');
    const failed = await expectStatus(201, attempts, { method: 'POST', token: ana.token, body: { answers: [0, 0, 1] } });
    assert.deepEqual([failed.score, failed.total, failed.passed, failed.lessonCompleted], [1, 3, false, false]);
    assert.deepEqual(failed.corrections.map((item) => [item.correct, item.correctIndex]), [[false, 1], [true, 0], [false, 0]]);
    assert.equal(failed.corrections[0].explanation, 'Tes meilleures ventes d’abord.');
    assert.equal((await request(attempts, { method: 'POST', token: ana.token, body: { answers: [1, 0, 0] } })).status, 429, 'pas d’essais en rafale');
    const cooldown = () => sql`UPDATE lesson_quiz_results SET last_at = now() - interval '1 minute' WHERE lesson_id = ${lesson}`;
    await cooldown();

    // Réussi après la première leçon : la leçon est cochée et la formation terminée.
    await expectStatus(200, '/v1/course-progress', { method: 'POST', token: ana.token, body: { lessonId: course.lessons[0], completed: true } });
    const passed = await expectStatus(201, attempts, { method: 'POST', token: ana.token, body: { answers: [1, 0, 0] } });
    assert.deepEqual([passed.score, passed.passed, passed.lessonCompleted, passed.result.attempts], [3, true, true, 2]);
    assert.ok(passed.certificate?.id, 'le certificat est délivré');
    assert.ok((await expectStatus(200, '/v1/course-progress', { token: ana.token })).completedLessonIds.includes(lesson));

    // La meilleure note reste, même après un essai moins bon.
    await cooldown();
    const worse = await expectStatus(201, attempts, { method: 'POST', token: ana.token, body: { answers: [0, 1, 1] } });
    assert.deepEqual([worse.result.bestScore, worse.result.lastScore, worse.result.passed], [3, 0, true]);

    // Réenregistrer le même quiz garde les notes ; le changer les remet à zéro.
    await expectStatus(200, base, { method: 'PUT', token: creator.token, body: { questions: quiz } });
    assert.equal((await expectStatus(200, base, { token: ana.token })).result.bestScore, 3);
    await expectStatus(200, base, { method: 'PUT', token: creator.token, body: { questions: quiz.slice(0, 2) } });
    assert.equal((await expectStatus(200, base, { token: ana.token })).result, null);

    // Le créateur peut s’entraîner sans cocher la leçon ; un quiz vide est retiré.
    const own = await expectStatus(201, attempts, { method: 'POST', token: creator.token, body: { answers: [1, 0] } });
    assert.deepEqual([own.passed, own.lessonCompleted], [true, false]);
    await expectStatus(200, base, { method: 'PUT', token: creator.token, body: { questions: [] } });
    assert.equal((await expectStatus(200, base, { token: ana.token })).questions.length, 0);
    assert.equal((await request(attempts, { method: 'POST', token: ana.token, body: { answers: [] } })).status, 404);
  },

  async 'notes de leçon : privées, triées par moment, modifiables et regroupées par formation'() {
    const creator = await register('creator', 'noteprof');
    const [ana, bob, stranger] = [await register('client', 'noteana'), await register('client', 'notebob'), await register('client', 'notecurieux')];
    const course = await publishCourse(creator);
    await course.publish();
    await buyCourse(ana, course.courseId);
    await buyCourse(bob, course.courseId);
    const [first, second] = course.lessons;

    // Sans accès à la formation, pas de notes possibles.
    await expectStatus(403, `/v1/lessons/${first}/notes`, { token: stranger.token });
    await expectStatus(403, `/v1/lessons/${first}/notes`, { method: 'POST', token: stranger.token, body: { content: 'Je ne suis pas inscrit' } });
    await expectStatus(403, `/v1/courses/${course.courseId}/notes`, { token: stranger.token });
    await expectStatus(401, `/v1/lessons/${first}/notes`);

    // Contenu et moment de vidéo contrôlés.
    await expectStatus(400, `/v1/lessons/${first}/notes`, { method: 'POST', token: ana.token, body: { content: '   ' } });
    await expectStatus(400, `/v1/lessons/${first}/notes`, { method: 'POST', token: ana.token, body: { content: 'x'.repeat(2001) } });
    await expectStatus(400, `/v1/lessons/${first}/notes`, { method: 'POST', token: ana.token, body: { content: 'ok', positionSeconds: -4 } });
    await expectStatus(400, `/v1/lessons/${first}/notes`, { method: 'POST', token: ana.token, body: { content: 'ok', positionSeconds: 'midi' } });

    const late = (await expectStatus(201, `/v1/lessons/${first}/notes`, { method: 'POST', token: ana.token, body: { content: 'Relancer après 48 h', positionSeconds: 135.8 } })).note;
    assert.equal(late.positionSeconds, 135, 'le moment est arrondi à la seconde');
    const free = (await expectStatus(201, `/v1/lessons/${first}/notes`, { method: 'POST', token: ana.token, body: { content: '  Idée générale  ' } })).note;
    assert.equal(free.content, 'Idée générale');
    assert.equal(free.positionSeconds, null);
    await expectStatus(201, `/v1/lessons/${first}/notes`, { method: 'POST', token: ana.token, body: { content: 'Se présenter en une phrase', positionSeconds: 12 } });
    await expectStatus(201, `/v1/lessons/${second}/notes`, { method: 'POST', token: ana.token, body: { content: 'Photos sur fond clair', positionSeconds: 3 } });
    await expectStatus(201, `/v1/lessons/${first}/notes`, { method: 'POST', token: bob.token, body: { content: 'Note de Bob' } });

    // Ordre : par moment de la vidéo, les notes sans moment à la fin ; jamais celles des autres.
    const anaNotes = (await expectStatus(200, `/v1/lessons/${first}/notes`, { token: ana.token })).notes;
    assert.deepEqual(anaNotes.map((note) => note.content), ['Se présenter en une phrase', 'Relancer après 48 h', 'Idée générale']);
    const bobNotes = (await expectStatus(200, `/v1/lessons/${first}/notes`, { token: bob.token })).notes;
    assert.deepEqual(bobNotes.map((note) => note.content), ['Note de Bob'], 'chacun ne voit que ses notes');

    // Seule l’autrice modifie ou supprime sa note.
    await expectStatus(404, `/v1/notes/${late.id}`, { method: 'PATCH', token: bob.token, body: { content: 'piratée' } });
    await expectStatus(404, `/v1/notes/${late.id}`, { method: 'DELETE', token: bob.token });
    await expectStatus(404, '/v1/notes/pas-un-id', { method: 'DELETE', token: ana.token });
    const edited = (await expectStatus(200, `/v1/notes/${late.id}`, { method: 'PATCH', token: ana.token, body: { content: 'Relancer après 24 h' } })).note;
    assert.equal(edited.content, 'Relancer après 24 h');
    assert.equal(edited.positionSeconds, 135, 'modifier le texte garde le moment');
    await expectStatus(200, `/v1/notes/${free.id}`, { method: 'DELETE', token: ana.token });
    await expectStatus(404, `/v1/notes/${free.id}`, { method: 'DELETE', token: ana.token });

    // Vue d’ensemble de la formation, dans l’ordre du programme.
    const overview = await expectStatus(200, `/v1/courses/${course.courseId}/notes`, { token: ana.token });
    assert.equal(overview.total, 3);
    assert.deepEqual(overview.lessons.map((group) => [group.lessonTitle, group.notes.length]), [['Bienvenue', 2], ['Le catalogue', 1]]);
    assert.equal(overview.lessons[0].moduleTitle, 'Les bases');
    const creatorView = await expectStatus(200, `/v1/courses/${course.courseId}/notes`, { token: creator.token });
    assert.equal(creatorView.total, 0, 'le créateur ne lit pas les notes des apprenants');
  },
};

let failed = 0;
for (const [name, run] of Object.entries(scenarios)) {
  try { await run(); console.log(`  ✔ ${name}`); }
  catch (error) { failed += 1; console.error(`  ✖ ${name}\n`, error); }
}
if (failed) process.exit(1);
