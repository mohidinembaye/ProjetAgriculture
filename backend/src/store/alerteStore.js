function formatAlerte(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_id: row.user_id,
    type_alerte: row.type_alerte,
    severite: row.severite,
    region: row.region,
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : null,
    rayon_km: row.rayon_km !== null && row.rayon_km !== undefined ? Number(row.rayon_km) : 20,
    titre: row.titre,
    message: row.message,
    metadata: row.metadata || {},
    est_lue: Boolean(row.est_lue),
    lue: Boolean(row.est_lue),
    created_at: row.created_at
  };
}

export function createAlerteStore(pool) {
  return {
    async create({
      userId = null,
      typeAlerte,
      severite,
      region,
      latitude = null,
      longitude = null,
      rayonKm = 20,
      titre,
      message,
      metadata = {}
    }) {
      const { rows } = await pool.query(
        `INSERT INTO alertes
         (user_id, type_alerte, severite, region, latitude, longitude, rayon_km, titre, message, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
         RETURNING *`,
        [userId, typeAlerte, severite, region, latitude, longitude, rayonKm, titre, message, JSON.stringify(metadata)]
      );
      return formatAlerte(rows[0]);
    },

    async listForUser({ userId, region = null, nonLues = false, typeAlerte = null, severite = null, isAdmin = false }) {
      const conditions = [];
      const params = [];

      if (!isAdmin) {
        params.push(userId);
        if (region) {
          params.push(region);
          conditions.push(`(user_id = $${params.length - 1} OR (user_id IS NULL AND LOWER(region) = LOWER($${params.length})))`);
        } else {
          conditions.push(`(user_id = $${params.length} OR user_id IS NULL)`);
        }
      }

      if (nonLues) {
        conditions.push('est_lue = FALSE');
      }
      if (typeAlerte) {
        params.push(typeAlerte);
        conditions.push(`type_alerte = $${params.length}`);
      }
      if (severite) {
        params.push(severite);
        conditions.push(`severite = $${params.length}`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const { rows } = await pool.query(
        `SELECT * FROM alertes ${whereClause}
         ORDER BY CASE severite WHEN 'CRITIQUE' THEN 1 WHEN 'HAUTE' THEN 2 WHEN 'AVERTISSEMENT' THEN 3 ELSE 4 END, created_at DESC`,
        params
      );
      return rows.map(formatAlerte);
    },

    async findById(id) {
      const { rows } = await pool.query('SELECT * FROM alertes WHERE id = $1 LIMIT 1', [id]);
      return formatAlerte(rows[0]);
    },

    async markAsRead(id) {
      const { rows } = await pool.query(
        'UPDATE alertes SET est_lue = TRUE WHERE id = $1 RETURNING *',
        [id]
      );
      return formatAlerte(rows[0]);
    }
  };
}
