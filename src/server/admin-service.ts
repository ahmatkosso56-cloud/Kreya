import { configuredAdminEmails } from '@/server/admin-auth';
import { ApiError } from '@/server/api-error';
import { database } from '@/server/database';
import { sendWithdrawalStatusEmail } from '@/server/email-service';
import { notifyUser } from '@/server/notification-service';
import { paymentStore } from '@/server/payment-store';
import { decryptSensitive } from '@/server/sensitive-data';

type WithdrawalAction = 'approve' | 'reject' | 'mark_paid';
type CreatorAction = 'verify' | 'unverify' | 'suspend' | 'reactivate';
type ContentAction = 'publish' | 'archive' | 'reactivate';
type UserAction = 'suspend' | 'reactivate';
type ReportAction = 'review' | 'dismiss' | 'action';

export type AdminActor = { id: string; role: string };
export type AdminListQuery = { id?: string; search?: string; status?: string; limit?: number; offset?: number };

const MAX_PAGE_SIZE = 200;

export function parseAdminListQuery(request: Request): AdminListQuery {
  const params = new URL(request.url).searchParams;
  return {
    search: params.get('q')?.trim().slice(0, 120) || undefined,
    status: params.get('status')?.trim().slice(0, 40) || undefined,
    limit: Number(params.get('limit')) || undefined,
    offset: Number(params.get('offset')) || undefined,
  };
}

function listFilters(query: AdminListQuery) {
  return {
    id: query.id ?? null,
    like: query.search ? `%${query.search.replace(/[\\\\%_]/g, '\\$&')}%` : null,
    status: query.status ?? null,
    limit: Math.trunc(Math.max(1, Math.min(query.limit ?? MAX_PAGE_SIZE, MAX_PAGE_SIZE))),
    offset: Math.trunc(Math.max(0, query.offset ?? 0)),
  };
}

async function recordAudit(actor: AdminActor, event: { action: string; entityType: string; entityId: string; reason?: string; amountBefore?: number; amountAfter?: number; currency?: string; metadata?: Record<string, unknown> }) {
  await database()`
    INSERT INTO financial_audit_events (actor_user_id, actor_role, action, entity_type, entity_id, amount_before, amount_after, currency, reason, metadata)
    VALUES (${actor.id}, ${actor.role}, ${event.action}, ${event.entityType}, ${event.entityId}, ${event.amountBefore ?? null}, ${event.amountAfter ?? null}, ${event.currency ?? null}, ${event.reason ?? null}, ${JSON.stringify(event.metadata ?? {})}::jsonb)
  `;
}

export async function listAdminAudit(query: AdminListQuery = {}) {
  const { like, limit, offset } = listFilters(query);
  const rows = await database()`
    SELECT e.id, e.action, e.entity_type, e.entity_id, e.amount_before, e.amount_after, e.currency,
           -- Montant déplacé : pour les mouvements de wallet, amount_before est un solde et non un montant.
           CASE
             WHEN e.action = 'release_funds' THEN (e.metadata->>'releasedAmount')::bigint
             WHEN e.action IN ('refund_debit', 'debt_created') THEN (e.metadata->>'availableDebit')::bigint + (e.metadata->>'debtCreated')::bigint
             ELSE e.amount_before
           END AS amount,
           e.reason, e.created_at,
           u.name AS actor_name, u.email AS actor_email
    FROM financial_audit_events e
    LEFT JOIN users u ON u.id = e.actor_user_id
    WHERE ${like}::text IS NULL OR e.action ILIKE ${like} OR e.entity_id ILIKE ${like} OR e.reason ILIKE ${like} OR u.email ILIKE ${like}
    ORDER BY e.created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;
  return rows.map((row) => ({
    id: String(row.id),
    action: String(row.action),
    entityType: String(row.entity_type),
    entityId: String(row.entity_id),
    amount: row.amount == null ? null : Number(row.amount),
    amountBefore: row.amount_before == null ? null : Number(row.amount_before),
    amountAfter: row.amount_after == null ? null : Number(row.amount_after),
    currency: row.currency ? String(row.currency) : null,
    reason: row.reason ? String(row.reason) : '',
    createdAt: new Date(String(row.created_at)).toISOString(),
    actor: row.actor_email ? { name: String(row.actor_name), email: String(row.actor_email) } : null,
  }));
}

function productHasPrivateFile(attachment: unknown) {
  if (!attachment || typeof attachment !== 'object') return false;
  const value = attachment as { uri?: unknown; storageKey?: unknown };
  return typeof value.uri === 'string' && value.uri.startsWith('r2://')
    || typeof value.storageKey === 'string' && value.storageKey.length > 0;
}

export async function getAdminDashboard() {
  const sql = database();
  const [payments, commissions, wallets, withdrawals, users, creators, products, courses, lives, replays, reports, upcomingReleases, refunds] = await Promise.all([
    sql`SELECT status, COUNT(*)::int AS count, COALESCE(SUM(amount), 0) AS amount FROM payments GROUP BY status`,
    sql`SELECT COALESCE(SUM(amount), 0) AS gross, COALESCE(SUM(payment_provider_fee), 0) AS provider_fees, COALESCE(SUM(platform_net), 0) AS net FROM platform_commissions WHERE NOT EXISTS (SELECT 1 FROM payments refunded WHERE refunded.id = platform_commissions.payment_id AND refunded.status = 'refunded')`,
    sql`SELECT COALESCE(SUM(total_earned), 0) AS creator_revenue, COALESCE(SUM(available_balance), 0) AS available, COALESCE(SUM(pending_balance), 0) AS pending_settlement, COALESCE(SUM(pending_withdrawal_balance), 0) AS pending_withdrawals, COALESCE(SUM(debt_balance), 0) AS debt FROM creator_wallets`,
    sql`SELECT status, COUNT(*)::int AS count, COALESCE(SUM(amount), 0) AS amount FROM withdrawals GROUP BY status`,
    sql`SELECT COUNT(*)::int AS count FROM users`,
    sql`SELECT COUNT(*)::int AS count FROM users WHERE role = 'creator' AND status = 'active'`,
    sql`SELECT COUNT(*)::int AS count FROM products WHERE status = 'published'`,
    sql`SELECT COUNT(*)::int AS count FROM courses WHERE status = 'published'`,
    sql`SELECT COUNT(*)::int AS count FROM live_events WHERE status = 'published'`,
    sql`SELECT COUNT(*)::int AS count FROM live_replays WHERE status = 'published'`,
    sql`SELECT COUNT(*)::int AS count FROM content_reports WHERE status IN ('pending', 'reviewed')`,
    sql`SELECT COUNT(*)::int AS count, COALESCE(SUM(amount), 0) AS amount FROM wallet_entries WHERE kind = 'sale_pending' AND status = 'pending' AND available_at <= now() + interval '7 days'`,
    sql`SELECT kind, COUNT(*)::int AS count, COALESCE(SUM(ABS(amount)), 0) AS amount FROM wallet_entries WHERE kind IN ('refund_reversal', 'refund_debit', 'debt_created') GROUP BY kind`,
  ]);

  const paymentByStatus = Object.fromEntries(payments.map((row) => [String(row.status), { count: Number(row.count), amount: Number(row.amount) }]));
  const withdrawalByStatus = Object.fromEntries(withdrawals.map((row) => [String(row.status), { count: Number(row.count), amount: Number(row.amount) }]));
  const commission = commissions[0] ?? { gross: 0, provider_fees: 0, net: 0 };
  const wallet = wallets[0] ?? { creator_revenue: 0, available: 0, pending_settlement: 0, pending_withdrawals: 0, debt: 0 };
  const refundsByKind = Object.fromEntries(refunds.map((row) => [String(row.kind), { count: Number(row.count), amount: Number(row.amount) }]));

  return {
    payments: {
      succeeded: paymentByStatus.succeeded ?? { count: 0, amount: 0 },
      failed: paymentByStatus.failed ?? { count: 0, amount: 0 },
      pending: paymentByStatus.pending ?? { count: 0, amount: 0 },
    },
    totalSalesVolume: Number(paymentByStatus.succeeded?.amount ?? 0),
    commissions: {
      gross: Number(commission.gross),
      providerFees: Number(commission.provider_fees),
      net: Number(commission.net),
    },
    creatorRevenue: Number(wallet.creator_revenue),
    walletAvailable: Number(wallet.available),
    creatorFundsPendingSettlement: Number(wallet.pending_settlement),
    creatorFundsAvailable: Number(wallet.available),
    creatorFundsInWithdrawals: Number(wallet.pending_withdrawals),
    creatorDebt: Number(wallet.debt),
    upcomingReleases: {
      count: Number(upcomingReleases[0]?.count ?? 0),
      amount: Number(upcomingReleases[0]?.amount ?? 0),
    },
    refunds: {
      beforeSettlement: refundsByKind.refund_reversal ?? { count: 0, amount: 0 },
      afterSettlement: refundsByKind.refund_debit ?? { count: 0, amount: 0 },
      debtCreated: refundsByKind.debt_created ?? { count: 0, amount: 0 },
    },
    pendingWithdrawals: withdrawalByStatus.pending ?? { count: 0, amount: 0 },
    users: Number(users[0]?.count ?? 0),
    creators: Number(creators[0]?.count ?? 0),
    publishedProducts: Number(products[0]?.count ?? 0),
    publishedCourses: Number(courses[0]?.count ?? 0),
    publishedLives: Number(lives[0]?.count ?? 0),
    publishedReplays: Number(replays[0]?.count ?? 0),
    openReports: Number(reports[0]?.count ?? 0),
  };
}

export async function listAdminWithdrawals(query: AdminListQuery = {}) {
  const { id, like, status, limit, offset } = listFilters(query);
  const rows = await database()`
    SELECT
      w.id,
      w.amount,
      w.currency,
      w.method,
      w.status,
      w.requested_at,
      w.approved_at,
      w.paid_at,
      w.rejected_at,
      w.admin_note,
      w.rejection_reason,
      u.id AS creator_id,
      u.name AS creator_name,
      u.email AS creator_email,
      cw.available_balance,
      cw.pending_balance,
      cw.pending_withdrawal_balance,
      cw.debt_balance,
      cw.total_earned,
      cw.total_withdrawn
    FROM withdrawals w
    JOIN users u ON u.id = COALESCE(w.creator_id, w.user_id)
    LEFT JOIN creator_wallets cw ON cw.creator_id = u.id
    WHERE (${id}::text IS NULL OR w.id::text = ${id}::text)
      AND (${status}::text IS NULL OR w.status = ${status}::text)
      AND (${like}::text IS NULL OR u.name ILIKE ${like} OR u.email ILIKE ${like} OR w.id::text ILIKE ${like})
    ORDER BY w.requested_at DESC, w.created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  return rows.map((row) => ({
    id: String(row.id),
    amount: Number(row.amount),
    currency: String(row.currency),
    method: String(row.method),
    status: String(row.status),
    requestedAt: new Date(String(row.requested_at)).toISOString(),
    approvedAt: row.approved_at ? new Date(String(row.approved_at)).toISOString() : null,
    paidAt: row.paid_at ? new Date(String(row.paid_at)).toISOString() : null,
    rejectedAt: row.rejected_at ? new Date(String(row.rejected_at)).toISOString() : null,
    adminNote: row.admin_note ? String(row.admin_note) : '',
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : '',
    creator: {
      id: String(row.creator_id),
      name: String(row.creator_name),
      email: String(row.creator_email),
    },
    wallet: {
      available: Number(row.available_balance ?? 0),
      pending: Number(row.pending_withdrawal_balance ?? 0),
      pendingBalance: Number(row.pending_balance ?? 0),
      pendingWithdrawalBalance: Number(row.pending_withdrawal_balance ?? 0),
      debtBalance: Number(row.debt_balance ?? 0),
      maxWithdrawable: Math.max(0, Number(row.available_balance ?? 0) - Number(row.debt_balance ?? 0)),
      totalEarned: Number(row.total_earned ?? 0),
      totalWithdrawn: Number(row.total_withdrawn ?? 0),
    },
  }));
}

