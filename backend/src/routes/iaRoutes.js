import { Router } from 'express';
import { requireRole } from '../middleware/rbacMiddleware.js';

export function createIaRouter({ iaService, authMiddleware }) {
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

  return router;
}
