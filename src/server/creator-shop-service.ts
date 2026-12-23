import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import { listCreatorPublicLives } from '@/server/live-service';
import { notRestricted } from '@/server/moderation';
import type { CreatorShop, CreatorShopProfile } from '@/types/creator-shop';

type ProfileRow = { user_id: string; name: string; slug: string; bio: string; avatar_url: string | null; website_url: string | null; instagram_url: string | null; whatsapp_url: string | null; verified_at: string | Date | null };

function mapProfile(row: ProfileRow): CreatorShopProfile {
  return { userId: row.user_id, name: row.name, slug: row.slug, bio: row.bio, avatarUrl: row.avatar_url, websiteUrl: row.website_url, instagramUrl: row.instagram_url, whatsappUrl: row.whatsapp_url, verified: Boolean(row.verified_at) };
}

export function createShopSlug(name: string, userId: string) {
  const base = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'createur';
  return `${base}-${userId.slice(0, 8)}`;
}

export async function ensureCreatorProfile(userId: string) {
  const sql = database();
  const users = await sql`SELECT id, name, role FROM users WHERE id = ${userId} LIMIT 1` as { id: string; name: string; role: string }[];
  const user = users[0];
  if (!user || user.role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
  await sql`INSERT INTO creator_profiles (user_id, slug) VALUES (${user.id}, ${createShopSlug(user.name, user.id)}) ON CONFLICT (user_id) DO NOTHING`;
}

export async function getCreatorProfile(userId: string) {
  await ensureCreatorProfile(userId);
  const rows = await database().query('SELECT p.user_id, u.name, p.slug, p.bio, p.avatar_url, p.website_url, p.instagram_url, p.whatsapp_url, p.verified_at FROM creator_profiles p JOIN users u ON u.id = p.user_id WHERE p.user_id = $1 LIMIT 1', [userId]) as ProfileRow[];
  return mapProfile(rows[0]);
}

function optionalUrl(value: unknown) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || !/^https:\/\//i.test(value) || value.length > 500) throw new ApiError(400, 'INVALID_URL', 'Les liens doivent commencer par https://');
  return value;
}

export async function updateCreatorProfile(userId: string, value: unknown) {
  await ensureCreatorProfile(userId);
  const body = value as Partial<CreatorShopProfile>;
  const slug = body.slug?.trim().toLowerCase() ?? '';
  const bio = body.bio?.trim() ?? '';
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length < 3 || slug.length > 60) throw new ApiError(400, 'INVALID_SLUG', 'Le lien doit contenir uniquement des lettres minuscules, chiffres et tirets.');
  if (bio.length > 1000) throw new ApiError(400, 'INVALID_BIO', 'La bio ne peut pas dépasser 1000 caractères.');
  try {
    await database()`UPDATE creator_profiles SET slug = ${slug}, bio = ${bio}, avatar_url = ${optionalUrl(body.avatarUrl)}, website_url = ${optionalUrl(body.websiteUrl)}, instagram_url = ${optionalUrl(body.instagramUrl)}, whatsapp_url = ${optionalUrl(body.whatsappUrl)}, updated_at = now() WHERE user_id = ${userId}`;
  } catch (error) {
    if (error instanceof Error && /unique|duplicate/i.test(error.message)) throw new ApiError(409, 'SLUG_TAKEN', 'Ce lien de boutique est déjà utilisé.');
    throw error;
  }
  return getCreatorProfile(userId);
}

const ratingOf = (row: Record<string, unknown>) => ({ average: Math.round(Number(row.rating_average ?? 0) * 10) / 10, count: Number(row.rating_count ?? 0) });

