function inferMimeFromKey(key) {
  if (key.endsWith('.png')) return 'image/png';
  if (key.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

const SELECT_SIGNALEMENT_WITH_IMAGES = `
  SELECT s.*,
         COALESCE(array_agg(si.object_key ORDER BY si.created_at) FILTER (WHERE si.object_key IS NOT NULL), '{}') AS image_keys
  FROM signalements s
  LEFT JOIN signalement_images si ON si.signalement_id = s.id
`;

export function createSignalementStore(pool) {
  return {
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
      imageKeys = [],
      images = []
    }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows } = await client.query(
          `INSERT INTO signalements (
             client_id, titre, categorie, description, quantite_estimee, unite,
             prix_souhaite, region, latitude, longitude, statut
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'SIGNALE')
           RETURNING *`,
          [clientId, titre, categorie, description, quantiteEstimee, unite, prixSouhaite, region, latitude, longitude]
        );
        const signalement = rows[0];

        const normalizedImages =
          Array.isArray(images) && images.length > 0
            ? images
            : Array.isArray(imageKeys)
            ? imageKeys.map((key) => ({
                bucket: 'signalements',
                objectKey: key,
                mimeType: inferMimeFromKey(key),
                sizeBytes: 1
              }))
            : [];

        const savedKeys = [];
        for (const img of normalizedImages) {
          await client.query(
            `INSERT INTO signalement_images (signalement_id, bucket, object_key, mime_type, size_bytes)
             VALUES ($1, $2, $3, $4, $5)`,
            [
              signalement.id,
              img.bucket || 'signalements',
              img.objectKey,
              img.mimeType || inferMimeFromKey(img.objectKey),
              img.sizeBytes || 1
            ]
          );
          savedKeys.push(img.objectKey);
        }

        signalement.image_keys = savedKeys;
        await client.query('COMMIT');
        return signalement;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async findById(id) {
      const { rows } = await pool.query(
        `${SELECT_SIGNALEMENT_WITH_IMAGES} WHERE s.id = $1 GROUP BY s.id LIMIT 1`,
        [id]
      );
      return rows[0] || null;
    },

    async listAll() {
      const { rows } = await pool.query(
        `${SELECT_SIGNALEMENT_WITH_IMAGES} GROUP BY s.id ORDER BY s.created_at DESC`
      );
      return rows;
    },

    async listByClientId(clientId) {
      const { rows } = await pool.query(
        `${SELECT_SIGNALEMENT_WITH_IMAGES} WHERE s.client_id = $1 GROUP BY s.id ORDER BY s.created_at DESC`,
        [clientId]
      );
      return rows;
    }
  };
}
