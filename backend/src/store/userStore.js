export function createUserStore(pool) {
  return {
    async findByEmail(email) {
      const { rows } = await pool.query(
        'SELECT id, email, password_hash, nom, role, region, latitude, longitude, is_active, created_at, updated_at FROM users WHERE lower(email) = lower($1) LIMIT 1',
        [email]
      );
      return rows[0] || null;
    },

    async findById(id) {
      const { rows } = await pool.query(
        'SELECT id, email, password_hash, nom, role, region, latitude, longitude, is_active, created_at, updated_at FROM users WHERE id = $1 LIMIT 1',
        [id]
      );
      return rows[0] || null;
    },

    async create({ email, passwordHash, nom, role, region = null, latitude = null, longitude = null }) {
      const { rows } = await pool.query(
        `INSERT INTO users (email, password_hash, nom, role, region, latitude, longitude)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, email, password_hash, nom, role, region, latitude, longitude, is_active, created_at, updated_at`,
        [email.toLowerCase(), passwordHash, nom, role, region, latitude, longitude]
      );
      return rows[0];
    },

    async listAll() {
      const { rows } = await pool.query(
        'SELECT id, email, nom, role, region, latitude, longitude, is_active, created_at, updated_at FROM users ORDER BY created_at DESC'
      );
      return rows;
    },

    async updateRole(id, role) {
      const { rows } = await pool.query(
        `UPDATE users SET role = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING id, email, nom, role, region, latitude, longitude, is_active, created_at, updated_at`,
        [role, id]
      );
      return rows[0] || null;
    },

    async updateStatus(id, isActive) {
      const { rows } = await pool.query(
        `UPDATE users SET is_active = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING id, email, nom, role, region, latitude, longitude, is_active, created_at, updated_at`,
        [Boolean(isActive), id]
      );
      return rows[0] || null;
    },

    async countActiveAdmins() {
      const { rows } = await pool.query(
        "SELECT COUNT(*)::int AS count FROM users WHERE role = 'ADMIN' AND is_active = TRUE"
      );
      return rows[0]?.count ?? 0;
    },

    async updateProfile(id, { nom, region }) {
      const { rows } = await pool.query(
        `UPDATE users SET nom = $1, region = $2, updated_at = NOW()
         WHERE id = $3
         RETURNING id, email, nom, role, region, latitude, longitude, is_active, created_at, updated_at`,
        [nom, region, id]
      );
      return rows[0] || null;
    }
  };
}
