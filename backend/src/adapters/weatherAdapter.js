import { AppError } from '../utils/errors.js';

const DEFAULT_TIMEOUT_MS = 3000;
const DEFAULT_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_CACHE_ENTRIES = 500;

const FRENCH_SHORT_DAYS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

export const SENEGAL_ZONES = [
  {
    id: 'dakar',
    region: 'Dakar',
    nom_wolof: 'Ndakaaru',
    zone_agro: 'Cap-Vert & Niayes Sud',
    latitude: 14.7167,
    longitude: -17.4677,
    cultures_phares: ['TOMATE', 'OIGNON', 'MANGUE']
  },
  {
    id: 'thies',
    region: 'Thiès',
    nom_wolof: 'Cees',
    zone_agro: 'Niayes & Bassin Maraîcher',
    latitude: 14.7886,
    longitude: -16.926,
    cultures_phares: ['TOMATE', 'OIGNON', 'MAIS', 'MANGUE']
  },
  {
    id: 'saint-louis',
    region: 'Saint-Louis',
    nom_wolof: 'Ndar',
    zone_agro: 'Vallée du Fleuve Sénégal',
    latitude: 16.0179,
    longitude: -16.4896,
    cultures_phares: ['RIZ', 'TOMATE', 'OIGNON']
  },
  {
    id: 'louga',
    region: 'Louga',
    nom_wolof: 'Luga',
    zone_agro: 'Zone Sylvo-Pastorale & Potou',
    latitude: 15.6144,
    longitude: -16.2287,
    cultures_phares: ['OIGNON', 'MIL', 'ARACHIDE']
  },
  {
    id: 'kaolack',
    region: 'Kaolack',
    nom_wolof: 'Kawolax',
    zone_agro: 'Bassin Arachidier',
    latitude: 14.152,
    longitude: -16.0726,
    cultures_phares: ['ARACHIDE', 'MIL', 'MAIS']
  },
  {
    id: 'ziguinchor',
    region: 'Ziguinchor',
    nom_wolof: 'Sigiicoor',
    zone_agro: 'Casamance Fruitière & Rizicole',
    latitude: 12.5681,
    longitude: -16.2719,
    cultures_phares: ['MANGUE', 'RIZ', 'MAIS']
  }
];

function stripAccents(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function findZoneByRegion(regionName) {
  if (!regionName || typeof regionName !== 'string') return null;
  const key = stripAccents(regionName);
  return (
    SENEGAL_ZONES.find((z) => {
      const reg = stripAccents(z.region);
      const wol = stripAccents(z.nom_wolof);
      return reg === key || z.id === key || wol === key;
    }) || null
  );
}

function round1(val) {
  return Math.round(Number(val) * 10) / 10;
}

function isBlankOrBoolean(val) {
  return (
    val === null ||
    val === undefined ||
    typeof val === 'boolean' ||
    (typeof val === 'string' && val.trim() === '')
  );
}

export function validateCoordinates(latitude, longitude) {
  if (isBlankOrBoolean(latitude)) {
    throw new AppError(400, 'Latitude invalide (bornes [-90, 90])', 'INVALID_COORDINATES');
  }
  if (isBlankOrBoolean(longitude)) {
    throw new AppError(400, 'Longitude invalide (bornes [-180, 180])', 'INVALID_COORDINATES');
  }
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new AppError(400, 'Latitude invalide (bornes [-90, 90])', 'INVALID_COORDINATES');
  }
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    throw new AppError(400, 'Longitude invalide (bornes [-180, 180])', 'INVALID_COORDINATES');
  }
  return { lat, lon };
}

