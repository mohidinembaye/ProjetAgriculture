import React, { createContext, useContext, useEffect, useState } from 'react';
import { useToast } from '../components/ToastProvider.jsx';

const CartContext = createContext(null);
const CART_STORAGE_KEY = 'pa_cart_v1';

function loadInitialCart() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const toast = useToast();
  const [cart, setCart] = useState(loadInitialCart);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {}
  }, [cart]);

  function openCart() {
    setIsOpen(true);
  }

  function closeCart() {
    setIsOpen(false);
  }

  function addToCart(produit) {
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
    setCart((prev) => prev.filter((item) => item.produit.id !== produitId));
  }

  function clearCart() {
    setCart([]);
  }

  function adjustToRealStock(details) {
    if (!details?.produit_id) return;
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

  const itemCount = cart.reduce((sum, item) => sum + Number(item.quantite || 0), 0);
  const estimatedTotal = cart.reduce(
    (sum, item) => sum + Number(item.produit.prix_unitaire || 0) * Number(item.quantite || 0),
    0
  );

  return (
    <CartContext.Provider
      value={{
        cart,
        itemCount,
        estimatedTotal,
        isOpen,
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
