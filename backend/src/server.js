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
  alerteStore: createAlerteStore(pool)
};

const app = createApp({
  config,
  stores,
  minioAdapter,
  dbHealthCheck: () => checkDbHealth(pool),
  staticDir: frontendDistDir
});

app.listen(config.port, () => {
  console.log(`ProjetAgricole API démarrée sur le port ${config.port}`);
});
