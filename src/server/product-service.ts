import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import { assertOwnedAsset } from '@/server/asset-service';
import { notRestricted } from '@/server/moderation';
import { createDownloadUrl } from '@/server/storage-service';
import type { CreatorProductInput, ProductAttachment, ProductStatus } from '@/types/creator-product';

type ProductRow = {
  id: string; title: string; description: string; price: string | number; is_free: boolean; status: ProductStatus;
  category: string; cover_url: string | null; attachment: ProductAttachment | null; created_at: string | Date; updated_at: string | Date;
  creator_name?: string;
  rating_average?: string | number; review_count?: string | number;
};

function mapProduct(row: ProductRow) {
  return {
    id: row.id, title: row.title, description: row.description, category: row.category, price: Number(row.price), isFree: row.is_free,
    status: row.status, coverUri: row.cover_url, attachment: row.attachment,
    createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString(),
    ...(row.creator_name ? { creatorName: row.creator_name } : {}),
    ...(row.rating_average !== undefined ? { ratingAverage: Number(row.rating_average), reviewCount: Number(row.review_count ?? 0) } : {}),
  };
}

function mapPublicProduct(row: ProductRow) {
  return { ...mapProduct(row), attachment: null };
}

function attachmentStorageKey(attachment: ProductAttachment | null) {
  if (!attachment) return null;
  if (attachment.uri?.startsWith('r2://')) return attachment.uri.slice(5);
  if (attachment.storageKey) return attachment.storageKey;
  return null;
}

function normalizeAttachment(input: ProductAttachment): ProductAttachment {
  const uri = typeof input.uri === 'string' && input.uri.startsWith('r2://') ? input.uri : '';
  const storageKey = uri ? uri.slice(5) : undefined;
  return {
    name: String(input.name).slice(0, 255),
    uri,
    storageKey,
    mimeType: input.mimeType ? String(input.mimeType).slice(0, 100) : null,
    size: typeof input.size === 'number' ? input.size : null,
  };
}

function assertPublishableProduct(attachment: ProductAttachment | null) {
  if (!attachmentStorageKey(attachment)) {
    throw new ApiError(400, 'PRODUCT_FILE_REQUIRED', 'Ajoute un PDF ou ZIP privé avant de publier ce produit.');
  }
}

function sanitizeInput(value: unknown): CreatorProductInput {
  if (!value || typeof value !== 'object') throw new ApiError(400, 'INVALID_BODY', 'Produit invalide.');
  const input = value as Partial<CreatorProductInput>;
  if (!input.title || input.title.trim().length < 3 || input.title.length > 160) throw new ApiError(400, 'INVALID_TITLE', 'Le titre doit contenir entre 3 et 160 caractères.');
  if (!input.description || input.description.trim().length < 10 || input.description.length > 10_000) throw new ApiError(400, 'INVALID_DESCRIPTION', 'La description doit contenir au moins 10 caractères.');
  const category = typeof input.category === 'string' && /^[a-z0-9-]{2,50}$/.test(input.category) ? input.category : 'business';
  if (!input.isFree && (!Number.isInteger(input.price) || !input.price || input.price <= 0 || input.price > 50_000_000)) throw new ApiError(400, 'INVALID_PRICE', 'Prix invalide.');
  const coverUri = typeof input.coverUri === 'string' && /^https:\/\//.test(input.coverUri) ? input.coverUri : null;
  const attachment = input.attachment ? normalizeAttachment(input.attachment) : null;
  return { title: input.title.trim(), description: input.description.trim(), category, price: input.isFree ? 0 : Number(input.price), isFree: Boolean(input.isFree), coverUri, attachment };
}

const columns = 'p.id, p.title, p.description, p.category, p.price, p.is_free, p.status, p.cover_url, p.attachment, p.created_at, p.updated_at';

export async function listPublishedProducts() {
  const rows = await database().query(`SELECT ${columns}, u.name AS creator_name, COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.item_type = 'product' AND r.item_id = p.id AND ${notRestricted('review', 'r.id')}), 0)::float AS rating_average, (SELECT COUNT(*) FROM reviews r WHERE r.item_type = 'product' AND r.item_id = p.id AND ${notRestricted('review', 'r.id')})::int AS review_count FROM products p JOIN users u ON u.id = p.creator_id WHERE p.status = 'published' AND u.status = 'active' AND ${notRestricted('product', 'p.id')} ORDER BY p.created_at DESC LIMIT 100`) as ProductRow[];
  return rows.map(mapPublicProduct);
}

export async function listCreatorProducts(userId: string) {
  const rows = await database().query(`SELECT ${columns} FROM products p WHERE p.creator_id = $1 AND p.status <> 'archived' ORDER BY p.created_at DESC`, [userId]) as ProductRow[];
  return rows.map(mapProduct);
}

