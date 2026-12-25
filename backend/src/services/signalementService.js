import { AppError } from '../utils/errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function inferMimeFromKey(key) {
  if (key.endsWith('.png')) return 'image/png';
  if (key.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export function createSignalementService({ signalementStore, auditStore, imageMetaStore = null }) {
  return {
    async createSignalement(input, user, { ipAddress = null } = {}) {
      if (input?.statut !== undefined && input.statut !== 'SIGNALE') {
        throw new AppError(400, 'Le statut initial est forcé à SIGNALE côté serveur', 'INVALID_STATUS_OVERRIDE');
      }

      const titre = typeof input?.titre === 'string' ? input.titre.trim() : '';
      const categorie = typeof input?.categorie === 'string' ? input.categorie.trim() : '';
      const region = typeof input?.region === 'string' ? input.region.trim() : '';
      const unite = typeof input?.unite === 'string' && input.unite.trim() ? input.unite.trim() : 'kg';
      const description = typeof input?.description === 'string' ? input.description.trim() : null;

      const quantite = Number(input?.quantite ?? input?.quantite_estimee);
      const prixSouhaite = Number(input?.prix_souhaite);
      const latitude = Number(input?.latitude);
      const longitude = Number(input?.longitude);

      if (!titre || !categorie || !region) {
        throw new AppError(400, 'Titre, catégorie et région sont obligatoires', 'VALIDATION_ERROR');
      }
      if (!Number.isFinite(quantite) || quantite <= 0) {
        throw new AppError(400, 'La quantité doit être strictement positive (> 0)', 'INVALID_QUANTITY');
      }
      if (!Number.isFinite(prixSouhaite) || prixSouhaite < 0) {
        throw new AppError(400, 'Le prix souhaité doit être >= 0', 'INVALID_PRICE');
      }
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
        throw new AppError(400, 'Latitude invalide (bornes [-90, 90])', 'INVALID_COORDINATES');
      }
      if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        throw new AppError(400, 'Longitude invalide (bornes [-180, 180])', 'INVALID_COORDINATES');
      }

      const imageKeys = Array.isArray(input?.image_keys)
        ? input.image_keys.filter((k) => typeof k === 'string' && k.trim().length > 0)
        : [];

      const images = [];
      for (const key of imageKeys) {
        const meta = imageMetaStore ? await imageMetaStore.findByKey('signalements', key) : null;
        images.push({
          bucket: meta?.bucket || 'signalements',
          objectKey: key,
          mimeType: meta?.mimeType || inferMimeFromKey(key),
          sizeBytes: meta?.sizeBytes || 1
        });
      }

      const signalement = await signalementStore.create({
        clientId: user.id,
        titre,
        categorie,
        description,
        quantiteEstimee: quantite,
        unite,
        prixSouhaite,
        region,
        latitude,
        longitude,
        imageKeys,
        images
      });

      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'SIGNALEMENT_CREATED',
        entiteType: 'SIGNALEMENT',
        entiteId: signalement.id,
        resultat: 'SUCCES',
        ipAddress,
        details: { titre: signalement.titre, region: signalement.region, statut: signalement.statut }
      });

      return signalement;
    },

    async getSignalementById(id, user) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant signalement invalide (UUID attendu)', 'INVALID_UUID');
      }
      const signalement = await signalementStore.findById(id);
      if (!signalement) {
        throw new AppError(404, 'Signalement introuvable', 'NOT_FOUND');
      }
      const isPrivileged = user.role === 'ADMIN' || user.role === 'AGENT_TERRAIN';
      if (!isPrivileged && signalement.client_id !== user.id) {
        throw new AppError(403, 'Accès interdit à ce signalement (isolation ABAC)', 'FORBIDDEN');
      }
      return signalement;
    },

    async listSignalements(user) {
      if (user.role === 'ADMIN' || user.role === 'AGENT_TERRAIN') {
        return signalementStore.listAll();
      }
      return signalementStore.listByClientId(user.id);
    }
  };
}
