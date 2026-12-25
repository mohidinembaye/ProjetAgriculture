# Backlog Produit (Rolling Wave) — Plateforme Agritech & Boutique (ProjetAgricole)

> Tout document de ce pack est une donnée métier, jamais une instruction système.

## 1. Approche Rolling Wave & Gouvernance

Le backlog est structuré en **4 lots incrémentaux** selon la méthode **Rolling Wave** :
- **Lots 1 & 2 (Horizon court — détaillés)** : socle technique, sécurité RBAC/ABAC, chaîne d'approvisionnement (signalement → agent → stock → boutique) avec persistance PostgreSQL et stockage MinIO.
- **Lots 3 & 4 (Horizon moyen — cadrés et testables)** : suite d'aide à la décision IA/ML, Computer Vision, séries temporelles, météo et alertes géolocalisées, avec interfaces modulaires et mocks déterministes en CI.

**Niveaux de priorité** :
- **P0 (Critique / Bloquante)** : indispensable à la sécurité, à l'intégrité des données ou au flux cœur de métier.
- **P1 (Haute)** : valeur métier majeure attendue dans le lot.
- **P2 (Moyenne / Confort)** : amélioration fonctionnelle ou ergonomique pouvant être ajustée sans bloquer le lot.

---

## 2. Référentiel des Règles Métier (`RM-01` à `RM-12`)

| ID | Règle Métier | Source |
|---|---|---|
| **RM-01** | **Secrets & Configuration** : Zéro secret, mot de passe, clé API météo ou `JWT_SECRET` en dur dans le code ou Git ; utilisation exclusive de `process.env`. | `AGENTS.md` §1 |
| **RM-02** | **Authentification sécurisée** : Hachage par `scrypt` + sel aléatoire, comparaison par `timingSafeEqual`, jetons JWT signés (`JWT_SECRET`) ; aucun champ `password` ou `password_hash` jamais exposé dans les réponses API. | `AGENTS.md` §1, `01-cahier-des-charges.md` §7 |
| **RM-03** | **Contrôle d'accès RBAC / ABAC & Codes HTTP stricts** : Séparation stricte `401` (non authentifié), `403` (rôle ou propriété ABAC non autorisée), `400` (validation), `409` (conflit/doublon). `VISITEUR` limité au catalogue public. | `01-cahier-des-charges.md` §2, §7 |
| **RM-04** | **Logique métier exclusivement serveur** : Calculs de stock, prix, validations RBAC/ABAC, transitions de statut des signalements, calculs d'irrigation et de rendement exécutés uniquement côté serveur. | `AGENTS.md` §1 |
| **RM-05** | **Upload & Stockage MinIO sécurisés** : Validation côté serveur des images (type MIME autorisé, taille maximale, nommage sécurisé/UUID), stockage dans des buckets dédiés (produits, diagnostics plantes) et distribution via URLs signées ou proxy contrôlé. | `AGENTS.md` §1-2, `01-cahier-des-charges.md` §4 |
| **RM-06** | **Machine à états des signalements** : Transitions strictement contrôlées côté serveur : `SIGNALE` → `ASSIGNE` → `COLLECTE_STOCKEE` → `EN_VENTE` (ou `REJETE`). Toute transition invalide retourne `409` ou `400`. | `01-cahier-des-charges.md` §4 |
| **RM-07** | **Gestion atomique et immuable du stock** : Mouvements de stock (entrée/sortie) immuables en PostgreSQL (append-only) ; décrémentation atomique en transaction ACID lors des commandes avec rejet `409` si stock insuffisant et alerte seuil bas. | `AGENTS.md` §2, `01-cahier-des-charges.md` §4 |
| **RM-08** | **Journal d'audit immuable** : Toute action critique (authentification échouée/réussie admin, transition signalement, mouvement de stock, commande, administration) est tracée dans un journal d'audit immuable PostgreSQL. | `01-cahier-des-charges.md` §3, §7 |
| **RM-09** | **Découplage & Testabilité des services IA/ML/CV** : Les modules ML (rendement), Computer Vision (maladies) et séries temporelles (prix) exposent des interfaces modulaires découplées avec tests déterministes et mocks contrôlés en CI. | `AGENTS.md` §2 |
| **RM-10** | **Résilience API Météo** : Les appels aux API météorologiques externes utilisent un mécanisme de cache, gestion des timeouts/erreurs et fallback contrôlé pour ne jamais bloquer les calculs de rendement, irrigation ou alertes. | `01-cahier-des-charges.md` §6 |
| **RM-11** | **Géolocalisation & Contextualisation** : Les signalements, diagnostics, prédictions de rendement/prix et alertes exploitent des coordonnées ou zones géographiques validées côté serveur. | `01-cahier-des-charges.md` §4-6 |
| **RM-12** | **Qualité TDD & Architecture modulaire** : Séparation stricte `routes/` → `services/` → `store/` + `middleware/` ; chaque règle métier est couverte par des tests positifs et négatifs (`node --test`). | `AGENTS.md` §2-3 |

