# ProjetAgricole — Plateforme Agritech & Boutique en Ligne

Plateforme agricole combinant une **chaîne d'approvisionnement traçable** (signalement client → collecte agent terrain → stock atomique PostgreSQL → boutique en ligne avec images MinIO) et une **suite d'aide à la décision IA/Agritech** (prédiction des rendements, détection des maladies par vision par ordinateur, prévision des prix de marché, optimisation de l'irrigation et alertes intelligentes géolocalisées).

---

## 1. Présentation du Projet

**ProjetAgricole** répond à deux enjeux complémentaires pour la productivité agricole et la souveraineté alimentaire :

1. **Volet 1 — Chaîne d'Approvisionnement, Stock & Boutique en Ligne** :
   - **Signalement produit** : un `AGRICULTEUR` (ou client) soumet un signalement géolocalisé avec photos stockées sur **MinIO** (`SIGNALE`).
   - **Intervention Agent Terrain** : un `AGENT_TERRAIN` prend en charge le signalement (`ASSIGNE`), collecte et valide la marchandise (`COLLECTE_STOCKEE`, avec création atomique d'une entrée de stock immuable dans **PostgreSQL**) ou rejette avec motif (`REJETE`), puis publie le produit en boutique (`EN_VENTE`).
   - **Stock atomique & Boutique** : les visiteurs (`VISITEUR`) consultent le catalogue public ; les utilisateurs authentifiés passent des commandes avec décrémentation atomique du stock (`SELECT ... FOR UPDATE`), calcul des prix exclusivement côté serveur et journalisation d'audit immuable.

2. **Volet 2 — 5 Modules IA & Aide à la Décision Agritech** :
   - **Prédiction des rendements (ML)** : estimation du rendement et intervalle de confiance selon la culture, la superficie et la géolocalisation croisées avec les données météo.
   - **Détection des maladies (Computer Vision)** : téléversement sécurisé d'une photo de plante vers MinIO, identification des maladies probables, score de confiance et recommandations phytosanitaires.
   - **Prédiction des prix (Séries temporelles)** : analyse des tendances de prix sur les marchés locaux et fenêtres de vente favorables.
   - **Optimisation de l'irrigation** : calcul des besoins en eau (`mm`) et créneau d'arrosage conseillé en croisant humidité du sol, type de culture et prévisions de pluie.
   - **Système d'alertes intelligentes géolocalisées** : détection et diffusion d'alertes (sécheresse, foyer de maladie, météo dangereuse, prix favorable, stock bas) avec ciblage par zone et lecture isolée (ABAC).

---

## 2. Architecture & Stack Technique

### Stack Imposée
- **Frontend** : React 19 + Vite 6 (`frontend/`)
- **Backend** : Node.js / Express 4 en **monolithe modulaire** (`backend/src/`)
- **Base de données** : PostgreSQL (transactions ACID, contraintes d'intégrité, triggers d'immuabilité `append-only`)
- **Stockage objet** : MinIO (API compatible S3, buckets dédiés `produits`, `diagnostics`, `signalements`, proxy backend RBAC/ABAC)
- **Météo externe** : Adaptateur Open-Meteo (sans clé obligatoire par défaut, support optionnel `WEATHER_API_KEY`, timeout `3000 ms`, cache TTL `30 min`, fallback déterministe)
- **Tests** : `node --test` (unitaires, intégration API, Crash Test E2E)

### Architecture Modulaire du Backend

```mermaid
flowchart LR
    Client["Frontend React (Vite)"] -->|HTTP/JSON + JWT| Routes["Express Routes (routes/)"]
    Routes --> MW["Middlewares (auth, rbac, upload, error)"]
    MW --> Services["Services Métier (services/)"]
    Services --> Store["Repositories PostgreSQL (store/)"]
    Services --> AI["Moteurs IA / ML / CV (ai/)"]
    Services --> Adapters["Adaptateurs Externes (adapters/)"]
    Store -->|SQL ACID| PG[("PostgreSQL")]
    Adapters -->|S3 API| MinIO[("MinIO")]
    Adapters -->|HTTPS + Cache 30m| Meteo["Open-Meteo API"]
```

Flux unidirectionnel strict : `routes/` → `middleware/` → `services/` → (`store/` | `adapters/` | `ai/`).

### Gouvernance AI Software Development Factory (Quality Gates G1 → G5)
- **G1** : Cadrage, règles métier, backlog Rolling Wave & ADRs validés.
- **G2 / G2b** : Spécifications Gherkin, modèle de menaces OWASP et architecture validés.
- **G3** : Implémentation TDD (`RED → GREEN → REFACTOR`) sur branches `feat/*`.
- **G4** : Qualification QA complète (`node --test`, Crash Test E2E, build frontend).
- **G5** : Validation humaine finale avant toute fusion sur `main` ou mise en production.

---

## 3. Règles Métier (`RM-01` à `RM-12`) & Sécurité OWASP

### Référentiel des Règles Métier

| ID | Règle Métier | Description |
| :--- | :--- | :--- |
| **RM-01** | **Secrets & Configuration** | Zéro secret, mot de passe, clé API météo ou `JWT_SECRET` en dur dans le code ou Git ; usage exclusif de `process.env`. |
| **RM-02** | **Authentification sécurisée** | Hachage `crypto.scrypt` + sel aléatoire 16 octets, vérification `crypto.timingSafeEqual`, JWT `HS256` ; `password` et `password_hash` jamais exposés. |
| **RM-03** | **RBAC / ABAC & Codes HTTP** | Séparation stricte `401` (non authentifié) / `403` (rôle ou propriété ABAC refusée) / `400` (validation) / `409` (conflit) / `405` (immuabilité). `VISITEUR` limité au catalogue public. |
| **RM-04** | **Logique métier serveur** | Calculs de stock, prix, montants de commande, validations RBAC/ABAC, transitions de statut, irrigation et rendements exécutés exclusivement côté serveur. |
| **RM-05** | **Upload & Stockage MinIO** | Validation serveur du type MIME (`image/jpeg`, `image/png`, `image/webp`) et des *magic bytes* (SVG interdit), taille max `5 Mo`, nommage UUID, proxy backend `X-Content-Type-Options: nosniff`. |
| **RM-06** | **Machine à états signalements** | Transitions contrôlées côté serveur : `SIGNALE` → `ASSIGNE` → `COLLECTE_STOCKEE` → `EN_VENTE` (ou `REJETE` avec motif obligatoire). Toute transition invalide retourne `409` ou `400`. |
| **RM-07** | **Stock atomique & immuable** | Table `stock_mouvements` *append-only* (trigger PostgreSQL) ; décrémentation atomique ACID lors des commandes (`409` si stock insuffisant) et alertes de seuil bas (défaut `10` unités). |
| **RM-08** | **Journal d'audit immuable** | Toutes les actions critiques sont tracées dans `audit_logs` (*append-only* protégé par trigger PostgreSQL, `DELETE`/`PUT`/`PATCH` rejetés en `405`). |
| **RM-09** | **Découplage IA/ML/CV** | Services `ai/` modulaires, déterministes et découplés, testables sans dépendance externe bloquante en CI. |
| **RM-10** | **Résilience API Météo** | Cache TTL `30 minutes`, timeout `3000 ms` et fallback déterministe en cas d'indisponibilité d'Open-Meteo. |
| **RM-11** | **Géolocalisation validée** | Validation serveur des latitudes (`[-90, 90]`), longitudes (`[-180, 180]`) et régions pour signalements, IA et alertes. |
| **RM-12** | **TDD & Architecture modulaire** | Séparation stricte `routes/` → `services/` → `store/` + `middleware/` ; couverture par tests positifs et négatifs (`node --test`). |

### Contrôles de Sécurité OWASP
- **A01 (Broken Access Control)** : ordre strict `405` → `401` → `403` → `400` → `409`, interdiction de l'auto-attribution `role: "ADMIN"` à l'inscription (`403`), isolation ABAC par `user_id` / `client_id`.
- **A02 / A05 (Secrets & Config)** : fail-fast au démarrage si `JWT_SECRET` est absent de `process.env`.
- **A04 (Race Conditions)** : verrouillage transactionnel PostgreSQL sur les commandes concurrentes empêchant tout stock négatif.
- **A07 (Auth)** : `scrypt` + `timingSafeEqual` + DTO `toPublicUser()` filtrant systématiquement `password_hash`.
- **A08 / A09 (Intégrité & Audit)** : triggers PostgreSQL `prevent_immutable_mutation()` sur `audit_logs` et `stock_mouvements`.

---

## 4. Variables d'Environnement

Configurer les variables suivantes dans `.env` (ou l'environnement système) avant de démarrer le backend :

| Variable | Obligatoire | Défaut | Description |
| :--- | :---: | :--- | :--- |
| `JWT_SECRET` | **Oui** | — | Secret de signature des jetons JWT (`HS256`). Provoque une erreur fatale si absent. |
| `JWT_EXPIRES_IN_SECONDS` | Non | `86400` | Durée de validité des jetons JWT en secondes. |
| `PORT` | Non | `3000` | Port d'écoute du serveur Express. |
| `NODE_ENV` | Non | `development` | Environnement d'exécution (`development`, `test`, `production`). |
| `DATABASE_URL` (ou `DB_URL`) | **Oui** (prod/dev) | `''` | Chaîne de connexion PostgreSQL (`postgresql://user:pass@host:5432/db`). |
| `MINIO_ENDPOINT` | Non | `localhost` | Hôte du serveur MinIO. |
| `MINIO_PORT` | Non | `9000` | Port du serveur MinIO. |
| `MINIO_USE_SSL` | Non | `false` | Active TLS vers MinIO (`true` / `false`). |
| `MINIO_ACCESS_KEY` | **Oui** (MinIO) | `''` | Clé d'accès MinIO. |
| `MINIO_SECRET_KEY` | **Oui** (MinIO) | `''` | Clé secrète MinIO. |
| `MINIO_BUCKET_PRODUITS` | Non | `produits` | Bucket MinIO pour les produits de la boutique. |
| `MINIO_BUCKET_DIAGNOSTICS` | Non | `diagnostics` | Bucket MinIO pour les photos de diagnostics plantes. |
| `MINIO_BUCKET_SIGNALEMENTS` | Non | `signalements` | Bucket MinIO pour les photos de signalements. |
| `WEATHER_API_KEY` | Non | `''` | Clé API météo optionnelle (Open-Meteo fonctionne sans clé par défaut). |
| `ENABLE_DEMO_SEED` | Non | `false` | Active le seed idempotent des comptes de démo (`true` / `false`). |
| `CORS_ORIGIN` | Non | `*` | Origine(s) autorisée(s) pour CORS (ex. `http://localhost:5173`). |

---

## 5. Instructions de Lancement

### Mode Développement Local

#### 1. Prérequis
- Node.js 20+ et npm
- PostgreSQL et MinIO démarrés localement (ou via conteneurs) avec les variables `.env` exportées

#### 2. Backend (`backend/`)
```bash
# Installation des dépendances
npm --prefix backend install

# Exécution des migrations SQL PostgreSQL
npm --prefix backend run migrate

# (Optionnel) Seed des données de démonstration (nécessite ENABLE_DEMO_SEED=true)
npm --prefix backend run seed

# Exécution de la suite complète de tests (unitaires, intégration, Crash Test E2E)
npm --prefix backend test

# Démarrage du serveur API (port 3000 par défaut)
npm --prefix backend start
```

#### 3. Frontend (`frontend/`)
```bash
# Installation des dépendances
npm --prefix frontend install

# Démarrage du serveur de développement Vite (http://localhost:5173)
npm --prefix frontend run dev

# Build de production
npm --prefix frontend run build
```

### Mode Docker Compose (Orchestration Complète via `.env`)

Lorsque `docker-compose.yml` et `.env` sont configurés pour l'environnement cible (services `postgres`, `minio`, `backend`, `frontend`) :

```bash
# Démarrer l'ensemble de l'écosystème en arrière-plan
docker compose --env-file .env up -d --build

# Appliquer les migrations PostgreSQL dans le conteneur backend
docker compose --env-file .env exec backend npm run migrate

# Vérifier l'état de santé de l'API, PostgreSQL et MinIO
curl -s http://localhost:3000/api/health

# Arrêter les services
docker compose --env-file .env down
```

---

## 6. Documentation Complète des Endpoints API

### Santé & Authentification (`/api/health`, `/api/auth/*`)

| Méthode | Endpoint | Accès / Rôles | Description | Codes HTTP |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | État de l'API, de PostgreSQL (`db`) et de MinIO (`minio`). | `200`, `503` |
| `POST` | `/api/auth/register` | Public (`ADMIN` interdit) | Inscription utilisateur (`AGRICULTEUR` ou `AGENT_TERRAIN`). | `201`, `400`, `403`, `409` |
| `POST` | `/api/auth/login` | Public | Connexion email + mot de passe, retourne `{ user, token }`. | `200`, `400`, `401` |
| `GET` | `/api/auth/me` | Authentifié | Profil de l'utilisateur courant (sans `password_hash`). | `200`, `401` |

### Images MinIO (`/api/images/*`)

| Méthode | Endpoint | Accès / Rôles | Description | Codes HTTP |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/images/upload` | Authentifié | Upload sécurisé `multipart/form-data` (JPEG/PNG/WEBP, max 5 Mo). | `201`, `400`, `401` |
| `GET` | `/api/images/:bucket/:key` | Public si `EN_VENTE`, sinon RBAC/ABAC | Proxy sécurisé des images MinIO (`nosniff`). | `200`, `401`, `403`, `404` |

### Signalements & Workflow Agent Terrain (`/api/signalements/*`)

| Méthode | Endpoint | Accès / Rôles | Description | Codes HTTP |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/signalements` | `AGRICULTEUR`, `ADMIN` | Création d'un signalement géolocalisé (statut forcé `SIGNALE`). | `201`, `400`, `401`, `403` |
| `GET` | `/api/signalements` | Authentifié (ABAC / Agent / Admin) | Liste des signalements (filtrée par propriétaire pour `AGRICULTEUR`). | `200`, `401` |
| `GET` | `/api/signalements/:id` | Authentifié (ABAC / Agent / Admin) | Détail d'un signalement. | `200`, `401`, `403`, `404` |
| `PATCH` | `/api/signalements/:id/assigner` | `AGENT_TERRAIN`, `ADMIN` | Prise en charge (`SIGNALE` → `ASSIGNE`). | `200`, `401`, `403`, `404`, `409` |
| `PATCH` | `/api/signalements/:id/collecter` | `AGENT_TERRAIN`, `ADMIN` | Collecte & entrée en stock (`ASSIGNE` → `COLLECTE_STOCKEE`). | `200`, `400`, `401`, `403`, `409` |
| `PATCH` | `/api/signalements/:id/rejeter` | `AGENT_TERRAIN`, `ADMIN` | Rejet avec motif obligatoire (`ASSIGNE` → `REJETE`). | `200`, `400`, `401`, `403`, `409` |
| `PATCH` | `/api/signalements/:id/publier` | `AGENT_TERRAIN`, `ADMIN` | Publication en boutique (`COLLECTE_STOCKEE` → `EN_VENTE`). | `200`, `400`, `401`, `403`, `409` |

### Gestion du Stock (`/api/stock/*`)

| Méthode | Endpoint | Accès / Rôles | Description | Codes HTTP |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/stock` | `AGENT_TERRAIN`, `ADMIN` | État des stocks des produits. | `200`, `401`, `403` |
| `GET` | `/api/stock/mouvements` | `AGENT_TERRAIN`, `ADMIN` | Historique immuable des mouvements (`?produit_id=`). | `200`, `401`, `403` |
| `GET` | `/api/stock/alertes-seuil` | `AGENT_TERRAIN`, `ADMIN` | Produits dont le stock est inférieur ou égal au seuil d'alerte. | `200`, `401`, `403` |
| `POST` | `/api/stock/ajustements` | `AGENT_TERRAIN`, `ADMIN` | Création d'un mouvement compensatoire (`AJUSTEMENT`). | `201`, `400`, `401`, `403`, `409` |
| `PUT` / `PATCH` / `DELETE` | `/api/stock/mouvements/:id` | Tous | Interdit : registre de stock immuable (*append-only*). | `405` |

### Boutique Publique & Commandes Atomiques (`/api/boutique/*`, `/api/commandes/*`)

| Méthode | Endpoint | Accès / Rôles | Description | Codes HTTP |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/boutique/produits` | Public (`VISITEUR`) | Catalogue des produits `EN_VENTE` (sans données personnelles). | `200` |
| `GET` | `/api/boutique/produits/:id` | Public (`VISITEUR`) | Détail d'un produit en vente. | `200`, `404` |
| `POST` | `/api/commandes` | Authentifié | Passage de commande avec décrémentation ACID du stock. | `201`, `400`, `401`, `409` |
| `GET` | `/api/commandes` | Authentifié (ABAC / Admin) | Liste des commandes de l'utilisateur (ou toutes pour `ADMIN`). | `200`, `401` |
| `GET` | `/api/commandes/:id` | Authentifié (ABAC / Admin) | Détail d'une commande. | `200`, `401`, `403`, `404` |
| `POST` | `/api/commandes/:id/annuler` | Authentifié (ABAC / Admin) | Annulation de commande avec mouvement compensatoire `RETOUR`. | `200`, `401`, `403`, `404`, `409` |

### Modules IA & Alertes Intelligentes (`/api/ia/*`, `/api/alertes/*`)

| Méthode | Endpoint | Accès / Rôles | Description | Codes HTTP |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/ia/rendements` | `AGRICULTEUR`, `ADMIN` | Estimation de rendement ML par culture, superficie et géolocalisation. | `201`, `400`, `401`, `403` |
| `GET` | `/api/ia/rendements` | `AGRICULTEUR`, `ADMIN` | Historique des prédictions de rendement (ABAC). | `200`, `401`, `403` |
| `GET` | `/api/ia/rendements/:id` | `AGRICULTEUR`, `ADMIN` | Détail d'une prédiction de rendement (ABAC). | `200`, `401`, `403`, `404` |
| `POST` | `/api/ia/maladies` | `AGRICULTEUR`, `ADMIN` | Diagnostic phytosanitaire Computer Vision à partir d'une image MinIO. | `201`, `400`, `401`, `403` |
| `GET` | `/api/ia/maladies` | `AGRICULTEUR`, `ADMIN` | Historique des diagnostics plantes (ABAC). | `200`, `401`, `403` |
| `GET` | `/api/ia/maladies/:id` | `AGRICULTEUR`, `ADMIN` | Détail d'un diagnostic plante (ABAC). | `200`, `401`, `403`, `404` |
| `POST` | `/api/ia/prix` | `AGRICULTEUR`, `AGENT_TERRAIN`, `ADMIN` | Prévision des prix de marché par séries temporelles. | `200`, `400`, `401`, `403` |
| `POST` | `/api/ia/irrigation` | `AGRICULTEUR`, `ADMIN` | Calcul des besoins en eau et créneau d'arrosage optimisé. | `200`, `400`, `401`, `403` |
| `GET` | `/api/ia/irrigation` | `AGRICULTEUR`, `ADMIN` | Historique des plans d'irrigation (ABAC). | `200`, `401`, `403` |
| `GET` | `/api/alertes` | Authentifié (ABAC) | Liste des alertes actives pertinentes pour l'utilisateur. | `200`, `401` |
| `PATCH` | `/api/alertes/:id/lire` | Authentifié (ABAC) | Marquer une alerte comme lue. | `200`, `401`, `403`, `404` |
| `POST` | `/api/alertes/evaluer` | `AGENT_TERRAIN`, `ADMIN` | Déclencher l'évaluation des risques géolocalisés sur une zone. | `200`, `400`, `401`, `403` |

### Administration (`/api/admin/*`)

| Méthode | Endpoint | Accès / Rôles | Description | Codes HTTP |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/users` | `ADMIN` | Liste des comptes utilisateurs (sans `password_hash`). | `200`, `401`, `403` |
| `PATCH` | `/api/admin/users/:id/role` | `ADMIN` | Modification du rôle d'un utilisateur. | `200`, `400`, `401`, `403`, `404` |
| `GET` | `/api/admin/audit` | `ADMIN` | Consultation du journal d'audit immuable. | `200`, `401`, `403` |
| `PUT` / `PATCH` / `DELETE` | `/api/admin/audit/:id` | Tous | Interdit : journal d'audit immuable (*append-only*). | `405` |
| `GET` | `/api/admin/seuils` | `ADMIN` | Lecture des seuils configurés (stock bas, sécheresse, maladies). | `200`, `401`, `403` |
| `PUT` | `/api/admin/seuils/:cle` | `ADMIN` | Mise à jour d'un seuil d'alerte (journalisée dans l'audit). | `200`, `400`, `401`, `403`, `404` |

---

## 7. Résultats QA & Qualification (Gate G4)

Extrait du rapport de qualification ([context-pack/05-rapport-qa.md](context-pack/05-rapport-qa.md)) sur la branche `feat/qualification` :

| Vérification | Résultat | Détails |
| :--- | :---: | :--- |
| **Suite Backend (`npm --prefix backend test`)** | **PASS (`71 / 71`)** | 71 tests réussis sur 12 suites, 0 échec, 0 ignoré (`3787.24 ms`). |
| **Crash Test E2E (`backend/tests/qa.e2e.test.js`)** | **PASS (`10 / 10`)** | `CT-01` à `CT-10` validés : parcours E2E complet, `401` sans token, blocage `ADMIN` à l'inscription (`403`), isolation ABAC (`403`), anti-falsification prix, concurrence stock (`2 x 201` + `3 x 409`), immuabilité `405`, rejet upload malveillant (`400`), zéro fuite `password_hash`, CORS & `/api/health`. |
| **Build Frontend (`npm --prefix frontend run build`)** | **PASS** | `1590` modules transformés en `4.28s` (`vite build`). |
| **Verdict Gate G4** | **GO (QUALIFIÉ)** | Validation humaine requise pour la Gate G4 avant toute fusion sur `main`. |
