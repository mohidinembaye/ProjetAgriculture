import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { humanizeError } from '../src/utils/humanizeError.js';
import {
  SENEGAL_ZONES,
  findNearestRegion,
  normalizeSevenDayForecast,
  normalizeZoneWeather
} from '../src/utils/senegalRegions.js';
import {
  getDiagnosticPrimaryImage,
  getProductFallbackImage,
  getProductPrimaryImage,
  getSignalementPrimaryImage
} from '../src/utils/media.js';

function walkDir(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkDir(full, acc);
    else acc.push(full);
  }
  return acc;
}

test('humanizeError masque les codes HTTP bruts et reste chaleureux (positif & négatif)', () => {
  const e401 = humanizeError({ status: 401, message: 'Erreur HTTP 401 Unauthorized' }, 'auth');
  assert.equal(e401.tone, 'warning');
  assert.doesNotMatch(e401.message, /\b401\b/);
  assert.doesNotMatch(e401.title, /\b401\b/);

  const e409Stock = humanizeError({
    status: 409,
    code: 'INSUFFICIENT_STOCK',
    message: '409 Conflict: stock insuffisant',
    details: { produit_id: 'p1', stock_disponible: 3 }
  });
  assert.equal(e409Stock.tone, 'warning');
  assert.doesNotMatch(e409Stock.message, /\b409\b/);
  assert.equal(e409Stock.details.stock_disponible, 3);

  const e500 = humanizeError({ status: 500, message: 'HTTP 500 Internal Server Error' });
  assert.equal(e500.tone, 'error');
  assert.doesNotMatch(e500.message, /\b500\b/);

  const eUnknown = humanizeError(null);
  assert.equal(eUnknown.tone, 'error');
  assert.ok(eUnknown.message.length > 0);
});

test('senegalRegions identifie la région la plus proche et normalise la météo backend', () => {
  assert.equal(SENEGAL_ZONES.length, 6);
  assert.equal(findNearestRegion(12.57, -16.27).region, 'Ziguinchor');
  assert.equal(findNearestRegion(16.02, -16.49).region, 'Saint-Louis');
  // Cas négatif : coordonnées invalides -> fallback Thiès
  assert.equal(findNearestRegion('invalid', null).region, 'Thiès');

  const norm = normalizeZoneWeather({
    region: 'Louga',
    nom_wolof: 'Luga',
    temp_actuelle_c: 36.2,
    temp_max_c: 38.5,
    pluie_7j_mm: 1.2,
    humidite_pct: 35,
    vent_kmh: 22,
    condition: 'Chaud et sec',
    condition_wolof: 'Naaj bu tàng te wow',
    source: 'live'
  });
  assert.equal(norm.region, 'Louga');
  assert.equal(norm.iconType, 'hot');
  assert.equal(norm.source, 'live');
  assert.equal(norm.previsions_7j.length, 7);

  const fallbackDaily = normalizeSevenDayForecast([], 29, 10);
  assert.equal(fallbackDaily.length, 7);
});

test('media priorise les URLs MinIO et bascule sur les fallbacks locaux', () => {
  assert.equal(
    getProductPrimaryImage({ image_url: '/api/images/produits/abc.jpg', titre: 'Mangues' }),
    '/api/images/produits/abc.jpg'
  );
  assert.equal(
    getProductPrimaryImage({ image_object_key: 'xyz.jpg', titre: 'Riz' }),
    '/api/images/produits/xyz.jpg'
  );
  assert.equal(getProductFallbackImage({ titre: 'Oignon de Potou' }), '/images/prod_oignon_potou.jpg');
  assert.equal(
    getSignalementPrimaryImage({ image_keys: ['sig-1.jpg'] }),
    '/api/images/signalements/sig-1.jpg'
  );
  assert.equal(
    getDiagnosticPrimaryImage({ image_key: 'diag-1.png' }),
    '/api/images/diagnostics/diag-1.png'
  );
  // Cas négatif sans clé MinIO
  assert.equal(getDiagnosticPrimaryImage({}), '/images/disease_leaf_scan.jpg');
});

test('garde-fous UI : zéro emoji Unicode et zéro barre de recherche dans frontend/src', () => {
  const srcRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../src');
  const files = walkDir(srcRoot);
  const emojiRegex = /\p{Extended_Pictographic}/u;

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = path.relative(srcRoot, file);
    assert.equal(
      emojiRegex.test(content),
      false,
      `Emoji Unicode interdit détecté dans frontend/src/${rel}`
    );
    assert.equal(
      /type=['"]search['"]/i.test(content),
      false,
      `Barre <input type="search"> interdite détectée dans frontend/src/${rel}`
    );
  }
});
