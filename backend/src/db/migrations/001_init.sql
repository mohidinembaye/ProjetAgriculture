-- Migration 001 : Schéma initial PostgreSQL — ProjetAgricole

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           VARCHAR(255) NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    nom             VARCHAR(150) NOT NULL,
    role            VARCHAR(30) NOT NULL CHECK (role IN ('ADMIN', 'AGENT_TERRAIN', 'AGRICULTEUR')),
    region          VARCHAR(120),
    latitude        DOUBLE PRECISION CHECK (latitude BETWEEN -90 AND 90),
    longitude       DOUBLE PRECISION CHECK (longitude BETWEEN -180 AND 180),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS signalements (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id           UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    agent_id            UUID REFERENCES users(id) ON DELETE RESTRICT,
    titre               VARCHAR(180) NOT NULL,
    categorie           VARCHAR(80) NOT NULL,
    description         TEXT,
    quantite_estimee    NUMERIC(12, 2) NOT NULL CHECK (quantite_estimee > 0),
    quantite_collectee  NUMERIC(12, 2) CHECK (quantite_collectee > 0),
    unite               VARCHAR(30) NOT NULL DEFAULT 'kg',
    prix_souhaite       NUMERIC(12, 2) NOT NULL CHECK (prix_souhaite >= 0),
    region              VARCHAR(120) NOT NULL,
    latitude            DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude           DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    statut              VARCHAR(30) NOT NULL DEFAULT 'SIGNALE'
                        CHECK (statut IN ('SIGNALE', 'ASSIGNE', 'COLLECTE_STOCKEE', 'EN_VENTE', 'REJETE')),
    motif_rejet         TEXT,
    assigned_at         TIMESTAMPTZ,
    collected_at        TIMESTAMPTZ,
    published_at        TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_rejet_motif CHECK (statut <> 'REJETE' OR (motif_rejet IS NOT NULL AND length(trim(motif_rejet)) > 0))
);

CREATE TABLE IF NOT EXISTS signalement_images (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    signalement_id  UUID NOT NULL REFERENCES signalements(id) ON DELETE CASCADE,
    bucket          VARCHAR(63) NOT NULL,
    object_key      VARCHAR(255) NOT NULL,
    mime_type       VARCHAR(50) NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
    size_bytes      INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (bucket, object_key)
);

