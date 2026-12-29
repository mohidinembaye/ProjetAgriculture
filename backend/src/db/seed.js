import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config/env.js';
import { createPool } from './pool.js';
import { createMinioAdapter, createMockMinioAdapter } from '../adapters/minioAdapter.js';
import { hashPassword } from '../services/authService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ASSETS_DIR = path.resolve(__dirname, '../../seed-assets');

const DEMO_USERS = [
  {
    email: 'admin@projetagricole.sn',
    nom: 'Admin Plateforme',
    role: 'ADMIN',
    region: 'Dakar',
    latitude: 14.7167,
    longitude: -17.4677
  },
  {
    email: 'agent@projetagricole.sn',
    nom: 'Moussa Agent',
    role: 'AGENT_TERRAIN',
    region: 'Thiès',
    latitude: 14.7886,
    longitude: -16.926
  },
  {
    email: 'aminata@ferme.sn',
    nom: 'Aminata Diop',
    role: 'AGRICULTEUR',
    region: 'Thiès',
    latitude: 14.7886,
    longitude: -16.926
  },
  {
    email: 'ibrahima@ferme.sn',
    nom: 'Ibrahima Ndiaye',
    role: 'AGRICULTEUR',
    region: 'Kaolack',
    latitude: 14.152,
    longitude: -16.0726
  },
  {
    email: 'client@projetagricole.sn',
    nom: 'Awa Client',
    role: 'CLIENT',
    region: 'Dakar',
    latitude: 14.7167,
    longitude: -17.4677
  }
];

const SEED_ASSETS = [
  { file: 'prod_mangues_casamance.jpg', bucketKey: 'bucketProduits', defaultBucket: 'produits', objectKey: 'seed-mangues.jpg' },
  { file: 'prod_oignon_potou.jpg', bucketKey: 'bucketProduits', defaultBucket: 'produits', objectKey: 'seed-oignons.jpg' },
  { file: 'prod_riz_vallee.jpg', bucketKey: 'bucketProduits', defaultBucket: 'produits', objectKey: 'seed-riz.jpg' },
  { file: 'prod_mil_souna.jpg', bucketKey: 'bucketProduits', defaultBucket: 'produits', objectKey: 'seed-mil.jpg' },
  { file: 'hero_senegal_harvest.jpg', bucketKey: 'bucketProduits', defaultBucket: 'produits', objectKey: 'seed-tomates.jpg' },
  { file: 'auth_farm_sunrise.jpg', bucketKey: 'bucketProduits', defaultBucket: 'produits', objectKey: 'seed-arachide.jpg' },
  { file: 'signalement_parcel_photo.jpg', bucketKey: 'bucketSignalements', defaultBucket: 'signalements', objectKey: 'seed-parcelle.jpg' },
  { file: 'hero_senegal_harvest.jpg', bucketKey: 'bucketSignalements', defaultBucket: 'signalements', objectKey: 'seed-parcelle-2.jpg' },
  { file: 'auth_farm_sunrise.jpg', bucketKey: 'bucketSignalements', defaultBucket: 'signalements', objectKey: 'seed-parcelle-3.jpg' },
  { file: 'disease_leaf_scan.jpg', bucketKey: 'bucketDiagnostics', defaultBucket: 'diagnostics', objectKey: 'seed-leaf.jpg' },
  { file: 'disease_leaf_scan.jpg', bucketKey: 'bucketDiagnostics', defaultBucket: 'diagnostics', objectKey: 'seed-leaf-2.jpg' }
];

