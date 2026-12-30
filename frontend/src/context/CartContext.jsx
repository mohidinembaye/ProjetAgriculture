import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { useToast } from '../components/ToastProvider.jsx';

const CartContext = createContext(null);

function getCartStorageKey(userId) {
  return userId ? `pa_cart_${userId}` : null;
}

function loadCartForKey(storageKey) {
  if (typeof window === 'undefined' || !storageKey) return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const toast = useToast();
  const [cart, setCart] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const loadedKeyRef = useRef(null);

  const isClient = user?.role === 'CLIENT' && Boolean(user?.id);
  const storageKey = isClient ? getCartStorageKey(user.id) : null;

  // Charger le panier isolé par utilisateur ou fermer pour les comptes non-CLIENT
  useEffect(() => {
    if (authLoading) return;
    if (!isClient || !storageKey) {
      loadedKeyRef.current = null;
      setIsOpen(false);
      setCart([]);
      return;
    }
    if (loadedKeyRef.current !== storageKey) {
      setCart(loadCartForKey(storageKey));
      loadedKeyRef.current = storageKey;
    }
  }, [authLoading, isClient, storageKey]);

  useEffect(() => {
    if (!isClient || !storageKey || loadedKeyRef.current !== storageKey) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(cart));
    } catch {}
  }, [cart, isClient, storageKey]);

  function openCart() {
    if (!isClient) {
      toast.info(
        user
          ? 'Le panier est réservé aux comptes Client.'
          : 'Connectez-vous ou créez un compte Client pour accéder au panier.',
        { title: 'Espace Client' }
      );
      return;
    }
    setIsOpen(true);
  }

  function closeCart() {
    setIsOpen(false);
  }

  function addToCart(produit) {
    if (!isClient) {
      toast.info(
        user
          ? 'Seul un compte Client peut ajouter des produits au panier et commander.'
          : 'Créez ou utilisez un compte Client pour commander sur la boutique.',
        { title: 'Compte Client requis' }
      );
      return;
    }
    const stock = Number(produit.stock_disponible ?? 0);
    if (stock <= 0) {
      toast.warning(`${produit.titre} est actuellement en rupture de stock.`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.produit.id === produit.id);
      if (idx >= 0) {
        const currentQty = Number(prev[idx].quantite || 0);
        if (currentQty >= stock) {
          toast.info(`Stock maximum atteint (${stock} ${produit.unite || 'kg'}).`);
          return prev;
        }
        const next = [...prev];
        next[idx] = { ...next[idx], quantite: currentQty + 1 };
        return next;
      }
      return [...prev, { produit, quantite: 1 }];
    });
    toast.success(`${produit.titre} ajouté au panier.`, {
      duration: 2600,
      action: { label: 'Voir', onClick: () => setIsOpen(true) }
    });
  }

  function updateCartQty(produitId, qty) {
    if (!isClient) return;
    const val = Number(qty);
    if (!Number.isFinite(val) || val <= 0) {
      setCart((prev) => prev.filter((item) => item.produit.id !== produitId));
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.produit.id !== produitId) return item;
        const maxStock = Number(item.produit.stock_disponible ?? 0);
        const clamped = maxStock > 0 ? Math.min(val, maxStock) : val;
        return { ...item, quantite: clamped };
      })
    );
  }

  function removeFromCart(produitId) {
    if (!isClient) return;
    setCart((prev) => prev.filter((item) => item.produit.id !== produitId));
  }

  function clearCart() {
    setCart([]);
    if (!storageKey) return;
    try {
      window.localStorage.removeItem(storageKey);
    } catch {}
  }

  function adjustToRealStock(details) {
    if (!isClient || !details?.produit_id) return;
    const realStock = Number(details.stock_disponible);
    setCart((prev) =>
      realStock <= 0
        ? prev.filter((item) => item.produit.id !== details.produit_id)
        : prev.map((item) =>
            item.produit.id === details.produit_id
              ? { ...item, quantite: realStock, produit: { ...item.produit, stock_disponible: realStock } }
              : item
          )
    );
    toast.info('Quantité ajustée au stock disponible.');
  }

  const activeCart = isClient ? cart : [];
  const itemCount = activeCart.reduce((sum, item) => sum + Number(item.quantite || 0), 0);
  const estimatedTotal = activeCart.reduce(
    (sum, item) => sum + Number(item.produit.prix_unitaire || 0) * Number(item.quantite || 0),
    0
  );

  return (
    <CartContext.Provider
      value={{
        cart: activeCart,
        isClient,
        itemCount,
        estimatedTotal,
        isOpen: isClient && isOpen,
        openCart,
        closeCart,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        adjustToRealStock
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart doit être utilisé dans un CartProvider');
  return ctx;
}
