import { Router } from 'express';
import { requireRole } from '../middleware/rbacMiddleware.js';

export function createPaiementRouter({ paiementService, authMiddleware }) {
  const router = Router();

  router.post(
    '/commandes/:commandeId/initier',
    authMiddleware.requireAuth,
    requireRole('CLIENT'),
    async (req, res, next) => {
      try {
        const result = await paiementService.initierPaiement(req.params.commandeId, req.body, req.user, {
          ipAddress: req.ip,
          idempotencyKeyHeader: req.get('idempotency-key') || req.get('x-idempotency-key') || null
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post('/webhook/:provider', async (req, res, next) => {
    try {
      const signature = req.get('x-payment-signature') || '';
      const result = await paiementService.handleWebhook(req.params.provider, req.body, signature, {
        rawBody: req.rawBody ?? null,
        ipAddress: req.ip
      });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
