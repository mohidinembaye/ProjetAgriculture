import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTestServer, registerAndLogin, TEST_CONFIG } from './helpers/testApp.js';
import { hashPassword, signJwt } from '../src/services/authService.js';
import { SOIL_MOISTURE_LEVELS, optimizeIrrigation } from '../src/ai/irrigationOptimizer.js';
import { createZoneAlertScheduler } from '../src/services/zoneAlertScheduler.js';

async function seedRoleAndToken(srv, { email, nom, role, region = 'Thiès' }) {
  const passwordHash = await hashPassword('MotDePasse!234');
  const user = await srv.stores.userStore.create({
    email,
    passwordHash,
    nom,
    role,
    region
  });
  const token = signJwt({ sub: user.id, role: user.role }, TEST_CONFIG.jwtSecret);
  return { user, token };
}

describe('Vague 1 — État du sol qualitatif (etat_sol)', () => {
  it('exporte SOIL_MOISTURE_LEVELS et dérive humidite_sol_pct depuis etat_sol', () => {
    assert.deepEqual(SOIL_MOISTURE_LEVELS, {
      SEC: 15,
      MODERE: 35,
      HUMIDE: 60,
      SATURE: 85
    });

    const sec = optimizeIrrigation({
      culture: 'TOMATE',
      etat_sol: 'sec',
      superficie_m2: 1000,
      pluie_prevue_mm: 0,
      temperature_max: 32
    });
    assert.equal(sec.etat_sol, 'SEC');
    assert.equal(sec.humidite_sol_pct, 15);
    assert.ok(sec.besoin_mm > 0);

    const sature = optimizeIrrigation({
      culture: 'TOMATE',
      etat_sol: 'SATURE',
      superficie_m2: 1000,
      pluie_prevue_mm: 0,
      temperature_max: 28
    });
    assert.equal(sature.etat_sol, 'SATURE');
    assert.equal(sature.humidite_sol_pct, 85);
    assert.equal(sature.besoin_mm, 0);
  });

  it('rejette etat_sol invalide avec 400 INVALID_SOIL_STATE', () => {
    for (const bad of ['', '   ', 'BOUEUX', 'INCONNU', 42, true]) {
      assert.throws(
        () => optimizeIrrigation({ culture: 'TOMATE', etat_sol: bad }),
        (err) => err.statusCode === 400 && err.code === 'INVALID_SOIL_STATE'
      );
    }
  });

  it('conserve la rétrocompatibilité humidite_sol_pct sans etat_sol', () => {
    const res = optimizeIrrigation({
      culture: 'TOMATE',
      humidite_sol_pct: 25,
      superficie_m2: 1000,
      pluie_prevue_mm: 0,
      temperature_max: 32
    });
    assert.equal(res.etat_sol, null);
    assert.equal(res.humidite_sol_pct, 25);
    assert.equal(res.besoin_mm, 6.5);
  });

  it('POST /api/ia/irrigation accepte etat_sol et rejette une valeur invalide (400)', async () => {
    const srv = await createTestServer();
    try {
      const { token } = await registerAndLogin(srv.baseUrl, {
        email: 'agri.sol@test.sn',
        nom: 'Agri Sol',
        region: 'Thiès'
      });

      const okRes = await fetch(`${srv.baseUrl}/api/ia/irrigation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          culture: 'TOMATE',
          etat_sol: 'MODERE',
          superficie_m2: 500,
          latitude: 14.7886,
          longitude: -16.926
        })
      });
      assert.equal(okRes.status, 200);
      const okJson = await okRes.json();
      assert.equal(okJson.plan.etat_sol, 'MODERE');
      assert.equal(okJson.plan.humidite_sol_pct, 35);

      const badRes = await fetch(`${srv.baseUrl}/api/ia/irrigation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          culture: 'TOMATE',
          etat_sol: 'TREMPE',
          superficie_m2: 500
        })
      });
      assert.equal(badRes.status, 400);
      const badJson = await badRes.json();
      assert.equal(badJson.code, 'INVALID_SOIL_STATE');
    } finally {
      await srv.close();
    }
  });
});

