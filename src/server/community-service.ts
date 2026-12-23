import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import { notRestricted } from '@/server/moderation';
import { notifyUser } from '@/server/notification-service';
import type { CommunityComment, CommunityGroup, CommunityPost, GroupVisibility } from '@/types/community';

type GroupRow = { id: string; owner_id: string; name: string; description: string; visibility: GroupVisibility; accent: string; created_at: string | Date };
type MemberRow = { group_id: string; user_id: string; role: 'owner' | 'moderator' | 'member' };
type PostRow = { id: string; group_id: string; author_id: string; author_name: string; content: string; pinned: boolean; created_at: string | Date };
type CommentRow = { id: string; post_id: string; author_id: string; author_name: string; content: string; created_at: string | Date };
type RequestRow = { group_id: string; user_id: string; user_name: string; created_at: string | Date };
type LikeRow = { post_id: string; user_id: string };

const accents: Record<GroupVisibility, string> = { public: '#164C3A', private: '#3976C4', premium: '#8C4B84' };

async function hydrateGroups(rows: GroupRow[], userId: string): Promise<CommunityGroup[]> {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const members = await database().query('SELECT group_id, user_id, role FROM community_members WHERE group_id = ANY($1::uuid[])', [ids]) as MemberRow[];
  const readableIds = rows.filter((row) => row.visibility === 'public' || row.owner_id === userId || members.some((member) => member.group_id === row.id && member.user_id === userId)).map((row) => row.id);
  const posts = readableIds.length
    ? await database().query(`SELECT p.id, p.group_id, p.author_id, u.name AS author_name, p.content, p.pinned, p.created_at FROM community_posts p JOIN users u ON u.id = p.author_id WHERE p.group_id = ANY($1::uuid[]) AND ${notRestricted('community_post', 'p.id')} AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = $2 AND b.blocked_id = p.author_id) ORDER BY p.pinned DESC, p.created_at DESC`, [readableIds, userId]) as PostRow[]
    : [];
  const postIds = posts.map((post) => post.id);
  const comments = postIds.length
    ? await database().query(`SELECT c.id, c.post_id, c.author_id, u.name AS author_name, c.content, c.created_at FROM community_comments c JOIN users u ON u.id = c.author_id WHERE c.post_id = ANY($1::uuid[]) AND ${notRestricted('community_comment', 'c.id')} AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = $2 AND b.blocked_id = c.author_id) ORDER BY c.created_at`, [postIds, userId]) as CommentRow[]
    : [];
  const likes = postIds.length
    ? await database().query('SELECT post_id, user_id FROM community_post_likes WHERE post_id = ANY($1::uuid[])', [postIds]) as LikeRow[]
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
    accent: row.accent,
    memberIds: members.filter((member) => member.group_id === row.id).map((member) => member.user_id),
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
      })),
      pinned: post.pinned,
    })),
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export async function listGroups(userId: string) {
  const rows = await database().query(`SELECT id, owner_id, name, description, visibility, accent, created_at FROM community_groups g WHERE status = 'active' AND ${notRestricted('community_group', 'g.id')} AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = $1 AND b.blocked_id = g.owner_id) ORDER BY created_at DESC`, [userId]) as GroupRow[];
  return hydrateGroups(rows, userId);
}

export async function createGroup(userId: string, value: unknown) {
  const body = value as { name?: string; description?: string; visibility?: GroupVisibility };
  const name = body?.name?.trim() ?? '';
  const description = body?.description?.trim() ?? '';
  if (name.length < 3 || name.length > 120) throw new ApiError(400, 'INVALID_NAME', 'Le nom doit contenir entre 3 et 120 caractères.');
  if (description.length < 10 || description.length > 2000) throw new ApiError(400, 'INVALID_DESCRIPTION', 'La description doit contenir au moins 10 caractères.');
  if (!body.visibility || !['public', 'private', 'premium'].includes(body.visibility)) throw new ApiError(400, 'INVALID_VISIBILITY', 'Visibilité invalide.');
  const visibility = body.visibility as GroupVisibility;
  const sql = database();
  const groupId = crypto.randomUUID();
  const [groupRows] = await sql.transaction((transaction) => [
    transaction`INSERT INTO community_groups (id, owner_id, name, description, visibility, accent) VALUES (${groupId}, ${userId}, ${name}, ${description}, ${visibility}, ${accents[visibility]}) RETURNING id, owner_id, name, description, visibility, accent, created_at`,
    transaction`INSERT INTO community_members (group_id, user_id, role) VALUES (${groupId}, ${userId}, 'owner')`,
  ]);
  return (await hydrateGroups(groupRows as GroupRow[], userId))[0];
}

