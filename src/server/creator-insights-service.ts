import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import type { CreatorCustomer, CreatorOnboarding, CreatorTrophy } from '@/types/creator-insights';

const MAX_CUSTOMERS = 2000;

function requireCreator(role: string | undefined) {
  if (role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
}

type CustomerRow = { id: string; name: string; item_count: number; items: unknown; spent: unknown; first_at: string | Date; last_at: string | Date };

/**
 * Clients d’un créateur : toute personne qui a obtenu un de ses produits ou rejoint une de ses formations.
 * Les comptes supprimés n’apparaissent plus. L’e-mail des clients n’est jamais transmis au créateur.
 */
export async function listCreatorCustomers(userId: string, role: string | undefined): Promise<CreatorCustomer[]> {
  requireCreator(role);
  const rows = await database().query(
    `WITH acquisitions AS (
       SELECT li.user_id, p.title, li.granted_at AS happened_at
       FROM library_items li JOIN products p ON p.id = li.product_id
       WHERE p.creator_id = $1
       UNION ALL
       SELECT e.user_id, c.title, e.enrolled_at
       FROM course_enrollments e JOIN courses c ON c.id = e.course_id
       WHERE c.creator_id = $1
     ),
     spent AS (
       SELECT buyer_id, jsonb_agg(jsonb_build_object('currency', currency, 'amount', total) ORDER BY currency) AS spent
       FROM (
         SELECT buyer_id, currency, SUM(amount)::bigint AS total
         FROM payments WHERE creator_id = $1 AND status = 'succeeded'
         GROUP BY buyer_id, currency
       ) by_currency
       GROUP BY buyer_id
     )
     SELECT u.id, u.name,
       COUNT(*)::int AS item_count,
       jsonb_agg(a.title ORDER BY a.happened_at DESC) AS items,
       COALESCE(MAX(s.spent::text), '[]')::jsonb AS spent,
       MIN(a.happened_at) AS first_at,
       MAX(a.happened_at) AS last_at
     FROM acquisitions a
     JOIN users u ON u.id = a.user_id AND u.deleted_at IS NULL AND u.id <> $1
     LEFT JOIN spent s ON s.buyer_id = u.id
     GROUP BY u.id, u.name
     ORDER BY MAX(a.happened_at) DESC
     LIMIT ${MAX_CUSTOMERS}`,
    [userId],
  ) as CustomerRow[];
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    itemCount: Number(row.item_count),
    items: Array.isArray(row.items) ? row.items.map(String) : [],
    spent: Array.isArray(row.spent) ? (row.spent as { currency: string; amount: number | string }[]).map((entry) => ({ currency: String(entry.currency), amount: Number(entry.amount) })) : [],
    firstAt: new Date(row.first_at).toISOString(),
    lastAt: new Date(row.last_at).toISOString(),
  }));
}

type Milestone = Omit<CreatorTrophy, 'current' | 'achieved'> & { metric: keyof Metrics };
type Metrics = { sales: number; customers: number; published: number; reviews: number; fiveStars: number; certified: number };

const milestones: Milestone[] = [
  { id: 'first-content', icon: '✦', title: 'Premier pas', description: 'Publier un premier contenu', metric: 'published', target: 1 },
  { id: 'first-sale', icon: '★', title: 'Première vente', description: 'Réaliser une première vente', metric: 'sales', target: 1 },
  { id: 'five-stars', icon: '✪', title: 'Cinq étoiles', description: 'Recevoir un premier avis 5/5', metric: 'fiveStars', target: 1 },
  { id: 'first-graduate', icon: '🎓', title: 'Premier diplômé', description: 'Un apprenant termine une de tes formations', metric: 'certified', target: 1 },
  { id: 'catalog-5', icon: '▦', title: 'Belle vitrine', description: 'Avoir 5 contenus publiés', metric: 'published', target: 5 },
  { id: 'sales-10', icon: '⬆', title: 'Lancé', description: 'Atteindre 10 ventes', metric: 'sales', target: 10 },
  { id: 'customers-50', icon: '☺', title: 'Communauté', description: 'Réunir 50 clients', metric: 'customers', target: 50 },
  { id: 'reviews-10', icon: '❝', title: 'Recommandé', description: 'Recevoir 10 avis', metric: 'reviews', target: 10 },
  { id: 'sales-100', icon: '♛', title: 'Top créateur', description: 'Atteindre 100 ventes', metric: 'sales', target: 100 },
];

