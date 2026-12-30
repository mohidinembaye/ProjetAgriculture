import { AppError } from '../utils/errors.js';
import { SUPPORTED_CROPS } from './yieldPredictor.js';

const DEFAULT_PRICE_SERIES = {
  OIGNON: {
    Dakar: [400, 420, 435, 450, 465, 480],
    Thiès: [380, 395, 410, 425, 440, 455],
    default: [390, 405, 420, 435, 450, 465]
  },
  TOMATE: {
    Dakar: [500, 510, 520, 515, 530, 540],
    Thiès: [460, 470, 475, 480, 490, 500],
    default: [450, 460, 465, 470, 480, 490]
  },
  MAIS: {
    Dakar: [310, 315, 320, 325, 330, 335],
    default: [290, 295, 300, 302, 305, 310]
  },
  MIL: {
    default: [280, 285, 288, 290, 295, 300]
  },
  RIZ: {
    default: [410, 415, 420, 422, 425, 430]
  },
  ARACHIDE: {
    default: [480, 490, 500, 505, 515, 525]
  },
  MANGUE: {
    default: [550, 560, 540, 530, 520, 510]
  }
};

const DEFAULT_SELL_THRESHOLDS = {
  OIGNON: 470,
  TOMATE: 520,
  MAIS: 325,
  MIL: 295,
  RIZ: 425,
  ARACHIDE: 510,
  MANGUE: 540
};

/**
 * Régression linéaire ordinaire sur la fenêtre récente (jusqu'aux 4 derniers points hebdomadaires)
 * afin de capturer fidèlement la dynamique de court terme sans sur-lisser.
 */
function computeRecentSlopePerWeek(series) {
  const window = series.slice(-Math.min(series.length, 4));
  const n = window.length;
  if (n < 2) return 0;

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i += 1) {
    sumX += i;
    sumY += window[i];
    sumXY += i * window[i];
    sumXX += i * i;
  }

  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return 0;
  return (n * sumXY - sumX * sumY) / denom;
}

/**
 * Prévision des prix agricoles par séries temporelles (régression linéaire + moyenne mobile).
 */
export function forecastPrice({
  culture,
  marche = 'Dakar',
  horizon_jours = 7,
  historique_prix = null,
  seuil_vente_favorable = null,
  source_donnees = null
} = {}) {
  const normCulture = typeof culture === 'string' ? culture.trim().toUpperCase() : '';
  if (!SUPPORTED_CROPS.has(normCulture)) {
    throw new AppError(
      400,
      `Culture non supportée (${Array.from(SUPPORTED_CROPS).join(', ')})`,
      'UNSUPPORTED_CULTURE'
    );
  }

  if (
    horizon_jours === null ||
    horizon_jours === undefined ||
    horizon_jours === '' ||
    typeof horizon_jours === 'boolean'
  ) {
    throw new AppError(400, 'horizon_jours doit être compris entre 1 et 90 jours', 'INVALID_HORIZON');
  }
  const horizon = Number(horizon_jours);
  if (!Number.isFinite(horizon) || horizon <= 0 || horizon > 90) {
    throw new AppError(400, 'horizon_jours doit être compris entre 1 et 90 jours', 'INVALID_HORIZON');
  }

  const normMarche = typeof marche === 'string' && marche.trim() ? marche.trim() : 'Dakar';

  let series;
  if (historique_prix !== null && historique_prix !== undefined) {
    if (!Array.isArray(historique_prix) || historique_prix.length < 2) {
      throw new AppError(400, 'historique_prix doit contenir au moins 2 relevés positifs', 'INVALID_PRICE_HISTORY');
    }
    series = historique_prix.map((v) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0) {
        throw new AppError(400, 'Chaque valeur de historique_prix doit être un nombre > 0', 'INVALID_PRICE_HISTORY');
      }
      return n;
    });
  } else {
    const cropSeries = DEFAULT_PRICE_SERIES[normCulture] || DEFAULT_PRICE_SERIES.OIGNON;
    series = cropSeries[normMarche] || cropSeries.default;
  }

  const lastPrice = series[series.length - 1];
  const slopePerWeek = computeRecentSlopePerWeek(series);
  const weeksAhead = horizon / 7;
  const projectedRaw = Math.max(1, lastPrice + slopePerWeek * weeksAhead);
  const prixProjeteKg = Math.round(projectedRaw);

  const deltaPct = (prixProjeteKg - lastPrice) / lastPrice;
  let tendance = 'STABLE';
  if (deltaPct > 0.015) {
    tendance = 'HAUSSE';
  } else if (deltaPct < -0.015) {
    tendance = 'BAISSE';
  }

  const seuil =
    seuil_vente_favorable !== null && seuil_vente_favorable !== undefined
      ? Number(seuil_vente_favorable)
      : DEFAULT_SELL_THRESHOLDS[normCulture] ?? Math.round(lastPrice * 0.98);

  if (!Number.isFinite(seuil) || seuil <= 0) {
    throw new AppError(400, 'seuil_vente_favorable invalide', 'INVALID_THRESHOLD');
  }

  const venteFavorable = tendance !== 'BAISSE' && prixProjeteKg >= seuil;

  const steps = Math.min(horizon, 7);
  const previsions = [];
  for (let s = 0; s <= steps; s += 1) {
    const dayOffset = Math.round((s / steps) * horizon);
    const estPrice = Math.round(Math.max(1, lastPrice + slopePerWeek * (dayOffset / 7)));
    previsions.push({
      jour: `J+${dayOffset}`,
      prix_kg: estPrice
    });
  }

  const recommandation = venteFavorable
    ? `Fenêtre de vente favorable détectée sur ${normMarche} : le prix projeté (${prixProjeteKg} FCFA/kg à J+${horizon}) dépasse le seuil de ${seuil} FCFA/kg.`
    : tendance === 'BAISSE'
      ? `Tendance baissière sur ${normMarche} (${prixProjeteKg} FCFA/kg à J+${horizon}). Envisagez de sécuriser vos ventes rapidement ou de stocker si possible.`
      : `Marché stable sur ${normMarche} (${prixProjeteKg} FCFA/kg à J+${horizon}, seuil cible ${seuil} FCFA/kg).`;

  const confiance = Math.min(0.95, Math.round((0.72 + Math.min(series.length, 10) * 0.02) * 100) / 100);

  const resolvedSource =
    source_donnees || (historique_prix !== null && historique_prix !== undefined ? 'HISTORIQUE_REEL' : 'REFERENCE_DEFAUT');

  return {
    culture: normCulture,
    marche: normMarche,
    horizon_jours: horizon,
    prix_actuel_kg: lastPrice,
    prix_projete_kg: prixProjeteKg,
    seuil_vente_favorable: seuil,
    tendance,
    vente_favorable: venteFavorable,
    confiance,
    recommandation,
    source_donnees: resolvedSource,
    historique_utilise: series,
    previsions
  };
}
