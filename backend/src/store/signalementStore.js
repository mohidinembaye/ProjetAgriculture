import { AppError } from '../utils/errors.js';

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
    },

    async assigner({ id, agentId }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows } = await client.query('SELECT * FROM signalements WHERE id = $1 FOR UPDATE', [id]);
        const sig = rows[0];
        if (!sig) throw new AppError(404, 'Signalement introuvable', 'NOT_FOUND');
        if (sig.statut !== 'SIGNALE') {
          throw new AppError(409, `Transition illégale: impossible d'assigner depuis le statut ${sig.statut}`, 'INVALID_TRANSITION');
        }
        const { rows: updated } = await client.query(
          `UPDATE signalements
           SET statut = 'ASSIGNE', agent_id = $1, assigned_at = NOW(), updated_at = NOW()
           WHERE id = $2
           RETURNING *`,
          [agentId, id]
        );
        await client.query('COMMIT');
        return this.findById(updated[0].id);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async collecter({ id, agentId, quantiteCollectee, prixUnitaire, seuilAlerte = 10 }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows } = await client.query('SELECT * FROM signalements WHERE id = $1 FOR UPDATE', [id]);
        const sig = rows[0];
        if (!sig) throw new AppError(404, 'Signalement introuvable', 'NOT_FOUND');
        if (sig.statut !== 'ASSIGNE') {
          throw new AppError(409, `Transition illégale: impossible de collecter depuis le statut ${sig.statut}`, 'INVALID_TRANSITION');
        }

        const qCollectee = quantiteCollectee !== undefined ? Number(quantiteCollectee) : Number(sig.quantite_estimee);
        const prix = prixUnitaire !== undefined ? Number(prixUnitaire) : (Number(sig.prix_souhaite) > 0 ? Number(sig.prix_souhaite) : 1);

        await client.query(
          `UPDATE signalements
           SET statut = 'COLLECTE_STOCKEE', quantite_collectee = $1, agent_id = COALESCE(agent_id, $2),
               collected_at = NOW(), updated_at = NOW()
           WHERE id = $3`,
          [qCollectee, agentId, id]
        );

        const { rows: imgRows } = await client.query(
          'SELECT bucket, object_key FROM signalement_images WHERE signalement_id = $1 ORDER BY created_at ASC LIMIT 1',
          [id]
        );
        const firstImg = imgRows[0] || null;

        const { rows: prodRows } = await client.query(
          `INSERT INTO produits_boutique (
             signalement_id, agent_id, titre, categorie, description, region, unite,
             prix_unitaire, stock_disponible, seuil_alerte, est_en_vente, image_bucket, image_object_key
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, FALSE, $11, $12)
           RETURNING *`,
          [
            id,
            agentId,
            sig.titre,
            sig.categorie,
            sig.description,
            sig.region,
            sig.unite,
            prix,
            qCollectee,
            seuilAlerte,
            firstImg ? firstImg.bucket : null,
            firstImg ? firstImg.object_key : null
          ]
        );
        const produit = {
          ...prodRows[0],
          prix_unitaire: Number(prodRows[0].prix_unitaire),
          stock_disponible: Number(prodRows[0].stock_disponible),
          seuil_alerte: Number(prodRows[0].seuil_alerte)
        };

        const { rows: mvtRows } = await client.query(
          `INSERT INTO stock_mouvements (
             produit_id, acteur_id, type_mouvement, quantite_delta,
             stock_avant, stock_apres, reference_type, reference_id, motif
           )
           VALUES ($1, $2, 'ENTREE', $3, 0, $3, 'SIGNALEMENT', $4, 'Collecte signalement')
           RETURNING *`,
          [produit.id, agentId, qCollectee, id]
        );
        const mouvement = {
          ...mvtRows[0],
          quantite_delta: Number(mvtRows[0].quantite_delta),
          stock_avant: Number(mvtRows[0].stock_avant),
          stock_apres: Number(mvtRows[0].stock_apres)
        };

        await client.query('COMMIT');
        const signalement = await this.findById(id);
        return { signalement, produit, mouvement };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async rejeter({ id, agentId, motifRejet }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows } = await client.query('SELECT * FROM signalements WHERE id = $1 FOR UPDATE', [id]);
        const sig = rows[0];
        if (!sig) throw new AppError(404, 'Signalement introuvable', 'NOT_FOUND');
        if (sig.statut !== 'SIGNALE' && sig.statut !== 'ASSIGNE') {
          throw new AppError(409, `Transition illégale: impossible de rejeter depuis le statut ${sig.statut}`, 'INVALID_TRANSITION');
        }
        await client.query(
          `UPDATE signalements
           SET statut = 'REJETE', motif_rejet = $1, agent_id = COALESCE(agent_id, $2), updated_at = NOW()
           WHERE id = $3`,
          [motifRejet, agentId, id]
        );
        await client.query('COMMIT');
        return this.findById(id);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async publier({ id, prixUnitaire }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows } = await client.query('SELECT * FROM signalements WHERE id = $1 FOR UPDATE', [id]);
        const sig = rows[0];
        if (!sig) throw new AppError(404, 'Signalement introuvable', 'NOT_FOUND');
        if (sig.statut !== 'COLLECTE_STOCKEE') {
          throw new AppError(409, `Transition illégale: impossible de publier depuis le statut ${sig.statut}`, 'INVALID_TRANSITION');
        }

        await client.query(
          `UPDATE signalements
           SET statut = 'EN_VENTE', published_at = NOW(), updated_at = NOW()
           WHERE id = $1`,
          [id]
        );

        const { rows: prodRows } = await client.query(
          `UPDATE produits_boutique
           SET prix_unitaire = $1, est_en_vente = TRUE, updated_at = NOW()
           WHERE signalement_id = $2
           RETURNING *`,
          [prixUnitaire, id]
        );
        if (!prodRows[0]) {
          throw new AppError(409, 'Produit associé introuvable pour ce signalement', 'PRODUCT_MISSING');
        }

        await client.query('COMMIT');
        const signalement = await this.findById(id);
        const produit = {
          ...prodRows[0],
          prix_unitaire: Number(prodRows[0].prix_unitaire),
          stock_disponible: Number(prodRows[0].stock_disponible),
          seuil_alerte: Number(prodRows[0].seuil_alerte)
        };
        return { signalement, produit };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async updateByOwner({ id, titre, categorie, description, quantiteEstimee, unite, prixSouhaite, region }) {
      const { rows } = await pool.query(
        `UPDATE signalements
         SET titre = $1,
             categorie = $2,
             description = $3,
             quantite_estimee = $4,
             unite = $5,
             prix_souhaite = $6,
             region = $7,
             updated_at = NOW()
         WHERE id = $8
         RETURNING id`,
        [titre, categorie, description, quantiteEstimee, unite, prixSouhaite, region, id]
      );
      if (!rows[0]) {
        throw new AppError(404, 'Signalement introuvable', 'NOT_FOUND');
      }
      return this.findById(id);
    }
  };
}