export async function listAdminPayments(query: AdminListQuery = {}) {
  const { id, like, status, limit, offset } = listFilters(query);
  const rows = await database()`
    SELECT
      p.id,
      p.provider_reference,
      p.status,
      p.item_type,
      p.item_id,
      p.item_title,
      p.amount,
      p.currency,
      p.platform_fee,
      p.creator_net,
      p.created_at,
      p.paid_at,
      p.method->>'provider' AS provider,
      p.method->>'label' AS method_label,
      buyer.id AS buyer_id,
      buyer.name AS buyer_name,
      buyer.email AS buyer_email,
      creator.id AS creator_id,
      creator.name AS creator_name,
      creator.email AS creator_email,
      pc.payment_provider_fee,
      pc.platform_net,
      o.reference AS order_reference
    FROM payments p
    JOIN users buyer ON buyer.id = p.buyer_id
    LEFT JOIN users creator ON creator.id = p.creator_id
    LEFT JOIN platform_commissions pc ON pc.payment_id = p.id
    LEFT JOIN orders o ON o.id = p.order_id
    WHERE (${id}::text IS NULL OR p.id::text = ${id}::text)
      AND (${status}::text IS NULL OR p.status = ${status}::text)
      AND (${like}::text IS NULL OR p.item_title ILIKE ${like} OR p.provider_reference ILIKE ${like} OR o.reference ILIKE ${like} OR buyer.name ILIKE ${like} OR buyer.email ILIKE ${like} OR creator.name ILIKE ${like} OR creator.email ILIKE ${like})
    ORDER BY p.created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  return rows.map((row) => ({
    id: String(row.id),
    providerReference: String(row.provider_reference),
    orderReference: row.order_reference ? String(row.order_reference) : '',
    status: String(row.status),
    itemType: String(row.item_type),
    itemId: String(row.item_id),
    itemTitle: String(row.item_title),
    amount: Number(row.amount),
    currency: String(row.currency),
    platformFee: Number(row.platform_fee),
    creatorNet: Number(row.creator_net),
    providerFee: Number(row.payment_provider_fee ?? 0),
    platformNet: Number(row.platform_net ?? row.platform_fee ?? 0),
    provider: String(row.provider ?? 'demo'),
    methodLabel: String(row.method_label ?? ''),
    createdAt: new Date(String(row.created_at)).toISOString(),
    paidAt: row.paid_at ? new Date(String(row.paid_at)).toISOString() : null,
    buyer: {
      id: String(row.buyer_id),
      name: String(row.buyer_name),
      email: String(row.buyer_email),
    },
    creator: row.creator_id ? {
      id: String(row.creator_id),
      name: String(row.creator_name),
      email: String(row.creator_email),
    } : null,
  }));
}

export async function getAdminCommissions() {
  const sql = database();
  const [summary, byDay, byMonth, byCreator, byContent, byType] = await Promise.all([
    sql`
      SELECT
        COALESCE(SUM(pay.amount), 0) AS processed,
        COALESCE(SUM(pay.creator_net), 0) AS creator_net,
        COALESCE(SUM(pc.amount), 0) AS gross,
        COALESCE(SUM(payment_provider_fee), 0) AS provider_fees,
        COALESCE(SUM(platform_net), 0) AS net,
        COUNT(*)::int AS count
      FROM platform_commissions pc
      LEFT JOIN payments pay ON pay.id = pc.payment_id
      WHERE pay.status IS DISTINCT FROM 'refunded'
    `,
    sql`
      SELECT date_trunc('day', pc.created_at)::date AS period, COALESCE(SUM(pay.amount), 0) AS processed, COALESCE(SUM(pay.creator_net), 0) AS creator_net, COALESCE(SUM(pc.amount), 0) AS gross, COALESCE(SUM(pc.payment_provider_fee), 0) AS provider_fees, COALESCE(SUM(pc.platform_net), 0) AS net, COUNT(*)::int AS count
      FROM platform_commissions pc
      LEFT JOIN payments pay ON pay.id = pc.payment_id
      WHERE pay.status IS DISTINCT FROM 'refunded' AND pc.created_at >= now() - interval '30 days'
      GROUP BY 1
      ORDER BY 1 DESC
      LIMIT 30
    `,
    sql`
      SELECT date_trunc('month', pc.created_at)::date AS period, COALESCE(SUM(pay.amount), 0) AS processed, COALESCE(SUM(pay.creator_net), 0) AS creator_net, COALESCE(SUM(pc.amount), 0) AS gross, COALESCE(SUM(pc.payment_provider_fee), 0) AS provider_fees, COALESCE(SUM(pc.platform_net), 0) AS net, COUNT(*)::int AS count
      FROM platform_commissions pc
      LEFT JOIN payments pay ON pay.id = pc.payment_id
      WHERE pay.status IS DISTINCT FROM 'refunded'
      GROUP BY 1
      ORDER BY 1 DESC
      LIMIT 12
    `,
    sql`
      SELECT pc.creator_id, u.name AS creator_name, u.email AS creator_email, COALESCE(SUM(pay.amount), 0) AS processed, COALESCE(SUM(pay.creator_net), 0) AS creator_net, COALESCE(SUM(pc.amount), 0) AS gross, COALESCE(SUM(pc.payment_provider_fee), 0) AS provider_fees, COALESCE(SUM(pc.platform_net), 0) AS net, COUNT(*)::int AS count
      FROM platform_commissions pc
      JOIN users u ON u.id = pc.creator_id
      LEFT JOIN payments pay ON pay.id = pc.payment_id
      WHERE pay.status IS DISTINCT FROM 'refunded'
      GROUP BY pc.creator_id, u.name, u.email
      ORDER BY net DESC
      LIMIT 50
    `,
    sql`
      SELECT pc.content_type, pc.content_id, COALESCE(MAX(p.item_title), pc.content_id) AS title, COALESCE(SUM(p.amount), 0) AS processed, COALESCE(SUM(p.creator_net), 0) AS creator_net, COALESCE(SUM(pc.amount), 0) AS gross, COALESCE(SUM(pc.payment_provider_fee), 0) AS provider_fees, COALESCE(SUM(pc.platform_net), 0) AS net, COUNT(*)::int AS count
      FROM platform_commissions pc
      LEFT JOIN payments p ON p.id = pc.payment_id
      WHERE p.status IS DISTINCT FROM 'refunded'
      GROUP BY pc.content_type, pc.content_id
      ORDER BY net DESC
      LIMIT 50
    `,
    sql`
      SELECT pc.content_type, COALESCE(SUM(pay.amount), 0) AS processed, COALESCE(SUM(pay.creator_net), 0) AS creator_net, COALESCE(SUM(pc.amount), 0) AS gross, COALESCE(SUM(pc.payment_provider_fee), 0) AS provider_fees, COALESCE(SUM(pc.platform_net), 0) AS net, COUNT(*)::int AS count
      FROM platform_commissions pc
      LEFT JOIN payments pay ON pay.id = pc.payment_id
      WHERE pay.status IS DISTINCT FROM 'refunded'
      GROUP BY pc.content_type
      ORDER BY processed DESC
    `,
  ]);

  const totals = summary[0] ?? { processed: 0, creator_net: 0, gross: 0, provider_fees: 0, net: 0, count: 0 };
  const mapPeriod = (row: Record<string, unknown>) => ({
    period: new Date(String(row.period)).toISOString(),
    processed: Number(row.processed),
    creatorNet: Number(row.creator_net),
    gross: Number(row.gross),
    providerFees: Number(row.provider_fees),
    net: Number(row.net),
    count: Number(row.count),
  });

  return {
    summary: {
      processed: Number(totals.processed),
      creatorNet: Number(totals.creator_net),
      gross: Number(totals.gross),
      providerFees: Number(totals.provider_fees),
      net: Number(totals.net),
      count: Number(totals.count),
    },
    byDay: byDay.map(mapPeriod),
    byMonth: byMonth.map(mapPeriod),
    byCreator: byCreator.map((row) => ({
      creatorId: String(row.creator_id),
      creatorName: String(row.creator_name),
      creatorEmail: String(row.creator_email),
      processed: Number(row.processed),
      creatorNet: Number(row.creator_net),
      gross: Number(row.gross),
      providerFees: Number(row.provider_fees),
      net: Number(row.net),
      count: Number(row.count),
    })),
    byContent: byContent.map((row) => ({
      contentType: String(row.content_type),
      contentId: String(row.content_id),
      title: String(row.title),
      processed: Number(row.processed),
      creatorNet: Number(row.creator_net),
      gross: Number(row.gross),
      providerFees: Number(row.provider_fees),
      net: Number(row.net),
      count: Number(row.count),
    })),
    byType: byType.map((row) => ({
      contentType: String(row.content_type),
      processed: Number(row.processed),
      creatorNet: Number(row.creator_net),
      gross: Number(row.gross),
      providerFees: Number(row.provider_fees),
      net: Number(row.net),
      count: Number(row.count),
    })),
  };
}

export async function listAdminCreators(query: AdminListQuery = {}) {
  const { id, like, status, limit, offset } = listFilters(query);
  const rows = await database()`
    SELECT
      u.id,
      u.name,
      u.email,
      u.status,
      u.created_at,
      u.email_verified_at,
      cp.slug,
      cp.shop_name,
      cp.country,
      cp.bio,
      cp.verified_at,
      COALESCE(cw.available_balance, 0) AS available_balance,
      COALESCE(cw.pending_balance, 0) AS pending_balance,
      COALESCE(cw.pending_withdrawal_balance, 0) AS pending_withdrawal_balance,
      COALESCE(cw.debt_balance, 0) AS debt_balance,
      COALESCE(cw.total_earned, 0) AS total_earned,
      COALESCE(cw.total_withdrawn, 0) AS total_withdrawn,
      COALESCE((SELECT COUNT(*) FROM products p WHERE p.creator_id = u.id), 0)::int AS products_count,
      COALESCE((SELECT COUNT(*) FROM courses c WHERE c.creator_id = u.id), 0)::int AS courses_count,
      COALESCE((SELECT COUNT(*) FROM live_events le WHERE le.creator_id = u.id), 0)::int AS lives_count,
      COALESCE((SELECT COUNT(*) FROM live_replays lr WHERE lr.creator_id = u.id), 0)::int AS replays_count,
      COALESCE((SELECT COUNT(*) FROM payments pay WHERE pay.creator_id = u.id AND pay.status = 'succeeded'), 0)::int AS sales_count,
      COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.creator_id = u.id AND pay.status = 'succeeded'), 0) AS sales_volume
    FROM users u
    LEFT JOIN creator_profiles cp ON cp.user_id = u.id
    LEFT JOIN creator_wallets cw ON cw.creator_id = u.id
    WHERE u.role = 'creator'
      AND (${id}::text IS NULL OR u.id::text = ${id}::text)
      AND (${status}::text IS NULL OR u.status = ${status}::text OR (${status}::text = 'verified' AND cp.verified_at IS NOT NULL))
      AND (${like}::text IS NULL OR u.name ILIKE ${like} OR u.email ILIKE ${like} OR cp.shop_name ILIKE ${like} OR cp.slug ILIKE ${like})
    ORDER BY u.created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  return rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    status: String(row.status),
    createdAt: new Date(String(row.created_at)).toISOString(),
    emailVerified: Boolean(row.email_verified_at),
    shopName: row.shop_name ? String(row.shop_name) : '',
    slug: row.slug ? String(row.slug) : '',
    country: row.country ? String(row.country) : '',
    bio: row.bio ? String(row.bio) : '',
    verified: Boolean(row.verified_at),
    verifiedAt: row.verified_at ? new Date(String(row.verified_at)).toISOString() : null,
    walletAvailable: Number(row.available_balance),
    pendingBalance: Number(row.pending_balance),
    pendingWithdrawalBalance: Number(row.pending_withdrawal_balance),
    debtBalance: Number(row.debt_balance),
    maxWithdrawable: Math.max(0, Number(row.available_balance) - Number(row.debt_balance)),
    totalEarned: Number(row.total_earned),
    totalWithdrawn: Number(row.total_withdrawn),
    productsCount: Number(row.products_count),
    coursesCount: Number(row.courses_count),
    livesCount: Number(row.lives_count),
    replaysCount: Number(row.replays_count),
    salesCount: Number(row.sales_count),
    salesVolume: Number(row.sales_volume),
  }));
}

