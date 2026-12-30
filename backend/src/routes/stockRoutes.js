import { Router } from 'express';
import { requireRole } from '../middleware/rbacMiddleware.js';
import { AppError } from '../utils/errors.js';

export function createStockRouter({ stockService, authMiddleware }) {
  const router = Router();

  // 405 Method Not Allowed sur ressource immuable (évalué en premier)
  const methodNotAllowed = (_req, _res, next) =>
    next(new AppError(405, 'Registre stock immuable : modification ou suppression interdite', 'METHOD_NOT_ALLOWED'));

  router.delete('/mouvements/:id', methodNotAllowed);
  router.put('/mouvements/:id', methodNotAllowed);
  router.patch('/mouvements/:id', methodNotAllowed);

  router.get(
    '/',
    authMiddleware.requireAuth,
    requireRole('AGENT_TERRAIN', 'ADMIN'),
    async (_req, res, next) => {
      try {
        const produits = await stockService.listStock();
        return res.status(200).json({ produits });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.get(
    '/mouvements',
    authMiddleware.requireAuth,
    requireRole('AGENT_TERRAIN', 'ADMIN'),
    async (req, res, next) => {
      try {
        const produitId = req.query?.produit_id || null;
        const mouvements =
          req.user.role === 'AGENT_TERRAIN'
            ? await stockService.listMouvementsByActor(req.user.id, 200, produitId)
            : await stockService.listMouvements(produitId);
        return res.status(200).json({ mouvements });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.get(
    '/alertes-seuil',
    authMiddleware.requireAuth,
    requireRole('AGENT_TERRAIN', 'ADMIN'),
    async (_req, res, next) => {
      try {
        const produits = await stockService.listAlertesSeuil();
        return res.status(200).json({ produits });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post(
    '/ajustements',
    authMiddleware.requireAuth,
    requireRole('AGENT_TERRAIN', 'ADMIN'),
    async (req, res, next) => {
      try {
        const result = await stockService.createAjustement(req.body, req.user, {
          ipAddress: req.ip
        });
        return res.status(201).json(result);
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
