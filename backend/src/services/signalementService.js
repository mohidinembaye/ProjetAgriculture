import { AppError } from '../utils/errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function inferMimeFromKey(key) {
  if (key.endsWith('.png')) return 'image/png';
  if (key.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export function createSignalementService({
  signalementStore,
  auditStore,
  imageMetaStore = null,
  configStore = null,
  paiementAgriService = null
}) {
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
        if (meta && meta.ownerId && meta.ownerId !== user.id && user.role !== 'ADMIN') {
          throw new AppError(403, 'Accès interdit : cette image appartient à un autre utilisateur', 'FORBIDDEN');
        }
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
    },

    async updateSignalement(id, input, user, { ipAddress = null } = {}) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant signalement invalide (UUID attendu)', 'INVALID_UUID');
      }
      const existing = await signalementStore.findById(id);
      if (!existing) {
        throw new AppError(404, 'Signalement introuvable', 'NOT_FOUND');
      }
      if (user.role !== 'ADMIN' && existing.client_id !== user.id) {
        throw new AppError(403, 'Vous ne pouvez modifier que vos propres récoltes', 'FORBIDDEN');
      }
      if (existing.statut !== 'SIGNALE' && existing.statut !== 'ASSIGNE') {
        throw new AppError(
          409,
          'Impossible de modifier un lot déjà collecté, publié ou rejeté',
          'INVALID_STATUS_TRANSITION'
        );
      }

      const titre = input?.titre !== undefined ? String(input.titre).trim() : existing.titre;
      const categorie = input?.categorie !== undefined ? String(input.categorie).trim() : existing.categorie;
      const region = input?.region !== undefined ? String(input.region).trim() : existing.region;
      const unite = input?.unite !== undefined ? String(input.unite).trim() || 'kg' : existing.unite;
      const description =
        input?.description !== undefined ? String(input.description).trim() || null : existing.description;
      const quantiteEstimee =
        input?.quantite !== undefined || input?.quantite_estimee !== undefined
          ? Number(input?.quantite ?? input?.quantite_estimee)
          : Number(existing.quantite_estimee);
      const prixSouhaite =
        input?.prix_souhaite !== undefined ? Number(input.prix_souhaite) : Number(existing.prix_souhaite);

      if (!titre || !categorie || !region) {
        throw new AppError(400, 'Titre, catégorie et région sont obligatoires', 'VALIDATION_ERROR');
      }
      if (!Number.isFinite(quantiteEstimee) || quantiteEstimee <= 0) {
        throw new AppError(400, 'La quantité doit être strictement positive (> 0)', 'INVALID_QUANTITY');
      }
      if (!Number.isFinite(prixSouhaite) || prixSouhaite < 0) {
        throw new AppError(400, 'Le prix souhaité doit être >= 0', 'INVALID_PRICE');
      }

      const updated = await signalementStore.updateByOwner({
        id,
        titre,
        categorie,
        description,
        quantiteEstimee,
        unite,
        prixSouhaite,
        region
      });

      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'SIGNALEMENT_MODIFIE',
        entiteType: 'SIGNALEMENT',
        entiteId: updated.id,
        resultat: 'SUCCES',
        ipAddress,
        details: { titre: updated.titre, prix_souhaite: updated.prix_souhaite, quantite_estimee: updated.quantite_estimee }
      });

      return updated;
    },

    async assignerSignalement(id, user, { ipAddress = null } = {}) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant signalement invalide (UUID attendu)', 'INVALID_UUID');
      }
      const signalement = await signalementStore.assigner({ id, agentId: user.id });
      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'SIGNALEMENT_ASSIGNE',
        entiteType: 'SIGNALEMENT',
        entiteId: signalement.id,
        resultat: 'SUCCES',
        ipAddress,
        details: { statut: signalement.statut }
      });
      return signalement;
    },

    async collecterSignalement(id, input, user, { ipAddress = null } = {}) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant signalement invalide (UUID attendu)', 'INVALID_UUID');
      }
      const rawQte = input?.quantite_collectee ?? input?.quantite_reelle ?? input?.quantite;
      let quantiteCollectee;
      if (rawQte !== undefined) {
        quantiteCollectee = Number(rawQte);
        if (!Number.isFinite(quantiteCollectee) || quantiteCollectee <= 0) {
          throw new AppError(400, 'La quantité collectée doit être strictement positive (> 0)', 'INVALID_QUANTITY');
        }
      }

      let prixUnitaire;
      if (input?.prix_unitaire !== undefined) {
        prixUnitaire = Number(input.prix_unitaire);
        if (!Number.isFinite(prixUnitaire) || prixUnitaire <= 0) {
          throw new AppError(400, 'Le prix unitaire doit être strictement positif (> 0)', 'INVALID_PRICE');
        }
      }

      let seuilAlerte = 10;
      if (configStore) {
        const seuilCfg = await configStore.getSeuil('stock_bas_defaut');
        if (seuilCfg) seuilAlerte = seuilCfg.valeur_num;
      }

      const existing = await signalementStore.findById(id);
      if (existing && existing.agent_id && user.role !== 'ADMIN' && existing.agent_id !== user.id) {
        throw new AppError(403, 'Ce signalement est assigné à un autre agent (isolation ABAC)', 'FORBIDDEN');
      }

      const result = await signalementStore.collecter({
        id,
        agentId: user.id,
        quantiteCollectee,
        prixUnitaire,
        seuilAlerte
      });

      let paiementAgriculteur = null;
      if (paiementAgriService) {
        const prixAchatUnitaire =
          prixUnitaire !== undefined
            ? prixUnitaire
            : Number(result.signalement.prix_souhaite || result.produit.prix_unitaire || 0);
        paiementAgriculteur = await paiementAgriService.creerRecuCollecte({
          signalement: result.signalement,
          agentId: user.id,
          quantiteCollectee: result.signalement.quantite_collectee,
          prixAchatUnitaire,
          ipAddress
        });
      }

      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'SIGNALEMENT_COLLECTE',
        entiteType: 'SIGNALEMENT',
        entiteId: result.signalement.id,
        resultat: 'SUCCES',
        ipAddress,
        details: {
          statut: result.signalement.statut,
          quantite_collectee: result.signalement.quantite_collectee,
          produit_id: result.produit.id,
          recu_numero: paiementAgriculteur?.numero_recu ?? null
        }
      });
      return paiementAgriculteur ? { ...result, paiement_agriculteur: paiementAgriculteur } : result;
    },

    async rejeterSignalement(id, input, user, { ipAddress = null } = {}) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant signalement invalide (UUID attendu)', 'INVALID_UUID');
      }
      const rawMotif = input?.motif_rejet ?? input?.motif;
      const motifRejet = typeof rawMotif === 'string' ? rawMotif.trim() : '';
      if (!motifRejet) {
        throw new AppError(400, 'Le motif de rejet est obligatoire', 'VALIDATION_ERROR');
      }

      const existing = await signalementStore.findById(id);
      if (existing && existing.agent_id && user.role !== 'ADMIN' && existing.agent_id !== user.id) {
        throw new AppError(403, 'Ce signalement est assigné à un autre agent (isolation ABAC)', 'FORBIDDEN');
      }

      const signalement = await signalementStore.rejeter({ id, agentId: user.id, motifRejet });
      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'SIGNALEMENT_REJETE',
        entiteType: 'SIGNALEMENT',
        entiteId: signalement.id,
        resultat: 'SUCCES',
        ipAddress,
        details: { statut: signalement.statut, motif_rejet: motifRejet }
      });
      return signalement;
    },

    async publierSignalement(id, input, user, { ipAddress = null } = {}) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant signalement invalide (UUID attendu)', 'INVALID_UUID');
      }
      const prixUnitaire = Number(input?.prix_unitaire ?? input?.prix_vente);
      if (!Number.isFinite(prixUnitaire) || prixUnitaire <= 0) {
        throw new AppError(400, 'Le prix unitaire de vente doit être strictement positif (> 0)', 'INVALID_PRICE');
      }

      const existing = await signalementStore.findById(id);
      if (existing && existing.agent_id && user.role !== 'ADMIN' && existing.agent_id !== user.id) {
        throw new AppError(403, 'Ce signalement est assigné à un autre agent (isolation ABAC)', 'FORBIDDEN');
      }

      const result = await signalementStore.publier({ id, prixUnitaire });
      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'SIGNALEMENT_PUBLIE',
        entiteType: 'SIGNALEMENT',
        entiteId: result.signalement.id,
        resultat: 'SUCCES',
        ipAddress,
        details: {
          statut: result.signalement.statut,
          produit_id: result.produit.id,
          prix_unitaire: result.produit.prix_unitaire
        }
      });
      return result;
    }
  };
}
