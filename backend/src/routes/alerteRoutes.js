import { Router } from 'express';
import { requireRole } from '../middleware/rbacMiddleware.js';

export function createAlerteRouter({ alerteService, authMiddleware }) {
  const router = Router();

  router.get('/', authMiddleware.requireAuth, async (req, res, next) => {
    try {
      const alertes = await alerteService.listAlertes(req.user, req.query);
      return res.status(200).json({ alertes });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id/lire', authMiddleware.requireAuth, async (req, res, next) => {
    try {
      const alerte = await alerteService.markAsRead(req.params.id, req.user, {
        ipAddress: req.ip
      });
      return res.status(200).json({ alerte });
    } catch (err) {
      return next(err);
    }
  });

  router.post(
    '/',
    authMiddleware.requireAuth,
    requireRole('AGRICULTEUR', 'AGENT_TERRAIN', 'ADMIN'),
    async (req, res, next) => {
      try {
        const alerte = await alerteService.createAlerte(req.body, req.user, {
          ipAddress: req.ip
        });
        return res.status(201).json({ alerte });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post(
    '/evaluer',
    authMiddleware.requireAuth,
    requireRole('AGENT_TERRAIN', 'ADMIN'),
    async (req, res, next) => {
      try {
        const alertesGenerees = await alerteService.evaluateZone(req.body, req.user, {
          ipAddress: req.ip
        });
        return res.status(200).json({ alertes_generees: alertesGenerees });
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
