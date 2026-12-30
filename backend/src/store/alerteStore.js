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
      const params = [userId];

      if (!isAdmin) {
        if (region) {
          params.push(region);
          conditions.push(`(a.user_id = $1 OR (a.user_id IS NULL AND LOWER(a.region) = LOWER($${params.length})))`);
        } else {
          conditions.push('(a.user_id = $1 OR a.user_id IS NULL)');
        }
      }

      if (nonLues) {
        conditions.push('al.alerte_id IS NULL');
      }
      if (typeAlerte) {
        params.push(typeAlerte);
        conditions.push(`a.type_alerte = $${params.length}`);
      }
      if (severite) {
        params.push(severite);
        conditions.push(`a.severite = $${params.length}`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const { rows } = await pool.query(
        `SELECT a.*, (al.alerte_id IS NOT NULL) AS est_lue
         FROM alertes a
         LEFT JOIN alerte_lectures al
           ON al.alerte_id = a.id AND al.user_id = $1
         ${whereClause}
         ORDER BY CASE a.severite WHEN 'CRITIQUE' THEN 1 WHEN 'HAUTE' THEN 2 WHEN 'AVERTISSEMENT' THEN 3 ELSE 4 END, a.created_at DESC`,
        params
      );
      return rows.map(formatAlerte);
    },

    async findById(id, userId = null) {
      if (userId) {
        const { rows } = await pool.query(
          `SELECT a.*, (al.alerte_id IS NOT NULL) AS est_lue
           FROM alertes a
           LEFT JOIN alerte_lectures al
             ON al.alerte_id = a.id AND al.user_id = $2
           WHERE a.id = $1
           LIMIT 1`,
          [id, userId]
        );
        return formatAlerte(rows[0]);
      }
      const { rows } = await pool.query(
        'SELECT a.*, FALSE AS est_lue FROM alertes a WHERE a.id = $1 LIMIT 1',
        [id]
      );
      return formatAlerte(rows[0]);
    },

    async markAsRead(id, userId) {
      if (userId) {
        await pool.query(
          `INSERT INTO alerte_lectures (alerte_id, user_id)
           VALUES ($1, $2)
           ON CONFLICT (alerte_id, user_id) DO NOTHING`,
          [id, userId]
        );
      }
      return this.findById(id, userId);
    },

    async existsRecentSimilar({ typeAlerte, region, maladie = null, withinHours = 6 }) {
      const { rowCount } = await pool.query(
        `SELECT 1 FROM alertes
         WHERE type_alerte = $1
           AND LOWER(region) = LOWER($2)
           AND created_at >= NOW() - ($3::numeric * INTERVAL '1 hour')
           AND ($4::text IS NULL OR LOWER(metadata->>'maladie') = LOWER($4))
         LIMIT 1`,
        [typeAlerte, region, Number(withinHours), maladie]
      );
      return rowCount > 0;
    }
  };
}
