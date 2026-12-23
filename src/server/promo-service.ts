import { ApiError } from '@/server/api-error';
import { database } from '@/server/database';

export type PromoContentType = 'product' | 'course';

export type PromoCode = {
  id: string;
  code: string;
  percentOff: number;
  contentType: PromoContentType | null;
  contentId: string | null;
  contentTitle: string | null;
  maxUses: number | null;
  uses: number;
  expiresAt: string | null;
  active: boolean;
  status: 'active' | 'disabled' | 'expired' | 'exhausted';
  createdAt: string;
};

type PromoRow = {
  id: string; code: string; percent_off: number; content_type: PromoContentType | null; content_id: string | null;
  content_title: string | null; max_uses: number | null; uses: string | number; expires_at: string | Date | null;
  active: boolean; created_at: string | Date;
};

const CODE_PATTERN = /^[A-Z0-9-]{3,24}$/;
const MAX_CODES_PER_CREATOR = 100;
// Un paiement en attente réserve une utilisation pendant ce délai, pour ne pas dépasser la limite.
const PENDING_RESERVATION = '1 hour';

export function normalizePromoCode(value: unknown) {
  return typeof value === 'string' ? value.trim().toUpperCase().replace(/\s+/g, '') : '';
}

/** Prix après réduction, arrondi à l’unité et jamais nul. */
export function discountedAmount(amount: number, percentOff: number) {
  return Math.max(1, Math.round((amount * (100 - percentOff)) / 100));
}

function toPromo(row: PromoRow): PromoCode {
  const expired = row.expires_at !== null && new Date(String(row.expires_at)).getTime() <= Date.now();
  const exhausted = row.max_uses != null && Number(row.uses) >= Number(row.max_uses);
  return {
    id: String(row.id),
    code: row.code,
    percentOff: Number(row.percent_off),
    contentType: row.content_type,
    contentId: row.content_id,
    contentTitle: row.content_title,
    maxUses: row.max_uses == null ? null : Number(row.max_uses),
    uses: Number(row.uses),
    expiresAt: row.expires_at ? new Date(String(row.expires_at)).toISOString() : null,
    active: row.active,
    status: !row.active ? 'disabled' : expired ? 'expired' : exhausted ? 'exhausted' : 'active',
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

async function selectPromos(creatorId: string, id: string | null = null) {
  const rows = await database()`
    SELECT pc.*,
           COALESCE(p.title, c.title) AS content_title,
           (SELECT COUNT(*) FROM payments pay WHERE pay.metadata->>'promoId' = pc.id::text AND pay.status = 'succeeded') AS uses
    FROM promo_codes pc
    LEFT JOIN products p ON pc.content_type = 'product' AND p.id = pc.content_id
    LEFT JOIN courses c ON pc.content_type = 'course' AND c.id::text = pc.content_id
    WHERE pc.creator_id = ${creatorId} AND (${id}::uuid IS NULL OR pc.id = ${id}::uuid)
    ORDER BY pc.active DESC, pc.created_at DESC
  ` as PromoRow[];
  return rows.map(toPromo);
}

export function listCreatorPromoCodes(creatorId: string) {
  return selectPromos(creatorId);
}

export async function createPromoCode(creatorId: string, body: unknown) {
  const input = (body ?? {}) as { code?: unknown; percentOff?: unknown; contentType?: unknown; contentId?: unknown; maxUses?: unknown; expiresAt?: unknown };
  const code = normalizePromoCode(input.code);
  const percentOff = Number(input.percentOff);
  const maxUses = input.maxUses == null || input.maxUses === '' ? null : Number(input.maxUses);
  const expiresAt = input.expiresAt == null || input.expiresAt === '' ? null : new Date(String(input.expiresAt));
  const contentType = input.contentType === 'product' || input.contentType === 'course' ? input.contentType : null;
  const contentId = contentType && typeof input.contentId === 'string' ? input.contentId.trim() : null;

  if (!CODE_PATTERN.test(code)) throw new ApiError(400, 'INVALID_PROMO_CODE', 'Le code fait 3 à 24 caractères : lettres, chiffres ou tirets.');
  if (!Number.isInteger(percentOff) || percentOff < 1 || percentOff > 90) throw new ApiError(400, 'INVALID_PERCENT', 'La réduction va de 1 % à 90 %.');
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 100_000)) throw new ApiError(400, 'INVALID_MAX_USES', 'Nombre d’utilisations invalide.');
  if (expiresAt && (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now())) throw new ApiError(400, 'INVALID_EXPIRY', 'La date de fin doit être dans le futur.');
  if (input.contentType != null && input.contentType !== '' && !contentType) throw new ApiError(400, 'INVALID_CONTENT_TYPE', 'Type de contenu invalide.');
  if (contentType && !contentId) throw new ApiError(400, 'CONTENT_REQUIRED', 'Choisis le contenu concerné.');

  const sql = database();
  if (contentType && contentId) {
    const owned = contentType === 'product'
      ? await sql`SELECT 1 FROM products WHERE id = ${contentId} AND creator_id = ${creatorId}`
      : await sql`SELECT 1 FROM courses WHERE id::text = ${contentId} AND creator_id = ${creatorId}`;
    if (!owned.length) throw new ApiError(404, 'CONTENT_NOT_FOUND', 'Ce contenu ne t’appartient pas.');
  }
  const [count] = await sql`SELECT COUNT(*)::int AS count FROM promo_codes WHERE creator_id = ${creatorId}` as { count: number }[];
  if (count.count >= MAX_CODES_PER_CREATOR) throw new ApiError(400, 'TOO_MANY_PROMO_CODES', `Tu as atteint la limite de ${MAX_CODES_PER_CREATOR} codes. Supprime ou désactive les anciens.`);

  const inserted = await sql`
    INSERT INTO promo_codes (creator_id, code, percent_off, content_type, content_id, max_uses, expires_at)
    VALUES (${creatorId}, ${code}, ${percentOff}, ${contentType}, ${contentId}, ${maxUses}, ${expiresAt?.toISOString() ?? null})
    ON CONFLICT (creator_id, code) DO NOTHING
    RETURNING id
  ` as { id: string }[];
  if (!inserted[0]) throw new ApiError(409, 'PROMO_CODE_EXISTS', 'Tu as déjà un code avec ce nom.');
  return (await selectPromos(creatorId, inserted[0].id))[0];
}