function formatDateYmd(baseMs, offsetDays) {
  const d = new Date(baseMs + offsetDays * 24 * 60 * 60 * 1000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getFrenchShortDay(ymd) {
  const d = new Date(`${ymd}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return 'Lun';
  return FRENCH_SHORT_DAYS[d.getUTCDay()];
}

export function describeWeatherCondition({
  weatherCode = null,
  pluie24h = 0,
  pluie7j = 0,
  tempMax = 30,
  ventKmh = 16,
  humiditePct = 60
}) {
  const code = Number.isFinite(Number(weatherCode)) ? Number(weatherCode) : null;

  if ((code !== null && code >= 95) || pluie24h >= 30) {
    return {
      condition: 'Orageux / Fortes pluies',
      condition_wolof: 'Taw bu mag ak kàddoor'
    };
  }
  if ((code !== null && code >= 51 && code <= 82) || pluie24h >= 5) {
    return {
      condition: 'Pluvieux',
      condition_wolof: 'Taw day wàcc'
    };
  }
  if (pluie24h >= 1) {
    return {
      condition: 'Averses éparses',
      condition_wolof: 'Taw bu ndaw'
    };
  }
  if (tempMax >= 36 && pluie7j < 5) {
    return {
      condition: 'Chaud et sec',
      condition_wolof: 'Naaj bu tàng te wow'
    };
  }
  if (ventKmh >= 40) {
    return {
      condition: 'Venteux',
      condition_wolof: 'Ngelaw bu mag'
    };
  }
  if ((code !== null && code >= 2 && code <= 48) || humiditePct >= 75) {
    return {
      condition: 'Partiellement nuageux',
      condition_wolof: 'Niir yu néew'
    };
  }
  return {
    condition: 'Ensoleillé',
    condition_wolof: 'Naaj bu rafet'
  };
}

export function computeRiskLevel({ pluie7j = 15, pluie24h = 0, tempMax = 30, ventKmh = 16 }) {
  if (ventKmh >= 60 || pluie24h >= 50 || tempMax >= 41) {
    return 'CRITIQUE';
  }
  if ((pluie7j < 5 && tempMax > 35) || pluie24h >= 25 || ventKmh >= 40) {
    return 'ELEVE';
  }
  if (tempMax >= 34 || pluie7j < 10 || pluie24h >= 10) {
    return 'MODERE';
  }
  return 'FAIBLE';
}

export function buildAgronomicAdvice({ pluie7j = 15, pluie24h = 0, tempMax = 30, ventKmh = 16, humiditePct = 60 }) {
  if (ventKmh >= 60 || pluie24h >= 50) {
    return 'Conditions météo sévères : mettez les récoltes à l’abri, consolidez les serres et tuteurs, et reportez tout traitement foliaire.';
  }
  if (pluie7j < 5 && tempMax > 35) {
    return 'Risque de stress hydrique élevé : privilégiez un arrosage matinal (06:00-08:00), paillez le sol pour conserver l’humidité et surveillez les jeunes plants.';
  }
  if (pluie24h >= 15 || humiditePct >= 80) {
    return 'Forte humidité favorable aux champignons (mildiou, alternariose) : vérifiez le drainage des parcelles et inspectez les feuilles basses.';
  }
  if (ventKmh >= 35) {
    return 'Vent soutenu : évitez la pulvérisation phytosanitaire et protégez les pépinières sensibles au dessèchement.';
  }
  return 'Conditions agro-météorologiques favorables : fenêtre idéale pour les travaux culturaux, le semis et la récolte.';
}

function buildFallbackWeather(lat, lon, nowIso) {
  const nowMs = Date.parse(nowIso) || Date.now();
  const absLat = Math.abs(lat);

  let pluie7j;
  let tempMoy;
  let tempMaxBase;
  let ventKmh;
  let humiditePct;

  if (absLat < 13.5) {
    // Casamance / Ziguinchor : plus humide et pluvieux
    pluie7j = 26.0;
    tempMoy = 28.5;
    tempMaxBase = 32.0;
    ventKmh = 14;
    humiditePct = 74;
  } else if (absLat >= 15.8) {
    // Vallée du Fleuve / Saint-Louis : venteux et modéré
    pluie7j = 8.5;
    tempMoy = 30.5;
    tempMaxBase = 34.5;
    ventKmh = 28;
    humiditePct = 56;
  } else if (absLat >= 15.3 && lon > -16.6) {
    // Louga / sylvo-pastoral : chaud et sec
    pluie7j = 4.2;
    tempMoy = 33.0;
    tempMaxBase = 37.5;
    ventKmh = 22;
    humiditePct = 38;
  } else if (lon < -17.1) {
    // Dakar / littoral : plus frais et ventilé
    pluie7j = 12.0;
    tempMoy = 27.5;
    tempMaxBase = 30.5;
    ventKmh = 24;
    humiditePct = 71;
  } else if (absLat < 14.5) {
    // Kaolack / Bassin arachidier
    pluie7j = 16.0;
    tempMoy = 31.2;
    tempMaxBase = 35.0;
    ventKmh = 17;
    humiditePct = 52;
  } else {
    // Thiès / Niayes
    pluie7j = 18.0;
    tempMoy = 29.5;
    tempMaxBase = 33.0;
    ventKmh = 18;
    humiditePct = 58;
  }

  const rainWeights = [0.15, 0.1, 0.25, 0.15, 0.05, 0.1, 0.2];
  const tempDeltas = [0, 0.5, -0.5, 0.2, 0.8, 0.4, -0.3];
  const humDeltas = [0, -2, 6, 3, -4, -1, 4];

  const previsions7j = rainWeights.map((w, idx) => {
    const date = formatDateYmd(nowMs, idx);
    const pluieMm = round1(pluie7j * w);
    const dMax = round1(tempMaxBase + tempDeltas[idx]);
    const dMin = round1(tempMoy - 4.5 + tempDeltas[idx] * 0.5);
    const dHum = Math.max(20, Math.min(95, Math.round(humiditePct + humDeltas[idx])));
    const desc = describeWeatherCondition({
      pluie24h: pluieMm,
      pluie7j,
      tempMax: dMax,
      ventKmh,
      humiditePct: dHum
    });

    return {
      jour: getFrenchShortDay(date),
      date,
      temp_max_c: dMax,
      temp_min_c: dMin,
      pluie_mm: pluieMm,
      humidite_pct: dHum,
      condition: desc.condition,
      condition_wolof: desc.condition_wolof
    };
  });

  const pluie24h = previsions7j[0].pluie_mm;
  const tempMax = round1(Math.max(...previsions7j.map((d) => d.temp_max_c)));
  const tempActuelle = round1(tempMoy + 1.0);
  const { condition, condition_wolof } = describeWeatherCondition({
    pluie24h,
    pluie7j,
    tempMax,
    ventKmh,
    humiditePct
  });
  const niveauRisque = computeRiskLevel({ pluie7j, pluie24h, tempMax, ventKmh });
  const conseilAgricole = buildAgronomicAdvice({ pluie7j, pluie24h, tempMax, ventKmh, humiditePct });

  return {
    source: 'fallback',
    latitude: lat,
    longitude: lon,
    temp_actuelle_c: tempActuelle,
    pluie_7j_mm: pluie7j,
    pluie_24h_mm: pluie24h,
    temp_moy_c: tempMoy,
    temp_max_c: tempMax,
    vent_kmh: ventKmh,
    humidite_pct: humiditePct,
    condition,
    condition_wolof,
    conseil_agricole: conseilAgricole,
    niveau_risque: niveauRisque,
    previsions_7j: previsions7j,
    cached: false,
    fetched_at: nowIso
  };
}

function parseOpenMeteoResponse(payload, lat, lon, nowIso) {
  const nowMs = Date.parse(nowIso) || Date.now();
  const daily = payload?.daily || {};
  const current = payload?.current || {};

  const precipArr = Array.isArray(daily.precipitation_sum)
    ? daily.precipitation_sum.map(Number).filter(Number.isFinite)
    : [];
  const rawTempMeanArr = Array.isArray(daily.temperature_2m_mean)
    ? daily.temperature_2m_mean.map(Number).filter(Number.isFinite)
    : [];
  const rawTempMaxArr = Array.isArray(daily.temperature_2m_max)
    ? daily.temperature_2m_max.map(Number).filter(Number.isFinite)
    : [];
  const rawTempMinArr = Array.isArray(daily.temperature_2m_min)
    ? daily.temperature_2m_min.map(Number).filter(Number.isFinite)
    : [];
  const rawHumidArr = Array.isArray(daily.relative_humidity_2m_mean)
    ? daily.relative_humidity_2m_mean.map(Number).filter(Number.isFinite)
    : [];
  const rawTimes = Array.isArray(daily.time) ? daily.time : [];
  const rawCodes = Array.isArray(daily.weather_code) ? daily.weather_code : [];

  // Rétrocompatibilité stricte : accepter temperature_2m_mean seul ou max+min
  const tempMeanArr =
    rawTempMeanArr.length > 0
      ? rawTempMeanArr
      : rawTempMaxArr.map((maxV, idx) => {
          const minV = rawTempMinArr[idx] ?? maxV - 8;
          return round1((maxV + minV) / 2);
        });

  if (precipArr.length === 0 || tempMeanArr.length === 0) {
    throw new Error('Réponse Open-Meteo incomplète');
  }

  const windowPrecip = precipArr.slice(0, 7);
  const windowTempMean = tempMeanArr.slice(0, 7);
  const windowTempMax =
    rawTempMaxArr.length > 0
      ? rawTempMaxArr.slice(0, 7)
      : windowTempMean.map((t) => round1(t + 2.5));
  const windowTempMin =
    rawTempMinArr.length > 0
      ? rawTempMinArr.slice(0, 7)
      : windowTempMean.map((t) => round1(t - 3.0));

  const pluie7j = round1(windowPrecip.reduce((acc, v) => acc + v, 0));
  const pluie24h = round1(windowPrecip[0] ?? 0);
  const tempMoy = round1(windowTempMean.reduce((acc, v) => acc + v, 0) / windowTempMean.length);
  const tempMax = round1(Math.max(...windowTempMax));

  const tempActuelle = Number.isFinite(Number(current.temperature_2m))
    ? round1(Number(current.temperature_2m))
    : tempMoy;
  const ventKmh = Number.isFinite(Number(current.wind_speed_10m))
    ? round1(Number(current.wind_speed_10m))
    : 16;
  const humiditePct = Number.isFinite(Number(current.relative_humidity_2m))
    ? Math.round(Number(current.relative_humidity_2m))
    : rawHumidArr.length > 0
      ? Math.round(rawHumidArr[0])
      : 62;

  const previsions7j = Array.from({ length: 7 }, (_, idx) => {
    const srcIdx = Math.min(idx, windowTempMean.length - 1);
    const pIdx = Math.min(idx, windowPrecip.length - 1);
    const date = typeof rawTimes[idx] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawTimes[idx])
      ? rawTimes[idx]
      : formatDateYmd(nowMs, idx);
    const dMax = round1(windowTempMax[srcIdx]);
    const dMin = round1(windowTempMin[srcIdx]);
    const dRain = idx < windowPrecip.length ? round1(windowPrecip[pIdx]) : 0;
    const dHum =
      rawHumidArr[idx] !== undefined && Number.isFinite(rawHumidArr[idx])
        ? Math.round(rawHumidArr[idx])
        : humiditePct;
    const dCode = rawCodes[idx] !== undefined ? rawCodes[idx] : null;
    const desc = describeWeatherCondition({
      weatherCode: dCode,
      pluie24h: dRain,
      pluie7j,
      tempMax: dMax,
      ventKmh,
      humiditePct: dHum
    });

    return {
      jour: getFrenchShortDay(date),
      date,
      temp_max_c: dMax,
      temp_min_c: dMin,
      pluie_mm: dRain,
      humidite_pct: dHum,
      condition: desc.condition,
      condition_wolof: desc.condition_wolof
    };
  });

  const { condition, condition_wolof } = describeWeatherCondition({
    weatherCode: current.weather_code ?? rawCodes[0] ?? null,
    pluie24h,
    pluie7j,
    tempMax,
    ventKmh,
    humiditePct
  });
  const niveauRisque = computeRiskLevel({ pluie7j, pluie24h, tempMax, ventKmh });
  const conseilAgricole = buildAgronomicAdvice({ pluie7j, pluie24h, tempMax, ventKmh, humiditePct });

  return {
    source: 'live',
    latitude: lat,
    longitude: lon,
    temp_actuelle_c: tempActuelle,
    pluie_7j_mm: pluie7j,
    pluie_24h_mm: pluie24h,
    temp_moy_c: tempMoy,
    temp_max_c: tempMax,
    vent_kmh: ventKmh,
    humidite_pct: humiditePct,
    condition,
    condition_wolof,
    conseil_agricole: conseilAgricole,
    niveau_risque: niveauRisque,
    previsions_7j: previsions7j,
    cached: false,
    fetched_at: nowIso
  };
}

export function createWeatherAdapter({
  fetchFn = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  ttlMs = DEFAULT_TTL_MS,
  apiKey = process.env.WEATHER_API_KEY || '',
  nowFn = () => Date.now()
} = {}) {
  const cache = new Map();

  return {
    async getWeather({ latitude, longitude }) {
      const { lat, lon } = validateCoordinates(latitude, longitude);
      const cacheKey = `${lat.toFixed(2)},${lon.toFixed(2)}`;
      const now = nowFn();

      const hit = cache.get(cacheKey);
      if (hit && now - hit.storedAt < ttlMs) {
        return { ...hit.data, cached: true };
      }

      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.searchParams.set('latitude', String(lat));
      url.searchParams.set('longitude', String(lon));
      url.searchParams.set(
        'daily',
        'temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,relative_humidity_2m_mean,weather_code'
      );
      url.searchParams.set(
        'current',
        'temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weather_code'
      );
      url.searchParams.set('forecast_days', '7');
      url.searchParams.set('timezone', 'auto');
      if (apiKey) {
        url.searchParams.set('apikey', apiKey);
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const res = await fetchFn(url.toString(), { signal: controller.signal });
        if (!res || !res.ok) {
          throw new Error(`HTTP météo ${res?.status || 'error'}`);
        }
        const json = await res.json();
        const data = parseOpenMeteoResponse(json, lat, lon, new Date(now).toISOString());
        if (!cache.has(cacheKey) && cache.size >= MAX_CACHE_ENTRIES) {
          const oldestKey = cache.keys().next().value;
          cache.delete(oldestKey);
        }
        cache.set(cacheKey, { data, storedAt: now });
        return { ...data };
      } catch {
        return buildFallbackWeather(lat, lon, new Date(now).toISOString());
      } finally {
        clearTimeout(timer);
      }
    }
  };
}
