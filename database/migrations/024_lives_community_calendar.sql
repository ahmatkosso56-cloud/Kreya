-- Lives : planification, inscriptions, lien de réunion, replay et rappels.

ALTER TABLE live_events ADD COLUMN IF NOT EXISTS duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes BETWEEN 15 AND 480);
-- Un live lié à une communauté n’est ouvert qu’à ses membres.
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS community_id UUID REFERENCES community_groups(id) ON DELETE SET NULL;
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS capacity INTEGER CHECK (capacity IS NULL OR capacity BETWEEN 1 AND 100000);
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS replay_url TEXT;
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ;
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS live_events_upcoming_idx ON live_events(status, starts_at);
CREATE INDEX IF NOT EXISTS live_events_community_idx ON live_events(community_id, starts_at);

CREATE TABLE IF NOT EXISTS live_registrations (
  live_id UUID NOT NULL REFERENCES live_events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payment_id UUID REFERENCES payments(id) ON DELETE SET NULL,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (live_id, user_id)
);
CREATE INDEX IF NOT EXISTS live_registrations_user_idx ON live_registrations(user_id, registered_at DESC);

-- Classement des communautés : les points sont calculés à partir des publications, commentaires et j’aime.
CREATE INDEX IF NOT EXISTS community_post_likes_created_idx ON community_post_likes(created_at);
CREATE INDEX IF NOT EXISTS community_posts_author_idx ON community_posts(group_id, author_id, created_at);
