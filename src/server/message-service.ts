import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import { notRestricted } from '@/server/moderation';
import { notifyUser } from '@/server/notification-service';
import type { ConversationSummary, ConversationThread, DirectMessage, MessagePerson } from '@/types/message';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE = 50;

type PersonRow = { other_id: string; other_name: string; other_role: MessagePerson['role']; other_status: string; other_slug: string | null };
type MessageRow = { id: string; sender_id: string; content: string; created_at: string | Date };

const mapPerson = (row: PersonRow): MessagePerson => ({
  id: row.other_id, name: row.other_status === 'deleted' ? 'Compte supprimé' : row.other_name, role: row.other_role,
  shopSlug: row.other_role === 'creator' ? row.other_slug : null, active: row.other_status === 'active',
});
const mapMessage = (row: MessageRow): DirectMessage => ({ id: row.id, senderId: row.sender_id, content: row.content, createdAt: new Date(row.created_at).toISOString() });

const readContent = (value: unknown) => {
  const content = typeof (value as { content?: unknown })?.content === 'string' ? (value as { content: string }).content.trim() : '';
  if (!content || content.length > 2000) throw new ApiError(400, 'INVALID_MESSAGE', 'Écris un message de 2000 caractères au plus.');
  return content;
};

/** Colonnes de l’autre personne d’une conversation `c`, vue par `$1`. */
const otherColumns = `o.id AS other_id, o.name AS other_name, o.role AS other_role, o.status AS other_status, s.slug AS other_slug`;
const otherJoin = `JOIN users o ON o.id = CASE WHEN c.user_a = $1 THEN c.user_b ELSE c.user_a END LEFT JOIN creator_profiles s ON s.user_id = o.id`;

const blockedBetween = (left: string, right: string) =>
  `EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = ${left} AND b.blocked_id = ${right}) OR (b.blocker_id = ${right} AND b.blocked_id = ${left}))`;

/**
 * On peut écrire à un créateur, à quelqu’un avec qui on partage une communauté,
 * ou à quelqu’un qui nous a déjà écrit. Jamais si l’un a bloqué l’autre.
 */
async function assertCanContact(userId: string, otherId: string) {
  if (!UUID.test(otherId) || otherId === userId) throw new ApiError(400, 'INVALID_RECIPIENT', 'Destinataire invalide.');
  const rows = await database().query(
    `SELECT o.role, o.status,
       ${blockedBetween('$1::uuid', 'o.id')} AS blocked,
       EXISTS (SELECT 1 FROM community_members a JOIN community_members b ON b.group_id = a.group_id WHERE a.user_id = $1 AND b.user_id = o.id) AS shares_group,
       EXISTS (SELECT 1 FROM direct_conversations c WHERE (c.user_a = LEAST($1::uuid, o.id) AND c.user_b = GREATEST($1::uuid, o.id))) AS has_conversation
     FROM users o WHERE o.id = $2`,
    [userId, otherId],
  ) as { role: string; status: string; blocked: boolean; shares_group: boolean; has_conversation: boolean }[];
  const row = rows[0];
  if (!row || row.status !== 'active') throw new ApiError(404, 'RECIPIENT_NOT_FOUND', 'Cette personne n’est pas joignable.');
  if (row.blocked) throw new ApiError(403, 'RECIPIENT_BLOCKED', 'Vous ne pouvez pas vous écrire : l’un de vous a bloqué l’autre.');
  if (row.role !== 'creator' && !row.shares_group && !row.has_conversation) {
    throw new ApiError(403, 'CONTACT_NOT_ALLOWED', 'Tu peux écrire aux créateurs et aux membres de tes communautés.');
  }
}

async function assertNotFlooding(userId: string) {
  const rows = await database().query(
    `SELECT COUNT(*) FILTER (WHERE created_at > now() - interval '1 minute')::int AS minute,
            COUNT(*) FILTER (WHERE created_at > now() - interval '1 day')::int AS day
     FROM direct_messages WHERE sender_id = $1 AND created_at > now() - interval '1 day'`,
    [userId],
  ) as { minute: number; day: number }[];
  if ((rows[0]?.minute ?? 0) >= 20 || (rows[0]?.day ?? 0) >= 500) throw new ApiError(429, 'MESSAGE_LIMIT_REACHED', 'Tu envoies beaucoup de messages. Patiente un peu.');
}

