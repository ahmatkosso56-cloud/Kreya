import { ApiError } from '@/server/api-error';
import { hashPassword, verifyPassword } from '@/server/auth-security';
import { database } from '@/server/database';

/**
 * Supprime un compte à la demande de son titulaire.
 * Les données personnelles sont effacées ; les paiements, commandes et écritures du wallet restent,
 * anonymisés, car la comptabilité doit les conserver.
 */
export async function deleteAccount(userId: string, password: unknown, confirmation: unknown) {
  if (confirmation !== 'SUPPRIMER') throw new ApiError(400, 'CONFIRMATION_REQUIRED', 'Écris SUPPRIMER pour confirmer.');
  if (typeof password !== 'string' || !password) throw new ApiError(400, 'PASSWORD_REQUIRED', 'Mot de passe requis.');

  const sql = database();
  const [user] = await sql`SELECT role, password_hash FROM users WHERE id = ${userId} AND status <> 'deleted' LIMIT 1` as { role: string; password_hash: string }[];
  if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'Compte introuvable.');
  if (!(await verifyPassword(password, user.password_hash))) throw new ApiError(400, 'INVALID_CURRENT_PASSWORD', 'Mot de passe incorrect.');
  if (user.role === 'admin') throw new ApiError(403, 'ADMIN_ACCOUNT', 'Un compte administrateur se retire depuis la configuration du serveur.');

  // L’argent dû au créateur doit lui être versé avant : sinon il serait perdu avec le compte.
  const [wallet] = await sql`
    SELECT available_balance, pending_balance, pending_withdrawal_balance,
           (SELECT COUNT(*) FROM withdrawals w WHERE (w.creator_id = ${userId} OR w.user_id = ${userId}) AND w.status IN ('pending', 'approved')) AS open_withdrawals
    FROM creator_wallets WHERE creator_id = ${userId}
  ` as { available_balance: string | number; pending_balance: string | number; pending_withdrawal_balance: string | number; open_withdrawals: string | number }[];
  if (wallet && (Number(wallet.pending_withdrawal_balance) > 0 || Number(wallet.open_withdrawals) > 0)) {
    throw new ApiError(409, 'WITHDRAWAL_IN_PROGRESS', 'Un retrait est en cours. Attends qu’il soit payé avant de supprimer ton compte.');
  }
  if (wallet && Number(wallet.pending_balance) > 0) {
    throw new ApiError(409, 'FUNDS_PENDING', 'Des ventes sont encore en sécurisation. Attends qu’elles deviennent retirables, puis retire-les.');
  }
  if (wallet && Number(wallet.available_balance) > 0) {
    throw new ApiError(409, 'FUNDS_AVAILABLE', 'Il te reste de l’argent à retirer. Demande un retrait avant de supprimer ton compte.');
  }

  // Mot de passe inutilisable : personne ne pourra plus se connecter à ce compte.
  const unusableHash = await hashPassword(crypto.randomUUID() + crypto.randomUUID());
  const anonymousEmail = `deleted-${userId}@deleted.kreya.invalid`;
  await sql.transaction((tx) => [
    tx`UPDATE auth_sessions SET revoked_at = now() WHERE user_id = ${userId} AND revoked_at IS NULL`,
    tx`DELETE FROM push_tokens WHERE user_id = ${userId}`,
    tx`DELETE FROM course_certificates WHERE user_id = ${userId}`,
    tx`DELETE FROM lesson_notes WHERE user_id = ${userId}`,
    tx`DELETE FROM notifications WHERE user_id = ${userId}`,
    tx`DELETE FROM notification_preferences WHERE user_id = ${userId}`,
    tx`DELETE FROM product_favorites WHERE user_id = ${userId}`,
    tx`DELETE FROM user_blocks WHERE blocker_id = ${userId} OR blocked_id = ${userId}`,
    tx`DELETE FROM community_join_requests WHERE user_id = ${userId}`,
    tx`DELETE FROM community_members WHERE user_id = ${userId}`,
    tx`DELETE FROM password_reset_tokens WHERE user_id = ${userId}`,
    tx`DELETE FROM email_verification_tokens WHERE user_id = ${userId}`,
    tx`DELETE FROM login_attempts WHERE email = (SELECT email FROM users WHERE id = ${userId})`,
    // Les contenus du créateur ne sont plus vendus ; les acheteurs gardent leur accès.
    tx`UPDATE products SET status = 'archived', updated_at = now() WHERE creator_id = ${userId} AND status <> 'archived'`,
    tx`UPDATE courses SET status = 'archived', updated_at = now() WHERE creator_id = ${userId} AND status <> 'archived'`,
    tx`UPDATE community_groups SET status = 'archived', updated_at = now() WHERE owner_id = ${userId}`,
    tx`UPDATE promo_codes SET active = false WHERE creator_id = ${userId}`,
    tx`UPDATE creator_profiles SET bio = '', avatar_url = NULL, website_url = NULL, instagram_url = NULL, whatsapp_url = NULL, shop_name = '', updated_at = now() WHERE user_id = ${userId}`,
    tx`
      UPDATE users
      SET name = 'Compte supprimé', email = ${anonymousEmail}, password_hash = ${unusableHash}, phone = NULL, avatar_url = NULL,
          email_verified_at = NULL, status = 'deleted', deleted_at = now(), updated_at = now()
      WHERE id = ${userId}
    `,
  ]);
}
