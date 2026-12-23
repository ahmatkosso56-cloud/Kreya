// Remplit la base locale en mémoire pour « npm run dev:local ». Ne touche jamais la vraie base.
import { neon } from '@neondatabase/serverless';

export const DEMO_PASSWORD = 'Kreya-demo-2026';
export const DEMO_ACCOUNTS = { Apprenante: 'mariam@kreya.test', Créatrice: 'aicha@kreya.test', 'Seconde créatrice': 'fatou@kreya.test', Admin: 'admin@kreya.test' };

export async function seedDemo(api, databaseUrl) {
  if (!databaseUrl.includes('kreya-local.test')) throw new Error('Le jeu de démonstration est réservé à la base locale.');
  const sql = neon(databaseUrl);

  async function call(path, { token, method = 'POST', body, headers } = {}) {
    const response = await fetch(`${api}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body && JSON.stringify(body) });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(`Démo ${path} : ${response.status} ${JSON.stringify(data)}`);
    return data;
  }
  const register = async (name, email, role) => (await call('/v1/auth/register', { body: { name, email, password: DEMO_PASSWORD, role } }));

  const aicha = await register('Aïcha Digital', DEMO_ACCOUNTS.Créatrice, 'creator');
  const mariam = await register('Mariam Diallo', DEMO_ACCOUNTS.Apprenante, 'client');
  const admin = await register('Équipe Kreya', DEMO_ACCOUNTS.Admin, 'client');
  await sql`UPDATE users SET role = 'admin' WHERE id = ${admin.user.id}`;
  const creator = { token: aicha.accessToken };
  const buyer = { token: mariam.accessToken };

  const products = [];
  for (const [title, category, price] of [['Lance ton business depuis ton téléphone', 'business', 12500], ['50 modèles Canva pour vendre', 'design', 7500], ['Checklist : ta première offre', 'entrepreneuriat', 0]]) {
    const { product } = await call('/v1/products', { ...creator, body: { title, description: 'Une méthode claire, pas à pas, avec des exemples prêts à utiliser.', category, price, isFree: price === 0, coverUri: null, attachment: null } });
    const key = `users/${aicha.user.id}/product_file/${product.id}.pdf`;
    await sql`UPDATE products SET attachment = ${JSON.stringify({ name: 'guide.pdf', uri: `r2://${key}`, storageKey: key, mimeType: 'application/pdf', size: 248_000 })}::jsonb WHERE id = ${product.id}`;
    await call(`/v1/products/${product.id}`, { ...creator, method: 'PUT', body: { status: 'published' } });
    products.push(product.id);
  }

  const { course } = await call('/v1/courses', { ...creator, body: { title: 'Vendre sur WhatsApp', description: 'Du premier message à la commande payée, en leçons courtes.', price: 15000, learningOutcomes: ['Préparer un profil WhatsApp Business qui inspire confiance', 'Écrire un premier message qui donne envie de répondre', 'Transformer une conversation en commande payée'], requirements: ['Un smartphone avec WhatsApp', 'Un produit ou un service à vendre'] } });
  const { module } = await call(`/v1/courses/${course.id}/modules`, { ...creator, body: { title: 'Bien démarrer' } });
  for (const [index, title] of ['Préparer son profil', 'Écrire un premier message'].entries()) {
    const { lesson } = await call(`/v1/courses/${course.id}/modules/${module.id}/lessons`, { ...creator, body: { title, description: 'Regarde, puis applique tout de suite.', videoUri: '', videoName: '' } });
    // La première leçon est en aperçu gratuit.
    if (index === 0) await call(`/v1/courses/${course.id}/modules/${module.id}/lessons/${lesson.id}`, { ...creator, method: 'PATCH', body: { isPreview: true } });
  }
  await call(`/v1/courses/${course.id}`, { ...creator, method: 'PUT', body: { status: 'published' } });

  // Une communauté premium d’Aïcha : accès payé une fois.
  const { group: premium } = await call('/v1/groups', { ...creator, body: { name: 'Le cercle des vendeuses pro', description: 'Coaching chaque semaine, retours sur tes visuels et lives réservés aux membres.', visibility: 'premium', price: 5000 } });
  await call(`/v1/groups/${premium.id}/posts`, { ...creator, body: { content: 'Bienvenue dans le cercle ! Présente ta boutique en une phrase 👇' } });
  const { group } = await call('/v1/groups', { ...creator, body: { name: 'Les vendeuses du net', description: 'On partage nos ventes et nos questions chaque semaine.', visibility: 'private' } });
  await call(`/v1/groups/${group.id}/join`, buyer);
  await call(`/v1/groups/${group.id}/requests`, { ...creator, body: { userId: mariam.user.id, action: 'approve' } });

  // Une seconde créatrice et une communauté publique, pour que le fil et le classement vivent.
  const fatou = await register('Fatou Ndiaye', 'fatou@kreya.test', 'creator');
  const host = { token: fatou.accessToken };
  const { group: openGroup } = await call('/v1/groups', { ...host, body: { name: 'Créatrices de contenu', description: 'Idées de vidéos, retours sur nos posts et défis de la semaine.', visibility: 'public' } });
  await call(`/v1/groups/${openGroup.id}/join`, buyer);
  await call(`/v1/groups/${openGroup.id}/join`, creator);
  const posts = [
    [host, openGroup.id, 'Bienvenue à toutes ! Présentez-vous en une phrase : ce que vous créez et ce que vous voulez apprendre ici.'],
    [buyer, openGroup.id, 'Mariam, de Dakar. Je lance une petite boutique de bijoux et je veux apprendre à filmer mes produits.'],
    [creator, openGroup.id, 'Astuce du jour : filmez près d’une fenêtre, la lumière naturelle fait tout le travail.'],
    [creator, group.id, 'Cette semaine : partagez votre meilleure vente et ce qui a déclenché l’achat.'],
    [buyer, group.id, 'Première commande grâce au message d’accueil de la leçon 2. Merci !'],
  ];
  const postIds = [];
  for (const [who, groupId, content] of posts) postIds.push((await call(`/v1/groups/${groupId}/posts`, { ...who, body: { content } })).post.id);
  await call(`/v1/groups/${openGroup.id}/posts/${postIds[1]}/comments`, { ...host, body: { content: 'Bienvenue Mariam ! On fait un live là-dessus bientôt.' } });
  await call(`/v1/groups/${openGroup.id}/posts/${postIds[2]}/like`, buyer);
  await call(`/v1/groups/${openGroup.id}/posts/${postIds[2]}/like`, host);
  await call(`/v1/groups/${group.id}/posts/${postIds[4]}/like`, creator);
  await call(`/v1/groups/${openGroup.id}/posts/${postIds[0]}`, { ...host, method: 'PATCH', body: { pinned: true } });
  // Salons, réactions et un modérateur, comme sur un serveur Discord.
  await call(`/v1/groups/${openGroup.id}/members/${aicha.user.id}`, { ...host, method: 'PATCH', body: { role: 'moderator' } });
  const { channel: news } = await call(`/v1/groups/${openGroup.id}/channels`, { ...host, body: { name: 'annonces', emoji: '📣', staffOnly: true } });
  const { channel: wins } = await call(`/v1/groups/${openGroup.id}/channels`, { ...host, body: { name: 'victoires', emoji: '🏆' } });
  await call(`/v1/groups/${openGroup.id}/posts`, { ...host, body: { content: 'Live ce soir : on filme nos produits ensemble. Inscrivez-vous depuis l’onglet Agenda !', channelId: news.id } });
  const { post: win } = await call(`/v1/groups/${openGroup.id}/posts`, { ...buyer, body: { content: 'Trois commandes cette semaine grâce à mes nouvelles photos 🎉', channelId: wins.id } });
  for (const [who, emoji] of [[host, '🎉'], [creator, '🎉'], [creator, '🔥']]) await call(`/v1/groups/${openGroup.id}/posts/${win.id}/reactions`, { ...who, body: { emoji } });
  await call(`/v1/groups/${openGroup.id}/posts/${postIds[2]}/reactions`, { ...buyer, body: { emoji: '👍' } });
  // Une mention : Mariam est citée et prévenue.
  const { post: shoutout } = await call(`/v1/groups/${openGroup.id}/posts`, { ...host, body: { content: 'Coup de chapeau à @Mariam Diallo pour ses photos produits 👏 @Aïcha Digital, tu pourras lui donner tes astuces de lumière ?', mentions: [mariam.user.id, aicha.user.id] } });
  await call(`/v1/groups/${openGroup.id}/posts/${shoutout.id}/comments`, { ...creator, body: { content: 'Avec plaisir ! @Mariam Diallo, on en parle au live de ce soir.', mentions: [mariam.user.id] } });

  // Trois lives : un qui a commencé, un réservé à la communauté, un payant.
  const inHours = (hours) => new Date(Date.now() + hours * 3_600_000).toISOString();
  const lives = [
    [host, { title: 'Filmer ses produits avec un téléphone', description: 'Lumière, cadrage et montage rapide : on filme ensemble, en direct.', startsAt: inHours(1), durationMinutes: 60, price: 0, meeting: 'kreya', publish: true }],
    [creator, { title: 'Questions-réponses : vos premières ventes', description: 'Venez avec vos messages WhatsApp, on les améliore ensemble.', startsAt: inHours(26), durationMinutes: 45, price: 0, communityId: group.id, meeting: 'kreya', publish: true }],
    [creator, { title: 'Masterclass : construire son offre', description: 'Deux heures pour passer d’une idée à une offre claire, avec son prix et sa page de vente.', startsAt: inHours(72), durationMinutes: 120, price: 5000, capacity: 30, meeting: 'kreya', publish: true }],
  ];
  const liveIds = [];
  for (const [who, body] of lives) liveIds.push((await call('/v1/creator/lives', { ...who, body })).live.id);
  await call(`/v1/lives/${liveIds[0]}/registration`, buyer);
  await call(`/v1/lives/${liveIds[0]}/registration`, creator);
  await sql`UPDATE live_events SET starts_at = now() - interval '10 minutes' WHERE id = ${liveIds[0]}`;

  for (const [index, [itemType, itemId]] of [['product', products[0]], ['course', course.id]].entries()) {
    const payment = await call('/v1/payments/intents', { ...buyer, headers: { 'X-Idempotency-Key': `demo-seed-${index}-${Date.now()}` }, body: { itemType, itemId, itemTitle: 'Démo', productId: itemId, productTitle: 'Démo', creatorName: 'Démo', buyerId: mariam.user.id, countryCode: 'SN', currency: 'XOF', amount: 1, method: { id: 'card' }, customerEmail: DEMO_ACCOUNTS.Apprenante } });
    await call('/v1/payments/demo-confirm', { ...buyer, body: { reference: payment.providerReference } });
  }
  // Une vente déjà sécurisée, pour pouvoir essayer un retrait.
  await sql`UPDATE wallet_entries SET available_at = now() - interval '1 minute' WHERE id IN (SELECT id FROM wallet_entries WHERE user_id = ${aicha.user.id} AND kind = 'sale_pending' LIMIT 1)`;
  await call('/v1/reviews', { ...buyer, method: 'PUT', body: { type: 'product', itemId: products[0], rating: 5, comment: 'Très concret, j’ai eu ma première cliente en une semaine.' } });
  // Mariam a commencé la formation : une leçon hier, pour voir « Continuer d’apprendre » et sa série.
  const [firstLesson] = await sql`SELECT l.id FROM course_lessons l JOIN course_modules m ON m.id = l.module_id WHERE m.course_id = ${course.id} ORDER BY l.position LIMIT 1`;
  await call('/v1/course-progress', { ...buyer, body: { lessonId: firstLesson.id, completed: true } });
  await sql`UPDATE course_progress SET completed_at = now() - interval '1 day' WHERE lesson_id = ${firstLesson.id}`;
  // Questions-réponses : une question avec la réponse d’Aïcha, une autre qui attend dans sa boîte.
  const qa = `/v1/lessons/${firstLesson.id}/questions`;
  const { question: answered } = await call(qa, { ...buyer, body: { content: 'Faut-il une photo de profil professionnelle, ou un selfie bien éclairé suffit ?' } });
  await call(`${qa}/${answered.id}/answers`, { ...creator, body: { content: 'Un selfie bien éclairé, de face, près d’une fenêtre, suffit largement. L’important : qu’on voie ton visage.' } });
  await call(`${qa}/${answered.id}`, { ...buyer, method: 'PATCH', body: { resolved: true } });
  await call(qa, { ...buyer, body: { content: 'Je vends des vêtements : quelle description mettre dans mon profil WhatsApp Business ?' } });
  // Une conversation privée : Mariam a écrit à Aïcha, qui lui a répondu (message pas encore lu par Mariam).
  const { conversationId } = await call('/v1/messages', { ...buyer, body: { userId: aicha.user.id, content: 'Bonjour Aïcha ! Ta formation WhatsApp marche aussi pour vendre des vêtements ?' } });
  await call(`/v1/messages/${conversationId}`, { ...creator, body: { content: 'Bonjour Mariam ! Oui, tous les exemples s’appliquent aux vêtements. Commence par la leçon sur le catalogue 😊' } });
  // Des notes personnelles de Mariam, dont une prise à un moment de la vidéo.
  await call(`/v1/lessons/${firstLesson.id}/notes`, { ...buyer, body: { content: 'Toujours répondre dans l’heure : le client est encore chaud.', positionSeconds: 4 } });
  await call(`/v1/lessons/${firstLesson.id}/notes`, { ...buyer, body: { content: 'Préparer 3 messages types : bienvenue, prix, livraison.' } });
  // Un quiz sur la deuxième leçon : Mariam peut le passer pour valider la leçon.
  const [, secondLesson] = await sql`SELECT l.id FROM course_lessons l JOIN course_modules m ON m.id = l.module_id WHERE m.course_id = ${course.id} ORDER BY l.position`;
  await call(`/v1/lessons/${secondLesson.id}/quiz`, { ...creator, method: 'PUT', body: { questions: [
    { prompt: 'Que faire en premier quand un client t’écrit ?', options: ['Envoyer tout le catalogue', 'Le saluer et lui demander ce qu’il cherche', 'Attendre le lendemain'], correctIndex: 1, explanation: 'Une question simple montre que tu l’écoutes, et t’aide à proposer le bon produit.' },
    { prompt: 'Quand donner le prix ?', options: ['Dès qu’on te le demande', 'Jamais par écrit'], correctIndex: 0, explanation: 'Un prix clair rassure. Cacher le prix fait fuir les clients.' },
    { prompt: 'Quel message de suivi est le plus efficace ?', options: ['« Alors ? »', '« Ta robe t’attend, je te la garde jusqu’à demain ? »', 'Aucun message'], correctIndex: 1, explanation: 'Un suivi précis et aimable relance sans mettre la pression.' },
  ] } });
  await call('/v1/reviews', { ...buyer, method: 'PUT', body: { type: 'course', itemId: course.id, rating: 4, comment: 'Les vidéos sont courtes et faciles à suivre, même sur mon téléphone.' } });
  // Une vitrine complète pour Aïcha.
  const { profile } = await call('/v1/creator/shop', { ...creator, method: 'GET' });
  await call('/v1/creator/shop', { ...creator, method: 'PUT', body: { ...profile, bio: 'J’aide les créatrices à vendre en ligne depuis leur téléphone : formations courtes, modèles prêts à l’emploi et lives chaque semaine.', instagramUrl: 'https://instagram.com/kreya.demo' } });
  await call('/v1/content-reports', { ...buyer, body: { targetType: 'product', targetId: products[1], reason: 'copyright', details: 'Ces modèles ressemblent à un pack déjà vendu ailleurs.' } });
}
