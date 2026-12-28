import { Router } from 'express';
import { requireRole } from '../middleware/rbacMiddleware.js';
import { createTtsService } from '../services/ttsService.js';

export function createIaRouter({ iaService, authMiddleware, ttsService = createTtsService() }) {
  const router = Router();

  router.post(
    '/rendements',
    authMiddleware.requireAuth,
    requireRole('AGRICULTEUR', 'ADMIN'),
    async (req, res, next) => {
      try {
        const prediction = await iaService.createYieldPrediction(req.body, req.user, {
          ipAddress: req.ip
        });
        return res.status(201).json({ prediction });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.get(
    '/rendements',
    authMiddleware.requireAuth,
    requireRole('AGRICULTEUR', 'ADMIN'),
    async (req, res, next) => {
      try {
        const predictions = await iaService.listYieldPredictions(req.user);
        return res.status(200).json({ predictions });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.get(
    '/rendements/:id',
    authMiddleware.requireAuth,
    requireRole('AGRICULTEUR', 'ADMIN'),
    async (req, res, next) => {
      try {
        const prediction = await iaService.getYieldPredictionById(req.params.id, req.user);
        return res.status(200).json({ prediction });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post(
    '/maladies',
    authMiddleware.requireAuth,
    requireRole('AGRICULTEUR', 'ADMIN'),
    async (req, res, next) => {
      try {
        const diagnostic = await iaService.createDiseaseDiagnostic(req.body, req.user, {
          ipAddress: req.ip
        });
        return res.status(201).json({ diagnostic });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.get(
    '/maladies',
    authMiddleware.requireAuth,
    requireRole('AGRICULTEUR', 'ADMIN'),
    async (req, res, next) => {
      try {
        const diagnostics = await iaService.listDiseaseDiagnostics(req.user);
        return res.status(200).json({ diagnostics });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.get(
    '/maladies/:id',
    authMiddleware.requireAuth,
    requireRole('AGRICULTEUR', 'ADMIN'),
    async (req, res, next) => {
      try {
        const diagnostic = await iaService.getDiseaseDiagnosticById(req.params.id, req.user);
        return res.status(200).json({ diagnostic });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post(
    '/prix',
    authMiddleware.requireAuth,
    requireRole('AGRICULTEUR', 'AGENT_TERRAIN', 'ADMIN'),
    async (req, res, next) => {
      try {
        const prevision = await iaService.forecastMarketPrice(req.body, req.user, {
          ipAddress: req.ip
        });
        return res.status(200).json({ prevision });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post(
    '/irrigation',
    authMiddleware.requireAuth,
    requireRole('AGRICULTEUR', 'ADMIN'),
    async (req, res, next) => {
      try {
        const plan = await iaService.computeIrrigationPlan(req.body, req.user, {
          ipAddress: req.ip
        });
        return res.status(200).json({ plan });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.get(
    '/irrigation',
    authMiddleware.requireAuth,
    requireRole('AGRICULTEUR', 'ADMIN'),
    async (req, res, next) => {
      try {
        const plans = await iaService.listIrrigationPlans(req.user);
        return res.status(200).json({ plans });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post(
    '/assistant-wolof',
    authMiddleware.optionalAuth,
    async (req, res, next) => {
      try {
        const response = await iaService.askWolofAssistant(req.body, req.user);
        return res.status(200).json(response);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post(
    '/tts',
    authMiddleware.optionalAuth,
    async (req, res, next) => {
      try {
        const { text, lang, voice } = req.body || {};
        const result = await ttsService.synthesize({ text, lang, voice });
        res.setHeader('Content-Type', result.contentType);
        res.setHeader('X-TTS-Engine', result.engine || 'unknown');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.status(200).send(result.buffer);
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
