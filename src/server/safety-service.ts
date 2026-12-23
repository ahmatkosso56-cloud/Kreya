import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import type { BlockedUser, ReportReason, ReportTargetType } from '@/types/safety';

const reportTypes: ReportTargetType[] = ['product', 'course', 'community_group', 'community_post', 'community_comment', 'review', 'lesson_question', 'lesson_answer', 'direct_message'];
const reportReasons: ReportReason[] = ['scam', 'inappropriate', 'harassment', 'copyright', 'misinformation', 'other'];

async function targetOwner(type: ReportTargetType, id: string) {
  const queries: Record<ReportTargetType, string> = {
    product: 'SELECT creator_id AS owner_id FROM products WHERE id = $1 LIMIT 1',
    course: 'SELECT creator_id AS owner_id FROM courses WHERE id::text = $1 LIMIT 1',
    community_group: 'SELECT owner_id FROM community_groups WHERE id::text = $1 LIMIT 1',
    community_post: 'SELECT author_id AS owner_id FROM community_posts WHERE id::text = $1 LIMIT 1',
    community_comment: 'SELECT author_id AS owner_id FROM community_comments WHERE id::text = $1 LIMIT 1',
    review: 'SELECT user_id AS owner_id FROM reviews WHERE id::text = $1 LIMIT 1',
    lesson_question: 'SELECT author_id AS owner_id FROM lesson_questions WHERE id::text = $1 LIMIT 1',
    lesson_answer: 'SELECT author_id AS owner_id FROM lesson_answers WHERE id::text = $1 LIMIT 1',
    direct_message: 'SELECT sender_id AS owner_id FROM direct_messages WHERE id::text = $1 LIMIT 1',
  };
  const rows = await database().query(queries[type], [id]) as { owner_id: string }[];
  if (!rows[0]) throw new ApiError(404, 'REPORT_TARGET_NOT_FOUND', 'Contenu introuvable.');
  return rows[0].owner_id;
}

export async function reportContent(userId: string, value: unknown) {
  const body = value as { targetType?: ReportTargetType; targetId?: string; reason?: ReportReason; details?: string };
  if (!body.targetType || !reportTypes.includes(body.targetType) || !body.targetId?.trim()) throw new ApiError(400, 'INVALID_REPORT_TARGET', 'Contenu à signaler invalide.');
  if (!body.reason || !reportReasons.includes(body.reason)) throw new ApiError(400, 'INVALID_REPORT_REASON', 'Motif de signalement invalide.');
  const details = typeof body.details === 'string' ? body.details.trim() : '';
  if (details.length > 1000) throw new ApiError(400, 'REPORT_TOO_LONG', 'Les détails ne peuvent pas dépasser 1000 caractères.');
  const ownerId = await targetOwner(body.targetType, body.targetId);
  if (body.targetType === 'direct_message') {
    const participant = await database().query('SELECT 1 FROM direct_messages m JOIN direct_conversations c ON c.id = m.conversation_id WHERE m.id::text = $1 AND $2 IN (c.user_a, c.user_b) LIMIT 1', [body.targetId, userId]);
    if (!participant.length) throw new ApiError(404, 'REPORT_TARGET_NOT_FOUND', 'Contenu introuvable.');
  }
  if (ownerId === userId) throw new ApiError(400, 'CANNOT_REPORT_OWN_CONTENT', 'Tu ne peux pas signaler ton propre contenu.');
  const daily = await database().query("SELECT COUNT(*) AS count FROM content_reports WHERE reporter_id = $1 AND created_at >= CURRENT_DATE", [userId]) as { count: string | number }[];
  if (Number(daily[0]?.count ?? 0) >= 20) throw new ApiError(429, 'REPORT_LIMIT_REACHED', 'Limite quotidienne de signalements atteinte.');
  const inserted = await database().query("INSERT INTO content_reports (reporter_id, target_type, target_id, reason, details) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (reporter_id, target_type, target_id) WHERE status = 'pending' DO NOTHING RETURNING id", [userId, body.targetType, body.targetId, body.reason, details]);
  if (!inserted.length) throw new ApiError(409, 'ALREADY_REPORTED', 'Tu as déjà signalé ce contenu.');
  const counts = await database().query("SELECT COUNT(DISTINCT reporter_id) AS count FROM content_reports WHERE target_type = $1 AND target_id = $2 AND status = 'pending'", [body.targetType, body.targetId]) as { count: string | number }[];
  const count = Number(counts[0]?.count ?? 0); const status = count >= 3 ? 'under_review' : 'clear';
  await database()`INSERT INTO content_moderation (target_type, target_id, status, report_count) VALUES (${body.targetType}, ${body.targetId}, ${status}, ${count}) ON CONFLICT (target_type, target_id) DO UPDATE SET status = CASE WHEN content_moderation.status = 'restricted' THEN 'restricted' ELSE EXCLUDED.status END, report_count = EXCLUDED.report_count, updated_at = now()`;
  return { status, reportCount: count };
}

export async function blockUser(userId: string, blockedId: string, blocked: boolean) {
  if (!blockedId || blockedId === userId) throw new ApiError(400, 'INVALID_BLOCK_TARGET', 'Utilisateur invalide.');
  const users = await database().query('SELECT id FROM users WHERE id = $1 AND status = $2 LIMIT 1', [blockedId, 'active']);
  if (!users.length) throw new ApiError(404, 'USER_NOT_FOUND', 'Utilisateur introuvable.');
  if (blocked) await database()`INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (${userId}, ${blockedId}) ON CONFLICT DO NOTHING`;
  else await database()`DELETE FROM user_blocks WHERE blocker_id = ${userId} AND blocked_id = ${blockedId}`;
}

export async function listBlockedUsers(userId: string): Promise<BlockedUser[]> {
  const rows = await database().query('SELECT u.id, u.name, b.created_at FROM user_blocks b JOIN users u ON u.id = b.blocked_id WHERE b.blocker_id = $1 ORDER BY b.created_at DESC', [userId]) as { id: string; name: string; created_at: string | Date }[];
  return rows.map((row) => ({ id: row.id, name: row.name, blockedAt: new Date(row.created_at).toISOString() }));
}
