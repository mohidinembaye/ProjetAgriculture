import { AppError } from '../utils/errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_MODES_PAIEMENT = new Set(['LIVRAISON', 'WAVE', 'ORANGE_MONEY']);
const ALLOWED_STAFF_STATUTS = new Set(['EN_PREPARATION', 'EXPEDIEE', 'LIVREE']);

function normalizeOptionalString(val, maxLen = 255) {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  if (!s) return null;
  return s.slice(0, maxLen);
}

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

      const rawMode = input?.mode_paiement !== undefined && input?.mode_paiement !== null
        ? String(input.mode_paiement).trim().toUpperCase()
        : 'LIVRAISON';
      if (!ALLOWED_MODES_PAIEMENT.has(rawMode)) {
        throw new AppError(
          400,
          'Mode de paiement invalide (LIVRAISON, WAVE ou ORANGE_MONEY)',
          'VALIDATION_ERROR'
        );
      }

      const destinataireNom = normalizeOptionalString(input?.destinataire_nom, 150);
      const telephone = normalizeOptionalString(input?.telephone, 40);
      const region = normalizeOptionalString(input?.region, 120);
      const adresseLivraison = normalizeOptionalString(input?.adresse_livraison, 500);
      const statutPaiement = rawMode === 'LIVRAISON' ? 'A_LA_LIVRAISON' : 'EN_ATTENTE';

      const result = await commandeStore.createCommandeAtomic({
        clientId: user.id,
        items,
        destinataireNom,
        telephone,
        region,
        adresseLivraison,
        modePaiement: rawMode,
        statutPaiement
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
          mode_paiement: rawMode,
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

    async updateStatut(id, nouveauStatut, user, { ipAddress = null } = {}) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant commande invalide (UUID attendu)', 'INVALID_UUID');
      }
      const statut = typeof nouveauStatut === 'string' ? nouveauStatut.trim().toUpperCase() : '';
      if (!ALLOWED_STAFF_STATUTS.has(statut)) {
        throw new AppError(
          400,
          'Statut invalide (EN_PREPARATION, EXPEDIEE ou LIVREE attendu)',
          'VALIDATION_ERROR'
        );
      }

      const commande = await commandeStore.updateStatutAtomic({
        commandeId: id,
        nouveauStatut: statut,
        acteurId: user.id
      });

      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'COMMANDE_STATUT_UPDATED',
        entiteType: 'COMMANDE',
        entiteId: id,
        resultat: 'SUCCES',
        ipAddress,
        details: { nouveau_statut: statut }
      });

      if (statut === 'LIVREE' && user.role === 'AGENT_TERRAIN') {
        await auditStore.record({
          acteurId: user.id,
          acteurRole: user.role,
          action: 'ENCAISSEMENT_AGENT',
          entiteType: 'PAIEMENT_COMMANDE',
          entiteId: commande.id,
          resultat: 'SUCCES',
          ipAddress,
          details: {
            montant: Number(commande.montant_total || 0),
            mode_paiement: commande.mode_paiement || 'LIVRAISON',
            livreur_id: commande.livreur_id || user.id,
            client_id: commande.client_id
          }
        });
      }

      return commande;
    },

    async confirmerReception(id, user, { ipAddress = null } = {}) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant commande invalide (UUID attendu)', 'INVALID_UUID');
      }
      const existing = await commandeStore.findById(id);
      if (!existing) {
        throw new AppError(404, 'Commande introuvable', 'NOT_FOUND');
      }
      if (existing.client_id !== user.id) {
        throw new AppError(403, 'Seul le client propriétaire peut confirmer la réception', 'FORBIDDEN');
      }

      const commande = await commandeStore.updateStatutAtomic({
        commandeId: id,
        nouveauStatut: 'RECEPTION_CONFIRMEE',
        acteurId: user.id
      });

      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'COMMANDE_RECEPTION_CONFIRMEE',
        entiteType: 'COMMANDE',
        entiteId: id,
        resultat: 'SUCCES',
        ipAddress,
        details: { nouveau_statut: 'RECEPTION_CONFIRMEE' }
      });

      return commande;
    },

    async annulerCommande(id, user, { ipAddress = null, motifAnnulation = null } = {}) {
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
        acteurId: user.id,
        motifAnnulation: normalizeOptionalString(motifAnnulation, 500)
      });

      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'COMMANDE_ANNULEE',
        entiteType: 'COMMANDE',
        entiteId: id,
        resultat: 'SUCCES',
        ipAddress,
        details: { nb_retours: result.mouvements.length, motif_annulation: result.commande.motif_annulation }
      });

      return result;
    }
  };
}
