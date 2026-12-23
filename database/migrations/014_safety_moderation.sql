CREATE TABLE IF NOT EXISTS content_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('product', 'course', 'community_group', 'community_post', 'community_comment', 'review')),
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('scam', 'inappropriate', 'harassment', 'copyright', 'misinformation', 'other')),
  details TEXT NOT NULL DEFAULT '' CHECK (char_length(details) <= 1000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'dismissed', 'actioned')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS content_reports_pending_unique ON content_reports(reporter_id, target_type, target_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS content_reports_target_idx ON content_reports(target_type, target_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS content_moderation (
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'clear' CHECK (status IN ('clear', 'under_review', 'restricted')),
  report_count INTEGER NOT NULL DEFAULT 0 CHECK (report_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (target_type, target_id)
);

CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS user_blocks_blocked_idx ON user_blocks(blocked_id, created_at DESC);
