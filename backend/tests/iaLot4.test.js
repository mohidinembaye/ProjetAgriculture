import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTestServer, registerAndLogin, TEST_CONFIG } from './helpers/testApp.js';
import { hashPassword, signJwt } from '../src/services/authService.js';
import { validateCoordinates } from '../src/adapters/weatherAdapter.js';
import { forecastPrice } from '../src/ai/priceForecaster.js';
import { optimizeIrrigation } from '../src/ai/irrigationOptimizer.js';

describe('Durcissements mineurs Lot 3 (weatherAdapter & imageService)', () => {
  it('weatherAdapter rejette explicitement null, chaine vide et boolean avant Number()', () => {
    for (const bad of [null, undefined, '', '   ', true, false]) {
      assert.throws(() => validateCoordinates(bad, -16.926), { statusCode: 400 });
      assert.throws(() => validateCoordinates(14.7886, bad), { statusCode: 400 });
    }
  });

  it('GET /api/images/diagnostics/:key sans JWT retourne 401 avant 400 (regex objectKey)', async () => {
    const srv = await createTestServer();
    try {
      const res = await fetch(`${srv.baseUrl}/api/images/diagnostics/cle-invalide`);
      assert.equal(res.status, 401);
    } finally {
      await srv.close();
    }
  });
});

describe('Lot 4 - Tests unitaires priceForecaster & irrigationOptimizer', () => {
  it('priceForecaster calcule le cas chiffré OIGNON Dakar [400..480] -> HAUSSE, 495, vente_favorable=true', () => {
    const result = forecastPrice({
      culture: 'OIGNON',
      marche: 'Dakar',
      horizon_jours: 7,
      historique_prix: [400, 420, 435, 450, 465, 480],
      seuil_vente_favorable: 470
    });

    assert.equal(result.tendance, 'HAUSSE');
    assert.equal(result.prix_projete_kg, 495);
    assert.equal(result.vente_favorable, true);
    assert.ok(result.recommandation.length > 0);
    assert.ok(Array.isArray(result.previsions) && result.previsions.length >= 2);
  });

  it('priceForecaster détecte BAISSE et STABLE et rejette horizon_jours invalide ou culture inconnue', () => {
    const baisse = forecastPrice({
      culture: 'TOMATE',
      marche: 'Thiès',
      horizon_jours: 7,
      historique_prix: [600, 560, 520, 480]
    });
    assert.equal(baisse.tendance, 'BAISSE');
    assert.equal(baisse.vente_favorable, false);

    const stable = forecastPrice({
      culture: 'MAIS',
      marche: 'Kaolack',
      horizon_jours: 7,
      historique_prix: [300, 302, 299, 301, 300]
    });
    assert.equal(stable.tendance, 'STABLE');

    assert.throws(() => forecastPrice({ culture: 'OIGNON', horizon_jours: 0 }), { statusCode: 400 });
    assert.throws(() => forecastPrice({ culture: 'OIGNON', horizon_jours: 91 }), { statusCode: 400 });
    assert.throws(() => forecastPrice({ culture: 'CACAO', horizon_jours: 7 }), { statusCode: 400 });
  });

  it('irrigationOptimizer calcule le cas chiffré TOMATE (25%, 1000m2, pluie 0, Tmax 32 -> 6.5 mm / 6500 L)', () => {
    const result = optimizeIrrigation({
      culture: 'TOMATE',
      humidite_sol_pct: 25,
      superficie_m2: 1000,
      pluie_prevue_mm: 0,
      temperature_max: 32
    });

    assert.equal(result.besoin_mm, 6.5);
    assert.equal(result.volume_litres, 6500);
    assert.equal(result.creneau_conseille, '06:00-08:00');
    assert.ok(result.justification.length > 0);
  });

  it('irrigationOptimizer rejette humidite_sol_pct hors bornes [0, 100]', () => {
    assert.throws(() => optimizeIrrigation({ culture: 'TOMATE', humidite_sol_pct: -5 }), { statusCode: 400 });
    assert.throws(() => optimizeIrrigation({ culture: 'TOMATE', humidite_sol_pct: 105 }), { statusCode: 400 });
    assert.throws(() => optimizeIrrigation({ culture: 'TOMATE', humidite_sol_pct: null }), { statusCode: 400 });
    assert.throws(() => optimizeIrrigation({ culture: 'TOMATE', humidite_sol_pct: '' }), { statusCode: 400 });
  });
});

