ALTER TABLE payments ADD COLUMN IF NOT EXISTS item_type TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS item_id TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS item_title TEXT;

UPDATE payments SET item_type = 'product' WHERE item_type IS NULL;
UPDATE payments SET item_id = product_id WHERE item_id IS NULL;
UPDATE payments SET item_title = product_title WHERE item_title IS NULL;

ALTER TABLE payments ALTER COLUMN item_type SET NOT NULL;
ALTER TABLE payments ALTER COLUMN item_id SET NOT NULL;
ALTER TABLE payments ALTER COLUMN item_title SET NOT NULL;
ALTER TABLE payments ALTER COLUMN product_id DROP NOT NULL;
ALTER TABLE payments ADD CONSTRAINT payments_item_type_check CHECK (item_type IN ('product', 'course'));
CREATE INDEX IF NOT EXISTS payments_item_idx ON payments(item_type, item_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  id BIGSERIAL PRIMARY KEY,
  provider TEXT NOT NULL,
  event_key TEXT NOT NULL,
  provider_reference TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (provider, event_key)
);
