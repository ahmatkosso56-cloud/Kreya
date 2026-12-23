import { database } from '@/server/database';
import { ApiError } from '@/server/http';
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

export async function getPublicShop(slug: string): Promise<CreatorShop> {
  const sql = database();
  const profiles = await sql`SELECT p.user_id, u.name, p.slug, p.bio, p.avatar_url, p.website_url, p.instagram_url, p.whatsapp_url, p.verified_at FROM creator_profiles p JOIN users u ON u.id = p.user_id WHERE p.slug = ${slug} AND u.status = 'active' LIMIT 1` as ProfileRow[];
  const profile = profiles[0];
  if (!profile) throw new ApiError(404, 'SHOP_NOT_FOUND', 'Boutique introuvable.');
  const [products, courses, groups] = await Promise.all([
    sql`SELECT id, title, description, price, currency, cover_url FROM products WHERE creator_id = ${profile.user_id} AND status = 'published' AND ${sql.unsafe(notRestricted('product', 'products.id'))} ORDER BY created_at DESC`,
    sql`SELECT c.id, c.title, c.description, c.price, c.currency, COUNT(m.id)::int AS module_count FROM courses c LEFT JOIN course_modules m ON m.course_id = c.id WHERE c.creator_id = ${profile.user_id} AND c.status = 'published' AND ${sql.unsafe(notRestricted('course', 'c.id'))} GROUP BY c.id ORDER BY c.created_at DESC`,
    sql`SELECT g.id, g.name, g.description, g.accent, COUNT(m.user_id)::int AS member_count FROM community_groups g LEFT JOIN community_members m ON m.group_id = g.id WHERE g.owner_id = ${profile.user_id} AND g.status = 'active' AND g.visibility = 'public' AND ${sql.unsafe(notRestricted('community_group', 'g.id'))} GROUP BY g.id ORDER BY g.created_at DESC`,
  ]);
  return {
    ...mapProfile(profile),
    products: products.map((row) => ({ id: String(row.id), title: String(row.title), description: String(row.description), price: Number(row.price), currency: String(row.currency), coverUri: row.cover_url ? String(row.cover_url) : null })),
    courses: courses.map((row) => ({ id: String(row.id), title: String(row.title), description: String(row.description), price: Number(row.price), currency: String(row.currency), moduleCount: Number(row.module_count) })),
    groups: groups.map((row) => ({ id: String(row.id), name: String(row.name), description: String(row.description), memberCount: Number(row.member_count), accent: String(row.accent) })),
  };
}
