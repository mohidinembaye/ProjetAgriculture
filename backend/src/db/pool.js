import pg from 'pg';

const { Pool } = pg;

export function createPool(connectionString) {
  if (!connectionString) {
    throw new Error('DATABASE_URL ou DB_URL est requis pour créer le pool PostgreSQL');
  }
  return new Pool({ connectionString });
}

export async function checkDbHealth(pool) {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}
