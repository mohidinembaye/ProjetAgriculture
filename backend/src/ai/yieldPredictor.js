import { AppError } from '../utils/errors.js';

export const SUPPORTED_CROPS = new Set([
  'MAIS',
  'MIL',
  'RIZ',
  'ARACHIDE',
  'TOMATE',
  'OIGNON',
  'MANGUE'
]);

const CROP_BASELINES = {
  MAIS: { baseTha: 3.2, optRain: [18, 35], optTemp: [24, 31] },
  MIL: { baseTha: 1.4, optRain: [10, 25], optTemp: [26, 34] },
  RIZ: { baseTha: 4.5, optRain: [25, 50], optTemp: [24, 32] },
  ARACHIDE: { baseTha: 1.6, optRain: [15, 30], optTemp: [25, 32] },
  TOMATE: { baseTha: 22.0, optRain: [15, 30], optTemp: [20, 28] },
  OIGNON: { baseTha: 20.0, optRain: [10, 25], optTemp: [18, 28] },
  MANGUE: { baseTha: 10.0, optRain: [15, 40], optTemp: [24, 33] }
};

const REGION_FACTORS = {
  THIES: 1.0,
  'THIÈS': 1.0,
  DAKAR: 0.98,
  SAINT_LOUIS: 1.04,
  'SAINT-LOUIS': 1.04,
  KAOLACK: 1.02,
  ZIGUINCHOR: 1.06,
  LOUGA: 0.94,
  DIOURBEL: 0.96,
  TAMBACOUNDA: 0.97
};

function round3(value) {
  return Math.round(value * 1000) / 1000;
}

function computeRangeFactor(value, [minOpt, maxOpt], penaltyLow = 0.85, penaltyHigh = 0.9) {
  if (value >= minOpt && value <= maxOpt) return 1.0;
  if (value < minOpt) {
    const gap = Math.min(1, (minOpt - value) / Math.max(1, minOpt));
    return Math.max(penaltyLow, 1 - gap * (1 - penaltyLow));
  }
  const gap = Math.min(1, (value - maxOpt) / Math.max(1, maxOpt));
  return Math.max(penaltyHigh, 1 - gap * (1 - penaltyHigh));
}

export function predictYield({
  culture,
  superficie_ha,
  region = 'Thiès',
  latitude,
  longitude,
  meteo_snapshot
}) {
  const normalizedCulture = typeof culture === 'string' ? culture.trim().toUpperCase() : '';
  if (!SUPPORTED_CROPS.has(normalizedCulture)) {
    throw new AppError(
      400,
      `Culture non supportée (${Array.from(SUPPORTED_CROPS).join(', ')})`,
      'UNSUPPORTED_CULTURE'
    );
  }

  const area = Number(superficie_ha);
  if (!Number.isFinite(area) || area <= 0) {
    throw new AppError(400, 'La superficie_ha doit être strictement positive (> 0)', 'INVALID_AREA');
  }

  const baseline = CROP_BASELINES[normalizedCulture];
  const pluie = Number(meteo_snapshot?.pluie_7j_mm ?? 18);
  const temp = Number(meteo_snapshot?.temp_moy_c ?? 29);
  const isFallback = meteo_snapshot?.source === 'fallback';

  const rainFactor = computeRangeFactor(pluie, baseline.optRain, 0.8, 0.92);
  const tempFactor = computeRangeFactor(temp, baseline.optTemp, 0.88, 0.85);
  const regionKey = typeof region === 'string' ? region.trim().toUpperCase() : 'THIES';
  const regionFactor = REGION_FACTORS[regionKey] ?? 1.0;

  const rendementUnitaire = round3(baseline.baseTha * rainFactor * tempFactor * regionFactor);
  const rendementTotal = round3(rendementUnitaire * area);
  const marginPct = isFallback ? 0.15 : 0.1;

  const confianceMin = round3(rendementTotal * (1 - marginPct));
  const confianceMax = round3(rendementTotal * (1 + marginPct));

  const facteurs = [
    {
      nom: 'Pluviométrie 7j',
      valeur: `${pluie} mm`,
      impact: rainFactor >= 0.98 ? 'Optimal' : 'Modéré'
    },
    {
      nom: 'Température moyenne',
      valeur: `${temp} °C`,
      impact: tempFactor >= 0.98 ? 'Favorable' : 'Contrainte thermique'
    },
    {
      nom: 'Zone agro-écologique',
      valeur: region || 'Sénégal',
      impact: `Coefficient ${regionFactor}`
    },
    {
      nom: 'Source météo',
      valeur: isFallback ? 'fallback' : 'live',
      impact: `Marge d'incertitude ±${Math.round(marginPct * 100)}%`
    }
  ];

  return {
    culture: normalizedCulture,
    superficie_ha: area,
    latitude: Number(latitude),
    longitude: Number(longitude),
    rendement_unitaire_tha: rendementUnitaire,
    rendement_estime_t: rendementTotal,
    confiance_min_t: confianceMin,
    confiance_max_t: confianceMax,
    facteurs
  };
}
