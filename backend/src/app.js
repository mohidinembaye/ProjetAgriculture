import express from 'express';
import cors from 'cors';
import { createAuthMiddleware } from './middleware/authMiddleware.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createAuthService } from './services/authService.js';
import { createImageService } from './services/imageService.js';
import { createSignalementService } from './services/signalementService.js';
import { createBoutiqueService } from './services/boutiqueService.js';
import { createStockService } from './services/stockService.js';
import { createCommandeService } from './services/commandeService.js';
import { createAdminService } from './services/adminService.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createImageRouter } from './routes/imageRoutes.js';
import { createSignalementRouter } from './routes/signalementRoutes.js';
import { createBoutiqueRouter } from './routes/boutiqueRoutes.js';
import { createStockRouter } from './routes/stockRoutes.js';
import { createCommandeRouter } from './routes/commandeRoutes.js';
import { createAdminRouter } from './routes/adminRoutes.js';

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
    imageMetaStore: stores.imageMetaStore,
    configStore: stores.configStore
  });

  const boutiqueService = createBoutiqueService({
    produitStore: stores.produitStore
  });

  const stockService = createStockService({
    produitStore: stores.produitStore,
    stockStore: stores.stockStore,
    auditStore: stores.auditStore
  });

  const commandeService = createCommandeService({
    commandeStore: stores.commandeStore,
    auditStore: stores.auditStore
  });

  const adminService = createAdminService({
    userStore: stores.userStore,
    auditStore: stores.auditStore,
    configStore: stores.configStore
  });

  app.use('/api/health', createHealthRouter({ dbHealthCheck, minioAdapter }));
  app.use('/api/auth', createAuthRouter({ authService, authMiddleware }));
  app.use('/api/images', createImageRouter({ imageService, authMiddleware }));
  app.use('/api/signalements', createSignalementRouter({ signalementService, authMiddleware }));
  app.use('/api/boutique', createBoutiqueRouter({ boutiqueService }));
  app.use('/api/stock', createStockRouter({ stockService, authMiddleware }));
  app.use('/api/commandes', createCommandeRouter({ commandeService, authMiddleware }));
  app.use('/api/admin', createAdminRouter({ adminService, authMiddleware }));

  // Endpoint public de configuration UI non-sensible (indique si mode démo actif)
  app.get('/api/config/public', (_req, res) => {
    res.json({ enableDemoSeed: Boolean(config.enableDemoSeed) });
  });

  app.use(errorHandler);
  return app;
}
