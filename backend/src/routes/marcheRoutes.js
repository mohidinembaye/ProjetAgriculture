import { Router } from 'express';
import { requireRole } from '../middleware/rbacMiddleware.js';

export function createMarcheRouter({ marcheService, authMiddleware }) {
  const router = Router();

  router.get('/releves', async (req, res, next) => {
    try {
      const releves = await marcheService.listReleves(req.query);
      return res.status(200).json({ releves });
    } catch (err) {
      return next(err);
    }
  });

  router.post(
    '/releves',
    authMiddleware.requireAuth,
    requireRole('AGENT_TERRAIN', 'ADMIN'),
    async (req, res, next) => {
      try {
        const releve = await marcheService.createOrUpdateReleve(req.body, req.user, {
          ipAddress: req.ip
        });
        return res.status(201).json({ releve });
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
