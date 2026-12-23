import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import { notRestricted } from '@/server/moderation';

type LibraryProductRow = {
  id: string;
  title: string;
  description: string;
  creator_name: string;
  price: string | number;
  currency: string;
  cover_uri: string | null;
  granted_at: string | Date;
  source: string;
  payment_id: string | null;
};

type LibraryCourseRow = {
  id: string;
  title: string;
  description: string;
  creator_name: string;
  price: string | number;
  currency: string;
  module_count: string | number;
  lesson_count: string | number;
  enrolled_at: string | Date;
  source: string;
  payment_id: string | null;
};

export type LibraryPayload = {
  productIds: string[];
  products: {
    id: string;
    title: string;
    description: string;
    creatorName: string;
    price: number;
    currency: string;
    coverUri: string | null;
    grantedAt: string;
    source: string;
    paymentId: string | null;
  }[];
  courses: {
    id: string;
    title: string;
    description: string;
    creatorName: string;
    price: number;
    currency: string;
    moduleCount: number;
    lessonCount: number;
    enrolledAt: string;
    source: string;
    paymentId: string | null;
  }[];
};

export async function getLibrary(userId: string): Promise<LibraryPayload> {
  const productsPromise = database().query(
      `WITH product_access AS (
        SELECT product_id, granted_at, COALESCE(payment_id::text, '') AS payment_id, 'library' AS source
        FROM library_items
        WHERE user_id = $1
        UNION ALL
        SELECT ag.content_id AS product_id, ag.created_at AS granted_at, COALESCE(p.payment_id::text, '') AS payment_id, ag.source
        FROM access_grants ag
        LEFT JOIN purchases p ON p.id = ag.purchase_id
        WHERE ag.user_id = $1
          AND ag.content_type = 'product'
          AND (ag.expires_at IS NULL OR ag.expires_at > now())
      ),
      ranked AS (
        SELECT DISTINCT ON (product_id) product_id, granted_at, NULLIF(payment_id, '') AS payment_id, source
        FROM product_access
        ORDER BY product_id, granted_at DESC
      )
      SELECT p.id, p.title, p.description, u.name AS creator_name, p.price, p.currency, p.cover_url AS cover_uri,
             ranked.granted_at, ranked.source, ranked.payment_id
      FROM ranked
      JOIN products p ON p.id = ranked.product_id
      JOIN users u ON u.id = p.creator_id
      WHERE ${notRestricted('product', 'p.id')}
      ORDER BY ranked.granted_at DESC`,
      [userId],
  ).then((rows) => rows as LibraryProductRow[]);
  const coursesPromise = database().query(
      `WITH course_access AS (
        SELECT course_id::text AS course_id, enrolled_at, COALESCE(payment_id::text, '') AS payment_id, 'enrollment' AS source
        FROM course_enrollments
        WHERE user_id = $1
        UNION ALL
        SELECT ag.content_id AS course_id, ag.created_at AS enrolled_at, COALESCE(p.payment_id::text, '') AS payment_id, ag.source
        FROM access_grants ag
        LEFT JOIN purchases p ON p.id = ag.purchase_id
        WHERE ag.user_id = $1
          AND ag.content_type = 'course'
          AND (ag.expires_at IS NULL OR ag.expires_at > now())
      ),
      ranked AS (
        SELECT DISTINCT ON (course_id) course_id, enrolled_at, NULLIF(payment_id, '') AS payment_id, source
        FROM course_access
        ORDER BY course_id, enrolled_at DESC
      ),
      counts AS (
        SELECT c.id,
               COUNT(DISTINCT m.id) AS module_count,
               COUNT(l.id) AS lesson_count
        FROM courses c
        LEFT JOIN course_modules m ON m.course_id = c.id
        LEFT JOIN course_lessons l ON l.module_id = m.id
        GROUP BY c.id
      )
      SELECT c.id::text AS id, c.title, c.description, u.name AS creator_name, c.price, c.currency,
             counts.module_count, counts.lesson_count, ranked.enrolled_at, ranked.source, ranked.payment_id
      FROM ranked
      JOIN courses c ON c.id::text = ranked.course_id
      JOIN users u ON u.id = c.creator_id
      JOIN counts ON counts.id = c.id
      WHERE ${notRestricted('course', 'c.id')}
      ORDER BY ranked.enrolled_at DESC`,
      [userId],
  ).then((rows) => rows as LibraryCourseRow[]);
  const [products, courses] = await Promise.all([productsPromise, coursesPromise]);

  const mappedProducts = products.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    creatorName: row.creator_name,
    price: Number(row.price),
    currency: row.currency,
    coverUri: row.cover_uri,
    grantedAt: new Date(row.granted_at).toISOString(),
    source: row.source,
    paymentId: row.payment_id,
  }));

  return {
    productIds: mappedProducts.map((product) => product.id),
    products: mappedProducts,
    courses: courses.map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description,
      creatorName: row.creator_name,
      price: Number(row.price),
      currency: row.currency,
      moduleCount: Number(row.module_count),
      lessonCount: Number(row.lesson_count),
      enrolledAt: new Date(row.enrolled_at).toISOString(),
      source: row.source,
      paymentId: row.payment_id,
    })),
  };
}

export async function getLibraryProductIds(userId: string) {
  const library = await getLibrary(userId);
  return library.productIds;
}

export async function claimFreeProduct(userId: string, productId: string) {
  const products = await database().query(`SELECT is_free FROM products WHERE id = $1 AND status = 'published' AND ${notRestricted('product', 'products.id')} LIMIT 1`, [productId]) as { is_free: boolean }[];
  const product = products[0];
  if (!product) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Produit indisponible.');
  if (!product.is_free) throw new ApiError(400, 'PAYMENT_REQUIRED', 'Ce produit nécessite un paiement.');
  const rows = await database()`INSERT INTO library_items (user_id, product_id) VALUES (${userId}, ${productId}) ON CONFLICT (user_id, product_id) DO NOTHING RETURNING product_id`;
  await database()`
    INSERT INTO access_grants (user_id, content_type, content_id, source)
    VALUES (${userId}, 'product', ${productId}, 'free')
    ON CONFLICT (user_id, content_type, content_id) DO NOTHING
  `;
  return { productId, alreadyOwned: rows.length === 0 };
}