/** Ajoute le message ; prévient le destinataire seulement s’il avait tout lu, pour ne pas l’inonder. */
async function insertMessage(userId: string, conversationId: string, recipientId: string, content: string): Promise<DirectMessage> {
  await assertNotFlooding(userId);
  const before = await database().query(
    'SELECT (CASE WHEN user_a = $2 THEN user_a_read_at ELSE user_b_read_at END) >= last_message_at AS all_read FROM direct_conversations WHERE id = $1',
    [conversationId, recipientId],
  ) as { all_read: boolean }[];
  const rows = await database().query('INSERT INTO direct_messages (conversation_id, sender_id, content) VALUES ($1, $2, $3) RETURNING id, sender_id, content, created_at', [conversationId, userId, content]) as MessageRow[];
  await database().query(
    'UPDATE direct_conversations SET last_message_at = $2, user_a_read_at = CASE WHEN user_a = $3 THEN $2 ELSE user_a_read_at END, user_b_read_at = CASE WHEN user_b = $3 THEN $2 ELSE user_b_read_at END WHERE id = $1',
    [conversationId, rows[0].created_at, userId],
  );
  if (before[0]?.all_read !== false) {
    const sender = await database().query('SELECT name FROM users WHERE id = $1', [userId]) as { name: string }[];
    await notifyUser(recipientId, { title: `Nouveau message de ${sender[0]?.name ?? 'quelqu’un'}`, body: content.length > 120 ? `${content.slice(0, 117)}…` : content, category: 'community', route: `/conversation/${conversationId}` });
  }
  return mapMessage(rows[0]);
}

/** Démarre la conversation avec cette personne (ou reprend celle qui existe) et envoie le message. */
export async function sendFirstMessage(userId: string, value: unknown) {
  const otherId = typeof (value as { userId?: unknown })?.userId === 'string' ? (value as { userId: string }).userId : '';
  const content = readContent(value);
  await assertCanContact(userId, otherId);
  const [userA, userB] = userId < otherId ? [userId, otherId] : [otherId, userId];
  const rows = await database().query(
    `INSERT INTO direct_conversations (user_a, user_b) VALUES ($1, $2)
     ON CONFLICT (user_a, user_b) DO UPDATE SET user_a = EXCLUDED.user_a RETURNING id`,
    [userA, userB],
  ) as { id: string }[];
  const message = await insertMessage(userId, rows[0].id, otherId, content);
  return { conversationId: rows[0].id, message };
}

async function participantRow(userId: string, conversationId: string) {
  if (!UUID.test(conversationId)) throw new ApiError(404, 'CONVERSATION_NOT_FOUND', 'Conversation introuvable.');
  const rows = await database().query(
    `SELECT c.id, ${otherColumns}, CASE WHEN c.user_a = $1 THEN c.user_b_read_at ELSE c.user_a_read_at END AS other_read_at,
       ${blockedBetween('$1::uuid', 'o.id')} AS blocked
     FROM direct_conversations c ${otherJoin}
     WHERE c.id = $2 AND $1 IN (c.user_a, c.user_b)`,
    [userId, conversationId],
  ) as (PersonRow & { id: string; other_read_at: string | Date; blocked: boolean })[];
  if (!rows[0]) throw new ApiError(404, 'CONVERSATION_NOT_FOUND', 'Conversation introuvable.');
  return rows[0];
}