const SEED_PRODUCTS = [
  {
    signalementId: '10000000-0000-4000-8000-000000000101',
    imageId: '10000000-0000-4000-8000-000000000201',
    produitId: '10000000-0000-4000-8000-000000000301',
    mouvementId: '10000000-0000-4000-8000-000000000401',
    farmerEmail: 'aminata@ferme.sn',
    titre: 'Mangues Kent Bio de Casamance',
    categorie: 'FRUITS',
    description: 'Mangues Kent mûries au soleil, récoltées à la main en Casamance, chair juteuse et sucrée sans fibres.',
    region: 'Ziguinchor',
    latitude: 12.5681,
    longitude: -16.2719,
    unite: 'kg',
    prixUnitaire: 650,
    stock: 120,
    seuilAlerte: 10,
    imageKey: 'seed-mangues.jpg'
  },
  {
    signalementId: '10000000-0000-4000-8000-000000000102',
    imageId: '10000000-0000-4000-8000-000000000202',
    produitId: '10000000-0000-4000-8000-000000000302',
    mouvementId: '10000000-0000-4000-8000-000000000402',
    farmerEmail: 'aminata@ferme.sn',
    titre: 'Oignons Violets de Potou',
    categorie: 'LEGUMES',
    description: 'Oignons violets fermes et parfumés issus des cuvettes maraîchères de Potou (région de Louga).',
    region: 'Louga',
    latitude: 15.741,
    longitude: -16.433,
    unite: 'kg',
    prixUnitaire: 480,
    stock: 200,
    seuilAlerte: 10,
    imageKey: 'seed-oignons.jpg'
  },
  {
    signalementId: '10000000-0000-4000-8000-000000000103',
    imageId: '10000000-0000-4000-8000-000000000203',
    produitId: '10000000-0000-4000-8000-000000000303',
    mouvementId: '10000000-0000-4000-8000-000000000403',
    farmerEmail: 'ibrahima@ferme.sn',
    titre: 'Riz Parfumé de la Vallée',
    categorie: 'CEREALES',
    description: 'Riz blanc parfumé localement décortiqué dans la Vallée du Fleuve Sénégal, grain long qualité supérieure.',
    region: 'Saint-Louis',
    latitude: 16.0179,
    longitude: -16.4896,
    unite: 'kg',
    prixUnitaire: 430,
    stock: 350,
    seuilAlerte: 10,
    imageKey: 'seed-riz.jpg'
  },
  {
    signalementId: '10000000-0000-4000-8000-000000000104',
    imageId: '10000000-0000-4000-8000-000000000204',
    produitId: '10000000-0000-4000-8000-000000000304',
    mouvementId: '10000000-0000-4000-8000-000000000404',
    farmerEmail: 'ibrahima@ferme.sn',
    titre: 'Mil Souna du Bassin Arachidier',
    categorie: 'CEREALES',
    description: 'Mil Souna trié et séché naturellement à Kaolack, idéal pour thiéré, lakh et bouillies traditionnelles.',
    region: 'Kaolack',
    latitude: 14.152,
    longitude: -16.0726,
    unite: 'kg',
    prixUnitaire: 310,
    stock: 180,
    seuilAlerte: 10,
    imageKey: 'seed-mil.jpg'
  },
  {
    signalementId: '10000000-0000-4000-8000-000000000105',
    imageId: '10000000-0000-4000-8000-000000000205',
    produitId: '10000000-0000-4000-8000-000000000305',
    mouvementId: '10000000-0000-4000-8000-000000000405',
    farmerEmail: 'aminata@ferme.sn',
    titre: 'Tomates Roma des Niayes',
    categorie: 'LEGUMES',
    description: 'Tomates Roma charnues cultivées dans la zone des Niayes (Thiès), dernier lot frais (stock bas).',
    region: 'Thiès',
    latitude: 14.7886,
    longitude: -16.926,
    unite: 'kg',
    prixUnitaire: 550,
    stock: 8,
    seuilAlerte: 10,
    imageKey: 'seed-tomates.jpg'
  },
  {
    signalementId: '10000000-0000-4000-8000-000000000106',
    imageId: '10000000-0000-4000-8000-000000000206',
    produitId: '10000000-0000-4000-8000-000000000306',
    mouvementId: '10000000-0000-4000-8000-000000000406',
    farmerEmail: 'ibrahima@ferme.sn',
    titre: 'Arachide Coque de Kaolack',
    categorie: 'OLEAGINEUX',
    description: 'Arachides en coque triées de la récolte du Saloum, riches en huile et croquantes.',
    region: 'Kaolack',
    latitude: 14.165,
    longitude: -16.05,
    unite: 'kg',
    prixUnitaire: 525,
    stock: 95,
    seuilAlerte: 10,
    imageKey: 'seed-arachide.jpg'
  }
];

const SEED_ACTIVE_SIGNALEMENTS = [
  {
    id: '20000000-0000-4000-8000-000000000101',
    imageId: '20000000-0000-4000-8000-000000000201',
    farmerEmail: 'aminata@ferme.sn',
    withAgent: false,
    statut: 'SIGNALE',
    titre: 'Lot Tomates Cerises de Mboro',
    categorie: 'LEGUMES',
    description: 'Récolte matinale prête en bord de parcelle, calibre homogène, caissettes prêtes pour collecte.',
    quantiteEstimee: 85,
    quantiteCollectee: null,
    unite: 'kg',
    prixSouhaite: 520,
    region: 'Thiès',
    latitude: 15.138,
    longitude: -16.881,
    imageKey: 'seed-parcelle.jpg'
  },
  {
    id: '20000000-0000-4000-8000-000000000102',
    imageId: '20000000-0000-4000-8000-000000000202',
    farmerEmail: 'ibrahima@ferme.sn',
    withAgent: true,
    statut: 'ASSIGNE',
    titre: 'Lot Oignons Jaunes de Gandiol',
    categorie: 'LEGUMES',
    description: 'Sacs de 25 kg séchés au champ, tournée de collecte programmée par l’agent terrain.',
    quantiteEstimee: 140,
    quantiteCollectee: null,
    unite: 'kg',
    prixSouhaite: 460,
    region: 'Saint-Louis',
    latitude: 15.89,
    longitude: -16.49,
    imageKey: 'seed-parcelle-2.jpg'
  },
  {
    id: '20000000-0000-4000-8000-000000000103',
    imageId: '20000000-0000-4000-8000-000000000203',
    produitId: '20000000-0000-4000-8000-000000000303',
    mouvementId: '20000000-0000-4000-8000-000000000403',
    farmerEmail: 'ibrahima@ferme.sn',
    withAgent: true,
    statut: 'COLLECTE_STOCKEE',
    titre: 'Lot Maïs Jaune du Saloum',
    categorie: 'CEREALES',
    description: 'Lot collecté, pesé et stocké au magasin régional de Kaolack, prêt pour publication boutique.',
    quantiteEstimee: 115,
    quantiteCollectee: 110,
    unite: 'kg',
    prixSouhaite: 340,
    region: 'Kaolack',
    latitude: 14.14,
    longitude: -16.08,
    imageKey: 'seed-parcelle-3.jpg'
  }
];

