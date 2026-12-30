function mapPaiement(row) {
  if (!row) return null;
  return {
    ...row,
    montant: Number(row.montant)
  };
}

export function createPaiementStore(pool) {
  return {
    async create({
      commandeId,
      fournisseur,
      montant,
      referenceExterne = null,
      idempotencyKey,
      statut = 'INITIE',
      checkoutUrl = null
    }) {
      const { rows } = await pool.query(
        `INSERT INTO paiements_commandes (
           commande_id, fournisseur, montant, reference_externe, idempotency_key, statut, checkout_url
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [commandeId, fournisseur, montant, referenceExterne, idempotencyKey, statut, checkoutUrl]
      );
      return mapPaiement(rows[0]);
    },

    async findById(id) {
      const { rows } = await pool.query('SELECT * FROM paiements_commandes WHERE id = $1 LIMIT 1', [id]);
      return mapPaiement(rows[0]);
    },

    async findByIdempotencyKey(key) {
      const { rows } = await pool.query(
        'SELECT * FROM paiements_commandes WHERE idempotency_key = $1 LIMIT 1',
        [key]
      );
      return mapPaiement(rows[0]);
    },

    async findByReference(reference) {
      const { rows } = await pool.query(
        'SELECT * FROM paiements_commandes WHERE reference_externe = $1 LIMIT 1',
        [reference]
      );
      return mapPaiement(rows[0]);
    },

    async listByCommandeId(commandeId) {
      const { rows } = await pool.query(
        'SELECT * FROM paiements_commandes WHERE commande_id = $1 ORDER BY created_at DESC',
        [commandeId]
      );
      return rows.map(mapPaiement);
    },

    async markWebhookSuccessAtomic({ paiementId, webhookPayload = {} }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows: pRows } = await client.query(
          'SELECT * FROM paiements_commandes WHERE id = $1 FOR UPDATE',
          [paiementId]
        );
        const existing = pRows[0];
        if (!existing) {
          await client.query('ROLLBACK');
          return null;
        }
        if (existing.statut === 'SUCCES') {
          await client.query('COMMIT');
          return { paiement: mapPaiement(existing), alreadyPaid: true };
        }

        const { rows: updatedPRows } = await client.query(
          `UPDATE paiements_commandes
           SET statut = 'SUCCES',
               webhook_payload = $1::jsonb,
               paid_at = NOW()
           WHERE id = $2
           RETURNING *`,
          [JSON.stringify(webhookPayload || {}), paiementId]
        );

        await client.query(
          `UPDATE commandes
           SET statut_paiement = 'PAYE'
           WHERE id = $1`,
          [existing.commande_id]
        );

        await client.query('COMMIT');
        return { paiement: mapPaiement(updatedPRows[0]), alreadyPaid: false };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }
  };
}
