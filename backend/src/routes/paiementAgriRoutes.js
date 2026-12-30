import { Router } from 'express';
import { requireRole } from '../middleware/rbacMiddleware.js';

export function createPaiementAgriRouter({ paiementAgriService, authMiddleware }) {
  const router = Router();

  router.use(authMiddleware.requireAuth);

  router.get('/mes-paiements', requireRole('AGRICULTEUR'), async (req, res, next) => {
    try {
      const paiements = await paiementAgriService.listMesPaiements(req.user);
      return res.status(200).json({ paiements });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/', requireRole('AGENT_TERRAIN', 'ADMIN'), async (req, res, next) => {
    try {
      const paiements = await paiementAgriService.listForAgentOrAdmin(req.user);
      return res.status(200).json({ paiements });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id/payer', requireRole('AGENT_TERRAIN'), async (req, res, next) => {
    try {
      const paiement = await paiementAgriService.marquerPaye(req.params.id, req.body, req.user, {
        ipAddress: req.ip
      });
      return res.status(200).json({ paiement });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id', requireRole('AGRICULTEUR', 'AGENT_TERRAIN', 'ADMIN'), async (req, res, next) => {
    try {
      const paiement = await paiementAgriService.getById(req.params.id, req.user);
      return res.status(200).json({ paiement });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