CREATE TABLE IF NOT EXISTS produits_boutique (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    signalement_id      UUID NOT NULL UNIQUE REFERENCES signalements(id) ON DELETE RESTRICT,
    agent_id            UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    titre               VARCHAR(180) NOT NULL,
    categorie           VARCHAR(80) NOT NULL,
    description         TEXT,
    region              VARCHAR(120) NOT NULL,
    unite               VARCHAR(30) NOT NULL DEFAULT 'kg',
    prix_unitaire       NUMERIC(12, 2) NOT NULL CHECK (prix_unitaire > 0),
    stock_disponible    NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (stock_disponible >= 0),
    seuil_alerte        NUMERIC(12, 2) NOT NULL DEFAULT 10 CHECK (seuil_alerte >= 0),
    est_en_vente        BOOLEAN NOT NULL DEFAULT FALSE,
    image_bucket        VARCHAR(63),
    image_object_key    VARCHAR(255),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_mouvements (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produit_id      UUID NOT NULL REFERENCES produits_boutique(id) ON DELETE RESTRICT,
    acteur_id       UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    type_mouvement  VARCHAR(20) NOT NULL CHECK (type_mouvement IN ('ENTREE', 'SORTIE', 'AJUSTEMENT', 'RETOUR')),
    quantite_delta  NUMERIC(12, 2) NOT NULL CHECK (quantite_delta <> 0),
    stock_avant     NUMERIC(12, 2) NOT NULL CHECK (stock_avant >= 0),
    stock_apres     NUMERIC(12, 2) NOT NULL CHECK (stock_apres >= 0),
    reference_type  VARCHAR(40) NOT NULL,
    reference_id    UUID,
    motif           TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS commandes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id       UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    statut          VARCHAR(30) NOT NULL DEFAULT 'CONFIRMEE' CHECK (statut IN ('CONFIRMEE', 'ANNULEE')),
    montant_total   NUMERIC(14, 2) NOT NULL CHECK (montant_total >= 0),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS commande_lignes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    commande_id     UUID NOT NULL REFERENCES commandes(id) ON DELETE CASCADE,
    produit_id      UUID NOT NULL REFERENCES produits_boutique(id) ON DELETE RESTRICT,
    quantite        NUMERIC(12, 2) NOT NULL CHECK (quantite > 0),
    prix_unitaire   NUMERIC(12, 2) NOT NULL CHECK (prix_unitaire > 0),
    sous_total      NUMERIC(14, 2) NOT NULL CHECK (sous_total > 0),
    UNIQUE (commande_id, produit_id)
);

CREATE TABLE IF NOT EXISTS predictions_rendement (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    culture             VARCHAR(80) NOT NULL,
    region              VARCHAR(120) NOT NULL,
    latitude            DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude           DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    superficie_ha       NUMERIC(10, 2) NOT NULL CHECK (superficie_ha > 0),
    rendement_estime_t  NUMERIC(12, 3) NOT NULL CHECK (rendement_estime_t >= 0),
    confiance_min_t     NUMERIC(12, 3) NOT NULL CHECK (confiance_min_t >= 0),
    confiance_max_t     NUMERIC(12, 3) NOT NULL CHECK (confiance_max_t >= confiance_min_t),
    meteo_snapshot      JSONB NOT NULL,
    facteurs            JSONB NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS diagnostics_maladies (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    culture             VARCHAR(80) NOT NULL,
    region              VARCHAR(120),
    latitude            DOUBLE PRECISION CHECK (latitude BETWEEN -90 AND 90),
    longitude           DOUBLE PRECISION CHECK (longitude BETWEEN -180 AND 180),
    image_bucket        VARCHAR(63) NOT NULL,
    image_object_key    VARCHAR(255) NOT NULL,
    maladie_detectee    VARCHAR(150) NOT NULL,
    score_confiance     NUMERIC(5, 4) NOT NULL CHECK (score_confiance BETWEEN 0 AND 1),
    recommandations     JSONB NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (image_bucket, image_object_key)
);

CREATE TABLE IF NOT EXISTS historique_prix (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    culture         VARCHAR(80) NOT NULL,
    marche          VARCHAR(120) NOT NULL,
    region          VARCHAR(120) NOT NULL,
    prix_kg         NUMERIC(10, 2) NOT NULL CHECK (prix_kg > 0),
    date_releve     DATE NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (culture, marche, date_releve)
);

CREATE TABLE IF NOT EXISTS plans_irrigation (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    culture             VARCHAR(80) NOT NULL,
    humidite_sol_pct    NUMERIC(5, 2) NOT NULL CHECK (humidite_sol_pct BETWEEN 0 AND 100),
    latitude            DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude           DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    volume_mm           NUMERIC(8, 2) NOT NULL CHECK (volume_mm >= 0),
    creneau_conseille   VARCHAR(100) NOT NULL,
    justification       TEXT NOT NULL,
    meteo_snapshot      JSONB NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS alertes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID REFERENCES users(id) ON DELETE CASCADE,
    type_alerte     VARCHAR(40) NOT NULL CHECK (type_alerte IN ('SECHERESSE', 'MALADIE_ZONE', 'METEO_DANGEREUSE', 'PRIX_FAVORABLE', 'STOCK_BAS')),
    severite        VARCHAR(20) NOT NULL CHECK (severite IN ('INFO', 'AVERTISSEMENT', 'HAUTE', 'CRITIQUE')),
    region          VARCHAR(120) NOT NULL,
    latitude        DOUBLE PRECISION CHECK (latitude BETWEEN -90 AND 90),
    longitude       DOUBLE PRECISION CHECK (longitude BETWEEN -180 AND 180),
    rayon_km        NUMERIC(8, 2) DEFAULT 20,
    titre           VARCHAR(180) NOT NULL,
    message         TEXT NOT NULL,
    metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
    est_lue         BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS config_seuils (
    cle             VARCHAR(80) PRIMARY KEY,
    valeur_num      NUMERIC(12, 3) NOT NULL,
    unite           VARCHAR(30) NOT NULL,
    description     TEXT NOT NULL,
    updated_by      UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id              BIGSERIAL PRIMARY KEY,
    acteur_id       UUID REFERENCES users(id) ON DELETE SET NULL,
    acteur_role     VARCHAR(30),
    action          VARCHAR(80) NOT NULL,
    entite_type     VARCHAR(60) NOT NULL,
    entite_id       VARCHAR(80),
    resultat        VARCHAR(20) NOT NULL CHECK (resultat IN ('SUCCES', 'ECHEC', 'REFUS')),
    ip_address      VARCHAR(64),
    details         JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION prevent_immutable_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Table % est immuable (append-only) : % interdit', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_immutable_mutation();

DROP TRIGGER IF EXISTS trg_stock_mouvements_immutable ON stock_mouvements;
CREATE TRIGGER trg_stock_mouvements_immutable
    BEFORE UPDATE OR DELETE ON stock_mouvements
    FOR EACH ROW EXECUTE FUNCTION prevent_immutable_mutation();

-- Valeurs par défaut Q06 pour config_seuils
INSERT INTO config_seuils (cle, valeur_num, unite, description) VALUES
    ('stock_bas_defaut', 10, 'unites', 'Seuil alerte stock bas par défaut'),
    ('secheresse_pluie_7j_mm', 5, 'mm', 'Seuil pluie cumulée 7j en dessous duquel alerte sécheresse'),
    ('secheresse_temp_max_c', 35, 'C', 'Seuil température maximale au-dessus duquel alerte sécheresse'),
    ('maladie_min_diagnostics', 3, 'cas', 'Nombre minimum de diagnostics similaires pour alerte épidémique'),
    ('maladie_rayon_km', 20, 'km', 'Rayon géographique pour alerte épidémique'),
    ('maladie_fenetre_jours', 7, 'jours', 'Fenêtre temporelle pour alerte épidémique')
ON CONFLICT (cle) DO NOTHING;
