import { database } from '@/server/database';
import type { StoredPayment } from '@/server/payment-store';
import type { PurchasableType } from '@/types/payment';

const DAY_MS = 24 * 60 * 60 * 1000;

export const SETTLEMENT_DAYS_BY_CONTENT: Partial<Record<PurchasableType, number>> = {
  product: 7,
  course: 7,
  replay: 7,
};

export const DEFAULT_SETTLEMENT_DAYS = 7;
export const LIVE_SETTLEMENT_DAYS_AFTER_END = 3;

export function calculateFundsAvailableAt(contentType: PurchasableType, paidAt: string | Date, eventEndAt?: string | Date | null) {
  const base = contentType === 'live' && eventEndAt ? new Date(eventEndAt) : new Date(paidAt);
  const days = contentType === 'live'
    ? LIVE_SETTLEMENT_DAYS_AFTER_END
    : SETTLEMENT_DAYS_BY_CONTENT[contentType] ?? DEFAULT_SETTLEMENT_DAYS;
  return new Date(base.getTime() + days * DAY_MS);
}

export function settlementAvailableAtExpression(contentType: PurchasableType) {
  const days = contentType === 'live'
    ? LIVE_SETTLEMENT_DAYS_AFTER_END
    : SETTLEMENT_DAYS_BY_CONTENT[contentType] ?? DEFAULT_SETTLEMENT_DAYS;
  return `${days} days`;
}

export async function releaseEligibleCreatorFunds(options: { now?: Date; limit?: number; creatorId?: string } = {}) {
  const now = options.now ?? new Date();
  const limit = Math.max(1, Math.min(options.limit ?? 500, 1000));
  const rows = await database().query(
    `WITH eligible AS (
      SELECT we.id, we.wallet_id, we.user_id, we.payment_id, we.order_id, we.purchase_id,
             we.amount, we.currency, we.description
      FROM wallet_entries we
      JOIN payments p ON p.id = we.payment_id
      WHERE we.kind = 'sale_pending'
        AND we.status = 'pending'
        AND we.available_at <= $1
        AND p.status = 'succeeded'
        AND ($3::uuid IS NULL OR we.user_id = $3::uuid)
      ORDER BY we.available_at ASC, we.created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT $2
    ),
    marked AS (
      UPDATE wallet_entries we
      SET status = 'released', released_at = now()
      FROM eligible
      WHERE we.id = eligible.id
      RETURNING eligible.*
    ),
    totals AS (
      SELECT wallet_id, user_id, currency, SUM(amount)::bigint AS amount
      FROM marked
      GROUP BY wallet_id, user_id, currency
    ),
    wallet_before AS (
      SELECT cw.id, cw.creator_id, cw.available_balance, cw.pending_balance, cw.debt_balance,
             totals.amount, LEAST(cw.debt_balance, totals.amount)::bigint AS debt_repaid,
             GREATEST(totals.amount - cw.debt_balance, 0)::bigint AS released_to_available,
             totals.currency
      FROM creator_wallets cw
      JOIN totals ON totals.wallet_id = cw.id
      FOR UPDATE
    ),
    wallet_update AS (
      UPDATE creator_wallets cw
      SET pending_balance = GREATEST(0, cw.pending_balance - wallet_before.amount),
          debt_balance = GREATEST(0, cw.debt_balance - wallet_before.debt_repaid),
          available_balance = cw.available_balance + wallet_before.released_to_available,
          updated_at = now()
      FROM wallet_before
      WHERE cw.id = wallet_before.id
      RETURNING cw.id, cw.creator_id, cw.available_balance, cw.pending_balance, cw.debt_balance,
                wallet_before.available_balance AS available_before,
                wallet_before.pending_balance AS pending_before,
                wallet_before.debt_balance AS debt_before,
                wallet_before.amount,
                wallet_before.debt_repaid,
                wallet_before.released_to_available,
                wallet_before.currency
    ),
    sale_release_entries AS (
      INSERT INTO wallet_entries (wallet_id, user_id, payment_id, order_id, purchase_id, kind, amount, currency, status, description, available_at, released_at, metadata)
      SELECT wallet_id, user_id, payment_id, order_id, purchase_id, 'sale_released', amount, currency, 'completed',
             description, now(), now(), jsonb_build_object('sourceEntryId', id)
      FROM marked
      ON CONFLICT DO NOTHING
      RETURNING id
    ),
    debt_entries AS (
      INSERT INTO wallet_entries (wallet_id, user_id, kind, amount, currency, status, description, available_at, metadata)
      SELECT id, creator_id, 'debt_repaid', debt_repaid, currency, 'completed', 'Dette remboursée par libération de vente', now(),
             jsonb_build_object('releasedAmount', amount)
      FROM wallet_update
      WHERE debt_repaid > 0
      RETURNING id
    ),
    audits AS (
      INSERT INTO financial_audit_events (action, entity_type, entity_id, amount_before, amount_after, currency, reason, metadata)
      SELECT 'release_funds', 'creator_wallet', id::text, available_before, available_balance, currency, 'Libération automatique des fonds créateur',
             jsonb_build_object(
               'pendingBefore', pending_before,
               'pendingAfter', pending_balance,
               'debtBefore', debt_before,
               'debtAfter', debt_balance,
               'releasedAmount', amount,
               'debtRepaid', debt_repaid,
               'availableAdded', released_to_available
             )
      FROM wallet_update
      RETURNING id
    )
    SELECT COALESCE(COUNT(*), 0)::int AS released_count,
           COALESCE(SUM(amount), 0)::bigint AS released_amount,
           COALESCE(SUM(debt_repaid), 0)::bigint AS debt_repaid,
           COALESCE(SUM(released_to_available), 0)::bigint AS available_added
    FROM wallet_update`,
    [now.toISOString(), limit, options.creatorId ?? null],
  ) as { released_count: number; released_amount: string | number; debt_repaid: string | number; available_added: string | number }[];

  const row = rows[0] ?? { released_count: 0, released_amount: 0, debt_repaid: 0, available_added: 0 };
  return {
    releasedWallets: Number(row.released_count),
    releasedAmount: Number(row.released_amount),
    debtRepaid: Number(row.debt_repaid),
    availableAdded: Number(row.available_added),
  };
}

