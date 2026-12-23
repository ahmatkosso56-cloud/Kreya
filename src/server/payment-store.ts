import { PLATFORM_COMMISSION_RATE } from '@/constants/commission';
import { database } from '@/server/database';
import { sendCreatorSaleEmail, sendPurchaseConfirmationEmail } from '@/server/email-service';
import { liveEndsAt } from '@/server/live-service';
import { notifyUser } from '@/server/notification-service';
import { calculateFundsAvailableAt, refundSettlementQuery } from '@/server/settlement-service';
import type { BuyerPayment, PaymentStatus, PaymentTransaction, PurchasableType } from '@/types/payment';

export { PLATFORM_COMMISSION_RATE };

export type StoredPayment = PaymentTransaction & {
  idempotencyKey: string;
  creatorId?: string;
  providerPaymentId?: string;
  checkoutUrl?: string;
  metadata?: Record<string, unknown>;
};

type PaymentRow = {
  id: string;
  idempotency_key: string;
  provider_reference: string;
  product_id: string | null;
  product_title: string;
  item_type: PurchasableType;
  item_id: string;
  item_title: string;
  creator_id: string | null;
  creator_name: string;
  buyer_id: string;
  country_code: string;
  currency: string;
  amount: string | number;
  platform_fee: string | number;
  creator_net: string | number;
  method: PaymentTransaction['method'];
  status: PaymentStatus;
  created_at: string | Date;
  paid_at: string | Date | null;
  order_id: string | null;
  order_reference: string | null;
  provider_payment_id: string | null;
  provider_checkout_url: string | null;
  metadata: Record<string, unknown> | null;
};

const paymentColumns = `
  p.id, p.idempotency_key, p.provider_reference, p.product_id, p.product_title,
  p.item_type, p.item_id, p.item_title, p.creator_id, p.creator_name, p.buyer_id,
  p.country_code, p.currency, p.amount, p.platform_fee, p.creator_net, p.method,
  p.status, p.created_at, p.paid_at, p.order_id, o.reference AS order_reference,
  p.provider_payment_id, p.provider_checkout_url, p.metadata
`;

function fromRow(row: PaymentRow): StoredPayment {
  return {
    id: row.id,
    idempotencyKey: row.idempotency_key,
    orderId: row.order_id ?? undefined,
    orderReference: row.order_reference ?? undefined,
    itemType: row.item_type,
    itemId: row.item_id,
    itemTitle: row.item_title,
    productId: row.item_id,
    productTitle: row.item_title,
    creatorId: row.creator_id ?? undefined,
    creatorName: row.creator_name,
    buyerId: row.buyer_id,
    countryCode: row.country_code,
    currency: row.currency,
    amount: Number(row.amount),
    platformFee: Number(row.platform_fee),
    creatorNet: Number(row.creator_net),
    method: row.method,
    status: row.status,
    providerReference: row.provider_reference,
    providerPaymentId: row.provider_payment_id ?? undefined,
    checkoutUrl: row.provider_checkout_url ?? undefined,
    metadata: row.metadata ?? {},
    createdAt: new Date(row.created_at).toISOString(),
    paidAt: row.paid_at ? new Date(row.paid_at).toISOString() : undefined,
  };
}

/** Vue acheteur : sans clé d’idempotence, métadonnées ni répartition interne. */
export function publicPayment(payment: StoredPayment): BuyerPayment {
  return {
    id: payment.id,
    itemType: payment.itemType,
    itemId: payment.itemId,
    itemTitle: payment.itemTitle,
    creatorName: payment.creatorName,
    countryCode: payment.countryCode,
    currency: payment.currency,
    amount: payment.amount,
    methodLabel: payment.method.label,
    demo: payment.method.provider === 'demo',
    status: payment.status,
    providerReference: payment.providerReference,
    orderReference: payment.orderReference,
    checkoutUrl: ['pending', 'processing'].includes(payment.status) ? payment.checkoutUrl : undefined,
    createdAt: payment.createdAt,
    paidAt: payment.paidAt,
  };
}

