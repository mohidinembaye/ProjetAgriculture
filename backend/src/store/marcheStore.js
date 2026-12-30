function formatReleve(row) {
  if (!row) return null;
  const dateStr =
    row.date_releve instanceof Date
      ? row.date_releve.toISOString().slice(0, 10)
      : String(row.date_releve).slice(0, 10);
  return {
    id: row.id,
    culture: row.culture,
    marche: row.marche,
    region: row.region,
    prix_kg: Number(row.prix_kg),
    date_releve: dateStr,
    agent_id: row.agent_id ?? null,
    commentaire: row.commentaire ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at ?? row.created_at
  };
}

export function createMarcheStore(pool) {
  return {
    async upsertReleve({
      culture,
      marche,
      region,
      prixKg,
      dateReleve,
      agentId = null,
      commentaire = null
    }) {
      const { rows } = await pool.query(
        `INSERT INTO historique_prix (culture, marche, region, prix_kg, date_releve, agent_id, commentaire, updated_at)
         VALUES ($1, $2, $3, $4, $5::date, $6, $7, NOW())
         ON CONFLICT (culture, marche, date_releve)
         DO UPDATE SET
           region = EXCLUDED.region,
           prix_kg = EXCLUDED.prix_kg,
           agent_id = EXCLUDED.agent_id,
           commentaire = EXCLUDED.commentaire,
           updated_at = NOW()
         RETURNING *`,
        [culture, marche, region, Number(prixKg), dateReleve, agentId, commentaire]
      );
      return formatReleve(rows[0]);
    },

    async listReleves({ culture = null, region = null, marche = null, limit = 100 } = {}) {
      const conditions = [];
      const params = [];

      if (culture) {
        params.push(culture);
        conditions.push(`UPPER(culture) = UPPER($${params.length})`);
      }
      if (region) {
        params.push(region);
        conditions.push(`LOWER(region) = LOWER($${params.length})`);
      }
      if (marche) {
        params.push(marche);
        conditions.push(`LOWER(marche) = LOWER($${params.length})`);
      }

      const maxLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
      params.push(maxLimit);

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const { rows } = await pool.query(
        `SELECT * FROM historique_prix ${whereClause}
         ORDER BY date_releve DESC, updated_at DESC
         LIMIT $${params.length}`,
        params
      );
      return rows.map(formatReleve);
    }
  };
}
