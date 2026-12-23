import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import { notRestricted } from '@/server/moderation';
import { foldPattern, foldSql } from '@/server/search-text';
import type { CatalogItem, CatalogItemType, CatalogPage, CatalogSort } from '@/types/catalog';

type CatalogRow = {
  id: string; item_type: CatalogItemType; title: string; description: string; creator_name: string; creator_slug: string | null;
  category: string; price: string | number; currency: string; cover_url: string | null; popularity: string | number;
  rating_average: string | number; review_count: string | number; module_count: string | number; lesson_count: string | number; created_at: string | Date; total_count?: string | number;
};

const mapItem = (row: CatalogRow): CatalogItem => ({
  id: row.id,
  itemType: row.item_type,
  title: row.title,
  description: row.description,
  creatorName: row.creator_name,
  creatorSlug: row.creator_slug,
  category: row.category,
  price: Number(row.price),
  currency: row.currency,
  coverUri: row.cover_url,
  popularity: Number(row.popularity),
  ratingAverage: Number(row.rating_average),
  reviewCount: Number(row.review_count),
  moduleCount: Number(row.module_count),
  lessonCount: Number(row.lesson_count),
  createdAt: new Date(row.created_at).toISOString(),
});

export async function searchCatalog(searchParams: URLSearchParams): Promise<CatalogPage> {
  const query = (searchParams.get('q') ?? '').trim().slice(0, 100);
  const requestedType = searchParams.get('type') ?? 'all';
  const type = ['all', 'product', 'course'].includes(requestedType) ? requestedType : 'all';
  const category = (searchParams.get('category') ?? 'all').slice(0, 50);
  const freeOnly = searchParams.get('free') === 'true';
  const itemId = (searchParams.get('id') ?? '').slice(0, 100);
  const requestedSort = searchParams.get('sort') ?? 'recent';
  const sort = (['recent', 'popular', 'price-asc', 'price-desc'].includes(requestedSort) ? requestedSort : 'recent') as CatalogSort;
  const limit = Math.min(Math.max(Number(searchParams.get('limit')) || 24, 1), 50);
  const offset = Math.max(Number(searchParams.get('offset')) || 0, 0);
  const orderBy: Record<CatalogSort, string> = {
    recent: 'created_at DESC', popular: 'popularity DESC, created_at DESC',
    'price-asc': 'price ASC, created_at DESC', 'price-desc': 'price DESC, created_at DESC',
  };
  const pattern = foldPattern(query);
  const visibleReview = notRestricted('review', 'r.id');
  const sql = `
    WITH catalog AS (
      SELECT p.id::text, 'product'::text AS item_type, p.title, p.description, u.name AS creator_name, cp.slug AS creator_slug,
        p.category, p.price, p.currency, p.cover_url, p.created_at,
        (SELECT COUNT(*) FROM payments pay WHERE pay.product_id = p.id AND pay.status = 'succeeded')::int AS popularity,
        COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.item_type = 'product' AND r.item_id = p.id AND ${visibleReview}), 0)::float AS rating_average,
        (SELECT COUNT(*) FROM reviews r WHERE r.item_type = 'product' AND r.item_id = p.id AND ${visibleReview})::int AS review_count,
        0::int AS module_count, 0::int AS lesson_count
      FROM products p JOIN users u ON u.id = p.creator_id LEFT JOIN creator_profiles cp ON cp.user_id = u.id
      WHERE p.status = 'published' AND u.status = 'active' AND ${notRestricted('product', 'p.id')}
      UNION ALL
      SELECT c.id::text, 'course'::text AS item_type, c.title, c.description, u.name AS creator_name, cp.slug AS creator_slug,
        'formation'::text AS category, c.price, c.currency, NULL::text AS cover_url, c.created_at,
        (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id = c.id)::int AS popularity,
        COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.item_type = 'course' AND r.item_id = c.id::text AND ${visibleReview}), 0)::float AS rating_average,
        (SELECT COUNT(*) FROM reviews r WHERE r.item_type = 'course' AND r.item_id = c.id::text AND ${visibleReview})::int AS review_count,
        (SELECT COUNT(*) FROM course_modules m WHERE m.course_id = c.id)::int AS module_count,
        (SELECT COUNT(*) FROM course_lessons l JOIN course_modules m ON m.id = l.module_id WHERE m.course_id = c.id)::int AS lesson_count
      FROM courses c JOIN users u ON u.id = c.creator_id LEFT JOIN creator_profiles cp ON cp.user_id = u.id
      WHERE c.status = 'published' AND u.status = 'active' AND ${notRestricted('course', 'c.id')}
    )
    SELECT *, COUNT(*) OVER() AS total_count FROM catalog
    WHERE ($1 = '' OR ${foldSql('title')} LIKE $2 OR ${foldSql('description')} LIKE $2 OR ${foldSql('creator_name')} LIKE $2)
      AND ($3 = 'all' OR item_type = $3)
      AND ($4 = 'all' OR category = $4)
      AND ($5 = false OR price = 0)
      AND ($8 = '' OR id = $8)
    ORDER BY ${orderBy[sort]}
    LIMIT $6 OFFSET $7`;
  const rows = await database().query(sql, [query, pattern, type, category, freeOnly, limit, offset, itemId]) as CatalogRow[];
  const total = Number(rows[0]?.total_count ?? 0);
  return { items: rows.map(mapItem), total, hasMore: offset + rows.length < total };
}

export async function getCatalogItem(type: string, id: string) {
  const params = new URLSearchParams({ type, id, limit: '1' });
  const page = await searchCatalog(params);
  const item = page.items.find((candidate) => candidate.id === id);
  if (!item) throw new ApiError(404, 'CATALOG_ITEM_NOT_FOUND', 'Contenu introuvable.');
  return item;
}

export async function enrollFreeCourse(userId: string, courseId: string) {
  const courses = await database().query(`SELECT id FROM courses WHERE id = $1 AND status = 'published' AND price = 0 AND ${notRestricted('course', 'courses.id')} LIMIT 1`, [courseId]);
  if (!courses.length) throw new ApiError(404, 'FREE_COURSE_NOT_FOUND', 'Formation gratuite introuvable.');
  const sql = database();
  await sql.transaction([
    sql.query('INSERT INTO course_enrollments (user_id, course_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, courseId]),
    sql.query(
      `
      INSERT INTO access_grants (user_id, content_type, content_id, source)
      VALUES ($1, 'course', $2, 'free')
      ON CONFLICT (user_id, content_type, content_id) DO NOTHING
    `,
      [userId, courseId],
    ),
  ]);
}
