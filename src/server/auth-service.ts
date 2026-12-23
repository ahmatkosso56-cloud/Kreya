import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import { createRefreshToken, hashPassword, hashToken, signAccessToken, verifyPassword } from '@/server/auth-security';
import { createShopSlug, ensureCreatorProfile } from '@/server/creator-shop-service';
import { sendEmailVerificationEmail, sendPasswordResetEmail } from '@/server/email-service';
import type { PublicUserRole, UserRole } from '@/providers/session-provider';

type UserRow = { id: string; name: string; email: string; role: UserRole; password_hash: string; status: string; phone?: string | null; avatar_url?: string | null; email_verified_at?: string | Date | null };

// Uniquement en développement : sans fournisseur email, le code est renvoyé à l’app pour pouvoir tester.
const exposeDevTokens = () => process.env.NODE_ENV === 'development';

function publicUser(user: UserRow) { return { id: user.id, name: user.name, email: user.email, role: user.role, phone: user.phone ?? null, avatarUrl: user.avatar_url ?? null, emailVerified: Boolean(user.email_verified_at) }; }

async function issueSession(user: UserRow, deviceName = 'Appareil Kreya') {
  const sql = database();
  const refreshToken = createRefreshToken();
  const refreshHash = await hashToken(refreshToken);
  const sessions = await sql`INSERT INTO auth_sessions (user_id, refresh_token_hash, expires_at, device_name) VALUES (${user.id}, ${refreshHash}, now() + interval '30 days', ${deviceName.slice(0, 160)}) RETURNING id` as { id: string }[];
  return { user: publicUser(user), accessToken: await signAccessToken(user, sessions[0].id), refreshToken };
}

export async function registerUser(input: { name: string; email: string; password: string; role: PublicUserRole }, deviceName?: string) {
  const sql = database();
  const email = input.email.trim().toLowerCase();
  if (input.role !== 'client' && input.role !== 'creator') throw new ApiError(400, 'INVALID_ROLE', 'Rôle utilisateur invalide.');
  const existing = await sql`SELECT id FROM users WHERE email = ${email} LIMIT 1`;
  if (existing.length) throw new ApiError(409, 'EMAIL_ALREADY_USED', 'Un compte utilise déjà cette adresse email.');
  const passwordHash = await hashPassword(input.password);
  const rows = await sql`INSERT INTO users (name, email, password_hash, role) VALUES (${input.name.trim()}, ${email}, ${passwordHash}, ${input.role}) RETURNING id, name, email, role, password_hash, status` as UserRow[];
  if (input.role === 'creator') await sql`INSERT INTO creator_profiles (user_id, slug) VALUES (${rows[0].id}, ${createShopSlug(rows[0].name, rows[0].id)})`;
  await sql`INSERT INTO notifications (user_id, title, body, category) VALUES (${rows[0].id}, ${'Bienvenue sur Kreya'}, ${'Ton centre de notifications est prêt.'}, ${'system'})`;
  const verificationToken = createRefreshToken();
  await sql`INSERT INTO email_verification_tokens (user_id, token_hash, expires_at) VALUES (${rows[0].id}, ${await hashToken(verificationToken)}, now() + interval '30 minutes')`;
  await sendEmailVerificationEmail({ name: rows[0].name, email: rows[0].email }, verificationToken);
  return issueSession(rows[0], deviceName);
}