async function groupInfo(groupId: string) {
  const rows = await database().query(`SELECT id, owner_id, name, visibility FROM community_groups WHERE id = $1 AND status = 'active' AND ${notRestricted('community_group', 'community_groups.id')} LIMIT 1`, [groupId]) as { id: string; owner_id: string; name: string; visibility: GroupVisibility }[];
  if (!rows[0]) throw new ApiError(404, 'GROUP_NOT_FOUND', 'Groupe introuvable.');
  return rows[0];
}

async function requireMember(groupId: string, userId: string) {
  await groupInfo(groupId);
  const rows = await database().query('SELECT role FROM community_members WHERE group_id = $1 AND user_id = $2 LIMIT 1', [groupId, userId]) as { role: string }[];
  if (!rows[0]) throw new ApiError(403, 'MEMBERSHIP_REQUIRED', 'Rejoins le groupe pour participer.');
  return rows[0].role;
}

const groupRoute = (groupId: string) => `/group/${groupId}`;

async function userName(userId: string) {
  const rows = await database()`SELECT name FROM users WHERE id = ${userId}` as { name: string }[];
  return rows[0]?.name ?? 'Un membre';
}

/** Un groupe public s’ouvre tout de suite ; un groupe privé attend l’accord de son propriétaire. */
export async function joinGroup(groupId: string, userId: string): Promise<'joined' | 'requested'> {
  const group = await groupInfo(groupId);
  const members = await database()`SELECT 1 FROM community_members WHERE group_id = ${groupId} AND user_id = ${userId}`;
  if (members.length) return 'joined';
  if (group.visibility === 'premium') throw new ApiError(402, 'PREMIUM_ACCESS_REQUIRED', 'L’abonnement aux groupes premium n’est pas encore disponible.');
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
  await requireMember(groupId, userId);
  const content = typeof (value as { content?: unknown })?.content === 'string' ? (value as { content: string }).content.trim() : '';
  if (content.length < 2 || content.length > 5000) throw new ApiError(400, 'INVALID_CONTENT', 'Publication invalide.');
  const rows = await database().query('INSERT INTO community_posts (group_id, author_id, content) VALUES ($1, $2, $3) RETURNING id, content, pinned, created_at', [groupId, userId, content]) as { id: string; content: string; pinned: boolean; created_at: string | Date }[];
  const users = await database().query('SELECT name FROM users WHERE id = $1', [userId]) as { name: string }[];
  const row = rows[0];
  return { id: row.id, authorId: userId, authorName: users[0].name, content: row.content, createdAt: new Date(row.created_at).toISOString(), likedBy: [], comments: [], pinned: row.pinned } satisfies CommunityPost;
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
  const rows = await database().query('INSERT INTO community_comments (post_id, author_id, content) VALUES ($1, $2, $3) RETURNING id, content, created_at', [postId, userId, content]) as { id: string; content: string; created_at: string | Date }[];
  const users = await database().query('SELECT name FROM users WHERE id = $1', [userId]) as { name: string }[];
  if (posts[0].author_id !== userId) await notifyUser(posts[0].author_id, { title: `${users[0].name} a commenté ta publication`, body: content.slice(0, 140), category: 'community', route: groupRoute(groupId) });
  return { id: rows[0].id, authorId: userId, authorName: users[0].name, content: rows[0].content, createdAt: new Date(rows[0].created_at).toISOString() } satisfies CommunityComment;
}

export async function deletePost(groupId: string, postId: string, userId: string) {
  const role = await requireMember(groupId, userId);
  const posts = await database().query('SELECT author_id FROM community_posts WHERE id = $1 AND group_id = $2 LIMIT 1', [postId, groupId]) as { author_id: string }[];
  if (!posts[0]) throw new ApiError(404, 'POST_NOT_FOUND', 'Publication introuvable.');
  if (posts[0].author_id !== userId && role !== 'owner' && role !== 'moderator') throw new ApiError(403, 'MODERATOR_REQUIRED', 'Permission de modération requise.');
  await database()`DELETE FROM community_posts WHERE id = ${postId}`;
}

export async function archiveGroup(groupId: string, userId: string) {
  const rows = await database().query("UPDATE community_groups SET status = 'archived', updated_at = now() WHERE id = $1 AND owner_id = $2 AND status = 'active' RETURNING id", [groupId, userId]);
  if (!rows.length) throw new ApiError(403, 'OWNER_REQUIRED', 'Seul le propriétaire peut supprimer ce groupe.');
}