/** Requête à exécuter dans la même transaction que le remboursement du paiement. */
export function refundSettlementQuery(sql: ReturnType<typeof database>, payment: StoredPayment) {
  return sql.query(
    `WITH wallet AS (
      SELECT id, creator_id, available_balance, pending_balance, debt_balance, total_earned, currency
      FROM creator_wallets
      WHERE creator_id = $1
      FOR UPDATE
    ),
    pending_entry AS (
      SELECT id, wallet_id, amount, currency
      FROM wallet_entries
      WHERE payment_id = $2
        AND kind = 'sale_pending'
        AND status = 'pending'
      FOR UPDATE
    ),
    cancel_pending AS (
      UPDATE wallet_entries we
      SET status = 'cancelled', released_at = now(), metadata = we.metadata || jsonb_build_object('refundReference', $4::text)
      FROM pending_entry
      WHERE we.id = pending_entry.id
      RETURNING pending_entry.wallet_id, pending_entry.amount, pending_entry.currency
    ),
    pending_wallet_update AS (
      UPDATE creator_wallets cw
      SET pending_balance = GREATEST(0, cw.pending_balance - cancel_pending.amount),
          total_earned = GREATEST(0, cw.total_earned - cancel_pending.amount),
          updated_at = now()
      FROM cancel_pending
      WHERE cw.id = cancel_pending.wallet_id
      RETURNING cw.id, cw.creator_id, cancel_pending.amount, cancel_pending.currency
    ),
    pending_reversal AS (
      INSERT INTO wallet_entries (wallet_id, user_id, payment_id, order_id, kind, amount, currency, status, description, available_at, metadata)
      SELECT id, creator_id, $2, $3, 'refund_reversal', -amount, currency, 'completed', $5, now(),
             jsonb_build_object('stage', 'before_release')
      FROM pending_wallet_update
      ON CONFLICT DO NOTHING
      RETURNING id
    ),
    released_entry AS (
      SELECT we.wallet_id, we.amount, we.currency
      FROM wallet_entries we
      WHERE we.payment_id = $2
        AND (
          (we.kind = 'sale_pending' AND we.status = 'released')
          OR (we.kind = 'sale_credit' AND we.status = 'completed')
        )
        AND NOT EXISTS (
          SELECT 1 FROM wallet_entries existing
          WHERE existing.payment_id = $2
            AND existing.kind IN ('refund_debit', 'debt_created')
        )
      LIMIT 1
      FOR UPDATE
    ),
    released_calc AS (
      SELECT wallet.id, wallet.creator_id, wallet.available_balance, wallet.debt_balance, wallet.total_earned,
             released_entry.amount, released_entry.currency,
             LEAST(wallet.available_balance, released_entry.amount)::bigint AS available_debit,
             GREATEST(released_entry.amount - wallet.available_balance, 0)::bigint AS debt_created
      FROM wallet
      JOIN released_entry ON released_entry.wallet_id = wallet.id
    ),
    released_wallet_update AS (
      UPDATE creator_wallets cw
      SET available_balance = GREATEST(0, cw.available_balance - released_calc.available_debit),
          debt_balance = cw.debt_balance + released_calc.debt_created,
          total_earned = GREATEST(0, cw.total_earned - released_calc.amount),
          updated_at = now()
      FROM released_calc
      WHERE cw.id = released_calc.id
      RETURNING cw.id, cw.creator_id, cw.available_balance, cw.debt_balance,
                released_calc.available_balance AS available_before,
                released_calc.debt_balance AS debt_before,
                released_calc.amount,
                released_calc.available_debit,
                released_calc.debt_created,
                released_calc.currency
    ),
    released_debit AS (
      INSERT INTO wallet_entries (wallet_id, user_id, payment_id, order_id, kind, amount, currency, status, description, available_at, metadata)
      SELECT id, creator_id, $2, $3, 'refund_debit', -available_debit, currency, 'completed', $5, now(),
             jsonb_build_object('stage', 'after_release')
      FROM released_wallet_update
      WHERE available_debit > 0
      ON CONFLICT DO NOTHING
      RETURNING id
    ),
    debt_entry AS (
      INSERT INTO wallet_entries (wallet_id, user_id, payment_id, order_id, kind, amount, currency, status, description, available_at, metadata)
      SELECT id, creator_id, $2, $3, 'debt_created', debt_created, currency, 'completed', $5, now(),
             jsonb_build_object('stage', 'after_withdrawal_or_insufficient_available')
      FROM released_wallet_update
      WHERE debt_created > 0
      ON CONFLICT DO NOTHING
      RETURNING id
    ),
    audit_pending AS (
      INSERT INTO financial_audit_events (action, entity_type, entity_id, amount_before, amount_after, currency, reason, metadata)
      SELECT 'refund_reversal', 'payment', $2::text, amount, 0, currency, $5,
             jsonb_build_object('creatorId', creator_id, 'stage', 'before_release')
      FROM pending_wallet_update
      RETURNING id
    ),
    audit_released AS (
      INSERT INTO financial_audit_events (action, entity_type, entity_id, amount_before, amount_after, currency, reason, metadata)
      SELECT CASE WHEN debt_created > 0 THEN 'debt_created' ELSE 'refund_debit' END,
             'payment', $2::text, available_before, available_balance, currency, $5,
             jsonb_build_object('creatorId', creator_id, 'stage', 'after_release', 'debtCreated', debt_created, 'availableDebit', available_debit)
      FROM released_wallet_update
      RETURNING id
    )
    SELECT 1`,
    [
      payment.creatorId,
      payment.id,
      payment.orderId,
      payment.providerReference,
      `Remboursement : ${payment.itemTitle}`,
    ],
  );
}
