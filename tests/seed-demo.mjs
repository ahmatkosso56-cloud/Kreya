// Remplit la base locale en mémoire pour « npm run dev:local ». Ne touche jamais la vraie base.
import { neon } from '@neondatabase/serverless';

export const DEMO_PASSWORD = 'Kreya-demo-2026';
export const DEMO_ACCOUNTS = { Apprenante: 'mariam@kreya.test', Créatrice: 'aicha@kreya.test', Admin: 'admin@kreya.test' };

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

  const { group } = await call('/v1/groups', { ...creator, body: { name: 'Les vendeuses du net', description: 'On partage nos ventes et nos questions chaque semaine.', visibility: 'private' } });
  await call(`/v1/groups/${group.id}/join`, buyer);

  for (const [index, [itemType, itemId]] of [['product', products[0]], ['course', course.id]].entries()) {
    const payment = await call('/v1/payments/intents', { ...buyer, headers: { 'X-Idempotency-Key': `demo-seed-${index}-${Date.now()}` }, body: { itemType, itemId, itemTitle: 'Démo', productId: itemId, productTitle: 'Démo', creatorName: 'Démo', buyerId: mariam.user.id, countryCode: 'SN', currency: 'XOF', amount: 1, method: { id: 'card' }, customerEmail: DEMO_ACCOUNTS.Apprenante } });
    await call('/v1/payments/demo-confirm', { ...buyer, body: { reference: payment.providerReference } });
  }
  // Une vente déjà sécurisée, pour pouvoir essayer un retrait.
  await sql`UPDATE wallet_entries SET available_at = now() - interval '1 minute' WHERE id IN (SELECT id FROM wallet_entries WHERE user_id = ${aicha.user.id} AND kind = 'sale_pending' LIMIT 1)`;
  await call('/v1/reviews', { ...buyer, method: 'PUT', body: { type: 'product', itemId: products[0], rating: 5, comment: 'Très concret, j’ai eu ma première cliente en une semaine.' } });
  await call('/v1/content-reports', { ...buyer, body: { targetType: 'product', targetId: products[1], reason: 'copyright', details: 'Ces modèles ressemblent à un pack déjà vendu ailleurs.' } });
}
