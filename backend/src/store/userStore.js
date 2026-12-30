export function createUserStore(pool) {
  const USER_COLUMNS =
    'id, email, password_hash, telephone, telephone_verifie, pin_hash, failed_login_attempts, locked_until, nom, role, region, latitude, longitude, is_active, created_at, updated_at';
  const PUBLIC_COLUMNS =
    'id, email, telephone, telephone_verifie, nom, role, region, latitude, longitude, is_active, created_at, updated_at';

  return {
    async findByEmail(email) {
      if (!email) return null;
      const { rows } = await pool.query(
        `SELECT ${USER_COLUMNS} FROM users WHERE email IS NOT NULL AND lower(email) = lower($1) LIMIT 1`,
        [email]
      );
      return rows[0] || null;
    },

    async findByTelephone(telephone) {
      if (!telephone) return null;
      const { rows } = await pool.query(
        `SELECT ${USER_COLUMNS} FROM users WHERE telephone = $1 LIMIT 1`,
        [telephone]
      );
      return rows[0] || null;
    },

    async findById(id) {
      const { rows } = await pool.query(
        `SELECT ${USER_COLUMNS} FROM users WHERE id = $1 LIMIT 1`,
        [id]
      );
      return rows[0] || null;
    },

    async create({
      email = null,
      passwordHash = null,
      telephone = null,
      telephoneVerifie = false,
      pinHash = null,
      nom,
      role,
      region = null,
      latitude = null,
      longitude = null
    }) {
      const { rows } = await pool.query(
        `INSERT INTO users (email, password_hash, telephone, telephone_verifie, pin_hash, nom, role, region, latitude, longitude)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING ${USER_COLUMNS}`,
        [
          email ? email.toLowerCase() : null,
          passwordHash,
          telephone,
          Boolean(telephoneVerifie),
          pinHash,
          nom,
          role,
          region,
          latitude,
          longitude
        ]
      );
      return rows[0];
    },

    async recordFailedLogin(id, { maxAttempts = 5, lockMinutes = 15 } = {}) {
      const { rows } = await pool.query(
        `UPDATE users
         SET failed_login_attempts = failed_login_attempts + 1,
             locked_until = CASE
               WHEN failed_login_attempts + 1 >= $2 THEN NOW() + make_interval(mins => $3)
               ELSE locked_until
             END,
             updated_at = NOW()
         WHERE id = $1
         RETURNING ${USER_COLUMNS}`,
        [id, maxAttempts, lockMinutes]
      );
      return rows[0] || null;
    },

    async resetFailedLogins(id) {
      const { rows } = await pool.query(
        `UPDATE users
         SET failed_login_attempts = 0, locked_until = NULL, updated_at = NOW()
         WHERE id = $1
         RETURNING ${USER_COLUMNS}`,
        [id]
      );
      return rows[0] || null;
    },

    async createOtp({ telephone, purpose, otpHash, expiresAt }) {
      const { rows } = await pool.query(
        `INSERT INTO auth_otps (telephone, purpose, otp_hash, expires_at)
         VALUES ($1, $2, $3, $4)
         RETURNING id, telephone, purpose, otp_hash, attempts, expires_at, consumed_at, created_at`,
        [telephone, purpose, otpHash, expiresAt]
      );
      return rows[0];
    },

    async findLatestOtp({ telephone, purpose }) {
      const { rows } = await pool.query(
        `SELECT id, telephone, purpose, otp_hash, attempts, expires_at, consumed_at, created_at
         FROM auth_otps
         WHERE telephone = $1 AND purpose = $2 AND consumed_at IS NULL
         ORDER BY created_at DESC
         LIMIT 1`,
        [telephone, purpose]
      );
      return rows[0] || null;
    },

    async incrementOtpAttempts(id) {
      await pool.query('UPDATE auth_otps SET attempts = attempts + 1 WHERE id = $1', [id]);
    },

    async consumeOtp(id) {
      await pool.query('UPDATE auth_otps SET consumed_at = NOW() WHERE id = $1', [id]);
    },

    async listAll() {
      const { rows } = await pool.query(
        `SELECT ${PUBLIC_COLUMNS} FROM users ORDER BY created_at DESC`
      );
      return rows;
    },

    async updateRole(id, role) {
      const { rows } = await pool.query(
        `UPDATE users SET role = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING ${PUBLIC_COLUMNS}`,
        [role, id]
      );
      return rows[0] || null;
    },

    async updateStatus(id, isActive) {
      const { rows } = await pool.query(
        `UPDATE users SET is_active = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING ${PUBLIC_COLUMNS}`,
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
         RETURNING ${PUBLIC_COLUMNS}`,
        [nom, region, id]
      );
      return rows[0] || null;
    }
  };
}
