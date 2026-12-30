import pg from 'pg';

const { Pool } = pg;

export function shouldUseSsl(connectionString, env = process.env) {
  if (env.DB_SSL === 'false') return false;
  if (env.DB_SSL === 'true' || env.PGSSLMODE === 'require') return true;
  const cs = String(connectionString || '').toLowerCase();
  return cs.includes('supabase.co') || cs.includes('supabase.com') || cs.includes('sslmode=require');
}

export function createPool(connectionString) {
  if (!connectionString) {
    throw new Error('DATABASE_URL ou DB_URL est requis pour créer le pool PostgreSQL');
  }
  const useSsl = shouldUseSsl(connectionString);
  const pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {})
  });
  pool.on('error', (err) => {
    console.error('[PG POOL ERROR]', err.message);
  });
  return pool;
}

export async function checkDbHealth(pool) {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}