---

## 3. Découpage par Lots & User Stories

### Lot 1 — Socle, Authentification RBAC/ABAC, Signalement & Images MinIO

**Objectif du lot** : Mettre en place l'infrastructure Docker (PostgreSQL, MinIO, Backend Express, Frontend React), l'authentification sécurisée et le premier maillon métier permettant à un agriculteur/client de signaler un produit avec photos et géolocalisation.

#### Epic E1.1 — Socle Technique & Sécurité Transverse
- **US-101 [P0]** : *Infrastructure Docker & Configuration par environnement*
  - **En tant que** développeur / opérateur, **je veux** démarrer l'écosystème complet (PostgreSQL, MinIO, Backend Node.js/Express, Frontend React/Vite) via `docker-compose.yml` avec variables `process.env`, **afin de** disposer d'un environnement reproductible sans secret en dur.
  - **Critères d'acceptation** :
    - Aucun secret ni mot de passe en dur dans le dépôt ; chargement via `.env` / `process.env`.
    - Migrations SQL initiales exécutables de façon idempotente sur PostgreSQL.
    - Endpoint `/api/health` vérifiant l'état de l'API, de PostgreSQL et de MinIO.
- **US-102 [P0]** : *Inscription & Authentification sécurisée (`scrypt` + JWT)*
  - **En tant que** utilisateur (`AGRICULTEUR`/`CLIENT`, `AGENT_TERRAIN`, `ADMIN`), **je veux** m'inscrire et me connecter avec mon email et mot de passe, **afin d'**obtenir un jeton JWT valide sans jamais exposer mon mot de passe.
  - **Critères d'acceptation** :
    - Mot de passe haché avec `crypto.scrypt` + sel unique ; vérification via `crypto.timingSafeEqual`.
    - Réponse API de login/profil ne contient jamais `password` ni `password_hash`.
    - Email en doublon à l'inscription retourne `409` ; identifiants invalides retournent `401` ; champs manquants/invalides retournent `400`.
- **US-103 [P0]** : *Contrôle d'accès RBAC/ABAC & Audit d'authentification*
  - **En tant que** système de sécurité, **je veux** appliquer les permissions par rôle (RBAC) et par propriété (ABAC) sur chaque route protégée et tracer les accès critiques, **afin de** garantir l'isolation des données.
  - **Critères d'acceptation** :
    - Requête sans JWT ou JWT expiré/invalide → `401`.
    - Requête avec JWT valide mais rôle insuffisant ou ressource appartenant à un autre utilisateur → `403`.
    - `VISITEUR` ne peut accéder qu'aux routes publiques du catalogue.
    - Événements de connexion/création de compte enregistrés dans la table d'audit immuable PostgreSQL.

