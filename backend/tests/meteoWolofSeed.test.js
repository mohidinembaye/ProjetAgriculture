import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTestServer, registerAndLogin } from './helpers/testApp.js';
import { createWeatherAdapter } from '../src/adapters/weatherAdapter.js';
import { createMockMinioAdapter } from '../src/adapters/minioAdapter.js';
import { runSeed, runFullSeed } from '../src/db/seed.js';
import { createMemoryStores } from '../src/store/memoryStores.js';
import { verifyPassword } from '../src/services/authService.js';
import { detectCrop, detectRegion } from '../src/ai/wolofAssistant.js';
import { createImageMetaStore } from '../src/store/imageMetaStore.js';
import { createImageService } from '../src/services/imageService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_ASSETS_DIR = path.resolve(__dirname, '../seed-assets');

function createMockOpenMeteoAdapter({ fail = false } = {}) {
  return createWeatherAdapter({
    fetchFn: async () => {
      if (fail) {
        throw new Error('Offline simulated');
      }
      return {
        ok: true,
        json: async () => ({
          current: {
            temperature_2m: 31.4,
            relative_humidity_2m: 58,
            wind_speed_10m: 19.5,
            precipitation: 0,
            weather_code: 1
          },
          daily: {
            time: [
              '2026-04-01',
              '2026-04-02',
              '2026-04-03',
              '2026-04-04',
              '2026-04-05',
              '2026-04-06',
              '2026-04-07'
            ],
            temperature_2m_max: [33, 34, 32, 31, 33, 35, 34],
            temperature_2m_min: [23, 24, 22, 22, 23, 24, 23],
            temperature_2m_mean: [28, 29, 27, 26.5, 28, 29.5, 28.5],
            precipitation_sum: [0, 2.5, 6.0, 1.5, 0, 0, 4.0],
            relative_humidity_2m_mean: [58, 64, 72, 66, 60, 55, 63],
            weather_code: [1, 2, 61, 51, 0, 0, 61]
          }
        })
      };
    }
  });
}

/**
 * Pool PostgreSQL mocké avec suivi des tables et contraintes UNIQUE / ON CONFLICT
 * pour vérifier l'idempotence réelle de runFullSeed().
 */
