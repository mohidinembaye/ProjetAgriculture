import crypto from 'node:crypto';

export function createMemoryStores() {
  const users = new Map();
  const signalements = new Map();
  const audits = [];
  const imageRecords = new Map(); // key: `${bucket}/${objectKey}` -> { bucket, objectKey, ownerId, mimeType, sizeBytes, isPublic }

  return {
    userStore: {
      async findByEmail(email) {
        const lower = email.toLowerCase();
        for (const u of users.values()) {
          if (u.email.toLowerCase() === lower) return { ...u };
        }
        return null;
      },
      async findById(id) {
        const u = users.get(id);
        return u ? { ...u } : null;
      },
      async create({ email, passwordHash, nom, role, region = null, latitude = null, longitude = null }) {
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const user = {
          id,
          email: email.toLowerCase(),
          password_hash: passwordHash,
          nom,
          role,
          region,
          latitude,
          longitude,
          is_active: true,
          created_at: now,
          updated_at: now
        };
        users.set(id, user);
        return { ...user };
      }
    },

    signalementStore: {
      async create({
        clientId,
        titre,
        categorie,
        description = null,
        quantiteEstimee,
        unite = 'kg',
        prixSouhaite,
        region,
        latitude,
        longitude,
        imageKeys = []
      }) {
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const sig = {
          id,
          client_id: clientId,
          agent_id: null,
          titre,
          categorie,
          description,
          quantite_estimee: Number(quantiteEstimee),
          quantite_collectee: null,
          unite,
          prix_souhaite: Number(prixSouhaite),
          region,
          latitude: Number(latitude),
          longitude: Number(longitude),
          statut: 'SIGNALE',
          motif_rejet: null,
          image_keys: [...imageKeys],
          assigned_at: null,
          collected_at: null,
          published_at: null,
          created_at: now,
          updated_at: now
        };
        signalements.set(id, sig);
        return { ...sig };
      },
      async findById(id) {
        const s = signalements.get(id);
        return s ? { ...s } : null;
      },
      async listAll() {
        return Array.from(signalements.values()).map((s) => ({ ...s }));
      },
      async listByClientId(clientId) {
        return Array.from(signalements.values())
          .filter((s) => s.client_id === clientId)
          .map((s) => ({ ...s }));
      }
    },

    auditStore: {
      async record({ acteurId = null, acteurRole = null, action, entiteType, entiteId = null, resultat, ipAddress = null, details = {} }) {
        const entry = {
          id: audits.length + 1,
          acteur_id: acteurId,
          acteur_role: acteurRole,
          action,
          entite_type: entiteType,
          entite_id: entiteId,
          resultat,
          ip_address: ipAddress,
          details,
          created_at: new Date().toISOString()
        };
        audits.push(entry);
        return { ...entry };
      },
      async list() {
        return [...audits].reverse();
      }
    },

    imageMetaStore: {
      async register({ bucket, objectKey, ownerId, mimeType, sizeBytes, isPublic = false }) {
        const record = { bucket, objectKey, ownerId, mimeType, sizeBytes, isPublic };
        imageRecords.set(`${bucket}/${objectKey}`, record);
        return { ...record };
      },
      async findByKey(bucket, objectKey) {
        const rec = imageRecords.get(`${bucket}/${objectKey}`);
        return rec ? { ...rec } : null;
      }
    }
  };
}
