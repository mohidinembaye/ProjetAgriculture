import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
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
import { createIaService } from './services/iaService.js';
import { createAlerteService } from './services/alerteService.js';
import { createZoneAlertScheduler } from './services/zoneAlertScheduler.js';
import { createMarcheService } from './services/marcheService.js';
import { createMeteoService } from './services/meteoService.js';
import { createPaiementService } from './services/paiementService.js';
import { createPaiementAgriService } from './services/paiementAgriService.js';
import { createWeatherAdapter } from './adapters/weatherAdapter.js';
import { createDiseaseDetector } from './ai/diseaseDetector.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createImageRouter } from './routes/imageRoutes.js';
import { createSignalementRouter } from './routes/signalementRoutes.js';
import { createBoutiqueRouter } from './routes/boutiqueRoutes.js';
import { createStockRouter } from './routes/stockRoutes.js';
import { createCommandeRouter } from './routes/commandeRoutes.js';
import { createAdminRouter } from './routes/adminRoutes.js';
import { createIaRouter } from './routes/iaRoutes.js';
import { createAlerteRouter } from './routes/alerteRoutes.js';
import { createMarcheRouter } from './routes/marcheRoutes.js';
import { createMeteoRouter } from './routes/meteoRoutes.js';
import { createPaiementRouter } from './routes/paiementRoutes.js';
import { createPaiementAgriRouter } from './routes/paiementAgriRoutes.js';

export function parseCorsOrigin(corsOrigin) {
  if (!corsOrigin || corsOrigin === '*') return '*';
  if (Array.isArray(corsOrigin)) {
    const list = corsOrigin.map((o) => String(o).trim()).filter(Boolean);
    return list.length > 0 ? list : '*';
  }
  const raw = String(corsOrigin).trim();
  if (!raw || raw === '*') return '*';
  if (raw.includes(',')) {
    const origins = raw
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
    return origins.length > 0 ? origins : '*';
  }
  return raw;
}

function createMemoryRateLimiter({ windowMs, maxRequests }) {
  const hits = new Map();
  return function rateLimiter(req, res, next) {
    if (process.env.NODE_ENV === 'test' || process.env.NODE_TEST_CONTEXT) {
      return next();
    }
    const now = Date.now();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    let entry = hits.get(key);
    if (!entry || now >= entry.resetAt) {
      if (hits.size >= 5000) {
        for (const [k, v] of hits) {
          if (now >= v.resetAt) hits.delete(k);
        }
      }
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.set('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: 'Trop de requêtes, veuillez réessayer plus tard',
        code: 'RATE_LIMITED'
      });
    }
    return next();
  };
}

