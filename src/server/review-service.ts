import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import { notRestricted } from '@/server/moderation';
import type { CatalogItemType } from '@/types/catalog';
import type { Review, ReviewData } from '@/types/review';

type ReviewRow = { id: string; item_type: CatalogItemType; item_id: string; user_id: string; user_name: string; rating: number; comment: string; created_at: string | Date; updated_at: string | Date };
const mapReview = (row: ReviewRow, userId: string): Review => ({ id: row.id, itemType: row.item_type, itemId: row.item_id, userName: row.user_name, rating: Number(row.rating), comment: row.comment, createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString(), isMine: row.user_id === userId });

const reviewColumns = 'r.id, r.item_type, r.item_id, r.user_id, u.name AS user_name, r.rating, r.comment, r.created_at, r.updated_at';

function parseTarget(type: string | null | undefined, id: string | null | undefined) {
  if (!id || (type !== 'product' && type !== 'course')) throw new ApiError(400, 'INVALID_REVIEW_TARGET', 'Contenu invalide.');
  return { type, itemId: id } as { type: CatalogItemType; itemId: string };
}

async function reviewEligibility(userId: string, type: CatalogItemType, itemId: string) {
  if (type === 'product') {
    const rows = await database().query("SELECT p.creator_id, EXISTS (SELECT 1 FROM library_items l WHERE l.user_id = $1 AND l.product_id = p.id) AS has_access FROM products p WHERE p.id = $2 AND p.status = 'published' LIMIT 1", [userId, itemId]) as { creator_id: string; has_access: boolean }[];
    if (!rows[0]) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Produit introuvable.');
    return rows[0].has_access && rows[0].creator_id !== userId;
  }
  const rows = await database().query("SELECT c.creator_id, EXISTS (SELECT 1 FROM course_enrollments e WHERE e.user_id = $1 AND e.course_id = c.id) AS has_access FROM courses c WHERE c.id::text = $2 AND c.status = 'published' LIMIT 1", [userId, itemId]) as { creator_id: string; has_access: boolean }[];
  if (!rows[0]) throw new ApiError(404, 'COURSE_NOT_FOUND', 'Formation introuvable.');
  return rows[0].has_access && rows[0].creator_id !== userId;
}

export async function listReviews(userId: string, typeValue: string | null, itemId: string | null): Promise<ReviewData> {
  const target = parseTarget(typeValue, itemId);
  const visible = `r.item_type = $1 AND r.item_id = $2 AND ${notRestricted('review', 'r.id')}`;
  const [rows, totals, mine, canReview] = await Promise.all([
    database().query(`SELECT ${reviewColumns} FROM reviews r JOIN users u ON u.id = r.user_id WHERE ${visible} ORDER BY r.created_at DESC LIMIT 50`, [target.type, target.itemId]),
    database().query(`SELECT COALESCE(AVG(r.rating), 0)::float AS average, COUNT(*)::int AS count FROM reviews r WHERE ${visible}`, [target.type, target.itemId]),
    database().query(`SELECT ${reviewColumns} FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.item_type = $1 AND r.item_id = $2 AND r.user_id = $3`, [target.type, target.itemId, userId]),
    reviewEligibility(userId, target.type, target.itemId),
  ]) as [ReviewRow[], { average: number; count: number }[], ReviewRow[], boolean];
  return {
    reviews: rows.map((row) => mapReview(row, userId)),
    average: Number(totals[0]?.average ?? 0),
    count: Number(totals[0]?.count ?? 0),
    canReview,
    myReview: mine[0] ? mapReview(mine[0], userId) : null,
  };
}

export async function saveReview(userId: string, value: unknown) {
  const body = value as { type?: string; itemId?: string; rating?: number; comment?: string };
  const target = parseTarget(body.type, body.itemId);
  if (!Number.isInteger(body.rating) || Number(body.rating) < 1 || Number(body.rating) > 5) throw new ApiError(400, 'INVALID_RATING', 'La note doit être comprise entre 1 et 5.');
  const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
  if (comment.length > 1000) throw new ApiError(400, 'COMMENT_TOO_LONG', 'L’avis ne peut pas dépasser 1000 caractères.');
  if (!(await reviewEligibility(userId, target.type, target.itemId))) throw new ApiError(403, 'REVIEW_ACCESS_REQUIRED', 'Accède d’abord à ce contenu pour laisser un avis.');
  await database()`INSERT INTO reviews (user_id, item_type, item_id, rating, comment) VALUES (${userId}, ${target.type}, ${target.itemId}, ${Number(body.rating)}, ${comment}) ON CONFLICT (user_id, item_type, item_id) DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, updated_at = now()`;
}

export async function deleteReview(userId: string, typeValue: string | null, itemId: string | null) {
  const target = parseTarget(typeValue, itemId);
  await database()`DELETE FROM reviews WHERE user_id = ${userId} AND item_type = ${target.type} AND item_id = ${target.itemId}`;
}