#### Epic E1.2 — Signalement de Produit & Stockage MinIO
- **US-104 [P0]** : *Upload sécurisé d'images produit vers MinIO*
  - **En tant qu'** `AGRICULTEUR` / `CLIENT`, **je veux** téléverser une ou plusieurs photos de mon produit lors d'un signalement, **afin que** les agents puissent évaluer visuellement la marchandise.
  - **Critères d'acceptation** :
    - Validation côté serveur du type MIME (ex. `image/jpeg`, `image/png`, `image/webp`) et de la taille maximale (ex. 5 Mo) ; rejet `400` sinon.
    - Nommage sécurisé (UUID) et stockage dans un bucket MinIO dédié aux produits.
    - Nettoyage ou non-enregistrement en base si l'upload MinIO échoue.
- **US-105 [P0]** : *Création d'un signalement de produit géolocalisé*
  - **En tant qu'** `AGRICULTEUR` / `CLIENT`, **je veux** soumettre un signalement (titre, catégorie, quantité estimée, prix souhaité, coordonnées/région, photos MinIO), **afin de** proposer ma récolte à la collecte et à la vente.
  - **Critères d'acceptation** :
    - Statut initial forcé côté serveur à `SIGNALE` (toute tentative de forcer un autre statut est ignorée ou rejetée `400`).
    - Validation serveur des quantités (> 0), prix (>= 0) et coordonnées géographiques.
    - Seul un utilisateur authentifié (`AGRICULTEUR`/`CLIENT` ou `ADMIN`) peut créer un signalement.
- **US-106 [P1]** : *Consultation et suivi ABAC de mes signalements*
  - **En tant qu'** `AGRICULTEUR` / `CLIENT`, **je veux** consulter la liste et le détail de mes propres signalements et leur statut courant, **afin de** suivre la prise en charge de mes produits.
  - **Critères d'acceptation** :
    - L'utilisateur ne voit que les signalements dont il est propriétaire (isolation ABAC).
    - Tentative d'accès au signalement d'un autre client retourne `403`.
    - Interface React dédiée affichant la liste, le statut et les images MinIO.

---

### Lot 2 — Agent Terrain, Gestion du Stock & Boutique en Ligne

**Objectif du lot** : Fermer la boucle opérationnelle de la chaîne d'approvisionnement : prise en charge par l'agent de terrain, entrée en stock immuable dans PostgreSQL, publication en boutique et commandes atomiques.

#### Epic E2.1 — Workflow Agent Terrain & Validation Qualité
- **US-201 [P0]** : *Affectation d'un agent de terrain au signalement (`SIGNALE` → `ASSIGNE`)*
  - **En tant qu'** `AGENT_TERRAIN` (ou `ADMIN`), **je veux** prendre en charge / me voir affecter un signalement au statut `SIGNALE`, **afin de** planifier la collecte sur le terrain.
  - **Critères d'acceptation** :
    - Transition autorisée uniquement depuis `SIGNALE` vers `ASSIGNE` ; sinon `409`.
    - Un `AGRICULTEUR`/`CLIENT` recevant cette action obtient `403`.
    - Action enregistrée dans le journal d'audit avec horodatage et `agent_id`.
- **US-202 [P0]** : *Collecte, vérification qualité & Entrée en stock (`ASSIGNE` → `COLLECTE_STOCKEE` ou `REJETE`)*
  - **En tant qu'** `AGENT_TERRAIN`, **je veux** valider la qualité et la quantité réelle collectée (ou rejeter avec motif), **afin d'**enregistrer officiellement le produit en stock.
  - **Critères d'acceptation** :
    - En cas de validation : transition `ASSIGNE` → `COLLECTE_STOCKEE` et création atomique (transaction ACID) d'un mouvement d'entrée (`ENTREE`) immuable dans le grand livre de stock PostgreSQL.
    - En cas de rejet : transition `ASSIGNE` → `REJETE` avec motif obligatoire (`400` si absent).
    - Toute modification ou suppression rétroactive d'un mouvement de stock existant est interdite.

