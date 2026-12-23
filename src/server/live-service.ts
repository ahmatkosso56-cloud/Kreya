import { randomBytes } from 'node:crypto';

import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import { notifyUser, notifyUsers } from '@/server/notification-service';
import { foldSql } from '@/server/search-text';
import type { CreatorLive, LiveEvent, LiveInput, LiveMeeting, LivePhase } from '@/types/live';

const MINUTE = 60_000;
/** Les inscrits peuvent entrer dans la salle 15 minutes avant le début. */
const JOIN_EARLY_MINUTES = 15;
/** L’animateur peut ouvrir sa salle une heure avant. */
const HOST_EARLY_MINUTES = 60;
/** La salle reste ouverte 30 minutes après la fin prévue. */
const JOIN_LATE_MINUTES = 30;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KREYA_ROOM_PREFIX = 'https://meet.jit.si/';

type LiveRow = {
  id: string; title: string; description: string; status: LiveEvent['status']; starts_at: string | Date; duration_minutes: number;
  price: string | number; currency: string; creator_id: string; creator_name: string; creator_slug: string | null;
  community_id: string | null; community_name: string | null; capacity: number | null; external_url: string | null; replay_url: string | null;
  registered_count: number; is_registered: boolean; is_member: boolean;
};

const liveSelect = `
  SELECT le.id, le.title, le.description, le.status, le.starts_at, le.duration_minutes, le.price, le.currency,
    le.creator_id, u.name AS creator_name, cp.slug AS creator_slug,
    le.community_id, g.name AS community_name, le.capacity, le.external_url, le.replay_url,
    (SELECT COUNT(*) FROM live_registrations r WHERE r.live_id = le.id)::int AS registered_count,
    EXISTS (SELECT 1 FROM live_registrations r WHERE r.live_id = le.id AND r.user_id = $1) AS is_registered,
    (le.community_id IS NULL OR g.owner_id = $1 OR EXISTS (SELECT 1 FROM community_members m WHERE m.group_id = le.community_id AND m.user_id = $1)) AS is_member
  FROM live_events le
  JOIN users u ON u.id = le.creator_id
  LEFT JOIN creator_profiles cp ON cp.user_id = u.id
  LEFT JOIN community_groups g ON g.id = le.community_id`;

const endOf = (row: Pick<LiveRow, 'starts_at' | 'duration_minutes'>) => new Date(new Date(row.starts_at).getTime() + Number(row.duration_minutes) * MINUTE);

function phaseOf(row: LiveRow, now = Date.now()): LivePhase {
  if (row.status === 'cancelled') return 'cancelled';
  const start = new Date(row.starts_at).getTime();
  if (now < start) return 'upcoming';
  return now < endOf(row).getTime() ? 'live' : 'ended';
}

function mapLive(row: LiveRow, viewerId: string | null): LiveEvent {
  const now = Date.now();
  const start = new Date(row.starts_at).getTime();
  const end = endOf(row).getTime();
  const isOwner = row.creator_id === viewerId;
  const phase = phaseOf(row, now);
  const opensAt = start - (isOwner ? HOST_EARLY_MINUTES : JOIN_EARLY_MINUTES) * MINUTE;
  const canEnter = (isOwner || (row.is_registered && row.is_member)) && row.status === 'published' && now >= opensAt && now <= end + JOIN_LATE_MINUTES * MINUTE;
  const hasAccess = isOwner || row.is_registered;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    phase,
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(end).toISOString(),
    durationMinutes: Number(row.duration_minutes),
    price: Number(row.price),
    currency: row.currency,
    creatorId: row.creator_id,
    creatorName: row.creator_name,
    creatorSlug: row.creator_slug,
    community: row.community_id && row.community_name ? { id: row.community_id, name: row.community_name } : null,
    capacity: row.capacity === null ? null : Number(row.capacity),
    registeredCount: Number(row.registered_count),
    isRegistered: Boolean(row.is_registered),
    isMember: Boolean(row.is_member),
    isOwner,
    joinUrl: canEnter ? row.external_url : null,
    joinOpensAt: new Date(opensAt).toISOString(),
    replayUrl: hasAccess && phase === 'ended' ? row.replay_url : null,
    hasReplay: Boolean(row.replay_url),
    meeting: row.external_url?.startsWith(KREYA_ROOM_PREFIX) ? 'kreya' : 'external',
  };
}

