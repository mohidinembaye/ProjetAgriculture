import { AppError } from '../utils/errors.js';
import { hashPassword, toPublicUser } from './authService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_ROLES = new Set(['ADMIN', 'AGENT_TERRAIN', 'AGRICULTEUR', 'CLIENT']);

export function createAdminService({
  userStore,
  auditStore,
  configStore,
  commandeStore = null,
  produitStore = null,
  paiementAgriStore = null
}) {
  return {
    async listUsers() {
      const users = await userStore.listAll();
      return users.map(toPublicUser);
    },

    async createUser(input, adminUser, { ipAddress = null } = {}) {
      const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
      const password = typeof input?.password === 'string' ? input.password : '';
      const nom = typeof input?.nom === 'string' ? input.nom.trim() : '';
      const role = typeof input?.role === 'string' ? input.role.trim() : '';
      const region = typeof input?.region === 'string' && input.region.trim() ? input.region.trim() : null;

      if (!email || !EMAIL_REGEX.test(email)) {
        throw new AppError(400, 'Adresse email invalide', 'VALIDATION_ERROR');
      }
      if (password.length < 8) {
        throw new AppError(400, 'Le mot de passe doit contenir au moins 8 caractères', 'VALIDATION_ERROR');
      }
      if (!nom || nom.length < 2) {
        throw new AppError(400, 'Le nom doit contenir au moins 2 caractères', 'VALIDATION_ERROR');
      }
      if (!ALLOWED_ROLES.has(role)) {
        throw new AppError(400, 'Rôle invalide (ADMIN, AGENT_TERRAIN, AGRICULTEUR ou CLIENT)', 'VALIDATION_ERROR');
      }

      const existing = await userStore.findByEmail(email);
      if (existing) {
        throw new AppError(409, 'Un compte existe déjà avec cet email', 'EMAIL_EXISTS');
      }

      const passwordHash = await hashPassword(password);
      const created = await userStore.create({
        email,
        passwordHash,
        nom,
        role,
        region
      });

      await auditStore.record({
        acteurId: adminUser.id,
        acteurRole: adminUser.role,
        action: 'ADMIN_USER_CREATED',
        entiteType: 'USER',
        entiteId: created.id,
        resultat: 'SUCCES',
        ipAddress,
        details: { email: created.email, role: created.role }
      });

      return toPublicUser(created);
    },

    async getCaisse() {
      const commandes = commandeStore?.listAll ? await commandeStore.listAll() : [];
      const produits = produitStore?.listAll ? await produitStore.listAll() : [];
      const users = userStore?.listAll ? await userStore.listAll() : [];
      const paiementsAgri = paiementAgriStore?.listAll ? await paiementAgriStore.listAll() : [];
      const audits = auditStore?.list ? await auditStore.list() : [];

      const userNameMap = new Map(users.map((u) => [u.id, u.nom || u.email || u.telephone || u.id]));

      const actives = commandes.filter((c) => c.statut !== 'ANNULEE');
      const enLivraison = commandes.filter(
        (c) => c.statut === 'EN_PREPARATION' || c.statut === 'EXPEDIEE'
      );
      const livrees = commandes.filter(
        (c) => c.statut === 'LIVREE' || c.statut === 'RECEPTION_CONFIRMEE'
      );
      const annulees = commandes.filter((c) => c.statut === 'ANNULEE');
      const chiffreAffaires = actives.reduce((sum, c) => sum + Number(c.montant_total || 0), 0);
      const chiffreAffairesEncaisse = actives
        .filter((c) => c.statut_paiement === 'PAYE')
        .reduce((sum, c) => sum + Number(c.montant_total || 0), 0);
      const enVente = produits.filter((p) => Boolean(p.est_en_vente));
      const valeurStock = enVente.reduce(
        (sum, p) => sum + Number(p.stock_disponible || 0) * Number(p.prix_unitaire || 0),
        0
      );

      // Agrégation encaissements & versements producteurs par agent de terrain
      const agentStatsMap = new Map();
      function ensureAgent(agentId) {
        if (!agentId) return null;
        if (!agentStatsMap.has(agentId)) {
          agentStatsMap.set(agentId, {
            agent_id: agentId,
            agent_nom: userNameMap.get(agentId) || 'Agent terrain',
            nb_commandes_livrees: 0,
            total_encaisse: 0,
            nb_paiements_agri: 0,
            total_verse_agriculteurs: 0
          });
        }
        return agentStatsMap.get(agentId);
      }

      for (const c of commandes) {
        if ((c.statut === 'LIVREE' || c.statut === 'RECEPTION_CONFIRMEE') && c.livreur_id) {
          const st = ensureAgent(c.livreur_id);
          st.nb_commandes_livrees += 1;
          st.total_encaisse = Number((st.total_encaisse + Number(c.montant_total || 0)).toFixed(2));
        }
      }

      for (const pa of paiementsAgri) {
        if (pa.statut === 'PAYE' && pa.agent_collecteur_id) {
          const st = ensureAgent(pa.agent_collecteur_id);
          st.nb_paiements_agri += 1;
          st.total_verse_agriculteurs = Number(
            (st.total_verse_agriculteurs + Number(pa.montant_net_producteur || 0)).toFixed(2)
          );
        }
      }

      const encaissementsParAgent = Array.from(agentStatsMap.values()).sort(
        (a, b) => b.total_encaisse - a.total_encaisse
      );

      // Parcours complet chronologique des transactions
      const journalTransactions = [];
      for (const c of commandes) {
        journalTransactions.push({
          id: `CMD-${c.id}`,
          type: 'COMMANDE_CLIENT',
          sens: 'ENTREE',
          acteur_role: 'CLIENT',
          acteur_nom: c.client_nom || userNameMap.get(c.client_id) || 'Client',
          reference: `#${String(c.id).slice(0, 8).toUpperCase()}`,
          montant: Number(c.montant_total || 0),
          mode_paiement: c.mode_paiement || 'LIVRAISON',
          statut: c.statut_paiement || c.statut,
          date: c.created_at
        });
      }

      for (const a of audits) {
        if (a.action === 'ENCAISSEMENT_AGENT') {
          journalTransactions.push({
            id: `ENC-${a.id}`,
            type: 'ENCAISSEMENT_AGENT',
            sens: 'ENTREE',
            acteur_role: 'AGENT_TERRAIN',
            acteur_nom: userNameMap.get(a.acteur_id) || 'Agent terrain',
            reference: a.entite_id ? `#${String(a.entite_id).slice(0, 8).toUpperCase()}` : '—',
            montant: Number(a.details?.montant || 0),
            mode_paiement: a.details?.mode_paiement || 'LIVRAISON',
            statut: 'ENCAISSE',
            date: a.created_at
          });
        } else if (a.action === 'PAIEMENT_AGRI_DECAISSE') {
          journalTransactions.push({
            id: `DEC-${a.id}`,
            type: 'DECAISSEMENT_ADMIN',
            sens: 'SORTIE',
            acteur_role: 'ADMIN',
            acteur_nom: userNameMap.get(a.acteur_id) || 'Administrateur',
            reference: a.details?.numero_recu || '—',
            montant: Number(a.details?.montant_net_producteur || 0),
            mode_paiement: a.details?.mode_paiement || '—',
            statut: 'DECAISSE',
            date: a.created_at
          });
        } else if (a.action === 'PAIEMENT_AGRI_PAYE') {
          journalTransactions.push({
            id: `PAG-${a.id}`,
            type: 'PAIEMENT_PRODUCTEUR',
            sens: 'SORTIE',
            acteur_role: 'AGENT_TERRAIN',
            acteur_nom: userNameMap.get(a.acteur_id) || 'Agent terrain',
            reference: a.details?.numero_recu || '—',
            montant: Number(a.details?.montant_net_producteur || 0),
            mode_paiement: a.details?.mode_paiement || '—',
            statut: 'PAYE',
            date: a.created_at
          });
        } else if (a.action === 'PAIEMENT_WEBHOOK_SUCCES') {
          journalTransactions.push({
            id: `WH-${a.id}`,
            type: 'PAIEMENT_MOBILE_MONEY',
            sens: 'ENTREE',
            acteur_role: 'CLIENT',
            acteur_nom: a.details?.provider || 'Mobile Money',
            reference: a.details?.reference_externe || '—',
            montant: Number(a.details?.montant || 0),
            mode_paiement: a.details?.provider || 'MOBILE_MONEY',
            statut: 'PAYE',
            date: a.created_at
          });
        }
      }

      journalTransactions.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

      return {
        total_commandes: commandes.length,
        commandes_confirmees: actives.length,
        commandes_en_livraison: enLivraison.length,
        commandes_livrees: livrees.length,
        commandes_annulees: annulees.length,
        chiffre_affaires: chiffreAffaires,
        chiffre_affaires_encaisse: chiffreAffairesEncaisse,
        produits_en_vente: enVente.length,
        valeur_stock: valeurStock,
        commandes: commandes.slice(0, 50),
        encaissements_par_agent: encaissementsParAgent,
        journal_transactions: journalTransactions.slice(0, 100)
      };
    },

    async updateUserRole(id, role, adminUser, { ipAddress = null } = {}) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant utilisateur invalide (UUID attendu)', 'INVALID_UUID');
      }
      if (!ALLOWED_ROLES.has(role)) {
        throw new AppError(400, 'Rôle invalide (ADMIN, AGENT_TERRAIN, AGRICULTEUR ou CLIENT)', 'VALIDATION_ERROR');
      }

      const target = await userStore.findById(id);
      if (!target) {
        throw new AppError(404, 'Utilisateur introuvable', 'NOT_FOUND');
      }

      if (target.id === adminUser.id && role !== 'ADMIN') {
        throw new AppError(409, 'Impossible de rétrograder votre propre rôle ADMIN', 'SELF_ROLE_DEMOTION');
      }

      if (target.role === 'ADMIN' && target.is_active && role !== 'ADMIN') {
        const activeAdmins = await userStore.countActiveAdmins();
        if (activeAdmins <= 1) {
          throw new AppError(409, 'Impossible de rétrograder le dernier ADMIN actif', 'LAST_ADMIN');
        }
      }

      const updated = await userStore.updateRole(id, role);
      if (!updated) {
        throw new AppError(404, 'Utilisateur introuvable', 'NOT_FOUND');
      }
      await auditStore.record({
        acteurId: adminUser.id,
        acteurRole: adminUser.role,
        action: 'ADMIN_USER_ROLE_UPDATED',
        entiteType: 'USER',
        entiteId: id,
        resultat: 'SUCCES',
        ipAddress,
        details: { previous_role: target.role, new_role: role }
      });
      return toPublicUser(updated);
    },

    async updateUserStatus(id, isActive, adminUser, { ipAddress = null } = {}) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant utilisateur invalide (UUID attendu)', 'INVALID_UUID');
      }
      if (typeof isActive !== 'boolean') {
        throw new AppError(400, 'Le champ is_active doit être un booléen', 'VALIDATION_ERROR');
      }

      const target = await userStore.findById(id);
      if (!target) {
        throw new AppError(404, 'Utilisateur introuvable', 'NOT_FOUND');
      }

      if (target.id === adminUser.id && !isActive) {
        throw new AppError(409, 'Impossible de désactiver votre propre compte ADMIN', 'SELF_DEACTIVATION');
      }

      if (target.role === 'ADMIN' && target.is_active && !isActive) {
        const activeAdmins = await userStore.countActiveAdmins();
        if (activeAdmins <= 1) {
          throw new AppError(409, 'Impossible de désactiver le dernier ADMIN actif', 'LAST_ADMIN');
        }
      }

      const updated = await userStore.updateStatus(id, isActive);
      if (!updated) {
        throw new AppError(404, 'Utilisateur introuvable', 'NOT_FOUND');
      }

      await auditStore.record({
        acteurId: adminUser.id,
        acteurRole: adminUser.role,
        action: 'ADMIN_USER_STATUS_UPDATED',
        entiteType: 'USER',
        entiteId: id,
        resultat: 'SUCCES',
        ipAddress,
        details: { is_active: isActive }
      });
      return toPublicUser(updated);
    },

    async updateProduit(id, input, adminUser, { ipAddress = null } = {}) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant produit invalide (UUID attendu)', 'INVALID_UUID');
      }
      if (!produitStore?.updateAdmin) {
        throw new AppError(500, 'Store produit non configuré', 'INTERNAL_ERROR');
      }

      const fields = {};
      if (input?.prix_unitaire !== undefined) {
        const prix = Number(input.prix_unitaire);
        if (!Number.isFinite(prix) || prix <= 0) {
          throw new AppError(400, 'Le prix unitaire doit être strictement positif (> 0)', 'INVALID_PRICE');
        }
        fields.prix_unitaire = prix;
      }
      if (input?.seuil_alerte !== undefined) {
        const seuil = Number(input.seuil_alerte);
        if (!Number.isFinite(seuil) || seuil < 0) {
          throw new AppError(400, 'Le seuil d\'alerte doit être >= 0', 'VALIDATION_ERROR');
        }
        fields.seuil_alerte = seuil;
      }
      if (input?.est_en_vente !== undefined) {
        if (typeof input.est_en_vente !== 'boolean') {
          throw new AppError(400, 'Le champ est_en_vente doit être un booléen', 'VALIDATION_ERROR');
        }
        fields.est_en_vente = input.est_en_vente;
      }

      if (Object.keys(fields).length === 0) {
        throw new AppError(
          400,
          'Au moins un champ modifiable requis (prix_unitaire, seuil_alerte ou est_en_vente)',
          'VALIDATION_ERROR'
        );
      }

      const updated = await produitStore.updateAdmin(id, fields);
      if (!updated) {
        throw new AppError(404, 'Produit introuvable', 'NOT_FOUND');
      }

      await auditStore.record({
        acteurId: adminUser.id,
        acteurRole: adminUser.role,
        action: 'ADMIN_PRODUIT_UPDATED',
        entiteType: 'PRODUIT',
        entiteId: id,
        resultat: 'SUCCES',
        ipAddress,
        details: fields
      });

      return updated;
    },

    async listAudit() {
      return auditStore.list();
    },

    async listSeuils() {
      return configStore.listSeuils();
    },

    async updateSeuil(cle, valeurNum, adminUser, { ipAddress = null } = {}) {
      const val = Number(valeurNum);
      if (!Number.isFinite(val) || val < 0) {
        throw new AppError(400, 'La valeur du seuil doit être un nombre >= 0', 'VALIDATION_ERROR');
      }
      const updated = await configStore.updateSeuil(cle, val, adminUser.id);
      if (!updated) {
        throw new AppError(404, `Seuil introuvable: ${cle}`, 'NOT_FOUND');
      }
      await auditStore.record({
        acteurId: adminUser.id,
        acteurRole: adminUser.role,
        action: 'ADMIN_SEUIL_UPDATED',
        entiteType: 'CONFIG_SEUIL',
        entiteId: cle,
        resultat: 'SUCCES',
        ipAddress,
        details: { valeur_num: val }
      });
      return updated;
    }
  };
}
