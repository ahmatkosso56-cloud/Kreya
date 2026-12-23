import { database } from '@/server/database';
import { ApiError } from '@/server/http';

export async function listFavoriteProductIds(userId: string) {
  const rows = await database().query('SELECT product_id FROM product_favorites WHERE user_id = $1 ORDER BY created_at DESC', [userId]) as { product_id: string }[];
  return rows.map((row) => row.product_id);
}

export async function toggleFavorite(userId: string, productId: string) {
  const products = await database().query("SELECT 1 FROM products WHERE id = $1 AND status = 'published' LIMIT 1", [productId]);
  if (!products.length) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Produit introuvable.');
  const existing = await database().query('SELECT 1 FROM product_favorites WHERE user_id = $1 AND product_id = $2 LIMIT 1', [userId, productId]);
  if (existing.length) {
    await database()`DELETE FROM product_favorites WHERE user_id = ${userId} AND product_id = ${productId}`;
    return false;
  }
  await database()`INSERT INTO product_favorites (user_id, product_id) VALUES (${userId}, ${productId})`;
  return true;
}
