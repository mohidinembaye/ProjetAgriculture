import { Router } from 'express';

export function createCommandeRouter({ commandeService, authMiddleware }) {
  const router = Router();

  router.post('/', authMiddleware.requireAuth, async (req, res, next) => {
    try {
      const result = await commandeService.createCommande(req.body, req.user, {
        ipAddress: req.ip
      });
      return res.status(201).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/', authMiddleware.requireAuth, async (req, res, next) => {
    try {
      const commandes = await commandeService.listCommandes(req.user);
      return res.status(200).json({ commandes });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id', authMiddleware.requireAuth, async (req, res, next) => {
    try {
      const commande = await commandeService.getCommandeById(req.params.id, req.user);
      return res.status(200).json({ commande });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:id/annuler', authMiddleware.requireAuth, async (req, res, next) => {
    try {
      const result = await commandeService.annulerCommande(req.params.id, req.user, {
        ipAddress: req.ip
      });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