export function createApp({
  config,
  stores,
  minioAdapter,
  dbHealthCheck,
  weatherAdapter = createWeatherAdapter(),
  diseaseDetector = createDiseaseDetector(),
  staticDir = null
}) {
  if (!config?.jwtSecret) {
    throw new Error('JWT_SECRET est obligatoire pour démarrer l\'application');
  }

  const app = express();
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('X-Frame-Options', 'DENY');
    res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(cors({ origin: parseCorsOrigin(config.corsOrigin) }));
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        if (req.originalUrl && req.originalUrl.startsWith('/api/paiements/webhook')) {
          req.rawBody = buf.toString('utf8');
        }
      }
    })
  );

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

  const paiementAgriService = stores.paiementAgriStore
    ? createPaiementAgriService({
        paiementAgriStore: stores.paiementAgriStore,
        configStore: stores.configStore,
        auditStore: stores.auditStore
      })
    : null;

  const signalementService = createSignalementService({
    signalementStore: stores.signalementStore,
    auditStore: stores.auditStore,
    imageMetaStore: stores.imageMetaStore,
    configStore: stores.configStore,
    paiementAgriService
  });

  const paiementService = stores.paiementStore
    ? createPaiementService({
        paiementStore: stores.paiementStore,
        commandeStore: stores.commandeStore,
        auditStore: stores.auditStore,
        config
      })
    : null;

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
    configStore: stores.configStore,
    commandeStore: stores.commandeStore,
    produitStore: stores.produitStore,
    paiementAgriStore: stores.paiementAgriStore || null
  });

  const alerteService = createAlerteService({
    alerteStore: stores.alerteStore,
    configStore: stores.configStore,
    weatherAdapter,
    iaStore: stores.iaStore,
    auditStore: stores.auditStore
  });

  const zoneAlertScheduler = createZoneAlertScheduler({
    alerteService
  });
  app.locals.zoneAlertScheduler = zoneAlertScheduler;

  const isTestEnv = process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT);
  const iaService = createIaService({
    iaStore: stores.iaStore,
    weatherAdapter,
    diseaseDetector,
    minioAdapter,
    imageMetaStore: stores.imageMetaStore,
    produitStore: stores.produitStore,
    auditStore: stores.auditStore,
    zoneAlertScheduler: isTestEnv ? null : zoneAlertScheduler
  });

  const marcheService = stores.marcheStore
    ? createMarcheService({
        marcheStore: stores.marcheStore,
        auditStore: stores.auditStore
      })
    : null;

  const meteoService = createMeteoService({
    weatherAdapter
  });

  const loginLimiter = createMemoryRateLimiter({ windowMs: 60 * 1000, maxRequests: 20 });
  const registerLimiter = createMemoryRateLimiter({ windowMs: 60 * 1000, maxRequests: 10 });
  const ttsLimiter = createMemoryRateLimiter({ windowMs: 60 * 1000, maxRequests: 30 });

  app.use('/api/health', createHealthRouter({ dbHealthCheck, minioAdapter }));
  app.use('/api/auth/login', loginLimiter);
  app.use('/api/auth/register', registerLimiter);
  app.use('/api/auth', createAuthRouter({ authService, authMiddleware }));
  app.use('/api/images', createImageRouter({ imageService, authMiddleware }));
  app.use('/api/signalements', createSignalementRouter({ signalementService, authMiddleware, auditStore: stores.auditStore }));
  app.use('/api/boutique', createBoutiqueRouter({ boutiqueService }));
  app.use('/api/stock', createStockRouter({ stockService, authMiddleware }));
  app.use('/api/commandes', createCommandeRouter({ commandeService, authMiddleware }));
  if (paiementService) {
    app.use('/api/paiements', createPaiementRouter({ paiementService, authMiddleware }));
  }
  if (paiementAgriService) {
    app.use('/api/paiements-agriculteurs', createPaiementAgriRouter({ paiementAgriService, authMiddleware }));
  }
  app.use('/api/admin', createAdminRouter({ adminService, authMiddleware, paiementAgriService }));
  app.use('/api/ia/tts', ttsLimiter);
  app.use('/api/ia', createIaRouter({ iaService, authMiddleware }));
  app.use('/api/alertes', createAlerteRouter({ alerteService, authMiddleware }));
  if (marcheService) {
    app.use('/api/marches', createMarcheRouter({ marcheService, authMiddleware }));
  }
  app.use('/api/meteo', createMeteoRouter({ meteoService }));

  // Endpoint public de configuration UI pour les environnements de démo explicitement activés via process.env
  app.get('/api/config/public', (_req, res) => {
    const isDemoActive = Boolean(config.enableDemoSeed && config.demoSeedPassword);
    res.json({
      enableDemoSeed: isDemoActive,
      ...(isDemoActive
        ? {
            demoPassword: config.demoSeedPassword,
            demoAccounts: [
              { role: 'CLIENT', label: 'Client', email: 'client@projetagricole.sn' },
              { role: 'AGRICULTEUR', label: 'Agriculteur', email: 'aminata@ferme.sn' },
              { role: 'AGENT_TERRAIN', label: 'Agent terrain', email: 'agent@projetagricole.sn' },
              { role: 'ADMIN', label: 'Admin', email: 'admin@projetagricole.sn' }
            ]
          }
        : {})
    });
  });

  if (staticDir && fs.existsSync(staticDir)) {
    app.use(express.static(staticDir));
    app.get(/^\/(?!api(?:\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
