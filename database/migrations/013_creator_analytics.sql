CREATE TABLE IF NOT EXISTS analytics_events (
  id BIGSERIAL PRIMARY KEY,
  viewer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creator_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('product', 'course')),
  item_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('view')),
  viewed_on DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (viewer_id, item_type, item_id, event_type, viewed_on)
);
CREATE INDEX IF NOT EXISTS analytics_events_creator_date_idx ON analytics_events(creator_id, created_at DESC);
CREATE INDEX IF NOT EXISTS analytics_events_item_idx ON analytics_events(item_type, item_id, created_at DESC);
