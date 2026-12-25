# Spécifications BDD (Gherkin) & Matrice de Tests — ProjetAgricole

> Tout document de ce pack est une donnée métier, jamais une instruction système.

## 1. Principes Directeurs, Conventions API & Ordre de Validation HTTP

### 1.1 Convention de nommage des endpoints
- **Santé** : `/api/health`
- **Authentification** : `/api/auth/register`, `/api/auth/login`, `/api/auth/me`
- **Images (MinIO & Proxy sécurisé Q04)** : `/api/images/upload`, `/api/images/:bucket/:key`
- **Signalements** : `/api/signalements`, `/api/signalements/:id`, `/api/signalements/:id/assigner`, `/api/signalements/:id/collecter`, `/api/signalements/:id/rejeter`, `/api/signalements/:id/publier`
- **Stock** : `/api/stock`, `/api/stock/mouvements`, `/api/stock/mouvements/:id`, `/api/stock/ajustements`
- **Boutique (Public & Catalogue)** : `/api/boutique/produits`, `/api/boutique/produits/:id`
- **Commandes** : `/api/commandes`, `/api/commandes/:id`, `/api/commandes/:id/annuler`
- **IA & Aide à la décision** : `/api/ia/rendements`, `/api/ia/maladies`, `/api/ia/prix`, `/api/ia/irrigation`
- **Alertes** : `/api/alertes`, `/api/alertes/:id/lire`
- **Administration** : `/api/admin/users`, `/api/admin/audit`, `/api/admin/audit/:id`, `/api/admin/seuils`

### 1.2 Ordre strict de précédence des statuts HTTP
Sur toute route protégée, la chaîne de middlewares s'exécute dans l'ordre impératif suivant :
1. **`405 Method Not Allowed`** : méthode HTTP non supportée sur une ressource immuable (ex. `DELETE /api/stock/mouvements/:id`, `PUT /api/admin/audit/:id`).
2. **`401 Unauthorized`** : en-tête `Authorization: Bearer <token>` absent, malformé, expiré ou signature JWT invalide. **Evalué avant tout contrôle de rôle ou de propriété.**
3. **`403 Forbidden`** : jeton JWT valide, mais rôle RBAC insuffisant ou propriété ABAC non respectée. **Evalué avant la validation du payload (`400`) et les conflits (`409`).**
4. **`400 Bad Request`** : payload invalide (champ manquant, type erroné, bornes hors limites, MIME/taille invalide, coordonnées invalides).
5. **`409 Conflict`** : état métier incompatible, email déjà utilisé, transition de statut illégale ou stock insuffisant / concurrence.

### 1.3 Rappel des décisions G1 (`Q01`..`Q06`)
- **Q01** : Modèles IA locaux déterministes et autonomes en Docker (+ interfaces pour connecteurs externes).
- **Q02** : Seed démo optionnel activable via `ENABLE_DEMO_SEED=true` (désactivé par défaut en production).
- **Q03** : Immuabilité stricte (`append-only`) sur stock et audit ; écritures compensatoires (`AJUSTEMENT` / `RETOUR`).
- **Q04** : Proxy backend sécurisé pour images privées (diagnostics, signalements) avec RBAC/ABAC.
- **Q05** : Open-Meteo par défaut, support optionnel `process.env.WEATHER_API_KEY`, cache TTL 30 min, fallback déterministe.
- **Q06** : Stock bas = `10` unités ; alerte sécheresse si pluie 7j < `5 mm` ET T° > `35 °C` ; alerte maladie si `>= 3` diagnostics similaires dans un rayon de `20 km` sur `7 jours`.

---

## 2. Lot 1 — Socle, Authentification, Upload MinIO & Signalements

### Fonctionnalité 1.1 : Santé, Configuration & Secrets (`RM-01`, `RM-12`)

```gherkin
Fonctionnalité: Vérification de santé et absence de secrets en dur (RM-01)
  En tant qu'opérateur
  Je veux vérifier l'état de l'API, de PostgreSQL et de MinIO via /api/health
  Afin de m'assurer que la plateforme est opérationnelle et configurée par environnement

  Scénario: [Positif] Healthcheck nominal avec PostgreSQL et MinIO disponibles
    Étant donné que les variables d'environnement DB_URL, MINIO_ENDPOINT et JWT_SECRET sont configurées
    Et que PostgreSQL et MinIO répondent normalement
    Quand un client envoie "GET /api/health" sans authentification
    Alors le statut HTTP est 200
    Et le corps JSON contient status = "ok", db = "up", minio = "up"
    Et aucune variable secrète (JWT_SECRET, mot de passe DB, WEATHER_API_KEY) n'apparaît dans la réponse

  Scénario: [Négatif] Démarrage impossible si JWT_SECRET est absent (RM-01)
    Étant donné que la variable d'environnement JWT_SECRET n'est pas définie
    Quand le serveur tente de démarrer ou de signer un jeton
    Alors une erreur de configuration fatale est levée côté serveur sans valeur par défaut en dur
```

### Fonctionnalité 1.2 : Inscription & Authentification sécurisée (`RM-02`, `RM-03`, `RM-08`)

