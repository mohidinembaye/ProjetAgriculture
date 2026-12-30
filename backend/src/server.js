import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config/env.js';
import { createPool, checkDbHealth } from './db/pool.js';
import { createMinioAdapter, createMockMinioAdapter } from './adapters/minioAdapter.js';
import { createUserStore } from './store/userStore.js';
import { createSignalementStore } from './store/signalementStore.js';
import { createAuditStore } from './store/auditStore.js';
import { createImageMetaStore } from './store/imageMetaStore.js';
import { createProduitStore } from './store/produitStore.js';
import { createStockStore } from './store/stockStore.js';
import { createCommandeStore } from './store/commandeStore.js';
import { createConfigStore } from './store/configStore.js';
import { createIaStore } from './store/iaStore.js';
import { createAlerteStore } from './store/alerteStore.js';
import { createMarcheStore } from './store/marcheStore.js';
import { createPaiementStore } from './store/paiementStore.js';
import { createPaiementAgriStore } from './store/paiementAgriStore.js';
import { createApp } from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDistDir = path.resolve(__dirname, '../../frontend/dist');

const config = loadConfig();
const pool = createPool(config.dbUrl);
const minioEnabled =
  process.env.MINIO_ENABLED !== 'false' &&
  Boolean(config.minio.accessKey && config.minio.secretKey);
const minioAdapter = minioEnabled
  ? await createMinioAdapter(config.minio)
  : createMockMinioAdapter();
if (!minioEnabled) {
  console.warn('MinIO désactivé ou non configuré : adaptateur stockage mémoire actif.');
}

const stores = {
  userStore: createUserStore(pool),
  signalementStore: createSignalementStore(pool),
  auditStore: createAuditStore(pool),
  imageMetaStore: createImageMetaStore(pool),
  produitStore: createProduitStore(pool),
  stockStore: createStockStore(pool),
  commandeStore: createCommandeStore(pool),
  configStore: createConfigStore(pool),
  iaStore: createIaStore(pool),
  alerteStore: createAlerteStore(pool),
  marcheStore: createMarcheStore(pool),
  paiementStore: createPaiementStore(pool),
  paiementAgriStore: createPaiementAgriStore(pool)
};

const app = createApp({
  config,
  stores,
  minioAdapter,
  dbHealthCheck: () => checkDbHealth(pool),
  staticDir: frontendDistDir
});

const server = app.listen(config.port, () => {
  console.log(`ProjetAgricole API démarrée sur le port ${config.port}`);
  if (process.env.NODE_ENV !== 'test' && !process.env.NODE_TEST_CONTEXT) {
    app.locals.zoneAlertScheduler?.start();
  }
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Signal ${signal} reçu, arrêt gracieux du serveur...`);
  app.locals.zoneAlertScheduler?.stop();
  const forceTimer = setTimeout(() => {
    console.error('Arrêt forcé après expiration du délai.');
    process.exit(1);
  }, 10000);
  forceTimer.unref();

  server.close(async (err) => {
    if (err) {
      console.error('Erreur lors de la fermeture HTTP:', err.message);
    }
    try {
      await pool.end();
      console.log('Pool PostgreSQL fermé.');
    } catch (poolErr) {
      console.error('Erreur lors de la fermeture du pool PostgreSQL:', poolErr.message);
    }
    clearTimeout(forceTimer);
    process.exit(err ? 1 : 0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
