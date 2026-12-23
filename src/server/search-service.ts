import { database } from '@/server/database';
import { searchPublicLives } from '@/server/live-service';
import { notRestricted } from '@/server/moderation';
import { foldPattern, foldSql } from '@/server/search-text';
import type { SearchCreator, SearchGroup } from '@/types/catalog';
import type { LiveEvent } from '@/types/live';

const LIMIT = 6;

type CreatorRow = { user_id: string; name: string; slug: string; bio: string; avatar_url: string | null; verified_at: string | null; content_count: number };
type GroupRow = { id: string; name: string; description: string; accent: string; owner_name: string; member_count: number; visibility: string; price: number; currency: string };

/**
 * Recherche globale d’« Explorer » : créateurs, communautés publiques et prochains lives publics.
 * Les formations et produits restent dans la recherche du catalogue. Moins de 2 lettres : rien.
 */
export async function searchEverything(rawQuery: string, viewerId: string | null) {
  const query = rawQuery.trim().slice(0, 100);
  if (query.length < 2) return { creators: [], groups: [], lives: [] };
  const pattern = foldPattern(query);
  const notBlocked = (column: string) => `NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = $2 AND b.blocked_id = ${column})`;
  const [creators, groups, lives] = await Promise.all([
    database().query(
      `SELECT p.user_id, u.name, p.slug, p.bio, p.avatar_url, p.verified_at,
         ((SELECT COUNT(*) FROM products pr WHERE pr.creator_id = p.user_id AND pr.status = 'published')
          + (SELECT COUNT(*) FROM courses c WHERE c.creator_id = p.user_id AND c.status = 'published'))::int AS content_count
       FROM creator_profiles p JOIN users u ON u.id = p.user_id
       WHERE u.status = 'active' AND u.role = 'creator' AND ${notBlocked('p.user_id')}
         AND (${foldSql('u.name')} LIKE $1 OR ${foldSql('p.bio')} LIKE $1 OR p.slug LIKE $1)
       ORDER BY (p.verified_at IS NOT NULL) DESC, content_count DESC, u.name
       LIMIT ${LIMIT}`,
      [pattern, viewerId],
    ),
    database().query(
      `SELECT g.id, g.name, g.description, g.accent, g.visibility, g.price, g.currency, u.name AS owner_name,
         (SELECT COUNT(*) FROM community_members m WHERE m.group_id = g.id)::int AS member_count
       FROM community_groups g JOIN users u ON u.id = g.owner_id
       WHERE g.status = 'active' AND g.visibility IN ('public', 'premium') AND u.status = 'active'
         AND ${notRestricted('community_group', 'g.id')} AND ${notBlocked('g.owner_id')}
         AND (${foldSql('g.name')} LIKE $1 OR ${foldSql('g.description')} LIKE $1 OR ${foldSql('u.name')} LIKE $1)
       ORDER BY member_count DESC, g.created_at DESC
       LIMIT ${LIMIT}`,
      [pattern, viewerId],
    ),
    searchPublicLives(viewerId, pattern, LIMIT),
  ]) as [CreatorRow[], GroupRow[], LiveEvent[]];
  return {
    creators: creators.map((row): SearchCreator => ({ userId: row.user_id, name: row.name, slug: row.slug, bio: row.bio, avatarUrl: row.avatar_url, verified: Boolean(row.verified_at), contentCount: Number(row.content_count) })),
    groups: groups.map((row): SearchGroup => ({ id: row.id, name: row.name, description: row.description, accent: row.accent, memberCount: Number(row.member_count), ownerName: row.owner_name, price: row.visibility === 'premium' ? Number(row.price) : 0, currency: row.currency })),
    lives,
  };
}