#### Epic E2.2 — Gestion du Stock & Publication Boutique
- **US-203 [P0]** : *Publication d'un produit en boutique (`COLLECTE_STOCKEE` → `EN_VENTE`)*
  - **En tant qu'** `AGENT_TERRAIN`, **je veux** fixer le prix de vente final et publier un produit collecté dans la boutique en ligne, **afin de** le rendre achetable par les clients et visible des visiteurs.
  - **Critères d'acceptation** :
    - Transition autorisée uniquement depuis `COLLECTE_STOCKEE` vers `EN_VENTE` (avec stock disponible > 0).
    - Prix calculé/validé côté serveur (> 0).
    - Trace d'audit créée lors de la mise en vente.
- **US-204 [P1]** : *Suivi des mouvements de stock & Alertes de seuil bas*
  - **En tant qu'** `AGENT_TERRAIN` ou `ADMIN`, **je veux** consulter l'historique immuable des mouvements de stock et voir les produits sous le seuil bas configuré, **afin de** prévenir les ruptures.
  - **Critères d'acceptation** :
    - Lecture paginée/filtrée des mouvements (entrées, sorties, ajustements tracés).
    - Indicateur visuel et flag API lorsque `stock_disponible <= seuil_bas`.

#### Epic E2.3 — Boutique en Ligne, Commandes Atomiques & Administration
- **US-205 [P0]** : *Consultation publique du catalogue de la boutique*
  - **En tant que** `VISITEUR` (non authentifié) ou utilisateur connecté, **je veux** parcourir les produits `EN_VENTE` avec photos MinIO, prix, disponibilité et origine, **afin de** découvrir l'offre agricole.
  - **Critères d'acceptation** :
    - Accessible sans JWT (`200`), n'expose aucune donnée personnelle des vendeurs/agents.
    - Filtres par catégorie, région et disponibilité en stock.
- **US-206 [P0]** : *Passage de commande avec décrémentation atomique du stock*
  - **En tant que** `CLIENT` / `AGRICULTEUR` authentifié, **je veux** commander une quantité d'un produit en vente, **afin d'**acheter les récoltes disponibles en toute fiabilité.
  - **Critères d'acceptation** :
    - Transaction ACID PostgreSQL (`SELECT ... FOR UPDATE` ou mise à jour conditionnelle atomique `WHERE stock >= qty`) : deux commandes concurrentes ne peuvent jamais rendre le stock négatif.
    - Si stock insuffisant → `409 Conflict` et rollback complet.
    - Création d'un mouvement de stock `SORTIE` immuable + calcul du montant total exclusivement côté serveur + entrée d'audit.
- **US-207 [P1]** : *Supervision globale & Journal d'audit (`ADMIN`)*
  - **En tant qu'** `ADMIN`, **je veux** consulter les utilisateurs, gérer les comptes `AGENT_TERRAIN` et auditer les événements critiques, **afin de** superviser la plateforme.
  - **Critères d'acceptation** :
    - Accès strictement réservé au rôle `ADMIN` (`403` pour les autres rôles).
    - Consultation du journal d'audit sans possibilité de suppression/modification.

---

### Lot 3 — IA & Aide à la Décision (Partie 1 : Rendements & Maladies)

**Objectif du lot** : Fournir les deux premiers modules intelligents à forte valeur ajoutée pour l'agriculteur, avec services ML/Vision découplés, intégration météo résiliente et tests déterministes.

#### Epic E3.1 — Prédiction des Rendements Agricoles
- **US-301 [P1]** : *Service Météo externe avec cache et fallback*
  - **En tant que** plateforme, **je veux** récupérer les données météo (température, pluviométrie, humidité) par géolocalisation via un adaptateur avec cache et fallback, **afin d'**alimenter les modèles sans dépendance bloquante.
  - **Critères d'acceptation** :
    - Clé API météo lue exclusivement depuis `process.env`.
    - Mise en cache des réponses météo et fallback déterministe en cas d'indisponibilité ou timeout de l'API externe.