export async function getAdminCreatorDetail(creatorId: string) {
  if (!creatorId) throw new ApiError(400, 'CREATOR_REQUIRED', 'Créateur requis.');
  const creator = (await listAdminCreators({ id: creatorId }))[0];
  if (!creator) throw new ApiError(404, 'CREATOR_NOT_FOUND', 'Créateur introuvable.');

  const sql = database();
  const [products, courses, lives, replays, payments, withdrawals, reports, walletEntries, nextReleases, refundEntries, communities] = await Promise.all([
    sql`
      SELECT id, title, status, price, currency, created_at,
        COALESCE((SELECT COUNT(*) FROM payments pay WHERE pay.item_type = 'product' AND pay.item_id = products.id AND pay.status = 'succeeded'), 0)::int AS sales_count,
        COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.item_type = 'product' AND pay.item_id = products.id AND pay.status = 'succeeded'), 0) AS revenue
      FROM products
      WHERE creator_id = ${creatorId}
      ORDER BY created_at DESC
      LIMIT 50
    `,
    sql`
      SELECT id::text AS id, title, status, price, currency, created_at,
        COALESCE((SELECT COUNT(*) FROM payments pay WHERE pay.item_type = 'course' AND pay.item_id = courses.id::text AND pay.status = 'succeeded'), 0)::int AS sales_count,
        COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.item_type = 'course' AND pay.item_id = courses.id::text AND pay.status = 'succeeded'), 0) AS revenue
      FROM courses
      WHERE creator_id = ${creatorId}
      ORDER BY created_at DESC
      LIMIT 50
    `,
    sql`
      SELECT id::text AS id, title, status, price, currency, created_at,
        COALESCE((SELECT COUNT(*) FROM payments pay WHERE pay.item_type = 'live' AND pay.item_id = live_events.id::text AND pay.status = 'succeeded'), 0)::int AS sales_count,
        COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.item_type = 'live' AND pay.item_id = live_events.id::text AND pay.status = 'succeeded'), 0) AS revenue
      FROM live_events
      WHERE creator_id = ${creatorId}
      ORDER BY created_at DESC
      LIMIT 50
    `,
    sql`
      SELECT id::text AS id, title, status, price, currency, created_at
      FROM live_replays
      WHERE creator_id = ${creatorId}
      ORDER BY created_at DESC
      LIMIT 50
    `,
    sql`
      SELECT id, item_type, item_title, amount, creator_net, platform_fee, currency, status, paid_at, created_at
      FROM payments
      WHERE creator_id = ${creatorId}
      ORDER BY created_at DESC
      LIMIT 50
    `,
    sql`
      SELECT id, amount, currency, method, status, requested_at, approved_at, paid_at, rejected_at
      FROM withdrawals
      WHERE COALESCE(creator_id, user_id) = ${creatorId}
      ORDER BY requested_at DESC
      LIMIT 50
    `,
    sql`
      SELECT r.id, r.target_type, r.target_id, r.reason, r.status, r.created_at
      FROM content_reports r
      WHERE (r.target_type = 'product' AND EXISTS (SELECT 1 FROM products p WHERE p.id = r.target_id AND p.creator_id = ${creatorId}))
        OR (r.target_type = 'course' AND EXISTS (SELECT 1 FROM courses c WHERE c.id::text = r.target_id AND c.creator_id = ${creatorId}))
        OR (r.target_type = 'community_group' AND EXISTS (SELECT 1 FROM community_groups g WHERE g.id::text = r.target_id AND g.owner_id = ${creatorId}))
        OR (r.target_type = 'community_post' AND EXISTS (SELECT 1 FROM community_posts cp WHERE cp.id::text = r.target_id AND cp.author_id = ${creatorId}))
        OR (r.target_type = 'community_comment' AND EXISTS (SELECT 1 FROM community_comments cc WHERE cc.id::text = r.target_id AND cc.author_id = ${creatorId}))
        OR (r.target_type = 'lesson_question' AND EXISTS (SELECT 1 FROM lesson_questions lq WHERE lq.id::text = r.target_id AND lq.author_id = ${creatorId}))
        OR (r.target_type = 'lesson_answer' AND EXISTS (SELECT 1 FROM lesson_answers la WHERE la.id::text = r.target_id AND la.author_id = ${creatorId}))
        OR (r.target_type = 'direct_message' AND EXISTS (SELECT 1 FROM direct_messages dm WHERE dm.id::text = r.target_id AND dm.sender_id = ${creatorId}))
      ORDER BY r.created_at DESC
      LIMIT 50
    `,
    sql`
      SELECT kind, amount, currency, status, description, available_at, released_at, created_at
      FROM wallet_entries
      WHERE user_id = ${creatorId}
      ORDER BY created_at DESC
      LIMIT 50
    `,
    sql`
      SELECT we.id, we.amount, we.currency, we.available_at, p.item_title
      FROM wallet_entries we
      LEFT JOIN payments p ON p.id = we.payment_id
      WHERE we.user_id = ${creatorId}
        AND we.kind = 'sale_pending'
        AND we.status = 'pending'
      ORDER BY we.available_at ASC
      LIMIT 20
    `,
    sql`
      SELECT kind, amount, currency, description, created_at
      FROM wallet_entries
      WHERE user_id = ${creatorId}
        AND kind IN ('refund_reversal', 'refund_debit', 'debt_created', 'debt_repaid')
      ORDER BY created_at DESC
      LIMIT 30
    `,
    sql`
      SELECT g.id::text AS id, g.name, g.visibility, g.status, g.price, g.currency, g.created_at,
        (SELECT COUNT(*) FROM community_members m WHERE m.group_id = g.id)::int AS member_count,
        (SELECT COUNT(*) FROM community_posts p WHERE p.group_id = g.id)::int AS post_count,
        EXISTS (SELECT 1 FROM content_moderation cm WHERE cm.target_type = 'community_group' AND cm.target_id = g.id::text AND cm.status = 'restricted') AS restricted
      FROM community_groups g
      WHERE g.owner_id = ${creatorId}
      ORDER BY g.created_at DESC
      LIMIT 50
    `,
  ]);

  const mapContent = (row: Record<string, unknown>, type: string) => ({
    id: String(row.id),
    type,
    title: String(row.title),
    status: String(row.status),
    price: Number(row.price ?? 0),
    currency: String(row.currency ?? 'XOF'),
    createdAt: new Date(String(row.created_at)).toISOString(),
    salesCount: Number(row.sales_count ?? 0),
    revenue: Number(row.revenue ?? 0),
  });

  return {
    creator,
    contents: [
      ...products.map((row) => mapContent(row, 'product')),
      ...courses.map((row) => mapContent(row, 'course')),
      ...lives.map((row) => mapContent(row, 'live')),
      ...replays.map((row) => mapContent(row, 'replay')),
    ],
    payments: payments.map((row) => ({
      id: String(row.id),
      itemType: String(row.item_type),
      itemTitle: String(row.item_title),
      amount: Number(row.amount),
      creatorNet: Number(row.creator_net),
      platformFee: Number(row.platform_fee),
      currency: String(row.currency),
      status: String(row.status),
      createdAt: new Date(String(row.created_at)).toISOString(),
      paidAt: row.paid_at ? new Date(String(row.paid_at)).toISOString() : null,
    })),
    withdrawals: withdrawals.map((row) => ({
      id: String(row.id),
      amount: Number(row.amount),
      currency: String(row.currency),
      method: String(row.method),
      status: String(row.status),
      requestedAt: new Date(String(row.requested_at)).toISOString(),
      approvedAt: row.approved_at ? new Date(String(row.approved_at)).toISOString() : null,
      paidAt: row.paid_at ? new Date(String(row.paid_at)).toISOString() : null,
      rejectedAt: row.rejected_at ? new Date(String(row.rejected_at)).toISOString() : null,
    })),
    reports: reports.map((row) => ({
      id: String(row.id),
      targetType: String(row.target_type),
      targetId: String(row.target_id),
      reason: String(row.reason),
      status: String(row.status),
      createdAt: new Date(String(row.created_at)).toISOString(),
    })),
    activity: walletEntries.map((row) => ({
      kind: String(row.kind),
      amount: Number(row.amount),
      currency: String(row.currency),
      status: String(row.status),
      description: String(row.description ?? ''),
      createdAt: new Date(String(row.created_at)).toISOString(),
      availableAt: row.available_at ? new Date(String(row.available_at)).toISOString() : null,
      releasedAt: row.released_at ? new Date(String(row.released_at)).toISOString() : null,
    })),
    nextReleases: nextReleases.map((row) => ({
      id: String(row.id),
      amount: Number(row.amount),
      currency: String(row.currency),
      itemTitle: row.item_title ? String(row.item_title) : '',
      availableAt: new Date(String(row.available_at)).toISOString(),
    })),
    communities: communities.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      visibility: String(row.visibility),
      status: String(row.status),
      price: Number(row.price ?? 0),
      currency: String(row.currency ?? 'XOF'),
      memberCount: Number(row.member_count ?? 0),
      postCount: Number(row.post_count ?? 0),
      restricted: Boolean(row.restricted),
      createdAt: new Date(String(row.created_at)).toISOString(),
    })),
    refunds: refundEntries.map((row) => ({
      kind: String(row.kind),
      amount: Number(row.amount),
      currency: String(row.currency),
      description: String(row.description ?? ''),
      createdAt: new Date(String(row.created_at)).toISOString(),
    })),
  };
}

