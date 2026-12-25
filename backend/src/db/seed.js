import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config/env.js';
import { createPool } from './pool.js';
import { createUserStore } from '../store/userStore.js';
import { hashPassword } from '../services/authService.js';

export async function runSeed(userStore, env = process.env) {
  if (env.ENABLE_DEMO_SEED !== 'true') {
    return { seeded: false, reason: 'ENABLE_DEMO_SEED is not true' };
  }
  const demoPassword = env.DEMO_SEED_PASSWORD;
  if (!demoPassword) {
    throw new Error('DEMO_SEED_PASSWORD est requis lorsque ENABLE_DEMO_SEED=true');
  }

  const demoUsers = [
    { email: 'admin@projetagricole.sn', nom: 'Admin Plateforme', role: 'ADMIN', region: 'Dakar' },
    { email: 'agent@projetagricole.sn', nom: 'Moussa Agent', role: 'AGENT_TERRAIN', region: 'Thiès' },
    { email: 'aminata@ferme.sn', nom: 'Aminata Diop', role: 'AGRICULTEUR', region: 'Thiès' }
  ];

  let created = 0;
  for (const u of demoUsers) {
    const existing = await userStore.findByEmail(u.email);
    if (!existing) {
      const passwordHash = await hashPassword(demoPassword);
      await userStore.create({ ...u, passwordHash });
      created += 1;
    }
  }
  return { seeded: true, created };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const config = loadConfig();
  const pool = createPool(config.dbUrl);
  try {
    const userStore = createUserStore(pool);
    const result = await runSeed(userStore);
    console.log('Seed résultat:', result);
  } finally {
    await pool.end();
  }
}