const SEED_PRICE_HISTORY = [
  { culture: 'OIGNON', marche: 'Dakar', region: 'Dakar', prix: [400, 420, 435, 450, 465, 480] },
  { culture: 'TOMATE', marche: 'Thiès', region: 'Thiès', prix: [460, 470, 485, 495, 515, 535] },
  { culture: 'RIZ', marche: 'Saint-Louis', region: 'Saint-Louis', prix: [405, 410, 415, 420, 425, 430] },
  { culture: 'ARACHIDE', marche: 'Kaolack', region: 'Kaolack', prix: [480, 490, 500, 510, 518, 525] },
  { culture: 'MIL', marche: 'Kaolack', region: 'Kaolack', prix: [280, 285, 290, 295, 300, 310] },
  { culture: 'MANGUE', marche: 'Ziguinchor', region: 'Ziguinchor', prix: [560, 550, 540, 530, 520, 510] }
];

const SEED_PRICE_DATES = [
  '2026-02-01',
  '2026-02-08',
  '2026-02-15',
  '2026-02-22',
  '2026-03-01',
  '2026-03-08'
];

export async function runSeed(userStore, env = process.env) {
  if (env.ENABLE_DEMO_SEED !== 'true') {
    return { seeded: false, reason: 'ENABLE_DEMO_SEED is not true' };
  }
  const demoPassword = env.DEMO_SEED_PASSWORD;
  if (!demoPassword) {
    throw new Error('DEMO_SEED_PASSWORD est requis lorsque ENABLE_DEMO_SEED=true');
  }

  let created = 0;
  for (const u of DEMO_USERS) {
    const existing = await userStore.findByEmail(u.email);
    if (!existing) {
      const passwordHash = await hashPassword(demoPassword);
      await userStore.create({ ...u, passwordHash });
      created += 1;
    }
  }
  return { seeded: true, created };
}

