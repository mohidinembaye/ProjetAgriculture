import { AppError } from '../utils/errors.js';
import { hashPassword, toPublicUser } from './authService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_ROLES = new Set(['ADMIN', 'AGENT_TERRAIN', 'AGRICULTEUR', 'CLIENT']);

export function createAdminService({ userStore, auditStore, configStore, commandeStore = null, produitStore = null }) {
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

      const confirmees = commandes.filter((c) => c.statut === 'CONFIRMEE');
      const annulees = commandes.filter((c) => c.statut === 'ANNULEE');
      const chiffreAffaires = confirmees.reduce((sum, c) => sum + Number(c.montant_total || 0), 0);
      const enVente = produits.filter((p) => Boolean(p.est_en_vente));
      const valeurStock = enVente.reduce(
        (sum, p) => sum + Number(p.stock_disponible || 0) * Number(p.prix_unitaire || 0),
        0
      );

      return {
        total_commandes: commandes.length,
        commandes_confirmees: confirmees.length,
        commandes_annulees: annulees.length,
        chiffre_affaires: chiffreAffaires,
        produits_en_vente: enVente.length,
        valeur_stock: valeurStock,
        commandes: commandes.slice(0, 50)
      };
    },

    async updateUserRole(id, role, adminUser, { ipAddress = null } = {}) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant utilisateur invalide (UUID attendu)', 'INVALID_UUID');
      }
      if (!ALLOWED_ROLES.has(role)) {
        throw new AppError(400, 'Rôle invalide (ADMIN, AGENT_TERRAIN, AGRICULTEUR ou CLIENT)', 'VALIDATION_ERROR');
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
        details: { new_role: role }
      });
      return toPublicUser(updated);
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