export async function listAdminUsers(query: AdminListQuery = {}) {
  const { id, like, status, limit, offset } = listFilters(query);
  const rows = await database()`
    SELECT
      u.id,
      u.name,
      u.email,
      u.role,
      u.status,
      u.created_at,
      u.email_verified_at,
      COALESCE((SELECT COUNT(*) FROM products p WHERE p.creator_id = u.id), 0)::int AS products_count,
      COALESCE((SELECT COUNT(*) FROM courses c WHERE c.creator_id = u.id), 0)::int AS courses_count,
      COALESCE((SELECT COUNT(*) FROM purchases pu WHERE pu.buyer_id = u.id), 0)::int AS purchases_count,
      COALESCE((SELECT COUNT(*) FROM payments pay WHERE pay.buyer_id = u.id AND pay.status = 'succeeded'), 0)::int AS payments_count,
      COALESCE((SELECT COUNT(*) FROM content_reports cr WHERE cr.reporter_id = u.id), 0)::int AS reports_made,
      COALESCE((
        SELECT COUNT(*)
        FROM content_reports cr
        LEFT JOIN products p ON cr.target_type = 'product' AND p.id = cr.target_id AND p.creator_id = u.id
        LEFT JOIN courses c ON cr.target_type = 'course' AND c.id::text = cr.target_id AND c.creator_id = u.id
        LEFT JOIN community_groups cg ON cr.target_type = 'community_group' AND cg.id::text = cr.target_id AND cg.owner_id = u.id
        LEFT JOIN community_posts cp ON cr.target_type = 'community_post' AND cp.id::text = cr.target_id AND cp.author_id = u.id
        LEFT JOIN community_comments cc ON cr.target_type = 'community_comment' AND cc.id::text = cr.target_id AND cc.author_id = u.id
        LEFT JOIN reviews rv ON cr.target_type = 'review' AND rv.id::text = cr.target_id AND rv.user_id = u.id
        LEFT JOIN lesson_questions lq ON cr.target_type = 'lesson_question' AND lq.id::text = cr.target_id AND lq.author_id = u.id
        LEFT JOIN lesson_answers la ON cr.target_type = 'lesson_answer' AND la.id::text = cr.target_id AND la.author_id = u.id
        LEFT JOIN direct_messages dm ON cr.target_type = 'direct_message' AND dm.id::text = cr.target_id AND dm.sender_id = u.id
        WHERE p.id IS NOT NULL OR c.id IS NOT NULL OR cg.id IS NOT NULL OR cp.id IS NOT NULL OR cc.id IS NOT NULL OR rv.id IS NOT NULL OR lq.id IS NOT NULL OR la.id IS NOT NULL OR dm.id IS NOT NULL
      ), 0)::int AS reports_received
    FROM users u
    WHERE u.status <> 'deleted'
      AND (${id}::text IS NULL OR u.id::text = ${id}::text)
      AND (${status}::text IS NULL OR u.status = ${status}::text)
      AND (${like}::text IS NULL OR u.name ILIKE ${like} OR u.email ILIKE ${like})
    ORDER BY u.created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  const admins = configuredAdminEmails();
  return rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    role: String(row.role),
    status: String(row.status),
    createdAt: new Date(String(row.created_at)).toISOString(),
    emailVerified: Boolean(row.email_verified_at),
    isAdmin: row.role === 'admin' || admins.includes(String(row.email).toLowerCase()),
    productsCount: Number(row.products_count),
    coursesCount: Number(row.courses_count),
    purchasesCount: Number(row.purchases_count),
    paymentsCount: Number(row.payments_count),
    reportsMade: Number(row.reports_made),
    reportsReceived: Number(row.reports_received),
  }));
}

export async function updateAdminUserStatus(input: { userId: string; action: UserAction; actor: AdminActor }) {
  if (!input.userId) throw new ApiError(400, 'USER_REQUIRED', 'Utilisateur requis.');
  if (!['suspend', 'reactivate'].includes(input.action)) throw new ApiError(400, 'INVALID_ACTION', 'Action utilisateur invalide.');
  if (input.userId === input.actor.id) throw new ApiError(400, 'CANNOT_MODERATE_SELF', 'Tu ne peux pas modifier ton propre compte admin.');

  const users = await database()`SELECT id, email, role FROM users WHERE id = ${input.userId} AND status <> 'deleted' LIMIT 1` as { id: string; email: string; role: string }[];
  const user = users[0];
  if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'Utilisateur introuvable.');
  if (user.role === 'admin' || configuredAdminEmails().includes(user.email.toLowerCase())) throw new ApiError(400, 'CANNOT_MODERATE_ADMIN', 'Un compte administrateur ne peut pas être suspendu ici.');

  await setAccountStatus(input.userId, input.action, input.actor);
  return (await listAdminUsers({ id: input.userId }))[0];
}

/** Une suspension ferme aussi toutes les sessions ouvertes du compte. */
async function setAccountStatus(userId: string, action: UserAction, actor: AdminActor) {
  const status = action === 'suspend' ? 'suspended' : 'active';
  const sql = database();
  await sql.transaction([
    sql`UPDATE users SET status = ${status}, updated_at = now() WHERE id = ${userId}`,
    sql`UPDATE auth_sessions SET revoked_at = now() WHERE user_id = ${userId} AND revoked_at IS NULL AND ${status} = 'suspended'`,
  ]);
  await recordAudit(actor, { action: action === 'suspend' ? 'user_suspended' : 'user_reactivated', entityType: 'user', entityId: userId });
}

export async function listAdminReports(query: AdminListQuery = {}) {
  const { id, like, status, limit, offset } = listFilters(query);
  const rows = await database()`
    SELECT
      r.id,
      r.target_type,
      r.target_id,
      r.reason,
      r.details,
      r.status,
      r.created_at,
      r.updated_at,
      reporter.id AS reporter_id,
      reporter.name AS reporter_name,
      reporter.email AS reporter_email,
      m.status AS moderation_status,
      COALESCE(m.report_count, 0)::int AS report_count,
      CASE
        WHEN r.target_type = 'product' THEN p.title
        WHEN r.target_type = 'course' THEN c.title
        WHEN r.target_type = 'community_group' THEN cg.name
        WHEN r.target_type = 'community_post' THEN left(cp.content, 80)
        WHEN r.target_type = 'community_comment' THEN left(cc.content, 80)
        WHEN r.target_type = 'review' THEN left(rv.comment, 80)
        WHEN r.target_type = 'lesson_question' THEN left(lq.content, 80)
        WHEN r.target_type = 'lesson_answer' THEN left(la.content, 80)
        WHEN r.target_type = 'direct_message' THEN left(dm.content, 80)
        ELSE r.target_id
      END AS target_title,
      COALESCE(owner_product.id, owner_course.id, owner_group.id, owner_post.id, owner_comment.id, owner_review.id, owner_question.id, owner_answer.id, owner_message.id) AS owner_id,
      COALESCE(owner_product.name, owner_course.name, owner_group.name, owner_post.name, owner_comment.name, owner_review.name, owner_question.name, owner_answer.name, owner_message.name) AS owner_name,
      COALESCE(owner_product.email, owner_course.email, owner_group.email, owner_post.email, owner_comment.email, owner_review.email, owner_question.email, owner_answer.email, owner_message.email) AS owner_email
    FROM content_reports r
    JOIN users reporter ON reporter.id = r.reporter_id
    LEFT JOIN content_moderation m ON m.target_type = r.target_type AND m.target_id = r.target_id
    LEFT JOIN products p ON r.target_type = 'product' AND p.id = r.target_id
    LEFT JOIN users owner_product ON owner_product.id = p.creator_id
    LEFT JOIN courses c ON r.target_type = 'course' AND c.id::text = r.target_id
    LEFT JOIN users owner_course ON owner_course.id = c.creator_id
    LEFT JOIN community_groups cg ON r.target_type = 'community_group' AND cg.id::text = r.target_id
    LEFT JOIN users owner_group ON owner_group.id = cg.owner_id
    LEFT JOIN community_posts cp ON r.target_type = 'community_post' AND cp.id::text = r.target_id
    LEFT JOIN users owner_post ON owner_post.id = cp.author_id
    LEFT JOIN community_comments cc ON r.target_type = 'community_comment' AND cc.id::text = r.target_id
    LEFT JOIN users owner_comment ON owner_comment.id = cc.author_id
    LEFT JOIN reviews rv ON r.target_type = 'review' AND rv.id::text = r.target_id
    LEFT JOIN users owner_review ON owner_review.id = rv.user_id
    LEFT JOIN lesson_questions lq ON r.target_type = 'lesson_question' AND lq.id::text = r.target_id
    LEFT JOIN users owner_question ON owner_question.id = lq.author_id
    LEFT JOIN lesson_answers la ON r.target_type = 'lesson_answer' AND la.id::text = r.target_id
    LEFT JOIN users owner_answer ON owner_answer.id = la.author_id
    LEFT JOIN direct_messages dm ON r.target_type = 'direct_message' AND dm.id::text = r.target_id
    LEFT JOIN users owner_message ON owner_message.id = dm.sender_id
    WHERE (${id}::text IS NULL OR r.id::text = ${id}::text)
      AND (${status}::text IS NULL OR r.status = ${status}::text)
      AND (${like}::text IS NULL OR r.target_id ILIKE ${like} OR r.details ILIKE ${like} OR reporter.name ILIKE ${like} OR reporter.email ILIKE ${like} OR p.title ILIKE ${like} OR c.title ILIKE ${like} OR cg.name ILIKE ${like})
    ORDER BY
      CASE r.status WHEN 'pending' THEN 0 WHEN 'reviewed' THEN 1 ELSE 2 END,
      r.created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  return rows.map((row) => ({
    id: String(row.id),
    targetType: String(row.target_type),
    targetId: String(row.target_id),
    targetTitle: row.target_title ? String(row.target_title) : String(row.target_id),
    reason: String(row.reason),
    details: String(row.details ?? ''),
    status: String(row.status),
    moderationStatus: String(row.moderation_status ?? 'clear'),
    reportCount: Number(row.report_count),
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
    reporter: {
      id: String(row.reporter_id),
      name: String(row.reporter_name),
      email: String(row.reporter_email),
    },
    owner: row.owner_id ? {
      id: String(row.owner_id),
      name: String(row.owner_name),
      email: String(row.owner_email),
    } : null,
  }));
}

