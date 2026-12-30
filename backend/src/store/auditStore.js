export function createAuditStore(pool) {
  return {
    async record({ acteurId = null, acteurRole = null, action, entiteType, entiteId = null, resultat, ipAddress = null, details = {} }) {
      const { rows } = await pool.query(
        `INSERT INTO audit_logs (acteur_id, acteur_role, action, entite_type, entite_id, resultat, ip_address, details)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [acteurId, acteurRole, action, entiteType, entiteId, resultat, ipAddress, JSON.stringify(details)]
      );
      return rows[0];
    },

    async list() {
      const { rows } = await pool.query('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 200');
      return rows;
    },

    async listByActor(acteurId, limit = 200) {
      const maxLimit = Math.min(Math.max(Number(limit) || 200, 1), 1000);
      const { rows } = await pool.query(
        'SELECT * FROM audit_logs WHERE acteur_id = $1 ORDER BY created_at DESC LIMIT $2',
        [acteurId, maxLimit]
      );
      return rows;
    }
  };
}