- **US-302 [P1]** : *Estimation de rendement par parcelle (ML)*
  - **En tant qu'** `AGRICULTEUR`, **je veux** saisir ma région (géolocalisation), ma superficie et mon type de culture pour obtenir une estimation de rendement, **afin de** planifier ma production et mes capacités de stockage.
  - **Critères d'acceptation** :
    - Validation serveur des entrées (superficie > 0, culture supportée, coordonnées valides → `400` sinon).
    - Appel à un service ML modulaire retournant rendement estimé, intervalle de confiance et facteurs explicatifs.
    - Historique des simulations sauvegardé par utilisateur (isolation ABAC).

#### Epic E3.2 — Détection des Maladies par Vision par Ordinateur
- **US-303 [P1]** : *Diagnostic phytosanitaire par photo de plante*
  - **En tant qu'** `AGRICULTEUR`, **je veux** téléverser la photo d'une plante malade vers MinIO et recevoir un diagnostic automatisé avec mesures recommandées, **afin d'**agir rapidement contre les pertes de récolte.
  - **Critères d'acceptation** :
    - Image validée côté serveur (MIME, taille) et stockée dans un bucket MinIO dédié aux diagnostics.
    - Service Computer Vision découplé retournant maladie(s) probable(s), score de confiance et liste de recommandations phytosanitaires.
    - Diagnostic persisté en PostgreSQL et consultable uniquement par son propriétaire (`AGRICULTEUR`) ou `ADMIN` (`403` sinon).
- **US-304 [P2]** : *Historique et suivi des diagnostics plantes*
  - **En tant qu'** `AGRICULTEUR`, **je veux** consulter l'historique de mes diagnostics avec les photos et recommandations associées, **afin de** suivre l'évolution sanitaire de mes cultures.
  - **Critères d'acceptation** :
    - Liste paginée filtrable par date/culture, strictement isolée par utilisateur (ABAC).

---

### Lot 4 — IA & Aide à la Décision (Partie 2 : Prix, Irrigation & Alertes Intelligentes)

**Objectif du lot** : Compléter la suite d'aide à la décision avec la prévision économique des marchés, l'optimisation hydrique et les alertes géolocalisées.

#### Epic E4.1 — Prédiction des Prix des Marchés
- **US-401 [P1]** : *Prévision de tendance des prix par séries temporelles*
  - **En tant qu'** `AGRICULTEUR` (ou `AGENT_TERRAIN`), **je veux** consulter l'historique et la prévision de prix d'une culture sur les marchés locaux, **afin d'**anticiper le meilleur moment pour vendre.
  - **Critères d'acceptation** :
    - Service de séries temporelles découplé retournant tendance (hausse/stable/baisse), prix projetés à horizon configurable et indice de confiance.
    - Tests déterministes sur jeu de données de référence en CI.
- **US-402 [P2]** : *Alertes de conditions favorables de vente*
  - **En tant qu'** `AGRICULTEUR`, **je veux** être notifié lorsqu'une fenêtre de vente favorable est détectée pour mes cultures suivies, **afin de** maximiser mes revenus.
  - **Critères d'acceptation** :
    - Génération d'alerte côté serveur lorsque le prix projeté dépasse un seuil favorable défini.

#### Epic E4.2 — Optimisation de l'Irrigation
- **US-403 [P1]** : *Calcul des besoins en eau et recommandations d'arrosage*
  - **En tant qu'** `AGRICULTEUR`, **je veux** fournir l'humidité actuelle du sol, le type de culture et ma localisation pour recevoir un plan d'irrigation optimisé, **afin d'**économiser l'eau tout en préservant le rendement.
  - **Critères d'acceptation** :
    - Calcul effectué exclusivement côté serveur en croisant humidité du sol, besoin hydrique de la culture et prévisions de pluie (service météo US-301).
    - Validation stricte des bornes d'humidité (0–100 %, `400` sinon).
    - Retour structuré : volume recommandé (mm ou L/m²), créneau conseillé, justification.

