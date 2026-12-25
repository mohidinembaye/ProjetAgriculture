import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, ShoppingBag, ShoppingCart, Trash2, XCircle } from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';

export function BoutiquePage({ onRequireAuth }) {
  const { user, token } = useAuth();
  const [produits, setProduits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ q: '', categorie: '', region: '', enStock: false });
  const [cart, setCart] = useState([]); // [{ produit, quantite }]
  const [commandes, setCommandes] = useState([]);
  const [feedback, setFeedback] = useState(null); // { type, message, conflictDetails? }
  const [submitting, setSubmitting] = useState(false);

  async function loadProduits() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.q) params.set('q', filters.q);
      if (filters.categorie) params.set('categorie', filters.categorie);
      if (filters.region) params.set('region', filters.region);
      if (filters.enStock) params.set('en_stock', 'true');
      const qs = params.toString();
      const data = await apiRequest(`/api/boutique/produits${qs ? `?${qs}` : ''}`);
      setProduits(data.produits || []);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  }

  async function loadCommandes() {
    if (!token) {
      setCommandes([]);
      return;
    }
    try {
      const data = await apiRequest('/api/commandes', { token });
      setCommandes(data.commandes || []);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadProduits();
  }, [filters.categorie, filters.region, filters.enStock]);

  useEffect(() => {
    loadCommandes();
  }, [token]);

  function addToCart(produit) {
    setFeedback(null);
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.produit.id === produit.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantite: next[idx].quantite + 1 };
        return next;
      }
      return [...prev, { produit, quantite: 1 }];
    });
  }

  function updateCartQty(produitId, qty) {
    const val = Number(qty);
    if (!Number.isFinite(val) || val <= 0) {
      setCart((prev) => prev.filter((item) => item.produit.id !== produitId));
      return;
    }
    setCart((prev) =>
      prev.map((item) => (item.produit.id === produitId ? { ...item, quantite: val } : item))
    );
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
    setFeedback(null);
    loadProduits();
  }

  async function handleCheckout() {
    if (!user || !token) {
      onRequireAuth?.();
      return;
    }
    if (cart.length === 0) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      const items = cart.map((c) => ({ produit_id: c.produit.id, quantite: c.quantite }));
      const data = await apiRequest('/api/commandes', {
        method: 'POST',
        token,
        body: { items }
      });
      setCart([]);
      setFeedback({
        type: 'success',
        message: `Commande confirmée (${data.commande.montant_total} FCFA).${
          data.alerte_seuil_bas ? ' Alerte stock bas déclenchée.' : ''
        }`
      });
      await Promise.all([loadProduits(), loadCommandes()]);
    } catch (err) {
      if (err.status === 409) {
        setFeedback({
          type: 'conflict',
          message: err.message,
          conflictDetails: err.details
        });
      } else {
        setFeedback({ type: 'error', message: err.message });
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelOrder(id) {
    setFeedback(null);
    try {
      await apiRequest(`/api/commandes/${id}/annuler`, { method: 'POST', token });
      setFeedback({ type: 'success', message: 'Commande annulée et stock restitué (RETOUR).' });
      await Promise.all([loadProduits(), loadCommandes()]);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  const estimatedTotal = cart.reduce((sum, item) => sum + item.produit.prix_unitaire * item.quantite, 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.6rem', color: 'var(--color-primary)' }}>
            Boutique Terroir
          </h1>
          <p style={{ margin: '0.25rem 0 0', color: 'var(--text-secondary)' }}>
            Produits agricoles récoltés, contrôlés et disponibles en stock réel.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={loadProduits}>
          <RefreshCw size={16} aria-hidden="true" />
          <span>Actualiser</span>
        </button>
      </header>

      <section className="card" aria-label="Filtres boutique">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', alignItems: 'end' }}>
          <div>
            <label htmlFor="filter-q">Recherche</label>
            <input
              id="filter-q"
              type="search"
              placeholder="Mangues, oignons..."
              value={filters.q}
              onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && loadProduits()}
            />
          </div>
          <div>
            <label htmlFor="filter-cat">Catégorie</label>
            <select
              id="filter-cat"
              value={filters.categorie}
              onChange={(e) => setFilters((f) => ({ ...f, categorie: e.target.value }))}
            >
              <option value="">Toutes</option>
              <option value="FRUITS">Fruits</option>
              <option value="LEGUMES">Légumes</option>
              <option value="CEREALES">Céréales</option>
              <option value="TUBERCULES">Tubercules</option>
            </select>
          </div>
          <div>
            <label htmlFor="filter-reg">Région</label>
            <input
              id="filter-reg"
              type="text"
              placeholder="Thiès, Dakar..."
              value={filters.region}
              onChange={(e) => setFilters((f) => ({ ...f, region: e.target.value }))}
            />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minHeight: 'var(--touch-target)' }}>
            <input
              type="checkbox"
              checked={filters.enStock}
              onChange={(e) => setFilters((f) => ({ ...f, enStock: e.target.checked }))}
              style={{ width: 'auto', minHeight: 'auto' }}
            />
            <span>En stock uniquement</span>
          </label>
          <button type="button" className="btn btn-primary" onClick={loadProduits}>
            Filtrer
          </button>
        </div>
      </section>

      {feedback && (
        <div
          role="alert"
          className="card"
          style={{
            borderColor:
              feedback.type === 'success'
                ? 'var(--color-success)'
                : feedback.type === 'conflict'
                ? 'var(--color-warning)'
                : 'var(--color-danger)',
            borderStyle: feedback.type === 'conflict' ? 'dashed' : 'solid',
            backgroundColor:
              feedback.type === 'success'
                ? 'var(--color-success-bg)'
                : feedback.type === 'conflict'
                ? 'var(--color-warning-bg)'
                : 'var(--color-danger-bg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
            {feedback.type === 'success' ? (
              <CheckCircle2 size={18} color="var(--color-success)" />
            ) : feedback.type === 'conflict' ? (
              <AlertTriangle size={18} color="var(--color-warning)" />
            ) : (
              <XCircle size={18} color="var(--color-danger)" />
            )}
            <span>{feedback.message}</span>
          </div>
          {feedback.type === 'conflict' && feedback.conflictDetails?.produit_id && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => adjustToRealStock(feedback.conflictDetails)}
            >
              <RefreshCw size={15} />
              <span>Ajuster au stock réel ({feedback.conflictDetails.stock_disponible})</span>
            </button>
          )}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(280px, 1fr)', gap: '1.25rem', alignItems: 'start' }}>
        <section aria-label="Catalogue des produits">
          {loading ? (
            <p>Chargement du catalogue...</p>
          ) : produits.length === 0 ? (
            <div className="card">
              <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                Aucun produit en vente pour ces critères.
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '1rem' }}>
              {produits.map((p) => (
                <article key={p.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {p.image_url ? (
                    <img
                      src={p.image_url}
                      alt={p.titre}
                      style={{ width: '100%', height: '145px', objectFit: 'cover', borderRadius: 'var(--radius-sm)' }}
                    />
                  ) : (
                    <div
                      style={{
                        width: '100%',
                        height: '145px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--text-secondary)'
                      }}
                    >
                      <ShoppingBag size={32} aria-hidden="true" />
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: '0.5rem' }}>
                    <h2 style={{ margin: 0, fontSize: '1.05rem' }}>{p.titre}</h2>
                    <span className="badge" style={{ backgroundColor: 'var(--bg-subtle)' }}>{p.categorie}</span>
                  </div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                    Région : {p.region}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontVariantNumeric: 'tabular-nums' }}>
                    <strong style={{ fontSize: '1.1rem', color: 'var(--color-primary)' }}>
                      {p.prix_unitaire} FCFA / {p.unite}
                    </strong>
                    <span
                      className="badge"
                      style={{
                        color: p.stock_disponible <= 0 ? 'var(--color-danger)' : p.alerte_seuil_bas ? 'var(--color-warning)' : 'var(--color-success)',
                        backgroundColor: p.stock_disponible <= 0 ? 'var(--color-danger-bg)' : p.alerte_seuil_bas ? 'var(--color-warning-bg)' : 'var(--color-success-bg)'
                      }}
                    >
                      Stock: {p.stock_disponible} {p.unite}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={p.stock_disponible <= 0}
                    onClick={() => addToCart(p)}
                  >
                    <ShoppingCart size={16} aria-hidden="true" />
                    <span>{p.stock_disponible > 0 ? 'Ajouter au panier' : 'Rupture de stock'}</span>
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>

        <aside className="card" aria-label="Panier">
          <h2 style={{ marginTop: 0, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShoppingCart size={18} aria-hidden="true" />
            <span>Panier ({cart.length})</span>
          </h2>
          {cart.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Votre panier est vide.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {cart.map((item) => (
                <div
                  key={item.produit.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.5rem',
                    borderBottom: '1px solid var(--border-default)',
                    paddingBottom: '0.5rem'
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600 }}>{item.produit.titre}</div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      {item.produit.prix_unitaire} FCFA / {item.produit.unite}
                    </div>
                  </div>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    aria-label={`Quantité pour ${item.produit.titre}`}
                    value={item.quantite}
                    onChange={(e) => updateCartQty(item.produit.id, e.target.value)}
                    style={{ width: '74px' }}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    aria-label={`Retirer ${item.produit.titre}`}
                    onClick={() => updateCartQty(item.produit.id, 0)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '1.05rem', fontVariantNumeric: 'tabular-nums' }}>
                <span>Total estimé :</span>
                <span>{estimatedTotal} FCFA</span>
              </div>
              <button type="button" className="btn btn-primary" disabled={submitting} onClick={handleCheckout}>
                {submitting ? 'Validation...' : user ? 'Commander' : 'Se connecter pour commander'}
              </button>
            </div>
          )}

          {user && commandes.length > 0 && (
            <div style={{ marginTop: '1.5rem', borderTop: '1px solid var(--border-default)', paddingTop: '1rem' }}>
              <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem' }}>Mes commandes récentes</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {commandes.slice(0, 5).map((cmd) => (
                  <div
                    key={cmd.id}
                    style={{
                      padding: '0.5rem',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--bg-subtle)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.5rem',
                      fontSize: '0.85rem'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600 }}>{cmd.montant_total} FCFA</div>
                      <div style={{ color: 'var(--text-secondary)' }}>{cmd.statut}</div>
                    </div>
                    {cmd.statut === 'CONFIRMEE' && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: '34px', padding: '0.25rem 0.6rem', fontSize: '0.8rem' }}
                        onClick={() => handleCancelOrder(cmd.id)}
                      >
                        Annuler
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
