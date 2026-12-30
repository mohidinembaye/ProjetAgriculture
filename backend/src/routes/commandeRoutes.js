import { Router } from 'express';
import { requireRole } from '../middleware/rbacMiddleware.js';
import { parsePagination, applyPagination } from '../utils/pagination.js';

export function createCommandeRouter({ commandeService, authMiddleware }) {
  const router = Router();

  router.use(authMiddleware.requireAuth);

  router.post('/', requireRole('CLIENT'), async (req, res, next) => {
    try {
      const result = await commandeService.createCommande(req.body, req.user, {
        ipAddress: req.ip
      });
      return res.status(201).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/', requireRole('CLIENT', 'AGENT_TERRAIN', 'ADMIN'), async (req, res, next) => {
    try {
      const allCommandes = await commandeService.listCommandes(req.user);
      const pagination = parsePagination(req.query);
      if (!pagination) {
        return res.status(200).json({ commandes: allCommandes });
      }
      const commandes = applyPagination(allCommandes, pagination);
      return res.status(200).json({
        commandes,
        pagination: { ...pagination, total: allCommandes.length }
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id', requireRole('CLIENT', 'AGENT_TERRAIN', 'ADMIN'), async (req, res, next) => {
    try {
      const commande = await commandeService.getCommandeById(req.params.id, req.user);
      return res.status(200).json({ commande });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id/statut', requireRole('AGENT_TERRAIN', 'ADMIN'), async (req, res, next) => {
    try {
      const commande = await commandeService.updateStatut(req.params.id, req.body?.statut, req.user, {
        ipAddress: req.ip
      });
      return res.status(200).json({ commande });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:id/confirmer-reception', requireRole('CLIENT'), async (req, res, next) => {
    try {
      const commande = await commandeService.confirmerReception(req.params.id, req.user, {
        ipAddress: req.ip
      });
      return res.status(200).json({ commande });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:id/annuler', requireRole('CLIENT', 'ADMIN'), async (req, res, next) => {
    try {
      const result = await commandeService.annulerCommande(req.params.id, req.user, {
        ipAddress: req.ip,
        motifAnnulation: req.body?.motif_annulation ?? req.body?.motif ?? null
      });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