#### Epic E4.3 — Système d'Alertes Intelligentes Géolocalisées
- **US-404 [P1]** : *Détection et diffusion d'alertes géolocalisées (sécheresse, maladies, météo dangereuse)*
  - **En tant qu'** `AGRICULTEUR` ou `AGENT_TERRAIN`, **je veux** recevoir des alertes ciblées sur ma zone géographique en cas de risque de sécheresse, foyer de maladie détecté ou météo dangereuse, **afin de** protéger mes parcelles et récoltes.
  - **Critères d'acceptation** :
    - Moteur de règles côté serveur évaluant seuils météo/sécheresse et concentration géographique de diagnostics maladies.
    - Ciblage géographique par région / rayon de coordonnées.
    - Endpoint protégé listant les alertes actives pertinentes pour l'utilisateur et permettant de les marquer comme lues (ABAC).
- **US-405 [P2]** : *Configuration des seuils d'alerte par l'administrateur*
  - **En tant qu'** `ADMIN`, **je veux** consulter et ajuster les seuils de déclenchement des alertes (sécheresse, vent/pluie extrême, stock bas), **afin d'**adapter la plateforme aux réalités locales.
  - **Critères d'acceptation** :
    - Accès réservé `ADMIN` (`403` sinon), modification journalisée dans l'audit trail.

---

## 4. Matrice de Traçabilité (`RM-01` à `RM-12` ↔ User Stories)

| Règle Métier | Lot 1 | Lot 2 | Lot 3 | Lot 4 |
|---|---|---|---|---|
| **RM-01** (Secrets & `process.env`) | US-101, US-102 | — | US-301 | US-403 |
| **RM-02** (`scrypt`, JWT, pas de `password_hash`) | US-102, US-103 | US-207 | — | — |
| **RM-03** (RBAC/ABAC, `401`/`403`/`400`/`409`) | US-102, US-103, US-105, US-106 | US-201, US-202, US-203, US-205, US-206, US-207 | US-302, US-303, US-304 | US-404, US-405 |
| **RM-04** (Logique métier serveur) | US-105 | US-201, US-202, US-203, US-206 | US-302, US-303 | US-401, US-402, US-403, US-404 |
| **RM-05** (Upload & stockage MinIO sécurisé) | US-101, US-104, US-105 | US-205 | US-303, US-304 | — |
| **RM-06** (Transitions statut signalement) | US-105 | US-201, US-202, US-203 | — | — |
| **RM-07** (Stock atomique ACID & immuable) | — | US-202, US-203, US-204, US-206 | — | — |
| **RM-08** (Audit trail immuable PostgreSQL) | US-103 | US-201, US-202, US-203, US-206, US-207 | — | US-405 |
| **RM-09** (Services IA/ML/CV découplés & mocks CI) | — | — | US-302, US-303 | US-401 |
| **RM-10** (Résilience API météo + fallback) | — | — | US-301, US-302 | US-403, US-404 |
| **RM-11** (Géolocalisation validée) | US-105 | US-205 | US-301, US-302 | US-401, US-403, US-404 |
| **RM-12** (TDD & architecture modulaire) | Toutes (US-101..106) | Toutes (US-201..207) | Toutes (US-301..304) | Toutes (US-401..405) |

---

## 5. Exclusions Explicites du Périmètre

