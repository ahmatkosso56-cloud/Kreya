import { levelFor } from '@/constants/community-levels';
import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import { notRestricted } from '@/server/moderation';
import { notifyUser } from '@/server/notification-service';
import { groupInfo, requireMember } from '@/server/community-service';
import { reactionEmojis, type CommunityBan, type CommunityChannel, type CommunityMember, type MemberRole, type PostReaction, type ReactionEmoji } from '@/types/community';

const MAX_CHANNELS = 10;
const channelEmojis = ['#', '📣', '👋', '💬', '❓', '🎯', '💡', '🏆', '📚', '🎥', '🛍️', '🎉'];
const isUuid = (value: string) => /^[0-9a-f-]{36}$/i.test(value);
const groupRoute = (groupId: string) => `/group/${groupId}`;

async function requireStaff(groupId: string, userId: string) {
  const role = await requireMember(groupId, userId);
  if (role !== 'owner' && role !== 'moderator') throw new ApiError(403, 'MODERATOR_REQUIRED', 'Réservé à l’équipe de la communauté.');
  return role as 'owner' | 'moderator';
}

/** Crée un salon. Réservé au propriétaire et aux modérateurs. */
export async function createChannel(groupId: string, userId: string, value: unknown): Promise<CommunityChannel> {
  if (!isUuid(groupId)) throw new ApiError(404, 'GROUP_NOT_FOUND', 'Groupe introuvable.');
  await requireStaff(groupId, userId);
  const body = value as { name?: unknown; emoji?: unknown; staffOnly?: unknown } | null;
  // Comme sur Discord : minuscules, tirets à la place des espaces.
  const name = typeof body?.name === 'string' ? body.name.trim().toLocaleLowerCase('fr').replace(/\s+/g, '-').replace(/^#+/, '') : '';
  if (name.length < 2 || name.length > 32) throw new ApiError(400, 'INVALID_CHANNEL_NAME', 'Le nom du salon doit contenir entre 2 et 32 caractères.');
  if (name === 'général' || name === 'general') throw new ApiError(409, 'CHANNEL_EXISTS', 'Le salon « général » existe déjà.');
  const emoji = typeof body?.emoji === 'string' && channelEmojis.includes(body.emoji) ? body.emoji : '#';
  const staffOnly = body?.staffOnly === true;
  const counts = await database().query('SELECT COUNT(*)::int AS count, COALESCE(MAX(position), 0)::int AS last FROM community_channels WHERE group_id = $1', [groupId]) as { count: number; last: number }[];
  if (Number(counts[0]?.count) >= MAX_CHANNELS) throw new ApiError(409, 'TOO_MANY_CHANNELS', `Une communauté peut avoir ${MAX_CHANNELS} salons en plus de « général ».`);
  const existing = await database().query('SELECT 1 FROM community_channels WHERE group_id = $1 AND lower(name) = lower($2)', [groupId, name]);
  if (existing.length) throw new ApiError(409, 'CHANNEL_EXISTS', 'Un salon porte déjà ce nom.');
  const rows = await database().query(
    'INSERT INTO community_channels (group_id, name, emoji, staff_only, position) VALUES ($1, $2, $3, $4, $5) RETURNING id, name, emoji, staff_only',
    [groupId, name, emoji, staffOnly, Number(counts[0]?.last ?? 0) + 1],
  ) as { id: string; name: string; emoji: string; staff_only: boolean }[];
  return { id: rows[0].id, name: rows[0].name, emoji: rows[0].emoji, staffOnly: rows[0].staff_only };
}

/** Supprime un salon ; ses messages retournent dans « général ». */
export async function deleteChannel(groupId: string, channelId: string, userId: string) {
  if (!isUuid(groupId) || !isUuid(channelId)) throw new ApiError(404, 'CHANNEL_NOT_FOUND', 'Salon introuvable.');
  await requireStaff(groupId, userId);
  const rows = await database().query('DELETE FROM community_channels WHERE id = $1 AND group_id = $2 RETURNING id', [channelId, groupId]);
  if (!rows.length) throw new ApiError(404, 'CHANNEL_NOT_FOUND', 'Salon introuvable.');
}

/** Ajoute ou retire ma réaction ; renvoie les réactions à jour du message. */
export async function togglePostReaction(groupId: string, postId: string, userId: string, value: unknown): Promise<PostReaction[]> {
  if (!isUuid(groupId) || !isUuid(postId)) throw new ApiError(404, 'POST_NOT_FOUND', 'Publication introuvable.');
  await requireMember(groupId, userId);
  const emoji = (value as { emoji?: unknown } | null)?.emoji;
  if (typeof emoji !== 'string' || !(reactionEmojis as readonly string[]).includes(emoji)) throw new ApiError(400, 'INVALID_REACTION', 'Réaction inconnue.');
  const posts = await database().query(`SELECT 1 FROM community_posts WHERE id = $1 AND group_id = $2 AND ${notRestricted('community_post', 'community_posts.id')}`, [postId, groupId]);
  if (!posts.length) throw new ApiError(404, 'POST_NOT_FOUND', 'Publication introuvable.');
  const removed = await database().query('DELETE FROM community_post_reactions WHERE post_id = $1 AND user_id = $2 AND emoji = $3 RETURNING emoji', [postId, userId, emoji]);
  if (!removed.length) await database().query('INSERT INTO community_post_reactions (post_id, user_id, emoji) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [postId, userId, emoji]);
  const rows = await database().query('SELECT user_id, emoji FROM community_post_reactions WHERE post_id = $1 ORDER BY created_at', [postId]) as { user_id: string; emoji: ReactionEmoji }[];
  const byEmoji = new Map<ReactionEmoji, string[]>();
  for (const row of rows) byEmoji.set(row.emoji, [...(byEmoji.get(row.emoji) ?? []), row.user_id]);
  return [...byEmoji].map(([item, userIds]) => ({ emoji: item, userIds }));
}

const roleOrder: Record<MemberRole, number> = { owner: 0, moderator: 1, member: 2 };

/** Liste des membres avec leur rôle et leur niveau, visible de ceux qui peuvent lire le groupe. */
export async function listMembers(groupId: string, userId: string | null): Promise<CommunityMember[]> {
  if (!isUuid(groupId)) throw new ApiError(404, 'GROUP_NOT_FOUND', 'Groupe introuvable.');
  const groups = await database().query(
    `SELECT g.owner_id FROM community_groups g WHERE g.id = $1 AND g.status = 'active' AND ${notRestricted('community_group', 'g.id')}
       AND (g.visibility = 'public' OR g.owner_id = $2 OR EXISTS (SELECT 1 FROM community_members m WHERE m.group_id = g.id AND m.user_id = $2))`,
    [groupId, userId],
  ) as { owner_id: string }[];
  if (!groups[0]) throw new ApiError(403, 'MEMBERS_ONLY', 'La liste des membres est réservée aux membres.');
  const rows = await database().query(
    `WITH activity AS (
       SELECT p.author_id AS user_id, 2 AS points FROM community_posts p WHERE p.group_id = $1
       UNION ALL
       SELECT c.author_id, 1 FROM community_comments c JOIN community_posts p ON p.id = c.post_id WHERE p.group_id = $1
       UNION ALL
       SELECT p.author_id, 1 FROM community_post_likes l JOIN community_posts p ON p.id = l.post_id WHERE p.group_id = $1 AND l.user_id <> p.author_id
     ), totals AS (SELECT user_id, SUM(points)::int AS points FROM activity GROUP BY user_id)
     SELECT m.user_id, u.name, m.role, m.joined_at, COALESCE(t.points, 0)::int AS points
     FROM community_members m
     JOIN users u ON u.id = m.user_id AND u.status = 'active'
     LEFT JOIN totals t ON t.user_id = m.user_id
     WHERE m.group_id = $1 AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = $2 AND b.blocked_id = m.user_id)`,
    [groupId, userId],
  ) as { user_id: string; name: string; role: MemberRole; joined_at: string | Date; points: number }[];
  return rows
    .map((row): CommunityMember => {
      const role = row.user_id === groups[0].owner_id ? 'owner' : row.role;
      return { userId: row.user_id, name: row.name, role, joinedAt: new Date(row.joined_at).toISOString(), totalPoints: Number(row.points), level: levelFor(Number(row.points)).level };
    })
    .sort((a, b) => roleOrder[a.role] - roleOrder[b.role] || b.totalPoints - a.totalPoints || a.name.localeCompare(b.name, 'fr'));
}

/** Nomme ou retire un modérateur. Réservé au propriétaire. */
export async function setMemberRole(groupId: string, actorId: string, targetId: string, value: unknown) {
  if (!isUuid(groupId) || !isUuid(targetId)) throw new ApiError(404, 'MEMBER_NOT_FOUND', 'Membre introuvable.');
  const group = await groupInfo(groupId);
  if (group.owner_id !== actorId) throw new ApiError(403, 'OWNER_REQUIRED', 'Seul le propriétaire peut changer les rôles.');
  const role = (value as { role?: unknown } | null)?.role;
  if (role !== 'moderator' && role !== 'member') throw new ApiError(400, 'INVALID_ROLE', 'Rôle invalide.');
  if (targetId === group.owner_id) throw new ApiError(400, 'OWNER_ROLE_LOCKED', 'Le rôle du propriétaire ne change pas.');
  const rows = await database().query('UPDATE community_members SET role = $1 WHERE group_id = $2 AND user_id = $3 RETURNING user_id', [role, groupId, targetId]);
  if (!rows.length) throw new ApiError(404, 'MEMBER_NOT_FOUND', 'Membre introuvable.');
  if (role === 'moderator') await notifyUser(targetId, { title: 'Tu es modérateur', body: `Tu peux maintenant épingler, modérer et gérer les salons de « ${group.name} ».`, category: 'community', route: groupRoute(groupId) });
}

/**
 * Retire un membre du groupe. Le propriétaire peut retirer tout le monde ; un modérateur, seulement les membres.
 * Avec `ban`, la personne ne peut plus rejoindre ni demander à rejoindre.
 */
export async function removeMember(groupId: string, actorId: string, targetId: string, ban = false) {
  if (!isUuid(groupId) || !isUuid(targetId)) throw new ApiError(404, 'MEMBER_NOT_FOUND', 'Membre introuvable.');
  const group = await groupInfo(groupId);
  const actorRole = await requireStaff(groupId, actorId);
  if (targetId === actorId) throw new ApiError(400, 'CANNOT_REMOVE_SELF', 'Utilise « Quitter la communauté ».');
  if (targetId === group.owner_id) throw new ApiError(403, 'OWNER_PROTECTED', 'Le propriétaire ne peut pas être retiré.');
  const targets = await database().query('SELECT role FROM community_members WHERE group_id = $1 AND user_id = $2', [groupId, targetId]) as { role: MemberRole }[];
  if (!targets[0]) throw new ApiError(404, 'MEMBER_NOT_FOUND', 'Membre introuvable.');
  if (actorRole === 'moderator' && targets[0].role !== 'member') throw new ApiError(403, 'OWNER_REQUIRED', 'Seul le propriétaire peut retirer un modérateur.');
  const sql = database();
  await sql.transaction([
    sql`DELETE FROM community_members WHERE group_id = ${groupId} AND user_id = ${targetId}`,
    sql`DELETE FROM community_join_requests WHERE group_id = ${groupId} AND user_id = ${targetId}`,
    ...(ban ? [sql`INSERT INTO community_bans (group_id, user_id, banned_by) VALUES (${groupId}, ${targetId}, ${actorId}) ON CONFLICT DO NOTHING`] : []),
  ]);
  await notifyUser(targetId, { title: 'Tu ne fais plus partie d’une communauté', body: ban ? `L’équipe de « ${group.name} » t’a retiré du groupe et ne t’autorise plus à revenir.` : `L’équipe de « ${group.name} » t’a retiré du groupe.`, category: 'community', route: '/communities' });
}

/** Personnes bannies, visibles de l’équipe. */
export async function listBans(groupId: string, userId: string): Promise<CommunityBan[]> {
  if (!isUuid(groupId)) throw new ApiError(404, 'GROUP_NOT_FOUND', 'Groupe introuvable.');
  await requireStaff(groupId, userId);
  const rows = await database().query('SELECT b.user_id, u.name, b.created_at FROM community_bans b JOIN users u ON u.id = b.user_id WHERE b.group_id = $1 ORDER BY b.created_at DESC', [groupId]) as { user_id: string; name: string; created_at: string | Date }[];
  return rows.map((row) => ({ userId: row.user_id, name: row.name, bannedAt: new Date(row.created_at).toISOString() }));
}

/** Lève un bannissement : la personne peut de nouveau rejoindre. */
export async function unban(groupId: string, userId: string, targetId: string) {
  if (!isUuid(groupId) || !isUuid(targetId)) throw new ApiError(404, 'BAN_NOT_FOUND', 'Bannissement introuvable.');
  await requireStaff(groupId, userId);
  const rows = await database().query('DELETE FROM community_bans WHERE group_id = $1 AND user_id = $2 RETURNING user_id', [groupId, targetId]);
  if (!rows.length) throw new ApiError(404, 'BAN_NOT_FOUND', 'Bannissement introuvable.');
}

export { channelEmojis, MAX_CHANNELS };
