import { Router } from 'express';
import { requireRole } from '../middleware/rbacMiddleware.js';

export function createSignalementRouter({ signalementService, authMiddleware }) {
  const router = Router();

  router.post(
    '/',
    authMiddleware.requireAuth,
    requireRole('AGRICULTEUR', 'ADMIN'),
    async (req, res, next) => {
      try {
        const signalement = await signalementService.createSignalement(req.body, req.user, {
          ipAddress: req.ip
        });
        return res.status(201).json({ signalement });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.get('/', authMiddleware.requireAuth, async (req, res, next) => {
    try {
      const signalements = await signalementService.listSignalements(req.user);
      return res.status(200).json({ signalements });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id', authMiddleware.requireAuth, async (req, res, next) => {
    try {
      const signalement = await signalementService.getSignalementById(req.params.id, req.user);
      return res.status(200).json({ signalement });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