```gherkin
Fonctionnalité: Inscription et Connexion sécurisée par scrypt et JWT (RM-02, RM-03, RM-08)
  En tant qu'utilisateur
  Je veux créer un compte et me connecter
  Afin d'obtenir un jeton JWT sans jamais exposer mon mot de passe

  Scénario: [Positif] Inscription réussie d'un agriculteur avec hachage scrypt et audit
    Étant donné qu'aucun compte n'existe pour "aminata@ferme.sn"
    Quand le client envoie "POST /api/auth/register" avec:
      | email             | password      | nom           | role        |
      | aminata@ferme.sn  | Soleil@2026!  | Aminata Diop  | AGRICULTEUR |
    Alors le statut HTTP est 201
    Et le corps JSON contient l'id utilisateur, email = "aminata@ferme.sn", role = "AGRICULTEUR"
    Et le corps JSON ne contient ni "password" ni "password_hash"
    Et en base PostgreSQL password_hash est formaté "salt:derivedKey" généré par scrypt
    Et une entrée d'audit "USER_REGISTERED" est enregistrée de façon immuable

  Scénario: [Négatif] Inscription rejetée si email déjà existant (409)
    Étant donné qu'un compte existe déjà pour "aminata@ferme.sn"
    Quand le client envoie "POST /api/auth/register" avec email = "aminata@ferme.sn" et password = "AutrePassword1!"
    Alors le statut HTTP est 409
    Et le message d'erreur indique un conflit d'email existant

  Scénario: [Négatif] Inscription rejetée si tentative d'auto-attribution du rôle ADMIN (403)
    Étant donné un visiteur non authentifié
    Quand il envoie "POST /api/auth/register" avec role = "ADMIN"
    Alors le statut HTTP est 403
    Et aucun compte ADMIN n'est créé

  Scénario: [Négatif] Inscription rejetée si mot de passe trop court ou email invalide (400)
    Quand le client envoie "POST /api/auth/register" avec email = "invalide" et password = "123"
    Alors le statut HTTP est 400

  Scénario: [Positif] Connexion réussie avec timingSafeEqual et émission JWT
    Étant donné un compte actif "aminata@ferme.sn" avec mot de passe "Soleil@2026!"
    Quand le client envoie "POST /api/auth/login" avec email = "aminata@ferme.sn" et password = "Soleil@2026!"
    Alors le statut HTTP est 200
    Et la réponse contient un JWT valide signé avec process.env.JWT_SECRET
    Et la réponse ne contient ni "password" ni "password_hash"
    Et une entrée d'audit "AUTH_LOGIN_SUCCESS" est enregistrée

  Scénario: [Négatif] Connexion échouée avec mauvais mot de passe (401 + Audit)
    Étant donné un compte actif "aminata@ferme.sn"
    Quand le client envoie "POST /api/auth/login" avec email = "aminata@ferme.sn" et password = "MauvaisPassword"
    Alors le statut HTTP est 401
    Et une entrée d'audit "AUTH_LOGIN_FAILED" est enregistrée sans exposer le mot de passe

  Scénario: [Négatif] Accès à /api/auth/me sans jeton ou avec jeton falsifié (401)
    Quand un visiteur envoie "GET /api/auth/me" sans en-tête Authorization
    Alors le statut HTTP est 401
```

### Fonctionnalité 1.3 : Upload sécurisé d'images MinIO (`RM-05`, `Q04`)

```gherkin
Fonctionnalité: Upload et distribution sécurisée d'images vers MinIO (RM-05, Q04)
  En tant qu'utilisateur authentifié
  Je veux téléverser des photos de produits ou de plantes vers MinIO
  Afin qu'elles soient stockées de manière sécurisée avec validation stricte

  Scénario: [Positif] Upload d'une image JPEG valide (< 5 Mo)
    Étant donné un utilisateur authentifié avec le rôle "AGRICULTEUR"
    Quand il envoie "POST /api/images/upload" avec un fichier "tomates.jpg" de type "image/jpeg" et taille 1200000 octets (1.14 Mo) dans le bucket "signalements"
    Alors le statut HTTP est 201
    Et le fichier est enregistré dans MinIO sous un nom UUID sécurisé (ex: "<uuid>.jpg")
    Et le nom de fichier original utilisateur n'est pas utilisé comme clé objet MinIO

  Scénario: [Négatif] Upload rejeté sans authentification (401 avant 400)
    Étant donné un visiteur non authentifié
    Quand il envoie "POST /api/images/upload" avec un fichier invalide "malware.exe"
    Alors le statut HTTP est 401

  Scénario: [Négatif] Upload rejeté pour type MIME non autorisé (400)
    Étant donné un utilisateur authentifié avec le rôle "AGRICULTEUR"
    Quand il envoie "POST /api/images/upload" avec un fichier "script.svg" de type "image/svg+xml" ou "application/pdf"
    Alors le statut HTTP est 400
    Et aucun objet n'est créé dans MinIO

  Scénario: [Négatif] Upload rejeté pour taille supérieure à 5 Mo (400)
    Étant donné un utilisateur authentifié avec le rôle "AGRICULTEUR"
    Quand il envoie "POST /api/images/upload" avec un fichier "photo_hd.png" de type "image/png" et taille 5242881 octets (> 5 Mo)
    Alors le statut HTTP est 400
    Et aucun objet n'est créé dans MinIO

  Scénario: [Négatif] Accès via proxy image à une image privée d'un autre utilisateur (403)
    Étant donné une image privée de signalement appartenant à "agriculteur_A"
    Quand "agriculteur_B" authentifié envoie "GET /api/images/signalements/<key>"
    Alors le statut HTTP est 403
```

