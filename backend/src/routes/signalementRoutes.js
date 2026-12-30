import { Router } from 'express';
import { requireRole } from '../middleware/rbacMiddleware.js';
import { parsePagination, applyPagination } from '../utils/pagination.js';

export function createSignalementRouter({ signalementService, authMiddleware, auditStore = null }) {
  const router = Router();

  router.get(
    '/audit/mes-collectes',
    authMiddleware.requireAuth,
    requireRole('AGENT_TERRAIN'),
    async (req, res, next) => {
      try {
        const mine = auditStore
          ? typeof auditStore.listByActor === 'function'
            ? await auditStore.listByActor(req.user.id, 200)
            : (await auditStore.list()).filter((a) => a.acteur_id === req.user.id)
          : [];
        return res.status(200).json({ audits: mine });
      } catch (err) {
        return next(err);
      }
    }
  );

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
      const allSignalements = await signalementService.listSignalements(req.user);
      const pagination = parsePagination(req.query);
      if (!pagination) {
        return res.status(200).json({ signalements: allSignalements });
      }
      const signalements = applyPagination(allSignalements, pagination);
      return res.status(200).json({
        signalements,
        pagination: { ...pagination, total: allSignalements.length }
      });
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

  router.patch(
    '/:id',
    authMiddleware.requireAuth,
    requireRole('AGRICULTEUR', 'ADMIN'),
    async (req, res, next) => {
      try {
        const signalement = await signalementService.updateSignalement(req.params.id, req.body, req.user, {
          ipAddress: req.ip
        });
        return res.status(200).json({ signalement });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.patch(
    '/:id/assigner',
    authMiddleware.requireAuth,
    requireRole('AGENT_TERRAIN'),
    async (req, res, next) => {
      try {
        const signalement = await signalementService.assignerSignalement(req.params.id, req.user, {
          ipAddress: req.ip
        });
        return res.status(200).json({ signalement });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.patch(
    '/:id/collecter',
    authMiddleware.requireAuth,
    requireRole('AGENT_TERRAIN'),
    async (req, res, next) => {
      try {
        const result = await signalementService.collecterSignalement(req.params.id, req.body, req.user, {
          ipAddress: req.ip
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    }
  );

  router.patch(
    '/:id/rejeter',
    authMiddleware.requireAuth,
    requireRole('AGENT_TERRAIN'),
    async (req, res, next) => {
      try {
        const signalement = await signalementService.rejeterSignalement(req.params.id, req.body, req.user, {
          ipAddress: req.ip
        });
        return res.status(200).json({ signalement });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.patch(
    '/:id/publier',
    authMiddleware.requireAuth,
    requireRole('AGENT_TERRAIN'),
    async (req, res, next) => {
      try {
        const result = await signalementService.publierSignalement(req.params.id, req.body, req.user, {
          ipAddress: req.ip
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
