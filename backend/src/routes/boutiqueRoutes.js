import { Router } from 'express';
import { parsePagination, applyPagination } from '../utils/pagination.js';

export function createBoutiqueRouter({ boutiqueService }) {
  const router = Router();

  router.get('/produits', async (req, res, next) => {
    try {
      const allProduits = await boutiqueService.listProduits(req.query);
      const pagination = parsePagination(req.query);
      if (!pagination) {
        return res.status(200).json({ produits: allProduits });
      }
      const produits = applyPagination(allProduits, pagination);
      return res.status(200).json({
        produits,
        pagination: { ...pagination, total: allProduits.length }
      });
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
