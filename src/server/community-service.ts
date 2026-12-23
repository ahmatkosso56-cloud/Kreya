import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import { notRestricted } from '@/server/moderation';
import { notifyUser, notifyUsers } from '@/server/notification-service';
import { communityLevels, levelFor } from '@/constants/community-levels';
import type { CommunityChannel, CommunityComment, CommunityGroup, CommunityLeaderboard, CommunityPost, GroupVisibility, LeaderboardEntry, Mention, PostReaction, ReactionEmoji } from '@/types/community';

type GroupRow = { id: string; owner_id: string; name: string; description: string; visibility: GroupVisibility; price?: number | string; currency?: string; accent: string; created_at: string | Date };
type MemberRow = { group_id: string; user_id: string; role: 'owner' | 'moderator' | 'member' };
type PostRow = { id: string; group_id: string; author_id: string; author_name: string; content: string; pinned: boolean; channel_id: string | null; edited_at: string | Date | null; created_at: string | Date; total: number | string; mentions: string[] | null };
type ChannelRow = { id: string; group_id: string; name: string; emoji: string; staff_only: boolean };
type ReactionRow = { post_id: string; user_id: string; emoji: ReactionEmoji };
type CommentRow = { id: string; post_id: string; author_id: string; author_name: string; content: string; created_at: string | Date; mentions: string[] | null };
type RequestRow = { group_id: string; user_id: string; user_name: string; created_at: string | Date };
type LikeRow = { post_id: string; user_id: string };

/** Une page de communauté reçoit ses 200 derniers messages ; l’annuaire, un aperçu de 3. */
const POSTS_PER_GROUP = 200;
const PREVIEW_POSTS = 3;

const accents: Record<GroupVisibility, string> = { public: '#164C3A', private: '#3976C4', premium: '#8C4B84' };

/** Regroupe les réactions d’un message par emoji, dans l’ordre où elles sont apparues. */
function groupReactions(rows: ReactionRow[]): PostReaction[] {
  const byEmoji = new Map<ReactionEmoji, string[]>();
  for (const row of rows) byEmoji.set(row.emoji, [...(byEmoji.get(row.emoji) ?? []), row.user_id]);
  return [...byEmoji].map(([emoji, userIds]) => ({ emoji, userIds }));
}

/** Noms des comptes actifs, pour afficher les mentions (un compte supprimé n’est plus cité). */
async function namesOf(ids: string[]) {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map<string, string>();
  const rows = await database().query("SELECT id, name FROM users WHERE id = ANY($1::uuid[]) AND status = 'active'", [unique]) as { id: string; name: string }[];
  return new Map(rows.map((row) => [row.id, row.name]));
}

