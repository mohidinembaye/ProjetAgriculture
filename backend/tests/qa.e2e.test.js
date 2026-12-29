import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { loadConfig } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { createMemoryStores } from '../src/store/memoryStores.js';
import { createMockMinioAdapter } from '../src/adapters/minioAdapter.js';
import { hashPassword } from '../src/services/authService.js';

const VALID_JPEG_BUFFER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9
]);

const FAKE_JPEG_PDF_BUFFER = Buffer.from('%PDF-1.4\n%fake-jpeg-payload\n', 'utf8');
const SVG_PAYLOAD = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'utf8');

function assertNoPasswordFields(obj, path = 'root') {
  if (obj === null || obj === undefined) return;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => assertNoPasswordFields(item, `${path}[${idx}]`));
    return;
  }
  if (typeof obj === 'object') {
    for (const [key, value] of Object.entries(obj)) {
      const lower = key.toLowerCase();
      assert.equal(
        lower === 'password' || lower === 'password_hash',
        false,
        `Champ sensible "${key}" exposé à ${path}.${key}`
      );
      assertNoPasswordFields(value, `${path}.${key}`);
    }
  }
}

async function uploadImageRequest(baseUrl, token, buffer, filename, mimeType, bucket = 'signalements') {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimeType }), filename);
  form.append('bucket', bucket);

  const res = await fetch(`${baseUrl}/api/images/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`
    },
    body: form
  });
  const body = await res.json();
  return { status: res.status, headers: res.headers, body };
}

async function createPublishedProductViaApi(baseUrl, agriToken, agentToken, { titre, quantite, prixUnitaire }) {
  const sigRes = await fetch(`${baseUrl}/api/signalements`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${agriToken}`
    },
    body: JSON.stringify({
      titre,
      categorie: 'CEREALES',
      quantite_estimee: quantite,
      unite: 'KG',
      prix_souhaite: prixUnitaire,
      region: 'Thiès',
      latitude: 14.7886,
      longitude: -16.926
    })
  });
  assert.equal(sigRes.status, 201);
  const sigId = (await sigRes.json()).signalement.id;

  const assignRes = await fetch(`${baseUrl}/api/signalements/${sigId}/assigner`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${agentToken}` }
  });
  assert.equal(assignRes.status, 200);

  const collectRes = await fetch(`${baseUrl}/api/signalements/${sigId}/collecter`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${agentToken}`
    },
    body: JSON.stringify({ quantite_reelle: quantite })
  });
  assert.equal(collectRes.status, 200);

  const pubRes = await fetch(`${baseUrl}/api/signalements/${sigId}/publier`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${agentToken}`
    },
    body: JSON.stringify({ prix_unitaire: prixUnitaire, titre_boutique: titre })
  });
  assert.equal(pubRes.status, 200);
  return (await pubRes.json()).produit;
}

