import { AppError } from '../utils/errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_MODES = new Set(['WAVE', 'ORANGE_MONEY', 'ESPECES']);

export function createPaiementAgriService({ paiementAgriStore, configStore = null, auditStore }) {
  return {
    async creerRecuCollecte({ signalement, agentId, quantiteCollectee, prixAchatUnitaire, ipAddress = null }) {
      const existing = await paiementAgriStore.findBySignalementId(signalement.id);
      if (existing) {
        return existing;
      }

      let tauxCommissionPct = 8;
      if (configStore) {
        const cfg = await configStore.getSeuil('commission_collecte_pct');
        if (cfg && Number.isFinite(Number(cfg.valeur_num))) {
          tauxCommissionPct = Number(cfg.valeur_num);
        }
      }

      const qte = Number(quantiteCollectee);
      const prixUnitaire = Number(prixAchatUnitaire);
      const montantBrut = Number((qte * prixUnitaire).toFixed(2));
      const montantCommission = Number(((montantBrut * tauxCommissionPct) / 100).toFixed(2));
      const montantNetProducteur = Number((montantBrut - montantCommission).toFixed(2));

      const year = new Date().getUTCFullYear();
      const seq = await paiementAgriStore.nextSequenceNumber(year);
      const numeroRecu = `REC-${year}-${String(seq).padStart(4, '0')}`;

      const created = await paiementAgriStore.create({
        numeroRecu,
        signalementId: signalement.id,
        agriculteurId: signalement.client_id,
        agentCollecteurId: agentId,
        quantiteCollectee: qte,
        unite: signalement.unite || 'kg',
        prixAchatUnitaire: prixUnitaire,
        montantBrut,
        tauxCommissionPct,
        montantCommission,
        montantNetProducteur
      });

      await auditStore.record({
        acteurId: agentId,
        acteurRole: 'AGENT_TERRAIN',
        action: 'PAIEMENT_AGRI_CREATED',
        entiteType: 'PAIEMENT_AGRI',
        entiteId: created.id,
        resultat: 'SUCCES',
        ipAddress,
        details: {
          numero_recu: created.numero_recu,
          signalement_id: signalement.id,
          montant_brut: created.montant_brut,
          taux_commission_pct: created.taux_commission_pct,
          montant_net_producteur: created.montant_net_producteur,
          statut: created.statut
        }
      });

      return created;
    },

    async listMesPaiements(user) {
      return paiementAgriStore.listByAgriculteurId(user.id);
    },

    async listForAgentOrAdmin(user) {
      if (user.role === 'ADMIN') {
        return paiementAgriStore.listAll();
      }
      return paiementAgriStore.listByAgentCollecteurId(user.id);
    },

    async getById(id, user) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant paiement agriculteur invalide (UUID attendu)', 'INVALID_UUID');
      }
      const paiement = await paiementAgriStore.findById(id);
      if (!paiement) {
        throw new AppError(404, 'Reçu de paiement introuvable', 'NOT_FOUND');
      }
      const isAllowed =
        user.role === 'ADMIN' ||
        (user.role === 'AGRICULTEUR' && paiement.agriculteur_id === user.id) ||
        (user.role === 'AGENT_TERRAIN' && paiement.agent_collecteur_id === user.id);

      if (!isAllowed) {
        throw new AppError(403, 'Accès interdit à ce reçu de paiement (isolation ABAC)', 'FORBIDDEN');
      }
      return paiement;
    },

    async listAllAdmin() {
      return paiementAgriStore.listAll();
    },

    async decaisser(id, input, adminUser, { ipAddress = null } = {}) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant paiement agriculteur invalide (UUID attendu)', 'INVALID_UUID');
      }
      if (adminUser.role !== 'ADMIN') {
        throw new AppError(403, 'Seul un administrateur peut décaisser un paiement producteur', 'FORBIDDEN');
      }
      const existing = await paiementAgriStore.findById(id);
      if (!existing) {
        throw new AppError(404, 'Reçu de paiement introuvable', 'NOT_FOUND');
      }
      if (existing.statut !== 'A_DECAISSER') {
        throw new AppError(
          409,
          `Impossible de décaisser un reçu au statut ${existing.statut}`,
          'INVALID_TRANSITION'
        );
      }

      const modePaiement = String(input?.mode_paiement || '').trim().toUpperCase();
      if (!ALLOWED_MODES.has(modePaiement)) {
        throw new AppError(
          400,
          'Le mode de paiement doit être WAVE, ORANGE_MONEY ou ESPECES',
          'VALIDATION_ERROR'
        );
      }
      const referencePaiement =
        typeof input?.reference_paiement === 'string' && input.reference_paiement.trim()
          ? input.reference_paiement.trim()
          : null;

      const updated = await paiementAgriStore.markDisbursed(id, {
        modePaiement,
        referencePaiement,
        decaissePar: adminUser.id
      });
      if (!updated) {
        throw new AppError(409, 'Transition vers DECAISSE impossible (conflit d\'état)', 'INVALID_TRANSITION');
      }

      await auditStore.record({
        acteurId: adminUser.id,
        acteurRole: adminUser.role,
        action: 'PAIEMENT_AGRI_DECAISSE',
        entiteType: 'PAIEMENT_AGRI',
        entiteId: id,
        resultat: 'SUCCES',
        ipAddress,
        details: {
          numero_recu: updated.numero_recu,
          mode_paiement: modePaiement,
          reference_paiement: referencePaiement,
          montant_net_producteur: updated.montant_net_producteur
        }
      });

      return updated;
    },

    async marquerPaye(id, input, agentUser, { ipAddress = null } = {}) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant paiement agriculteur invalide (UUID attendu)', 'INVALID_UUID');
      }
      if (agentUser.role !== 'AGENT_TERRAIN') {
        throw new AppError(
          403,
          'Seul l\'agent de terrain collecteur peut confirmer le paiement à l\'agriculteur',
          'FORBIDDEN'
        );
      }

      const existing = await paiementAgriStore.findById(id);
      if (!existing) {
        throw new AppError(404, 'Reçu de paiement introuvable', 'NOT_FOUND');
      }
      if (existing.agent_collecteur_id !== agentUser.id) {
        throw new AppError(
          403,
          'Vous ne pouvez signaler le paiement que pour vos propres collectes (isolation ABAC)',
          'FORBIDDEN'
        );
      }
      if (existing.statut !== 'DECAISSE') {
        throw new AppError(
          409,
          existing.statut === 'A_DECAISSER'
            ? 'Ce reçu doit d\'abord être décaissé par un administrateur'
            : `Impossible de marquer payé depuis le statut ${existing.statut}`,
          'INVALID_TRANSITION'
        );
      }

      const rawMode = input?.mode_paiement ? String(input.mode_paiement).trim().toUpperCase() : null;
      if (rawMode && !ALLOWED_MODES.has(rawMode)) {
        throw new AppError(
          400,
          'Le mode de paiement doit être WAVE, ORANGE_MONEY ou ESPECES',
          'VALIDATION_ERROR'
        );
      }
      const referencePaiement =
        typeof input?.reference_paiement === 'string' && input.reference_paiement.trim()
          ? input.reference_paiement.trim()
          : null;
      const notePaiement =
        typeof input?.note_paiement === 'string' && input.note_paiement.trim()
          ? input.note_paiement.trim()
          : null;

      const updated = await paiementAgriStore.markPaid(id, {
        modePaiement: rawMode,
        referencePaiement,
        notePaiement,
        payePar: agentUser.id
      });
      if (!updated) {
        throw new AppError(409, 'Transition vers PAYE impossible (conflit d\'état)', 'INVALID_TRANSITION');
      }

      await auditStore.record({
        acteurId: agentUser.id,
        acteurRole: agentUser.role,
        action: 'PAIEMENT_AGRI_PAYE',
        entiteType: 'PAIEMENT_AGRI',
        entiteId: id,
        resultat: 'SUCCES',
        ipAddress,
        details: {
          numero_recu: updated.numero_recu,
          mode_paiement: updated.mode_paiement,
          reference_paiement: updated.reference_paiement,
          note_paiement: updated.note_paiement,
          montant_net_producteur: updated.montant_net_producteur
        }
      });

      return updated;
    }
  };
}