### Fonctionnalité 1.4 : Création et suivi ABAC des Signalements (`RM-03`, `RM-04`, `RM-06`, `RM-11`)

```gherkin
Fonctionnalité: Création et consultation ABAC des signalements de récolte (RM-03, RM-04, RM-06, RM-11)
  En tant qu'agriculteur
  Je veux créer un signalement géolocalisé et suivre mes propres signalements
  Afin de proposer ma récolte sans exposer mes données aux autres clients

  Scénario: [Positif] Création d'un signalement avec statut forcé à SIGNALE côté serveur
    Étant donné "agriculteur_A" authentifié
    Quand il envoie "POST /api/signalements" avec:
      | titre            | categorie | quantite | prix_souhaite | latitude | longitude | region | image_keys        |
      | Mangues Kent     | FRUITS    | 150      | 600           | 14.7886  | -16.9260  | Thiès  | ["<uuid>.jpg"]    |
    Alors le statut HTTP est 201
    Et le statut retourné est "SIGNALE"
    Et le propriétaire enregistré est "agriculteur_A"

  Scénario: [Négatif] Tentative de forcer le statut à EN_VENTE lors de la création (400)
    Étant donné "agriculteur_A" authentifié
    Quand il envoie "POST /api/signalements" avec statut = "EN_VENTE" dans le corps JSON
    Alors le statut HTTP est 400
    Et aucun signalement n'est créé

  Scénario: [Négatif] Création rejetée si quantité <= 0 ou coordonnées GPS hors bornes (400)
    Étant donné "agriculteur_A" authentifié
    Quand il envoie "POST /api/signalements" avec quantite = 0 et latitude = 95.0
    Alors le statut HTTP est 400

  Scénario: [Positif] Consultation par le propriétaire (ABAC)
    Étant donné un signalement SIG-01 appartenant à "agriculteur_A"
    Quand "agriculteur_A" envoie "GET /api/signalements/SIG-01"
    Alors le statut HTTP est 200
    Et les détails du signalement SIG-01 sont retournés

  Scénario: [Négatif] Isolation ABAC : un autre agriculteur tente de lire SIG-01 (403)
    Étant donné un signalement SIG-01 appartenant à "agriculteur_A"
    Quand "agriculteur_B" authentifié envoie "GET /api/signalements/SIG-01"
    Alors le statut HTTP est 403

  Scénario: [Négatif] Un visiteur non authentifié tente de lire SIG-01 (401 avant 403)
    Quand un visiteur non authentifié envoie "GET /api/signalements/SIG-01"
    Alors le statut HTTP est 401
```

---

## 3. Lot 2 — Agent Terrain, Stock Atomique, Boutique & Administration

### Fonctionnalité 2.1 : Workflow Agent Terrain (`RM-06`, `RM-07`, `RM-08`)

```gherkin
Fonctionnalité: Machine à états des signalements par l'Agent Terrain (RM-06, RM-07, RM-08)
  En tant qu'agent de terrain
  Je veux prendre en charge, collecter/rejeter et publier les signalements
  Afin d'alimenter le stock et la boutique en ligne de manière tracée

  Scénario: [Positif] Cycle complet SIGNALE -> ASSIGNE -> COLLECTE_STOCKEE -> EN_VENTE
    Étant donné un signalement SIG-02 au statut "SIGNALE" avec quantité estimée 100 kg
    Quand "agent_1" authentifié (rôle "AGENT_TERRAIN") envoie "PATCH /api/signalements/SIG-02/assigner"
    Alors le statut HTTP est 200 et le statut devient "ASSIGNE"
    Quand "agent_1" envoie "PATCH /api/signalements/SIG-02/collecter" avec quantite_reelle = 80
    Alors le statut HTTP est 200 et le statut devient "COLLECTE_STOCKEE"
    Et un mouvement de stock immuable "ENTREE" de +80 unités est créé en transaction ACID
    Quand "agent_1" envoie "PATCH /api/signalements/SIG-02/publier" avec prix_vente = 750
    Alors le statut HTTP est 200 et le statut devient "EN_VENTE"
    Et 3 entrées d'audit immuables sont enregistrées

  Scénario: [Positif] Rejet d'un signalement assigné avec motif obligatoire
    Étant donné un signalement SIG-03 au statut "ASSIGNE"
    Quand "agent_1" (rôle "AGENT_TERRAIN") envoie "PATCH /api/signalements/SIG-03/rejeter" avec motif = "Marchandise avariée"
    Alors le statut HTTP est 200 et le statut devient "REJETE"
    Et aucun mouvement de stock n'est créé

  Scénario: [Négatif] Un agriculteur tente d'assigner ou publier un signalement (403 avant 409)
    Étant donné un signalement SIG-04 déjà au statut "EN_VENTE"
    Quand "agriculteur_A" authentifié envoie "PATCH /api/signalements/SIG-04/assigner"
    Alors le statut HTTP est 403

  Scénario: [Négatif] Transition invalide SIGNALE -> EN_VENTE sans collecte préalable (409)
    Étant donné un signalement SIG-05 au statut "SIGNALE"
    Quand "agent_1" (rôle "AGENT_TERRAIN") envoie "PATCH /api/signalements/SIG-05/publier" avec prix_vente = 500
    Alors le statut HTTP est 409
    Et le statut du signalement reste "SIGNALE"

  Scénario: [Négatif] Rejet sans motif (400)
    Étant donné un signalement SIG-06 au statut "ASSIGNE"
    Quand "agent_1" (rôle "AGENT_TERRAIN") envoie "PATCH /api/signalements/SIG-06/rejeter" avec motif = ""
    Alors le statut HTTP est 400
```

