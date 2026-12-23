import { database } from '@/server/database';
import { ApiError } from '@/server/api-error';
import type { KreyaNotification, NotificationCategory, NotificationPreferences } from '@/types/notification';

type Row = { id: string; title: string; body: string; category: NotificationCategory; route: string | null; scheduled_for: string | Date | null; read_at: string | Date | null; created_at: string | Date };
const map = (row: Row): KreyaNotification => ({ id: row.id, title: row.title, body: row.body, category: row.category, route: (row.route ?? undefined) as KreyaNotification['route'], scheduledFor: row.scheduled_for ? new Date(row.scheduled_for).toISOString() : undefined, createdAt: new Date(row.created_at).toISOString(), read: Boolean(row.read_at) });

export async function listNotifications(userId: string) {
  const rows = await database().query('SELECT id, title, body, category, route, scheduled_for, read_at, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100', [userId]) as Row[];
  return rows.map(map);
}
export async function createNotification(userId: string, value: unknown) {
  const body = value as Partial<KreyaNotification>;
  if (!body.title?.trim() || !body.body?.trim()) throw new ApiError(400, 'INVALID_NOTIFICATION', 'Notification invalide.');
  if (!body.category || !['course', 'community', 'sale', 'reminder', 'system'].includes(body.category)) throw new ApiError(400, 'INVALID_CATEGORY', 'Catégorie invalide.');
  const rows = await database().query('INSERT INTO notifications (user_id, title, body, category, route, scheduled_for) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, title, body, category, route, scheduled_for, read_at, created_at', [userId, body.title.trim().slice(0, 160), body.body.trim().slice(0, 1000), body.category, typeof body.route === 'string' ? body.route : null, body.scheduledFor ?? null]) as Row[];
  return map(rows[0]);
}
export async function notificationAction(userId: string, action: 'read' | 'read_all' | 'delete', id?: string) {
  if (!['read', 'read_all', 'delete'].includes(action)) throw new ApiError(400, 'INVALID_ACTION', 'Action invalide.');
  if (action === 'read_all') { await database()`UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE user_id = ${userId}`; return; }
  if (!id) throw new ApiError(400, 'ID_REQUIRED', 'Notification requise.');
  if (action === 'read') await database()`UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE id = ${id} AND user_id = ${userId}`;
  else await database()`DELETE FROM notifications WHERE id = ${id} AND user_id = ${userId}`;
}
export async function getPreferences(userId: string): Promise<NotificationPreferences> {
  await database()`INSERT INTO notification_preferences (user_id) VALUES (${userId}) ON CONFLICT DO NOTHING`;
  const rows = await database().query('SELECT course_reminders, community_activity, sales, product_news FROM notification_preferences WHERE user_id = $1', [userId]) as { course_reminders: boolean; community_activity: boolean; sales: boolean; product_news: boolean }[];
  const row = rows[0]; return { courseReminders: row.course_reminders, communityActivity: row.community_activity, sales: row.sales, productNews: row.product_news };
}
export async function updatePreferences(userId: string, value: unknown) {
  const body = value as NotificationPreferences;
  if (['courseReminders', 'communityActivity', 'sales', 'productNews'].some((key) => typeof body?.[key as keyof NotificationPreferences] !== 'boolean')) throw new ApiError(400, 'INVALID_PREFERENCES', 'Préférences invalides.');
  await database()`INSERT INTO notification_preferences (user_id, course_reminders, community_activity, sales, product_news) VALUES (${userId}, ${body.courseReminders}, ${body.communityActivity}, ${body.sales}, ${body.productNews}) ON CONFLICT (user_id) DO UPDATE SET course_reminders = EXCLUDED.course_reminders, community_activity = EXCLUDED.community_activity, sales = EXCLUDED.sales, product_news = EXCLUDED.product_news, updated_at = now()`;
  return body;
}
export async function registerPushToken(userId: string, token: string, platform: string) {
  if (!/^(Expo|Exponent)PushToken\[.+\]$/.test(token) || !['ios', 'android'].includes(platform)) throw new ApiError(400, 'INVALID_PUSH_TOKEN', 'Jeton push invalide.');
  await database()`INSERT INTO push_tokens (token, user_id, platform) VALUES (${token}, ${userId}, ${platform}) ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform, active = true, updated_at = now()`;
}

const preferenceByCategory: Partial<Record<NotificationCategory, string>> = { sale: 'sales', community: 'community_activity', course: 'course_reminders' };

type ServerNotification = { title: string; body: string; category: NotificationCategory; route?: string };

/** Notification envoyée par le serveur (vente, retrait, demande d’adhésion…) : centre de notifications + push. */
export async function notifyUser(userId: string, notification: ServerNotification) {
  await notifyUsers([userId], notification);
}

const PUSH_BATCH = 100; // limite d’Expo par requête

/**
 * Même notification pour plusieurs personnes (annonce, nouveau live…), en une requête :
 * respecte les préférences de chacun, puis envoie les push par lots.
 */
export async function notifyUsers(userIds: string[], notification: ServerNotification) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return;
  const sql = database();
  const preference = preferenceByCategory[notification.category];
  const inserted = await sql.query(
    `INSERT INTO notifications (user_id, title, body, category, route)
     SELECT u.id, $2, $3, $4, $5
     FROM users u
     LEFT JOIN notification_preferences np ON np.user_id = u.id
     WHERE u.id = ANY($1::uuid[]) AND u.status = 'active' AND ${preference ? `COALESCE(np.${preference}, true)` : 'true'}
     RETURNING user_id`,
    [ids, notification.title.slice(0, 160), notification.body.slice(0, 1000), notification.category, notification.route ?? null],
  ) as { user_id: string }[];
  if (!inserted.length) return;

  // Au plus 10 appareils par personne, les plus récents.
  const tokens = await sql.query(
    `SELECT token FROM (
       SELECT token, row_number() OVER (PARTITION BY user_id ORDER BY updated_at DESC) AS rank
       FROM push_tokens WHERE user_id = ANY($1::uuid[]) AND active = true
     ) recent WHERE rank <= 10`,
    [inserted.map((row) => row.user_id)],
  ) as { token: string }[];
  for (let index = 0; index < tokens.length; index += PUSH_BATCH) await sendPush(tokens.slice(index, index + PUSH_BATCH), notification);
}

async function sendPush(tokens: { token: string }[], notification: ServerNotification) {
  try {
    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(tokens.map(({ token }) => ({ to: token, title: notification.title, body: notification.body, sound: 'default', data: notification.route ? { url: notification.route } : {} }))),
      signal: AbortSignal.timeout(8_000),
    });
    const result = await response.json() as { data?: { status: string; details?: { error?: string } }[] };
    const expired = tokens.filter((_, index) => result.data?.[index]?.details?.error === 'DeviceNotRegistered').map(({ token }) => token);
    if (expired.length) await database().query('UPDATE push_tokens SET active = false WHERE token = ANY($1::text[])', [expired]);
  } catch (error) {
    console.error('Notification push non envoyée.', error instanceof Error ? error.message : error);
  }
}