export async function updateAdminReportStatus(input: { reportId: string; action: ReportAction; actor: AdminActor }) {
  if (!input.reportId) throw new ApiError(400, 'REPORT_REQUIRED', 'Signalement requis.');
  if (!['review', 'dismiss', 'action'].includes(input.action)) throw new ApiError(400, 'INVALID_ACTION', 'Action signalement invalide.');

  const status = input.action === 'review' ? 'reviewed' : input.action === 'dismiss' ? 'dismissed' : 'actioned';
  const rows = await database()`
    UPDATE content_reports
    SET status = ${status}, updated_at = now()
    WHERE id = ${input.reportId}
    RETURNING target_type, target_id
  ` as { target_type: string; target_id: string }[];
  const report = rows[0];
  if (!report) throw new ApiError(404, 'REPORT_NOT_FOUND', 'Signalement introuvable.');

  // Le contenu reste restreint tant qu’au moins un signalement a été sanctionné.
  await database()`
    INSERT INTO content_moderation (target_type, target_id, status, report_count)
    SELECT ${report.target_type}, ${report.target_id},
           CASE WHEN COUNT(*) FILTER (WHERE status = 'actioned') > 0 THEN 'restricted'
                WHEN COUNT(*) FILTER (WHERE status IN ('pending', 'reviewed')) > 0 THEN 'under_review'
                ELSE 'clear' END,
           COUNT(DISTINCT reporter_id) FILTER (WHERE status IN ('pending', 'reviewed'))::int
    FROM content_reports
    WHERE target_type = ${report.target_type} AND target_id = ${report.target_id}
    ON CONFLICT (target_type, target_id)
    DO UPDATE SET status = EXCLUDED.status, report_count = EXCLUDED.report_count, updated_at = now()
  `;
  await recordAudit(input.actor, { action: `report_${status}`, entityType: report.target_type, entityId: report.target_id, metadata: { reportId: input.reportId } });

  const updated = (await listAdminReports({ id: input.reportId }))[0];
  if (input.action === 'action' && updated?.owner) {
    await notifyUser(updated.owner.id, { title: 'Contenu retiré', body: `« ${updated.targetTitle} » n’est plus visible après vérification d’un signalement.`, category: 'system', route: '/notifications' });
  }
  return updated;
}