export async function loginUser(emailValue: string, password: string, deviceName?: string) {
  const sql = database();
  const email = emailValue.trim().toLowerCase();
  const attempts = await sql`SELECT COUNT(*) AS count FROM login_attempts WHERE email = ${email} AND successful = false AND created_at >= now() - interval '15 minutes'` as { count: string | number }[];
  if (Number(attempts[0]?.count ?? 0) >= 5) throw new ApiError(429, 'TOO_MANY_LOGIN_ATTEMPTS', 'Trop de tentatives. Réessaie dans 15 minutes.');
  const rows = await sql`SELECT id, name, email, role, password_hash, status, phone, avatar_url, email_verified_at FROM users WHERE email = ${email} LIMIT 1` as UserRow[];
  const user = rows[0];
  if (!user || !(await verifyPassword(password, user.password_hash))) { await sql`INSERT INTO login_attempts (email, successful) VALUES (${email}, false)`; throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email ou mot de passe incorrect.'); }
  if (user.status !== 'active') throw new ApiError(403, 'ACCOUNT_DISABLED', 'Ce compte est désactivé.');
  await sql`DELETE FROM login_attempts WHERE email = ${email}`;
  return issueSession(user, deviceName);
}

export async function refreshSession(refreshToken: string) {
  const sql = database();
  const tokenHash = await hashToken(refreshToken);
  const rows = await sql`SELECT u.id, u.name, u.email, u.role, u.password_hash, u.status, u.phone, u.avatar_url, u.email_verified_at, s.id AS session_id, s.device_name FROM auth_sessions s JOIN users u ON u.id = s.user_id WHERE s.refresh_token_hash = ${tokenHash} AND s.revoked_at IS NULL AND s.expires_at > now() LIMIT 1` as (UserRow & { session_id: string; device_name: string })[];
  const user = rows[0];
  if (!user || user.status !== 'active') throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Session expirée.');
  const revoked = await sql`UPDATE auth_sessions SET revoked_at = now() WHERE id = ${user.session_id} AND revoked_at IS NULL RETURNING id`;
  if (!revoked.length) throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Session expirée.');
  return issueSession(user, user.device_name);
}

export async function revokeSession(refreshToken: string, pushToken?: string) {
  const sql = database();
  const rows = await sql`UPDATE auth_sessions SET revoked_at = now() WHERE refresh_token_hash = ${await hashToken(refreshToken)} AND revoked_at IS NULL RETURNING user_id` as { user_id: string }[];
  // L’appareil ne doit plus recevoir les notifications d’un compte déconnecté.
  if (rows[0] && pushToken) await sql`UPDATE push_tokens SET active = false WHERE token = ${pushToken} AND user_id = ${rows[0].user_id}`;
}

export async function getUser(userId: string) {
  const rows = await database()`SELECT id, name, email, role, password_hash, status, phone, avatar_url, email_verified_at FROM users WHERE id = ${userId} LIMIT 1` as UserRow[];
  if (!rows[0]) throw new ApiError(404, 'USER_NOT_FOUND', 'Utilisateur introuvable.');
  return publicUser(rows[0]);
}

export async function updateUserProfile(userId: string, value: unknown) {
  const body = value as { name?: string; phone?: string | null; avatarUrl?: string | null };
  const name = body?.name?.trim() ?? '';
  if (name.length < 2 || name.length > 100) throw new ApiError(400, 'INVALID_NAME', 'Le nom doit contenir entre 2 et 100 caractères.');
  const phone = body.phone?.trim() || null;
  if (phone && !/^\+?[0-9 ()-]{8,25}$/.test(phone)) throw new ApiError(400, 'INVALID_PHONE', 'Numéro de téléphone invalide.');
  const avatarUrl = body.avatarUrl?.trim() || null;
  if (avatarUrl && (!/^https:\/\//i.test(avatarUrl) || avatarUrl.length > 500)) throw new ApiError(400, 'INVALID_AVATAR', 'La photo doit utiliser une URL HTTPS.');
  await database()`UPDATE users SET name = ${name}, phone = ${phone}, avatar_url = ${avatarUrl}, updated_at = now() WHERE id = ${userId}`;
  return getUser(userId);
}

export async function requestPasswordReset(emailValue: string) {
  const email = emailValue.trim().toLowerCase();
  const users = await database()`SELECT id, name, email FROM users WHERE email = ${email} AND status = 'active' LIMIT 1` as { id: string; name: string; email: string }[];
  if (!users[0]) return { accepted: true };
  const recent = await database()`SELECT COUNT(*) AS count FROM password_reset_tokens WHERE user_id = ${users[0].id} AND created_at >= now() - interval '1 hour'` as { count: string | number }[];
  if (Number(recent[0]?.count ?? 0) >= 3) return { accepted: true };
  const token = createRefreshToken();
  await database()`INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (${users[0].id}, ${await hashToken(token)}, now() + interval '30 minutes')`;
  await sendPasswordResetEmail(users[0], token);
  return { accepted: true, ...(exposeDevTokens() ? { resetToken: token } : {}) };
}

export async function resetPassword(token: string, password: string) {
  if (password.length < 8 || password.length > 128) throw new ApiError(400, 'INVALID_PASSWORD', 'Le mot de passe doit contenir entre 8 et 128 caractères.');
  const hash = await hashToken(token);
  const rows = await database()`SELECT id, user_id FROM password_reset_tokens WHERE token_hash = ${hash} AND used_at IS NULL AND expires_at > now() LIMIT 1` as { id: string; user_id: string }[];
  if (!rows[0]) throw new ApiError(400, 'INVALID_RESET_TOKEN', 'Lien expiré ou invalide.');
  const passwordHash = await hashPassword(password);
  const sql = database();
  await sql.transaction((transaction) => [
    transaction`UPDATE users SET password_hash = ${passwordHash}, updated_at = now() WHERE id = ${rows[0].user_id}`,
    transaction`UPDATE password_reset_tokens SET used_at = now() WHERE id = ${rows[0].id}`,
    transaction`UPDATE auth_sessions SET revoked_at = now() WHERE user_id = ${rows[0].user_id} AND revoked_at IS NULL`,
  ]);
}

export async function requestEmailVerification(userId: string) {
  const users = await database()`SELECT name, email, email_verified_at FROM users WHERE id = ${userId} LIMIT 1` as { name: string; email: string; email_verified_at: string | Date | null }[];
  if (!users[0]) throw new ApiError(404, 'USER_NOT_FOUND', 'Utilisateur introuvable.');
  if (users[0].email_verified_at) return { accepted: true, alreadyVerified: true };
  const recent = await database()`SELECT COUNT(*) AS count FROM email_verification_tokens WHERE user_id = ${userId} AND created_at >= now() - interval '1 hour'` as { count: string | number }[];
  if (Number(recent[0]?.count ?? 0) >= 3) throw new ApiError(429, 'VERIFICATION_LIMIT_REACHED', 'Trop de demandes. Réessaie dans une heure.');
  const token = createRefreshToken();
  await database()`INSERT INTO email_verification_tokens (user_id, token_hash, expires_at) VALUES (${userId}, ${await hashToken(token)}, now() + interval '30 minutes')`;
  await sendEmailVerificationEmail(users[0], token);
  return { accepted: true, ...(exposeDevTokens() ? { verificationToken: token } : {}) };
}

/** Le lien reçu par email suffit : il peut être ouvert sur un appareil où l’utilisateur n’est pas connecté. */
export async function verifyEmailByToken(token: string) {
  const rows = await database()`SELECT user_id FROM email_verification_tokens WHERE token_hash = ${await hashToken(token)} LIMIT 1` as { user_id: string }[];
  if (!rows[0]) throw new ApiError(400, 'INVALID_VERIFICATION_TOKEN', 'Code de vérification expiré ou invalide.');
  await verifyEmail(rows[0].user_id, token);
}

/** Active l’espace créateur d’un compte client. Le compte garde ses achats et peut revenir à la vue client. */
export async function activateCreatorAccount(userId: string) {
  const rows = await database()`UPDATE users SET role = 'creator', updated_at = now() WHERE id = ${userId} AND role IN ('client', 'creator') RETURNING id`;
  if (!rows.length) throw new ApiError(403, 'ROLE_CHANGE_FORBIDDEN', 'Ce compte ne peut pas devenir créateur.');
  await ensureCreatorProfile(userId);
  return getUser(userId);
}

export async function verifyEmail(userId: string, token: string) {
  const hash = await hashToken(token);
  const rows = await database()`SELECT id FROM email_verification_tokens WHERE user_id = ${userId} AND token_hash = ${hash} AND used_at IS NULL AND expires_at > now() LIMIT 1` as { id: string }[];
  if (!rows[0]) throw new ApiError(400, 'INVALID_VERIFICATION_TOKEN', 'Code de vérification expiré ou invalide.');
  const sql = database();
  await sql.transaction((transaction) => [transaction`UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()), updated_at = now() WHERE id = ${userId}`, transaction`UPDATE email_verification_tokens SET used_at = now() WHERE id = ${rows[0].id}`]);
  return getUser(userId);
}

export async function listAuthSessions(userId: string, currentSessionId?: string) {
  const rows = await database()`SELECT id, device_name, created_at, last_used_at, expires_at FROM auth_sessions WHERE user_id = ${userId} AND revoked_at IS NULL AND expires_at > now() ORDER BY last_used_at DESC`;
  return rows.map((row) => ({ id: String(row.id), deviceName: String(row.device_name), createdAt: new Date(String(row.created_at)).toISOString(), lastUsedAt: new Date(String(row.last_used_at)).toISOString(), expiresAt: new Date(String(row.expires_at)).toISOString(), current: String(row.id) === currentSessionId }));
}

export async function changePassword(userId: string, currentSessionId: string | undefined, currentPassword: string, nextPassword: string) {
  if (nextPassword.length < 10 || nextPassword.length > 128 || !/[A-Za-z]/.test(nextPassword) || !/\d/.test(nextPassword)) throw new ApiError(400, 'WEAK_PASSWORD', 'Le nouveau mot de passe doit contenir au moins 10 caractères, une lettre et un chiffre.');
  if (currentPassword === nextPassword) throw new ApiError(400, 'PASSWORD_UNCHANGED', 'Choisis un nouveau mot de passe différent.');
  const users = await database()`SELECT password_hash FROM users WHERE id = ${userId} LIMIT 1` as { password_hash: string }[];
  if (!users[0] || !(await verifyPassword(currentPassword, users[0].password_hash))) throw new ApiError(400, 'INVALID_CURRENT_PASSWORD', 'Mot de passe actuel incorrect.');
  const nextHash = await hashPassword(nextPassword); const sql = database();
  await sql.transaction((transaction) => [transaction`UPDATE users SET password_hash = ${nextHash}, updated_at = now() WHERE id = ${userId}`, transaction`UPDATE auth_sessions SET revoked_at = now() WHERE user_id = ${userId} AND revoked_at IS NULL AND (${currentSessionId ?? null}::uuid IS NULL OR id <> ${currentSessionId ?? null}::uuid)`]);
}

export async function revokeAuthSession(userId: string, currentSessionId: string | undefined, sessionId: string) {
  if (sessionId === currentSessionId) throw new ApiError(400, 'CANNOT_REVOKE_CURRENT_SESSION', 'Déconnecte-toi normalement de cette session.');
  await database()`UPDATE auth_sessions SET revoked_at = now() WHERE id = ${sessionId} AND user_id = ${userId} AND revoked_at IS NULL`;
}
