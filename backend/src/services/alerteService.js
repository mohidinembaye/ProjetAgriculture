import { AppError } from '../utils/errors.js';
import { validateCoordinates } from '../adapters/weatherAdapter.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function readThreshold(configStore, cle, fallback) {
  if (!configStore) return fallback;
  const seuil = await configStore.getSeuil(cle);
  return seuil ? Number(seuil.valeur_num) : fallback;
}

export function createAlerteService({
  alerteStore,
  configStore,
  weatherAdapter,
  iaStore,
  auditStore = null
}) {
  return {
    async listAlertes(user, query = {}) {
      const nonLues = query.non_lues === 'true' || query.non_lues === true;
      const typeAlerte = typeof query.type === 'string' && query.type.trim() ? query.type.trim().toUpperCase() : null;
      const severite = typeof query.severite === 'string' && query.severite.trim() ? query.severite.trim().toUpperCase() : null;

      return alerteStore.listForUser({
        userId: user.id,
        region: user.region || null,
        nonLues,
        typeAlerte,
        severite,
        isAdmin: user.role === 'ADMIN'
      });
    },

    async markAsRead(id, user, { ipAddress = null } = {}) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant alerte invalide (UUID attendu)', 'INVALID_UUID');
      }

      const alerte = await alerteStore.findById(id, user.id);
      if (!alerte) {
        throw new AppError(404, 'Alerte introuvable', 'NOT_FOUND');
      }

      // ABAC : une alerte ciblant un utilisateur précis ne peut être marquée lue que par lui (ou ADMIN)
      if (alerte.user_id && alerte.user_id !== user.id && user.role !== 'ADMIN') {
        throw new AppError(403, 'Accès interdit : cette alerte appartient à un autre utilisateur', 'FORBIDDEN');
      }

      // ABAC régional : une alerte de zone (user_id null) ne peut être marquée lue que par un utilisateur de cette région (ou ADMIN)
      if (
        alerte.user_id === null &&
        user.role !== 'ADMIN' &&
        user.region &&
        String(alerte.region || '').trim().toLowerCase() !== String(user.region).trim().toLowerCase()
      ) {
        throw new AppError(403, 'Accès interdit : cette alerte concerne une autre région', 'FORBIDDEN');
      }

      const updated = await alerteStore.markAsRead(id, user.id);

      if (auditStore) {
        await auditStore.record({
          acteurId: user.id,
          acteurRole: user.role,
          action: 'ALERTE_MARKED_READ',
          entiteType: 'ALERTE',
          entiteId: id,
          resultat: 'SUCCES',
          ipAddress
        });
      }

      return updated;
    },

    async createAlerte(input, user, { ipAddress = null } = {}) {
      const ALLOWED_TYPES = ['METEO_DANGEREUSE', 'SECHERESSE', 'MALADIE_ZONE'];
      const ALLOWED_SEVERITIES = ['INFO', 'AVERTISSEMENT', 'HAUTE', 'CRITIQUE'];

      const typeAlerte = String(input?.type_alerte || '').trim().toUpperCase();
      if (!ALLOWED_TYPES.includes(typeAlerte)) {
        throw new AppError(400, `Type d'alerte invalide (${ALLOWED_TYPES.join(', ')})`, 'VALIDATION_ERROR');
      }

      const severite = String(input?.severite || 'AVERTISSEMENT').trim().toUpperCase();
      if (!ALLOWED_SEVERITIES.includes(severite)) {
        throw new AppError(400, `Sévérité invalide (${ALLOWED_SEVERITIES.join(', ')})`, 'VALIDATION_ERROR');
      }

      const region = typeof input?.region === 'string' && input.region.trim()
        ? input.region.trim()
        : (user.region || 'Thiès');
      const titre = typeof input?.titre === 'string' ? input.titre.trim() : '';
      const message = typeof input?.message === 'string' ? input.message.trim() : '';

      if (!titre || titre.length < 3) {
        throw new AppError(400, 'Le titre de l\'alerte est requis (min 3 caractères)', 'VALIDATION_ERROR');
      }
      if (!message || message.length < 5) {
        throw new AppError(400, 'Le message de l\'alerte est requis (min 5 caractères)', 'VALIDATION_ERROR');
      }

      const lat = input?.latitude !== undefined && input?.latitude !== null ? Number(input.latitude) : 14.7886;
      const lon = input?.longitude !== undefined && input?.longitude !== null ? Number(input.longitude) : -16.926;

      const alerte = await alerteStore.create({
        userId: null,
        typeAlerte,
        severite,
        region,
        latitude: Number.isFinite(lat) ? lat : 14.7886,
        longitude: Number.isFinite(lon) ? lon : -16.926,
        rayonKm: 20,
        titre,
        message,
        metadata: {
          source: 'TERRAIN',
          auteur_id: user.id,
          auteur_nom: user.nom,
          auteur_role: user.role
        }
      });

      if (auditStore) {
        await auditStore.record({
          acteurId: user.id,
          acteurRole: user.role,
          action: 'ALERTE_CREATED',
          entiteType: 'ALERTE',
          entiteId: alerte.id,
          resultat: 'SUCCES',
          ipAddress,
          details: { type_alerte: typeAlerte, severite, region }
        });
      }

      return alerte;
    },

    async evaluateZone(input, user = null, { ipAddress = null } = {}) {
      const region = typeof input?.region === 'string' && input.region.trim() ? input.region.trim() : 'Thiès';
      const { lat, lon } = validateCoordinates(input?.latitude ?? 14.7886, input?.longitude ?? -16.926);

      const [
        secheressePluieMax,
        secheresseTempMin,
        maladieMinCas,
        maladieRayonKm,
        maladieFenetreJours
      ] = await Promise.all([
        readThreshold(configStore, 'secheresse_pluie_7j_mm', 5),
        readThreshold(configStore, 'secheresse_temp_max_c', 35),
        readThreshold(configStore, 'maladie_min_diagnostics', 3),
        readThreshold(configStore, 'maladie_rayon_km', 20),
        readThreshold(configStore, 'maladie_fenetre_jours', 7)
      ]);

      const meteo = input?.meteo
        ? input.meteo
        : await weatherAdapter.getWeather({ latitude: lat, longitude: lon });

      const generated = [];

      // 1. Règle Q06 Sécheresse : pluie_7j < 5 mm ET temp_max > 35 °C
      const pluie7j = Number(meteo.pluie_7j_mm ?? 0);
      const tempMax = Number(meteo.temp_max_c ?? meteo.temperature_max ?? meteo.temp_moy_c ?? 0);
      if (pluie7j < secheressePluieMax && tempMax > secheresseTempMin) {
        const exists = alerteStore.existsRecentSimilar
          ? await alerteStore.existsRecentSimilar({
              typeAlerte: 'SECHERESSE',
              region,
              withinHours: 6
            })
          : false;
        if (!exists) {
          const alerte = await alerteStore.create({
            userId: null,
            typeAlerte: 'SECHERESSE',
            severite: 'HAUTE',
            region,
            latitude: lat,
            longitude: lon,
            rayonKm: maladieRayonKm,
            titre: `Alerte Sécheresse — ${region}`,
            message: `Conditions sèches détectées sur ${region} : pluie 7j = ${pluie7j} mm (< ${secheressePluieMax} mm) et T° max = ${tempMax}°C (> ${secheresseTempMin}°C).`,
            metadata: { pluie_7j_mm: pluie7j, temp_max_c: tempMax }
          });
          generated.push(alerte);
        }
      }

      // 2. Météo dangereuse (vent >= 60 km/h ou pluie 24h >= 50 mm)
      const ventKmh = Number(meteo.vent_kmh ?? 0);
      const pluie24h = Number(meteo.pluie_24h_mm ?? 0);
      if (ventKmh >= 60 || pluie24h >= 50) {
        const exists = alerteStore.existsRecentSimilar
          ? await alerteStore.existsRecentSimilar({
              typeAlerte: 'METEO_DANGEREUSE',
              region,
              withinHours: 6
            })
          : false;
        if (!exists) {
          const alerte = await alerteStore.create({
            userId: null,
            typeAlerte: 'METEO_DANGEREUSE',
            severite: 'CRITIQUE',
            region,
            latitude: lat,
            longitude: lon,
            rayonKm: maladieRayonKm,
            titre: `Météo Dangereuse — ${region}`,
            message: `Alerte météo sévère sur ${region} (vent ${ventKmh} km/h, pluie 24h ${pluie24h} mm). Protégez les récoltes et serres.`,
            metadata: { vent_kmh: ventKmh, pluie_24h_mm: pluie24h }
          });
          generated.push(alerte);
        }
      }

      // 3. Règle Q06 Foyer Maladie : >= 3 diagnostics similaires dans 20 km sur 7 jours
      if (iaStore?.listRecentDiagnostics) {
        const recentDiags = await iaStore.listRecentDiagnostics({ fenetreJours: maladieFenetreJours });
        const byDisease = new Map();
        for (const d of recentDiags) {
          if (d.latitude === null || d.longitude === null) continue;
          const dist = haversineKm(lat, lon, Number(d.latitude), Number(d.longitude));
          if (dist <= maladieRayonKm) {
            const key = d.maladie_detectee;
            byDisease.set(key, (byDisease.get(key) || 0) + 1);
          }
        }
        for (const [maladie, count] of byDisease.entries()) {
          if (count >= maladieMinCas) {
            const exists = alerteStore.existsRecentSimilar
              ? await alerteStore.existsRecentSimilar({
                  typeAlerte: 'MALADIE_ZONE',
                  region,
                  maladie,
                  withinHours: 24
                })
              : false;
            if (!exists) {
              const alerte = await alerteStore.create({
                userId: null,
                typeAlerte: 'MALADIE_ZONE',
                severite: 'HAUTE',
                region,
                latitude: lat,
                longitude: lon,
                rayonKm: maladieRayonKm,
                titre: `Foyer ${maladie} détecté (${region})`,
                message: `${count} diagnostics de "${maladie}" signalés dans un rayon de ${maladieRayonKm} km sur les ${maladieFenetreJours} derniers jours.`,
                metadata: { maladie, nombre_cas: count, rayon_km: maladieRayonKm, fenetre_jours: maladieFenetreJours }
              });
              generated.push(alerte);
            }
          }
        }
      }

      // 4. Opportunité prix favorable (si fournie)
      if (input?.prix_favorable?.vente_favorable) {
        const pf = input.prix_favorable;
        const alerte = await alerteStore.create({
          userId: pf.user_id || null,
          typeAlerte: 'PRIX_FAVORABLE',
          severite: 'INFO',
          region,
          latitude: lat,
          longitude: lon,
          titre: `Prix favorable : ${pf.culture || 'Récolte'} (${pf.marche || region})`,
          message: `Prix projeté à ${pf.prix_projete_kg} FCFA/kg sur ${pf.marche || region}. Fenêtre de vente favorable.`,
          metadata: { ...pf }
        });
        generated.push(alerte);
      }

      if (auditStore) {
        await auditStore.record({
          acteurId: user?.id ?? null,
          acteurRole: user?.role ?? 'SYSTEM',
          action: 'ALERTES_ZONE_EVALUATED',
          entiteType: 'ALERTE',
          entiteId: region,
          resultat: 'SUCCES',
          ipAddress,
          details: { region, nombre_alertes: generated.length }
        });
      }

      return generated;
    }
  };
}