export async function updateCreatorAdminStatus(input: { creatorId: string; action: CreatorAction; actor: AdminActor }) {
  if (!input.creatorId) throw new ApiError(400, 'CREATOR_REQUIRED', 'Créateur requis.');
  if (!['verify', 'unverify', 'suspend', 'reactivate'].includes(input.action)) throw new ApiError(400, 'INVALID_ACTION', 'Action créateur invalide.');
  if (input.action === 'unverify') {
    const rows = await database()`
      UPDATE creator_profiles SET verified_at = NULL, updated_at = now()
      WHERE user_id = ${input.creatorId} AND verified_at IS NOT NULL
      RETURNING user_id
    `;
    if (rows.length) {
      await recordAudit(input.actor, { action: 'creator_unverified', entityType: 'user', entityId: input.creatorId });
      await notifyUser(input.creatorId, { title: 'Badge vérifié retiré', body: 'L’équipe Kreya a retiré le badge vérifié de ta boutique. Écris au support pour en savoir plus.', category: 'system', route: '/creator-shop' });
    }
    const creator = (await listAdminCreators({ id: input.creatorId }))[0];
    if (!creator) throw new ApiError(404, 'CREATOR_NOT_FOUND', 'Créateur introuvable.');
    return creator;
  }
  if (input.action === 'verify') {
    const rows = await database()`
      UPDATE creator_profiles
      SET verified_at = COALESCE(verified_at, now()), updated_at = now()
      WHERE user_id = ${input.creatorId}
      RETURNING user_id
    `;
    if (!rows.length) throw new ApiError(404, 'CREATOR_NOT_FOUND', 'Créateur introuvable.');
    await recordAudit(input.actor, { action: 'creator_verified', entityType: 'user', entityId: input.creatorId });
    await notifyUser(input.creatorId, { title: 'Profil vérifié', body: 'Ta boutique porte maintenant le badge vérifié.', category: 'system', route: '/creator-shop' });
    return (await listAdminCreators({ id: input.creatorId }))[0];
  }
  if (input.creatorId === input.actor.id) throw new ApiError(400, 'CANNOT_MODERATE_SELF', 'Tu ne peux pas modifier ton propre compte admin.');
  const rows = await database()`SELECT email FROM users WHERE id = ${input.creatorId} AND role = 'creator' AND status <> 'deleted'` as { email: string }[];
  if (!rows[0]) throw new ApiError(404, 'CREATOR_NOT_FOUND', 'Créateur introuvable.');
  if (configuredAdminEmails().includes(rows[0].email.toLowerCase())) throw new ApiError(400, 'CANNOT_MODERATE_ADMIN', 'Un compte administrateur ne peut pas être suspendu ici.');
  await setAccountStatus(input.creatorId, input.action, input.actor);
  return (await listAdminCreators({ id: input.creatorId }))[0];
}

