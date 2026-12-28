export function createImageMetaStore(pool) {
  const transientOwners = new Map();

  return {
    async register({ bucket, objectKey, ownerId, mimeType, sizeBytes, isPublic = false }) {
      const record = { bucket, objectKey, ownerId, mimeType, sizeBytes, isPublic };
      transientOwners.set(`${bucket}/${objectKey}`, record);
      return record;
    },

    async findByKey(bucket, objectKey) {
      // Vérifie d'abord si l'image est rattachée à un produit EN_VENTE (public)
      const pubRes = await pool.query(
        `SELECT est_en_vente, agent_id, image_bucket FROM produits_boutique
         WHERE est_en_vente = TRUE
           AND image_object_key = $1
           AND (image_bucket = $2 OR $2 = 'produits')
         LIMIT 1`,
        [objectKey, bucket]
      );
      if (pubRes.rows[0]) {
        return {
          bucket,
          actualBucket: pubRes.rows[0].image_bucket || bucket,
          objectKey,
          ownerId: pubRes.rows[0].agent_id,
          isPublic: true
        };
      }

      // Vérifie si rattachée à un signalement
      const sigRes = await pool.query(
        `SELECT s.client_id FROM signalement_images si
         JOIN signalements s ON s.id = si.signalement_id
         WHERE si.bucket = $1 AND si.object_key = $2 LIMIT 1`,
        [bucket, objectKey]
      );
      if (sigRes.rows[0]) {
        return {
          bucket,
          objectKey,
          ownerId: sigRes.rows[0].client_id,
          isPublic: false
        };
      }

      // Vérifie si rattachée à un diagnostic maladie
      const diagRes = await pool.query(
        `SELECT user_id FROM diagnostics_maladies
         WHERE image_bucket = $1 AND image_object_key = $2 LIMIT 1`,
        [bucket, objectKey]
      );
      if (diagRes.rows[0]) {
        return {
          bucket,
          objectKey,
          ownerId: diagRes.rows[0].user_id,
          isPublic: false
        };
      }

      return transientOwners.get(`${bucket}/${objectKey}`) || null;
    },

    async findOwner(bucket, objectKey) {
      return this.findByKey(bucket, objectKey);
    }
  };
}