/** Trophées créateur : des paliers calculés à partir de l’activité réelle, sans rien stocker. */
export async function getCreatorTrophies(userId: string, role: string | undefined): Promise<CreatorTrophy[]> {
  requireCreator(role);
  const rows = await database().query(
    `SELECT
       (SELECT COUNT(*) FROM payments WHERE creator_id = $1 AND status = 'succeeded')::int AS sales,
       (SELECT COUNT(DISTINCT user_id) FROM (
          SELECT li.user_id FROM library_items li JOIN products p ON p.id = li.product_id WHERE p.creator_id = $1
          UNION SELECT e.user_id FROM course_enrollments e JOIN courses c ON c.id = e.course_id WHERE c.creator_id = $1
        ) buyers WHERE user_id <> $1)::int AS customers,
       ((SELECT COUNT(*) FROM products WHERE creator_id = $1 AND status = 'published')
        + (SELECT COUNT(*) FROM courses WHERE creator_id = $1 AND status = 'published'))::int AS published,
       (SELECT COUNT(*) FROM reviews r WHERE (r.item_type = 'product' AND r.item_id IN (SELECT id FROM products WHERE creator_id = $1))
          OR (r.item_type = 'course' AND r.item_id IN (SELECT id::text FROM courses WHERE creator_id = $1)))::int AS reviews,
       (SELECT COUNT(*) FROM reviews r WHERE r.rating = 5 AND ((r.item_type = 'product' AND r.item_id IN (SELECT id FROM products WHERE creator_id = $1))
          OR (r.item_type = 'course' AND r.item_id IN (SELECT id::text FROM courses WHERE creator_id = $1))))::int AS five_stars,
       (SELECT COUNT(*) FROM course_certificates cc JOIN courses c ON c.id = cc.course_id WHERE c.creator_id = $1)::int AS certified`,
    [userId],
  ) as { sales: number; customers: number; published: number; reviews: number; five_stars: number; certified: number }[];
  const row = rows[0];
  const metrics: Metrics = {
    sales: Number(row?.sales ?? 0), customers: Number(row?.customers ?? 0), published: Number(row?.published ?? 0),
    reviews: Number(row?.reviews ?? 0), fiveStars: Number(row?.five_stars ?? 0), certified: Number(row?.certified ?? 0),
  };
  return milestones.map(({ metric, ...milestone }) => ({
    ...milestone,
    current: Math.min(metrics[metric], milestone.target),
    achieved: metrics[metric] >= milestone.target,
  }));
}

/** Premiers pas d’un créateur : ce qu’il a déjà fait pour lancer sa boutique. */
export async function getCreatorOnboarding(userId: string, role: string | undefined): Promise<CreatorOnboarding> {
  requireCreator(role);
  const rows = await database().query(
    `SELECT
       (SELECT slug FROM creator_profiles WHERE user_id = $1) AS shop_slug,
       COALESCE((SELECT char_length(trim(bio)) >= 20 FROM creator_profiles WHERE user_id = $1), false) AS has_profile,
       (EXISTS (SELECT 1 FROM products WHERE creator_id = $1 AND status = 'published')
         OR EXISTS (SELECT 1 FROM courses WHERE creator_id = $1 AND status = 'published')) AS has_content,
       EXISTS (SELECT 1 FROM community_groups WHERE owner_id = $1 AND status = 'active') AS has_community,
       EXISTS (SELECT 1 FROM live_events WHERE creator_id = $1 AND status = 'published') AS has_live,
       (EXISTS (SELECT 1 FROM payments WHERE creator_id = $1 AND status = 'succeeded')
         OR EXISTS (SELECT 1 FROM library_items li JOIN products p ON p.id = li.product_id WHERE p.creator_id = $1 AND li.user_id <> $1)
         OR EXISTS (SELECT 1 FROM course_enrollments e JOIN courses c ON c.id = e.course_id WHERE c.creator_id = $1 AND e.user_id <> $1)) AS has_customer`,
    [userId],
  ) as { shop_slug: string | null; has_profile: boolean; has_content: boolean; has_community: boolean; has_live: boolean; has_customer: boolean }[];
  const row = rows[0];
  return {
    shopSlug: row?.shop_slug ?? null,
    steps: [
      { id: 'profile', done: Boolean(row?.has_profile) },
      { id: 'content', done: Boolean(row?.has_content) },
      { id: 'community', done: Boolean(row?.has_community) },
      { id: 'live', done: Boolean(row?.has_live) },
      { id: 'sale', done: Boolean(row?.has_customer) },
    ],
  };
}
