-- Communautés premium : un accès payé une fois (comme les communautés payantes de Skool).
ALTER TABLE community_groups ADD COLUMN IF NOT EXISTS price INTEGER NOT NULL DEFAULT 0 CHECK (price >= 0 AND price <= 5000000);
ALTER TABLE community_groups ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'XOF';
-- Paiement qui a ouvert l'accès : un remboursement retire le membre.
ALTER TABLE community_members ADD COLUMN IF NOT EXISTS payment_id UUID REFERENCES payments(id) ON DELETE SET NULL;
