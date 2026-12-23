import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { neon } from '@neondatabase/serverless';

const api = process.env.KREYA_TEST_API_URL ?? 'http://127.0.0.1:8081';
const stamp = Date.now();
const sql = neon(process.env.DATABASE_URL);
const userIds = [];
const paymentIds = [];
const orderIds = [];
let productId;
let courseId;
let freeProductId;
let freeCourseId;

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
    body: JSON.stringify({ name: `Test Paiement ${suffix}`, email: `payment-${suffix}-${stamp}@example.com`, password: 'Kreya-test-2026', role }),
  });
  userIds.push(session.user.id);
  return { id: session.user.id, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.accessToken}` } };
}

const paymentBody = (type, id, title, amount, buyer) => ({
  itemType: type,
  itemId: id,
  itemTitle: title,
  productId: id,
  productTitle: title,
  creatorName: 'Faux nom client',
  buyerId: buyer.id,
  countryCode: 'SN',
  currency: 'XOF',
  amount,
  method: { id: 'card', label: 'Fausse carte', kind: 'card', provider: 'card_gateway' },
  customerEmail: `buyer-${stamp}@example.com`,
});

async function pay(type, id, title, amount, buyer, key) {
  return call('/v1/payments/intents', {
    method: 'POST',
    headers: { ...buyer.headers, 'X-Idempotency-Key': key },
    body: JSON.stringify(paymentBody(type, id, title, amount, buyer)),
  });
}

async function confirmDemo(reference, buyer) {
  return call('/v1/payments/demo-confirm', {
    method: 'POST',
    headers: buyer.headers,
    body: JSON.stringify({ reference }),
  });
}

async function webhook(reference, status) {
  const body = JSON.stringify({ reference, status });
  const signature = createHmac('sha256', process.env.DEMO_WEBHOOK_SECRET).update(body).digest('hex');
  return call('/v1/payments/webhooks/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Kreya-Signature': signature },
    body,
  });
}

function releaseFunds() {
  execFileSync(process.execPath, ['scripts/release-eligible-funds.mjs'], {
    cwd: process.cwd(),
    env: process.env,
    encoding: 'utf8',
  });
}

async function createPublishedCourse(creator, title, price) {
  const course = await call('/v1/courses', {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({ title, description: 'Formation temporaire pour valider le parcours transactionnel.', price }),
  });
  const module = await call(`/v1/courses/${course.course.id}/modules`, {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({ title: 'Module paiement' }),
  });
  await call(`/v1/courses/${course.course.id}/modules/${module.module.id}/lessons`, {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({ title: 'Leçon test', description: 'Validation', videoUri: '', videoName: '' }),
  });
  await call(`/v1/courses/${course.course.id}`, { method: 'PUT', headers: creator.headers, body: JSON.stringify({ status: 'published' }) });
  return course.course.id;
}

try {
  const creator = await register('creator', 'creator');
  const buyer = await register('client', 'buyer');
  const stranger = await register('client', 'stranger');

  const product = await call('/v1/products', {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({
      title: `Produit Payant ${stamp}`,
      description: 'Produit payant temporaire pour tester le parcours complet.',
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
      name: 'paiement-test.pdf',
      uri: `r2://users/${creator.id}/product_file/${stamp}.pdf`,
      storageKey: `users/${creator.id}/product_file/${stamp}.pdf`,
      mimeType: 'application/pdf',
      size: 1024,
    })}::jsonb
    WHERE id = ${productId}
  `;
  await call(`/v1/products/${productId}`, { method: 'PUT', headers: creator.headers, body: JSON.stringify({ status: 'published' }) });

  courseId = await createPublishedCourse(creator, `Formation Payante ${stamp}`, 20000);

  const productPayment = await pay('product', productId, 'Titre falsifié', 1, buyer, `product-${stamp}-idempotent`);
  const duplicateIntent = await pay('product', productId, 'Autre titre', 2, buyer, `product-${stamp}-idempotent`);
  if (productPayment.providerReference !== duplicateIntent.providerReference || productPayment.status !== 'pending' || duplicateIntent.status !== 'pending') {
    throw new Error('Création démo/idempotence produit incorrecte.');
  }

  const productConfirmation = await confirmDemo(productPayment.providerReference, buyer);
  if (productConfirmation.status !== 'succeeded') throw new Error('Confirmation démo produit incorrecte.');
  const walletAfterProduct = await call('/v1/wallet', { headers: creator.headers });
  if (walletAfterProduct.total !== 8800 || walletAfterProduct.available !== 0 || walletAfterProduct.pendingBalance !== 8800) throw new Error(`Crédit produit en settlement incorrect : ${JSON.stringify(walletAfterProduct)}`);

  const duplicateConfirmation = await confirmDemo(productPayment.providerReference, buyer);
  if (duplicateConfirmation.status !== 'succeeded') throw new Error('Confirmation démo idempotente incorrecte.');
  const walletAfterDuplicate = await call('/v1/wallet', { headers: creator.headers });
  if (walletAfterDuplicate.total !== 8800 || walletAfterDuplicate.available !== 0 || walletAfterDuplicate.pendingBalance !== 8800) throw new Error(`Double crédit détecté : ${JSON.stringify(walletAfterDuplicate)}`);

  const coursePayment = await pay('course', courseId, 'Titre falsifié', 1, buyer, `course-${stamp}-idempotent`);
  if (coursePayment.status !== 'pending') throw new Error('Paiement formation démo devrait commencer pending.');
  const courseConfirmation = await confirmDemo(coursePayment.providerReference, buyer);
  if (courseConfirmation.status !== 'succeeded') throw new Error('Paiement formation non confirmé.');

  const rows = await sql`
    SELECT id, order_id, item_type, item_id, amount, platform_fee, creator_net, status
    FROM payments
    WHERE provider_reference IN (${productPayment.providerReference}, ${coursePayment.providerReference})
    ORDER BY item_type
  `;
  paymentIds.push(...rows.map((row) => String(row.id)));
  orderIds.push(...rows.map((row) => String(row.order_id)).filter(Boolean));
  if (rows.length !== 2 || rows.some((row) => row.status !== 'succeeded')) throw new Error('Paiements non finalisés.');
  if (Number(rows.find((row) => row.item_type === 'product')?.amount) !== 10000 || Number(rows.find((row) => row.item_type === 'course')?.amount) !== 20000) {
    throw new Error('Prix canonique ou cibles incorrects.');
  }
  if (Number(rows.find((row) => row.item_type === 'product')?.platform_fee) !== 1200 || Number(rows.find((row) => row.item_type === 'course')?.creator_net) !== 17600) {
    throw new Error('Commission 12/88 incorrecte.');
  }

  const access = await sql`SELECT content_type, content_id FROM access_grants WHERE user_id = ${buyer.id} AND source = 'purchase' ORDER BY content_type`;
  if (access.length !== 2) throw new Error(`Access achat incomplet : ${JSON.stringify(access)}`);

  const commissions = await sql`SELECT amount, payment_provider_fee, platform_net FROM platform_commissions WHERE payment_id = ANY(${paymentIds}::uuid[])`;
  if (commissions.length !== 2 || commissions.some((row) => Number(row.payment_provider_fee) !== 0 || Number(row.amount) !== Number(row.platform_net))) {
    throw new Error('Commissions plateforme incorrectes.');
  }

  const library = await call('/v1/library', { headers: buyer.headers });
  if (!library.productIds.includes(productId) || !library.products.some((entry) => entry.id === productId)) throw new Error('Produit non débloqué dans la bibliothèque.');
  if (!library.courses.some((entry) => entry.id === courseId)) throw new Error('Formation non visible dans la bibliothèque.');
  const courses = await call('/v1/courses', { headers: buyer.headers });
  if (!courses.courses.some((entry) => entry.id === courseId)) throw new Error('Formation non inscrite.');

  const wallet = await call('/v1/wallet', { headers: creator.headers });
  if (wallet.total !== 26400 || wallet.available !== 0 || wallet.pendingBalance !== 26400 || !wallet.transactions.some((entry) => entry.kind === 'sale_pending' && entry.amount === 17600)) {
    throw new Error(`Wallet incorrect : ${JSON.stringify(wallet)}`);
  }

  await sql`UPDATE wallet_entries SET available_at = now() - interval '1 minute' WHERE payment_id = ANY(${paymentIds}::uuid[]) AND kind = 'sale_pending'`;
  releaseFunds();
  const walletAfterRelease = await call('/v1/wallet', { headers: creator.headers });
  if (walletAfterRelease.total !== 26400 || walletAfterRelease.available !== 26400 || walletAfterRelease.pendingBalance !== 0) throw new Error(`Release wallet incorrect : ${JSON.stringify(walletAfterRelease)}`);

  const paymentCountBeforeFree = Number((await sql`SELECT COUNT(*) AS count FROM payments WHERE buyer_id = ${buyer.id}`)[0].count);
  const commissionCountBeforeFree = Number((await sql`SELECT COUNT(*) AS count FROM platform_commissions WHERE buyer_id = ${buyer.id}`)[0].count);

  const freeProduct = await call('/v1/products', {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({
      title: `Produit Gratuit ${stamp}`,
      description: 'Produit gratuit temporaire pour vérifier que le gratuit ne crée pas de paiement.',
      category: 'business',
      price: 0,
      isFree: true,
      coverUri: null,
      attachment: null,
    }),
  });
  freeProductId = freeProduct.product.id;
  await sql`
    UPDATE products
    SET attachment = ${JSON.stringify({
      name: 'gratuit-test.pdf',
      uri: `r2://users/${creator.id}/product_file/free-${stamp}.pdf`,
      storageKey: `users/${creator.id}/product_file/free-${stamp}.pdf`,
      mimeType: 'application/pdf',
      size: 512,
    })}::jsonb
    WHERE id = ${freeProductId}
  `;
  await call(`/v1/products/${freeProductId}`, { method: 'PUT', headers: creator.headers, body: JSON.stringify({ status: 'published' }) });
  await call('/v1/free-product-claim', { method: 'POST', headers: buyer.headers, body: JSON.stringify({ productId: freeProductId }) });

  freeCourseId = await createPublishedCourse(creator, `Formation Gratuite ${stamp}`, 0);
  await call('/v1/free-course-enrollment', { method: 'POST', headers: buyer.headers, body: JSON.stringify({ courseId: freeCourseId }) });

  const paymentCountAfterFree = Number((await sql`SELECT COUNT(*) AS count FROM payments WHERE buyer_id = ${buyer.id}`)[0].count);
  const commissionCountAfterFree = Number((await sql`SELECT COUNT(*) AS count FROM platform_commissions WHERE buyer_id = ${buyer.id}`)[0].count);
  if (paymentCountAfterFree !== paymentCountBeforeFree || commissionCountAfterFree !== commissionCountBeforeFree) {
    throw new Error('Le contenu gratuit a créé un paiement ou une commission.');
  }
  const libraryAfterFree = await call('/v1/library', { headers: buyer.headers });
  if (!libraryAfterFree.productIds.includes(freeProductId) || !libraryAfterFree.courses.some((entry) => entry.id === freeCourseId)) {
    throw new Error('Contenu gratuit non débloqué.');
  }
  const walletAfterFree = await call('/v1/wallet', { headers: creator.headers });
  if (walletAfterFree.total !== 26400 || walletAfterFree.available !== 26400) throw new Error('Le contenu gratuit a modifié le wallet.');

  const withdrawal = await call('/v1/withdrawals', {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({ amount: 4000, currency: 'XOF', method: 'wave', destination: '+221770000000' }),
  });
  if (withdrawal.status !== 'pending') throw new Error('Retrait non créé.');
  const walletAfterWithdrawal = await call('/v1/wallet', { headers: creator.headers });
  if (walletAfterWithdrawal.available !== 22400 || walletAfterWithdrawal.pending !== 4000) throw new Error(`Blocage retrait incorrect : ${JSON.stringify(walletAfterWithdrawal)}`);

  await call(`/v1/payments/status/${productPayment.providerReference}`, { headers: stranger.headers }, 403);
  const firstHook = await webhook(productPayment.providerReference, 'succeeded');
  const duplicateHook = await webhook(productPayment.providerReference, 'succeeded');
  if (firstHook.duplicate || !duplicateHook.duplicate) throw new Error('Déduplication webhook incorrecte.');

  await webhook(productPayment.providerReference, 'refunded');
  const libraryAfterRefund = await call('/v1/library', { headers: buyer.headers });
  if (libraryAfterRefund.productIds.includes(productId)) throw new Error('Accès produit payant conservé après remboursement.');
  const walletAfterRefund = await call('/v1/wallet', { headers: creator.headers });
  if (walletAfterRefund.total !== 17600 || walletAfterRefund.available !== 13600 || walletAfterRefund.pending !== 4000) throw new Error(`Débit remboursement incorrect : ${JSON.stringify(walletAfterRefund)}`);

  process.stdout.write('Paiements unifiés : pending démo, confirmation idempotente, order, purchase, access, bibliothèque, wallet 88%, commission 12%, gratuit sans paiement, webhook, refund et retrait validés.\n');
} finally {
  const cleanupPaymentIds = new Set(paymentIds);
  for (const id of [productId, freeProductId].filter(Boolean)) {
    const rows = await sql`SELECT id FROM payments WHERE product_id = ${id} OR (item_type = 'product' AND item_id = ${id})`;
    rows.forEach((row) => cleanupPaymentIds.add(String(row.id)));
  }
  for (const id of [courseId, freeCourseId].filter(Boolean)) {
    const rows = await sql`SELECT id FROM payments WHERE item_type = 'course' AND item_id = ${id}`;
    rows.forEach((row) => cleanupPaymentIds.add(String(row.id)));
  }
  const allPaymentIds = [...cleanupPaymentIds];
  if (allPaymentIds.length) {
    await sql`DELETE FROM financial_audit_events WHERE entity_id = ANY(${allPaymentIds}::text[])`;
    await sql`DELETE FROM payment_webhook_events WHERE provider_reference IN (SELECT provider_reference FROM payments WHERE id = ANY(${allPaymentIds}::uuid[]))`;
    await sql`DELETE FROM wallet_entries WHERE payment_id = ANY(${allPaymentIds}::uuid[]) OR order_id = ANY(${orderIds}::uuid[])`;
    await sql`DELETE FROM access_grants WHERE purchase_id IN (SELECT id FROM purchases WHERE payment_id = ANY(${allPaymentIds}::uuid[]))`;
    await sql`DELETE FROM library_items WHERE payment_id = ANY(${allPaymentIds}::uuid[])`;
    await sql`DELETE FROM course_enrollments WHERE payment_id = ANY(${allPaymentIds}::uuid[])`;
    await sql`DELETE FROM platform_commissions WHERE payment_id = ANY(${allPaymentIds}::uuid[])`;
    await sql`DELETE FROM purchases WHERE payment_id = ANY(${allPaymentIds}::uuid[])`;
    await sql`DELETE FROM payments WHERE id = ANY(${allPaymentIds}::uuid[])`;
    if (orderIds.length) await sql`DELETE FROM orders WHERE id = ANY(${orderIds}::uuid[])`;
  }
  if (productId) await sql`DELETE FROM products WHERE id = ${productId}`;
  if (freeProductId) await sql`DELETE FROM products WHERE id = ${freeProductId}`;
  if (courseId) await sql`DELETE FROM courses WHERE id = ${courseId}`;
  if (freeCourseId) await sql`DELETE FROM courses WHERE id = ${freeCourseId}`;
  if (userIds.length) {
    await sql`DELETE FROM access_grants WHERE user_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM library_items WHERE user_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM course_enrollments WHERE user_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM wallet_entries WHERE user_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM withdrawals WHERE user_id = ANY(${userIds}::uuid[]) OR creator_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM creator_wallets WHERE creator_id = ANY(${userIds}::uuid[])`;
  }
  for (const id of userIds.reverse()) await sql`DELETE FROM users WHERE id = ${id}`;
}
