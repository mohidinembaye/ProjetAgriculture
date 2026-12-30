-- Migration 006: Persistance de l'état du sol sur plans_irrigation (idempotente)
ALTER TABLE plans_irrigation ADD COLUMN IF NOT EXISTS etat_sol VARCHAR(20);