describe('Vague 1 — Isolation alerte_lectures & dédoublonnage', () => {
  it('isole est_lue entre deux agriculteurs de la même région', async () => {
    const srv = await createTestServer();
    try {
      const agriA = await registerAndLogin(srv.baseUrl, {
        email: 'agri.a@thies.sn',
        nom: 'Agri A',
        region: 'Thiès'
      });
      const agriB = await registerAndLogin(srv.baseUrl, {
        email: 'agri.b@thies.sn',
        nom: 'Agri B',
        region: 'Thiès'
      });
      const agent = await seedRoleAndToken(srv, {
        email: 'agent.alertes@thies.sn',
        nom: 'Agent Thiès',
        role: 'AGENT_TERRAIN',
        region: 'Thiès'
      });

      // Créer une alerte de zone (user_id = null) pour Thiès
      const evalRes = await fetch(`${srv.baseUrl}/api/alertes/evaluer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent.token}` },
        body: JSON.stringify({
          region: 'Thiès',
          latitude: 14.7886,
          longitude: -16.926,
          meteo: { pluie_7j_mm: 1, temp_max_c: 39, vent_kmh: 15, pluie_24h_mm: 0 }
        })
      });
      assert.equal(evalRes.status, 200);
      const evalJson = await evalRes.json();
      assert.equal(evalJson.alertes_generees.length, 1);
      const alerteId = evalJson.alertes_generees[0].id;

      // Dédoublonnage : une seconde évaluation identique ne crée pas de doublon
      const evalRes2 = await fetch(`${srv.baseUrl}/api/alertes/evaluer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent.token}` },
        body: JSON.stringify({
          region: 'Thiès',
          latitude: 14.7886,
          longitude: -16.926,
          meteo: { pluie_7j_mm: 1, temp_max_c: 39, vent_kmh: 15, pluie_24h_mm: 0 }
        })
      });
      assert.equal(evalRes2.status, 200);
      const evalJson2 = await evalRes2.json();
      assert.equal(evalJson2.alertes_generees.length, 0);

      // Agri A marque l'alerte comme lue
      const readRes = await fetch(`${srv.baseUrl}/api/alertes/${alerteId}/lire`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${agriA.token}` }
      });
      assert.equal(readRes.status, 200);
      const readJson = await readRes.json();
      assert.equal(readJson.alerte.est_lue, true);

      // Agri A : est_lue=true et absente de non_lues=true
      const listARes = await fetch(`${srv.baseUrl}/api/alertes`, {
        headers: { Authorization: `Bearer ${agriA.token}` }
      });
      const listA = (await listARes.json()).alertes;
      assert.equal(listA.find((a) => a.id === alerteId).est_lue, true);

      const unreadARes = await fetch(`${srv.baseUrl}/api/alertes?non_lues=true`, {
        headers: { Authorization: `Bearer ${agriA.token}` }
      });
      const unreadA = (await unreadARes.json()).alertes;
      assert.equal(unreadA.some((a) => a.id === alerteId), false);

      // Agri B (même région Thiès) : est_lue=false et présente dans non_lues=true
      const listBRes = await fetch(`${srv.baseUrl}/api/alertes`, {
        headers: { Authorization: `Bearer ${agriB.token}` }
      });
      const listB = (await listBRes.json()).alertes;
      assert.equal(listB.find((a) => a.id === alerteId).est_lue, false);

      const unreadBRes = await fetch(`${srv.baseUrl}/api/alertes?non_lues=true`, {
        headers: { Authorization: `Bearer ${agriB.token}` }
      });
      const unreadB = (await unreadBRes.json()).alertes;
      assert.equal(unreadB.some((a) => a.id === alerteId), true);
    } finally {
      await srv.close();
    }
  });

  it('zoneAlertScheduler évalue avec user=null et respecte le TTL de 3h', async () => {
    let calls = 0;
    const scheduler = createZoneAlertScheduler({
      alerteService: {
        async evaluateZone(input, user) {
          calls += 1;
          assert.equal(user, null);
          assert.equal(input.region, 'Thiès');
          return [];
        }
      },
      zones: [{ id: 'thies', region: 'Thiès', latitude: 14.7886, longitude: -16.926 }],
      nowFn: () => 1_000_000
    });

    const first = await scheduler.evaluateZoneIfStale({ id: 'thies', region: 'Thiès', latitude: 14.7886, longitude: -16.926 });
    const second = await scheduler.evaluateZoneIfStale({ id: 'thies', region: 'Thiès', latitude: 14.7886, longitude: -16.926 });
    assert.equal(first.skipped, false);
    assert.equal(second.skipped, true);
    assert.equal(second.reason, 'FRESH');
    assert.equal(calls, 1);
  });
});

describe('Vague 1 — Relevés prix marchés (loumas)', () => {
  it('applique RBAC, UPSERT, filtres GET et validation stricte sur /api/marches/releves', async () => {
    const srv = await createTestServer();
    try {
      const agri = await registerAndLogin(srv.baseUrl, {
        email: 'agri.marche@test.sn',
        nom: 'Agri Marché',
        region: 'Thiès'
      });
      const agent = await seedRoleAndToken(srv, {
        email: 'agent.marche@test.sn',
        nom: 'Agent Louma',
        role: 'AGENT_TERRAIN',
        region: 'Thiès'
      });
      const admin = await seedRoleAndToken(srv, {
        email: 'admin.marche@test.sn',
        nom: 'Admin Louma',
        role: 'ADMIN',
        region: 'Dakar'
      });

      const today = new Date().toISOString().slice(0, 10);
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

      // 401 sans JWT
      const unauth = await fetch(`${srv.baseUrl}/api/marches/releves`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          culture: 'OIGNON',
          marche: 'Louma Thiès',
          region: 'Thiès',
          prix_kg: 450,
          date_releve: today
        })
      });
      assert.equal(unauth.status, 401);

      // 403 pour AGRICULTEUR
      const forb = await fetch(`${srv.baseUrl}/api/marches/releves`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agri.token}` },
        body: JSON.stringify({
          culture: 'OIGNON',
          marche: 'Louma Thiès',
          region: 'Thiès',
          prix_kg: 450,
          date_releve: today
        })
      });
      assert.equal(forb.status, 403);

      // 201 pour AGENT_TERRAIN
      const createdRes = await fetch(`${srv.baseUrl}/api/marches/releves`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent.token}` },
        body: JSON.stringify({
          culture: 'oignon',
          marche: 'Louma Thiès',
          region: 'Thiès',
          prix_kg: 450,
          date_releve: today,
          commentaire: 'Bon approvisionnement'
        })
      });
      assert.equal(createdRes.status, 201);
      const created = (await createdRes.json()).releve;
      assert.equal(created.culture, 'OIGNON');
      assert.equal(created.prix_kg, 450);

      // UPSERT via ADMIN (même culture, marche, date_releve) -> met à jour sans doublon
      const updatedRes = await fetch(`${srv.baseUrl}/api/marches/releves`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
        body: JSON.stringify({
          culture: 'OIGNON',
          marche: 'Louma Thiès',
          region: 'Thiès',
          prix_kg: 475,
          date_releve: today,
          commentaire: 'Hausse fin de matinée'
        })
      });
      assert.equal(updatedRes.status, 201);
      const updated = (await updatedRes.json()).releve;
      assert.equal(updated.id, created.id);
      assert.equal(updated.prix_kg, 475);
      assert.equal(updated.commentaire, 'Hausse fin de matinée');

      // Second relevé autre région pour tester les filtres
      const dakarRes = await fetch(`${srv.baseUrl}/api/marches/releves`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent.token}` },
        body: JSON.stringify({
          culture: 'TOMATE',
          marche: 'Sandaga',
          region: 'Dakar',
          prix_kg: 600,
          date_releve: today
        })
      });
      assert.equal(dakarRes.status, 201);

      // GET public sans auth + filtres
      const getAllRes = await fetch(`${srv.baseUrl}/api/marches/releves`);
      assert.equal(getAllRes.status, 200);
      assert.equal((await getAllRes.json()).releves.length, 2);

      const getFilteredRes = await fetch(`${srv.baseUrl}/api/marches/releves?culture=OIGNON&region=Thiès&marche=Louma%20Thiès`);
      assert.equal(getFilteredRes.status, 200);
      const filtered = (await getFilteredRes.json()).releves;
      assert.equal(filtered.length, 1);
      assert.equal(filtered[0].prix_kg, 475);

      // Validations négatives (400)
      const invalidPayloads = [
        { culture: 'CACAO', marche: 'Louma Thiès', region: 'Thiès', prix_kg: 500, date_releve: today },
        { culture: 'OIGNON', marche: 'Louma Thiès', region: 'Thiès', prix_kg: 5, date_releve: today },
        { culture: 'OIGNON', marche: 'Louma Thiès', region: 'Thiès', prix_kg: 60000, date_releve: today },
        { culture: 'OIGNON', marche: 'Louma Thiès', region: 'Thiès', prix_kg: 500, date_releve: tomorrow },
        { culture: 'OIGNON', marche: 'Louma Thiès', region: 'Thiès', prix_kg: 500, date_releve: '2026-13-45' }
      ];
      for (const payload of invalidPayloads) {
        const res = await fetch(`${srv.baseUrl}/api/marches/releves`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent.token}` },
          body: JSON.stringify(payload)
        });
        assert.equal(res.status, 400);
      }

      // Audit MARCHE_PRIX_RELEVE enregistré
      const audits = await srv.stores.auditStore.list();
      assert.ok(audits.some((a) => a.action === 'MARCHE_PRIX_RELEVE'));
    } finally {
      await srv.close();
    }
  });
});
