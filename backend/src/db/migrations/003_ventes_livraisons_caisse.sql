-- Migration 003 : Enrichissement des commandes (livraisons, paiements, caisse)

ALTER TABLE commandes
  ADD COLUMN IF NOT EXISTS destinataire_nom VARCHAR(150),
  ADD COLUMN IF NOT EXISTS telephone VARCHAR(40),
  ADD COLUMN IF NOT EXISTS region VARCHAR(120),
  ADD COLUMN IF NOT EXISTS adresse_livraison TEXT,
  ADD COLUMN IF NOT EXISTS mode_paiement VARCHAR(30) NOT NULL DEFAULT 'LIVRAISON',
  ADD COLUMN IF NOT EXISTS statut_paiement VARCHAR(30) NOT NULL DEFAULT 'A_LA_LIVRAISON',
  ADD COLUMN IF NOT EXISTS livreur_id UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS motif_annulation TEXT,
  ADD COLUMN IF NOT EXISTS prepared_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS shipped_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ;

DO $$
BEGIN
  ALTER TABLE commandes DROP CONSTRAINT IF EXISTS commandes_statut_check;
  ALTER TABLE commandes
    ADD CONSTRAINT commandes_statut_check
    CHECK (statut IN ('CONFIRMEE', 'EN_PREPARATION', 'EXPEDIEE', 'LIVREE', 'RECEPTION_CONFIRMEE', 'ANNULEE'));

  ALTER TABLE commandes DROP CONSTRAINT IF EXISTS commandes_mode_paiement_check;
  ALTER TABLE commandes
    ADD CONSTRAINT commandes_mode_paiement_check
    CHECK (mode_paiement IN ('LIVRAISON', 'WAVE', 'ORANGE_MONEY'));

  ALTER TABLE commandes DROP CONSTRAINT IF EXISTS commandes_statut_paiement_check;
  ALTER TABLE commandes
    ADD CONSTRAINT commandes_statut_paiement_check
    CHECK (statut_paiement IN ('A_LA_LIVRAISON', 'EN_ATTENTE', 'PAYE', 'REMBOURSE'));
END $$;
