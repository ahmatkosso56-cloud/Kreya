-- Codes promo des créateurs : une réduction en pourcentage, sur tous leurs contenus ou sur un seul.
CREATE TABLE IF NOT EXISTS promo_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code TEXT NOT NULL CHECK (code ~ '^[A-Z0-9-]{3,24}$'),
  percent_off INTEGER NOT NULL CHECK (percent_off BETWEEN 1 AND 90),
  content_type TEXT CHECK (content_type IN ('product', 'course')),
  content_id TEXT,
  max_uses INTEGER CHECK (max_uses > 0),
  expires_at TIMESTAMPTZ,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((content_type IS NULL) = (content_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS promo_codes_creator_code_idx ON promo_codes(creator_id, code);
CREATE INDEX IF NOT EXISTS payments_promo_idx ON payments ((metadata->>'promoId')) WHERE metadata ? 'promoId';

-- Suppression de compte : les données personnelles sont effacées, les écritures comptables restent.
ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
