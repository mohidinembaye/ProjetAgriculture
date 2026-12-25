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
    }
  };
}