function requireCreator(role: string | undefined) {
  if (role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
}

const httpsUrl = (value: unknown, field: string) => {
  const url = typeof value === 'string' ? value.trim() : '';
  if (!/^https:\/\/[^\s]+$/i.test(url) || url.length > 500) throw new ApiError(400, 'INVALID_URL', `${field} : utilise un lien qui commence par https://.`);
  return url;
};

/** Salle de visioconférence Jitsi Meet, gratuite, avec un nom impossible à deviner. */
const newKreyaRoom = () => `${KREYA_ROOM_PREFIX}Kreya-${randomBytes(12).toString('hex')}`;

function validateLive(value: unknown) {
  if (!value || typeof value !== 'object') throw new ApiError(400, 'INVALID_BODY', 'Live invalide.');
  const body = value as Partial<LiveInput>;
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (title.length < 3 || title.length > 180) throw new ApiError(400, 'INVALID_TITLE', 'Le titre doit contenir entre 3 et 180 caractères.');
  if (description.length < 10 || description.length > 5000) throw new ApiError(400, 'INVALID_DESCRIPTION', 'Décris ton live en au moins 10 caractères.');
  const startsAt = new Date(typeof body.startsAt === 'string' ? body.startsAt : '');
  if (Number.isNaN(startsAt.getTime())) throw new ApiError(400, 'INVALID_DATE', 'Date du live invalide.');
  if (startsAt.getTime() < Date.now() + 5 * MINUTE) throw new ApiError(400, 'DATE_IN_PAST', 'Choisis une date au moins 5 minutes dans le futur.');
  if (startsAt.getTime() > Date.now() + 366 * 24 * 60 * MINUTE) throw new ApiError(400, 'INVALID_DATE', 'Un live se planifie au plus un an à l’avance.');
  const durationMinutes = Number(body.durationMinutes);
  if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 480) throw new ApiError(400, 'INVALID_DURATION', 'La durée doit être comprise entre 15 minutes et 8 heures.');
  const price = Number(body.price ?? 0);
  if (!Number.isInteger(price) || price < 0 || price > 50_000_000) throw new ApiError(400, 'INVALID_PRICE', 'Prix invalide.');
  const capacity = body.capacity === undefined || body.capacity === null ? null : Number(body.capacity);
  if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 100_000)) throw new ApiError(400, 'INVALID_CAPACITY', 'Nombre de places invalide.');
  const communityId = typeof body.communityId === 'string' && body.communityId ? body.communityId : null;
  if (communityId && !UUID_PATTERN.test(communityId)) throw new ApiError(404, 'GROUP_NOT_FOUND', 'Communauté introuvable.');
  const meeting: LiveMeeting = body.meeting === 'external' ? 'external' : 'kreya';
  const meetingUrl = meeting === 'external' ? httpsUrl(body.meetingUrl, 'Lien de la réunion') : null;
  return { title, description, startsAt, durationMinutes, price, capacity, communityId, meeting, meetingUrl, publish: body.publish !== false };
}

async function requireOwnedCommunity(userId: string, communityId: string | null) {
  if (!communityId) return null;
  const rows = await database().query("SELECT id, name FROM community_groups WHERE id = $1 AND owner_id = $2 AND status = 'active' LIMIT 1", [communityId, userId]) as { id: string; name: string }[];
  if (!rows[0]) throw new ApiError(404, 'GROUP_NOT_FOUND', 'Choisis une de tes communautés.');
  return rows[0];
}

async function loadLive(liveId: string, viewerId: string | null) {
  if (!UUID_PATTERN.test(liveId)) throw new ApiError(404, 'LIVE_NOT_FOUND', 'Live introuvable.');
  const rows = await database().query(`${liveSelect} WHERE le.id = $2 LIMIT 1`, [viewerId, liveId]) as LiveRow[];
  return rows[0];
}

async function requireOwnedLive(userId: string, liveId: string) {
  const row = await loadLive(liveId, userId);
  if (!row || row.creator_id !== userId || row.status === 'archived') throw new ApiError(404, 'LIVE_NOT_FOUND', 'Live introuvable.');
  return row;
}

