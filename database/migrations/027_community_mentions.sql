-- Mentions « @Nom » dans les communautés : les membres cités dans un message ou un commentaire.
-- Le texte garde « @Nom » ; cette liste sert à mettre la mention en valeur et à prévenir la personne.
ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS mentions UUID[] NOT NULL DEFAULT '{}';
ALTER TABLE community_comments ADD COLUMN IF NOT EXISTS mentions UUID[] NOT NULL DEFAULT '{}';
