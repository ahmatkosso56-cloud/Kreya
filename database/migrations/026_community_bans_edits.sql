-- Bannissements dans les communautés, et date de modification des messages.

CREATE TABLE IF NOT EXISTS community_bans (
  group_id UUID NOT NULL REFERENCES community_groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  banned_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);

-- Distinct de updated_at, qui change aussi quand on épingle.
ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ;
