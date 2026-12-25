# Runbook de Mise en Production & Procédure de Rollback — ProjetAgricole

> **Règle d'or (Gate G5)** : Aucun déploiement en production ne peut être exécuté automatiquement par un agent IA. La mise en production requiert une **validation humaine explicite (Gate G5)** après passage complet des Gates G1 à G4 et vérification de la CI sur `main`.

---

## 1. Pré-requis avant Mise en Production (Checklist Gate G5)

1. **CI verte sur `main`** :
   - `backend`: `npm --prefix backend ci`, `npm --prefix backend test`, `npm --prefix backend audit --audit-level=high` passés sans erreur.
   - `frontend`: `npm --prefix frontend ci`, `npm --prefix frontend run build`, `npm --prefix frontend audit --audit-level=high` passés sans erreur.
2. **Gestion des secrets** :
   - Le fichier `.env` sur l'hôte de production est provisionné depuis le gestionnaire de secrets (Vault / Secrets Manager).
   - `JWT_SECRET`, `POSTGRES_PASSWORD`, `MINIO_ACCESS_KEY` et `MINIO_SECRET_KEY` sont uniques, forts et jamais issus de `.env.example`.
   - `ENABLE_DEMO_SEED=false` en production.
3. **Sauvegarde pré-déploiement (obligatoire avant migration SQL)** :
   ```bash
   # Sauvegarde logique PostgreSQL horodatée
   TIMESTAMP=$(date +%Y%m%d_%H%M%S)
   docker compose exec -T postgres pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "backups/pg_${TIMESTAMP}.dump"
   ```
4. **Tagging des images N-1** (pour permettre un rollback instantané) :
   ```bash
   docker tag projetagricole-backend:latest projetagricole-backend:n-1
   docker tag projetagricole-frontend:latest projetagricole-frontend:n-1
   git rev-parse HEAD > .last_deployed_commit
   ```

---

## 2. Procédure de Déploiement (Post-approbation Gate G5)

```bash
# 1. Récupérer le code validé sur main
git fetch origin main
git checkout main
git pull --ff-only origin main

# 2. Construire les nouvelles images et démarrer la stack
docker compose build --pull
docker compose up -d postgres minio minio-init

# 3. Exécuter les migrations SQL idempotentes
docker compose run --rm backend npm run migrate

# 4. Démarrer backend & frontend
docker compose up -d backend frontend

# 5. Vérifier la santé des services (smoke tests)
docker compose ps
curl -sf http://localhost:${PORT:-3001}/api/health
curl -sfI http://localhost:8080/
```

---

## 3. Procédure de Rollback vers la Version N-1

Déclencher un rollback immédiatement si :
- `GET /api/health` retourne un statut HTTP `503` ou ne répond pas après `start_period` ;
- Un test de fumée critique (authentification, création signalement, commande boutique, proxy MinIO) échoue ;
- Une régression de sécurité ou de données est détectée.

### Option A — Rollback rapide via Images Docker N-1 (sans migration destructive)

```bash
# 1. Restaurer les tags Docker N-1
docker tag projetagricole-backend:n-1 projetagricole-backend:latest
docker tag projetagricole-frontend:n-1 projetagricole-frontend:latest

# 2. Redémarrer uniquement les conteneurs applicatifs sur les images N-1
docker compose up -d --no-build backend frontend

# 3. Vérifier le retour à la normale
docker compose ps
curl -sf http://localhost:${PORT:-3001}/api/health
```

### Option B — Rollback complet Git + Restauration Base de Données

Si le déploiement incluait une migration SQL incompatible avec la version N-1 :

```bash
# 1. Arrêter les services applicatifs pour éviter toute écriture concurrente
docker compose stop frontend backend

# 2. Revenir au commit N-1 enregistré
PREV_COMMIT=$(cat .last_deployed_commit)
git checkout "$PREV_COMMIT"

# 3. Restaurer le dump PostgreSQL pris avant le déploiement
docker compose exec -T postgres pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists < backups/pg_<TIMESTAMP>.dump

# 4. Reconstruire et redémarrer la version N-1
docker compose build backend frontend
docker compose up -d backend frontend

# 5. Valider la santé post-rollback
curl -sf http://localhost:${PORT:-3001}/api/health
curl -sfI http://localhost:8080/
```

---

## 4. Post-Incident

1. Conserver les logs des conteneurs défaillants avant purge :
   ```bash
   docker compose logs --since 1h backend frontend > "logs/incident_$(date +%Y%m%d_%H%M%S).log"
   ```
2. Ouvrir un ticket d'incident et corriger sur une branche `fix/*` avec test TDD de non-régression avant toute nouvelle demande de Gate G5.
