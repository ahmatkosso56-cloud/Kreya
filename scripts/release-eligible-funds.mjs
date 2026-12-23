import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL);
const limit = Math.max(1, Math.min(Number(process.argv[2]) || 500, 1000));

const rows = await sql`
  WITH eligible AS (
    SELECT we.id, we.wallet_id, we.user_id, we.payment_id, we.order_id, we.purchase_id,
           we.amount, we.currency, we.description
    FROM wallet_entries we
    JOIN payments p ON p.id = we.payment_id
    WHERE we.kind = 'sale_pending'
      AND we.status = 'pending'
      AND we.available_at <= now()
      AND p.status = 'succeeded'
    ORDER BY we.available_at ASC, we.created_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT ${limit}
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
  SELECT COALESCE(COUNT(*), 0)::int AS released_wallets,
         COALESCE(SUM(amount), 0)::bigint AS released_amount,
         COALESCE(SUM(debt_repaid), 0)::bigint AS debt_repaid,
         COALESCE(SUM(released_to_available), 0)::bigint AS available_added
  FROM wallet_update
`;

const result = rows[0] ?? { released_wallets: 0, released_amount: 0, debt_repaid: 0, available_added: 0 };
process.stdout.write(`Settlement release: ${JSON.stringify({
  releasedWallets: Number(result.released_wallets),
  releasedAmount: Number(result.released_amount),
  debtRepaid: Number(result.debt_repaid),
  availableAdded: Number(result.available_added),
})}\n`);
