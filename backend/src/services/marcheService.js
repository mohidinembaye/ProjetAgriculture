import { AppError } from '../utils/errors.js';
import { SUPPORTED_CROPS } from '../ai/yieldPredictor.js';

const DATE_YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MIN_PRIX_KG = 10;
const MAX_PRIX_KG = 50000;

function isBlankOrBoolean(val) {
  return (
    val === null ||
    val === undefined ||
    typeof val === 'boolean' ||
    (typeof val === 'string' && val.trim() === '')
  );
}

function isValidPastOrTodayYmd(dateStr) {
  if (typeof dateStr !== 'string' || !DATE_YMD_REGEX.test(dateStr.trim())) {
    return false;
  }
  const clean = dateStr.trim();
  const parsed = new Date(`${clean}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== clean) {
    return false;
  }
  const todayUtc = new Date().toISOString().slice(0, 10);
  return clean <= todayUtc;
}

export function createMarcheService({ marcheStore, auditStore = null }) {
  return {
    async createOrUpdateReleve(input, user, { ipAddress = null } = {}) {
      const culture = typeof input?.culture === 'string' ? input.culture.trim().toUpperCase() : '';
      if (!SUPPORTED_CROPS.has(culture)) {
        throw new AppError(
          400,
          `Culture non supportée (${Array.from(SUPPORTED_CROPS).join(', ')})`,
          'UNSUPPORTED_CULTURE'
        );
      }

      const marche = typeof input?.marche === 'string' ? input.marche.trim() : '';
      if (marche.length < 2 || marche.length > 120) {
        throw new AppError(400, 'Le nom du marché (louma) est requis (2 à 120 caractères)', 'VALIDATION_ERROR');
      }

      const region = typeof input?.region === 'string' ? input.region.trim() : '';
      if (region.length < 2 || region.length > 120) {
        throw new AppError(400, 'La région est requise (2 à 120 caractères)', 'VALIDATION_ERROR');
      }

      if (isBlankOrBoolean(input?.prix_kg)) {
        throw new AppError(
          400,
          `prix_kg doit être compris entre ${MIN_PRIX_KG} et ${MAX_PRIX_KG} FCFA/kg`,
          'INVALID_PRICE'
        );
      }
      const prixKg = Number(input.prix_kg);
      if (!Number.isFinite(prixKg) || prixKg < MIN_PRIX_KG || prixKg > MAX_PRIX_KG) {
        throw new AppError(
          400,
          `prix_kg doit être compris entre ${MIN_PRIX_KG} et ${MAX_PRIX_KG} FCFA/kg`,
          'INVALID_PRICE'
        );
      }

      const dateReleve = typeof input?.date_releve === 'string' ? input.date_releve.trim() : '';
      if (!isValidPastOrTodayYmd(dateReleve)) {
        throw new AppError(
          400,
          'date_releve doit être au format YYYY-MM-DD et ne pas être dans le futur',
          'INVALID_DATE'
        );
      }

      const rawCommentaire = input?.commentaire;
      let commentaire = null;
      if (rawCommentaire !== undefined && rawCommentaire !== null) {
        if (typeof rawCommentaire !== 'string') {
          throw new AppError(400, 'commentaire doit être une chaîne de caractères', 'VALIDATION_ERROR');
        }
        const trimmed = rawCommentaire.trim();
        if (trimmed.length > 500) {
          throw new AppError(400, 'commentaire ne peut pas dépasser 500 caractères', 'VALIDATION_ERROR');
        }
        commentaire = trimmed || null;
      }

      const releve = await marcheStore.upsertReleve({
        culture,
        marche,
        region,
        prixKg: Math.round(prixKg * 100) / 100,
        dateReleve,
        agentId: user?.id ?? null,
        commentaire
      });

      if (auditStore) {
        await auditStore.record({
          acteurId: user?.id ?? null,
          acteurRole: user?.role ?? null,
          action: 'MARCHE_PRIX_RELEVE',
          entiteType: 'HISTORIQUE_PRIX',
          entiteId: releve.id,
          resultat: 'SUCCES',
          ipAddress,
          details: {
            culture: releve.culture,
            marche: releve.marche,
            region: releve.region,
            prix_kg: releve.prix_kg,
            date_releve: releve.date_releve
          }
        });
      }

      return releve;
    },

    async listReleves(query = {}) {
      const culture =
        typeof query.culture === 'string' && query.culture.trim()
          ? query.culture.trim().toUpperCase()
          : null;
      const region =
        typeof query.region === 'string' && query.region.trim()
          ? query.region.trim()
          : null;
      const marche =
        typeof query.marche === 'string' && query.marche.trim()
          ? query.marche.trim()
          : null;
      const limit = query.limit !== undefined ? Number(query.limit) : 100;

      return marcheStore.listReleves({ culture, region, marche, limit });
    }
  };
}
