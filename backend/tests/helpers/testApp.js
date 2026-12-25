import { createApp } from '../../src/app.js';
import { createMemoryStores } from '../../src/store/memoryStores.js';
import { createMockMinioAdapter } from '../../src/adapters/minioAdapter.js';

export const TEST_CONFIG = {
  port: 0,
  nodeEnv: 'test',
  jwtSecret: 'test-jwt-secret-must-be-long-enough-32-chars',
  jwtExpiresInSeconds: 3600,
  dbUrl: 'postgres://localhost:5432/test',
  minio: {
    endPoint: 'localhost',
    port: 9000,
    useSSL: false,
    accessKey: 'test',
    secretKey: 'test',
    bucketProduits: 'produits',
    bucketDiagnostics: 'diagnostics',
    bucketSignalements: 'signalements'
  },
  enableDemoSeed: false,
  corsOrigin: '*'
};

export async function createTestServer(overrides = {}) {
  const stores = overrides.stores || createMemoryStores();
  const minioAdapter = overrides.minioAdapter || createMockMinioAdapter();
  const dbHealthCheck = overrides.dbHealthCheck || (async () => true);

  const app = createApp({
    config: { ...TEST_CONFIG, ...(overrides.config || {}) },
    stores,
    minioAdapter,
    dbHealthCheck,
    ...(overrides.weatherAdapter ? { weatherAdapter: overrides.weatherAdapter } : {}),
    ...(overrides.diseaseDetector ? { diseaseDetector: overrides.diseaseDetector } : {})
  });

  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    app,
    server,
    baseUrl,
    stores,
    minioAdapter,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      })
  };
}

export async function registerAndLogin(baseUrl, { email, password = 'Password@2026!', nom = 'Test User', role = 'AGRICULTEUR' }) {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, nom, role })
  });
  const data = await res.json();
  return { status: res.status, ...data };
}
