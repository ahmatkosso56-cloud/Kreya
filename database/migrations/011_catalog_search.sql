CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS products_search_title_idx ON products USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS products_search_description_idx ON products USING GIN (description gin_trgm_ops);
CREATE INDEX IF NOT EXISTS products_catalog_idx ON products(status, category, created_at DESC);

CREATE INDEX IF NOT EXISTS courses_search_title_idx ON courses USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS courses_search_description_idx ON courses USING GIN (description gin_trgm_ops);
CREATE INDEX IF NOT EXISTS courses_catalog_idx ON courses(status, created_at DESC);
