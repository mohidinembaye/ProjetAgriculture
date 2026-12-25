import { AppError } from '../utils/errors.js';

export function createCommandeStore(pool) {
  return {
    async createCommandeAtomic({ clientId, items }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        // Tri déterministe des IDs pour éviter tout deadlock lors de commandes concurrentes
        const sortedItems = [...items].sort((a, b) => a.produitId.localeCompare(b.produitId));
        const productIds = sortedItems.map((i) => i.produitId);

        const { rows: prodRows } = await client.query(
          'SELECT * FROM produits_boutique WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
          [productIds]
        );
        const prodMap = new Map(prodRows.map((p) => [p.id, p]));

        let montantTotal = 0;
        const preparedLines = [];

        for (const item of sortedItems) {
          const prod = prodMap.get(item.produitId);
          if (!prod) {
            throw new AppError(404, `Produit introuvable: ${item.produitId}`, 'NOT_FOUND');
          }
          if (!prod.est_en_vente) {
            throw new AppError(409, `Le produit "${prod.titre}" n'est pas en vente`, 'PRODUCT_NOT_FOR_SALE');
          }
          const stockAvant = Number(prod.stock_disponible);
          if (stockAvant < item.quantite) {
            throw new AppError(
              409,
              `Stock insuffisant pour "${prod.titre}" (disponible: ${stockAvant}, demandé: ${item.quantite})`,
              'INSUFFICIENT_STOCK',
              { produit_id: prod.id, stock_disponible: stockAvant, quantite_demandee: item.quantite }
            );
          }

          const prixUnitaire = Number(prod.prix_unitaire);
          const sousTotal = Number((prixUnitaire * item.quantite).toFixed(2));
          const stockApres = Number((stockAvant - item.quantite).toFixed(2));
          montantTotal = Number((montantTotal + sousTotal).toFixed(2));

          preparedLines.push({
            produit: prod,
            quantite: item.quantite,
            prixUnitaire,
            sousTotal,
            stockAvant,
            stockApres
          });
        }

        const { rows: cmdRows } = await client.query(
          `INSERT INTO commandes (client_id, statut, montant_total)
           VALUES ($1, 'CONFIRMEE', $2)
           RETURNING *`,
          [clientId, montantTotal]
        );
        const commande = { ...cmdRows[0], montant_total: Number(cmdRows[0].montant_total) };

        const lignes = [];
        const mouvements = [];
        const alertesSeuilBas = [];

        for (const line of preparedLines) {
          await client.query(
            `UPDATE produits_boutique
             SET stock_disponible = $1, updated_at = NOW()
             WHERE id = $2`,
            [line.stockApres, line.produit.id]
          );

          const { rows: lRows } = await client.query(
            `INSERT INTO commande_lignes (commande_id, produit_id, quantite, prix_unitaire, sous_total)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [commande.id, line.produit.id, line.quantite, line.prixUnitaire, line.sousTotal]
          );
          lignes.push({
            ...lRows[0],
            quantite: Number(lRows[0].quantite),
            prix_unitaire: Number(lRows[0].prix_unitaire),
            sous_total: Number(lRows[0].sous_total)
          });

          const { rows: mRows } = await client.query(
            `INSERT INTO stock_mouvements (
               produit_id, acteur_id, type_mouvement, quantite_delta,
               stock_avant, stock_apres, reference_type, reference_id, motif
             )
             VALUES ($1, $2, 'SORTIE', $3, $4, $5, 'COMMANDE', $6, 'Commande client')
             RETURNING *`,
            [
              line.produit.id,
              clientId,
              -line.quantite,
              line.stockAvant,
              line.stockApres,
              commande.id
            ]
          );
          mouvements.push({
            ...mRows[0],
            quantite_delta: Number(mRows[0].quantite_delta),
            stock_avant: Number(mRows[0].stock_avant),
            stock_apres: Number(mRows[0].stock_apres)
          });

          const seuil = Number(line.produit.seuil_alerte);
          if (line.stockApres <= seuil) {
            alertesSeuilBas.push({
              produit_id: line.produit.id,
              titre: line.produit.titre,
              stock_disponible: line.stockApres,
              seuil_alerte: seuil
            });
          }
        }

        await client.query('COMMIT');
        return {
          commande,
          lignes,
          mouvements,
          alerte_seuil_bas: alertesSeuilBas.length > 0,
          alertes_seuil_bas: alertesSeuilBas
        };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async findById(id) {
      const { rows: cmdRows } = await pool.query('SELECT * FROM commandes WHERE id = $1 LIMIT 1', [id]);
      if (!cmdRows[0]) return null;

      const { rows: lineRows } = await pool.query(
        `SELECT cl.*, p.titre AS produit_titre, p.unite
         FROM commande_lignes cl
         JOIN produits_boutique p ON p.id = cl.produit_id
         WHERE cl.commande_id = $1`,
        [id]
      );
      return {
        ...cmdRows[0],
        montant_total: Number(cmdRows[0].montant_total),
        lignes: lineRows.map((l) => ({
          ...l,
          quantite: Number(l.quantite),
          prix_unitaire: Number(l.prix_unitaire),
          sous_total: Number(l.sous_total)
        }))
      };
    },

    async listAll() {
      const { rows } = await pool.query('SELECT * FROM commandes ORDER BY created_at DESC');
      return rows.map((c) => ({ ...c, montant_total: Number(c.montant_total) }));
    },

    async listByClientId(clientId) {
      const { rows } = await pool.query(
        'SELECT * FROM commandes WHERE client_id = $1 ORDER BY created_at DESC',
        [clientId]
      );
      return rows.map((c) => ({ ...c, montant_total: Number(c.montant_total) }));
    },

    async annulerCommandeAtomic({ commandeId, acteurId }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows: cmdRows } = await client.query(
          'SELECT * FROM commandes WHERE id = $1 FOR UPDATE',
          [commandeId]
        );
        const cmd = cmdRows[0];
        if (!cmd) {
          throw new AppError(404, 'Commande introuvable', 'NOT_FOUND');
        }
        if (cmd.statut === 'ANNULEE') {
          throw new AppError(409, 'Cette commande est déjà annulée', 'ALREADY_CANCELLED');
        }

        const { rows: lineRows } = await client.query(
          'SELECT * FROM commande_lignes WHERE commande_id = $1 ORDER BY produit_id',
          [commandeId]
        );

        const { rows: updatedCmdRows } = await client.query(
          "UPDATE commandes SET statut = 'ANNULEE' WHERE id = $1 RETURNING *",
          [commandeId]
        );

        const mouvements = [];
        for (const line of lineRows) {
          const { rows: prodRows } = await client.query(
            'SELECT * FROM produits_boutique WHERE id = $1 FOR UPDATE',
            [line.produit_id]
          );
          const prod = prodRows[0];
          const stockAvant = Number(prod.stock_disponible);
          const quantite = Number(line.quantite);
          const stockApres = Number((stockAvant + quantite).toFixed(2));

          await client.query(
            'UPDATE produits_boutique SET stock_disponible = $1, updated_at = NOW() WHERE id = $2',
            [stockApres, prod.id]
          );

          const { rows: mRows } = await client.query(
            `INSERT INTO stock_mouvements (
               produit_id, acteur_id, type_mouvement, quantite_delta,
               stock_avant, stock_apres, reference_type, reference_id, motif
             )
             VALUES ($1, $2, 'RETOUR', $3, $4, $5, 'ANNULATION_COMMANDE', $6, 'Annulation commande')
             RETURNING *`,
            [prod.id, acteurId, quantite, stockAvant, stockApres, commandeId]
          );
          mouvements.push({
            ...mRows[0],
            quantite_delta: Number(mRows[0].quantite_delta),
            stock_avant: Number(mRows[0].stock_avant),
            stock_apres: Number(mRows[0].stock_apres)
          });
        }

        await client.query('COMMIT');
        return {
          commande: { ...updatedCmdRows[0], montant_total: Number(updatedCmdRows[0].montant_total) },
          mouvements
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