export async function createProduct(userId: string, role: string | undefined, value: unknown) {
  if (role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
  const input = sanitizeInput(value);
  await assertOwnedAsset(userId, input.coverUri, 'cover');
  await assertOwnedAsset(userId, input.attachment?.uri ?? null, 'product_file');
  const rows = await database()`INSERT INTO products (id, creator_id, title, description, category, price, is_free, cover_url, attachment) VALUES (${crypto.randomUUID()}, ${userId}, ${input.title}, ${input.description}, ${input.category}, ${input.price}, ${input.isFree}, ${input.coverUri}, ${input.attachment ? JSON.stringify(input.attachment) : null}::jsonb) RETURNING id, title, description, category, price, is_free, status, cover_url, attachment, created_at, updated_at` as ProductRow[];
  return mapProduct(rows[0]);
}

export async function updateProduct(userId: string, role: string | undefined, productId: string, value: unknown) {
  if (role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
  const body = value as { status?: ProductStatus } & Partial<CreatorProductInput>;
  const status = body.status;
  if (status && status !== 'draft' && status !== 'published') throw new ApiError(400, 'INVALID_STATUS', 'Statut invalide.');

  let rows: ProductRow[];
  if (body.title !== undefined) {
    const input = sanitizeInput(body);
    if (status === 'published') assertPublishableProduct(input.attachment);
    await assertOwnedAsset(userId, input.coverUri, 'cover');
    await assertOwnedAsset(userId, input.attachment?.uri ?? null, 'product_file');
    rows = await database()`UPDATE products SET title = ${input.title}, description = ${input.description}, category = ${input.category}, price = ${input.price}, is_free = ${input.isFree}, cover_url = ${input.coverUri}, attachment = ${input.attachment ? JSON.stringify(input.attachment) : null}::jsonb, status = COALESCE(${status ?? null}, status), updated_at = now() WHERE id = ${productId} AND creator_id = ${userId} AND status <> 'archived' RETURNING id, title, description, category, price, is_free, status, cover_url, attachment, created_at, updated_at` as ProductRow[];
  } else {
    if (status === 'published') {
      const currentRows = await database()`SELECT attachment FROM products WHERE id = ${productId} AND creator_id = ${userId} AND status <> 'archived' LIMIT 1` as { attachment: ProductAttachment | null }[];
      if (!currentRows[0]) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Produit introuvable.');
      assertPublishableProduct(currentRows[0].attachment);
    }
    rows = await database()`UPDATE products SET status = ${status ?? 'draft'}, updated_at = now() WHERE id = ${productId} AND creator_id = ${userId} AND status <> 'archived' RETURNING id, title, description, category, price, is_free, status, cover_url, attachment, created_at, updated_at` as ProductRow[];
  }
  if (!rows[0]) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Produit introuvable.');
  return mapProduct(rows[0]);
}

export async function archiveProduct(userId: string, role: string | undefined, productId: string) {
  if (role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
  const rows = await database()`UPDATE products SET status = 'archived', updated_at = now() WHERE id = ${productId} AND creator_id = ${userId} AND status <> 'archived' RETURNING id`;
  if (!rows[0]) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Produit introuvable.');
}

export async function createProductDownload(userId: string, productId: string) {
  const rows = await database().query(
    // Un produit archivé reste téléchargeable par ceux qui l’ont obtenu ; un contenu restreint ne l’est plus.
    `SELECT id, creator_id, title, attachment
     FROM products
     WHERE id = $1 AND ${notRestricted('product', 'products.id')}
     LIMIT 1`,
    [productId],
  ) as { id: string; creator_id: string; title: string; attachment: ProductAttachment | null }[];
  const product = rows[0];
  if (!product) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Produit introuvable.');

  const accessRows = await database().query(
    `SELECT 1
     FROM access_grants
     WHERE user_id = $1
       AND content_type = 'product'
       AND content_id = $2
       AND (expires_at IS NULL OR expires_at > now())
     UNION
     SELECT 1
     FROM library_items
     WHERE user_id = $1 AND product_id = $2
     LIMIT 1`,
    [userId, productId],
  );
  const canDownload = product.creator_id === userId || accessRows.length > 0;
  if (!canDownload) throw new ApiError(403, 'ACCESS_REQUIRED', 'Achète ou obtiens ce produit avant de télécharger le fichier.');

  const objectKey = attachmentStorageKey(product.attachment);
  if (!objectKey) throw new ApiError(404, 'FILE_NOT_FOUND', 'Aucun fichier privé n’est associé à ce produit.');

  const signed = await createDownloadUrl({ objectKey, fileName: product.attachment?.name ?? product.title });
  return {
    ...signed,
    fileName: product.attachment?.name ?? product.title,
    mimeType: product.attachment?.mimeType ?? null,
    size: product.attachment?.size ?? null,
  };
}