export async function listAdminProducts(query: AdminListQuery = {}) {
  const { id, like, status, limit, offset } = listFilters(query);
  const rows = await database()`
    SELECT
      p.id,
      p.title,
      p.price,
      p.currency,
      p.status,
      p.created_at,
      p.updated_at,
      EXISTS (SELECT 1 FROM content_moderation m WHERE m.target_type = 'product' AND m.target_id = p.id AND m.status = 'restricted') AS restricted,
      u.id AS creator_id,
      u.name AS creator_name,
      u.email AS creator_email,
      COALESCE((SELECT COUNT(*) FROM payments pay WHERE pay.item_type = 'product' AND pay.item_id = p.id AND pay.status = 'succeeded'), 0)::int AS sales_count,
      COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.item_type = 'product' AND pay.item_id = p.id AND pay.status = 'succeeded'), 0) AS revenue
    FROM products p
    JOIN users u ON u.id = p.creator_id
    WHERE (${id}::text IS NULL OR p.id::text = ${id}::text)
      AND (${status}::text IS NULL OR p.status = ${status}::text)
      AND (${like}::text IS NULL OR p.title ILIKE ${like} OR u.name ILIKE ${like} OR u.email ILIKE ${like})
    ORDER BY p.created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  return rows.map((row) => ({
    id: String(row.id),
    title: String(row.title),
    price: Number(row.price),
    currency: String(row.currency),
    status: String(row.status),
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
    salesCount: Number(row.sales_count),
    revenue: Number(row.revenue),
    restricted: Boolean(row.restricted),
    creator: {
      id: String(row.creator_id),
      name: String(row.creator_name),
      email: String(row.creator_email),
    },
  }));
}

export async function listAdminCourses(query: AdminListQuery = {}) {
  const { id, like, status, limit, offset } = listFilters(query);
  const rows = await database()`
    SELECT
      c.id,
      c.title,
      c.price,
      c.currency,
      c.status,
      c.created_at,
      c.updated_at,
      EXISTS (SELECT 1 FROM content_moderation m WHERE m.target_type = 'course' AND m.target_id = c.id::text AND m.status = 'restricted') AS restricted,
      u.id AS creator_id,
      u.name AS creator_name,
      u.email AS creator_email,
      COALESCE((SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id = c.id), 0)::int AS enrollments_count,
      COALESCE((SELECT COUNT(*) FROM payments pay WHERE pay.item_type = 'course' AND pay.item_id = c.id::text AND pay.status = 'succeeded'), 0)::int AS sales_count,
      COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.item_type = 'course' AND pay.item_id = c.id::text AND pay.status = 'succeeded'), 0) AS revenue
    FROM courses c
    JOIN users u ON u.id = c.creator_id
    WHERE (${id}::text IS NULL OR c.id::text = ${id}::text)
      AND (${status}::text IS NULL OR c.status = ${status}::text)
      AND (${like}::text IS NULL OR c.title ILIKE ${like} OR u.name ILIKE ${like} OR u.email ILIKE ${like})
    ORDER BY c.created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  return rows.map((row) => ({
    id: String(row.id),
    title: String(row.title),
    price: Number(row.price),
    currency: String(row.currency),
    status: String(row.status),
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
    salesCount: Number(row.sales_count),
    enrollmentsCount: Number(row.enrollments_count),
    revenue: Number(row.revenue),
    restricted: Boolean(row.restricted),
    creator: {
      id: String(row.creator_id),
      name: String(row.creator_name),
      email: String(row.creator_email),
    },
  }));
}

export async function updateAdminContentStatus(input: { contentType: 'product' | 'course'; contentId: string; action: ContentAction; actor: AdminActor }) {
  if (!input.contentId) throw new ApiError(400, 'CONTENT_REQUIRED', 'Contenu requis.');
  if (!['publish', 'archive', 'reactivate'].includes(input.action)) throw new ApiError(400, 'INVALID_ACTION', 'Action contenu invalide.');
  const status = input.action === 'archive' ? 'archived' : 'published';
  const table = input.contentType === 'product' ? 'products' : 'courses';
  const idClause = input.contentType === 'product' ? 'id = $1' : 'id::text = $1';
  if (input.contentType === 'product' && status === 'published') {
    const current = await database().query('SELECT attachment FROM products WHERE id = $1 LIMIT 1', [input.contentId]) as { attachment: unknown }[];
    if (!current[0]) throw new ApiError(404, 'CONTENT_NOT_FOUND', 'Contenu introuvable.');
    if (!productHasPrivateFile(current[0].attachment)) throw new ApiError(400, 'PRODUCT_FILE_REQUIRED', 'Ajoute un PDF ou ZIP privé avant de publier ce produit.');
  }
  if (input.contentType === 'course' && status === 'published') {
    const lessons = await database().query('SELECT 1 FROM course_lessons l JOIN course_modules m ON m.id = l.module_id WHERE m.course_id::text = $1 LIMIT 1', [input.contentId]);
    if (!lessons.length) throw new ApiError(400, 'COURSE_EMPTY', 'Cette formation n’a aucune leçon : elle ne peut pas être publiée.');
  }
  const rows = await database().query(`UPDATE ${table} SET status = $2, updated_at = now() WHERE ${idClause} RETURNING id`, [input.contentId, status]);
  if (!rows.length) throw new ApiError(404, 'CONTENT_NOT_FOUND', 'Contenu introuvable.');
  await recordAudit(input.actor, { action: status === 'archived' ? 'content_archived' : 'content_published', entityType: input.contentType, entityId: input.contentId });
  const list = input.contentType === 'product' ? await listAdminProducts({ id: input.contentId }) : await listAdminCourses({ id: input.contentId });
  return list[0];
}

