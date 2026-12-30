-- Migration 004 : superficie_m2 sur plans_irrigation, suivi lecture alertes par utilisateur, index de performance

ALTER TABLE plans_irrigation
    ADD COLUMN IF NOT EXISTS superficie_m2 NUMERIC(12, 2) NOT NULL DEFAULT 1000;

CREATE TABLE IF NOT EXISTS alerte_lectures (
    alerte_id   UUID NOT NULL REFERENCES alertes(id) ON DELETE CASCADE,
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lue_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (alerte_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_users_email_lower
    ON users (LOWER(email));

CREATE INDEX IF NOT EXISTS idx_signalements_client_statut
    ON signalements (client_id, statut);

CREATE INDEX IF NOT EXISTS idx_produits_boutique_vente_cat_reg
    ON produits_boutique (est_en_vente, categorie, region);

CREATE INDEX IF NOT EXISTS idx_commandes_client_created
    ON commandes (client_id, created_at);

CREATE INDEX IF NOT EXISTS idx_stock_mouvements_produit_created
    ON stock_mouvements (produit_id, created_at);

CREATE INDEX IF NOT EXISTS idx_audit_logs_acteur_created
    ON audit_logs (acteur_id, created_at);