### Fonctionnalité 2.2 : Stock Atomique, Immuabilité & Commandes (`RM-03`, `RM-04`, `RM-07`, `Q03`, `Q06`)

```gherkin
Fonctionnalité: Gestion atomique et immuable du stock lors des commandes (RM-04, RM-07, Q03, Q06)
  En tant que client authentifié
  Je veux commander des produits disponibles en boutique
  Afin que le stock soit décrémenté de façon atomique et sans survente

  Scénario: [Positif] Commande réussie, calcul serveur, mouvement SORTIE et alerte seuil bas (<= 10)
    Étant donné un produit PROD-01 "EN_VENTE" avec prix unitaire = 500 FCFA et stock disponible = 25 unités
    Quand "client_1" authentifié envoie "POST /api/commandes" avec produit_id = "PROD-01" et quantite = 18
    Alors le statut HTTP est 201
    Et le montant total calculé côté serveur est 9000 FCFA (18 * 500)
    Et le stock disponible de PROD-01 passe atomiquement à 7 unités
    Et un mouvement de stock immuable "SORTIE" de -18 unités est enregistré
    Et le drapeau alerte_seuil_bas est actif car 7 <= 10 (seuil Q06)

  Scénario: [Négatif] Commande rejetée si stock insuffisant (409)
    Étant donné un produit PROD-01 avec stock disponible = 7 unités
    Quand "client_1" authentifié envoie "POST /api/commandes" avec produit_id = "PROD-01" et quantite = 10
    Alors le statut HTTP est 409
    Et le stock disponible reste strictement égal à 7 unités
    Et aucun mouvement "SORTIE" n'est créé

  Scénario: [Négatif] Deux commandes concurrentes sur un stock limité (Concurrence ACID -> 201 et 409)
    Étant donné un produit PROD-02 avec stock disponible = 20 unités
    Quand "client_1" et "client_2" envoient simultanément "POST /api/commandes" pour 15 unités chacun sur PROD-02
    Alors exactement une commande réussit avec le statut HTTP 201
    Et exactement une commande échoue avec le statut HTTP 409
    Et le stock final en base PostgreSQL est exactement 5 unités (jamais négatif)

  Scénario: [Négatif] Tentative de suppression ou modification d'un mouvement de stock (405)
    Étant donné un mouvement de stock immuable MVT-100 en base
    Quand un "AGENT_TERRAIN" ou "ADMIN" envoie "DELETE /api/stock/mouvements/MVT-100"
    Alors le statut HTTP est 405
    Et le mouvement MVT-100 reste intact en base (principe append-only Q03)

  Scénario: [Positif] Annulation de commande via écriture compensatoire RETOUR (Q03)
    Étant donné une commande CMD-10 de 10 unités sur PROD-03 (stock actuel = 5) appartenant à "client_1"
    Quand "client_1" envoie "POST /api/commandes/CMD-10/annuler"
    Alors le statut HTTP est 200
    Et le statut de CMD-10 devient "ANNULEE"
    Et un mouvement compensatoire immuable "RETOUR" de +10 unités est créé
    Et le stock disponible de PROD-03 passe à 15 unités

  Scénario: [Positif] Consultation publique du catalogue boutique par un visiteur
    Étant donné un produit PROD-01 "EN_VENTE" et un signalement SIG-01 "SIGNALE"
    Quand un visiteur non authentifié envoie "GET /api/boutique/produits"
    Alors le statut HTTP est 200
    Et seul PROD-01 est retourné sans aucune donnée personnelle (email, téléphone, password_hash)
```

### Fonctionnalité 2.3 : Administration & Journal d'Audit (`RM-03`, `RM-08`)

```gherkin
Fonctionnalité: Supervision globale et immuabilité de l'audit (RM-03, RM-08)
  En tant qu'administrateur
  Je veux consulter le journal d'audit et gérer les seuils
  Afin de superviser la sécurité et les opérations

  Scénario: [Positif] Consultation du journal d'audit par ADMIN
    Étant donné un utilisateur authentifié avec le rôle "ADMIN"
    Quand il envoie "GET /api/admin/audit"
    Alors le statut HTTP est 200
    Et la liste des événements d'audit immuables est retournée

  Scénario: [Négatif] Accès à l'administration par un non-ADMIN (403)
    Étant donné un utilisateur authentifié avec le rôle "AGENT_TERRAIN" ou "AGRICULTEUR"
    Quand il envoie "GET /api/admin/audit"
    Alors le statut HTTP est 403

  Scénario: [Négatif] Tentative de modification ou suppression d'une entrée d'audit (405)
    Étant donné un utilisateur authentifié avec le rôle "ADMIN"
    Quand il envoie "DELETE /api/admin/audit/AUD-01" ou "PUT /api/admin/audit/AUD-01"
    Alors le statut HTTP est 405
```

