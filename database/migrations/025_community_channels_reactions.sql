-- Salons et réactions emoji dans les communautés.
-- Un message sans salon appartient au salon « général », qui existe toujours sans être stocké.

CREATE TABLE IF NOT EXISTS community_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES community_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 32),
  emoji TEXT NOT NULL DEFAULT '#' CHECK (char_length(emoji) BETWEEN 1 AND 8),
  -- Salon d’annonces : seuls le propriétaire et les modérateurs y publient.
  staff_only BOOLEAN NOT NULL DEFAULT false,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS community_channels_name_idx ON community_channels(group_id, lower(name));
CREATE INDEX IF NOT EXISTS community_channels_group_idx ON community_channels(group_id, position, created_at);

-- Supprimer un salon renvoie ses messages dans « général ».
ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS channel_id UUID REFERENCES community_channels(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS community_posts_channel_idx ON community_posts(channel_id, created_at DESC) WHERE channel_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS community_post_reactions (
  post_id UUID NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL CHECK (emoji IN ('👍', '😂', '🔥', '👏', '🙏', '🎉')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id, emoji)
);
CREATE INDEX IF NOT EXISTS community_post_reactions_user_idx ON community_post_reactions(user_id);
