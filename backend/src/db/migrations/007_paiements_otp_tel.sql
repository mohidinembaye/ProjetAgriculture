-- Migration 007 : Paiements Mobile Money, Reçus agriculteurs, Auth téléphone + OTP + PIN

CREATE TABLE IF NOT EXISTS paiements_commandes (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    commande_id       UUID NOT NULL REFERENCES commandes(id) ON DELETE RESTRICT,
    fournisseur       VARCHAR(30) NOT NULL CHECK (fournisseur IN ('WAVE', 'ORANGE_MONEY', 'ESPECES')),
    montant           NUMERIC(14, 2) NOT NULL CHECK (montant > 0),
    reference_externe VARCHAR(120) UNIQUE,
    idempotency_key   VARCHAR(120) NOT NULL UNIQUE,
    statut            VARCHAR(30) NOT NULL DEFAULT 'INITIE'
                      CHECK (statut IN ('INITIE', 'EN_ATTENTE', 'SUCCES', 'ECHEC', 'REMBOURSE')),
    checkout_url      TEXT,
    webhook_payload   JSONB NOT NULL DEFAULT '{}'::jsonb,
    paid_at           TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_paiements_commandes_commande_id ON paiements_commandes(commande_id);

CREATE TABLE IF NOT EXISTS paiements_agriculteurs (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    numero_recu             VARCHAR(40) NOT NULL UNIQUE,
    signalement_id          UUID NOT NULL UNIQUE REFERENCES signalements(id) ON DELETE RESTRICT,
    agriculteur_id          UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    agent_collecteur_id     UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    quantite_collectee      NUMERIC(12, 2) NOT NULL CHECK (quantite_collectee > 0),
    unite                   VARCHAR(30) NOT NULL DEFAULT 'kg',
    prix_achat_unitaire     NUMERIC(12, 2) NOT NULL CHECK (prix_achat_unitaire >= 0),
    montant_brut            NUMERIC(14, 2) NOT NULL CHECK (montant_brut >= 0),
    taux_commission_pct     NUMERIC(5, 2) NOT NULL DEFAULT 8 CHECK (taux_commission_pct >= 0 AND taux_commission_pct <= 100),
    montant_commission      NUMERIC(14, 2) NOT NULL CHECK (montant_commission >= 0),
    montant_net_producteur  NUMERIC(14, 2) NOT NULL CHECK (montant_net_producteur >= 0),
    statut                  VARCHAR(20) NOT NULL DEFAULT 'A_DECAISSER' CHECK (statut IN ('A_DECAISSER', 'DECAISSE', 'PAYE')),
    mode_paiement           VARCHAR(30),
    reference_paiement      VARCHAR(120),
    decaisse_par            UUID REFERENCES users(id) ON DELETE SET NULL,
    decaisse_at             TIMESTAMPTZ,
    note_paiement           TEXT,
    paye_par                UUID REFERENCES users(id) ON DELETE SET NULL,
    paid_at                 TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_paiements_agri_agriculteur_id ON paiements_agriculteurs(agriculteur_id);
CREATE INDEX IF NOT EXISTS idx_paiements_agri_statut ON paiements_agriculteurs(statut);

-- Évolution users : support connexion téléphone (+221) + PIN + verrouillage brute-force
ALTER TABLE users
    ALTER COLUMN email DROP NOT NULL,
    ALTER COLUMN password_hash DROP NOT NULL,
    ADD COLUMN IF NOT EXISTS telephone VARCHAR(20),
    ADD COLUMN IF NOT EXISTS telephone_verifie BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS pin_hash TEXT,
    ADD COLUMN IF NOT EXISTS failed_login_attempts INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'users_telephone_key'
    ) THEN
        ALTER TABLE users ADD CONSTRAINT users_telephone_key UNIQUE (telephone);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_users_email_or_telephone'
    ) THEN
        ALTER TABLE users
            ADD CONSTRAINT chk_users_email_or_telephone
            CHECK (email IS NOT NULL OR telephone IS NOT NULL);
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS auth_otps (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    telephone   VARCHAR(20) NOT NULL,
    purpose     VARCHAR(40) NOT NULL,
    otp_hash    TEXT NOT NULL,
    attempts    INT NOT NULL DEFAULT 0,
    expires_at  TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_otps_tel_purpose ON auth_otps(telephone, purpose);

-- Seuil de commission de collecte par défaut (8%)
INSERT INTO config_seuils (cle, valeur_num, unite, description) VALUES
    ('commission_collecte_pct', 8, '%', 'Taux de commission prélevé à la collecte producteur')
ON CONFLICT (cle) DO NOTHING;