function orderStatusFromPayment(status: PaymentStatus) {
  if (status === 'succeeded') return 'paid';
  if (status === 'refunded') return 'refunded';
  if (status === 'failed') return 'failed';
  if (status === 'cancelled' || status === 'expired') return 'cancelled';
  return 'pending';
}

async function notifySuccessfulPayment(payment: StoredPayment) {
  if (!payment.creatorId) return;
  const rows = await database()`
    SELECT
      buyer.name AS buyer_name,
      buyer.email AS buyer_email,
      creator.name AS creator_name,
      creator.email AS creator_email
    FROM users buyer
    LEFT JOIN users creator ON creator.id = ${payment.creatorId}
    WHERE buyer.id = ${payment.buyerId}
    LIMIT 1
  ` as { buyer_name: string; buyer_email: string; creator_name: string | null; creator_email: string | null }[];
  const row = rows[0];
  if (!row) return;
  await Promise.all([
    notifyUser(payment.creatorId, {
      title: 'Nouvelle vente',
      body: `${row.buyer_name} a acheté « ${payment.itemTitle} ».`,
      category: 'sale',
      route: '/wallet',
    }),
    sendPurchaseConfirmationEmail({
      buyer: { name: row.buyer_name, email: row.buyer_email },
      itemTitle: payment.itemTitle,
      itemType: payment.itemType,
      orderReference: payment.orderReference,
      money: { amount: payment.amount, currency: payment.currency },
    }),
    row.creator_email ? sendCreatorSaleEmail({
      creator: { name: row.creator_name, email: row.creator_email },
      itemTitle: payment.itemTitle,
      creatorNet: payment.creatorNet,
      currency: payment.currency,
    }) : Promise.resolve(),
  ]);
}