export async function updateWithdrawalStatus(input: { withdrawalId: string; action: WithdrawalAction; adminNote?: string; rejectionReason?: string; actor: AdminActor }) {
  if (!input.withdrawalId) throw new ApiError(400, 'WITHDRAWAL_REQUIRED', 'Retrait requis.');
  if (!['approve', 'reject', 'mark_paid'].includes(input.action)) throw new ApiError(400, 'INVALID_ACTION', 'Action retrait invalide.');
  if (input.action === 'reject' && (!input.rejectionReason || input.rejectionReason.trim().length < 3)) {
    throw new ApiError(400, 'REJECTION_REASON_REQUIRED', 'La raison du refus est requise.');
  }

  const sql = database();
  const withdrawalRows = await sql`
    SELECT
      w.id,
      w.amount,
      w.currency,
      w.status,
      COALESCE(w.creator_id, w.user_id) AS creator_id,
      COALESCE(w.wallet_id, cw.id) AS wallet_id,
      u.name AS creator_name,
      u.email AS creator_email
    FROM withdrawals w
    JOIN users u ON u.id = COALESCE(w.creator_id, w.user_id)
    LEFT JOIN creator_wallets cw ON cw.creator_id = COALESCE(w.creator_id, w.user_id)
    WHERE w.id = ${input.withdrawalId}
    LIMIT 1
  ` as { id: string; amount: string | number; currency: string; status: string; creator_id: string; wallet_id: string | null; creator_name: string; creator_email: string }[];
  const withdrawal = withdrawalRows[0];
  if (!withdrawal) throw new ApiError(404, 'WITHDRAWAL_NOT_FOUND', 'Demande de retrait introuvable.');
  if (!withdrawal.wallet_id) throw new ApiError(409, 'WALLET_NOT_FOUND', 'Wallet créateur introuvable pour ce retrait.');

  const amount = Number(withdrawal.amount);
  if (input.action === 'approve') {
    const rows = await sql`
      UPDATE withdrawals
      SET status = 'approved', approved_at = COALESCE(approved_at, now()), admin_note = ${input.adminNote?.trim() ?? null}, updated_at = now()
      WHERE id = ${input.withdrawalId}
        AND status = 'pending'
      RETURNING id
    `;
    if (!rows.length) throw new ApiError(409, 'INVALID_WITHDRAWAL_STATE', 'Seul un retrait en attente peut être approuvé.');
  }

  if (input.action === 'reject') {
    const rows = await sql`
      WITH target AS (
        SELECT id, amount, currency, COALESCE(creator_id, user_id) AS creator_id, COALESCE(wallet_id, ${withdrawal.wallet_id}::uuid) AS wallet_id
        FROM withdrawals
        WHERE id = ${input.withdrawalId}
          AND status IN ('pending', 'approved')
        FOR UPDATE
      ),
      wallet_update AS (
        UPDATE creator_wallets cw
        SET pending_withdrawal_balance = cw.pending_withdrawal_balance - target.amount,
            available_balance = cw.available_balance + target.amount,
            updated_at = now()
        FROM target
        WHERE cw.id = target.wallet_id
          AND cw.pending_withdrawal_balance >= target.amount
        RETURNING cw.id
      ),
      withdrawal_update AS (
        UPDATE withdrawals w
        SET status = 'rejected',
            rejected_at = COALESCE(rejected_at, now()),
            rejection_reason = ${input.rejectionReason?.trim() ?? ''},
            admin_note = ${input.adminNote?.trim() ?? null},
            updated_at = now()
        FROM target, wallet_update
        WHERE w.id = target.id
        RETURNING w.id, target.wallet_id, target.creator_id, target.amount, target.currency
      ),
      entry AS (
        INSERT INTO wallet_entries (wallet_id, user_id, withdrawal_id, kind, amount, currency, status, description)
        SELECT wallet_id, creator_id, id, 'withdrawal_rejected', amount, currency, 'completed', ${`Retrait refusé : ${input.rejectionReason?.trim() ?? ''}`}
        FROM withdrawal_update
        ON CONFLICT DO NOTHING
        RETURNING id
      )
      SELECT id FROM withdrawal_update
    `;
    if (!rows.length) throw new ApiError(409, 'INVALID_WITHDRAWAL_STATE', 'Ce retrait ne peut plus être rejeté ou le solde pending est incohérent.');
  }

  if (input.action === 'mark_paid') {
    const rows = await sql`
      WITH target AS (
        SELECT id, amount, currency, COALESCE(creator_id, user_id) AS creator_id, COALESCE(wallet_id, ${withdrawal.wallet_id}::uuid) AS wallet_id
        FROM withdrawals
        WHERE id = ${input.withdrawalId}
          AND status IN ('pending', 'approved')
        FOR UPDATE
      ),
      wallet_update AS (
        UPDATE creator_wallets cw
        SET pending_withdrawal_balance = cw.pending_withdrawal_balance - target.amount,
            total_withdrawn = cw.total_withdrawn + target.amount,
            updated_at = now()
        FROM target
        WHERE cw.id = target.wallet_id
          AND cw.pending_withdrawal_balance >= target.amount
        RETURNING cw.id
      ),
      withdrawal_update AS (
        UPDATE withdrawals w
        SET status = 'paid',
            approved_at = COALESCE(approved_at, now()),
            paid_at = COALESCE(paid_at, now()),
            admin_note = ${input.adminNote?.trim() ?? null},
            updated_at = now()
        FROM target, wallet_update
        WHERE w.id = target.id
        RETURNING w.id, target.wallet_id, target.creator_id, target.amount, target.currency
      ),
      entry AS (
        INSERT INTO wallet_entries (wallet_id, user_id, withdrawal_id, kind, amount, currency, status, description)
        SELECT wallet_id, creator_id, id, 'withdrawal_paid', -amount, currency, 'completed', 'Retrait payé'
        FROM withdrawal_update
        ON CONFLICT DO NOTHING
        RETURNING id
      )
      SELECT id FROM withdrawal_update
    `;
    if (!rows.length) throw new ApiError(409, 'INVALID_WITHDRAWAL_STATE', 'Ce retrait ne peut plus être marqué payé ou le solde pending est incohérent.');
  }

  const auditAction = input.action === 'approve' ? 'withdrawal_approved' : input.action === 'reject' ? 'withdrawal_rejected' : 'withdrawal_paid';
  await recordAudit(input.actor, {
    action: auditAction,
    entityType: 'withdrawal',
    entityId: input.withdrawalId,
    amountBefore: amount,
    amountAfter: input.action === 'approve' ? amount : 0,
    currency: withdrawal.currency,
    reason: (input.action === 'reject' ? input.rejectionReason?.trim() : input.adminNote?.trim()) || undefined,
    metadata: { creatorId: withdrawal.creator_id },
  });

  const emailStatus = input.action === 'approve' ? 'approved' : input.action === 'reject' ? 'rejected' : 'paid';
  await sendWithdrawalStatusEmail({
    creator: { name: withdrawal.creator_name, email: withdrawal.creator_email },
    money: { amount, currency: withdrawal.currency },
    status: emailStatus,
    reason: input.action === 'reject' ? input.rejectionReason?.trim() : undefined,
  });

  const label = { approved: 'approuvé', rejected: 'refusé', paid: 'payé' }[emailStatus];
  await notifyUser(withdrawal.creator_id, {
    title: `Retrait ${label}`,
    body: input.action === 'reject' ? `Motif : ${input.rejectionReason?.trim()}. Le montant est de retour dans ton solde.` : `Ta demande de ${amount} ${withdrawal.currency} est ${label === 'payé' ? 'payée' : 'approuvée'}.`,
    category: 'system',
    route: '/wallet',
  });

  return (await listAdminWithdrawals({ id: input.withdrawalId }))[0];
}

/** Affiche le numéro ou compte à créditer. Chaque consultation est tracée. */
export async function revealWithdrawalDestination(withdrawalId: string, actor: AdminActor) {
  const rows = await database()`SELECT destination_encrypted FROM withdrawals WHERE id = ${withdrawalId} LIMIT 1` as { destination_encrypted: string | null }[];
  if (!rows[0]) throw new ApiError(404, 'WITHDRAWAL_NOT_FOUND', 'Demande de retrait introuvable.');
  if (!rows[0].destination_encrypted) throw new ApiError(404, 'DESTINATION_NOT_FOUND', 'Aucune destination enregistrée pour ce retrait.');
  const destination = await decryptSensitive(rows[0].destination_encrypted);
  await recordAudit(actor, { action: 'withdrawal_destination_viewed', entityType: 'withdrawal', entityId: withdrawalId });
  return destination;
}

/** Retire l’accès et annule le gain créateur. Le virement vers l’acheteur se fait chez le prestataire. */
export async function refundAdminPayment(input: { paymentId: string; reason?: string; actor: AdminActor }) {
  const reason = input.reason?.trim() ?? '';
  if (reason.length < 3) throw new ApiError(400, 'REASON_REQUIRED', 'La raison du remboursement est requise.');
  const current = (await listAdminPayments({ id: input.paymentId }))[0];
  if (!current) throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Paiement introuvable.');
  if (current.status !== 'succeeded') throw new ApiError(409, 'PAYMENT_NOT_REFUNDABLE', 'Seul un paiement réussi peut être remboursé.');
  await paymentStore.refundPayment(current.providerReference);
  await recordAudit(input.actor, { action: 'payment_refunded', entityType: 'payment', entityId: current.id, amountBefore: current.amount, amountAfter: 0, currency: current.currency, reason });
  await notifyUser(current.buyer.id, { title: 'Achat remboursé', body: `« ${current.itemTitle} » a été remboursé et retiré de ta bibliothèque.`, category: 'system', route: '/transactions' });
  return (await listAdminPayments({ id: input.paymentId }))[0];
}
