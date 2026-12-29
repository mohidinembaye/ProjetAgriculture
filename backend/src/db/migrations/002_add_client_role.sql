-- Migration 002 : Ajout du rôle CLIENT sur la contrainte users.role

DO $$
BEGIN
  ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
  ALTER TABLE users
    ADD CONSTRAINT users_role_check
    CHECK (role IN ('ADMIN', 'AGENT_TERRAIN', 'AGRICULTEUR', 'CLIENT'));
END $$;
