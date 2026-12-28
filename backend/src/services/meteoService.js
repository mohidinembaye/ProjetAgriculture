import { AppError } from '../utils/errors.js';
import {
  SENEGAL_ZONES,
  findZoneByRegion,
  validateCoordinates
} from '../adapters/weatherAdapter.js';

export function createMeteoService({ weatherAdapter }) {
  return {
    async getMeteo(query = {}) {
      const hasLat = query.lat !== undefined || query.latitude !== undefined;
      const hasLon = query.lon !== undefined || query.longitude !== undefined;
      const rawLat = query.lat !== undefined ? query.lat : query.latitude;
      const rawLon = query.lon !== undefined ? query.lon : query.longitude;
      const rawRegion = typeof query.region === 'string' && query.region.trim() ? query.region.trim() : null;

      let lat;
      let lon;
      let resolvedRegion = rawRegion;

      if (hasLat || hasLon) {
        const coords = validateCoordinates(rawLat, rawLon);
        lat = coords.lat;
        lon = coords.lon;
        if (!resolvedRegion) {
          resolvedRegion = 'Sénégal';
        }
      } else if (rawRegion) {
        const zone = findZoneByRegion(rawRegion);
        if (!zone) {
          throw new AppError(
            400,
            `Région inconnue ("${rawRegion}"). Fournissez lat/lon ou une zone sénégalaise valide (${SENEGAL_ZONES.map((z) => z.region).join(', ')}).`,
            'INVALID_REGION'
          );
        }
        lat = zone.latitude;
        lon = zone.longitude;
        resolvedRegion = zone.region;
      } else {
        throw new AppError(
          400,
          'Paramètres lat et lon (ou region) obligatoires',
          'INVALID_COORDINATES'
        );
      }

      const data = await weatherAdapter.getWeather({ latitude: lat, longitude: lon });
      return {
        region: resolvedRegion,
        ...data
      };
    },

    async getZonesMeteo() {
      const zones = await Promise.all(
        SENEGAL_ZONES.map(async (zone) => {
          const meteo = await weatherAdapter.getWeather({
            latitude: zone.latitude,
            longitude: zone.longitude
          });
          return {
            ...zone,
            source: meteo.source,
            temp_actuelle_c: meteo.temp_actuelle_c,
            temp_moy_c: meteo.temp_moy_c,
            temp_max_c: meteo.temp_max_c,
            pluie_24h_mm: meteo.pluie_24h_mm,
            pluie_7j_mm: meteo.pluie_7j_mm,
            vent_kmh: meteo.vent_kmh,
            humidite_pct: meteo.humidite_pct,
            condition: meteo.condition,
            condition_wolof: meteo.condition_wolof,
            conseil_agricole: meteo.conseil_agricole,
            niveau_risque: meteo.niveau_risque,
            previsions_7j: meteo.previsions_7j,
            cached: meteo.cached,
            fetched_at: meteo.fetched_at,
            meteo
          };
        })
      );

      return {
        zones,
        fetched_at: new Date().toISOString()
      };
    }
  };
}