function createSeedMockPool() {
  const tables = {
    users: [],
    signalements: [],
    signalement_images: [],
    produits_boutique: [],
    stock_mouvements: [],
    historique_prix: [],
    predictions_rendement: [],
    diagnostics_maladies: [],
    plans_irrigation: [],
    alertes: [],
    commandes: [],
    commande_lignes: [],
    audit_logs: []
  };

  let idSeq = 1;
  const genUuid = () => {
    const hex = String(idSeq++).padStart(12, '0');
    return `99999999-0000-4000-8000-${hex}`;
  };

  const query = async (sql, params = []) => {
    const norm = sql.replace(/\s+/g, ' ').trim();

    if (/^(BEGIN|COMMIT|ROLLBACK)$/i.test(norm)) {
      return { rows: [], rowCount: 0 };
    }

    // SELECT users by email
    if (/^SELECT .* FROM users WHERE lower\(email\) = lower\(\$1\)/i.test(norm)) {
      const email = String(params[0]).toLowerCase();
      const found = tables.users.find((u) => u.email.toLowerCase() === email);
      return { rows: found ? [{ ...found }] : [], rowCount: found ? 1 : 0 };
    }

    // INSERT INTO users
    if (/^INSERT INTO users/i.test(norm)) {
      const email = String(params[0]).toLowerCase();
      const existing = tables.users.find((u) => u.email.toLowerCase() === email);
      if (existing) {
        if (/ON CONFLICT/i.test(norm)) {
          return { rows: [], rowCount: 0 };
        }
        throw new Error(`Duplicate email: ${email}`);
      }
      const row = {
        id: genUuid(),
        email,
        password_hash: params[1],
        nom: params[2],
        role: params[3],
        region: params[4] ?? null,
        latitude: params[5] ?? null,
        longitude: params[6] ?? null,
        is_active: true
      };
      tables.users.push(row);
      return { rows: [{ ...row }], rowCount: 1 };
    }

    // INSERT INTO signalements
    if (/^INSERT INTO signalements/i.test(norm)) {
      const id = params[0];
      if (tables.signalements.some((s) => s.id === id)) {
        if (/ON CONFLICT/i.test(norm)) return { rows: [], rowCount: 0 };
        throw new Error(`Duplicate signalement id: ${id}`);
      }
      const row = {
        id,
        client_id: params[1],
        agent_id: params[2],
        titre: params[3],
        categorie: params[4],
        description: params[5],
        quantite_estimee: params[6],
        quantite_collectee: params[7],
        unite: params[8],
        prix_souhaite: params[9],
        region: params[10],
        latitude: params[11],
        longitude: params[12],
        statut: params[13]
      };
      tables.signalements.push(row);
      return { rows: [{ ...row }], rowCount: 1 };
    }

    // INSERT INTO signalement_images
    if (/^INSERT INTO signalement_images/i.test(norm)) {
      const [id, signalement_id, bucket, object_key, mime_type, size_bytes] = params;
      if (
        tables.signalement_images.some(
          (i) => i.id === id || (i.bucket === bucket && i.object_key === object_key)
        )
      ) {
        if (/ON CONFLICT/i.test(norm)) return { rows: [], rowCount: 0 };
        throw new Error(`Duplicate signalement_images (${bucket}, ${object_key})`);
      }
      const row = { id, signalement_id, bucket, object_key, mime_type, size_bytes };
      tables.signalement_images.push(row);
      return { rows: [{ ...row }], rowCount: 1 };
    }

    // INSERT INTO produits_boutique
    if (/^INSERT INTO produits_boutique/i.test(norm)) {
      const [
        id,
        signalement_id,
        agent_id,
        titre,
        categorie,
        description,
        region,
        unite,
        prix_unitaire,
        stock_disponible,
        seuil_alerte,
        est_en_vente,
        image_bucket,
        image_object_key
      ] = params;
      if (
        tables.produits_boutique.some(
          (p) => p.id === id || p.signalement_id === signalement_id
        )
      ) {
        if (/ON CONFLICT/i.test(norm)) return { rows: [], rowCount: 0 };
        throw new Error(`Duplicate produits_boutique (${signalement_id})`);
      }
      const row = {
        id,
        signalement_id,
        agent_id,
        titre,
        categorie,
        description,
        region,
        unite,
        prix_unitaire,
        stock_disponible,
        seuil_alerte,
        est_en_vente,
        image_bucket,
        image_object_key
      };
      tables.produits_boutique.push(row);
      return { rows: [{ ...row }], rowCount: 1 };
    }

    // INSERT INTO stock_mouvements
    if (/^INSERT INTO stock_mouvements/i.test(norm)) {
      const [
        id,
        produit_id,
        acteur_id,
        type_mouvement,
        quantite_delta,
        stock_avant,
        stock_apres,
        reference_type,
        reference_id,
        motif
      ] = params;
      if (tables.stock_mouvements.some((m) => m.id === id)) {
        if (/ON CONFLICT/i.test(norm)) return { rows: [], rowCount: 0 };
        throw new Error(`Duplicate stock_mouvements id: ${id}`);
      }
      const row = {
        id,
        produit_id,
        acteur_id,
        type_mouvement,
        quantite_delta,
        stock_avant,
        stock_apres,
        reference_type,
        reference_id,
        motif
      };
      tables.stock_mouvements.push(row);
      return { rows: [{ ...row }], rowCount: 1 };
    }

    // INSERT INTO historique_prix
    if (/^INSERT INTO historique_prix/i.test(norm)) {
      const [culture, marche, region, prix_kg, date_releve] = params;
      if (
        tables.historique_prix.some(
          (h) => h.culture === culture && h.marche === marche && h.date_releve === date_releve
        )
      ) {
        if (/ON CONFLICT/i.test(norm)) return { rows: [], rowCount: 0 };
        throw new Error(`Duplicate historique_prix (${culture}, ${marche}, ${date_releve})`);
      }
      const row = { culture, marche, region, prix_kg, date_releve };
      tables.historique_prix.push(row);
      return { rows: [{ ...row }], rowCount: 1 };
    }

    // INSERT INTO predictions_rendement
    if (/^INSERT INTO predictions_rendement/i.test(norm)) {
      const id = params[0];
      if (tables.predictions_rendement.some((p) => p.id === id)) {
        if (/ON CONFLICT/i.test(norm)) return { rows: [], rowCount: 0 };
        throw new Error(`Duplicate prediction id: ${id}`);
      }
      const row = {
        id,
        user_id: params[1],
        culture: params[2],
        region: params[3],
        latitude: params[4],
        longitude: params[5],
        superficie_ha: params[6],
        rendement_estime_t: params[7],
        confiance_min_t: params[8],
        confiance_max_t: params[9],
        meteo_snapshot: params[10],
        facteurs: params[11]
      };
      tables.predictions_rendement.push(row);
      return { rows: [{ ...row }], rowCount: 1 };
    }

    // INSERT INTO diagnostics_maladies
    if (/^INSERT INTO diagnostics_maladies/i.test(norm)) {
      const [
        id,
        user_id,
        culture,
        region,
        latitude,
        longitude,
        image_bucket,
        image_object_key,
        maladie_detectee,
        score_confiance,
        recommandations
      ] = params;
      if (
        tables.diagnostics_maladies.some(
          (d) =>
            d.id === id ||
            (d.image_bucket === image_bucket && d.image_object_key === image_object_key)
        )
      ) {
        if (/ON CONFLICT/i.test(norm)) return { rows: [], rowCount: 0 };
        throw new Error(`Duplicate diagnostic (${image_bucket}, ${image_object_key})`);
      }
      const row = {
        id,
        user_id,
        culture,
        region,
        latitude,
        longitude,
        image_bucket,
        image_object_key,
        maladie_detectee,
        score_confiance,
        recommandations
      };
      tables.diagnostics_maladies.push(row);
      return { rows: [{ ...row }], rowCount: 1 };
    }

    // INSERT INTO plans_irrigation
    if (/^INSERT INTO plans_irrigation/i.test(norm)) {
      const id = params[0];
      if (tables.plans_irrigation.some((p) => p.id === id)) {
        if (/ON CONFLICT/i.test(norm)) return { rows: [], rowCount: 0 };
        throw new Error(`Duplicate plan_irrigation id: ${id}`);
      }
      const row = {
        id,
        user_id: params[1],
        culture: params[2],
        humidite_sol_pct: params[3],
        latitude: params[4],
        longitude: params[5],
        volume_mm: params[6],
        creneau_conseille: params[7],
        justification: params[8],
        meteo_snapshot: params[9]
      };
      tables.plans_irrigation.push(row);
      return { rows: [{ ...row }], rowCount: 1 };
    }

    // INSERT INTO alertes
    if (/^INSERT INTO alertes/i.test(norm)) {
      const id = params[0];
      if (tables.alertes.some((a) => a.id === id)) {
        if (/ON CONFLICT/i.test(norm)) return { rows: [], rowCount: 0 };
        throw new Error(`Duplicate alerte id: ${id}`);
      }
      const row = {
        id,
        user_id: params[1],
        type_alerte: params[2],
        severite: params[3],
        region: params[4],
        latitude: params[5],
        longitude: params[6],
        rayon_km: params[7],
        titre: params[8],
        message: params[9],
        metadata: params[10]
      };
      tables.alertes.push(row);
      return { rows: [{ ...row }], rowCount: 1 };
    }

    // INSERT INTO commandes
    if (/^INSERT INTO commandes/i.test(norm)) {
      const id = params[0];
      if (tables.commandes.some((c) => c.id === id)) {
        if (/ON CONFLICT/i.test(norm)) return { rows: [], rowCount: 0 };
        throw new Error(`Duplicate commande id: ${id}`);
      }
      const row = { id, client_id: params[1], statut: 'CONFIRMEE', montant_total: params[2] };
      tables.commandes.push(row);
      return { rows: [{ ...row }], rowCount: 1 };
    }

    // INSERT INTO commande_lignes
    if (/^INSERT INTO commande_lignes/i.test(norm)) {
      const id = params[0];
      if (tables.commande_lignes.some((l) => l.id === id)) {
        if (/ON CONFLICT/i.test(norm)) return { rows: [], rowCount: 0 };
        throw new Error(`Duplicate commande_ligne id: ${id}`);
      }
      const row = { id, commande_id: params[1], produit_id: params[2], quantite: params[3], prix_unitaire: params[4], sous_total: params[5] };
      tables.commande_lignes.push(row);
      return { rows: [{ ...row }], rowCount: 1 };
    }

    // SELECT 1 FROM audit_logs
    if (/^SELECT 1 FROM audit_logs/i.test(norm)) {
      const found = tables.audit_logs.find((a) => a.action === 'DEMO_SEED_APPLIED');
      return { rows: found ? [{ '?column?': 1 }] : [], rowCount: found ? 1 : 0 };
    }

    // INSERT INTO audit_logs
    if (/^INSERT INTO audit_logs/i.test(norm)) {
      const row = { id: tables.audit_logs.length + 1, acteur_id: params[0], acteur_role: params[1], action: params[2], entite_type: params[3], entite_id: params[4], details: params[5] };
      tables.audit_logs.push(row);
      return { rows: [{ ...row }], rowCount: 1 };
    }

    throw new Error(`Mock pool SQL non géré: ${norm}`);
  };

  return {
    tables,
    query,
    async connect() {
      return { query, release() {} };
    }
  };
}