/** Messages d’une conversation, du plus ancien au plus récent ; marque la conversation comme lue. */
export async function getConversation(userId: string, conversationId: string, before?: string | null): Promise<ConversationThread> {
  const row = await participantRow(userId, conversationId);
  const cursor = before && !Number.isNaN(Date.parse(before)) ? new Date(before).toISOString() : null;
  const rows = await database().query(
    `SELECT id, sender_id, content, created_at FROM direct_messages m
     WHERE conversation_id = $1 AND ($2::timestamptz IS NULL OR created_at < $2::timestamptz) AND ${notRestricted('direct_message', 'm.id')}
     ORDER BY created_at DESC LIMIT ${PAGE + 1}`,
    [conversationId, cursor],
  ) as MessageRow[];
  if (!cursor) {
    await database().query('UPDATE direct_conversations SET user_a_read_at = CASE WHEN user_a = $2 THEN now() ELSE user_a_read_at END, user_b_read_at = CASE WHEN user_b = $2 THEN now() ELSE user_b_read_at END WHERE id = $1', [conversationId, userId]);
  }
  const other = mapPerson(row);
  return {
    id: row.id, other,
    messages: rows.slice(0, PAGE).reverse().map(mapMessage),
    hasMore: rows.length > PAGE,
    otherReadAt: new Date(row.other_read_at).toISOString(),
    canReply: other.active && !row.blocked,
  };
}

export async function replyInConversation(userId: string, conversationId: string, value: unknown) {
  const content = readContent(value);
  const row = await participantRow(userId, conversationId);
  if (row.blocked) throw new ApiError(403, 'RECIPIENT_BLOCKED', 'Vous ne pouvez plus vous écrire : l’un de vous a bloqué l’autre.');
  if (row.other_status !== 'active') throw new ApiError(404, 'RECIPIENT_NOT_FOUND', 'Cette personne n’est plus joignable.');
  return insertMessage(userId, conversationId, row.other_id, content);
}

/** Boîte de réception : conversations les plus récentes d’abord, sans les personnes bloquées. */
export async function listConversations(userId: string): Promise<{ conversations: ConversationSummary[]; unreadTotal: number }> {
  const rows = await database().query(
    `SELECT c.id, c.last_message_at, ${otherColumns},
       last.id AS message_id, last.sender_id, last.content, last.created_at,
       (SELECT COUNT(*)::int FROM direct_messages m WHERE m.conversation_id = c.id AND m.sender_id <> $1
          AND m.created_at > CASE WHEN c.user_a = $1 THEN c.user_a_read_at ELSE c.user_b_read_at END
          AND ${notRestricted('direct_message', 'm.id')}) AS unread_count
     FROM direct_conversations c ${otherJoin}
     LEFT JOIN LATERAL (SELECT m.id, m.sender_id, m.content, m.created_at FROM direct_messages m WHERE m.conversation_id = c.id AND ${notRestricted('direct_message', 'm.id')} ORDER BY m.created_at DESC LIMIT 1) last ON true
     WHERE $1 IN (c.user_a, c.user_b) AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = $1 AND b.blocked_id = o.id)
     ORDER BY c.last_message_at DESC LIMIT 100`,
    [userId],
  ) as (PersonRow & { id: string; last_message_at: string | Date; message_id: string | null; sender_id: string; content: string; created_at: string | Date; unread_count: number })[];
  const conversations = rows.map((row): ConversationSummary => ({
    id: row.id,
    other: mapPerson(row),
    lastMessage: row.message_id ? mapMessage({ id: row.message_id, sender_id: row.sender_id, content: row.content, created_at: row.created_at }) : null,
    unreadCount: Number(row.unread_count),
    lastMessageAt: new Date(row.last_message_at).toISOString(),
  }));
  return { conversations, unreadTotal: conversations.reduce((total, item) => total + item.unreadCount, 0) };
}

/** Conversation déjà ouverte avec cette personne, pour éviter d’en recréer une depuis une fiche. */
export async function findConversationWith(userId: string, otherId: string) {
  if (!UUID.test(otherId)) return null;
  const rows = await database().query('SELECT id FROM direct_conversations WHERE user_a = LEAST($1::uuid, $2::uuid) AND user_b = GREATEST($1::uuid, $2::uuid)', [userId, otherId]) as { id: string }[];
  return rows[0]?.id ?? null;
}
