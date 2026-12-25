import { AppError } from '../utils/errors.js';
import { validateCoordinates } from '../adapters/weatherAdapter.js';
import { predictYield, SUPPORTED_CROPS } from '../ai/yieldPredictor.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createIaService({
  iaStore,
  weatherAdapter,
  diseaseDetector,
  minioAdapter,
  imageMetaStore,
  auditStore = null
}) {
  return {
    async createYieldPrediction(input, user, { ipAddress = null } = {}) {
      const rawCulture = typeof input?.culture === 'string' ? input.culture.trim().toUpperCase() : '';
      if (!SUPPORTED_CROPS.has(rawCulture)) {
        throw new AppError(
          400,
          `Culture non supportée (${Array.from(SUPPORTED_CROPS).join(', ')})`,
          'UNSUPPORTED_CULTURE'
        );
      }

      const superficieHa = Number(input?.superficie_ha);
      if (!Number.isFinite(superficieHa) || superficieHa <= 0) {
        throw new AppError(400, 'La superficie_ha doit être strictement positive (> 0)', 'INVALID_AREA');
      }

      const { lat, lon } = validateCoordinates(input?.latitude, input?.longitude);
      const region =
        typeof input?.region === 'string' && input.region.trim()
          ? input.region.trim()
          : 'Non précisée';

      const meteoSnapshot = await weatherAdapter.getWeather({ latitude: lat, longitude: lon });
      const computed = predictYield({
        culture: rawCulture,
        superficie_ha: superficieHa,
        region,
        latitude: lat,
        longitude: lon,
        meteo_snapshot: meteoSnapshot
      });

      const prediction = await iaStore.createPrediction({
        userId: user.id,
        culture: computed.culture,
        region,
        latitude: lat,
        longitude: lon,
        superficieHa: computed.superficie_ha,
        rendementUnitaireTha: computed.rendement_unitaire_tha,
        rendementEstimeT: computed.rendement_estime_t,
        confianceMinT: computed.confiance_min_t,
        confianceMaxT: computed.confiance_max_t,
        meteoSnapshot,
        facteurs: computed.facteurs
      });

      if (auditStore) {
        await auditStore.record({
          acteurId: user.id,
          acteurRole: user.role,
          action: 'PREDICTION_RENDEMENT_CREATED',
          entiteType: 'PREDICTION_RENDEMENT',
          entiteId: prediction.id,
          resultat: 'SUCCES',
          ipAddress,
          details: {
            culture: prediction.culture,
            superficie_ha: prediction.superficie_ha,
            meteo_source: meteoSnapshot.source
          }
        });
      }

      return prediction;
    },

    async listYieldPredictions(user) {
      return iaStore.listPredictions({
        userId: user.id,
        isAdmin: user.role === 'ADMIN'
      });
    },

    async getYieldPredictionById(id, user) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant prédiction invalide (UUID attendu)', 'INVALID_UUID');
      }
      const prediction = await iaStore.findPredictionById(id);
      if (!prediction) {
        throw new AppError(404, 'Prédiction introuvable', 'NOT_FOUND');
      }
      if (user.role !== 'ADMIN' && prediction.user_id !== user.id) {
        throw new AppError(403, 'Accès interdit à cette prédiction (isolation ABAC)', 'FORBIDDEN');
      }
      return prediction;
    },

    async createDiseaseDiagnostic(input, user, { ipAddress = null } = {}) {
      const rawCulture = typeof input?.culture === 'string' ? input.culture.trim().toUpperCase() : '';
      if (!SUPPORTED_CROPS.has(rawCulture)) {
        throw new AppError(
          400,
          `Culture non supportée (${Array.from(SUPPORTED_CROPS).join(', ')})`,
          'UNSUPPORTED_CULTURE'
        );
      }

      const imageKey = typeof input?.image_key === 'string' ? input.image_key.trim() : '';
      if (!imageKey) {
        throw new AppError(400, 'image_key est obligatoire', 'VALIDATION_ERROR');
      }

      let lat = null;
      let lon = null;
      if (input?.latitude !== undefined && input?.latitude !== null && input?.longitude !== undefined && input?.longitude !== null) {
        const coords = validateCoordinates(input.latitude, input.longitude);
        lat = coords.lat;
        lon = coords.lon;
      }

      const region =
        typeof input?.region === 'string' && input.region.trim()
          ? input.region.trim()
          : null;

      const meta = imageMetaStore ? await imageMetaStore.findByKey('diagnostics', imageKey) : null;
      if (meta && user.role !== 'ADMIN' && meta.ownerId !== user.id) {
        throw new AppError(403, 'Accès interdit : cette image appartient à un autre utilisateur', 'FORBIDDEN');
      }

      let imageObj;
      try {
        imageObj = await minioAdapter.getObject('diagnostics', imageKey);
      } catch (err) {
        if (err.code === 'NoSuchKey') {
          throw new AppError(400, 'Image introuvable dans le bucket diagnostics de MinIO', 'IMAGE_NOT_FOUND');
        }
        throw err;
      }

      const cvResult = await diseaseDetector.detect({
        culture: rawCulture,
        imageBuffer: imageObj.buffer,
        contentType: imageObj.contentType,
        objectKey: imageKey
      });

      const diagnostic = await iaStore.createDiagnostic({
        userId: user.id,
        culture: rawCulture,
        region,
        latitude: lat,
        longitude: lon,
        imageBucket: 'diagnostics',
        imageObjectKey: imageKey,
        maladieDetectee: cvResult.maladie_detectee,
        scoreConfiance: cvResult.score_confiance,
        recommandations: cvResult.recommandations
      });

      if (auditStore) {
        await auditStore.record({
          acteurId: user.id,
          acteurRole: user.role,
          action: 'DIAGNOSTIC_MALADIE_CREATED',
          entiteType: 'DIAGNOSTIC_MALADIE',
          entiteId: diagnostic.id,
          resultat: 'SUCCES',
          ipAddress,
          details: {
            culture: diagnostic.culture,
            maladie_detectee: diagnostic.maladie_detectee,
            score_confiance: diagnostic.score_confiance
          }
        });
      }

      return diagnostic;
    },

    async listDiseaseDiagnostics(user) {
      return iaStore.listDiagnostics({
        userId: user.id,
        isAdmin: user.role === 'ADMIN'
      });
    },

    async getDiseaseDiagnosticById(id, user) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant diagnostic invalide (UUID attendu)', 'INVALID_UUID');
      }
      const diagnostic = await iaStore.findDiagnosticById(id);
      if (!diagnostic) {
        throw new AppError(404, 'Diagnostic introuvable', 'NOT_FOUND');
      }
      if (user.role !== 'ADMIN' && diagnostic.user_id !== user.id) {
        throw new AppError(403, 'Accès interdit à ce diagnostic (isolation ABAC)', 'FORBIDDEN');
      }
      return diagnostic;
    }
  };
}