async function notifyMany(userIds: string[], notification: Parameters<typeof notifyUser>[1]) {
  await notifyUsers(userIds, notification).catch((error) => console.error('Notifications non envoyées.', error instanceof Error ? error.message : error));
}

const registrantIds = async (liveId: string) =>
  (await database().query('SELECT user_id FROM live_registrations WHERE live_id = $1', [liveId]) as { user_id: string }[]).map((row) => row.user_id);

const formatWhen = (date: Date) => date.toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' (GMT)';

export async function createLive(userId: string, role: string | undefined, value: unknown) {
  requireCreator(role);
  const input = validateLive(value);
  const community = await requireOwnedCommunity(userId, input.communityId);
  const rows = await database().query(
    `INSERT INTO live_events (creator_id, title, description, status, access_type, price, starts_at, duration_minutes, community_id, capacity, external_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
    [userId, input.title, input.description, input.publish ? 'published' : 'draft', input.price > 0 ? 'paid' : 'free', input.price,
      input.startsAt.toISOString(), input.durationMinutes, community?.id ?? null, input.capacity, input.meetingUrl ?? newKreyaRoom()],
  ) as { id: string }[];
  const id = rows[0].id;
  if (input.publish && community) await announceToCommunity(userId, id, input.title, community, input.startsAt);
  return getCreatorLive(userId, id);
}

async function announceToCommunity(ownerId: string, liveId: string, title: string, community: { id: string; name: string }, startsAt: Date) {
  const members = await database().query('SELECT user_id FROM community_members WHERE group_id = $1 AND user_id <> $2', [community.id, ownerId]) as { user_id: string }[];
  await notifyMany(members.map((row) => row.user_id), { title: `Nouveau live dans ${community.name}`, body: `${title} — ${formatWhen(startsAt)}`, category: 'community', route: `/live/${liveId}` });
}

export async function updateLive(userId: string, role: string | undefined, liveId: string, value: unknown) {
  requireCreator(role);
  const current = await requireOwnedLive(userId, liveId);
  if (current.status === 'cancelled') throw new ApiError(409, 'LIVE_CANCELLED', 'Ce live est annulé.');
  if (phaseOf(current) !== 'upcoming') throw new ApiError(409, 'LIVE_STARTED', 'Un live commencé ou terminé ne se modifie plus.');
  const input = validateLive(value);
  const community = await requireOwnedCommunity(userId, input.communityId);
  const paid = await database().query("SELECT 1 FROM live_registrations WHERE live_id = $1 AND payment_id IS NOT NULL LIMIT 1", [liveId]);
  if (paid.length && input.price !== Number(current.price)) throw new ApiError(409, 'LIVE_HAS_BUYERS', 'Des places ont déjà été vendues : le prix ne peut plus changer.');
  if (input.capacity !== null && input.capacity < Number(current.registered_count)) throw new ApiError(409, 'CAPACITY_TOO_LOW', `${current.registered_count} personnes sont déjà inscrites.`);
  const keepRoom = input.meeting === 'kreya' && current.external_url?.startsWith(KREYA_ROOM_PREFIX);
  const wasDraft = current.status === 'draft';
  const status = wasDraft && input.publish ? 'published' : current.status;
  await database().query(
    `UPDATE live_events SET title = $1, description = $2, price = $3, access_type = $4, starts_at = $5, duration_minutes = $6,
       community_id = $7, capacity = $8, external_url = $9, status = $10,
       reminder_sent_at = CASE WHEN starts_at <> $5 THEN NULL ELSE reminder_sent_at END, updated_at = now()
     WHERE id = $11`,
    [input.title, input.description, input.price, input.price > 0 ? 'paid' : 'free', input.startsAt.toISOString(), input.durationMinutes,
      community?.id ?? null, input.capacity, input.meetingUrl ?? (keepRoom ? current.external_url : newKreyaRoom()), status, liveId],
  );
  if (new Date(current.starts_at).getTime() !== input.startsAt.getTime()) {
    await notifyMany(await registrantIds(liveId), { title: 'Ton live change d’horaire', body: `${input.title} — ${formatWhen(input.startsAt)}`, category: 'reminder', route: `/live/${liveId}` });
  }
  if (wasDraft && status === 'published' && community) await announceToCommunity(userId, liveId, input.title, community, input.startsAt);
  return getCreatorLive(userId, liveId);
}

/** Annule le live et prévient les inscrits. Les places payées sont remboursées par l’équipe Kreya. */
export async function cancelLive(userId: string, role: string | undefined, liveId: string) {
  requireCreator(role);
  const current = await requireOwnedLive(userId, liveId);
  if (current.status === 'cancelled') return { paidRegistrations: 0 };
  if (phaseOf(current) === 'ended') throw new ApiError(409, 'LIVE_ENDED', 'Ce live est déjà terminé.');
  await database().query("UPDATE live_events SET status = 'cancelled', cancelled_at = now(), updated_at = now() WHERE id = $1", [liveId]);
  const paid = await database().query('SELECT COUNT(*)::int AS count FROM live_registrations WHERE live_id = $1 AND payment_id IS NOT NULL', [liveId]) as { count: number }[];
  await notifyMany(await registrantIds(liveId), {
    title: 'Live annulé',
    body: `${current.title} n’aura pas lieu.${Number(paid[0]?.count) ? ' Si tu as payé ta place, Kreya te rembourse.' : ''}`,
    category: 'reminder',
    route: `/live/${liveId}`,
  });
  return { paidRegistrations: Number(paid[0]?.count ?? 0) };
}

export async function setLiveReplay(userId: string, role: string | undefined, liveId: string, value: unknown) {
  requireCreator(role);
  const current = await requireOwnedLive(userId, liveId);
  if (current.status !== 'published') throw new ApiError(409, 'LIVE_NOT_PUBLISHED', 'Ce live n’est pas publié.');
  if (Date.now() < new Date(current.starts_at).getTime()) throw new ApiError(409, 'LIVE_NOT_STARTED', 'Le replay s’ajoute après le début du live.');
  const url = httpsUrl((value as { replayUrl?: unknown } | null)?.replayUrl, 'Lien du replay');
  await database().query('UPDATE live_events SET replay_url = $1, updated_at = now() WHERE id = $2', [url, liveId]);
  await notifyMany(await registrantIds(liveId), { title: 'Le replay est disponible', body: current.title, category: 'reminder', route: `/live/${liveId}` });
  return getCreatorLive(userId, liveId);
}

export async function getCreatorLive(userId: string, liveId: string): Promise<CreatorLive> {
  const row = await requireOwnedLive(userId, liveId);
  const attendees = await database().query('SELECT u.id, u.name FROM live_registrations r JOIN users u ON u.id = r.user_id WHERE r.live_id = $1 ORDER BY r.registered_at', [liveId]) as { id: string; name: string }[];
  return { ...mapLive(row, userId), meetingUrl: row.external_url ?? '', attendees };
}

export async function listCreatorLives(userId: string, role: string | undefined) {
  requireCreator(role);
  const rows = await database().query(`${liveSelect} WHERE le.creator_id = $1 AND le.status <> 'archived' ORDER BY le.starts_at DESC LIMIT 200`, [userId]) as LiveRow[];
  return rows.map((row) => ({ ...mapLive(row, userId), meetingUrl: row.external_url ?? '', attendees: [] }));
}

const visibleLive = `le.status IN ('published', 'cancelled') AND u.status = 'active'`;

/**
 * Agenda : lives publics à venir ou en cours, plus ceux des communautés dont je suis membre.
 * `registered` : mes inscriptions, y compris les lives passés depuis 30 jours (pour les replays).
 */
export async function listLives(viewerId: string | null, scope: 'upcoming' | 'registered' = 'upcoming') {
  if (scope === 'registered') {
    if (!viewerId) throw new ApiError(401, 'AUTH_REQUIRED', 'Connexion requise.');
    const rows = await database().query(
      `${liveSelect} WHERE ${visibleLive} AND EXISTS (SELECT 1 FROM live_registrations r WHERE r.live_id = le.id AND r.user_id = $1)
         AND le.starts_at + le.duration_minutes * interval '1 minute' > now() - interval '30 days'
       ORDER BY le.starts_at LIMIT 100`,
      [viewerId],
    ) as LiveRow[];
    return rows.map((row) => mapLive(row, viewerId));
  }
  const rows = await database().query(
    `${liveSelect} WHERE le.status = 'published' AND u.status = 'active'
       AND le.starts_at + le.duration_minutes * interval '1 minute' > now()
       AND (le.community_id IS NULL OR (g.status = 'active' AND (g.owner_id = $1 OR EXISTS (SELECT 1 FROM community_members m WHERE m.group_id = le.community_id AND m.user_id = $1))))
     ORDER BY le.starts_at LIMIT 100`,
    [viewerId],
  ) as LiveRow[];
  return rows.map((row) => mapLive(row, viewerId));
}

/** Recherche : prochains lives publics dont le titre, la description ou l’animateur correspond. */
export async function searchPublicLives(viewerId: string | null, pattern: string, limit = 6) {
  const rows = await database().query(
    `${liveSelect} WHERE le.status = 'published' AND u.status = 'active' AND le.community_id IS NULL
       AND le.starts_at + le.duration_minutes * interval '1 minute' > now()
       AND (${foldSql('le.title')} LIKE $2 OR ${foldSql('le.description')} LIKE $2 OR ${foldSql('u.name')} LIKE $2)
       AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = $1 AND b.blocked_id = le.creator_id)
     ORDER BY le.starts_at LIMIT ${Math.min(limit, 20)}`,
    [viewerId, pattern],
  ) as LiveRow[];
  return rows.map((row) => mapLive(row, viewerId));
}

/** Prochains lives publics d’un créateur, pour sa boutique. */
export async function listCreatorPublicLives(creatorId: string, viewerId: string | null) {
  const rows = await database().query(
    `${liveSelect} WHERE le.creator_id = $2 AND le.status = 'published' AND u.status = 'active' AND le.community_id IS NULL
       AND le.starts_at + le.duration_minutes * interval '1 minute' > now()
     ORDER BY le.starts_at LIMIT 6`,
    [viewerId, creatorId],
  ) as LiveRow[];
  return rows.map((row) => mapLive(row, viewerId));
}

/** Agenda d’une communauté : réservé à ses membres. */
export async function listCommunityLives(viewerId: string, groupId: string) {
  if (!UUID_PATTERN.test(groupId)) throw new ApiError(404, 'GROUP_NOT_FOUND', 'Communauté introuvable.');
  const rows = await database().query(
    `${liveSelect} WHERE ${visibleLive} AND le.community_id = $2
       AND le.starts_at + le.duration_minutes * interval '1 minute' > now() - interval '30 days'
     ORDER BY le.starts_at LIMIT 100`,
    [viewerId, groupId],
  ) as LiveRow[];
  const membership = await database().query(
    "SELECT 1 FROM community_groups g WHERE g.id = $1 AND (g.owner_id = $2 OR g.visibility = 'public' OR EXISTS (SELECT 1 FROM community_members m WHERE m.group_id = g.id AND m.user_id = $2))",
    [groupId, viewerId],
  );
  if (!membership.length) throw new ApiError(403, 'MEMBERS_ONLY', 'L’agenda est réservé aux membres.');
  return rows.map((row) => mapLive(row, viewerId));
}

export async function getLive(liveId: string, viewerId: string | null) {
  const row = await loadLive(liveId, viewerId);
  if (!row || (row.status !== 'published' && row.status !== 'cancelled' && row.creator_id !== viewerId)) throw new ApiError(404, 'LIVE_NOT_FOUND', 'Live introuvable.');
  return mapLive(row, viewerId);
}

/** Inscription gratuite. Une place payante passe par le paiement, qui inscrit automatiquement. */
export async function registerForLive(userId: string, liveId: string) {
  const row = await loadLive(liveId, userId);
  if (!row || row.status !== 'published') throw new ApiError(404, 'LIVE_NOT_FOUND', 'Live introuvable.');
  if (row.creator_id === userId) throw new ApiError(400, 'OWN_LIVE', 'Tu animes ce live.');
  if (row.is_registered) return mapLive(row, userId);
  if (phaseOf(row) === 'ended') throw new ApiError(409, 'LIVE_ENDED', 'Ce live est terminé.');
  if (!row.is_member) throw new ApiError(403, 'MEMBERS_ONLY', `Ce live est réservé aux membres de ${row.community_name ?? 'la communauté'}.`);
  if (Number(row.price) > 0) throw new ApiError(402, 'PAYMENT_REQUIRED', 'Réserve ta place pour ce live payant.');
  const inserted = await database().query(
    `INSERT INTO live_registrations (live_id, user_id)
     SELECT $1, $2 WHERE (SELECT capacity FROM live_events WHERE id = $1) IS NULL
       OR (SELECT COUNT(*) FROM live_registrations WHERE live_id = $1) < (SELECT capacity FROM live_events WHERE id = $1)
     ON CONFLICT DO NOTHING RETURNING live_id`,
    [liveId, userId],
  );
  if (!inserted.length) throw new ApiError(409, 'LIVE_FULL', 'Ce live est complet.');
  await notifyUser(userId, { title: 'Inscription confirmée', body: `${row.title} — ${formatWhen(new Date(row.starts_at))}. On te rappelle une heure avant.`, category: 'reminder', route: `/live/${liveId}` }).catch(() => undefined);
  return getLive(liveId, userId);
}

export async function unregisterFromLive(userId: string, liveId: string) {
  if (!UUID_PATTERN.test(liveId)) throw new ApiError(404, 'LIVE_NOT_FOUND', 'Live introuvable.');
  const paid = await database().query('SELECT 1 FROM live_registrations WHERE live_id = $1 AND user_id = $2 AND payment_id IS NOT NULL', [liveId, userId]);
  if (paid.length) throw new ApiError(409, 'PAID_REGISTRATION', 'Une place payée ne s’annule pas ici : contacte le support pour un remboursement.');
  await database().query('DELETE FROM live_registrations WHERE live_id = $1 AND user_id = $2', [liveId, userId]);
  return getLive(liveId, userId);
}

/** Tâche planifiée (toutes les 15 minutes) : rappel aux inscrits des lives qui commencent dans l’heure. */
export async function sendLiveReminders() {
  const lives = await database().query(
    `UPDATE live_events SET reminder_sent_at = now()
     WHERE status = 'published' AND reminder_sent_at IS NULL AND starts_at > now() AND starts_at <= now() + interval '60 minutes'
     RETURNING id, title, creator_id, starts_at`,
  ) as { id: string; title: string; creator_id: string; starts_at: string | Date }[];
  let notified = 0;
  for (const live of lives) {
    const minutes = Math.max(1, Math.round((new Date(live.starts_at).getTime() - Date.now()) / MINUTE));
    const ids = [...await registrantIds(live.id), live.creator_id];
    await notifyMany(ids, { title: `Ton live commence dans ${minutes} min`, body: live.title, category: 'reminder', route: `/live/${live.id}` });
    notified += ids.length;
  }
  return { lives: lives.length, notified };
}

/** Pour le paiement : un live payant encore ouvert à la réservation. */
export async function loadPurchasableLive(liveId: string) {
  if (!UUID_PATTERN.test(liveId)) return null;
  const rows = await database().query(
    `SELECT le.id::text AS id, le.title, le.price, le.currency, le.creator_id, u.name AS creator_name, le.community_id,
       le.capacity, (SELECT COUNT(*) FROM live_registrations r WHERE r.live_id = le.id)::int AS registered_count
     FROM live_events le JOIN users u ON u.id = le.creator_id
     WHERE le.id = $1 AND le.status = 'published' AND u.status = 'active'
       AND le.starts_at + le.duration_minutes * interval '1 minute' > now()
     LIMIT 1`,
    [liveId],
  ) as { id: string; title: string; price: string | number; currency: string; creator_id: string; creator_name: string; community_id: string | null; capacity: number | null; registered_count: number }[];
  return rows[0] ?? null;
}

export async function isCommunityMember(userId: string, communityId: string) {
  const rows = await database().query('SELECT 1 FROM community_groups g WHERE g.id = $1 AND (g.owner_id = $2 OR EXISTS (SELECT 1 FROM community_members m WHERE m.group_id = g.id AND m.user_id = $2))', [communityId, userId]);
  return rows.length > 0;
}

export async function liveEndsAt(liveId: string) {
  const rows = await database().query('SELECT starts_at, duration_minutes FROM live_events WHERE id::text = $1', [liveId]) as { starts_at: string | Date; duration_minutes: number }[];
  return rows[0] ? endOf(rows[0]) : null;
}
