import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import type { CatalogItemType } from '@/types/catalog';
import type { CreatorAnalytics } from '@/types/creator-analytics';

export async function trackContentView(viewerId: string, type: string, itemId: string) {
  if (type !== 'product' && type !== 'course') throw new ApiError(400, 'INVALID_CONTENT_TYPE', 'Type de contenu invalide.');
  const table = type === 'product' ? 'products' : 'courses';
  const idExpression = type === 'product' ? 'id = $1' : 'id::text = $1';
  const rows = await database().query(`SELECT creator_id FROM ${table} WHERE ${idExpression} AND status = 'published' LIMIT 1`, [itemId]) as { creator_id: string }[];
  if (!rows[0]) throw new ApiError(404, 'CONTENT_NOT_FOUND', 'Contenu introuvable.');
  if (rows[0].creator_id === viewerId) return;
  await database()`INSERT INTO analytics_events (viewer_id, creator_id, item_type, item_id, event_type) VALUES (${viewerId}, ${rows[0].creator_id}, ${type}, ${itemId}, ${'view'}) ON CONFLICT (viewer_id, item_type, item_id, event_type, viewed_on) DO NOTHING`;
}

export async function getCreatorAnalytics(userId: string, role: string | undefined): Promise<CreatorAnalytics> {
  if (role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
  const sql = database();
  const [views, acquisitions, customers, revenue, published, reviews, favorites, enrollments, dailyRows, topRows, activityRows] = await Promise.all([
    sql`SELECT COUNT(*) FILTER (WHERE created_at >= now() - interval '30 days') AS current, COUNT(*) FILTER (WHERE created_at >= now() - interval '60 days' AND created_at < now() - interval '30 days') AS previous FROM analytics_events WHERE creator_id = ${userId}`,
    sql`SELECT COUNT(*) AS count FROM (SELECT li.user_id, li.granted_at AS happened_at FROM library_items li JOIN products p ON p.id = li.product_id WHERE p.creator_id = ${userId} UNION ALL SELECT e.user_id, e.enrolled_at FROM course_enrollments e JOIN courses c ON c.id = e.course_id WHERE c.creator_id = ${userId}) a WHERE happened_at >= now() - interval '30 days'`,
    sql`SELECT COUNT(DISTINCT user_id) AS count FROM (SELECT li.user_id FROM library_items li JOIN products p ON p.id = li.product_id WHERE p.creator_id = ${userId} UNION SELECT e.user_id FROM course_enrollments e JOIN courses c ON c.id = e.course_id WHERE c.creator_id = ${userId}) customers`,
    sql`SELECT COALESCE(SUM(creator_net), 0) AS total FROM payments WHERE creator_id = ${userId} AND status = 'succeeded' AND paid_at >= now() - interval '30 days'`,
    sql`SELECT (SELECT COUNT(*) FROM products WHERE creator_id = ${userId} AND status = 'published') + (SELECT COUNT(*) FROM courses WHERE creator_id = ${userId} AND status = 'published') AS count`,
    sql`SELECT COALESCE(AVG(r.rating), 0)::float AS average, COUNT(*) AS count FROM reviews r WHERE (r.item_type = 'product' AND EXISTS (SELECT 1 FROM products p WHERE p.id = r.item_id AND p.creator_id = ${userId})) OR (r.item_type = 'course' AND EXISTS (SELECT 1 FROM courses c WHERE c.id::text = r.item_id AND c.creator_id = ${userId}))`,
    sql`SELECT COUNT(*) AS count FROM product_favorites f JOIN products p ON p.id = f.product_id WHERE p.creator_id = ${userId}`,
    sql`SELECT COUNT(*) AS count FROM course_enrollments e JOIN courses c ON c.id = e.course_id WHERE c.creator_id = ${userId}`,
    sql`SELECT viewed_on::text AS date, COUNT(*) AS count FROM analytics_events WHERE creator_id = ${userId} AND viewed_on >= CURRENT_DATE - 6 GROUP BY viewed_on ORDER BY viewed_on`,
    sql`SELECT * FROM (SELECT p.id::text AS id, 'product'::text AS item_type, p.title, (SELECT COUNT(*) FROM analytics_events a WHERE a.item_type = 'product' AND a.item_id = p.id) AS views, (SELECT COUNT(*) FROM library_items li WHERE li.product_id = p.id) AS acquisitions, COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.item_type = 'product' AND r.item_id = p.id), 0)::float AS rating FROM products p WHERE p.creator_id = ${userId} AND p.status = 'published' UNION ALL SELECT c.id::text, 'course'::text, c.title, (SELECT COUNT(*) FROM analytics_events a WHERE a.item_type = 'course' AND a.item_id = c.id::text), (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id = c.id), COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.item_type = 'course' AND r.item_id = c.id::text), 0)::float FROM courses c WHERE c.creator_id = ${userId} AND c.status = 'published') content ORDER BY views DESC, acquisitions DESC LIMIT 5`,
    sql`SELECT * FROM (SELECT ('product-' || li.product_id || '-' || li.user_id::text) AS id, 'product'::text AS item_type, p.title, u.name AS customer_name, COALESCE(pay.creator_net, 0) AS amount, li.granted_at AS created_at FROM library_items li JOIN products p ON p.id = li.product_id JOIN users u ON u.id = li.user_id LEFT JOIN payments pay ON pay.id = li.payment_id WHERE p.creator_id = ${userId} UNION ALL SELECT ('course-' || e.course_id::text || '-' || e.user_id::text), 'course'::text, c.title, u.name, COALESCE(pay.creator_net, 0), e.enrolled_at FROM course_enrollments e JOIN courses c ON c.id = e.course_id JOIN users u ON u.id = e.user_id LEFT JOIN payments pay ON pay.id = e.payment_id WHERE c.creator_id = ${userId}) activity ORDER BY created_at DESC LIMIT 10`,
  ]);
  const views30d = Number(views[0]?.current ?? 0); const acquisitions30d = Number(acquisitions[0]?.count ?? 0);
  const byDate = new Map(dailyRows.map((row) => [String(row.date), Number(row.count)]));
  const dailyViews = Array.from({ length: 7 }, (_, index) => { const date = new Date(); date.setUTCDate(date.getUTCDate() - (6 - index)); const key = date.toISOString().slice(0, 10); return { date: key, count: byDate.get(key) ?? 0 }; });
  return {
    summary: { views30d, viewsPrevious30d: Number(views[0]?.previous ?? 0), acquisitions30d, customers: Number(customers[0]?.count ?? 0), conversionRate: views30d ? Math.round((acquisitions30d / views30d) * 1000) / 10 : 0, revenue30d: Number(revenue[0]?.total ?? 0), publishedCount: Number(published[0]?.count ?? 0), averageRating: Number(reviews[0]?.average ?? 0), reviewCount: Number(reviews[0]?.count ?? 0), favorites: Number(favorites[0]?.count ?? 0), enrollments: Number(enrollments[0]?.count ?? 0) },
    dailyViews,
    topContent: topRows.map((row) => ({ id: String(row.id), itemType: String(row.item_type) as CatalogItemType, title: String(row.title), views: Number(row.views), acquisitions: Number(row.acquisitions), rating: Number(row.rating) })),
    recentActivity: activityRows.map((row) => ({ id: String(row.id), itemType: String(row.item_type) as CatalogItemType, title: String(row.title), customerName: String(row.customer_name), amount: Number(row.amount), createdAt: new Date(String(row.created_at)).toISOString() })),
  };
}