export async function runFullSeed({
  pool,
  minioAdapter,
  config = {},
  env = process.env,
  assetsDir = DEFAULT_ASSETS_DIR
}) {
  if (env.ENABLE_DEMO_SEED !== 'true') {
    return { seeded: false, reason: 'ENABLE_DEMO_SEED is not true' };
  }
  const demoPassword = env.DEMO_SEED_PASSWORD;
  if (!demoPassword) {
    throw new Error('DEMO_SEED_PASSWORD est requis lorsque ENABLE_DEMO_SEED=true');
  }

  const buckets = {
    bucketProduits: config?.minio?.bucketProduits || 'produits',
    bucketSignalements: config?.minio?.bucketSignalements || 'signalements',
    bucketDiagnostics: config?.minio?.bucketDiagnostics || 'diagnostics'
  };

  // 1. Utilisateurs démo (4 comptes)
  const usersByEmail = new Map();
  let usersCreated = 0;
  for (const u of DEMO_USERS) {
    const found = await pool.query(
      'SELECT id, email, role, region FROM users WHERE lower(email) = lower($1) LIMIT 1',
      [u.email]
    );
    if (found.rows[0]) {
      usersByEmail.set(u.email, found.rows[0]);
      continue;
    }
    const passwordHash = await hashPassword(demoPassword);
    const inserted = await pool.query(
      `INSERT INTO users (email, password_hash, nom, role, region, latitude, longitude)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (email) DO NOTHING
       RETURNING id, email, role, region`,
      [u.email.toLowerCase(), passwordHash, u.nom, u.role, u.region, u.latitude, u.longitude]
    );
    if (inserted.rows[0]) {
      usersByEmail.set(u.email, inserted.rows[0]);
      usersCreated += 1;
    } else {
      const retry = await pool.query(
        'SELECT id, email, role, region FROM users WHERE lower(email) = lower($1) LIMIT 1',
        [u.email]
      );
      usersByEmail.set(u.email, retry.rows[0]);
    }
  }

  const admin = usersByEmail.get('admin@projetagricole.sn');
  const agent = usersByEmail.get('agent@projetagricole.sn');
  const aminata = usersByEmail.get('aminata@ferme.sn');
  const ibrahima = usersByEmail.get('ibrahima@ferme.sn');

  // 2. Buckets & upload images MinIO depuis seed-assets/
  if (typeof minioAdapter.ensureBucket === 'function') {
    await minioAdapter.ensureBucket(buckets.bucketProduits);
    await minioAdapter.ensureBucket(buckets.bucketSignalements);
    await minioAdapter.ensureBucket(buckets.bucketDiagnostics);
  }

  const assetBuffers = new Map();
  let assetsUploaded = 0;
  for (const asset of SEED_ASSETS) {
    const filePath = path.join(assetsDir, asset.file);
    let buffer = assetBuffers.get(asset.file);
    if (!buffer) {
      buffer = await fs.readFile(filePath);
      assetBuffers.set(asset.file, buffer);
    }
    const targetBucket = buckets[asset.bucketKey] || asset.defaultBucket;
    await minioAdapter.putObject(targetBucket, asset.objectKey, buffer, 'image/jpeg');
    assetsUploaded += 1;
  }

  const getAssetSize = (objectKey) => {
    const meta = SEED_ASSETS.find((a) => a.objectKey === objectKey);
    const buf = meta ? assetBuffers.get(meta.file) : null;
    return buf ? buf.length : 1024;
  };

  // 3. 6 produits EN_VENTE + signalements EN_VENTE + signalement_images + stock_mouvements ENTREE
  let produitsCreated = 0;
  for (const prod of SEED_PRODUCTS) {
    const farmer = usersByEmail.get(prod.farmerEmail) || aminata;
    await pool.query(
      `INSERT INTO signalements (
         id, client_id, agent_id, titre, categorie, description,
         quantite_estimee, quantite_collectee, unite, prix_souhaite,
         region, latitude, longitude, statut, assigned_at, collected_at, published_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW(), NOW(), NOW())
       ON CONFLICT (id) DO NOTHING`,
      [
        prod.signalementId,
        farmer.id,
        agent.id,
        prod.titre,
        prod.categorie,
        prod.description,
        prod.stock,
        prod.stock,
        prod.unite,
        prod.prixUnitaire,
        prod.region,
        prod.latitude,
        prod.longitude,
        'EN_VENTE'
      ]
    );

    await pool.query(
      `INSERT INTO signalement_images (id, signalement_id, bucket, object_key, mime_type, size_bytes)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (bucket, object_key) DO NOTHING`,
      [
        prod.imageId,
        prod.signalementId,
        buckets.bucketProduits,
        prod.imageKey,
        'image/jpeg',
        getAssetSize(prod.imageKey)
      ]
    );

    const prodRes = await pool.query(
      `INSERT INTO produits_boutique (
         id, signalement_id, agent_id, titre, categorie, description,
         region, unite, prix_unitaire, stock_disponible, seuil_alerte,
         est_en_vente, image_bucket, image_object_key
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       ON CONFLICT (signalement_id) DO NOTHING
       RETURNING id`,
      [
        prod.produitId,
        prod.signalementId,
        agent.id,
        prod.titre,
        prod.categorie,
        prod.description,
        prod.region,
        prod.unite,
        prod.prixUnitaire,
        prod.stock,
        prod.seuilAlerte,
        true,
        buckets.bucketProduits,
        prod.imageKey
      ]
    );
    if (prodRes.rowCount > 0) produitsCreated += 1;

    await pool.query(
      `INSERT INTO stock_mouvements (
         id, produit_id, acteur_id, type_mouvement, quantite_delta,
         stock_avant, stock_apres, reference_type, reference_id, motif
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (id) DO NOTHING`,
      [
        prod.mouvementId,
        prod.produitId,
        agent.id,
        'ENTREE',
        prod.stock,
        0,
        prod.stock,
        'SIGNALEMENT',
        prod.signalementId,
        'Collecte initiale (seed démo)'
      ]
    );
  }

  // 4. 3 signalements actifs (SIGNALE, ASSIGNE, COLLECTE_STOCKEE) + images MinIO
  let signalementsActifsCreated = 0;
  for (const sig of SEED_ACTIVE_SIGNALEMENTS) {
    const farmer = usersByEmail.get(sig.farmerEmail) || aminata;
    const assignedAt =
      sig.statut === 'ASSIGNE' || sig.statut === 'COLLECTE_STOCKEE' ? new Date().toISOString() : null;
    const collectedAt = sig.statut === 'COLLECTE_STOCKEE' ? new Date().toISOString() : null;

    const sigRes = await pool.query(
      `INSERT INTO signalements (
         id, client_id, agent_id, titre, categorie, description,
         quantite_estimee, quantite_collectee, unite, prix_souhaite,
         region, latitude, longitude, statut,
         assigned_at, collected_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       ON CONFLICT (id) DO NOTHING
       RETURNING id`,
      [
        sig.id,
        farmer.id,
        sig.withAgent ? agent.id : null,
        sig.titre,
        sig.categorie,
        sig.description,
        sig.quantiteEstimee,
        sig.quantiteCollectee,
        sig.unite,
        sig.prixSouhaite,
        sig.region,
        sig.latitude,
        sig.longitude,
        sig.statut,
        assignedAt,
        collectedAt
      ]
    );
    if (sigRes.rowCount > 0) signalementsActifsCreated += 1;

    await pool.query(
      `INSERT INTO signalement_images (id, signalement_id, bucket, object_key, mime_type, size_bytes)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (bucket, object_key) DO NOTHING`,
      [
        sig.imageId,
        sig.id,
        buckets.bucketSignalements,
        sig.imageKey,
        'image/jpeg',
        getAssetSize(sig.imageKey)
      ]
    );

    if (sig.statut === 'COLLECTE_STOCKEE' && sig.produitId) {
      await pool.query(
        `INSERT INTO produits_boutique (
           id, signalement_id, agent_id, titre, categorie, description,
           region, unite, prix_unitaire, stock_disponible, seuil_alerte,
           est_en_vente, image_bucket, image_object_key
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         ON CONFLICT (signalement_id) DO NOTHING`,
        [
          sig.produitId,
          sig.id,
          agent.id,
          sig.titre,
          sig.categorie,
          sig.description,
          sig.region,
          sig.unite,
          sig.prixSouhaite,
          sig.quantiteCollectee,
          10,
          false,
          buckets.bucketSignalements,
          sig.imageKey
        ]
      );

      await pool.query(
        `INSERT INTO stock_mouvements (
           id, produit_id, acteur_id, type_mouvement, quantite_delta,
           stock_avant, stock_apres, reference_type, reference_id, motif
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (id) DO NOTHING`,
        [
          sig.mouvementId,
          sig.produitId,
          agent.id,
          'ENTREE',
          sig.quantiteCollectee,
          0,
          sig.quantiteCollectee,
          'SIGNALEMENT',
          sig.id,
          'Collecte en attente de publication (seed démo)'
        ]
      );
    }
  }

  // 5. Historique des prix (historique_prix)
  let prixInserted = 0;
  for (const serie of SEED_PRICE_HISTORY) {
    for (let i = 0; i < serie.prix.length; i += 1) {
      const res = await pool.query(
        `INSERT INTO historique_prix (culture, marche, region, prix_kg, date_releve)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (culture, marche, date_releve) DO NOTHING`,
        [serie.culture, serie.marche, serie.region, serie.prix[i], SEED_PRICE_DATES[i]]
      );
      if (res.rowCount > 0) prixInserted += 1;
    }
  }

  // 6. 2 prédictions de rendement (predictions_rendement)
  const seedPredictions = [
    {
      id: '30000000-0000-4000-8000-000000000101',
      userId: aminata.id,
      culture: 'MAIS',
      region: 'Thiès',
      latitude: 14.7886,
      longitude: -16.926,
      superficieHa: 2.5,
      rendementEstimeT: 8.0,
      confianceMinT: 7.2,
      confianceMaxT: 8.8,
      meteoSnapshot: { source: 'fallback', pluie_7j_mm: 22.0, temp_moy_c: 29.0, temp_max_c: 32.5 },
      facteurs: [
        { nom: 'Pluviométrie 7j', valeur: '22 mm', impact: 'Optimal' },
        { nom: 'Température moyenne', valeur: '29 °C', impact: 'Favorable' },
        { nom: 'Zone agro-écologique', valeur: 'Thiès', impact: 'Coefficient 1' }
      ]
    },
    {
      id: '30000000-0000-4000-8000-000000000102',
      userId: ibrahima.id,
      culture: 'ARACHIDE',
      region: 'Kaolack',
      latitude: 14.152,
      longitude: -16.0726,
      superficieHa: 4.0,
      rendementEstimeT: 6.528,
      confianceMinT: 5.875,
      confianceMaxT: 7.181,
      meteoSnapshot: { source: 'fallback', pluie_7j_mm: 18.0, temp_moy_c: 31.0, temp_max_c: 35.0 },
      facteurs: [
        { nom: 'Pluviométrie 7j', valeur: '18 mm', impact: 'Optimal' },
        { nom: 'Température moyenne', valeur: '31 °C', impact: 'Favorable' },
        { nom: 'Zone agro-écologique', valeur: 'Kaolack', impact: 'Coefficient 1.02' }
      ]
    }
  ];

  for (const pred of seedPredictions) {
    await pool.query(
      `INSERT INTO predictions_rendement (
         id, user_id, culture, region, latitude, longitude,
         superficie_ha, rendement_estime_t, confiance_min_t, confiance_max_t,
         meteo_snapshot, facteurs
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [
        pred.id,
        pred.userId,
        pred.culture,
        pred.region,
        pred.latitude,
        pred.longitude,
        pred.superficieHa,
        pred.rendementEstimeT,
        pred.confianceMinT,
        pred.confianceMaxT,
        JSON.stringify(pred.meteoSnapshot),
        JSON.stringify(pred.facteurs)
      ]
    );
  }

  // 7. 2 diagnostics maladies liés à seed-leaf.jpg (et seed-leaf-2.jpg pour respecter UNIQUE(image_bucket, image_object_key))
  const seedDiagnostics = [
    {
      id: '40000000-0000-4000-8000-000000000101',
      userId: aminata.id,
      culture: 'TOMATE',
      region: 'Thiès',
      latitude: 14.7886,
      longitude: -16.926,
      imageKey: 'seed-leaf.jpg',
      maladieDetectee: 'Mildiou',
      scoreConfiance: 0.87,
      recommandations: [
        'Éliminer et brûler les feuilles atteintes pour limiter la propagation fongique.',
        'Appliquer un traitement cuprique (bouillie bordelaise) en respectant les doses homologuées.',
        'Éviter l’arrosage par aspersion en fin de journée et espacer les plants.'
      ]
    },
    {
      id: '40000000-0000-4000-8000-000000000102',
      userId: ibrahima.id,
      culture: 'MAIS',
      region: 'Kaolack',
      latitude: 14.152,
      longitude: -16.0726,
      imageKey: 'seed-leaf-2.jpg',
      maladieDetectee: 'Helminthosporiose',
      scoreConfiance: 0.84,
      recommandations: [
        'Pratiquer une rotation culturale avec une légumineuse (arachide ou niébé).',
        'Enfouir les résidus de récolte infectés après la moisson.',
        'Utiliser des variétés tolérantes lors du prochain semis.'
      ]
    }
  ];

  for (const diag of seedDiagnostics) {
    await pool.query(
      `INSERT INTO diagnostics_maladies (
         id, user_id, culture, region, latitude, longitude,
         image_bucket, image_object_key, maladie_detectee, score_confiance, recommandations
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
       ON CONFLICT (image_bucket, image_object_key) DO NOTHING`,
      [
        diag.id,
        diag.userId,
        diag.culture,
        diag.region,
        diag.latitude,
        diag.longitude,
        buckets.bucketDiagnostics,
        diag.imageKey,
        diag.maladieDetectee,
        diag.scoreConfiance,
        JSON.stringify(diag.recommandations)
      ]
    );
  }

  // 8. 2 plans d'irrigation (plans_irrigation)
  const seedIrrigation = [
    {
      id: '50000000-0000-4000-8000-000000000101',
      userId: aminata.id,
      culture: 'TOMATE',
      humiditeSolPct: 25,
      latitude: 14.7886,
      longitude: -16.926,
      volumeMm: 6.5,
      creneauConseille: '06:00-08:00',
      justification:
        'Sol à 25% d’humidité, T° max 32°C et pluie prévue 0 mm : apport conseillé de 6.5 mm (6500 L sur 1000 m²) entre 06:00 et 08:00.',
      meteoSnapshot: { source: 'fallback', pluie_24h_mm: 0, temp_max_c: 32.0 }
    },
    {
      id: '50000000-0000-4000-8000-000000000102',
      userId: ibrahima.id,
      culture: 'OIGNON',
      humiditeSolPct: 32,
      latitude: 14.152,
      longitude: -16.0726,
      volumeMm: 5.2,
      creneauConseille: '06:00-08:00',
      justification:
        'Sol à 32% d’humidité à Kaolack, T° max 35°C : apport conseillé de 5.2 mm (5200 L sur 1000 m²) tôt le matin.',
      meteoSnapshot: { source: 'fallback', pluie_24h_mm: 0.5, temp_max_c: 35.0 }
    }
  ];

  for (const plan of seedIrrigation) {
    await pool.query(
      `INSERT INTO plans_irrigation (
         id, user_id, culture, humidite_sol_pct, latitude, longitude,
         volume_mm, creneau_conseille, justification, meteo_snapshot
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [
        plan.id,
        plan.userId,
        plan.culture,
        plan.humiditeSolPct,
        plan.latitude,
        plan.longitude,
        plan.volumeMm,
        plan.creneauConseille,
        plan.justification,
        JSON.stringify(plan.meteoSnapshot)
      ]
    );
  }

  // 9. 4 alertes géolocalisées (Louga, Thiès, Dakar, Saint-Louis)
  const seedAlertes = [
    {
      id: '60000000-0000-4000-8000-000000000101',
      userId: null,
      typeAlerte: 'SECHERESSE',
      severite: 'HAUTE',
      region: 'Louga',
      latitude: 15.6144,
      longitude: -16.2287,
      rayonKm: 25,
      titre: 'Alerte Sécheresse — Louga',
      message: 'Conditions sèches persistantes sur Louga : pluie 7j = 3.8 mm (< 5 mm) et T° max = 37.5°C. Activez le paillage et l’irrigation matinale.',
      metadata: { pluie_7j_mm: 3.8, temp_max_c: 37.5 }
    },
    {
      id: '60000000-0000-4000-8000-000000000102',
      userId: null,
      typeAlerte: 'MALADIE_ZONE',
      severite: 'HAUTE',
      region: 'Thiès',
      latitude: 14.7886,
      longitude: -16.926,
      rayonKm: 20,
      titre: 'Foyer Mildiou détecté — Thiès',
      message: 'Plusieurs cas de Mildiou signalés sur les parcelles de tomates des Niayes dans un rayon de 20 km. Inspectez vos feuilles et appliquez un traitement cuprique.',
      metadata: { maladie: 'Mildiou', culture: 'TOMATE', nombre_cas: 4 }
    },
    {
      id: '60000000-0000-4000-8000-000000000103',
      userId: null,
      typeAlerte: 'PRIX_FAVORABLE',
      severite: 'INFO',
      region: 'Dakar',
      latitude: 14.7167,
      longitude: -17.4677,
      rayonKm: 30,
      titre: 'Prix favorable OIGNON — Marché de Dakar',
      message: 'Tendance haussière confirmée sur Dakar : prix projeté à 495 FCFA/kg (+3.1% à J+7). Fenêtre optimale de mise en vente.',
      metadata: { culture: 'OIGNON', marche: 'Dakar', prix_projete_kg: 495 }
    },
    {
      id: '60000000-0000-4000-8000-000000000104',
      userId: null,
      typeAlerte: 'METEO_DANGEREUSE',
      severite: 'CRITIQUE',
      region: 'Saint-Louis',
      latitude: 16.0179,
      longitude: -16.4896,
      rayonKm: 25,
      titre: 'Alerte Vents Forts & Orage — Saint-Louis',
      message: 'Rafales attendues > 60 km/h dans la Vallée du Fleuve. Sécurisez les serres, pépinières et stocks de riz récoltés.',
      metadata: { vent_kmh: 64, pluie_24h_mm: 52 }
    },
    {
      id: '60000000-0000-4000-8000-000000000105',
      userId: aminata.id,
      typeAlerte: 'PRIX_FAVORABLE',
      severite: 'INFO',
      region: 'Thiès',
      latitude: 14.7886,
      longitude: -16.926,
      rayonKm: 20,
      titre: 'Fenêtre de vente optimale — Oignons & Tomates',
      message: 'Vos lots publiés en boutique bénéficient d’une forte demande sur Thiès et Dakar.',
      metadata: { culture: 'OIGNON', marche: 'Dakar' }
    },
    {
      id: '60000000-0000-4000-8000-000000000106',
      userId: agent.id,
      typeAlerte: 'STOCK_BAS',
      severite: 'AVERTISSEMENT',
      region: 'Thiès',
      latitude: 14.7886,
      longitude: -16.926,
      rayonKm: 20,
      titre: 'Stock bas : Tomates Roma des Niayes (8 kg)',
      message: 'Le produit Tomates Roma des Niayes est sous le seuil de 10 kg. Planifiez une nouvelle collecte terrain.',
      metadata: { produit_id: '10000000-0000-4000-8000-000000000305', stock: 8, seuil: 10 }
    }
  ];

  for (const alerte of seedAlertes) {
    await pool.query(
      `INSERT INTO alertes (
         id, user_id, type_alerte, severite, region, latitude, longitude,
         rayon_km, titre, message, metadata
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [
        alerte.id,
        alerte.userId,
        alerte.typeAlerte,
        alerte.severite,
        alerte.region,
        alerte.latitude,
        alerte.longitude,
        alerte.rayonKm,
        alerte.titre,
        alerte.message,
        JSON.stringify(alerte.metadata)
      ]
    );
  }

  // 8. Commandes de démonstration + mouvements SORTIE (pour Aminata & Ibrahima + suivi Agent)
  const seedCommandes = [
    {
      id: '70000000-0000-4000-8000-000000000101',
      ligneId: '70000000-0000-4000-8000-000000000201',
      mouvementId: '70000000-0000-4000-8000-000000000301',
      clientId: aminata.id,
      produitId: '10000000-0000-4000-8000-000000000303',
      quantite: 15,
      prixUnitaire: 430,
      stockAvant: 365,
      stockApres: 350
    },
    {
      id: '70000000-0000-4000-8000-000000000102',
      ligneId: '70000000-0000-4000-8000-000000000202',
      mouvementId: '70000000-0000-4000-8000-000000000302',
      clientId: ibrahima.id,
      produitId: '10000000-0000-4000-8000-000000000301',
      quantite: 10,
      prixUnitaire: 650,
      stockAvant: 130,
      stockApres: 120
    }
  ];

  for (const cmd of seedCommandes) {
    const sousTotal = cmd.quantite * cmd.prixUnitaire;
    const cmdRes = await pool.query(
      `INSERT INTO commandes (id, client_id, statut, montant_total)
       VALUES ($1, $2, 'CONFIRMEE', $3)
       ON CONFLICT (id) DO NOTHING
       RETURNING id`,
      [cmd.id, cmd.clientId, sousTotal]
    );
    if (cmdRes.rows.length > 0) {
      await pool.query(
        `INSERT INTO commande_lignes (id, commande_id, produit_id, quantite, prix_unitaire, sous_total)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO NOTHING`,
        [cmd.ligneId, cmd.id, cmd.produitId, cmd.quantite, cmd.prixUnitaire, sousTotal]
      );
      await pool.query(
        `INSERT INTO stock_mouvements (
           id, produit_id, acteur_id, type_mouvement, quantite_delta,
           stock_avant, stock_apres, reference_type, reference_id, motif
         )
         VALUES ($1, $2, $3, 'SORTIE', $4, $5, $6, 'COMMANDE', $7, 'Commande boutique démo')
         ON CONFLICT (id) DO NOTHING`,
        [cmd.mouvementId, cmd.produitId, cmd.clientId, -cmd.quantite, cmd.stockAvant, cmd.stockApres, cmd.id]
      );
    }
  }

  // 9. Journal d'audit initial pour ADMIN (idempotent via vérification entite_id)
  const existingAudit = await pool.query(
    `SELECT 1 FROM audit_logs WHERE action = 'DEMO_SEED_APPLIED' LIMIT 1`
  );
  if (existingAudit.rows.length === 0) {
    const seedAudits = [
      { acteurId: admin.id, role: 'ADMIN', action: 'DEMO_SEED_APPLIED', entiteType: 'SYSTEME', entiteId: 'seed-v2', details: { produits: 6, alertes: 6 } },
      { acteurId: agent.id, role: 'AGENT_TERRAIN', action: 'PRODUIT_PUBLIE', entiteType: 'PRODUIT', entiteId: '10000000-0000-4000-8000-000000000301', details: { titre: 'Mangues Kent Bio de Casamance', prix_unitaire: 650 } },
      { acteurId: agent.id, role: 'AGENT_TERRAIN', action: 'SIGNALEMENT_COLLECTE', entiteType: 'SIGNALEMENT', entiteId: '20000000-0000-4000-8000-000000000103', details: { quantite_collectee: 115 } },
      { acteurId: aminata.id, role: 'AGRICULTEUR', action: 'COMMANDE_CREEE', entiteType: 'COMMANDE', entiteId: '70000000-0000-4000-8000-000000000101', details: { montant_total: 6450 } }
    ];
    for (const entry of seedAudits) {
      await pool.query(
        `INSERT INTO audit_logs (acteur_id, acteur_role, action, entite_type, entite_id, resultat, details)
         VALUES ($1, $2, $3, $4, $5, 'SUCCES', $6::jsonb)`,
        [entry.acteurId, entry.role, entry.action, entry.entiteType, entry.entiteId, JSON.stringify(entry.details)]
      );
    }
  }

  return {
    seeded: true,
    usersCreated,
    assetsUploaded,
    produitsCreated,
    signalementsActifsCreated,
    prixInserted
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.env.ENABLE_DEMO_SEED !== 'true') {
    console.log('Seed ignoré : ENABLE_DEMO_SEED !== true');
  } else {
    const config = loadConfig();
    const pool = createPool(config.dbUrl);
    try {
      const minioEnabled =
        process.env.MINIO_ENABLED !== 'false' &&
        Boolean(config.minio.accessKey && config.minio.secretKey);
      const minioAdapter = minioEnabled
        ? await createMinioAdapter(config.minio)
        : createMockMinioAdapter();
      if (!minioEnabled) {
        console.warn('MinIO désactivé : seed des données PostgreSQL uniquement.');
      }
      const result = await runFullSeed({ pool, minioAdapter, config, env: process.env });
      console.log('Seed complet résultat:', result);
    } finally {
      await pool.end();
    }
  }
}