describe('Gate G4 - Qualification E2E & Crash Test (CT-01 à CT-10)', () => {
  let server;
  let baseUrl;
  let stores;
  let prevJwtSecret;
  let adminEmail;
  let agentEmail;
  const staffPassword = 'StaffPassword@2026!';

  before(async () => {
    prevJwtSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'qa-e2e-jwt-secret-injected-via-process-env-2026!';
    const config = loadConfig(process.env);
    config.port = 0;
    config.corsOrigin = '*';

    stores = createMemoryStores();
    const minioAdapter = createMockMinioAdapter();

    // Seed ADMIN et AGENT_TERRAIN pour le parcours E2E et les tests admin
    adminEmail = `admin.qa.${Date.now()}@agridigital.sn`;
    agentEmail = `agent.qa.${Date.now()}@agridigital.sn`;
    const passwordHash = await hashPassword(staffPassword);

    await stores.userStore.create({
      email: adminEmail,
      passwordHash,
      nom: 'Admin QA',
      role: 'ADMIN',
      region: 'Dakar'
    });

    await stores.userStore.create({
      email: agentEmail,
      passwordHash,
      nom: 'Agent Terrain QA',
      role: 'AGENT_TERRAIN',
      region: 'Thiès'
    });

    // WeatherAdapter déterministe pour les tests E2E (déclenche alerte sécheresse sur Thiès si évalué)
    const deterministicWeatherAdapter = {
      async getWeather({ latitude, longitude }) {
        return {
          source: 'qa-deterministic-mock',
          latitude: Number(latitude),
          longitude: Number(longitude),
          pluie_7j_mm: 2.0,
          pluie_24h_mm: 0.3,
          temp_max_c: 38.5,
          temp_moy_c: 32.0,
          humidite_air_pct: 40
        };
      }
    };

    const app = createApp({
      config,
      stores,
      minioAdapter,
      dbHealthCheck: async () => true,
      weatherAdapter: deterministicWeatherAdapter
    });

    server = await new Promise((resolve) => {
      const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
    });
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
    if (prevJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = prevJwtSecret;
    }
  });

  it('CT-01: Parcours nominal E2E complet (Inscription -> Upload MinIO -> Signalement -> Agent -> Collecte -> Boutique -> Commande -> IA -> Alertes)', async () => {
    // 1. Inscription Agriculteur
    const agriEmail = `agri.e2e.${Date.now()}@agridigital.sn`;
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: agriEmail,
        password: 'AgriPassword@2026!',
        nom: 'Mamadou Diallo',
        role: 'AGRICULTEUR',
        region: 'Thiès'
      })
    });
    assert.equal(regRes.status, 201);
    const regBody = await regRes.json();
    assert.ok(regBody.token);
    assert.equal(regBody.user.role, 'AGRICULTEUR');
    const agriToken = regBody.token;

    // 2. Upload image MinIO (signalements)
    const uploadRes = await uploadImageRequest(baseUrl, agriToken, VALID_JPEG_BUFFER, 'recolte.jpg', 'image/jpeg', 'signalements');
    assert.equal(uploadRes.status, 201);
    assert.ok(uploadRes.body.objectKey);
    const signalementImageKey = uploadRes.body.objectKey;

    // 3. Création signalement
    const sigRes = await fetch(`${baseUrl}/api/signalements`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agriToken}`
      },
      body: JSON.stringify({
        titre: 'Lot Maïs Jaune Thiès',
        categorie: 'CEREALES',
        description: 'Récolte fraîche prête pour collecte',
        quantite_estimee: 30,
        unite: 'KG',
        prix_souhaite: 550,
        region: 'Thiès',
        latitude: 14.7886,
        longitude: -16.926,
        image_keys: [signalementImageKey]
      })
    });
    assert.equal(sigRes.status, 201);
    const sigBody = await sigRes.json();
    const signalementId = sigBody.signalement.id;
    assert.equal(sigBody.signalement.statut, 'SIGNALE');

    // 4. Login Agent Terrain
    const agentLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: agentEmail, password: staffPassword })
    });
    assert.equal(agentLoginRes.status, 200);
    const agentLoginBody = await agentLoginRes.json();
    const agentToken = agentLoginBody.token;
    assert.equal(agentLoginBody.user.role, 'AGENT_TERRAIN');

    // 5. Assigner
    const assignRes = await fetch(`${baseUrl}/api/signalements/${signalementId}/assigner`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${agentToken}` }
    });
    assert.equal(assignRes.status, 200);
    const assignBody = await assignRes.json();
    assert.equal(assignBody.signalement.statut, 'ASSIGNE');

    // 6. Collecter
    const collectRes = await fetch(`${baseUrl}/api/signalements/${signalementId}/collecter`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agentToken}`
      },
      body: JSON.stringify({
        quantite_reelle: 25,
        observations: 'Qualité conforme A+'
      })
    });
    assert.equal(collectRes.status, 200);
    const collectBody = await collectRes.json();
    assert.equal(collectBody.signalement.statut, 'COLLECTE_STOCKEE');
    assert.equal(collectBody.produit.stock_disponible, 25);
    const produitId = collectBody.produit.id;

    // 7. Publier en boutique
    const pubRes = await fetch(`${baseUrl}/api/signalements/${signalementId}/publier`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agentToken}`
      },
      body: JSON.stringify({
        prix_unitaire: 650,
        titre_boutique: 'Maïs Jaune Bio Thiès'
      })
    });
    assert.equal(pubRes.status, 200);
    const pubBody = await pubRes.json();
    assert.equal(pubBody.signalement.statut, 'EN_VENTE');
    assert.equal(pubBody.produit.prix_unitaire, 650);

    // 8. Inscription Client + Vérification boutique + Commande avec décrémentation stock
    const clientEmail = `client.e2e.${Date.now()}@agridigital.sn`;
    const clientRegRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: clientEmail,
        password: 'ClientPassword@2026!',
        nom: 'Fatou Ndiaye',
        role: 'CLIENT',
        region: 'Dakar'
      })
    });
    assert.equal(clientRegRes.status, 201);
    const clientToken = (await clientRegRes.json()).token;

    const boutiqueRes = await fetch(`${baseUrl}/api/boutique/produits`);
    assert.equal(boutiqueRes.status, 200);
    const boutiqueBody = await boutiqueRes.json();
    const publishedProduct = boutiqueBody.produits.find((p) => p.id === produitId);
    assert.ok(publishedProduct);
    assert.equal(publishedProduct.stock_disponible, 25);

    const cmdRes = await fetch(`${baseUrl}/api/commandes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientToken}`
      },
      body: JSON.stringify({
        items: [{ produit_id: produitId, quantite: 5 }]
      })
    });
    assert.equal(cmdRes.status, 201);
    const cmdBody = await cmdRes.json();
    assert.equal(cmdBody.commande.montant_total, 3250);

    const prodAfterRes = await fetch(`${baseUrl}/api/boutique/produits/${produitId}`);
    assert.equal(prodAfterRes.status, 200);
    const prodAfterBody = await prodAfterRes.json();
    assert.equal(prodAfterBody.produit.stock_disponible, 20);

    // 9. Modules IA (rendement, diagnostic maladie, prix, irrigation)
    const yieldRes = await fetch(`${baseUrl}/api/ia/rendements`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agriToken}`
      },
      body: JSON.stringify({
        culture: 'MAIS',
        superficie_ha: 2.5,
        region: 'Thiès',
        latitude: 14.7886,
        longitude: -16.926
      })
    });
    assert.equal(yieldRes.status, 201);
    const yieldBody = await yieldRes.json();
    assert.ok(yieldBody.prediction.rendement_estime_t > 0);

    const diagUpload = await uploadImageRequest(baseUrl, agriToken, VALID_JPEG_BUFFER, 'feuille.jpg', 'image/jpeg', 'diagnostics');
    assert.equal(diagUpload.status, 201);

    const diagRes = await fetch(`${baseUrl}/api/ia/maladies`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agriToken}`
      },
      body: JSON.stringify({
        culture: 'TOMATE',
        image_key: diagUpload.body.objectKey,
        region: 'Thiès',
        latitude: 14.7886,
        longitude: -16.926
      })
    });
    assert.equal(diagRes.status, 201);
    const diagBody = await diagRes.json();
    assert.ok(diagBody.diagnostic.maladie_detectee);

    const prixRes = await fetch(`${baseUrl}/api/ia/prix`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agriToken}`
      },
      body: JSON.stringify({
        culture: 'OIGNON',
        region: 'Dakar',
        horizon_jours: 14
      })
    });
    assert.equal(prixRes.status, 200);
    const prixBody = await prixRes.json();
    assert.ok(prixBody.prevision.tendance);

    const irrigRes = await fetch(`${baseUrl}/api/ia/irrigation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agriToken}`
      },
      body: JSON.stringify({
        culture: 'TOMATE',
        humidite_sol_pct: 25,
        superficie_m2: 1000,
        latitude: 14.7886,
        longitude: -16.926
      })
    });
    assert.equal(irrigRes.status, 200);
    const irrigBody = await irrigRes.json();
    assert.ok(irrigBody.plan.volume_litres > 0);

    // 10. Alertes (évaluation par agent + lecture par agriculteur)
    const evalRes = await fetch(`${baseUrl}/api/alertes/evaluer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agentToken}`
      },
      body: JSON.stringify({
        region: 'Thiès',
        latitude: 14.7886,
        longitude: -16.926
      })
    });
    assert.equal(evalRes.status, 200);
    const evalBody = await evalRes.json();
    assert.ok(Array.isArray(evalBody.alertes_generees));
    assert.ok(evalBody.alertes_generees.length >= 1);

    const alertesRes = await fetch(`${baseUrl}/api/alertes`, {
      headers: { Authorization: `Bearer ${agriToken}` }
    });
    assert.equal(alertesRes.status, 200);
    const alertesBody = await alertesRes.json();
    assert.ok(alertesBody.alertes.length >= 1);

    const alerteId = alertesBody.alertes[0].id;
    const readAlerteRes = await fetch(`${baseUrl}/api/alertes/${alerteId}/lire`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${agriToken}` }
    });
    assert.equal(readAlerteRes.status, 200);
    const readAlerteBody = await readAlerteRes.json();
    assert.equal(readAlerteBody.alerte.lue, true);
  });

  it('CT-02: Accès sans token sur routes protégées -> 401 (jamais 403 ou 400)', async () => {
    const endpoints = [
      { method: 'GET', path: '/api/auth/me' },
      { method: 'POST', path: '/api/signalements', body: { titre: '' } },
      { method: 'POST', path: '/api/images/upload' },
      { method: 'GET', path: '/api/admin/users' },
      { method: 'POST', path: '/api/ia/irrigation', body: { humidite_sol_pct: -10 } },
      { method: 'GET', path: '/api/alertes' },
      { method: 'POST', path: '/api/commandes', body: {} }
    ];

    for (const ep of endpoints) {
      const res = await fetch(`${baseUrl}${ep.path}`, {
        method: ep.method,
        headers: ep.body ? { 'Content-Type': 'application/json' } : undefined,
        body: ep.body ? JSON.stringify(ep.body) : undefined
      });
      assert.equal(res.status, 401, `${ep.method} ${ep.path} sans token doit retourner 401, reçu ${res.status}`);
    }
  });

  it('CT-03: Auto-attribution role="ADMIN" à l\'inscription -> 403', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `evil.admin.${Date.now()}@agridigital.sn`,
        password: 'Password@2026!',
        nom: 'Attaquant',
        role: 'ADMIN'
      })
    });
    assert.equal(res.status, 403);
  });

  it('CT-04: Isolation ABAC (lecture signalement, diagnostic et alerte d\'un autre agriculteur) -> 403', async () => {
    // Création Agriculteur A et Agriculteur B
    const regA = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `agri.a.${Date.now()}@agridigital.sn`,
        password: 'Password@2026!',
        nom: 'Agri A',
        role: 'AGRICULTEUR',
        region: 'Thiès'
      })
    });
    const dataA = await regA.json();

    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `agri.b.${Date.now()}@agridigital.sn`,
        password: 'Password@2026!',
        nom: 'Agri B',
        role: 'AGRICULTEUR',
        region: 'Thiès'
      })
    });
    const dataB = await regB.json();

    // Signalement de A
    const sigRes = await fetch(`${baseUrl}/api/signalements`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${dataA.token}`
      },
      body: JSON.stringify({
        titre: 'Signalement Privé A',
        categorie: 'LEGUMES',
        quantite_estimee: 10,
        unite: 'KG',
        prix_souhaite: 400,
        region: 'Thiès',
        latitude: 14.7886,
        longitude: -16.926
      })
    });
    assert.equal(sigRes.status, 201);
    const sigId = (await sigRes.json()).signalement.id;

    // Diagnostic de A
    const diagUp = await uploadImageRequest(baseUrl, dataA.token, VALID_JPEG_BUFFER, 'planteA.jpg', 'image/jpeg', 'diagnostics');
    assert.equal(diagUp.status, 201);
    const diagRes = await fetch(`${baseUrl}/api/ia/maladies`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${dataA.token}`
      },
      body: JSON.stringify({
        culture: 'TOMATE',
        image_key: diagUp.body.objectKey,
        region: 'Thiès',
        latitude: 14.7886,
        longitude: -16.926
      })
    });
    assert.equal(diagRes.status, 201);
    const diagId = (await diagRes.json()).diagnostic.id;

    // Alerte ciblée pour A
    const alerteA = await stores.alerteStore.create({
      userId: dataA.user.id,
      typeAlerte: 'SECHERESSE',
      severite: 'ELEVEE',
      region: 'Thiès',
      titre: 'Alerte ciblée A',
      message: 'Message privé A'
    });

    // Tentatives d'accès par B -> toutes doivent retourner 403
    const getSigB = await fetch(`${baseUrl}/api/signalements/${sigId}`, {
      headers: { Authorization: `Bearer ${dataB.token}` }
    });
    assert.equal(getSigB.status, 403);

    const getDiagB = await fetch(`${baseUrl}/api/ia/maladies/${diagId}`, {
      headers: { Authorization: `Bearer ${dataB.token}` }
    });
    assert.equal(getDiagB.status, 403);

    const patchAlerteB = await fetch(`${baseUrl}/api/alertes/${alerteA.id}/lire`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${dataB.token}` }
    });
    assert.equal(patchAlerteB.status, 403);
  });

  it('CT-05: Falsification prix côté client sur POST /api/commandes -> serveur ignore et calcule le vrai prix', async () => {
    const agriRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `agri.tamper.${Date.now()}@agridigital.sn`,
        password: 'Password@2026!',
        nom: 'Agri Tamper',
        role: 'AGRICULTEUR'
      })
    });
    const agriToken = (await agriRes.json()).token;

    const agentLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: agentEmail, password: staffPassword })
    });
    const agentToken = (await agentLoginRes.json()).token;

    const prod = await createPublishedProductViaApi(baseUrl, agriToken, agentToken, {
      titre: 'Oignon Violet Podor',
      quantite: 20,
      prixUnitaire: 800
    });

    const clientRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `client.tamper.${Date.now()}@agridigital.sn`,
        password: 'Password@2026!',
        nom: 'Client Tamper',
        role: 'CLIENT'
      })
    });
    assert.equal(clientRes.status, 201);
    const clientToken = (await clientRes.json()).token;

    const cmdRes = await fetch(`${baseUrl}/api/commandes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientToken}`
      },
      body: JSON.stringify({
        produit_id: prod.id,
        quantite: 4,
        prix_unitaire: 1,
        montant_total: 1
      })
    });
    assert.equal(cmdRes.status, 201);
    const cmdBody = await cmdRes.json();
    assert.equal(cmdBody.commande.montant_total, 3200);
    assert.equal(cmdBody.lignes[0].prix_unitaire, 800);
    assert.equal(cmdBody.lignes[0].sous_total, 3200);
  });

  it('CT-06: Concurrence stock (5 requêtes parallèles de 5 unités sur stock=12) -> 2x 201, 3x 409, stock final = 2', async () => {
    const agriRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `agri.race.${Date.now()}@agridigital.sn`,
        password: 'Password@2026!',
        nom: 'Agri Race',
        role: 'AGRICULTEUR'
      })
    });
    const agriToken = (await agriRes.json()).token;

    const agentLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: agentEmail, password: staffPassword })
    });
    const agentToken = (await agentLoginRes.json()).token;

    const prod = await createPublishedProductViaApi(baseUrl, agriToken, agentToken, {
      titre: 'Mil Souna Stock Critique',
      quantite: 12,
      prixUnitaire: 500
    });

    const clientRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `client.race.${Date.now()}@agridigital.sn`,
        password: 'Password@2026!',
        nom: 'Client Race',
        role: 'CLIENT'
      })
    });
    assert.equal(clientRes.status, 201);
    const clientToken = (await clientRes.json()).token;

    const requests = Array.from({ length: 5 }, () =>
      fetch(`${baseUrl}/api/commandes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${clientToken}`
        },
        body: JSON.stringify({
          items: [{ produit_id: prod.id, quantite: 5 }]
        })
      })
    );

    const responses = await Promise.all(requests);
    const statuses = responses.map((r) => r.status).sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 201, 409, 409, 409]);

    const checkProd = await fetch(`${baseUrl}/api/boutique/produits/${prod.id}`);
    assert.equal(checkProd.status, 200);
    const checkProdBody = await checkProd.json();
    assert.equal(checkProdBody.produit.stock_disponible, 2);
  });

  it('CT-07: Immuabilité 405 sur DELETE /api/stock/mouvements/:id et DELETE /api/admin/audit/:id', async () => {
    const fakeId = crypto.randomUUID();
    const delStock = await fetch(`${baseUrl}/api/stock/mouvements/${fakeId}`, { method: 'DELETE' });
    assert.equal(delStock.status, 405);

    const delAudit = await fetch(`${baseUrl}/api/admin/audit/${fakeId}`, { method: 'DELETE' });
    assert.equal(delAudit.status, 405);
  });

  it('CT-08: Upload malveillant (SVG / faux JPEG magic bytes -> 400, fichier > 5 Mo -> 400 / 413)', async () => {
    const userRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `uploader.qa.${Date.now()}@agridigital.sn`,
        password: 'Password@2026!',
        nom: 'Uploader QA',
        role: 'AGRICULTEUR'
      })
    });
    const token = (await userRes.json()).token;

    // 1. SVG
    const svgRes = await uploadImageRequest(baseUrl, token, SVG_PAYLOAD, 'xss.svg', 'image/svg+xml');
    assert.equal(svgRes.status, 400);

    // 2. Faux JPEG (magic bytes PDF déguisés en image/jpeg)
    const fakeJpgRes = await uploadImageRequest(baseUrl, token, FAKE_JPEG_PDF_BUFFER, 'fake.jpg', 'image/jpeg');
    assert.equal(fakeJpgRes.status, 400);

    // 3. Fichier > 5 Mo (5 * 1024 * 1024 + 1 octets)
    const bigBuffer = Buffer.alloc(5 * 1024 * 1024 + 1, 0x00);
    VALID_JPEG_BUFFER.copy(bigBuffer, 0);
    const bigRes = await uploadImageRequest(baseUrl, token, bigBuffer, 'huge.jpg', 'image/jpeg');
    assert.ok(bigRes.status === 400 || bigRes.status === 413, `Attendu 400 ou 413, reçu ${bigRes.status}`);
  });

  it('CT-09: Absence totale de password et password_hash dans toutes les réponses API', async () => {
    // /auth/register
    const email = `nopass.qa.${Date.now()}@agridigital.sn`;
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: 'Password@2026!',
        nom: 'NoPass User',
        role: 'AGRICULTEUR'
      })
    });
    assert.equal(regRes.status, 201);
    const regBody = await regRes.json();
    assertNoPasswordFields(regBody, '/auth/register');

    // /auth/login
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'Password@2026!' })
    });
    assert.equal(loginRes.status, 200);
    const loginBody = await loginRes.json();
    assertNoPasswordFields(loginBody, '/auth/login');

    // /auth/me
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${loginBody.token}` }
    });
    assert.equal(meRes.status, 200);
    const meBody = await meRes.json();
    assertNoPasswordFields(meBody, '/auth/me');

    // /admin/users
    const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: adminEmail, password: staffPassword })
    });
    const adminToken = (await adminLoginRes.json()).token;
    const usersRes = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(usersRes.status, 200);
    const usersBody = await usersRes.json();
    assertNoPasswordFields(usersBody, '/admin/users');

    // /boutique/produits
    const boutiqueRes = await fetch(`${baseUrl}/api/boutique/produits`);
    assert.equal(boutiqueRes.status, 200);
    const boutiqueBody = await boutiqueRes.json();
    assertNoPasswordFields(boutiqueBody, '/boutique/produits');
  });

  it('CT-10: Vérification CORS (Access-Control-Allow-Origin) et /api/health (200, zéro secret exposé)', async () => {
    const res = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'http://localhost:5173' }
    });
    assert.equal(res.status, 200);
    const allowOrigin = res.headers.get('access-control-allow-origin');
    assert.ok(allowOrigin === '*' || allowOrigin === 'http://localhost:5173', `Header CORS manquant ou invalide: ${allowOrigin}`);

    const rawText = await res.text();
    const body = JSON.parse(rawText);
    assert.equal(body.status, 'ok');
    assert.equal(body.db, 'up');
    assert.equal(body.minio, 'up');

    for (const forbidden of ['JWT_SECRET', 'jwtSecret', 'accessKey', 'secretKey', 'dbUrl', 'qa-e2e-jwt-secret']) {
      assert.equal(rawText.includes(forbidden), false, `Secret ou clé sensible exposé dans /api/health: ${forbidden}`);
    }
  });
});