export async function getPublicShop(slug: string, viewerId: string | null = null): Promise<CreatorShop> {
  const sql = database();
  const profiles = await sql`SELECT p.user_id, u.name, p.slug, p.bio, p.avatar_url, p.website_url, p.instagram_url, p.whatsapp_url, p.verified_at, u.created_at AS member_since FROM creator_profiles p JOIN users u ON u.id = p.user_id WHERE p.slug = ${slug} AND u.status = 'active' LIMIT 1` as (ProfileRow & { member_since: string | Date })[];
  const profile = profiles[0];
  if (!profile) throw new ApiError(404, 'SHOP_NOT_FOUND', 'Boutique introuvable.');
  const creatorId = profile.user_id;
  const visibleReview = notRestricted('review', 'r.id');
  const publishedProduct = `p.creator_id = $1 AND p.status = 'published' AND ${notRestricted('product', 'p.id')}`;
  const publishedCourse = `c.creator_id = $1 AND c.status = 'published' AND ${notRestricted('course', 'c.id')}`;
  const publicGroup = `g.owner_id = $1 AND g.status = 'active' AND g.visibility = 'public' AND ${notRestricted('community_group', 'g.id')}`;
  const [products, courses, groups, totals, reviews, lives] = await Promise.all([
    sql.query(`SELECT p.id, p.title, p.description, p.price, p.currency, p.cover_url, p.category,
        (SELECT COUNT(*) FROM library_items l WHERE l.product_id = p.id AND l.user_id <> p.creator_id)::int AS buyer_count,
        rv.rating_average, rv.rating_count
      FROM products p
      LEFT JOIN LATERAL (SELECT AVG(r.rating)::float AS rating_average, COUNT(*)::int AS rating_count FROM reviews r WHERE r.item_type = 'product' AND r.item_id = p.id AND ${visibleReview}) rv ON true
      WHERE ${publishedProduct} ORDER BY p.created_at DESC`, [creatorId]),
    sql.query(`SELECT c.id, c.title, c.description, c.price, c.currency,
        (SELECT COUNT(*) FROM course_modules m WHERE m.course_id = c.id)::int AS module_count,
        (SELECT COUNT(*) FROM course_lessons l JOIN course_modules m ON m.id = l.module_id WHERE m.course_id = c.id)::int AS lesson_count,
        (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id = c.id AND e.user_id <> c.creator_id)::int AS student_count,
        rv.rating_average, rv.rating_count
      FROM courses c
      LEFT JOIN LATERAL (SELECT AVG(r.rating)::float AS rating_average, COUNT(*)::int AS rating_count FROM reviews r WHERE r.item_type = 'course' AND r.item_id = c.id::text AND ${visibleReview}) rv ON true
      WHERE ${publishedCourse} ORDER BY c.created_at DESC`, [creatorId]),
    sql.query(`SELECT g.id, g.name, g.description, g.accent, g.visibility, g.price, g.currency,
        (SELECT COUNT(*) FROM community_members m WHERE m.group_id = g.id)::int AS member_count,
        (SELECT COUNT(*) FROM community_posts cp WHERE cp.group_id = g.id)::int AS post_count
      FROM community_groups g WHERE g.owner_id = $1 AND g.status = 'active' AND g.visibility IN ('public', 'premium') AND ${notRestricted('community_group', 'g.id')}
      ORDER BY (g.visibility = 'premium') DESC, g.created_at DESC`, [creatorId]),
    sql.query(`SELECT
        (SELECT COUNT(DISTINCT buyer) FROM (
          SELECT l.user_id AS buyer FROM library_items l JOIN products p ON p.id = l.product_id WHERE p.creator_id = $1
          UNION SELECT e.user_id FROM course_enrollments e JOIN courses c ON c.id = e.course_id WHERE c.creator_id = $1
        ) buyers WHERE buyer <> $1)::int AS customers,
        (SELECT COUNT(DISTINCT m.user_id) FROM community_members m JOIN community_groups g ON g.id = m.group_id WHERE ${publicGroup} AND m.user_id <> $1)::int AS community_members,
        (SELECT AVG(r.rating)::float FROM reviews r WHERE ${visibleReview} AND (
          (r.item_type = 'product' AND r.item_id IN (SELECT p.id FROM products p WHERE ${publishedProduct}))
          OR (r.item_type = 'course' AND r.item_id IN (SELECT c.id::text FROM courses c WHERE ${publishedCourse})))) AS rating_average,
        (SELECT COUNT(*) FROM reviews r WHERE ${visibleReview} AND (
          (r.item_type = 'product' AND r.item_id IN (SELECT p.id FROM products p WHERE ${publishedProduct}))
          OR (r.item_type = 'course' AND r.item_id IN (SELECT c.id::text FROM courses c WHERE ${publishedCourse}))))::int AS rating_count`, [creatorId]),
    sql.query(`SELECT r.id, u.name AS user_name, r.rating, r.comment, r.created_at, COALESCE(p.title, c.title) AS item_title
      FROM reviews r
      JOIN users u ON u.id = r.user_id AND u.status = 'active'
      LEFT JOIN products p ON r.item_type = 'product' AND p.id = r.item_id AND ${publishedProduct}
      LEFT JOIN courses c ON r.item_type = 'course' AND c.id::text = r.item_id AND ${publishedCourse}
      WHERE ${visibleReview} AND char_length(trim(r.comment)) > 0 AND (p.id IS NOT NULL OR c.id IS NOT NULL)
      ORDER BY r.created_at DESC LIMIT 4`, [creatorId]),
    listCreatorPublicLives(creatorId, viewerId),
  ]) as [Record<string, unknown>[], Record<string, unknown>[], Record<string, unknown>[], Record<string, unknown>[], Record<string, unknown>[], CreatorShop['lives']];
  return {
    ...mapProfile(profile),
    memberSince: new Date(profile.member_since).toISOString(),
    stats: { customers: Number(totals[0]?.customers ?? 0), communityMembers: Number(totals[0]?.community_members ?? 0), rating: ratingOf(totals[0] ?? {}) },
    products: products.map((row) => ({ id: String(row.id), title: String(row.title), description: String(row.description), price: Number(row.price), currency: String(row.currency), coverUri: row.cover_url ? String(row.cover_url) : null, category: String(row.category), buyerCount: Number(row.buyer_count), rating: ratingOf(row) })),
    courses: courses.map((row) => ({ id: String(row.id), title: String(row.title), description: String(row.description), price: Number(row.price), currency: String(row.currency), moduleCount: Number(row.module_count), lessonCount: Number(row.lesson_count), studentCount: Number(row.student_count), rating: ratingOf(row) })),
    groups: groups.map((row) => ({ id: String(row.id), name: String(row.name), description: String(row.description), memberCount: Number(row.member_count), postCount: Number(row.post_count), accent: String(row.accent), price: row.visibility === 'premium' ? Number(row.price) : 0, currency: String(row.currency ?? 'XOF') })),
    lives,
    // Prénom seulement : la boutique est publique.
    reviews: reviews.map((row) => ({ id: String(row.id), firstName: String(row.user_name).trim().split(/\s+/)[0] || 'Client', rating: Number(row.rating), comment: String(row.comment), createdAt: new Date(row.created_at as string).toISOString(), itemTitle: String(row.item_title) })),
  };
}
