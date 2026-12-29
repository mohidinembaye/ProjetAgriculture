import { AppError } from '../utils/errors.js';
import { toPublicUser } from './authService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_ROLES = new Set(['ADMIN', 'AGENT_TERRAIN', 'AGRICULTEUR', 'CLIENT']);

export function createAdminService({ userStore, auditStore, configStore }) {
  return {
    async listUsers() {
      const users = await userStore.listAll();
      return users.map(toPublicUser);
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