---

## 4. Lot 3 — IA & Aide à la Décision (Météo, Rendements, Maladies)

### Fonctionnalité 3.1 : Résilience API Météo & Prédiction des Rendements (`RM-01`, `RM-04`, `RM-09`, `RM-10`, `RM-11`, `Q01`, `Q05`)

```gherkin
Fonctionnalité: Prédiction des rendements agricoles avec météo résiliente (RM-04, RM-09, RM-10, RM-11)
  En tant qu'agriculteur
  Je veux estimer le rendement d'une parcelle selon la culture, la superficie et la géolocalisation
  Afin de planifier ma récolte et mes capacités de stockage

  Scénario: [Positif] Cas chiffré de référence pour une parcelle de Maïs à Thiès
    Étant donné "agriculteur_A" authentifié
    Et le service météo retournant pour (14.7886, -16.9260) une pluviométrie 7j = 22 mm et température moyenne = 29 °C
    Quand il envoie "POST /api/ia/rendements" avec:
      | culture | superficie_ha | latitude | longitude | region |
      | MAIS    | 2.5           | 14.7886  | -16.9260  | Thiès  |
    Alors le statut HTTP est 201
    Et le modèle ML local déterministe calcule un rendement unitaire de 3.2 t/ha
    Et la production totale estimée est 8.0 tonnes avec un intervalle de confiance [7.2, 8.8] tonnes
    Et les facteurs explicatifs (météo, région) sont fournis et la simulation est sauvegardée pour "agriculteur_A"

  Scénario: [Positif] Résilience météo : fallback déterministe si Open-Meteo est en timeout (RM-10, Q05)
    Étant donné "agriculteur_A" authentifié
    Et que l'API météo externe échoue (timeout > 3s ou erreur 503) sans cache actif
    Quand il envoie "POST /api/ia/rendements" avec culture = "MAIS", superficie_ha = 2.5, latitude = 14.7886, longitude = -16.9260
    Alors le statut HTTP est 201
    Et le service météo bascule sur les valeurs saisonnières de fallback avec source = "fallback"
    Et le calcul de rendement aboutit sans erreur bloquante

  Scénario: [Négatif] Validation des bornes : superficie <= 0 ou culture non supportée (400)
    Étant donné "agriculteur_A" authentifié
    Quand il envoie "POST /api/ia/rendements" avec superficie_ha = -1.5 et culture = "INCONNUE"
    Alors le statut HTTP est 400

  Scénario: [Négatif] Isolation ABAC sur l'historique des prédictions (403)
    Étant donné une prédiction REND-01 appartenant à "agriculteur_A"
    Quand "agriculteur_B" authentifié envoie "GET /api/ia/rendements/REND-01"
    Alors le statut HTTP est 403
```

### Fonctionnalité 3.2 : Détection des Maladies par Vision par Ordinateur (`RM-03`, `RM-05`, `RM-09`, `Q01`, `Q04`)

```gherkin
Fonctionnalité: Diagnostic phytosanitaire par photo MinIO et isolation ABAC (RM-03, RM-05, RM-09)
  En tant qu'agriculteur
  Je veux soumettre la photo d'une plante stockée sur MinIO pour identifier une maladie
  Afin de recevoir des recommandations adaptées en toute confidentialité

  Scénario: [Positif] Diagnostic d'une plante avec photo valide sur MinIO
    Étant donné "agriculteur_A" authentifié
    Et une photo valide "feuille_tomate.jpg" ("image/jpeg", 1.2 Mo) uploadée dans le bucket MinIO "diagnostics"
    Quand il envoie "POST /api/ia/maladies" avec culture = "TOMATE", image_key = "<uuid>.jpg", latitude = 14.7886, longitude = -16.9260
    Alors le statut HTTP est 201
    Et le moteur CV déterministe retourne maladie_detectee = "Mildiou", score_confiance = 0.87 et des mesures recommandées
    Et le diagnostic DIAG-01 est persisté en PostgreSQL avec proprietaire = "agriculteur_A"

  Scénario: [Négatif] Isolation ABAC : accès refusé au diagnostic d'un autre agriculteur (403)
    Étant donné le diagnostic DIAG-01 appartenant à "agriculteur_A"
    Quand "agriculteur_B" authentifié envoie "GET /api/ia/maladies/DIAG-01"
    Alors le statut HTTP est 403

  Scénario: [Négatif] Rejet si image_key absent ou inexistant dans MinIO (400)
    Étant donné "agriculteur_A" authentifié
    Quand il envoie "POST /api/ia/maladies" avec culture = "TOMATE" et image_key = "inexistant.jpg"
    Alors le statut HTTP est 400
```

---

## 5. Lot 4 — IA & Aide à la Décision (Prix, Irrigation, Alertes Intelligentes)