describe('Lot 4 - API Prix, Irrigation & Alertes Intelligentes (TC-42 à TC-47)', () => {
  it('TC-42: POST /api/ia/prix retourne HAUSSE, 495 FCFA, vente_favorable=true et rejette horizon_jours=0 (400)', async () => {
    const srv = await createTestServer();
    try {
      const agri = await registerAndLogin(srv.baseUrl, { email: 'agri-prix@ferme.sn', role: 'AGRICULTEUR' });

      const res = await fetch(`${srv.baseUrl}/api/ia/prix`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agri.token}`
        },
        body: JSON.stringify({
          culture: 'OIGNON',
          marche: 'Dakar',
          horizon_jours: 7,
          historique_prix: [400, 420, 435, 450, 465, 480],
          seuil_vente_favorable: 470
        })
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.prevision.tendance, 'HAUSSE');
      assert.equal(data.prevision.prix_projete_kg, 495);
      assert.equal(data.prevision.vente_favorable, true);

      const badRes = await fetch(`${srv.baseUrl}/api/ia/prix`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agri.token}`
        },
        body: JSON.stringify({ culture: 'OIGNON', horizon_jours: 0 })
      });
      assert.equal(badRes.status, 400);
    } finally {
      await srv.close();
    }
  });

  it('TC-43 & TC-44: POST /api/ia/irrigation (cas chiffré 200, humidité invalide 400, non auth 401 avant 400)', async () => {
    const mockWeatherAdapter = {
      async getWeather() {
        return {
          source: 'live',
          pluie_7j_mm: 0,
          pluie_24h_mm: 0,
          temp_moy_c: 29,
          temp_max_c: 32,
          vent_kmh: 15,
          cached: false
        };
      }
    };
    const srv = await createTestServer({ weatherAdapter: mockWeatherAdapter });
    try {
      // TC-44 : 401 avant 400 si non authentifié même avec humidité invalide
      const unauthRes = await fetch(`${srv.baseUrl}/api/ia/irrigation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ culture: 'TOMATE', humidite_sol_pct: 105, latitude: 14.7886, longitude: -16.926 })
      });
      assert.equal(unauthRes.status, 401);

      const agri = await registerAndLogin(srv.baseUrl, { email: 'agri-irrig@ferme.sn', role: 'AGRICULTEUR' });

      // TC-43 : cas chiffré TOMATE
      const okRes = await fetch(`${srv.baseUrl}/api/ia/irrigation`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agri.token}`
        },
        body: JSON.stringify({
          culture: 'TOMATE',
          humidite_sol_pct: 25,
          superficie_m2: 1000,
          latitude: 14.7886,
          longitude: -16.926
        })
      });
      assert.equal(okRes.status, 200);
      const okData = await okRes.json();
      assert.equal(okData.plan.besoin_mm, 6.5);
      assert.equal(okData.plan.volume_litres, 6500);
      assert.equal(okData.plan.creneau_conseille, '06:00-08:00');

      // TC-44 : humidité hors bornes -> 400
      for (const badHum of [-5, 105]) {
        const badRes = await fetch(`${srv.baseUrl}/api/ia/irrigation`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${agri.token}`
          },
          body: JSON.stringify({
            culture: 'TOMATE',
            humidite_sol_pct: badHum,
            latitude: 14.7886,
            longitude: -16.926
          })
        });
        assert.equal(badRes.status, 400);
      }
    } finally {
      await srv.close();
    }
  });

  it('TC-45: Alertes SECHERESSE (Q06 pluie < 5mm & T° > 35°C) et MALADIE_ZONE (>= 3 cas / 20km / 7j)', async () => {
    const srv = await createTestServer();
    try {
      const agentHash = await hashPassword('Agent@2026!');
      const agentUser = await srv.stores.userStore.create({
        email: 'agent-alr@ferme.sn',
        passwordHash: agentHash,
        nom: 'Agent Alerte',
        role: 'AGENT_TERRAIN'
      });
      const agent = {
        user: agentUser,
        token: signJwt({ sub: agentUser.id, role: agentUser.role }, TEST_CONFIG.jwtSecret)
      };
      const agriLouga = await registerAndLogin(srv.baseUrl, {
        email: 'agri-louga@ferme.sn',
        role: 'AGRICULTEUR',
        nom: 'Moussa Louga'
      });

      // Injecter 3 diagnostics Mildiou dans un rayon de 15 km autour de Thiès (14.7886, -16.9260)
      for (let i = 0; i < 3; i += 1) {
        await srv.stores.iaStore.createDiagnostic({
          userId: agriLouga.user.id,
          culture: 'TOMATE',
          region: 'Thiès',
          latitude: 14.7886 + i * 0.02,
          longitude: -16.926 + i * 0.02,
          imageBucket: 'diagnostics',
          imageObjectKey: `00000000-0000-4000-8000-00000000000${i + 1}.jpg`,
          maladieDetectee: 'Mildiou',
          scoreConfiance: 0.87,
          recommandations: ['Traitement']
        });
      }

      // Évaluer sécheresse sur Louga
      const evalSech = await fetch(`${srv.baseUrl}/api/alertes/evaluer`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agent.token}`
        },
        body: JSON.stringify({
          region: 'Louga',
          latitude: 15.6144,
          longitude: -16.2287,
          meteo: { pluie_7j_mm: 3.2, temp_max_c: 37.5, pluie_24h_mm: 0, vent_kmh: 20 }
        })
      });
      assert.equal(evalSech.status, 200);
      const sechData = await evalSech.json();
      assert.ok(sechData.alertes_generees.some((a) => a.type_alerte === 'SECHERESSE' && a.severite === 'HAUTE'));

      // Évaluer foyer maladie sur Thiès
      const evalMal = await fetch(`${srv.baseUrl}/api/alertes/evaluer`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agent.token}`
        },
        body: JSON.stringify({
          region: 'Thiès',
          latitude: 14.7886,
          longitude: -16.926,
          meteo: { pluie_7j_mm: 15, temp_max_c: 30, pluie_24h_mm: 5, vent_kmh: 15 }
        })
      });
      assert.equal(evalMal.status, 200);
      const malData = await evalMal.json();
      assert.ok(malData.alertes_generees.some((a) => a.type_alerte === 'MALADIE_ZONE' && a.titre.includes('Mildiou')));

      // GET /api/alertes par agriLouga
      const listRes = await fetch(`${srv.baseUrl}/api/alertes`, {
        headers: { Authorization: `Bearer ${agriLouga.token}` }
      });
      assert.equal(listRes.status, 200);
      const listData = await listRes.json();
      assert.ok(listData.alertes.some((a) => a.type_alerte === 'SECHERESSE'));
      assert.ok(listData.alertes.some((a) => a.type_alerte === 'MALADIE_ZONE'));
    } finally {
      await srv.close();
    }
  });

  it('TC-46 & TC-47: PATCH /api/alertes/:id/lire (ABAC 403, UUID 400) et PUT /api/admin/seuils/:cle (non-ADMIN 403)', async () => {
    const srv = await createTestServer();
    try {
      const agriA = await registerAndLogin(srv.baseUrl, { email: 'agri-a-alr@ferme.sn', role: 'AGRICULTEUR' });
      const agriB = await registerAndLogin(srv.baseUrl, { email: 'agri-b-alr@ferme.sn', role: 'AGRICULTEUR' });

      const alerteA = await srv.stores.alerteStore.create({
        userId: agriA.user.id,
        typeAlerte: 'PRIX_FAVORABLE',
        severite: 'INFO',
        region: 'Dakar',
        titre: 'Opportunité OIGNON',
        message: 'Prix favorable sur Dakar'
      });

      // TC-46 : agriB ne peut pas marquer l'alerte personnelle de agriA comme lue -> 403
      const forbiddenRes = await fetch(`${srv.baseUrl}/api/alertes/${alerteA.id}/lire`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${agriB.token}` }
      });
      assert.equal(forbiddenRes.status, 403);

      // agriA peut marquer son alerte comme lue -> 200
      const okRes = await fetch(`${srv.baseUrl}/api/alertes/${alerteA.id}/lire`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${agriA.token}` }
      });
      assert.equal(okRes.status, 200);
      const okData = await okRes.json();
      assert.equal(okData.alerte.est_lue, true);

      // UUID invalide -> 400
      const badIdRes = await fetch(`${srv.baseUrl}/api/alertes/not-a-uuid/lire`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${agriA.token}` }
      });
      assert.equal(badIdRes.status, 400);

      // TC-47 : non-ADMIN sur PUT /api/admin/seuils/stock_bas_defaut -> 403
      const seuilsRes = await fetch(`${srv.baseUrl}/api/admin/seuils/stock_bas_defaut`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agriA.token}`
        },
        body: JSON.stringify({ valeur_num: 5 })
      });
      assert.equal(seuilsRes.status, 403);
    } finally {
      await srv.close();
    }
  });

  it('Négatif filtrage géographique: un agriculteur de Thiès ne reçoit pas une alerte de zone de Louga', async () => {
    const srv = await createTestServer();
    try {
      const hash = await hashPassword('Password@2026!');
      const agriThies = await srv.stores.userStore.create({
        email: 'agri-thies-geo@ferme.sn',
        passwordHash: hash,
        nom: 'Fatou Thiès',
        role: 'AGRICULTEUR',
        region: 'Thiès'
      });
      const thiesToken = signJwt({ sub: agriThies.id, role: agriThies.role }, TEST_CONFIG.jwtSecret);

      await srv.stores.alerteStore.create({
        userId: null,
        typeAlerte: 'SECHERESSE',
        severite: 'HAUTE',
        region: 'Louga',
        titre: 'Alerte Sécheresse — Louga',
        message: 'Sécheresse sur Louga'
      });
      await srv.stores.alerteStore.create({
        userId: null,
        typeAlerte: 'MALADIE_ZONE',
        severite: 'HAUTE',
        region: 'Thiès',
        titre: 'Foyer Mildiou détecté (Thiès)',
        message: 'Foyer sur Thiès'
      });

      const res = await fetch(`${srv.baseUrl}/api/alertes`, {
        headers: { Authorization: `Bearer ${thiesToken}` }
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.alertes.some((a) => a.region === 'Louga'), false);
      assert.equal(data.alertes.some((a) => a.region === 'Thiès'), true);
    } finally {
      await srv.close();
    }
  });
});