export const paymentStore = {
  async findByIdempotencyKey(key: string) {    const rows = await database().query(
      `SELECT ${paymentColumns} FROM payments p LEFT JOIN orders o ON o.id = p.order_id WHERE p.idempotency_key = $1 LIMIT 1`,
      [key],
    ) as PaymentRow[];
    return rows[0] ? fromRow(rows[0]) : undefined;
  },

  async findByReference(reference: string) {
    const rows = await database().query(
      `SELECT ${paymentColumns} FROM payments p LEFT JOIN orders o ON o.id = p.order_id WHERE p.provider_reference = $1 LIMIT 1`,
      [reference],
    ) as PaymentRow[];
    return rows[0] ? fromRow(rows[0]) : undefined;
  },

  async createPending(payment: StoredPayment) {
    const orderId = payment.orderId ?? crypto.randomUUID();
    const orderReference = payment.orderReference ?? `KR-ORDER-${crypto.randomUUID()}`;
    const sql = database();
    await sql.transaction([
      sql.query(
        `INSERT INTO orders (id, reference, buyer_id, creator_id, content_type, content_id, content_title, amount, currency, status, payment_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending', NULL)
         ON CONFLICT (reference) DO NOTHING`,
        [orderId, orderReference, payment.buyerId, payment.creatorId, payment.itemType, payment.itemId, payment.itemTitle, payment.amount, payment.currency],
      ),
      sql.query(
        `INSERT INTO payments (
          id, idempotency_key, provider_reference, product_id, product_title, item_type, item_id, item_title,
          creator_id, creator_name, buyer_id, country_code, currency, amount, platform_fee, creator_net,
          method, status, paid_at, order_id, provider_payment_id, provider_checkout_url, metadata
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::jsonb, $18, $19, $20, $21, $22, $23::jsonb)
        ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          payment.id,
          payment.idempotencyKey,
          payment.providerReference,
          payment.itemType === 'product' ? payment.itemId : null,
          payment.itemTitle,
          payment.itemType,
          payment.itemId,
          payment.itemTitle,
          payment.creatorId ?? null,
          payment.creatorName,
          payment.buyerId,
          payment.countryCode,
          payment.currency,
          payment.amount,
          payment.platformFee,
          payment.creatorNet,
          JSON.stringify(payment.method),
          payment.status,
          payment.paidAt ?? null,
          orderId,
          payment.providerPaymentId ?? null,
          payment.checkoutUrl ?? null,
          JSON.stringify(payment.metadata ?? {}),
        ],
      ),
      sql.query(
        `UPDATE orders SET payment_id = $2 WHERE id = $1 AND payment_id IS NULL`,
        [orderId, payment.id],
      ),
      // Clé d’idempotence déjà prise par une requête simultanée : pas de commande orpheline.
      sql.query(`DELETE FROM orders WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM payments WHERE order_id = $1)`, [orderId]),
    ]);

    const stored = await this.findByIdempotencyKey(payment.idempotencyKey);
    if (!stored) throw new Error('Paiement non enregistré.');
    return stored;
  },

  async updateProviderDetails(reference: string, details: { providerPaymentId?: string; checkoutUrl?: string }) {
    await database().query(
      `UPDATE payments
       SET provider_payment_id = COALESCE($1, provider_payment_id),
           provider_checkout_url = COALESCE($2, provider_checkout_url),
           updated_at = now()
       WHERE provider_reference = $3`,
      [details.providerPaymentId ?? null, details.checkoutUrl ?? null, reference],
    );
    return this.findByReference(reference);
  },

  async confirmSuccessfulPayment(reference: string, options: { paymentProviderFee?: number } = {}) {
    const paymentProviderFee = Math.max(0, Math.round(options.paymentProviderFee ?? 0));

    const existing = await this.findByReference(reference);
    if (!existing) return undefined;
    if (existing.status === 'succeeded' || existing.status === 'refunded') return existing;
    if (!existing.creatorId || !existing.orderId) return existing;

    const sql = database();
    // Un live est payé au créateur quelques jours après sa fin, pas après l’achat.
    const availableAt = calculateFundsAvailableAt(existing.itemType, new Date(), existing.itemType === 'live' ? await liveEndsAt(existing.itemId) : null);
    const [transition] = await sql.transaction([
      sql.query(
        `UPDATE payments SET status = 'succeeded', paid_at = COALESCE(paid_at, now()), updated_at = now()
         WHERE provider_reference = $1 AND status NOT IN ('succeeded', 'refunded')
         RETURNING id`,
        [reference],
      ),
      sql.query(
        `UPDATE orders SET status = 'paid', paid_at = COALESCE(paid_at, now()), payment_id = $2
         WHERE id = $1 AND status <> 'refunded'`,
        [existing.orderId, existing.id],
      ),
      sql.query(
        `INSERT INTO purchases (order_id, payment_id, buyer_id, creator_id, content_type, content_id, content_title, amount, currency)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (buyer_id, content_type, content_id)
         DO UPDATE SET content_title = EXCLUDED.content_title
         RETURNING id`,
        [existing.orderId, existing.id, existing.buyerId, existing.creatorId, existing.itemType, existing.itemId, existing.itemTitle, existing.amount, existing.currency],
      ),
      sql.query(
        `INSERT INTO access_grants (user_id, content_type, content_id, source, purchase_id)
         SELECT $1, $2, $3, 'purchase', id FROM purchases WHERE order_id = $4
         ON CONFLICT (user_id, content_type, content_id) DO NOTHING`,
        [existing.buyerId, existing.itemType, existing.itemId, existing.orderId],
      ),
      existing.itemType === 'product'
        ? sql.query(
          `INSERT INTO library_items (user_id, product_id, payment_id)
           VALUES ($1, $2, $3)
           ON CONFLICT (user_id, product_id) DO NOTHING`,
          [existing.buyerId, existing.itemId, existing.id],
        )
        : sql.query(
          `SELECT 1`,
          [],
        ),
      existing.itemType === 'course'
        ? sql.query(
          `INSERT INTO course_enrollments (user_id, course_id, payment_id)
           VALUES ($1, $2::uuid, $3)
           ON CONFLICT (user_id, course_id) DO NOTHING`,
          [existing.buyerId, existing.itemId, existing.id],
        )
        : sql.query(
          `SELECT 1`,
          [],
        ),
      existing.itemType === 'community'
        ? sql.query(
          `INSERT INTO community_members (group_id, user_id, payment_id)
           SELECT $1::uuid, $2, $3 WHERE NOT EXISTS (SELECT 1 FROM community_bans b WHERE b.group_id = $1::uuid AND b.user_id = $2)
           ON CONFLICT (group_id, user_id) DO UPDATE SET payment_id = COALESCE(community_members.payment_id, EXCLUDED.payment_id)`,
          [existing.itemId, existing.buyerId, existing.id],
        )
        : sql.query(`SELECT 1`, []),
      existing.itemType === 'live'
        ? sql.query(
          `INSERT INTO live_registrations (live_id, user_id, payment_id)
           VALUES ($1::uuid, $2, $3)
           ON CONFLICT (live_id, user_id) DO UPDATE SET payment_id = EXCLUDED.payment_id`,
          [existing.itemId, existing.buyerId, existing.id],
        )
        : sql.query(`SELECT 1`, []),
      sql.query(
        `INSERT INTO platform_commissions (
          order_id, payment_id, creator_id, buyer_id, content_type, content_id,
          amount, rate, payment_provider_fee, platform_net, currency
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (order_id) DO NOTHING`,
        [
          existing.orderId,
          existing.id,
          existing.creatorId,
          existing.buyerId,
          existing.itemType,
          existing.itemId,
          existing.platformFee,
          PLATFORM_COMMISSION_RATE,
          paymentProviderFee,
          existing.platformFee - paymentProviderFee,
          existing.currency,
        ],
      ),
      sql.query(
        `INSERT INTO creator_wallets (creator_id, currency)
         VALUES ($1, $2)
         ON CONFLICT (creator_id) DO NOTHING`,
        [existing.creatorId, existing.currency],
      ),
      sql.query(
        `WITH wallet AS (
          SELECT id FROM creator_wallets WHERE creator_id = $1
        ),
        inserted AS (
          INSERT INTO wallet_entries (wallet_id, user_id, payment_id, order_id, purchase_id, kind, amount, currency, status, description, available_at, metadata)
          SELECT wallet.id, $1, $3, $4, purchases.id, 'sale_pending', $5, $2, 'pending', $6, $7, jsonb_build_object('contentType', $8::text)
          FROM wallet
          LEFT JOIN purchases ON purchases.order_id = $4
          ON CONFLICT DO NOTHING
          RETURNING id
        )
        UPDATE creator_wallets
        SET pending_balance = pending_balance + CASE WHEN EXISTS (SELECT 1 FROM inserted) THEN $5 ELSE 0 END,
            total_earned = total_earned + CASE WHEN EXISTS (SELECT 1 FROM inserted) THEN $5 ELSE 0 END,
            updated_at = now()
        WHERE creator_id = $1`,
        [existing.creatorId, existing.currency, existing.id, existing.orderId, existing.creatorNet, `Vente en attente : ${existing.itemTitle}`, availableAt.toISOString(), existing.itemType],
      ),
    ]);

    const confirmed = await this.findByReference(reference);
    // Seule la requête qui a réellement fait passer le paiement à « réussi » prévient acheteur et créateur.
    if (confirmed && transition.length) {
      await notifySuccessfulPayment(confirmed).catch((error) => console.error('Notification de vente non envoyée.', error instanceof Error ? error.message : error));
    }
    return confirmed;
  },

  async refundPayment(reference: string) {
    const existing = await this.findByReference(reference);
    if (!existing) return undefined;
    if (existing.status === 'refunded') return existing;
    if (!existing.creatorId || !existing.orderId) return existing;

    const sql = database();
    await sql.transaction([
      sql.query(
        `UPDATE payments SET status = 'refunded', updated_at = now() WHERE provider_reference = $1`,
        [reference],
      ),
      refundSettlementQuery(sql, existing),
      sql.query(
        `UPDATE orders SET status = 'refunded' WHERE id = $1`,
        [existing.orderId],
      ),
      sql.query(
        `DELETE FROM access_grants WHERE user_id = $1 AND content_type = $2 AND content_id = $3 AND purchase_id IN (SELECT id FROM purchases WHERE order_id = $4)`,
        [existing.buyerId, existing.itemType, existing.itemId, existing.orderId],
      ),
      existing.itemType === 'product'
        ? sql.query(`DELETE FROM library_items WHERE user_id = $1 AND product_id = $2 AND payment_id = $3`, [existing.buyerId, existing.itemId, existing.id])
        : sql.query(`SELECT 1`, []),
      existing.itemType === 'course'
        ? sql.query(`DELETE FROM course_enrollments WHERE user_id = $1 AND course_id = $2::uuid AND payment_id = $3`, [existing.buyerId, existing.itemId, existing.id])
        : sql.query(`SELECT 1`, []),
      existing.itemType === 'live'
        ? sql.query(`DELETE FROM live_registrations WHERE live_id = $1::uuid AND user_id = $2 AND payment_id = $3`, [existing.itemId, existing.buyerId, existing.id])
        : sql.query(`SELECT 1`, []),
      // Une communauté remboursée : la personne n’en est plus membre (sauf si elle l’anime).
      existing.itemType === 'community'
        ? sql.query(`DELETE FROM community_members WHERE group_id = $1::uuid AND user_id = $2 AND role <> 'owner'`, [existing.itemId, existing.buyerId])
        : sql.query(`SELECT 1`, []),
      // Une formation remboursée ne donne plus droit à son certificat.
      existing.itemType === 'course'
        ? sql.query(`DELETE FROM course_certificates WHERE user_id = $1 AND course_id = $2::uuid`, [existing.buyerId, existing.itemId])
        : sql.query(`SELECT 1`, []),
      sql.query(`DELETE FROM purchases WHERE order_id = $1`, [existing.orderId]),
    ]);

    return this.findByReference(reference);
  },

  async updateStatus(reference: string, status: PaymentStatus, options: { paymentProviderFee?: number } = {}) {
    if (status === 'succeeded') return this.confirmSuccessfulPayment(reference, options);
    if (status === 'refunded') return this.refundPayment(reference);

    const existing = await this.findByReference(reference);
    if (!existing) return undefined;
    if (existing.status === 'succeeded' || existing.status === 'refunded') return existing;

    const orderStatus = orderStatusFromPayment(status);
    await database().query(
      `UPDATE payments SET status = $1, updated_at = now() WHERE provider_reference = $2 AND status NOT IN ('succeeded', 'refunded')`,
      [status, reference],
    );
    if (existing.orderId) {
      await database().query(
        `UPDATE orders SET status = $1, cancelled_at = CASE WHEN $1 = 'cancelled' THEN COALESCE(cancelled_at, now()) ELSE cancelled_at END WHERE id = $2 AND status NOT IN ('paid', 'refunded')`,
        [orderStatus, existing.orderId],
      );
    }
    return this.findByReference(reference);
  },

  async listForBuyer(buyerId: string) {
    const rows = await database().query(
      `SELECT ${paymentColumns} FROM payments p LEFT JOIN orders o ON o.id = p.order_id WHERE p.buyer_id = $1 ORDER BY p.created_at DESC LIMIT 100`,
      [buyerId],
    ) as PaymentRow[];
    return rows.map(fromRow);
  },

  async recordWebhook(provider: string, eventKey: string, reference: string, status: PaymentStatus) {
    const rows = await database().query(
      'INSERT INTO payment_webhook_events (provider, event_key, provider_reference, status) VALUES ($1, $2, $3, $4) ON CONFLICT (provider, event_key) DO NOTHING RETURNING id',
      [provider, eventKey, reference, status],
    );
    return rows.length > 0;
  },
};
