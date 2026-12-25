import { AppError } from '../utils/errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createBoutiqueService({ produitStore }) {
  return {
    async listProduits(query = {}) {
      const categorie = typeof query.categorie === 'string' && query.categorie.trim() ? query.categorie.trim() : undefined;
      const region = typeof query.region === 'string' && query.region.trim() ? query.region.trim() : undefined;
      const enStock = query.en_stock === 'true' || query.en_stock === true;
      const q = typeof query.q === 'string' && query.q.trim() ? query.q.trim() : undefined;
      return produitStore.listPublic({ categorie, region, enStock, q });
    },

    async getProduitById(id) {
      if (!id || !UUID_REGEX.test(id)) {
        throw new AppError(400, 'Identifiant produit invalide (UUID attendu)', 'INVALID_UUID');
      }
      const produit = await produitStore.findPublicById(id);
      if (!produit) {
        throw new AppError(404, 'Produit introuvable ou non disponible en boutique', 'NOT_FOUND');
      }
      return produit;
    }
  };
}
