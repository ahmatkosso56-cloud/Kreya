import { neon } from '@neondatabase/serverless';

const api = process.env.KREYA_TEST_API_URL ?? 'http://127.0.0.1:8083';
const sql = neon(process.env.DATABASE_URL);
const adminEmail = 'kreya-admin-test@example.com';
const stamp = Date.now();
const userIds = [];
let walletId;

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
    body: JSON.stringify({ name: `Admin Test ${role}`, email, password: 'Kreya-test-2026', role }),
  });
  userIds.push(session.user.id);
  if (email === adminEmail) await sql`UPDATE users SET role = 'admin' WHERE id = ${session.user.id}`;
  return { id: session.user.id, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.accessToken}` } };
}

try {
  await sql`DELETE FROM wallet_entries WHERE user_id IN (SELECT id FROM users WHERE email = ${adminEmail})`;
  await sql`DELETE FROM withdrawals WHERE user_id IN (SELECT id FROM users WHERE email = ${adminEmail}) OR creator_id IN (SELECT id FROM users WHERE email = ${adminEmail})`;
  await sql`DELETE FROM creator_wallets WHERE creator_id IN (SELECT id FROM users WHERE email = ${adminEmail})`;
  await sql`DELETE FROM users WHERE email = ${adminEmail}`;

  const admin = await register(adminEmail, 'client');
  const creator = await register(`withdrawal-creator-${stamp}@example.com`, 'creator');
  const wallets = await sql`INSERT INTO creator_wallets (creator_id, available_balance, total_earned, currency) VALUES (${creator.id}, 10000, 10000, 'XOF') RETURNING id`;
  walletId = String(wallets[0].id);

  await call('/v1/admin/dashboard', { headers: admin.headers });
  await call('/v1/admin/withdrawals', { headers: creator.headers }, 403);

  const firstWithdrawal = await call('/v1/withdrawals', {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({ amount: 4000, currency: 'XOF', method: 'wave', destination: '+221770000001' }),
  });
  const approved = await call(`/v1/admin/withdrawals/${firstWithdrawal.id}`, {
    method: 'PATCH',
    headers: admin.headers,
    body: JSON.stringify({ action: 'approve', adminNote: 'Contrôle test OK' }),
  });
  if (approved.withdrawal.status !== 'approved') throw new Error('Approbation admin échouée.');

  const paid = await call(`/v1/admin/withdrawals/${firstWithdrawal.id}`, {
    method: 'PATCH',
    headers: admin.headers,
    body: JSON.stringify({ action: 'mark_paid', adminNote: 'Paiement sortant test' }),
  });
  if (paid.withdrawal.status !== 'paid') throw new Error('Marquage payé échoué.');
  await call(`/v1/admin/withdrawals/${firstWithdrawal.id}`, {
    method: 'PATCH',
    headers: admin.headers,
    body: JSON.stringify({ action: 'mark_paid', adminNote: 'Double paiement interdit' }),
  }, 409);
  await call(`/v1/admin/withdrawals/${firstWithdrawal.id}`, {
    method: 'PATCH',
    headers: admin.headers,
    body: JSON.stringify({ action: 'reject', rejectionReason: 'Double traitement interdit' }),
  }, 409);

  const secondWithdrawal = await call('/v1/withdrawals', {
    method: 'POST',
    headers: creator.headers,
    body: JSON.stringify({ amount: 3000, currency: 'XOF', method: 'orange_money', destination: '+221770000002' }),
  });
  const rejected = await call(`/v1/admin/withdrawals/${secondWithdrawal.id}`, {
    method: 'PATCH',
    headers: admin.headers,
    body: JSON.stringify({ action: 'reject', rejectionReason: 'Destination invalide', adminNote: 'Test rejet' }),
  });
  if (rejected.withdrawal.status !== 'rejected') throw new Error('Rejet admin échoué.');
  await call(`/v1/admin/withdrawals/${secondWithdrawal.id}`, {
    method: 'PATCH',
    headers: admin.headers,
    body: JSON.stringify({ action: 'mark_paid', adminNote: 'Paiement après rejet interdit' }),
  }, 409);

  const wallet = await call('/v1/wallet', { headers: creator.headers });
  if (wallet.available !== 6000 || wallet.pending !== 0 || wallet.totalWithdrawn !== 4000) throw new Error(`Wallet admin retrait incorrect : ${JSON.stringify(wallet)}`);

  process.stdout.write('Admin withdrawals : accès admin, approve, paid, reject et wallet validés.\n');
} finally {
  if (userIds.length) {
    await sql`DELETE FROM wallet_entries WHERE user_id = ANY(${userIds}::uuid[])`;
    await sql`DELETE FROM withdrawals WHERE user_id = ANY(${userIds}::uuid[]) OR creator_id = ANY(${userIds}::uuid[])`;
    if (walletId) await sql`DELETE FROM creator_wallets WHERE id = ${walletId}`;
    await sql`DELETE FROM creator_wallets WHERE creator_id = ANY(${userIds}::uuid[])`;
  }
  for (const id of userIds.reverse()) await sql`DELETE FROM users WHERE id = ${id}`;
}
