import { AppError } from '../utils/errors.js';
import { SUPPORTED_CROPS } from './yieldPredictor.js';

export const SOIL_MOISTURE_LEVELS = Object.freeze({
  SEC: 15,
  MODERE: 35,
  HUMIDE: 60,
  SATURE: 85
});

const BASE_CROP_WATER_MM = {
  TOMATE: 5.0,
  MAIS: 4.5,
  OIGNON: 4.0,
  RIZ: 7.0,
  MANGUE: 3.5,
  MIL: 3.0,
  ARACHIDE: 3.5
};

function isBlankOrBoolean(val) {
  return (
    val === null ||
    val === undefined ||
    typeof val === 'boolean' ||
    (typeof val === 'string' && val.trim() === '')
  );
}

/**
 * Calcul déterministe du bilan hydrique journalier (besoin_mm, volume_litres, créneau).
 * 1 mm d'eau sur 1 m² équivaut à 1 litre.
 */
export function optimizeIrrigation({
  culture,
  humidite_sol_pct,
  etat_sol,
  superficie_m2 = 1000,
  pluie_prevue_mm = 0,
  temperature_max = 30
} = {}) {
  const normCulture = typeof culture === 'string' ? culture.trim().toUpperCase() : '';
  if (!SUPPORTED_CROPS.has(normCulture)) {
    throw new AppError(
      400,
      `Culture non supportée (${Array.from(SUPPORTED_CROPS).join(', ')})`,
      'UNSUPPORTED_CULTURE'
    );
  }

  let normEtatSol = null;
  let humidite;

  if (etat_sol !== undefined && etat_sol !== null) {
    const candidate = typeof etat_sol === 'string' ? etat_sol.trim().toUpperCase() : '';
    if (!Object.prototype.hasOwnProperty.call(SOIL_MOISTURE_LEVELS, candidate)) {
      throw new AppError(
        400,
        `etat_sol invalide (${Object.keys(SOIL_MOISTURE_LEVELS).join(', ')})`,
        'INVALID_SOIL_STATE'
      );
    }
    normEtatSol = candidate;
    humidite = SOIL_MOISTURE_LEVELS[normEtatSol];
  } else {
    if (isBlankOrBoolean(humidite_sol_pct)) {
      throw new AppError(400, 'humidite_sol_pct doit être compris entre 0 et 100', 'INVALID_SOIL_HUMIDITY');
    }
    humidite = Number(humidite_sol_pct);
    if (!Number.isFinite(humidite) || humidite < 0 || humidite > 100) {
      throw new AppError(400, 'humidite_sol_pct doit être compris entre 0 et 100', 'INVALID_SOIL_HUMIDITY');
    }
  }

  if (isBlankOrBoolean(superficie_m2)) {
    throw new AppError(400, 'superficie_m2 doit être strictement positive (> 0)', 'INVALID_AREA');
  }
  const areaM2 = Number(superficie_m2);
  if (!Number.isFinite(areaM2) || areaM2 <= 0) {
    throw new AppError(400, 'superficie_m2 doit être strictement positive (> 0)', 'INVALID_AREA');
  }

  const pluie = Number.isFinite(Number(pluie_prevue_mm)) ? Math.max(0, Number(pluie_prevue_mm)) : 0;
  const tempMax = Number.isFinite(Number(temperature_max)) ? Number(temperature_max) : 30;

  const baseMm = BASE_CROP_WATER_MM[normCulture] ?? 4.5;

  let deficitHumiditeMm = 0;
  if (humidite < 50) {
    deficitHumiditeMm = (50 - humidite) * 0.04;
  } else if (humidite >= 80) {
    deficitHumiditeMm = -baseMm;
  } else if (humidite > 60) {
    deficitHumiditeMm = -(humidite - 60) * 0.08;
  }

  const etpTempMm = tempMax > 28 ? (tempMax - 28) * 0.125 : -(28 - tempMax) * 0.05;
  const rawNeedMm = baseMm + deficitHumiditeMm + etpTempMm - pluie * 0.8;
  const besoinMm = Math.max(0, Math.round(rawNeedMm * 10) / 10);
  const volumeLitres = Math.round(besoinMm * areaM2);

  let creneauConseille = 'Irrigation non nécessaire';
  if (besoinMm > 0) {
    creneauConseille = tempMax >= 25 ? '06:00-08:00' : '18:00-20:00';
  }

  const justification =
    besoinMm === 0
      ? `Humidité du sol (${humidite}%) ou pluie prévue (${pluie} mm) suffisante pour ${normCulture}. Aucun apport requis aujourd'hui.`
      : `Sol à ${humidite}% d'humidité, T° max ${tempMax}°C et pluie prévue ${pluie} mm : apport conseillé de ${besoinMm} mm (${volumeLitres} L sur ${areaM2} m²) sur le créneau ${creneauConseille} pour limiter l'évaporation.`;

  return {
    culture: normCulture,
    etat_sol: normEtatSol,
    humidite_sol_pct: humidite,
    superficie_m2: areaM2,
    besoin_mm: besoinMm,
    volume_mm: besoinMm,
    volume_litres: volumeLitres,
    creneau_conseille: creneauConseille,
    justification
  };
}
