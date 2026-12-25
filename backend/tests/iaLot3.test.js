import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestServer, registerAndLogin } from './helpers/testApp.js';
import { createWeatherAdapter } from '../src/adapters/weatherAdapter.js';
import { predictYield } from '../src/ai/yieldPredictor.js';

const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00
]);

async function uploadDiagnosticImage(baseUrl, token) {
  const form = new FormData();
  form.append('bucket', 'diagnostics');
  form.append('file', new Blob([VALID_JPEG], { type: 'image/jpeg' }), 'feuille_tomate.jpg');
  const res = await fetch(`${baseUrl}/api/images/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form
  });
  const data = await res.json();
  return { status: res.status, ...data };
}

test('Lot 3 - Tests unitaires weatherAdapter & yieldPredictor', async (t) => {
  await t.test('weatherAdapter rejette coordonnées hors bornes (prévention SSRF)', async () => {
    const adapter = createWeatherAdapter({ fetchFn: async () => ({ ok: true, json: async () => ({}) }) });
    await assert.rejects(() => adapter.getWeather({ latitude: 95, longitude: 0 }), { statusCode: 400 });
    await assert.rejects(() => adapter.getWeather({ latitude: 14, longitude: 185 }), { statusCode: 400 });
    await assert.rejects(() => adapter.getWeather({ latitude: 'abc', longitude: -16 }), { statusCode: 400 });
  });

  await t.test('weatherAdapter met en cache par lat.toFixed(2),lon.toFixed(2) avec TTL 30 min', async () => {
    let fetchCalls = 0;
    let currentTime = 1_000_000;
    const adapter = createWeatherAdapter({
      ttlMs: 30 * 60 * 1000,
      nowFn: () => currentTime,
      fetchFn: async () => {
        fetchCalls += 1;
        return {
          ok: true,
          json: async () => ({
            daily: {
              precipitation_sum: [3, 4, 5, 2, 3, 2, 3], // somme = 22 mm
              temperature_2m_mean: [28, 29, 30, 29, 28, 30, 29] // moy = 29 °C
            }
          })
        };
      }
    });

    const first = await adapter.getWeather({ latitude: 14.7886, longitude: -16.9260 });
    assert.equal(first.source, 'live');
    assert.equal(first.pluie_7j_mm, 22);
    assert.equal(first.temp_moy_c, 29);
    assert.equal(first.cached, false);
    assert.equal(fetchCalls, 1);

    // Coordonnées arrondies identiques (14.79, -16.93) -> hit cache
    const second = await adapter.getWeather({ latitude: 14.7891, longitude: -16.9291 });
    assert.equal(second.source, 'live');
    assert.equal(second.cached, true);
    assert.equal(fetchCalls, 1);

    // Après 31 minutes -> cache expiré, nouvel appel
    currentTime += 31 * 60 * 1000;
    const third = await adapter.getWeather({ latitude: 14.7886, longitude: -16.9260 });
    assert.equal(third.cached, false);
    assert.equal(fetchCalls, 2);
  });

  await t.test('weatherAdapter bascule sur fallback déterministe si timeout (> 3000 ms) ou erreur réseau', async () => {
    const adapter = createWeatherAdapter({
      timeoutMs: 30,
      fetchFn: (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('Aborted')));
        })
    });

    const res = await adapter.getWeather({ latitude: 14.7886, longitude: -16.9260 });
    assert.equal(res.source, 'fallback');
    assert.equal(typeof res.pluie_7j_mm, 'number');
    assert.equal(typeof res.temp_moy_c, 'number');
  });

  await t.test('yieldPredictor calcule exactement le cas chiffré Maïs Thiès (3.2 t/ha -> 8.0 t [7.2, 8.8])', () => {
    const result = predictYield({
      culture: 'MAIS',
      superficie_ha: 2.5,
      region: 'Thiès',
      latitude: 14.7886,
      longitude: -16.9260,
      meteo_snapshot: {
        source: 'live',
        pluie_7j_mm: 22,
        temp_moy_c: 29
      }
    });

    assert.equal(result.rendement_unitaire_tha, 3.2);
    assert.equal(result.rendement_estime_t, 8.0);
    assert.equal(result.confiance_min_t, 7.2);
    assert.equal(result.confiance_max_t, 8.8);
    assert.ok(Array.isArray(result.facteurs) && result.facteurs.length >= 2);
  });
});

test('Lot 3 - API Rendements ML & Maladies MinIO (TC-37 à TC-41)', async (t) => {
  await t.test('TC-37: POST /api/ia/rendements Maïs 2.5 ha Thiès -> 201, 8.0 t [7.2, 8.8]', async () => {
    const weatherAdapter = createWeatherAdapter({
      fetchFn: async () => ({
        ok: true,
        json: async () => ({
          daily: {
            precipitation_sum: [22],
            temperature_2m_mean: [29]
          }
        })
      })
    });

    const { server, baseUrl } = await createTestServer({ weatherAdapter });
    try {
      const agriA = await registerAndLogin(baseUrl, { email: 'agriA37@example.sn', role: 'AGRICULTEUR' });
      const agriB = await registerAndLogin(baseUrl, { email: 'agriB37@example.sn', role: 'AGRICULTEUR' });

      const res = await fetch(`${baseUrl}/api/ia/rendements`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agriA.token}`
        },
        body: JSON.stringify({
          culture: 'MAIS',
          superficie_ha: 2.5,
          region: 'Thiès',
          latitude: 14.7886,
          longitude: -16.9260
        })
      });

      assert.equal(res.status, 201);
      const data = await res.json();
      assert.equal(data.prediction.rendement_unitaire_tha, 3.2);
      assert.equal(data.prediction.rendement_estime_t, 8.0);
      assert.equal(data.prediction.confiance_min_t, 7.2);
      assert.equal(data.prediction.confiance_max_t, 8.8);
      assert.equal(data.prediction.meteo_snapshot.source, 'live');

      // Isolation ABAC sur GET /api/ia/rendements/:id
      const forbiddenRes = await fetch(`${baseUrl}/api/ia/rendements/${data.prediction.id}`, {
        headers: { Authorization: `Bearer ${agriB.token}` }
      });
      assert.equal(forbiddenRes.status, 403);

      // Propriétaire autorisé
      const ownerRes = await fetch(`${baseUrl}/api/ia/rendements/${data.prediction.id}`, {
        headers: { Authorization: `Bearer ${agriA.token}` }
      });
      assert.equal(ownerRes.status, 200);

      // UUID invalide -> 400
      const badUuidRes = await fetch(`${baseUrl}/api/ia/rendements/not-a-uuid`, {
        headers: { Authorization: `Bearer ${agriA.token}` }
      });
      assert.equal(badUuidRes.status, 400);
    } finally {
      await server.close();
    }
  });

  await t.test('TC-38: POST /api/ia/rendements bascule sur fallback déterministe si Open-Meteo timeout', async () => {
    const weatherAdapter = createWeatherAdapter({
      timeoutMs: 20,
      fetchFn: async () => {
        throw new Error('Network timeout');
      }
    });

    const { server, baseUrl } = await createTestServer({ weatherAdapter });
    try {
      const agri = await registerAndLogin(baseUrl, { email: 'agri38@example.sn', role: 'AGRICULTEUR' });
      const res = await fetch(`${baseUrl}/api/ia/rendements`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agri.token}`
        },
        body: JSON.stringify({
          culture: 'MAIS',
          superficie_ha: 2.5,
          latitude: 14.7886,
          longitude: -16.9260
        })
      });

      assert.equal(res.status, 201);
      const data = await res.json();
      assert.equal(data.prediction.meteo_snapshot.source, 'fallback');
      assert.ok(data.prediction.rendement_estime_t > 0);
    } finally {
      await server.close();
    }
  });

  await t.test('TC-39: POST /api/ia/rendements rejette superficie <= 0 ou culture inconnue (400)', async () => {
    const { server, baseUrl } = await createTestServer();
    try {
      const agri = await registerAndLogin(baseUrl, { email: 'agri39@example.sn', role: 'AGRICULTEUR' });

      const resNeg = await fetch(`${baseUrl}/api/ia/rendements`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agri.token}`
        },
        body: JSON.stringify({
          culture: 'MAIS',
          superficie_ha: -1.5,
          region: 'Thiès',
          latitude: 14.7886,
          longitude: -16.9260
        })
      });
      assert.equal(resNeg.status, 400);

      const resCulture = await fetch(`${baseUrl}/api/ia/rendements`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agri.token}`
        },
        body: JSON.stringify({
          culture: 'INCONNUE',
          superficie_ha: 2.5,
          region: 'Thiès',
          latitude: 14.7886,
          longitude: -16.9260
        })
      });
      assert.equal(resCulture.status, 400);
    } finally {
      await server.close();
    }
  });

  await t.test('TC-40 & TC-41: Diagnostic Maladies photo MinIO, ABAC (403) et image_key inexistant (400)', async () => {
    const { server, baseUrl, stores } = await createTestServer();
    try {
      const agriA = await registerAndLogin(baseUrl, { email: 'agriA40@example.sn', role: 'AGRICULTEUR' });
      const agriB = await registerAndLogin(baseUrl, { email: 'agriB40@example.sn', role: 'AGRICULTEUR' });
      const adminUser = await registerAndLogin(baseUrl, { email: 'admin40@example.sn', role: 'AGRICULTEUR' });
      await stores.userStore.updateRole(adminUser.user.id, 'ADMIN');

      const upload = await uploadDiagnosticImage(baseUrl, agriA.token);
      assert.equal(upload.status, 201);
      assert.equal(upload.bucket, 'diagnostics');

      // TC-40: Diagnostic valide
      const diagRes = await fetch(`${baseUrl}/api/ia/maladies`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agriA.token}`
        },
        body: JSON.stringify({
          culture: 'TOMATE',
          image_key: upload.objectKey,
          region: 'Thiès',
          latitude: 14.7886,
          longitude: -16.9260
        })
      });

      assert.equal(diagRes.status, 201);
      const diagData = await diagRes.json();
      assert.equal(diagData.diagnostic.maladie_detectee, 'Mildiou');
      assert.equal(diagData.diagnostic.score_confiance, 0.87);
      assert.ok(Array.isArray(diagData.diagnostic.recommandations) && diagData.diagnostic.recommandations.length > 0);

      // TC-41: ABAC GET /api/ia/maladies/:id -> 403 pour agriB
      const abacRes = await fetch(`${baseUrl}/api/ia/maladies/${diagData.diagnostic.id}`, {
        headers: { Authorization: `Bearer ${agriB.token}` }
      });
      assert.equal(abacRes.status, 403);

      // GET /api/ia/maladies/:id -> 200 pour agriA
      const ownRes = await fetch(`${baseUrl}/api/ia/maladies/${diagData.diagnostic.id}`, {
        headers: { Authorization: `Bearer ${agriA.token}` }
      });
      assert.equal(ownRes.status, 200);

      // Négatif: image_key inexistant -> 400
      const missingRes = await fetch(`${baseUrl}/api/ia/maladies`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agriA.token}`
        },
        body: JSON.stringify({
          culture: 'TOMATE',
          image_key: 'inexistant.jpg'
        })
      });
      assert.equal(missingRes.status, 400);

      // Négatif: agriB tente d'utiliser l'image_key d'agriA -> 403
      const hijackRes = await fetch(`${baseUrl}/api/ia/maladies`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agriB.token}`
        },
        body: JSON.stringify({
          culture: 'TOMATE',
          image_key: upload.objectKey
        })
      });
      assert.equal(hijackRes.status, 403);

      // Image diagnostics proxy: 200 pour propriétaire, 403 pour agriB
      const imgOwn = await fetch(`${baseUrl}/api/images/diagnostics/${upload.objectKey}`, {
        headers: { Authorization: `Bearer ${agriA.token}` }
      });
      assert.equal(imgOwn.status, 200);

      const imgOther = await fetch(`${baseUrl}/api/images/diagnostics/${upload.objectKey}`, {
        headers: { Authorization: `Bearer ${agriB.token}` }
      });
      assert.equal(imgOther.status, 403);

      const imgAdmin = await fetch(`${baseUrl}/api/images/diagnostics/${upload.objectKey}`, {
        headers: { Authorization: `Bearer ${adminUser.token}` }
      });
      assert.equal(imgAdmin.status, 200);
    } finally {
      await server.close();
    }
  });
});
