import { AppError } from '../utils/errors.js';

const DEFAULT_TIMEOUT_MS = 3000;
const DEFAULT_TTL_MS = 30 * 60 * 1000; // 30 minutes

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

function buildFallbackWeather(lat, lon, nowIso) {
  // Valeurs saisonnières déterministes selon la latitude (bande sahélienne / tropicale)
  const absLat = Math.abs(lat);
  const pluie7j = absLat < 13.5 ? 24.0 : absLat < 15.5 ? 18.0 : 12.0;
  const tempMoy = absLat < 13.5 ? 28.5 : absLat < 15.5 ? 29.5 : 31.0;

  return {
    source: 'fallback',
    latitude: lat,
    longitude: lon,
    pluie_7j_mm: pluie7j,
    pluie_24h_mm: Math.round((pluie7j / 7) * 10) / 10,
    temp_moy_c: tempMoy,
    temp_max_c: Math.round((tempMoy + 3.5) * 10) / 10,
    vent_kmh: 18,
    humidite_pct: 58,
    cached: false,
    fetched_at: nowIso
  };
}

function parseOpenMeteoResponse(payload, lat, lon, nowIso) {
  const precipArr = Array.isArray(payload?.daily?.precipitation_sum)
    ? payload.daily.precipitation_sum.map(Number).filter(Number.isFinite)
    : [];
  const tempArr = Array.isArray(payload?.daily?.temperature_2m_mean)
    ? payload.daily.temperature_2m_mean.map(Number).filter(Number.isFinite)
    : [];

  if (precipArr.length === 0 || tempArr.length === 0) {
    throw new Error('Réponse Open-Meteo incomplète');
  }

  const pluie7j = Math.round(precipArr.reduce((acc, v) => acc + v, 0) * 10) / 10;
  const pluie24h = Math.round((precipArr[precipArr.length - 1] ?? 0) * 10) / 10;
  const tempMoy = Math.round((tempArr.reduce((acc, v) => acc + v, 0) / tempArr.length) * 10) / 10;
  const tempMax = Math.round((Math.max(...tempArr) + 2.5) * 10) / 10;

  return {
    source: 'live',
    latitude: lat,
    longitude: lon,
    pluie_7j_mm: pluie7j,
    pluie_24h_mm: pluie24h,
    temp_moy_c: tempMoy,
    temp_max_c: tempMax,
    vent_kmh: 16,
    humidite_pct: 62,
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
      url.searchParams.set('daily', 'precipitation_sum,temperature_2m_mean');
      url.searchParams.set('past_days', '7');
      url.searchParams.set('forecast_days', '1');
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