const MAX_MENTIONS = 10;
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** « @Awa » cite Awa, pas « Awa Diop » : la mention doit finir le mot. */
const containsMention = (content: string, name: string) => new RegExp(`@${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, 'iu').test(content);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Garde les mentions valables : des membres du groupe (animateur compris), autres que l’auteur,
 * dont le texte contient bien « @Nom ». Au plus 10 par message.
 */
async function resolveMentions(groupId: string, authorId: string, content: string, raw: unknown): Promise<Mention[]> {
  if (!Array.isArray(raw) || !raw.length) return [];
  const ids = [...new Set(raw.filter((id): id is string => typeof id === 'string' && UUID.test(id) && id !== authorId))].slice(0, 30);
  if (!ids.length) return [];
  const rows = await database().query(
    `SELECT u.id, u.name FROM users u
     WHERE u.id = ANY($1::uuid[]) AND u.status = 'active'
       AND (EXISTS (SELECT 1 FROM community_members m WHERE m.group_id = $2 AND m.user_id = u.id)
         OR EXISTS (SELECT 1 FROM community_groups g WHERE g.id = $2 AND g.owner_id = u.id))`,
    [ids, groupId],
  ) as { id: string; name: string }[];
  return rows
    .filter((row) => containsMention(content, row.name))
    .slice(0, MAX_MENTIONS)
    .map((row) => ({ userId: row.id, name: row.name }));
}

async function notifyMentions(groupId: string, authorName: string, mentions: Mention[], content: string, postId: string, skip: string[] = []) {
  const targets = mentions.map((mention) => mention.userId).filter((id) => !skip.includes(id));
  if (!targets.length) return;
  const group = await groupInfo(groupId);
  await notifyUsers(targets, { title: `${authorName} te mentionne dans ${group.name}`, body: content.slice(0, 140), category: 'community', route: postRoute(groupId, postId) });
}

/** `postLimit` : nombre de messages envoyés par groupe (les épinglés d’abord, puis les plus récents). */
// `before` : seulement les messages non épinglés plus anciens que cette date (« Voir les messages plus anciens »).
async function hydrateGroups(rows: GroupRow[], userId: string | null, postLimit = POSTS_PER_GROUP, before: string | null = null): Promise<CommunityGroup[]> {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const members = await database().query('SELECT group_id, user_id, role FROM community_members WHERE group_id = ANY($1::uuid[])', [ids]) as MemberRow[];
  const readableIds = rows.filter((row) => row.visibility === 'public' || row.owner_id === userId || members.some((member) => member.group_id === row.id && member.user_id === userId)).map((row) => row.id);
  const posts = readableIds.length
    ? await database().query(`SELECT * FROM (SELECT p.id, p.group_id, p.author_id, u.name AS author_name, p.content, p.pinned, p.channel_id, p.edited_at, p.created_at, p.mentions, row_number() OVER (PARTITION BY p.group_id ORDER BY p.pinned DESC, p.created_at DESC) AS position, COUNT(*) OVER (PARTITION BY p.group_id) AS total FROM community_posts p JOIN users u ON u.id = p.author_id WHERE p.group_id = ANY($1::uuid[]) AND ${notRestricted('community_post', 'p.id')} AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = $2 AND b.blocked_id = p.author_id) AND ($4::timestamptz IS NULL OR (NOT p.pinned AND p.created_at < $4::timestamptz))) ranked WHERE position <= $3 ORDER BY pinned DESC, created_at DESC`, [readableIds, userId, postLimit, before]) as PostRow[]
    : [];
  const postIds = posts.map((post) => post.id);
  const comments = postIds.length
    ? await database().query(`SELECT c.id, c.post_id, c.author_id, u.name AS author_name, c.content, c.created_at, c.mentions FROM community_comments c JOIN users u ON u.id = c.author_id WHERE c.post_id = ANY($1::uuid[]) AND ${notRestricted('community_comment', 'c.id')} AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = $2 AND b.blocked_id = c.author_id) ORDER BY c.created_at`, [postIds, userId]) as CommentRow[]
    : [];
  const likes = postIds.length
    ? await database().query('SELECT post_id, user_id FROM community_post_likes WHERE post_id = ANY($1::uuid[])', [postIds]) as LikeRow[]
    : [];
  const reactions = postIds.length
    ? await database().query('SELECT post_id, user_id, emoji FROM community_post_reactions WHERE post_id = ANY($1::uuid[]) ORDER BY created_at', [postIds]) as ReactionRow[]
    : [];
  const paidAccess = userId && rows.some((row) => row.visibility === 'premium')
    ? await database().query("SELECT content_id FROM access_grants WHERE user_id = $1 AND content_type = 'community' AND content_id = ANY($2::text[])", [userId, ids]) as { content_id: string }[]
    : [];
  const mentionNames = await namesOf([...posts.flatMap((post) => post.mentions ?? []), ...comments.flatMap((comment) => comment.mentions ?? []), ...rows.map((row) => row.owner_id)]);
  const mentionsOf = (ids: string[] | null) => (ids ?? []).flatMap((id) => mentionNames.has(id) ? [{ userId: id, name: mentionNames.get(id)! }] : []);
  const channels = readableIds.length
    ? await database().query('SELECT id, group_id, name, emoji, staff_only FROM community_channels WHERE group_id = ANY($1::uuid[]) ORDER BY position, created_at', [readableIds]) as ChannelRow[]
    : [];
  // Le propriétaire voit toutes les demandes de son groupe ; les autres, seulement la leur.
  const requests = await database().query(
    `SELECT r.group_id, r.user_id, u.name AS user_name, r.created_at
     FROM community_join_requests r
     JOIN users u ON u.id = r.user_id AND u.status = 'active'
     JOIN community_groups g ON g.id = r.group_id
     WHERE r.group_id = ANY($1::uuid[]) AND (g.owner_id = $2 OR r.user_id = $2)
     ORDER BY r.created_at`,
    [ids, userId],
  ) as RequestRow[];
  return rows.map((row) => ({
    joinRequested: requests.some((item) => item.group_id === row.id && item.user_id === userId),
    joinRequests: row.owner_id === userId
      ? requests.filter((item) => item.group_id === row.id).map((item) => ({ userId: item.user_id, name: item.user_name, createdAt: new Date(item.created_at).toISOString() }))
      : [],
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    description: row.description,
    visibility: row.visibility,
    price: Number(row.price ?? 0),
    currency: row.currency ?? 'XOF',
    ownerName: mentionNames.get(row.owner_id) ?? '',
    hasPaidAccess: paidAccess.some((grant) => grant.content_id === row.id),
    accent: row.accent,
    memberIds: members.filter((member) => member.group_id === row.id).map((member) => member.user_id),
    postCount: Number(posts.find((post) => post.group_id === row.id)?.total ?? 0),
    detailed: postLimit > PREVIEW_POSTS,
    myRole: row.owner_id === userId ? 'owner' : members.find((member) => member.group_id === row.id && member.user_id === userId)?.role ?? null,
    channels: channels.filter((channel) => channel.group_id === row.id).map((channel): CommunityChannel => ({ id: channel.id, name: channel.name, emoji: channel.emoji, staffOnly: channel.staff_only })),
    posts: posts.filter((post) => post.group_id === row.id).map((post): CommunityPost => ({
      id: post.id,
      authorId: post.author_id,
      authorName: post.author_name,
      content: post.content,
      createdAt: new Date(post.created_at).toISOString(),
      likedBy: likes.filter((like) => like.post_id === post.id).map((like) => like.user_id),
      comments: comments.filter((comment) => comment.post_id === post.id).map((comment): CommunityComment => ({
        id: comment.id,
        authorId: comment.author_id,
        authorName: comment.author_name,
        content: comment.content,
        createdAt: new Date(comment.created_at).toISOString(),
        mentions: mentionsOf(comment.mentions),
      })),
      pinned: post.pinned,
      channelId: post.channel_id,
      editedAt: post.edited_at ? new Date(post.edited_at).toISOString() : null,
      reactions: groupReactions(reactions.filter((reaction) => reaction.post_id === post.id)),
      mentions: mentionsOf(post.mentions),
    })),
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

/** Liste des groupes ; sans compte (`userId` nul), seuls les messages des groupes publics sont envoyés. */
export async function listGroups(userId: string | null) {
  const rows = await database().query(`SELECT id, owner_id, name, description, visibility, price, currency, accent, created_at FROM community_groups g WHERE status = 'active' AND ${notRestricted('community_group', 'g.id')} AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = $1 AND b.blocked_id = g.owner_id) ORDER BY created_at DESC`, [userId]) as GroupRow[];
  return hydrateGroups(rows, userId, PREVIEW_POSTS);
}

const OLDER_PAGE = 50;

/** Messages plus anciens qu’une date, par pages de 50. */
export async function listOlderPosts(groupId: string, userId: string | null, before: string) {
  const date = new Date(before);
  if (Number.isNaN(date.getTime())) throw new ApiError(400, 'INVALID_CURSOR', 'Date invalide.');
  const rows = await groupRows(groupId, userId);
  const [group] = await hydrateGroups(rows, userId, OLDER_PAGE, date.toISOString());
  return { posts: group.posts, hasMore: (group.postCount ?? 0) > group.posts.length };
}

async function groupRows(groupId: string, userId: string | null) {
  if (!/^[0-9a-f-]{36}$/i.test(groupId)) throw new ApiError(404, 'GROUP_NOT_FOUND', 'Groupe introuvable.');
  const rows = await database().query(`SELECT id, owner_id, name, description, visibility, price, currency, accent, created_at FROM community_groups g WHERE id = $2 AND status = 'active' AND ${notRestricted('community_group', 'g.id')} AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = $1 AND b.blocked_id = g.owner_id)`, [userId, groupId]) as GroupRow[];
  if (!rows[0]) throw new ApiError(404, 'GROUP_NOT_FOUND', 'Groupe introuvable.');
  return rows;
}

/** Une communauté avec ses derniers messages, pour sa page. */
export async function getGroup(groupId: string, userId: string | null) {
  return (await hydrateGroups(await groupRows(groupId, userId), userId))[0];
}

export async function createGroup(userId: string, value: unknown) {
  const body = value as { name?: string; description?: string; visibility?: GroupVisibility; price?: unknown };
  const name = body?.name?.trim() ?? '';
  const description = body?.description?.trim() ?? '';
  if (name.length < 3 || name.length > 120) throw new ApiError(400, 'INVALID_NAME', 'Le nom doit contenir entre 3 et 120 caractères.');
  if (description.length < 10 || description.length > 2000) throw new ApiError(400, 'INVALID_DESCRIPTION', 'La description doit contenir au moins 10 caractères.');
  if (!body.visibility || !['public', 'private', 'premium'].includes(body.visibility)) throw new ApiError(400, 'INVALID_VISIBILITY', 'Visibilité invalide.');
  const visibility = body.visibility as GroupVisibility;
  const price = visibility === 'premium' ? Number(body.price) : 0;
  if (visibility === 'premium') {
    const roles = await database().query('SELECT role FROM users WHERE id = $1', [userId]) as { role: string }[];
    if (roles[0]?.role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Seul un compte créateur peut vendre l’accès à une communauté.');
    if (!Number.isInteger(price) || price < 500 || price > 5_000_000) throw new ApiError(400, 'INVALID_PRICE', 'Le prix d’accès va de 500 à 5 000 000 FCFA.');
  }
  const sql = database();
  const groupId = crypto.randomUUID();
  const [groupRows] = await sql.transaction((transaction) => [
    transaction`INSERT INTO community_groups (id, owner_id, name, description, visibility, price, accent) VALUES (${groupId}, ${userId}, ${name}, ${description}, ${visibility}, ${price}, ${accents[visibility]}) RETURNING id, owner_id, name, description, visibility, price, currency, accent, created_at`,
    transaction`INSERT INTO community_members (group_id, user_id, role) VALUES (${groupId}, ${userId}, 'owner')`,
  ]);
  return (await hydrateGroups(groupRows as GroupRow[], userId))[0];
}

export async function groupInfo(groupId: string) {
  const rows = await database().query(`SELECT id, owner_id, name, visibility FROM community_groups WHERE id = $1 AND status = 'active' AND ${notRestricted('community_group', 'community_groups.id')} LIMIT 1`, [groupId]) as { id: string; owner_id: string; name: string; visibility: GroupVisibility }[];
  if (!rows[0]) throw new ApiError(404, 'GROUP_NOT_FOUND', 'Groupe introuvable.');
  return rows[0];
}

export async function requireMember(groupId: string, userId: string) {
  await groupInfo(groupId);
  const rows = await database().query('SELECT role FROM community_members WHERE group_id = $1 AND user_id = $2 LIMIT 1', [groupId, userId]) as { role: string }[];
  if (!rows[0]) throw new ApiError(403, 'MEMBERSHIP_REQUIRED', 'Rejoins le groupe pour participer.');
  return rows[0].role;
}

const groupRoute = (groupId: string) => `/group/${groupId}`;
const postRoute = (groupId: string, postId: string) => `/post/${postId}?groupId=${groupId}`;

async function userName(userId: string) {
  const rows = await database()`SELECT name FROM users WHERE id = ${userId}` as { name: string }[];
  return rows[0]?.name ?? 'Un membre';
}

/** Un groupe public s’ouvre tout de suite ; un groupe privé attend l’accord de son propriétaire. */
export async function joinGroup(groupId: string, userId: string): Promise<'joined' | 'requested'> {
  const group = await groupInfo(groupId);
  const members = await database()`SELECT 1 FROM community_members WHERE group_id = ${groupId} AND user_id = ${userId}`;
  if (members.length) return 'joined';
  const bans = await database()`SELECT 1 FROM community_bans WHERE group_id = ${groupId} AND user_id = ${userId}`;
  if (bans.length) throw new ApiError(403, 'BANNED', 'L’équipe de cette communauté ne t’autorise plus à la rejoindre.');
  if (group.visibility === 'premium') {
    // L’accès déjà payé reste valable : on peut revenir après avoir quitté la communauté.
    const grants = await database().query("SELECT purchase_id FROM access_grants WHERE user_id = $1 AND content_type = 'community' AND content_id = $2 LIMIT 1", [userId, groupId]);
    if (!grants.length) throw new ApiError(402, 'PREMIUM_ACCESS_REQUIRED', 'Paie l’accès pour rejoindre cette communauté.');
    await database()`INSERT INTO community_members (group_id, user_id) VALUES (${groupId}, ${userId}) ON CONFLICT DO NOTHING`;
    return 'joined';
  }
  if (group.visibility === 'public') {
    await database()`INSERT INTO community_members (group_id, user_id) VALUES (${groupId}, ${userId}) ON CONFLICT DO NOTHING`;
    return 'joined';
  }
  const inserted = await database()`INSERT INTO community_join_requests (group_id, user_id) VALUES (${groupId}, ${userId}) ON CONFLICT DO NOTHING RETURNING user_id`;
  if (inserted.length) await notifyUser(group.owner_id, { title: 'Demande d’adhésion', body: `${await userName(userId)} veut rejoindre « ${group.name} ».`, category: 'community', route: groupRoute(groupId) });
  return 'requested';
}

/** Quitte le groupe, ou annule la demande en attente. */
export async function leaveGroup(groupId: string, userId: string) {
  const group = await groupInfo(groupId);
  if (group.owner_id === userId) throw new ApiError(400, 'OWNER_CANNOT_LEAVE', 'Tu es propriétaire de ce groupe : supprime-le pour le fermer.');
  const sql = database();
  await sql.transaction([
    sql`DELETE FROM community_members WHERE group_id = ${groupId} AND user_id = ${userId}`,
    sql`DELETE FROM community_join_requests WHERE group_id = ${groupId} AND user_id = ${userId}`,
  ]);
}

export async function reviewJoinRequest(groupId: string, ownerId: string, value: unknown) {
  const body = value as { userId?: string; action?: 'approve' | 'reject' } | null;
  if (!body?.userId || !body.action || !['approve', 'reject'].includes(body.action)) throw new ApiError(400, 'INVALID_REQUEST_ACTION', 'Action invalide.');
  const group = await groupInfo(groupId);
  if (group.owner_id !== ownerId) throw new ApiError(403, 'OWNER_REQUIRED', 'Seul le propriétaire peut gérer les demandes.');
  const rows = body.action === 'approve'
    ? await database()`
        WITH request AS (
          DELETE FROM community_join_requests WHERE group_id = ${groupId} AND user_id = ${body.userId} RETURNING group_id, user_id
        ), member AS (
          INSERT INTO community_members (group_id, user_id) SELECT group_id, user_id FROM request ON CONFLICT DO NOTHING
        )
        SELECT user_id FROM request`
    : await database()`DELETE FROM community_join_requests WHERE group_id = ${groupId} AND user_id = ${body.userId} RETURNING user_id`;
  if (!rows.length) throw new ApiError(404, 'REQUEST_NOT_FOUND', 'Cette demande n’existe plus.');
  if (body.action === 'approve') await notifyUser(body.userId, { title: 'Demande acceptée', body: `Bienvenue dans « ${group.name} ».`, category: 'community', route: groupRoute(groupId) });
}

export async function addPost(groupId: string, userId: string, value: unknown) {
  const role = await requireMember(groupId, userId);
  const content = typeof (value as { content?: unknown })?.content === 'string' ? (value as { content: string }).content.trim() : '';
  if (content.length < 2 || content.length > 5000) throw new ApiError(400, 'INVALID_CONTENT', 'Publication invalide.');
  let isAnnouncement = false;
  const rawChannel = (value as { channelId?: unknown })?.channelId;
  const channelId = typeof rawChannel === 'string' && rawChannel ? rawChannel : null;
  if (channelId) {
    if (!/^[0-9a-f-]{36}$/i.test(channelId)) throw new ApiError(404, 'CHANNEL_NOT_FOUND', 'Salon introuvable.');
    const channels = await database().query('SELECT staff_only FROM community_channels WHERE id = $1 AND group_id = $2', [channelId, groupId]) as { staff_only: boolean }[];
    if (!channels[0]) throw new ApiError(404, 'CHANNEL_NOT_FOUND', 'Salon introuvable.');
    if (channels[0].staff_only && role === 'member') throw new ApiError(403, 'STAFF_ONLY_CHANNEL', 'Seule l’équipe de la communauté publie dans ce salon.');
    isAnnouncement = channels[0].staff_only;
  }
  const mentions = await resolveMentions(groupId, userId, content, (value as { mentions?: unknown })?.mentions);
  const rows = await database().query('INSERT INTO community_posts (group_id, author_id, content, channel_id, mentions) VALUES ($1, $2, $3, $4, $5::uuid[]) RETURNING id, content, pinned, created_at', [groupId, userId, content, channelId, mentions.map((mention) => mention.userId)]) as { id: string; content: string; pinned: boolean; created_at: string | Date }[];
  const users = await database().query('SELECT name FROM users WHERE id = $1', [userId]) as { name: string }[];
  const row = rows[0];
  // Une annonce prévient déjà tout le monde : pas de seconde notification pour les mentions.
  if (isAnnouncement) await announceToMembers(groupId, userId, content);
  else await notifyMentions(groupId, users[0].name, mentions, content, row.id);
  return { id: row.id, authorId: userId, authorName: users[0].name, content: row.content, createdAt: new Date(row.created_at).toISOString(), likedBy: [], comments: [], pinned: row.pinned, channelId, reactions: [], mentions } satisfies CommunityPost;
}

/** Un message dans un salon d’annonces prévient tous les membres, sauf son auteur. */
async function announceToMembers(groupId: string, authorId: string, content: string) {
  const group = await groupInfo(groupId);
  const members = await database()`SELECT user_id FROM community_members WHERE group_id = ${groupId} AND user_id <> ${authorId}` as { user_id: string }[];
  const notification = { title: `📣 Annonce dans ${group.name}`, body: content.slice(0, 140), category: 'community' as const, route: groupRoute(groupId) };
  await notifyUsers(members.map((member) => member.user_id), notification);
}

/** L’auteur modifie le texte de son message. */
export async function editPost(groupId: string, postId: string, userId: string, value: unknown) {
  await requireMember(groupId, userId);
  const content = typeof (value as { content?: unknown })?.content === 'string' ? (value as { content: string }).content.trim() : '';
  if (content.length < 2 || content.length > 5000) throw new ApiError(400, 'INVALID_CONTENT', 'Publication invalide.');
  const posts = await database().query('SELECT author_id, mentions FROM community_posts WHERE id = $1 AND group_id = $2', [postId, groupId]) as { author_id: string; mentions: string[] | null }[];
  if (!posts[0]) throw new ApiError(404, 'POST_NOT_FOUND', 'Publication introuvable.');
  if (posts[0].author_id !== userId) throw new ApiError(403, 'AUTHOR_ONLY', 'Seul l’auteur peut modifier ce message.');
  const mentions = await resolveMentions(groupId, userId, content, (value as { mentions?: unknown })?.mentions);
  const rows = await database().query('UPDATE community_posts SET content = $1, mentions = $2::uuid[], edited_at = now(), updated_at = now() WHERE id = $3 RETURNING edited_at', [content, mentions.map((mention) => mention.userId), postId]) as { edited_at: string | Date }[];
  // Seules les personnes ajoutées par la modification sont prévenues.
  await notifyMentions(groupId, await userName(userId), mentions, content, postId, posts[0].mentions ?? []);
  return { content, editedAt: new Date(rows[0].edited_at).toISOString(), mentions };
}

export async function togglePostLike(groupId: string, postId: string, userId: string) {
  await requireMember(groupId, userId);
  const posts = await database().query('SELECT 1 FROM community_posts WHERE id = $1 AND group_id = $2 LIMIT 1', [postId, groupId]);
  if (!posts.length) throw new ApiError(404, 'POST_NOT_FOUND', 'Publication introuvable.');
  const existing = await database().query('SELECT 1 FROM community_post_likes WHERE post_id = $1 AND user_id = $2 LIMIT 1', [postId, userId]);
  if (existing.length) {
    await database()`DELETE FROM community_post_likes WHERE post_id = ${postId} AND user_id = ${userId}`;
    return false;
  }
  await database()`INSERT INTO community_post_likes (post_id, user_id) VALUES (${postId}, ${userId})`;
  return true;
}

export async function addComment(groupId: string, postId: string, userId: string, value: unknown) {
  await requireMember(groupId, userId);
  const content = typeof (value as { content?: unknown })?.content === 'string' ? (value as { content: string }).content.trim() : '';
  if (content.length < 2 || content.length > 2000) throw new ApiError(400, 'INVALID_CONTENT', 'Commentaire invalide.');
  const posts = await database().query(`SELECT author_id FROM community_posts WHERE id = $1 AND group_id = $2 AND ${notRestricted('community_post', 'community_posts.id')} LIMIT 1`, [postId, groupId]) as { author_id: string }[];
  if (!posts.length) throw new ApiError(404, 'POST_NOT_FOUND', 'Publication introuvable.');
  const mentions = await resolveMentions(groupId, userId, content, (value as { mentions?: unknown })?.mentions);
  const rows = await database().query('INSERT INTO community_comments (post_id, author_id, content, mentions) VALUES ($1, $2, $3, $4::uuid[]) RETURNING id, content, created_at', [postId, userId, content, mentions.map((mention) => mention.userId)]) as { id: string; content: string; created_at: string | Date }[];
  const users = await database().query('SELECT name FROM users WHERE id = $1', [userId]) as { name: string }[];
  if (posts[0].author_id !== userId) await notifyUser(posts[0].author_id, { title: `${users[0].name} a commenté ta publication`, body: content.slice(0, 140), category: 'community', route: postRoute(groupId, postId) });
  // L’auteur du message est déjà prévenu du commentaire.
  await notifyMentions(groupId, users[0].name, mentions, content, postId, [posts[0].author_id]);
  return { id: rows[0].id, authorId: userId, authorName: users[0].name, content: rows[0].content, createdAt: new Date(rows[0].created_at).toISOString(), mentions } satisfies CommunityComment;
}

export async function deletePost(groupId: string, postId: string, userId: string) {
  const role = await requireMember(groupId, userId);
  const posts = await database().query('SELECT author_id FROM community_posts WHERE id = $1 AND group_id = $2 LIMIT 1', [postId, groupId]) as { author_id: string }[];
  if (!posts[0]) throw new ApiError(404, 'POST_NOT_FOUND', 'Publication introuvable.');
  if (posts[0].author_id !== userId && role !== 'owner' && role !== 'moderator') throw new ApiError(403, 'MODERATOR_REQUIRED', 'Permission de modération requise.');
  await database()`DELETE FROM community_posts WHERE id = ${postId}`;
}

/** Épingle une publication en haut du fil (3 au maximum). Réservé au propriétaire et aux modérateurs. */
export async function setPostPinned(groupId: string, postId: string, userId: string, pinned: boolean) {
  const role = await requireMember(groupId, userId);
  if (role !== 'owner' && role !== 'moderator') throw new ApiError(403, 'MODERATOR_REQUIRED', 'Seul l’animateur peut épingler une publication.');
  if (pinned) {
    const count = await database().query('SELECT COUNT(*)::int AS count FROM community_posts WHERE group_id = $1 AND pinned AND id <> $2', [groupId, postId]) as { count: number }[];
    if (Number(count[0]?.count) >= 3) throw new ApiError(409, 'TOO_MANY_PINNED', 'Trois publications au maximum peuvent être épinglées.');
  }
  const rows = await database().query('UPDATE community_posts SET pinned = $1, updated_at = now() WHERE id = $2 AND group_id = $3 RETURNING id', [pinned, postId, groupId]);
  if (!rows.length) throw new ApiError(404, 'POST_NOT_FOUND', 'Publication introuvable.');
}

export async function archiveGroup(groupId: string, userId: string) {
  const rows = await database().query("UPDATE community_groups SET status = 'archived', updated_at = now() WHERE id = $1 AND owner_id = $2 AND status = 'active' RETURNING id", [groupId, userId]);
  if (!rows.length) throw new ApiError(403, 'OWNER_REQUIRED', 'Seul le propriétaire peut supprimer ce groupe.');
}

const LEADERBOARD_SIZE = 20;
const periodDays: Record<CommunityLeaderboard['period'], number | null> = { '7d': 7, '30d': 30, all: null };

/** Classement des membres : publications (2 points), commentaires (1), « j’aime » reçus d’un autre membre (1). */
export async function getLeaderboard(groupId: string, userId: string | null, period: CommunityLeaderboard['period']): Promise<CommunityLeaderboard> {
  if (!/^[0-9a-f-]{36}$/i.test(groupId)) throw new ApiError(404, 'GROUP_NOT_FOUND', 'Groupe introuvable.');
  const groups = await database().query(
    `SELECT g.id FROM community_groups g WHERE g.id = $1 AND g.status = 'active' AND ${notRestricted('community_group', 'g.id')}
       AND (g.visibility = 'public' OR g.owner_id = $2 OR EXISTS (SELECT 1 FROM community_members m WHERE m.group_id = g.id AND m.user_id = $2))`,
    [groupId, userId],
  );
  if (!groups.length) throw new ApiError(403, 'MEMBERS_ONLY', 'Le classement est réservé aux membres.');
  const days = periodDays[period];
  const since = days === null ? new Date(0) : new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const rows = await database().query(
    `WITH activity AS (
       SELECT p.author_id AS user_id, 2 AS points, p.created_at FROM community_posts p WHERE p.group_id = $1
       UNION ALL
       SELECT c.author_id, 1, c.created_at FROM community_comments c JOIN community_posts p ON p.id = c.post_id WHERE p.group_id = $1
       UNION ALL
       SELECT p.author_id, 1, l.created_at FROM community_post_likes l JOIN community_posts p ON p.id = l.post_id WHERE p.group_id = $1 AND l.user_id <> p.author_id
     )
     SELECT a.user_id, u.name,
       COALESCE(SUM(a.points) FILTER (WHERE a.created_at >= $2), 0)::int AS points,
       SUM(a.points)::int AS total_points
     FROM activity a
     JOIN users u ON u.id = a.user_id AND u.status = 'active'
     JOIN community_groups g ON g.id = $1
     WHERE a.user_id = g.owner_id OR EXISTS (SELECT 1 FROM community_members m WHERE m.group_id = $1 AND m.user_id = a.user_id)
     GROUP BY a.user_id, u.name`,
    [groupId, since.toISOString()],
  ) as { user_id: string; name: string; points: number; total_points: number }[];
  const ranked = rows
    .filter((row) => Number(row.points) > 0)
    .sort((a, b) => Number(b.points) - Number(a.points) || Number(b.total_points) - Number(a.total_points) || a.name.localeCompare(b.name, 'fr'))
    .map((row, index): LeaderboardEntry => ({ userId: row.user_id, name: row.name, points: Number(row.points), totalPoints: Number(row.total_points), level: levelFor(Number(row.total_points)).level, rank: index + 1 }));
  const mine = ranked.find((entry) => entry.userId === userId);
  const myRow = rows.find((row) => row.user_id === userId);
  const me = mine ?? (myRow
    ? { userId: myRow.user_id, name: myRow.name, points: 0, totalPoints: Number(myRow.total_points), level: levelFor(Number(myRow.total_points)).level, rank: 0 }
    : null);
  return { period, entries: ranked.slice(0, LEADERBOARD_SIZE), me, levels: communityLevels };
}

/** Communauté premium achetable par cette personne : ni la sienne, ni déjà rejointe, ni bannie. */
export async function loadPurchasableCommunity(groupId: string, buyerId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(groupId)) return null;
  const rows = await database().query(
    `SELECT g.id::text AS id, g.name AS title, g.price, g.currency, g.owner_id AS creator_id, u.name AS creator_name,
       EXISTS (SELECT 1 FROM community_members m WHERE m.group_id = g.id AND m.user_id = $2) AS is_member,
       EXISTS (SELECT 1 FROM community_bans b WHERE b.group_id = g.id AND b.user_id = $2) AS is_banned
     FROM community_groups g JOIN users u ON u.id = g.owner_id
     WHERE g.id = $1 AND g.status = 'active' AND g.visibility = 'premium' AND u.status = 'active' AND ${notRestricted('community_group', 'g.id')}
     LIMIT 1`,
    [groupId, buyerId],
  ) as { id: string; title: string; price: number | string; currency: string; creator_id: string; creator_name: string; is_member: boolean; is_banned: boolean }[];
  return rows[0] ?? null;
}
