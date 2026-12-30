export function loadConfig(env = process.env) {
  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret || String(jwtSecret).trim() === '') {
    throw new Error('Configuration fatale : JWT_SECRET est obligatoire dans process.env');
  }

  return {
    port: Number(env.PORT || 3000),
    nodeEnv: env.NODE_ENV || 'development',
    jwtSecret: String(jwtSecret),
    jwtExpiresInSeconds: Number(env.JWT_EXPIRES_IN_SECONDS || 86400),
    dbUrl: env.DATABASE_URL || env.DB_URL || '',
    minio: {
      endPoint: env.MINIO_ENDPOINT || 'localhost',
      port: Number(env.MINIO_PORT || 9000),
      useSSL: env.MINIO_USE_SSL === 'true',
      accessKey: env.MINIO_ACCESS_KEY || '',
      secretKey: env.MINIO_SECRET_KEY || '',
      bucketProduits: env.MINIO_BUCKET_PRODUITS || 'produits',
      bucketDiagnostics: env.MINIO_BUCKET_DIAGNOSTICS || 'diagnostics',
      bucketSignalements: env.MINIO_BUCKET_SIGNALEMENTS || 'signalements'
    },
    enableDemoSeed: env.ENABLE_DEMO_SEED === 'true',
    demoSeedPassword: String(env.DEMO_SEED_PASSWORD || ''),
    corsOrigin: env.CORS_ORIGIN || '*'
  };
}