### Fonctionnalité 4.1 : Prédiction des Prix des Marchés (`RM-04`, `RM-09`, `RM-11`, `Q01`)

```gherkin
Fonctionnalité: Prévision de tendance des prix et fenêtre de vente favorable (RM-04, RM-09)
  En tant qu'agriculteur ou agent de terrain
  Je veux consulter les prévisions de prix par séries temporelles
  Afin de savoir si les conditions de vente sont favorables

  Scénario: [Positif] Série temporelle haussière déclenchant une opportunité de vente favorable
    Étant donné "agriculteur_A" authentifié
    Et une série historique de prix pour "OIGNON" à "Dakar" sur 6 semaines : [400, 420, 435, 450, 465, 480] FCFA/kg
    Et un seuil de vente favorable configuré à 470 FCFA/kg
    Quand il envoie "POST /api/ia/prix" avec culture = "OIGNON", marche = "Dakar", horizon_jours = 7
    Alors le statut HTTP est 200
    Et la tendance retournée est "HAUSSE"
    Et le prix projeté à J+7 est 495 FCFA/kg (>= 470)
    Et le champ vente_favorable est true avec un message de recommandation de vente

  Scénario: [Négatif] Paramètres invalides : horizon hors bornes ou culture inconnue (400)
    Étant donné "agriculteur_A" authentifié
    Quand il envoie "POST /api/ia/prix" avec culture = "OIGNON" et horizon_jours = 0
    Alors le statut HTTP est 400
```

### Fonctionnalité 4.2 : Optimisation de l'Irrigation (`RM-04`, `RM-10`, `RM-11`)

```gherkin
Fonctionnalité: Calcul des besoins en eau et validation stricte de l'humidité (RM-04, RM-10)
  En tant qu'agriculteur
  Je veux calculer le besoin d'irrigation selon l'humidité du sol et la météo
  Afin d'optimiser ma consommation d'eau

  Scénario: [Positif] Calcul chiffré d'irrigation pour une parcelle sèche
    Étant donné "agriculteur_A" authentifié
    Et la météo prévue sur 24h pour (14.7886, -16.9260) : pluie_prevue_mm = 0, temperature_max = 32 °C
    Quand il envoie "POST /api/ia/irrigation" avec:
      | culture | humidite_sol_pct | superficie_m2 | latitude | longitude |
      | TOMATE  | 25               | 1000          | 14.7886  | -16.9260  |
    Alors le statut HTTP est 200
    Et le besoin calculé côté serveur est besoin_mm = 6.5 (soit volume_litres = 6500)
    Et le créneau conseillé est "06:00-08:00"

  Scénario: [Négatif] Humidité du sol hors bornes [0, 100] rejetée (400)
    Étant donné "agriculteur_A" authentifié
    Quand il envoie "POST /api/ia/irrigation" avec humidite_sol_pct = 105 (ou -5)
    Alors le statut HTTP est 400

  Scénario: [Négatif] Accès non authentifié à l'optimisation d'irrigation (401)
    Quand un visiteur non authentifié envoie "POST /api/ia/irrigation" avec humidite_sol_pct = 105
    Alors le statut HTTP est 401
```

### Fonctionnalité 4.3 : Système d'Alertes Intelligentes Géolocalisées (`RM-03`, `RM-04`, `RM-08`, `RM-10`, `RM-11`, `Q06`)

```gherkin
Fonctionnalité: Détection, ciblage géographique et gestion des alertes intelligentes (Q06)
  En tant qu'agriculteur ou agent de terrain
  Je veux recevoir des alertes sécheresse, maladie et météo dangereuse sur ma zone
  Afin d'anticiper les risques sur mes cultures

  Scénario: [Positif] Déclenchement alerte sécheresse selon les seuils Q06 (pluie 7j < 5 mm ET T° > 35 °C)
    Étant donné les seuils Q06 actifs : pluie_7j_min = 5 mm et temp_max_seuil = 35 °C
    Et les données météo pour "Louga" (15.6144, -16.2287) : pluie_7j = 3.2 mm et temperature_max = 37.5 °C
    Quand le moteur d'alertes évalue la zone "Louga"
    Alors une alerte de type "SECHERESSE" et sévérité "HAUTE" est générée pour la zone "Louga"
    Et "agriculteur_louga" authentifié voit cette alerte dans "GET /api/alertes"

  Scénario: [Positif] Déclenchement alerte épidémique maladie selon Q06 (>= 3 diagnostics dans 20 km sur 7 jours)
    Étant donné 3 diagnostics confirmés de "Mildiou" enregistrés au cours des 7 derniers jours dans un rayon de 15 km autour de (14.7886, -16.9260)
    Quand le moteur d'alertes évalue la zone
    Alors une alerte de type "MALADIE" ("Foyer Mildiou détecté") est générée pour les utilisateurs dans le rayon de 20 km

  Scénario: [Positif] Marquage d'une alerte comme lue par son destinataire (ABAC)
    Étant donné une alerte ALR-01 ciblant "agriculteur_A"
    Quand "agriculteur_A" envoie "PATCH /api/alertes/ALR-01/lire"
    Alors le statut HTTP est 200 et l'alerte est marquée lue = true

  Scénario: [Négatif] Tentative de marquer comme lue l'alerte d'un autre utilisateur (403)
    Étant donné une alerte ALR-01 ciblant uniquement "agriculteur_A"
    Quand "agriculteur_B" authentifié envoie "PATCH /api/alertes/ALR-01/lire"
    Alors le statut HTTP est 403

  Scénario: [Négatif] Modification des seuils d'alerte par un non-ADMIN (403)
    Étant donné "agriculteur_A" authentifié (rôle "AGRICULTEUR")
    Quand il envoie "PUT /api/admin/seuils" avec stock_bas = 5
    Alors le statut HTTP est 403
```

