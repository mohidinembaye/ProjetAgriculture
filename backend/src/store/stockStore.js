import { AppError } from '../utils/errors.js';

export function createStockStore(pool) {
  return {
    async listMouvements(produitId = null) {
      if (produitId) {
        const { rows } = await pool.query(
          `SELECT sm.*, p.titre AS produit_titre
           FROM stock_mouvements sm
           JOIN produits_boutique p ON p.id = sm.produit_id
           WHERE sm.produit_id = $1
           ORDER BY sm.created_at DESC`,
          [produitId]
        );
        return rows.map((r) => ({
          ...r,
          quantite_delta: Number(r.quantite_delta),
          stock_avant: Number(r.stock_avant),
          stock_apres: Number(r.stock_apres)
        }));
      }

      const { rows } = await pool.query(
        `SELECT sm.*, p.titre AS produit_titre
         FROM stock_mouvements sm
         JOIN produits_boutique p ON p.id = sm.produit_id
         ORDER BY sm.created_at DESC
         LIMIT 200`
      );
      return rows.map((r) => ({
        ...r,
        quantite_delta: Number(r.quantite_delta),
        stock_avant: Number(r.stock_avant),
        stock_apres: Number(r.stock_apres)
      }));
    },

    async listByActor(acteurId, limit = 200, produitId = null) {
      const maxLimit = Math.min(Math.max(Number(limit) || 200, 1), 1000);
      const params = [acteurId];
      let where = 'WHERE sm.acteur_id = $1';
      if (produitId) {
        params.push(produitId);
        where += ` AND sm.produit_id = $${params.length}`;
      }
      params.push(maxLimit);
      const { rows } = await pool.query(
        `SELECT sm.*, p.titre AS produit_titre
         FROM stock_mouvements sm
         JOIN produits_boutique p ON p.id = sm.produit_id
         ${where}
         ORDER BY sm.created_at DESC
         LIMIT $${params.length}`,
        params
      );
      return rows.map((r) => ({
        ...r,
        quantite_delta: Number(r.quantite_delta),
        stock_avant: Number(r.stock_avant),
        stock_apres: Number(r.stock_apres)
      }));
    },

    async createAjustement({ produitId, acteurId, typeMouvement, quantiteDelta, motif }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows: prodRows } = await client.query(
          'SELECT * FROM produits_boutique WHERE id = $1 FOR UPDATE',
          [produitId]
        );
        const produit = prodRows[0];
        if (!produit) {
          throw new AppError(404, 'Produit introuvable', 'NOT_FOUND');
        }

        const stockAvant = Number(produit.stock_disponible);
        const stockApres = Number((stockAvant + quantiteDelta).toFixed(2));
        if (stockApres < 0) {
          throw new AppError(
            409,
            `Stock insuffisant pour cet ajustement (disponible: ${stockAvant}, delta: ${quantiteDelta})`,
            'INSUFFICIENT_STOCK'
          );
        }

        const { rows: updatedProdRows } = await client.query(
          `UPDATE produits_boutique
           SET stock_disponible = $1, updated_at = NOW()
           WHERE id = $2
           RETURNING *`,
          [stockApres, produitId]
        );

        const { rows: mvtRows } = await client.query(
          `INSERT INTO stock_mouvements (
             produit_id, acteur_id, type_mouvement, quantite_delta,
             stock_avant, stock_apres, reference_type, reference_id, motif
           )
           VALUES ($1, $2, $3, $4, $5, $6, 'AJUSTEMENT_MANUEL', $1, $7)
           RETURNING *`,
          [produitId, acteurId, typeMouvement, quantiteDelta, stockAvant, stockApres, motif]
        );

        await client.query('COMMIT');
        const mvt = mvtRows[0];
        return {
          produit: {
            ...updatedProdRows[0],
            stock_disponible: Number(updatedProdRows[0].stock_disponible),
            prix_unitaire: Number(updatedProdRows[0].prix_unitaire),
            seuil_alerte: Number(updatedProdRows[0].seuil_alerte)
          },
          mouvement: {
            ...mvt,
            quantite_delta: Number(mvt.quantite_delta),
            stock_avant: Number(mvt.stock_avant),
            stock_apres: Number(mvt.stock_apres)
          }
        };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }
  };
}
