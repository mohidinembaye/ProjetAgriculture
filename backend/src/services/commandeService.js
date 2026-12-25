import { AppError } from '../utils/errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeItems(input) {
  let rawItems = [];
  if (Array.isArray(input?.items)) {
    rawItems = input.items;
  } else if (Array.isArray(input?.lignes)) {
    rawItems = input.lignes;
  } else if (input?.produit_id !== undefined) {
    rawItems = [{ produit_id: input.produit_id, quantite: input.quantite }];
  }

  if (rawItems.length === 0) {
    throw new AppError(400, 'Au moins un article est requis pour passer une commande', 'VALIDATION_ERROR');
  }

  const merged = new Map();
  for (const item of rawItems) {
    const produitId = item?.produit_id;
    const quantite = Number(item?.quantite);
    if (!produitId || !UUID_REGEX.test(produitId)) {
      throw new AppError(400, 'Identifiant produit invalide dans la commande (UUID attendu)', 'INVALID_UUID');
    }
    if (!Number.isFinite(quantite) || quantite <= 0) {
      throw new AppError(400, 'La quantité commandée doit être strictement positive (> 0)', 'INVALID_QUANTITY');
    }
    merged.set(produitId, (merged.get(produitId) || 0) + quantite);
  }

  return Array.from(merged.entries()).map(([produitId, quantite]) => ({ produitId, quantite }));
}

export function createCommandeService({ commandeStore, auditStore }) {
  return {
    async createCommande(input, user, { ipAddress = null } = {}) {
      const items = normalizeItems(input);
      const result = await commandeStore.createCommandeAtomic({
        clientId: user.id,
        items
      });

      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'COMMANDE_CREATED',
        entiteType: 'COMMANDE',
        entiteId: result.commande.id,
        resultat: 'SUCCES',
        ipAddress,
        details: {
          montant_total: result.commande.montant_total,
          nb_lignes: result.lignes.length,
          alerte_seuil_bas: result.alerte_seuil_bas
        }
      });

      return result;
    },

    async listCommandes(user) {
      if (user.role === 'ADMIN' || user.role === 'AGENT_TERRAIN') {
        return commandeStore.listAll();
      }
      return commandeStore.listByClientId(user.id);
    },

    async getCommandeById(id, user) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant commande invalide (UUID attendu)', 'INVALID_UUID');
      }
      const commande = await commandeStore.findById(id);
      if (!commande) {
        throw new AppError(404, 'Commande introuvable', 'NOT_FOUND');
      }
      const isPrivileged = user.role === 'ADMIN' || user.role === 'AGENT_TERRAIN';
      if (!isPrivileged && commande.client_id !== user.id) {
        throw new AppError(403, 'Accès interdit à cette commande (isolation ABAC)', 'FORBIDDEN');
      }
      return commande;
    },

    async annulerCommande(id, user, { ipAddress = null } = {}) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant commande invalide (UUID attendu)', 'INVALID_UUID');
      }
      const existing = await commandeStore.findById(id);
      if (!existing) {
        throw new AppError(404, 'Commande introuvable', 'NOT_FOUND');
      }
      if (existing.client_id !== user.id && user.role !== 'ADMIN') {
        throw new AppError(403, 'Seul le propriétaire ou un ADMIN peut annuler cette commande', 'FORBIDDEN');
      }

      const result = await commandeStore.annulerCommandeAtomic({
        commandeId: id,
        acteurId: user.id
      });

      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'COMMANDE_ANNULEE',
        entiteType: 'COMMANDE',
        entiteId: id,
        resultat: 'SUCCES',
        ipAddress,
        details: { nb_retours: result.mouvements.length }
      });

      return result;
    }
  };
}
