function mapPaiementAgri(row) {
  if (!row) return null;
  return {
    ...row,
    quantite_collectee: Number(row.quantite_collectee),
    prix_achat_unitaire: Number(row.prix_achat_unitaire),
    montant_brut: Number(row.montant_brut),
    taux_commission_pct: Number(row.taux_commission_pct),
    montant_commission: Number(row.montant_commission),
    montant_net_producteur: Number(row.montant_net_producteur)
  };
}

export function createPaiementAgriStore(pool) {
  return {
    async create({
      numeroRecu,
      signalementId,
      agriculteurId,
      agentCollecteurId,
      quantiteCollectee,
      unite,
      prixAchatUnitaire,
      montantBrut,
      tauxCommissionPct,
      montantCommission,
      montantNetProducteur
    }) {
      const { rows } = await pool.query(
        `INSERT INTO paiements_agriculteurs (
           numero_recu, signalement_id, agriculteur_id, agent_collecteur_id,
           quantite_collectee, unite, prix_achat_unitaire, montant_brut,
           taux_commission_pct, montant_commission, montant_net_producteur, statut
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'A_DECAISSER')
         ON CONFLICT (signalement_id) DO NOTHING
         RETURNING *`,
        [
          numeroRecu,
          signalementId,
          agriculteurId,
          agentCollecteurId,
          quantiteCollectee,
          unite,
          prixAchatUnitaire,
          montantBrut,
          tauxCommissionPct,
          montantCommission,
          montantNetProducteur
        ]
      );
      if (rows[0]) return mapPaiementAgri(rows[0]);
      const existing = await this.findBySignalementId(signalementId);
      return existing;
    },

    async findById(id) {
      const { rows } = await pool.query('SELECT * FROM paiements_agriculteurs WHERE id = $1 LIMIT 1', [id]);
      return mapPaiementAgri(rows[0]);
    },

    async findBySignalementId(signalementId) {
      const { rows } = await pool.query(
        'SELECT * FROM paiements_agriculteurs WHERE signalement_id = $1 LIMIT 1',
        [signalementId]
      );
      return mapPaiementAgri(rows[0]);
    },

    async nextSequenceNumber(year) {
      const prefix = `REC-${year}-`;
      const { rows } = await pool.query(
        'SELECT COUNT(*)::int AS count FROM paiements_agriculteurs WHERE numero_recu LIKE $1',
        [`${prefix}%`]
      );
      return (rows[0]?.count ?? 0) + 1;
    },

    async listByAgriculteurId(agriculteurId) {
      const { rows } = await pool.query(
        'SELECT * FROM paiements_agriculteurs WHERE agriculteur_id = $1 ORDER BY created_at DESC',
        [agriculteurId]
      );
      return rows.map(mapPaiementAgri);
    },

    async listByAgentCollecteurId(agentCollecteurId) {
      const { rows } = await pool.query(
        `SELECT pa.*, u.nom AS agriculteur_nom, u.email AS agriculteur_email, u.telephone AS agriculteur_telephone
         FROM paiements_agriculteurs pa
         JOIN users u ON u.id = pa.agriculteur_id
         WHERE pa.agent_collecteur_id = $1
         ORDER BY pa.created_at DESC`,
        [agentCollecteurId]
      );
      return rows.map(mapPaiementAgri);
    },

    async listAll() {
      const { rows } = await pool.query(
        `SELECT pa.*, u.nom AS agriculteur_nom, u.email AS agriculteur_email, u.telephone AS agriculteur_telephone
         FROM paiements_agriculteurs pa
         JOIN users u ON u.id = pa.agriculteur_id
         ORDER BY pa.created_at DESC`
      );
      return rows.map(mapPaiementAgri);
    },

    async markDisbursed(id, { modePaiement, referencePaiement, decaissePar }) {
      const { rows } = await pool.query(
        `UPDATE paiements_agriculteurs
         SET statut = 'DECAISSE',
             mode_paiement = $1,
             reference_paiement = $2,
             decaisse_par = $3,
             decaisse_at = NOW()
         WHERE id = $4 AND statut = 'A_DECAISSER'
         RETURNING *`,
        [modePaiement, referencePaiement, decaissePar, id]
      );
      return mapPaiementAgri(rows[0]);
    },

    async markPaid(id, { modePaiement = null, referencePaiement = null, notePaiement = null, payePar }) {
      const { rows } = await pool.query(
        `UPDATE paiements_agriculteurs
         SET statut = 'PAYE',
             mode_paiement = COALESCE($1, mode_paiement),
             reference_paiement = COALESCE($2, reference_paiement),
             note_paiement = $3,
             paye_par = $4,
             paid_at = NOW()
         WHERE id = $5 AND statut = 'DECAISSE'
         RETURNING *`,
        [modePaiement, referencePaiement, notePaiement, payePar, id]
      );
      return mapPaiementAgri(rows[0]);
    }
  };
}