describe('Évolution 1 - Fix CORS multi-origines', () => {
  it('autorise chaque origine listée séparée par virgules et rejette les origines non listées', async () => {
    const srv = await createTestServer({
      config: {
        corsOrigin: 'http://localhost:8080, http://localhost:5173'
      }
    });
    try {
      const res8080 = await fetch(`${srv.baseUrl}/api/health`, {
        headers: { Origin: 'http://localhost:8080' }
      });
      assert.equal(res8080.status, 200);
      assert.equal(res8080.headers.get('access-control-allow-origin'), 'http://localhost:8080');

      const res5173 = await fetch(`${srv.baseUrl}/api/health`, {
        headers: { Origin: 'http://localhost:5173' }
      });
      assert.equal(res5173.status, 200);
      assert.equal(res5173.headers.get('access-control-allow-origin'), 'http://localhost:5173');

      const resEvil = await fetch(`${srv.baseUrl}/api/health`, {
        headers: { Origin: 'http://evil.example.com' }
      });
      assert.equal(resEvil.status, 200);
      assert.equal(resEvil.headers.get('access-control-allow-origin'), null);
    } finally {
      await srv.close();
    }
  });
});

describe('Évolution 2 - API Météo Live & Prévisions 7 jours', () => {
  it('GET /api/meteo retourne météo live enrichie + 7 jours de prévisions sans JWT', async () => {
    const srv = await createTestServer({
      weatherAdapter: createMockOpenMeteoAdapter({ fail: false })
    });
    try {
      const res = await fetch(`${srv.baseUrl}/api/meteo?lat=14.7886&lon=-16.926&region=Thiès`);
      assert.equal(res.status, 200);
      const body = await res.json();
      const meteo = body.meteo;

      assert.equal(meteo.source, 'live');
      assert.equal(meteo.region, 'Thiès');
      assert.equal(typeof meteo.temp_actuelle_c, 'number');
      assert.equal(typeof meteo.condition, 'string');
      assert.ok(meteo.condition.length > 0);
      assert.equal(typeof meteo.condition_wolof, 'string');
      assert.ok(meteo.condition_wolof.length > 0);
      assert.equal(typeof meteo.conseil_agricole, 'string');
      assert.ok(meteo.conseil_agricole.length > 0);

      assert.ok(Array.isArray(meteo.previsions_7j));
      assert.equal(meteo.previsions_7j.length, 7);
      for (const day of meteo.previsions_7j) {
        assert.equal(typeof day.jour, 'string');
        assert.match(day.date, /^\d{4}-\d{2}-\d{2}$/);
        assert.equal(typeof day.temp_max_c, 'number');
        assert.equal(typeof day.temp_min_c, 'number');
        assert.equal(typeof day.pluie_mm, 'number');
        assert.equal(typeof day.humidite_pct, 'number');
      }
    } finally {
      await srv.close();
    }
  });

  it('GET /api/meteo bascule sur fallback déterministe riche si Open-Meteo est hors-ligne', async () => {
    const srv = await createTestServer({
      weatherAdapter: createMockOpenMeteoAdapter({ fail: true })
    });
    try {
      const res = await fetch(`${srv.baseUrl}/api/meteo?lat=15.6144&lon=-16.2287&region=Louga`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.meteo.source, 'fallback');
      assert.equal(body.meteo.previsions_7j.length, 7);
      assert.ok(body.meteo.condition_wolof.length > 0);
      assert.ok(body.meteo.conseil_agricole.length > 0);

      // Accès direct par région sans lat/lon
      const resReg = await fetch(`${srv.baseUrl}/api/meteo?region=Dakar`);
      assert.equal(resReg.status, 200);
      const bodyReg = await resReg.json();
      assert.equal(bodyReg.meteo.region, 'Dakar');
      assert.equal(bodyReg.meteo.previsions_7j.length, 7);
    } finally {
      await srv.close();
    }
  });

  it('GET /api/meteo rejette coordonnées invalides ou manquantes avec 400', async () => {
    const srv = await createTestServer({
      weatherAdapter: createMockOpenMeteoAdapter({ fail: true })
    });
    try {
      for (const qs of [
        '?lat=95&lon=-16',
        '?lat=14.7&lon=200',
        '?lat=abc&lon=-16',
        '?lat=14.7',
        '',
        '?region=RegionInexistanteXYZ'
      ]) {
        const res = await fetch(`${srv.baseUrl}/api/meteo${qs}`);
        assert.equal(res.status, 400, `Attendu 400 pour /api/meteo${qs}, reçu ${res.status}`);
      }
    } finally {
      await srv.close();
    }
  });

  it('GET /api/meteo/zones retourne les 6 zones agricoles du Sénégal (public, FR & Wolof, niveau de risque)', async () => {
    const srv = await createTestServer({
      weatherAdapter: createMockOpenMeteoAdapter({ fail: true })
    });
    try {
      const res = await fetch(`${srv.baseUrl}/api/meteo/zones`);
      assert.equal(res.status, 200);
      const body = await res.json();

      assert.ok(Array.isArray(body.zones));
      assert.equal(body.zones.length, 6);

      const expectedRegions = ['Dakar', 'Thiès', 'Saint-Louis', 'Louga', 'Kaolack', 'Ziguinchor'];
      const actualRegions = body.zones.map((z) => z.region);
      for (const r of expectedRegions) {
        assert.ok(actualRegions.includes(r), `Zone manquante: ${r}`);
      }

      for (const zone of body.zones) {
        assert.equal(typeof zone.latitude, 'number');
        assert.equal(typeof zone.longitude, 'number');
        assert.ok(typeof zone.condition === 'string' && zone.condition.length > 0);
        assert.ok(typeof zone.condition_wolof === 'string' && zone.condition_wolof.length > 0);
        assert.ok(['FAIBLE', 'MODERE', 'ELEVE', 'CRITIQUE'].includes(zone.niveau_risque));
        assert.equal(zone.previsions_7j.length, 7);
      }
    } finally {
      await srv.close();
    }
  });
});

