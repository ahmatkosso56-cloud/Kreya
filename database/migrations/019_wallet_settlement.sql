ALTER TABLE creator_wallets ADD COLUMN IF NOT EXISTS pending_balance BIGINT NOT NULL DEFAULT 0 CHECK (pending_balance >= 0);
ALTER TABLE creator_wallets ADD COLUMN IF NOT EXISTS debt_balance BIGINT NOT NULL DEFAULT 0 CHECK (debt_balance >= 0);

ALTER TABLE wallet_entries DROP CONSTRAINT IF EXISTS wallet_entries_kind_check;
ALTER TABLE wallet_entries ADD CONSTRAINT wallet_entries_kind_check CHECK (kind IN (
  'sale_pending',
  'sale_released',
  'sale_credit',
  'platform_fee',
  'refund_reversal',
  'refund_debit',
  'debt_created',
  'debt_repaid',
  'withdrawal_lock',
  'withdrawal_paid',
  'withdrawal_rejected',
  'withdrawal_debit',
  'refund',
  'adjustment',
  'admin_adjustment'
));

ALTER TABLE wallet_entries DROP CONSTRAINT IF EXISTS wallet_entries_status_check;
ALTER TABLE wallet_entries ADD CONSTRAINT wallet_entries_status_check CHECK (status IN ('pending', 'available', 'released', 'completed', 'cancelled'));
ALTER TABLE wallet_entries ADD COLUMN IF NOT EXISTS available_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE wallet_entries ADD COLUMN IF NOT EXISTS released_at TIMESTAMPTZ;
ALTER TABLE wallet_entries ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS wallet_entries_payment_kind_unique ON wallet_entries(payment_id, kind) WHERE payment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS wallet_entries_release_idx ON wallet_entries(status, available_at) WHERE kind = 'sale_pending';

CREATE TABLE IF NOT EXISTS financial_audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_role TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  amount_before BIGINT,
  amount_after BIGINT,
  currency TEXT,
  reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS financial_audit_events_entity_idx ON financial_audit_events(entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS financial_audit_events_actor_idx ON financial_audit_events(actor_user_id, created_at DESC);