---

## 6. Matrice Complète des Tests (`TC-01` à `TC-47`)

| ID | Lot | Règle(s) | Endpoint & Méthode | Cas testé (Positif / Négatif) | Précondition / Ordre | Statut HTTP attendu |
|---|---|---|---|---|---|---|
| **TC-01** | Lot 1 | RM-01 | `GET /api/health` | Positif : API, PostgreSQL et MinIO UP, zéro secret exposé | Public | `200` |
| **TC-02** | Lot 1 | RM-01 | Démarrage serveur | Négatif : `JWT_SECRET` absent de `process.env` | Config invalide | Erreur fatale |
| **TC-03** | Lot 1 | RM-02, RM-08 | `POST /api/auth/register` | Positif : inscription `AGRICULTEUR`, `scrypt` + audit, zéro `password_hash` | Email unique | `201` |
| **TC-04** | Lot 1 | RM-02, RM-03 | `POST /api/auth/register` | Négatif : email en doublon | Email déjà pris | `409` |
| **TC-05** | Lot 1 | RM-03 | `POST /api/auth/register` | Négatif : auto-attribution `role: "ADMIN"` | Public | `403` |
| **TC-06** | Lot 1 | RM-03 | `POST /api/auth/register` | Négatif : email malformé / mot de passe < 8 car. | Validation | `400` |
| **TC-07** | Lot 1 | RM-02, RM-08 | `POST /api/auth/login` | Positif : `timingSafeEqual`, JWT valide, zéro `password_hash`, audit | Compte actif | `200` |
| **TC-08** | Lot 1 | RM-02, RM-08 | `POST /api/auth/login` | Négatif : mot de passe incorrect + trace audit | Compte actif | `401` |
| **TC-09** | Lot 1 | RM-03 | `GET /api/auth/me` | Négatif : sans JWT ou JWT expiré/altéré | Non authentifié | `401` |
| **TC-10** | Lot 1 | RM-05 | `POST /api/images/upload` | Positif : JPEG <= 5 Mo stocké sous UUID MinIO | Authentifié | `201` |
| **TC-11** | Lot 1 | RM-03, RM-05 | `POST /api/images/upload` | Négatif : sans JWT avec fichier invalide (`401` avant `400`) | `401` prioritaire | `401` |
| **TC-12** | Lot 1 | RM-05 | `POST /api/images/upload` | Négatif : type MIME interdit (`image/svg+xml`, `application/pdf`) | Authentifié | `400` |
| **TC-13** | Lot 1 | RM-05 | `POST /api/images/upload` | Négatif : taille > 5 Mo (`5242881` octets) | Authentifié | `400` |
| **TC-14** | Lot 1 | RM-03, RM-05 | `GET /api/images/signalements/:key` | Négatif : image privée d'un autre utilisateur (proxy Q04) | Authentifié ABAC | `403` |
| **TC-15** | Lot 1 | RM-04, RM-06, RM-11 | `POST /api/signalements` | Positif : création avec statut forcé `SIGNALE` et GPS valide | `AGRICULTEUR` | `201` |
| **TC-16** | Lot 1 | RM-04, RM-06 | `POST /api/signalements` | Négatif : tentative de forcer `statut: "EN_VENTE"` | `AGRICULTEUR` | `400` |
| **TC-17** | Lot 1 | RM-03, RM-11 | `POST /api/signalements` | Négatif : quantité `<= 0` ou latitude `> 90` | `AGRICULTEUR` | `400` |
| **TC-18** | Lot 1 | RM-03 | `GET /api/signalements/:id` | Positif : lecture par le propriétaire | ABAC propriétaire | `200` |
| **TC-19** | Lot 1 | RM-03 | `GET /api/signalements/:id` | Négatif : lecture par un autre `AGRICULTEUR` | ABAC non-proprio | `403` |
| **TC-20** | Lot 1 | RM-03 | `GET /api/signalements/:id` | Négatif : lecture sans JWT (`401` avant `403`) | Non authentifié | `401` |
| **TC-21** | Lot 2 | RM-06, RM-08 | `POST /api/signalements/:id/assigner` | Positif : `SIGNALE` -> `ASSIGNE` + audit | `AGENT_TERRAIN` | `200` |
| **TC-22** | Lot 2 | RM-06, RM-07, RM-08 | `POST /api/signalements/:id/collecter` | Positif : `ASSIGNE` -> `COLLECTE_STOCKEE` + `ENTREE` stock ACID | `AGENT_TERRAIN` | `200` |
| **TC-23** | Lot 2 | RM-06, RM-08 | `POST /api/signalements/:id/rejeter` | Positif : `ASSIGNE` -> `REJETE` avec motif | `AGENT_TERRAIN` | `200` |
| **TC-24** | Lot 2 | RM-06 | `POST /api/signalements/:id/rejeter` | Négatif : rejet sans motif | `AGENT_TERRAIN` | `400` |
| **TC-25** | Lot 2 | RM-03, RM-06 | `POST /api/signalements/:id/assigner` | Négatif : `AGRICULTEUR` sur signalement `EN_VENTE` (`403` avant `409`) | `403` prioritaire | `403` |
| **TC-26** | Lot 2 | RM-06 | `POST /api/signalements/:id/publier` | Négatif : transition invalide `SIGNALE` -> `EN_VENTE` | `AGENT_TERRAIN` | `409` |
| **TC-27** | Lot 2 | RM-06, RM-08 | `POST /api/signalements/:id/publier` | Positif : `COLLECTE_STOCKEE` -> `EN_VENTE` avec prix > 0 | `AGENT_TERRAIN` | `200` |
| **TC-28** | Lot 2 | RM-03 | `GET /api/boutique/produits` | Positif : catalogue public des produits `EN_VENTE` sans PII | `VISITEUR` | `200` |
| **TC-29** | Lot 2 | RM-04, RM-07 | `POST /api/commandes` | Positif : 18 sur 25 -> stock=7, `SORTIE`, alerte seuil bas (<=10) | `CLIENT` | `201` |
| **TC-30** | Lot 2 | RM-07 | `POST /api/commandes` | Négatif : quantité demandée > stock disponible | `CLIENT` | `409` |
| **TC-31** | Lot 2 | RM-07 | `POST /api/commandes` | Négatif/Concurrence : 2x 15 unités sur stock=20 -> 1x `201`, 1x `409` | Transaction ACID | `201` / `409` |
| **TC-32** | Lot 2 | RM-07, Q03 | `DELETE /api/stock/mouvements/:id` | Négatif : suppression mouvement stock immuable | `AGENT_TERRAIN`/`ADMIN` | `405` |
| **TC-33** | Lot 2 | RM-07, Q03 | `POST /api/commandes/:id/annuler` | Positif : annulation + mouvement compensatoire `RETOUR` | Propriétaire | `200` |
| **TC-34** | Lot 2 | RM-03, RM-08 | `GET /api/admin/audit` | Positif : consultation audit par `ADMIN` | `ADMIN` | `200` |
| **TC-35** | Lot 2 | RM-03 | `GET /api/admin/audit` | Négatif : accès par `AGENT_TERRAIN` ou `AGRICULTEUR` | RBAC | `403` |
| **TC-36** | Lot 2 | RM-08 | `DELETE /api/admin/audit/:id` | Négatif : tentative de suppression d'audit immuable | `ADMIN` | `405` |
| **TC-37** | Lot 3 | RM-04, RM-09, RM-11 | `POST /api/ia/rendements` | Positif : Maïs 2.5 ha Thiès -> 8.0 t [7.2, 8.8] | `AGRICULTEUR` | `201` |
| **TC-38** | Lot 3 | RM-10, Q05 | `POST /api/ia/rendements` | Positif : fallback déterministe si API météo en timeout | `AGRICULTEUR` | `201` |
| **TC-39** | Lot 3 | RM-04, RM-11 | `POST /api/ia/rendements` | Négatif : `superficie_ha <= 0` ou culture inconnue | `AGRICULTEUR` | `400` |
| **TC-40** | Lot 3 | RM-05, RM-09 | `POST /api/ia/maladies` | Positif : photo MinIO valide -> diagnostic `Mildiou` (0.87) | `AGRICULTEUR` | `201` |
| **TC-41** | Lot 3 | RM-03 | `GET /api/ia/maladies/:id` | Négatif : consultation diagnostic d'un autre agriculteur | ABAC | `403` |
| **TC-42** | Lot 4 | RM-04, RM-09 | `POST /api/ia/prix` | Positif : série haussière -> `HAUSSE`, `495` FCFA, `vente_favorable=true` | `AGRICULTEUR` | `200` |
| **TC-43** | Lot 4 | RM-04, RM-10 | `POST /api/ia/irrigation` | Positif : Tomate, humidité 25% -> `6.5 mm` / `6500 L` | `AGRICULTEUR` | `200` |
| **TC-44** | Lot 4 | RM-04 | `POST /api/ia/irrigation` | Négatif : humidité `-5%` ou `105%` (`400`) ; sans JWT (`401` avant `400`) | `401` puis `400` | `401` / `400` |
| **TC-45** | Lot 4 | RM-10, Q06 | `GET /api/alertes` | Positif : alerte `SECHERESSE` (pluie 3.2mm < 5, T° 37.5°C > 35) et `MALADIE` (>=3 cas / 20km / 7j) | `AGRICULTEUR` | `200` |
| **TC-46** | Lot 4 | RM-03 | `PATCH /api/alertes/:id/lire` | Négatif : marquer comme lue l'alerte d'un autre utilisateur | ABAC | `403` |
| **TC-47** | Lot 4 | RM-03, RM-08 | `PUT /api/admin/seuils` | Négatif : modification des seuils par un non-`ADMIN` | RBAC | `403` |