describe('Évolution 3 - Assistant IA Agricole en Wolof (Voix + Texte)', () => {
  it('comprend les questions en Wolof pour météo, prix, maladies, irrigation, rendement et boutique (sans JWT)', async () => {
    const srv = await createTestServer({
      weatherAdapter: createMockOpenMeteoAdapter({ fail: false })
    });
    try {
      // Préparer un produit en vente pour l'intention BOUTIQUE
      const agri = await registerAndLogin(srv.baseUrl, { email: 'wolof-agri@ferme.sn', nom: 'Modou' });
      const sig = await srv.stores.signalementStore.create({
        clientId: agri.user.id,
        titre: 'Arachide Coque de Kaolack',
        categorie: 'OLEAGINEUX',
        quantiteEstimee: 50,
        unite: 'kg',
        prixSouhaite: 525,
        region: 'Kaolack',
        latitude: 14.152,
        longitude: -16.0726
      });
      await srv.stores.signalementStore.assigner({ id: sig.id, agentId: agri.user.id });
      await srv.stores.signalementStore.collecter({ id: sig.id, agentId: agri.user.id, quantiteCollectee: 50, prixUnitaire: 525 });
      await srv.stores.signalementStore.publier({ id: sig.id, prixUnitaire: 525 });

      const cases = [
        {
          question: 'Naka taw bi ak naaj bi ci Cees tey ?',
          expectedIntent: 'METEO',
          expectedLang: 'wolof',
          checkData: (d) => assert.equal(d.region, 'Thiès')
        },
        {
          question: 'Ñaata la soble di jar ci Ndakaaru ? Ndax jaay bi baax na ?',
          expectedIntent: 'PRIX',
          expectedLang: 'wolof',
          checkData: (d) => {
            assert.equal(d.culture, 'OIGNON');
            assert.equal(d.region, 'Dakar');
            assert.ok(d.prevision.prix_projete_kg > 0);
          }
        },
        {
          question: 'Sama xob yi tamaate am nañu feebar, naka laa koy faj ?',
          expectedIntent: 'MALADIE',
          expectedLang: 'wolof',
          checkData: (d) => {
            assert.equal(d.culture, 'TOMATE');
            assert.equal(d.maladie.maladie_detectee, 'Mildiou');
          }
        },
        {
          question: 'Ñaata ndox laa war a suuxal sama tamaate ci Ndar ?',
          expectedIntent: 'IRRIGATION',
          expectedLang: 'wolof',
          checkData: (d) => {
            assert.equal(d.culture, 'TOMATE');
            assert.equal(d.region, 'Saint-Louis');
            assert.equal(typeof d.plan.volume_litres, 'number');
          }
        },
        {
          question: 'Ñaata ton mboq laa mën a góob ci 2.5 hectare ci Kaolack ?',
          expectedIntent: 'RENDEMENT',
          expectedLang: 'wolof',
          checkData: (d) => {
            assert.equal(d.culture, 'MAIS');
            assert.equal(d.region, 'Kaolack');
            assert.ok(d.prediction.rendement_estime_t > 0);
          }
        },
        {
          question: 'Lan mooy am ci boutique bi ngir jënd gerte ?',
          expectedIntent: 'BOUTIQUE',
          expectedLang: 'wolof',
          checkData: (d) => {
            assert.ok(Array.isArray(d.produits));
            assert.ok(d.produits.length >= 1);
          }
        }
      ];

      for (const tc of cases) {
        const res = await fetch(`${srv.baseUrl}/api/ia/assistant-wolof`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: tc.question })
        });
        assert.equal(res.status, 200, `Échec sur: ${tc.question}`);
        const body = await res.json();
        assert.equal(body.intention, tc.expectedIntent, `Intention attendue ${tc.expectedIntent} pour "${tc.question}", reçu ${body.intention}`);
        assert.equal(body.langue_detectee, tc.expectedLang, `Langue attendue ${tc.expectedLang} pour "${tc.question}", reçu ${body.langue_detectee}`);
        assert.equal(body.question_originale, tc.question);
        assert.ok(typeof body.reponse_wolof === 'string' && body.reponse_wolof.length > 10);
        assert.ok(typeof body.reponse_francais === 'string' && body.reponse_francais.length > 10);
        assert.ok(typeof body.texte_vocal === 'string' && body.texte_vocal.length > 10);
        assert.ok(Array.isArray(body.suggestions_wolof) && body.suggestions_wolof.length >= 2);
        tc.checkData(body.donnees_associees);
      }
    } finally {
      await srv.close();
    }
  });

  it('comprend les questions en Français et évite le faux positif de la conjonction "mais"', async () => {
    const srv = await createTestServer({
      weatherAdapter: createMockOpenMeteoAdapter({ fail: false })
    });
    try {
      const resPrix = await fetch(`${srv.baseUrl}/api/ia/assistant-wolof`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'Quel est le prix des mangues à Ziguinchor ?' })
      });
      assert.equal(resPrix.status, 200);
      const bodyPrix = await resPrix.json();
      assert.equal(bodyPrix.intention, 'PRIX');
      assert.equal(bodyPrix.langue_detectee, 'francais');
      assert.equal(bodyPrix.donnees_associees.culture, 'MANGUE');
      assert.equal(bodyPrix.donnees_associees.region, 'Ziguinchor');

      const resMeteo = await fetch(`${srv.baseUrl}/api/ia/assistant-wolof`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'Bonjour, mais quelle météo fait-il à Dakar demain ?' })
      });
      assert.equal(resMeteo.status, 200);
      const bodyMeteo = await resMeteo.json();
      assert.equal(bodyMeteo.intention, 'METEO');
      assert.equal(bodyMeteo.donnees_associees.region, 'Dakar');
      assert.equal(bodyMeteo.donnees_associees.culture, undefined);

      // Reconnaissance complète des 7 cultures en Wolof et des 6 régions
      assert.equal(detectCrop('tamaate bu baax'), 'TOMATE');
      assert.equal(detectCrop('soble bu xonk'), 'OIGNON');
      assert.equal(detectCrop('mboq ci tool bi'), 'MAIS');
      assert.equal(detectCrop('mbaxal bu bees'), 'MAIS');
      assert.equal(detectCrop('ceeb bu neex'), 'RIZ');
      assert.equal(detectCrop('maalo ci Ndar'), 'RIZ');
      assert.equal(detectCrop('gerte bu baax'), 'ARACHIDE');
      assert.equal(detectCrop('dugub souna'), 'MIL');
      assert.equal(detectCrop('màngo Casamance'), 'MANGUE');

      assert.equal(detectRegion('ci Dakar')?.region, 'Dakar');
      assert.equal(detectRegion('ci Cees')?.region, 'Thiès');
      assert.equal(detectRegion('ci Ndar')?.region, 'Saint-Louis');
      assert.equal(detectRegion('ci Louga')?.region, 'Louga');
      assert.equal(detectRegion('ci Kaolack')?.region, 'Kaolack');
      assert.equal(detectRegion('ci Ziguinchor')?.region, 'Ziguinchor');

      // Utilisateur connecté : utilise la région du profil par défaut si non précisée
      const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'ziguinchor-agri@ferme.sn',
          password: 'Password@2026!',
          nom: 'Moussa Casamance',
          region: 'Ziguinchor'
        })
      });
      const regData = await regRes.json();
      const authMeteoRes = await fetch(`${srv.baseUrl}/api/ia/assistant-wolof`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${regData.token}`
        },
        body: JSON.stringify({ question: 'Naka taw bi tey ?' })
      });
      assert.equal(authMeteoRes.status, 200);
      const authMeteoBody = await authMeteoRes.json();
      assert.equal(authMeteoBody.intention, 'METEO');
      assert.equal(authMeteoBody.donnees_associees.region, 'Ziguinchor');
    } finally {
      await srv.close();
    }
  });

  it('rejette avec 400 une question vide, absente ou > 1000 caractères et 401 un JWT falsifié', async () => {
    const srv = await createTestServer();
    try {
      for (const payload of [{}, { question: '' }, { question: '    ' }, { question: 'a'.repeat(1001) }]) {
        const res = await fetch(`${srv.baseUrl}/api/ia/assistant-wolof`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        assert.equal(res.status, 400);
      }

      const badAuth = await fetch(`${srv.baseUrl}/api/ia/assistant-wolof`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer invalid.jwt.token'
        },
        body: JSON.stringify({ question: 'Naka taw bi ci Dakar ?' })
      });
      assert.equal(badAuth.status, 401);
    } finally {
      await srv.close();
    }
  });

  it('valide les coordonnées partielles/invalides (400 INVALID_COORDINATES) et garde la région détectée prioritaire sur explicitLat/Lon', async () => {
    const weatherCalls = [];
    const baseAdapter = createMockOpenMeteoAdapter({ fail: false });
    const spyWeatherAdapter = {
      async getWeather(coords) {
        weatherCalls.push(coords);
        return baseAdapter.getWeather(coords);
      }
    };

    const srv = await createTestServer({ weatherAdapter: spyWeatherAdapter });
    try {
      // (a) Coordonnée partielle / invalide -> 400 INVALID_COORDINATES
      const partialLatRes = await fetch(`${srv.baseUrl}/api/ia/assistant-wolof`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'Naka taw bi ?', latitude: 999 })
      });
      assert.equal(partialLatRes.status, 400);
      const partialLatBody = await partialLatRes.json();
      assert.equal(partialLatBody.code, 'INVALID_COORDINATES');

      const partialLonRes = await fetch(`${srv.baseUrl}/api/ia/assistant-wolof`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'Naka taw bi ?', longitude: -16.926 })
      });
      assert.equal(partialLonRes.status, 400);
      const partialLonBody = await partialLonRes.json();
      assert.equal(partialLonBody.code, 'INVALID_COORDINATES');

      // (b) Région détectée dans la question (Ziguinchor) prioritaire sur les coordonnées Thiès par défaut
      weatherCalls.length = 0;
      const zigRes = await fetch(`${srv.baseUrl}/api/ia/assistant-wolof`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: 'Naka taw bi ci Ziguinchor ?',
          latitude: 14.7886,
          longitude: -16.926
        })
      });
      assert.equal(zigRes.status, 200);
      const zigBody = await zigRes.json();
      assert.equal(zigBody.donnees_associees.region, 'Ziguinchor');
      assert.equal(weatherCalls.length, 1);
      assert.equal(weatherCalls[0].latitude, 12.5681);
      assert.equal(weatherCalls[0].longitude, -16.2719);

      // (c) Sans région dans la question, les coordonnées explicites valides sont bien utilisées
      weatherCalls.length = 0;
      const gpsRes = await fetch(`${srv.baseUrl}/api/ia/assistant-wolof`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: 'Naka taw bi tey ?',
          latitude: 14.7167,
          longitude: -17.4677
        })
      });
      assert.equal(gpsRes.status, 200);
      assert.equal(weatherCalls.length, 1);
      assert.equal(weatherCalls[0].latitude, 14.7167);
      assert.equal(weatherCalls[0].longitude, -17.4677);
    } finally {
      await srv.close();
    }
  });
});

describe('Évolution 4 - Seeder complet PostgreSQL + MinIO (idempotence & sécurité)', () => {
  it('refuse de seeder si ENABLE_DEMO_SEED !== "true" et lève erreur si DEMO_SEED_PASSWORD manque', async () => {
    const pool = createSeedMockPool();
    const minioAdapter = createMockMinioAdapter();

    const skipped = await runFullSeed({
      pool,
      minioAdapter,
      env: { ENABLE_DEMO_SEED: 'false' },
      assetsDir: SEED_ASSETS_DIR
    });
    assert.equal(skipped.seeded, false);
    assert.equal(pool.tables.users.length, 0);
    assert.equal(minioAdapter.objects.size, 0);

    await assert.rejects(
      () =>
        runFullSeed({
          pool,
          minioAdapter,
          env: { ENABLE_DEMO_SEED: 'true' },
          assetsDir: SEED_ASSETS_DIR
        }),
      /DEMO_SEED_PASSWORD/
    );
  });

  it('runFullSeed peuple toutes les tables + MinIO et reste strictement idempotent sur relance', async () => {
    const pool = createSeedMockPool();
    const minioAdapter = createMockMinioAdapter();
    const env = {
      ENABLE_DEMO_SEED: 'true',
      DEMO_SEED_PASSWORD: 'DemoPassword@2026!'
    };

    const first = await runFullSeed({
      pool,
      minioAdapter,
      config: {
        minio: {
          bucketProduits: 'produits',
          bucketSignalements: 'signalements',
          bucketDiagnostics: 'diagnostics'
        }
      },
      env,
      assetsDir: SEED_ASSETS_DIR
    });

    assert.equal(first.seeded, true);

    // 5 utilisateurs attendus (aucun mot de passe en clair)
    assert.equal(pool.tables.users.length, 5);
    const emails = pool.tables.users.map((u) => u.email).sort();
    assert.deepEqual(emails, [
      'admin@projetagricole.sn',
      'agent@projetagricole.sn',
      'aminata@ferme.sn',
      'client@projetagricole.sn',
      'ibrahima@ferme.sn'
    ]);
    for (const u of pool.tables.users) {
      assert.match(u.password_hash, /^[0-9a-f]{32}:[0-9a-f]{128}$/);
      assert.ok(!u.password_hash.includes('DemoPassword@2026!'));
      assert.equal(await verifyPassword('DemoPassword@2026!', u.password_hash), true);
    }

    // 8 images clés présentes dans MinIO
    for (const key of [
      'produits/seed-mangues.jpg',
      'produits/seed-oignons.jpg',
      'produits/seed-riz.jpg',
      'produits/seed-mil.jpg',
      'produits/seed-tomates.jpg',
      'produits/seed-arachide.jpg',
      'signalements/seed-parcelle.jpg',
      'diagnostics/seed-leaf.jpg'
    ]) {
      assert.ok(minioAdapter.objects.has(key), `Objet MinIO manquant: ${key}`);
      assert.ok(minioAdapter.objects.get(key).buffer.length > 1000);
    }

    // 6 produits EN_VENTE dont au moins 1 à stock bas (8 <= 10)
    const produitsEnVente = pool.tables.produits_boutique.filter((p) => p.est_en_vente === true);
    assert.equal(produitsEnVente.length, 6);
    assert.ok(
      produitsEnVente.some((p) => Number(p.stock_disponible) === 8 && Number(p.seuil_alerte) === 10),
      'Un produit à stock bas (8 <= 10) doit être présent'
    );

    // 3 signalements actifs (SIGNALE, ASSIGNE, COLLECTE_STOCKEE) + 6 EN_VENTE = 9
    assert.equal(pool.tables.signalements.filter((s) => s.statut === 'EN_VENTE').length, 6);
    assert.equal(pool.tables.signalements.filter((s) => s.statut === 'SIGNALE').length, 1);
    assert.equal(pool.tables.signalements.filter((s) => s.statut === 'ASSIGNE').length, 1);
    assert.equal(pool.tables.signalements.filter((s) => s.statut === 'COLLECTE_STOCKEE').length, 1);

    // Mouvements ENTREE+SORTIE, historique prix, IA, 6 alertes, 2 commandes, 4 audits
    assert.ok(pool.tables.stock_mouvements.length >= 8);
    assert.ok(pool.tables.historique_prix.length >= 12);
    assert.equal(pool.tables.predictions_rendement.length, 2);
    assert.equal(pool.tables.diagnostics_maladies.length, 2);
    assert.equal(pool.tables.plans_irrigation.length, 2);
    assert.equal(pool.tables.alertes.length, 6);
    assert.equal(pool.tables.commandes.length, 2);
    assert.equal(pool.tables.commande_lignes.length, 2);
    assert.equal(pool.tables.audit_logs.length, 4);

    const alertePairs = pool.tables.alertes.map((a) => `${a.type_alerte}:${a.region}`).sort();
    assert.deepEqual(alertePairs, [
      'MALADIE_ZONE:Thiès',
      'METEO_DANGEREUSE:Saint-Louis',
      'PRIX_FAVORABLE:Dakar',
      'PRIX_FAVORABLE:Thiès',
      'SECHERESSE:Louga',
      'STOCK_BAS:Thiès'
    ]);

    const countsAfterFirst = Object.fromEntries(
      Object.entries(pool.tables).map(([k, v]) => [k, v.length])
    );
    const minioCountAfterFirst = minioAdapter.objects.size;

    // 2ème exécution : idempotence stricte (zéro doublon, zéro erreur)
    const second = await runFullSeed({
      pool,
      minioAdapter,
      config: {
        minio: {
          bucketProduits: 'produits',
          bucketSignalements: 'signalements',
          bucketDiagnostics: 'diagnostics'
        }
      },
      env,
      assetsDir: SEED_ASSETS_DIR
    });
    assert.equal(second.seeded, true);

    const countsAfterSecond = Object.fromEntries(
      Object.entries(pool.tables).map(([k, v]) => [k, v.length])
    );
    assert.deepEqual(countsAfterSecond, countsAfterFirst);
    assert.equal(minioAdapter.objects.size, minioCountAfterFirst);
  });

  it('runSeed reste rétrocompatible et imageService sert les images seed-*.jpg publiques', async () => {
    const stores = createMemoryStores();
    const res = await runSeed(stores.userStore, {
      ENABLE_DEMO_SEED: 'true',
      DEMO_SEED_PASSWORD: 'DemoPassword@2026!'
    });
    assert.equal(res.seeded, true);
    assert.ok(res.created >= 3);

    const srv = await createTestServer();
    try {
      const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
      await srv.minioAdapter.putObject('produits', 'seed-mangues.jpg', jpegBytes, 'image/jpeg');
      await srv.stores.imageMetaStore.register({
        bucket: 'produits',
        objectKey: 'seed-mangues.jpg',
        ownerId: '00000000-0000-4000-8000-000000000001',
        mimeType: 'image/jpeg',
        sizeBytes: jpegBytes.length,
        isPublic: true
      });

      const okImg = await fetch(`${srv.baseUrl}/api/images/produits/seed-mangues.jpg`);
      assert.equal(okImg.status, 200);
      assert.equal(okImg.headers.get('content-type'), 'image/jpeg');

      const badImg = await fetch(`${srv.baseUrl}/api/images/produits/not-a-valid-key.jpg`);
      assert.equal(badImg.status, 400);

      // Image privée diagnostics seed-leaf.jpg : ABAC (401 non auth, 200 proprio, 403 tiers)
      const owner = await registerAndLogin(srv.baseUrl, { email: 'owner-leaf@ferme.sn', nom: 'Owner' });
      const other = await registerAndLogin(srv.baseUrl, { email: 'other-leaf@ferme.sn', nom: 'Other' });
      await srv.minioAdapter.putObject('diagnostics', 'seed-leaf.jpg', jpegBytes, 'image/jpeg');
      await srv.stores.imageMetaStore.register({
        bucket: 'diagnostics',
        objectKey: 'seed-leaf.jpg',
        ownerId: owner.user.id,
        mimeType: 'image/jpeg',
        sizeBytes: jpegBytes.length,
        isPublic: false
      });

      const unauthLeaf = await fetch(`${srv.baseUrl}/api/images/diagnostics/seed-leaf.jpg`);
      assert.equal(unauthLeaf.status, 401);
      const otherLeaf = await fetch(`${srv.baseUrl}/api/images/diagnostics/seed-leaf.jpg`, {
        headers: { Authorization: `Bearer ${other.token}` }
      });
      assert.equal(otherLeaf.status, 403);
      const ownerLeaf = await fetch(`${srv.baseUrl}/api/images/diagnostics/seed-leaf.jpg`, {
        headers: { Authorization: `Bearer ${owner.token}` }
      });
      assert.equal(ownerLeaf.status, 200);
    } finally {
      await srv.close();
    }
  });

  it('conserve accès propriétaire agriculteur sur photo COLLECTE_STOCKEE non publiée, gère NoSuchKey->404 public et actualBucket privé', async () => {
    const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    const srv = await createTestServer();
    try {
      const agri = await registerAndLogin(srv.baseUrl, { email: 'owner-collecte@ferme.sn', nom: 'Aminata' });
      const otherAgri = await registerAndLogin(srv.baseUrl, { email: 'other-collecte@ferme.sn', nom: 'Ibrahima' });
      const agent = await registerAndLogin(srv.baseUrl, { email: 'agent-collecte@ferme.sn', nom: 'Moussa' });
      await srv.stores.userStore.updateRole(agent.user.id, 'AGENT_TERRAIN');

      // Upload image signalement par l'agriculteur
      const form = new FormData();
      form.append('bucket', 'signalements');
      form.append('file', new Blob([jpegBytes], { type: 'image/jpeg' }), 'parcelle.jpg');
      const upRes = await fetch(`${srv.baseUrl}/api/images/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${agri.token}` },
        body: form
      });
      assert.equal(upRes.status, 201);
      const { objectKey } = await upRes.json();

      // Création signalement puis passage COLLECTE_STOCKEE (est_en_vente = FALSE)
      const sig = await srv.stores.signalementStore.create({
        clientId: agri.user.id,
        titre: 'Lot Maïs Collecté',
        categorie: 'CEREALES',
        quantiteEstimee: 80,
        unite: 'kg',
        prixSouhaite: 350,
        region: 'Thiès',
        latitude: 14.7886,
        longitude: -16.926,
        imageKeys: [objectKey]
      });
      await srv.stores.signalementStore.assigner({ id: sig.id, agentId: agent.user.id });
      await srv.stores.signalementStore.collecter({
        id: sig.id,
        agentId: agent.user.id,
        quantiteCollectee: 80,
        prixUnitaire: 350
      });

      // L'agriculteur propriétaire conserve l'accès 200 à sa photo avant publication
      const ownerRes = await fetch(`${srv.baseUrl}/api/images/signalements/${objectKey}`, {
        headers: { Authorization: `Bearer ${agri.token}` }
      });
      assert.equal(ownerRes.status, 200);

      // Un autre agriculteur reste bloqué (403) et un visiteur non connecté reçoit 401
      const otherRes = await fetch(`${srv.baseUrl}/api/images/signalements/${objectKey}`, {
        headers: { Authorization: `Bearer ${otherAgri.token}` }
      });
      assert.equal(otherRes.status, 403);

      const anonRes = await fetch(`${srv.baseUrl}/api/images/signalements/${objectKey}`);
      assert.equal(anonRes.status, 401);

      // Image publique enregistrée en meta mais absente de MinIO -> 404 (jamais 500)
      await srv.stores.imageMetaStore.register({
        bucket: 'produits',
        objectKey: 'seed-missing-public.jpg',
        ownerId: agent.user.id,
        mimeType: 'image/jpeg',
        sizeBytes: 128,
        isPublic: true
      });
      const missingPublicRes = await fetch(`${srv.baseUrl}/api/images/produits/seed-missing-public.jpg`);
      assert.equal(missingPublicRes.status, 404);
    } finally {
      await srv.close();
    }

    // Test unitaire PostgreSQL imageMetaStore : ignore produits_boutique si est_en_vente = FALSE
    const queries = [];
    const pgPool = {
      async query(sql, params) {
        queries.push({ sql, params });
        if (sql.includes('FROM produits_boutique')) {
          // Ne doit matcher que si est_en_vente = TRUE est filtré en SQL
          assert.match(sql, /est_en_vente\s*=\s*TRUE/i);
          return { rows: [] };
        }
        if (sql.includes('FROM signalement_images')) {
          return { rows: [{ client_id: 'farmer-owner-uuid' }] };
        }
        return { rows: [] };
      }
    };
    const pgMetaStore = createImageMetaStore(pgPool);
    const meta = await pgMetaStore.findByKey('signalements', 'seed-parcelle-3.jpg');
    assert.equal(meta.ownerId, 'farmer-owner-uuid');
    assert.equal(meta.isPublic, false);
    assert.ok(queries.some((q) => q.sql.includes('FROM signalement_images')));

    // Test unitaire imageService : actualBucket utilisé sur lecture privée
    const minio = createMockMinioAdapter();
    await minio.putObject('signalements', 'seed-private-bucket.jpg', jpegBytes, 'image/jpeg');
    const imgSvc = createImageService({
      minioAdapter: minio,
      imageMetaStore: {
        async findByKey() {
          return {
            bucket: 'produits',
            actualBucket: 'signalements',
            objectKey: 'seed-private-bucket.jpg',
            ownerId: 'owner-1',
            isPublic: false
          };
        }
      }
    });
    const privObj = await imgSvc.getImage({
      bucket: 'produits',
      objectKey: 'seed-private-bucket.jpg',
      user: { id: 'owner-1', role: 'AGRICULTEUR' }
    });
    assert.equal(privObj.contentType, 'image/jpeg');
    assert.equal(privObj.buffer.length, jpegBytes.length);
  });
});
