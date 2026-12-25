import { Router } from 'express';

export function createBoutiqueRouter({ boutiqueService }) {
  const router = Router();

  router.get('/produits', async (req, res, next) => {
    try {
      const produits = await boutiqueService.listProduits(req.query);
      return res.status(200).json({ produits });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/produits/:id', async (req, res, next) => {
    try {
      const produit = await boutiqueService.getProduitById(req.params.id);
      return res.status(200).json({ produit });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
