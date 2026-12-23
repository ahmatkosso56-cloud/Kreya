import { neon } from '@neondatabase/serverless';

const api = process.env.KREYA_TEST_API_URL ?? 'http://127.0.0.1:8085';
const sql = neon(process.env.DATABASE_URL);
const stamp = Date.now();
const email = `email-demo-${stamp}@example.com`;
let userId;

async function call(path, options = {}) {
  const response = await fetch(`${api}${path}`, options);
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${path}: ${response.status} ${JSON.stringify(data)}`);
  return data;
}

try {
  await sql`DELETE FROM users WHERE email LIKE 'email-demo-%@example.com'`;
  const registered = await call('/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Email Demo', email, password: 'Kreya-test-2026', role: 'client' }),
  });
  userId = registered.user.id;

  const forgot = await call('/v1/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (!forgot.accepted || !forgot.resetToken) throw new Error('Token de reset absent en mode dev.');

  const verification = await call('/v1/account-security', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${registered.accessToken}` },
    body: JSON.stringify({ action: 'request_verification' }),
  });
  if (!verification.accepted || !verification.verificationToken) throw new Error('Token de vérification absent en mode dev.');

  process.stdout.write('Email demo : inscription, reset et vérification validés.\n');
} finally {
  if (userId) await sql`DELETE FROM users WHERE id = ${userId}`;
}
