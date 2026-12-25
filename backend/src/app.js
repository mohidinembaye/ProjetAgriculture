import express from 'express';
import cors from 'cors';
import { createAuthMiddleware } from './middleware/authMiddleware.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createAuthService } from './services/authService.js';
import { createImageService } from './services/imageService.js';
import { createSignalementService } from './services/signalementService.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createImageRouter } from './routes/imageRoutes.js';
import { createSignalementRouter } from './routes/signalementRoutes.js';

export function createApp({ config, stores, minioAdapter, dbHealthCheck }) {
  if (!config?.jwtSecret) {
    throw new Error('JWT_SECRET est obligatoire pour démarrer l\'application');
  }

  const app = express();
  app.use(cors({ origin: config.corsOrigin || '*' }));
  app.use(express.json({ limit: '1mb' }));

  const authMiddleware = createAuthMiddleware({
    config,
    userStore: stores.userStore
  });

  const authService = createAuthService({
    userStore: stores.userStore,
    auditStore: stores.auditStore,
    config
  });

  const imageService = createImageService({
    minioAdapter,
    imageMetaStore: stores.imageMetaStore
  });

  const signalementService = createSignalementService({
    signalementStore: stores.signalementStore,
    auditStore: stores.auditStore,
    imageMetaStore: stores.imageMetaStore
  });

  app.use('/api/health', createHealthRouter({ dbHealthCheck, minioAdapter }));
  app.use('/api/auth', createAuthRouter({ authService, authMiddleware }));
  app.use('/api/images', createImageRouter({ imageService, authMiddleware }));
  app.use('/api/signalements', createSignalementRouter({ signalementService, authMiddleware }));

  // Endpoint public de configuration UI non-sensible (indique si mode démo actif)
  app.get('/api/config/public', (_req, res) => {
    res.json({ enableDemoSeed: Boolean(config.enableDemoSeed) });
  });

  app.use(errorHandler);
  return app;
}
