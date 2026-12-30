import { AppError } from '../utils/errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_AJUSTEMENT_TYPES = new Set(['AJUSTEMENT', 'RETOUR']);

export function createStockService({ produitStore, stockStore, auditStore }) {
  return {
    async listStock() {
      return produitStore.listAll();
    },

    async listAlertesSeuil() {
      return produitStore.listAlertesSeuil();
    },

    async listMouvements(produitId = null) {
      if (produitId && !UUID_REGEX.test(produitId)) {
        throw new AppError(400, 'Identifiant produit invalide (UUID attendu)', 'INVALID_UUID');
      }
      return stockStore.listMouvements(produitId);
    },

    async listMouvementsByActor(acteurId, limit = 200, produitId = null) {
      if (produitId && !UUID_REGEX.test(produitId)) {
        throw new AppError(400, 'Identifiant produit invalide (UUID attendu)', 'INVALID_UUID');
      }
      if (typeof stockStore.listByActor === 'function') {
        return stockStore.listByActor(acteurId, limit, produitId);
      }
      const all = await stockStore.listMouvements(produitId);
      return all.filter((m) => m.acteur_id === acteurId).slice(0, limit);
    },

    async createAjustement(input, user, { ipAddress = null } = {}) {
      const produitId = input?.produit_id;
      if (!produitId || !UUID_REGEX.test(produitId)) {
        throw new AppError(400, 'Identifiant produit invalide (UUID attendu)', 'INVALID_UUID');
      }
      const typeMouvement = input?.type_mouvement;
      if (!ALLOWED_AJUSTEMENT_TYPES.has(typeMouvement)) {
        throw new AppError(400, 'type_mouvement doit être AJUSTEMENT ou RETOUR', 'VALIDATION_ERROR');
      }
      const quantiteDelta = Number(input?.quantite_delta);
      if (!Number.isFinite(quantiteDelta) || quantiteDelta === 0) {
        throw new AppError(400, 'quantite_delta doit être un nombre non nul', 'VALIDATION_ERROR');
      }
      const motif = typeof input?.motif === 'string' ? input.motif.trim() : '';
      if (!motif) {
        throw new AppError(400, 'Le motif est obligatoire pour un ajustement de stock', 'VALIDATION_ERROR');
      }

      const result = await stockStore.createAjustement({
        produitId,
        acteurId: user.id,
        typeMouvement,
        quantiteDelta,
        motif
      });

      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'STOCK_AJUSTEMENT',
        entiteType: 'STOCK_MOUVEMENT',
        entiteId: result.mouvement.id,
        resultat: 'SUCCES',
        ipAddress,
        details: {
          produit_id: produitId,
          type_mouvement: typeMouvement,
          quantite_delta: quantiteDelta,
          stock_apres: result.mouvement.stock_apres
        }
      });

      return result;
    }
  };
}
