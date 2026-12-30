import { AppError } from '../utils/errors.js';

export const ALLOWED_STATUT_TRANSITIONS = {
  CONFIRMEE: ['EN_PREPARATION'],
  EN_PREPARATION: ['EXPEDIEE'],
  EXPEDIEE: ['LIVREE'],
  LIVREE: ['RECEPTION_CONFIRMEE'],
  RECEPTION_CONFIRMEE: [],
  ANNULEE: []
};

export const NON_CANCELLABLE_STATUTS = new Set(['EXPEDIEE', 'LIVREE', 'RECEPTION_CONFIRMEE']);

function mapLine(l) {
  return {
    ...l,
    quantite: Number(l.quantite),
    prix_unitaire: Number(l.prix_unitaire),
    sous_total: Number(l.sous_total)
  };
}

function mapCommande(row, lignes = []) {
  return {
    ...row,
    montant_total: Number(row.montant_total),
    lignes
  };
}

export function createCommandeStore(pool) {
  async function attachLignes(cmdRows) {
    if (cmdRows.length === 0) return [];
    const ids = cmdRows.map((c) => c.id);
    const { rows: lineRows } = await pool.query(
      `SELECT cl.*, p.titre AS produit_titre, p.unite
       FROM commande_lignes cl
       JOIN produits_boutique p ON p.id = cl.produit_id
       WHERE cl.commande_id = ANY($1::uuid[])
       ORDER BY cl.commande_id, cl.produit_id`,
      [ids]
    );
    const byCmd = new Map();
    for (const l of lineRows) {
      if (!byCmd.has(l.commande_id)) byCmd.set(l.commande_id, []);
      byCmd.get(l.commande_id).push(mapLine(l));
    }
    return cmdRows.map((c) => mapCommande(c, byCmd.get(c.id) || []));
  }

  return {
    async createCommandeAtomic({
      clientId,
      items,
      destinataireNom = null,
      telephone = null,
      region = null,
      adresseLivraison = null,
      modePaiement = 'LIVRAISON',
      statutPaiement = 'A_LA_LIVRAISON'
    }) {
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
          `INSERT INTO commandes (
             client_id, statut, montant_total,
             destinataire_nom, telephone, region, adresse_livraison,
             mode_paiement, statut_paiement
           )
           VALUES ($1, 'CONFIRMEE', $2, $3, $4, $5, $6, $7, $8)
           RETURNING *`,
          [
            clientId,
            montantTotal,
            destinataireNom,
            telephone,
            region,
            adresseLivraison,
            modePaiement,
            statutPaiement
          ]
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
            ...mapLine(lRows[0]),
            produit_titre: line.produit.titre,
            unite: line.produit.unite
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
      const { rows: cmdRows } = await pool.query(
        `SELECT c.*, u.nom AS client_nom, u.email AS client_email
         FROM commandes c
         JOIN users u ON u.id = c.client_id
         WHERE c.id = $1
         LIMIT 1`,
        [id]
      );
      if (!cmdRows[0]) return null;

      const withLignes = await attachLignes(cmdRows);
      return withLignes[0];
    },

    async listAll() {
      const { rows } = await pool.query(
        `SELECT c.*, u.nom AS client_nom, u.email AS client_email
         FROM commandes c
         JOIN users u ON u.id = c.client_id
         ORDER BY c.created_at DESC`
      );
      return attachLignes(rows);
    },

    async listByClientId(clientId) {
      const { rows } = await pool.query(
        'SELECT * FROM commandes WHERE client_id = $1 ORDER BY created_at DESC',
        [clientId]
      );
      return attachLignes(rows);
    },

    async updateStatutAtomic({ commandeId, nouveauStatut, acteurId }) {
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

        const allowedNext = ALLOWED_STATUT_TRANSITIONS[cmd.statut] || [];
        if (!allowedNext.includes(nouveauStatut)) {
          throw new AppError(
            409,
            `Transition de statut invalide : ${cmd.statut} -> ${nouveauStatut}`,
            'INVALID_TRANSITION'
          );
        }

        const sets = ['statut = $1'];
        const params = [nouveauStatut];

        if (nouveauStatut === 'EN_PREPARATION') {
          sets.push('prepared_at = NOW()');
        } else if (nouveauStatut === 'EXPEDIEE') {
          params.push(acteurId);
          sets.push(`livreur_id = COALESCE(livreur_id, $${params.length})`);
          sets.push('shipped_at = NOW()');
        } else if (nouveauStatut === 'LIVREE') {
          params.push(acteurId);
          sets.push(`livreur_id = COALESCE(livreur_id, $${params.length})`);
          sets.push('delivered_at = NOW()');
          sets.push("statut_paiement = 'PAYE'");
        } else if (nouveauStatut === 'RECEPTION_CONFIRMEE') {
          sets.push('received_at = NOW()');
          sets.push("statut_paiement = 'PAYE'");
        }

        params.push(commandeId);
        const { rows: updatedRows } = await client.query(
          `UPDATE commandes SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
          params
        );

        await client.query('COMMIT');
        const { rows: lineRows } = await pool.query(
          `SELECT cl.*, p.titre AS produit_titre, p.unite
           FROM commande_lignes cl
           JOIN produits_boutique p ON p.id = cl.produit_id
           WHERE cl.commande_id = $1`,
          [commandeId]
        );
        return mapCommande(updatedRows[0], lineRows.map(mapLine));
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async annulerCommandeAtomic({ commandeId, acteurId, motifAnnulation = null }) {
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
        if (NON_CANCELLABLE_STATUTS.has(cmd.statut)) {
          throw new AppError(
            409,
            `Impossible d'annuler une commande au statut ${cmd.statut}`,
            'INVALID_TRANSITION'
          );
        }

        const { rows: lineRows } = await client.query(
          'SELECT * FROM commande_lignes WHERE commande_id = $1 ORDER BY produit_id',
          [commandeId]
        );

        const nextStatutPaiement = cmd.statut_paiement === 'PAYE' ? 'REMBOURSE' : cmd.statut_paiement;
        const { rows: updatedCmdRows } = await client.query(
          `UPDATE commandes
           SET statut = 'ANNULEE',
               statut_paiement = $1,
               motif_annulation = $2
           WHERE id = $3
           RETURNING *`,
          [nextStatutPaiement, motifAnnulation, commandeId]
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