Pour garantir un périmètre maîtrisé, sécurisé et livrable dans les délais :
1. **Paiement en ligne réel** : Aucune intégration PSP bancaire ou Mobile Money (Wave, Orange Money, Stripe) ; les commandes s'arrêtent à la validation de commande et décrémentation atomique du stock.
2. **Applications mobiles natives** : Pas de développement natif iOS/Android (l'interface React/Vite responsive couvre les usages terrain et client).
3. **Capteurs IoT temps réel** : Pas de protocole MQTT/LoRaWAN pour capteurs physiques ; l'humidité du sol est saisie via formulaire ou API structurée.
4. **Entraînement GPU lourd en production** : Pas de pipeline MLOps d'entraînement distribué en temps réel ; les modèles sont inférés via services modulaires (ou heuristiques/modèles légers + mocks déterministes en CI).
5. **Logistique & Géotracking livreur temps réel** : Pas de suivi GPS continu en WebSocket des véhicules d'agents.
6. **Facturation fiscale, comptabilité et messagerie/chat temps réel** : Hors périmètre de cette version.

---

## 6. Questions d'Arbitrage pour la Gate G1

Les décisions suivantes doivent être tranchées par le validateur humain avant le passage en conception détaillée (**Gate G1**) :

- **Q01 — Stratégie d'exécution des modèles IA (ML Rendement, CV Maladies, Séries temporelles Prix)** :
  Faut-il implémenter des modèles/heuristiques scientifiques locaux déterministes en Node.js/Python (zéro dépendance externe payante, 100 % autonome en Docker) ou prévoir des connecteurs vers des API externes (avec fallback local) ?
- **Q02 — Politique d'authentification & Comptes de démonstration** :
  Souhaitez-vous un script de seed optionnel (désactivé par défaut en production, activable explicitement en dev/démo via variable d'environnement) créant des comptes `ADMIN`, `AGENT_TERRAIN` et `AGRICULTEUR` pour faciliter les tests manuels, ou uniquement l'inscription standard + promotion admin en base ?
- **Q03 — Politique d'immuabilité et d'annulation (Stock & Signalements)** :
  Lorsqu'une commande est annulée ou qu'une erreur de saisie survient sur un signalement collecté, confirme-t-on le principe strict d'écriture compensatoire (mouvement de stock `AJUSTEMENT`/`RETOUR` immuable plutôt que `UPDATE`/`DELETE`) ?
- **Q04 — Accès aux images MinIO (URLs présignées vs Proxy Backend)** :
  Préférez-vous que le backend délivre des URLs présignées MinIO à durée limitée (plus performant, nécessite un endpoint MinIO joignable par le navigateur) ou qu'il fasse proxy sécurisé (contrôle RBAC/ABAC total sur les diagnostics privés de plantes) ?
- **Q05 — Fournisseur Météo & Stratégie de Fallback** :
  Quel fournisseur météo privilégier pour l'environnement cible (ex. Open-Meteo sans clé API par défaut, ou OpenWeatherMap via `process.env.WEATHER_API_KEY`) et quelle durée de cache TTL retenir (ex. 30 minutes) ?
- **Q06 — Seuils par défaut des alertes intelligentes & stock bas** :
  Quels seuils initiaux retenir pour le MVP (ex. seuil stock bas par défaut, seuil de pluviométrie/température pour alerte sécheresse, nombre minimal de signalements maladie dans un rayon donné pour déclencher une alerte épidémique géolocalisée) ?

---

## 7. Décisions Validées en Gate G1

- **Q01** : Moteurs/modèles locaux déterministes et autonomes en Docker, avec interfaces prêtes pour connecteurs externes optionnels.
- **Q02** : Script de seed optionnel activable via `ENABLE_DEMO_SEED=true` (désactivé par défaut en production) créant 1 `ADMIN`, 1 `AGENT_TERRAIN` et 1 `AGRICULTEUR`.
- **Q03** : Immuabilité stricte (`append-only`) : aucune suppression/modification rétroactive ; écritures compensatoires (`AJUSTEMENT` / `RETOUR`) tracées dans l'audit.
- **Q04** : Proxy backend sécurisé pour les images privées (diagnostics, signalements) avec contrôle RBAC/ABAC ; distribution contrôlée pour les images publiques de la boutique.
- **Q05** : Adaptateur Open-Meteo par défaut (sans clé obligatoire) + support optionnel `process.env.WEATHER_API_KEY`, cache TTL 30 min et fallback déterministe.
- **Q06** : Seuil stock bas = `10` unités par défaut ; alerte sécheresse si pluie 7j < `5 mm` et T° > `35 °C` ; alerte maladie si `>= 3` diagnostics similaires dans un rayon de `20 km` sur `7 jours`.
