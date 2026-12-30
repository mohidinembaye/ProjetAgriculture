import { Router } from 'express';
import { requireRole } from '../middleware/rbacMiddleware.js';
import { AppError } from '../utils/errors.js';

export function createAdminRouter({ adminService, authMiddleware }) {
  const router = Router();

  // 405 Method Not Allowed sur audit_logs immuable (évalué en premier)
  const methodNotAllowed = (_req, _res, next) =>
    next(new AppError(405, 'Journal d\'audit immuable : modification ou suppression interdite', 'METHOD_NOT_ALLOWED'));

  router.delete('/audit/:id', methodNotAllowed);
  router.put('/audit/:id', methodNotAllowed);
  router.patch('/audit/:id', methodNotAllowed);

  router.use(authMiddleware.requireAuth, requireRole('ADMIN'));

  router.get('/users', async (_req, res, next) => {
    try {
      const users = await adminService.listUsers();
      return res.status(200).json({ users });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/users', async (req, res, next) => {
    try {
      const user = await adminService.createUser(req.body, req.user, {
        ipAddress: req.ip
      });
      return res.status(201).json({ user });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/caisse', async (_req, res, next) => {
    try {
      const caisse = await adminService.getCaisse();
      return res.status(200).json({ caisse });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/users/:id/role', async (req, res, next) => {
    try {
      const user = await adminService.updateUserRole(req.params.id, req.body?.role, req.user, {
        ipAddress: req.ip
      });
      return res.status(200).json({ user });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/users/:id/status', async (req, res, next) => {
    try {
      const user = await adminService.updateUserStatus(req.params.id, req.body?.is_active, req.user, {
        ipAddress: req.ip
      });
      return res.status(200).json({ user });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/produits/:id', async (req, res, next) => {
    try {
      const produit = await adminService.updateProduit(req.params.id, req.body, req.user, {
        ipAddress: req.ip
      });
      return res.status(200).json({ produit });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/audit', async (_req, res, next) => {
    try {
      const audits = await adminService.listAudit();
      return res.status(200).json({ audits });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/seuils', async (_req, res, next) => {
    try {
      const seuils = await adminService.listSeuils();
      return res.status(200).json({ seuils });
    } catch (err) {
      return next(err);
    }
  });

  router.put('/seuils/:cle', async (req, res, next) => {
    try {
      const seuil = await adminService.updateSeuil(req.params.cle, req.body?.valeur_num, req.user, {
        ipAddress: req.ip
      });
      return res.status(200).json({ seuil });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