export async function setPromoCodeActive(creatorId: string, id: string, active: unknown) {
  if (typeof active !== 'boolean') throw new ApiError(400, 'INVALID_BODY', 'Indique si le code est actif.');
  const rows = await database()`UPDATE promo_codes SET active = ${active} WHERE id = ${id}::uuid AND creator_id = ${creatorId} RETURNING id`;
  if (!rows.length) throw new ApiError(404, 'PROMO_NOT_FOUND', 'Code promo introuvable.');
  return (await selectPromos(creatorId, id))[0];
}

/** Valide un code pour un achat précis. Toute erreur est un 400 lisible par l’acheteur. */
export async function resolvePromoCode(input: { code: unknown; creatorId: string; contentType: PromoContentType; contentId: string; buyerId: string }) {
  const code = normalizePromoCode(input.code);
  if (!CODE_PATTERN.test(code)) throw new ApiError(400, 'PROMO_INVALID', 'Ce code promo n’existe pas.');
  const rows = await database()`
    SELECT pc.id, pc.code, pc.percent_off, pc.content_type, pc.content_id, pc.max_uses, pc.expires_at, pc.active,
           (SELECT COUNT(*) FROM payments pay WHERE pay.metadata->>'promoId' = pc.id::text
              AND (pay.status = 'succeeded' OR (pay.status IN ('pending', 'processing') AND pay.buyer_id <> ${input.buyerId} AND pay.created_at > now() - ${PENDING_RESERVATION}::interval))) AS reserved,
           EXISTS (SELECT 1 FROM payments pay WHERE pay.metadata->>'promoId' = pc.id::text AND pay.buyer_id = ${input.buyerId} AND pay.status = 'succeeded') AS used_by_buyer
    FROM promo_codes pc
    WHERE pc.creator_id = ${input.creatorId} AND pc.code = ${code}
    LIMIT 1
  ` as { id: string; code: string; percent_off: number; content_type: string | null; content_id: string | null; max_uses: number | null; expires_at: string | Date | null; active: boolean; reserved: string | number; used_by_buyer: boolean }[];
  const promo = rows[0];
  if (!promo || !promo.active) throw new ApiError(400, 'PROMO_INVALID', 'Ce code promo n’existe pas.');
  if (promo.expires_at && new Date(String(promo.expires_at)).getTime() <= Date.now()) throw new ApiError(400, 'PROMO_EXPIRED', 'Ce code promo a expiré.');
  if (promo.content_type && (promo.content_type !== input.contentType || promo.content_id !== input.contentId)) throw new ApiError(400, 'PROMO_NOT_APPLICABLE', 'Ce code ne s’applique pas à ce contenu.');
  if (promo.used_by_buyer) throw new ApiError(400, 'PROMO_ALREADY_USED', 'Tu as déjà utilisé ce code.');
  if (promo.max_uses != null && Number(promo.reserved) >= Number(promo.max_uses)) throw new ApiError(400, 'PROMO_EXHAUSTED', 'Ce code promo a déjà été utilisé autant de fois que prévu.');
  return { id: String(promo.id), code: promo.code, percentOff: Number(promo.percent_off) };
}
