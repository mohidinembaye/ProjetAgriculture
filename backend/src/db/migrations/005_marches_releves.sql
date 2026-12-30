-- Migration 005 : Colonnes d'audit et commentaire pour les relevés prix marchés (loumas)

ALTER TABLE historique_prix
    ADD COLUMN IF NOT EXISTS agent_id UUID REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS commentaire TEXT,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
