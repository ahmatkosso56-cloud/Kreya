ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_item_type_check;
ALTER TABLE payments ADD CONSTRAINT payments_item_type_check CHECK (item_type IN ('product', 'course', 'live', 'replay', 'community', 'bundle'));
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_status_check;
ALTER TABLE payments ADD CONSTRAINT payments_status_check CHECK (status IN ('pending', 'processing', 'succeeded', 'failed', 'cancelled', 'expired', 'refunded'));

CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference TEXT NOT NULL UNIQUE,
  buyer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creator_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL CHECK (content_type IN ('product', 'course', 'live', 'replay', 'community', 'bundle')),
  content_id TEXT NOT NULL,
  content_title TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'cancelled', 'refunded')),
  payment_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS orders_buyer_id_idx ON orders(buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_creator_id_idx ON orders(creator_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_content_idx ON orders(content_type, content_id, created_at DESC);

ALTER TABLE payments ADD COLUMN IF NOT EXISTS order_id UUID REFERENCES orders(id) ON DELETE SET NULL;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS provider_payment_id TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS provider_checkout_url TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS payments_order_id_idx ON payments(order_id);

CREATE TABLE IF NOT EXISTS purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  payment_id UUID REFERENCES payments(id) ON DELETE SET NULL,
  buyer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creator_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL CHECK (content_type IN ('product', 'course', 'live', 'replay', 'community', 'bundle')),
  content_id TEXT NOT NULL,
  content_title TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (buyer_id, content_type, content_id)
);
CREATE INDEX IF NOT EXISTS purchases_creator_id_idx ON purchases(creator_id, created_at DESC);

CREATE TABLE IF NOT EXISTS access_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL CHECK (content_type IN ('product', 'course', 'live', 'replay', 'community', 'bundle')),
  content_id TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('purchase', 'free', 'admin', 'creator', 'invite', 'live_registration')),
  purchase_id UUID REFERENCES purchases(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, content_type, content_id)
);
CREATE INDEX IF NOT EXISTS access_grants_user_id_idx ON access_grants(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS access_grants_content_idx ON access_grants(content_type, content_id);

CREATE TABLE IF NOT EXISTS creator_wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  available_balance BIGINT NOT NULL DEFAULT 0 CHECK (available_balance >= 0),
  pending_withdrawal_balance BIGINT NOT NULL DEFAULT 0 CHECK (pending_withdrawal_balance >= 0),
  total_earned BIGINT NOT NULL DEFAULT 0 CHECK (total_earned >= 0),
  total_withdrawn BIGINT NOT NULL DEFAULT 0 CHECK (total_withdrawn >= 0),
  currency TEXT NOT NULL DEFAULT 'XOF',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO creator_wallets (creator_id, available_balance, total_earned, currency)
SELECT user_id, GREATEST(0, COALESCE(SUM(amount), 0)), GREATEST(0, COALESCE(SUM(amount), 0)), COALESCE(MAX(currency), 'XOF')
FROM wallet_entries
GROUP BY user_id
ON CONFLICT (creator_id) DO NOTHING;

ALTER TABLE wallet_entries DROP CONSTRAINT IF EXISTS wallet_entries_kind_check;
ALTER TABLE wallet_entries ADD CONSTRAINT wallet_entries_kind_check CHECK (kind IN ('sale_credit', 'platform_fee', 'withdrawal_lock', 'withdrawal_paid', 'withdrawal_rejected', 'withdrawal_debit', 'refund', 'refund_debit', 'adjustment'));
ALTER TABLE wallet_entries ADD COLUMN IF NOT EXISTS wallet_id UUID REFERENCES creator_wallets(id) ON DELETE SET NULL;
ALTER TABLE wallet_entries ADD COLUMN IF NOT EXISTS order_id UUID REFERENCES orders(id) ON DELETE SET NULL;
ALTER TABLE wallet_entries ADD COLUMN IF NOT EXISTS purchase_id UUID REFERENCES purchases(id) ON DELETE SET NULL;
ALTER TABLE wallet_entries ADD COLUMN IF NOT EXISTS withdrawal_id UUID REFERENCES withdrawals(id) ON DELETE SET NULL;
ALTER TABLE wallet_entries ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'cancelled'));
ALTER TABLE wallet_entries ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS wallet_entries_withdrawal_kind_unique ON wallet_entries(withdrawal_id, kind) WHERE withdrawal_id IS NOT NULL;
UPDATE wallet_entries SET wallet_id = creator_wallets.id FROM creator_wallets WHERE wallet_entries.wallet_id IS NULL AND creator_wallets.creator_id = wallet_entries.user_id;

CREATE TABLE IF NOT EXISTS platform_commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  payment_id UUID REFERENCES payments(id) ON DELETE SET NULL,
  creator_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  buyer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL CHECK (content_type IN ('product', 'course', 'live', 'replay', 'community', 'bundle')),
  content_id TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK (amount >= 0),
  rate NUMERIC(5,4) NOT NULL,
  payment_provider_fee BIGINT NOT NULL DEFAULT 0 CHECK (payment_provider_fee >= 0),
  platform_net BIGINT NOT NULL,
  currency TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS platform_commissions_creator_id_idx ON platform_commissions(creator_id, created_at DESC);
CREATE INDEX IF NOT EXISTS platform_commissions_content_idx ON platform_commissions(content_type, content_id);

ALTER TABLE withdrawals DROP CONSTRAINT IF EXISTS withdrawals_method_check;
ALTER TABLE withdrawals DROP CONSTRAINT IF EXISTS withdrawals_status_check;
ALTER TABLE withdrawals ADD CONSTRAINT withdrawals_method_check CHECK (method IN ('wave', 'orange_money', 'free_money', 'bank_transfer', 'other', 'mobile_money', 'bank', 'crypto'));
ALTER TABLE withdrawals ADD CONSTRAINT withdrawals_status_check CHECK (status IN ('pending', 'approved', 'rejected', 'paid', 'cancelled'));
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS creator_id UUID REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS wallet_id UUID REFERENCES creator_wallets(id) ON DELETE SET NULL;
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS admin_note TEXT;
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS requested_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ;
UPDATE withdrawals SET creator_id = user_id WHERE creator_id IS NULL;
UPDATE withdrawals SET requested_at = created_at WHERE requested_at IS NULL;
CREATE INDEX IF NOT EXISTS withdrawals_creator_id_idx ON withdrawals(creator_id, requested_at DESC);
