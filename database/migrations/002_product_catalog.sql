ALTER TABLE products ADD COLUMN IF NOT EXISTS is_free BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE products ADD COLUMN IF NOT EXISTS cover_url TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS attachment JSONB;
ALTER TABLE products ADD COLUMN IF NOT EXISTS product_type TEXT NOT NULL DEFAULT 'digital_download';

CREATE INDEX IF NOT EXISTS products_published_idx ON products(status, created_at DESC) WHERE status = 'published';
