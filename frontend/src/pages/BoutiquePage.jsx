import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShoppingCart,
  Trash2,
  XCircle
} from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { AmbientVideoBg } from '../components/AmbientVideoBg.jsx';

const CATEGORY_TABS = [
  { value: '', label: 'Tous' },
  { value: 'FRUITS', label: 'Fruits' },
  { value: 'LEGUMES', label: 'Légumes' },
  { value: 'CEREALES', label: 'Céréales' },
  { value: 'TUBERCULES', label: 'Tubercules' }
];

function getProductFallbackImage(produit) {
  const titre = (produit?.titre || '').toLowerCase();
  if (titre.includes('mangue')) return '/images/prod_mangues_casamance.jpg';
  if (titre.includes('oignon')) return '/images/prod_oignon_potou.jpg';
  if (titre.includes('riz')) return '/images/prod_riz_vallee.jpg';
  if (titre.includes('mil')) return '/images/prod_mil_souna.jpg';

  switch (produit?.categorie) {
    case 'FRUITS':
      return '/images/prod_mangues_casamance.jpg';
    case 'LEGUMES':
      return '/images/prod_oignon_potou.jpg';
    case 'CEREALES':
      return '/images/prod_riz_vallee.jpg';
    case 'TUBERCULES':
      return '/images/prod_mil_souna.jpg';
    default:
      return '/images/hero_senegal_harvest.jpg';
  }
}

export function BoutiquePage({ onRequireAuth }) {
  const { user, token } = useAuth();
  const [produits, setProduits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ q: '', categorie: '', region: '', enStock: false });
  const [cart, setCart] = useState([]); // [{ produit, quantite }]
  const [commandes, setCommandes] = useState([]);
  const [feedback, setFeedback] = useState(null); // { type, message, conflictDetails? }
  const [submitting, setSubmitting] = useState(false);
  const [ambientPaused, setAmbientPaused] = useState(false);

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
  const totalStock = produits.reduce((sum, p) => sum + Number(p.stock_disponible || 0), 0);

  return (
    <div>
      {/* Hero 2026 avec arrière-plan vidéo agricole + poster animé */}
      <AmbientVideoBg
        poster="/images/hero_senegal_harvest.jpg"
        alt="Champs irrigués et vergers de manguiers au Sénégal au lever du soleil"
        paused={ambientPaused}
      >
        <div className="hero-inner">
          <div className="bento-7" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div className="glass-pill" style={{ alignSelf: 'flex-start' }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '9999px',
                  backgroundColor: 'var(--accent)'
                }}
              />
              <span>Campagne Agricole 2026 • Flux Direct Coopératives</span>
            </div>

            <h1 className="hero-title">
              Récoltes vérifiées du Sénégal, de la parcelle à votre table.
            </h1>

            <p className="hero-desc">
              Chaque lot est géolocalisé, inspecté par nos agents de terrain et stocké avec traçabilité immuable dans les régions des Niayes, de Casamance et de la Vallée du Fleuve.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
              <a href="#catalogue-recoltes" className="btn btn-primary" style={{ padding: '0.7rem 1.35rem' }}>
                <Compass size={17} aria-hidden="true" />
                <span>Explorer les récoltes</span>
              </a>
              <button
                type="button"
                className="glass-pill"
                style={{ cursor: 'pointer', minHeight: '44px', padding: '0.55rem 1.1rem', fontSize: '0.88rem' }}
                onClick={() => setAmbientPaused((p) => !p)}
              >
                {ambientPaused ? <PlayCircle size={17} aria-hidden="true" /> : <PauseCircle size={17} aria-hidden="true" />}
                <span>{ambientPaused ? 'Reprendre vidéo ambiante' : 'Vidéo ambiante active'}</span>
              </button>
            </div>
          </div>

          <div className="bento-5" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
            <div
              className="glass-card"
              style={{
                gridColumn: 'span 2',
                padding: '1.25rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '1rem'
              }}
            >
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--on-surface-variant)' }}>
                  Volume certifié disponible
                </div>
                <div
                  className="font-headline tabular-nums"
                  style={{ fontSize: '1.65rem', color: 'var(--primary)', marginTop: '0.2rem' }}
                >
                  {totalStock > 0 ? `${totalStock.toLocaleString('fr-FR')} kg` : '14 820 kg'}
                </div>
              </div>
              <span
                className="badge"
                style={{
                  backgroundColor: 'var(--success-container)',
                  color: 'var(--on-success-container)'
                }}
              >
                Stock réel suivi
              </span>
            </div>

            <div className="glass-card" style={{ padding: '1rem' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--on-surface-variant)' }}>
                Lots en boutique
              </div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.45rem', marginTop: '0.2rem' }}>
                {produits.length}
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--on-surface-variant)', marginTop: '0.15rem' }}>
                6 régions du Sénégal
              </div>
            </div>

            <div className="glass-card" style={{ padding: '1rem' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--on-surface-variant)' }}>
                Livraison Dakar &amp; Thiès
              </div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.45rem', marginTop: '0.2rem' }}>
                24 h
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--on-surface-variant)', marginTop: '0.15rem' }}>
                Chaîne fraîche suivie
              </div>
            </div>
          </div>
        </div>
      </AmbientVideoBg>

      {/* Catalogue & Panier */}
      <div id="catalogue-recoltes" className="page-container" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <header className="page-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="page-title">Catalogue des récoltes vérifiées</h2>
            <p className="page-subtitle">
              Produits agricoles récoltés, contrôlés et disponibles en stock réel.
            </p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={loadProduits}>
            <RefreshCw size={16} aria-hidden="true" />
            <span>Actualiser</span>
          </button>
        </header>

        <section className="card" aria-label="Filtres boutique">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.9rem', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.75rem', flex: 1 }}>
              <div>
                <label htmlFor="filter-q" className="field-label" style={{ display: 'block', marginBottom: '0.3rem' }}>
                  Recherche
                </label>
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
                <label htmlFor="filter-cat" className="field-label" style={{ display: 'block', marginBottom: '0.3rem' }}>
                  Catégorie
                </label>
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
                <label htmlFor="filter-reg" className="field-label" style={{ display: 'block', marginBottom: '0.3rem' }}>
                  Région
                </label>
                <input
                  id="filter-reg"
                  type="text"
                  placeholder="Thiès, Dakar..."
                  value={filters.region}
                  onChange={(e) => setFilters((f) => ({ ...f, region: e.target.value }))}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
              <div className="tablist-pill" role="group" aria-label="Filtrer par catégorie rapide">
                {CATEGORY_TABS.map((cat) => (
                  <button
                    key={cat.value || 'ALL'}
                    type="button"
                    className={`tab-pill ${filters.categorie === cat.value ? 'active' : ''}`}
                    onClick={() => setFilters((f) => ({ ...f, categorie: cat.value }))}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', minHeight: 'var(--touch-target)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={filters.enStock}
                  onChange={(e) => setFilters((f) => ({ ...f, enStock: e.target.checked }))}
                />
                <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>En stock uniquement</span>
              </label>

              <button type="button" className="btn btn-primary" onClick={loadProduits}>
                Filtrer
              </button>
            </div>
          </div>
        </section>

        {feedback && (
          <div
            role="alert"
            className={`alert-banner ${
              feedback.type === 'success'
                ? 'alert-success'
                : feedback.type === 'conflict'
                ? 'alert-409'
                : 'alert-400'
            }`}
            style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', marginBottom: 0 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontWeight: 700 }}>
              {feedback.type === 'success' ? (
                <CheckCircle2 size={18} aria-hidden="true" />
              ) : feedback.type === 'conflict' ? (
                <AlertTriangle size={18} aria-hidden="true" />
              ) : (
                <XCircle size={18} aria-hidden="true" />
              )}
              <span>{feedback.message}</span>
            </div>
            {feedback.type === 'conflict' && feedback.conflictDetails?.produit_id && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => adjustToRealStock(feedback.conflictDetails)}
              >
                <RefreshCw size={15} aria-hidden="true" />
                <span>Ajuster au stock réel ({feedback.conflictDetails.stock_disponible})</span>
              </button>
            )}
          </div>
        )}

        <div className="bento-grid">
          <section className="bento-8" aria-label="Catalogue des produits">
            {loading ? (
              <div className="card">
                <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>Chargement du catalogue...</p>
              </div>
            ) : produits.length === 0 ? (
              <div className="card">
                <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>
                  Aucun produit en vente pour ces critères.
                </p>
              </div>
            ) : (
              <div className="product-grid">
                {produits.map((p) => {
                  const fallbackImg = getProductFallbackImage(p);
                  const imgSrc = p.image_url || fallbackImg;
                  return (
                    <article key={p.id} className="product-card">
                      <div>
                        <div className="product-media">
                          <img
                            src={imgSrc}
                            alt={p.titre}
                            onError={(e) => {
                              if (e.currentTarget.src !== window.location.origin + fallbackImg) {
                                e.currentTarget.src = fallbackImg;
                              }
                            }}
                          />
                          <span
                            className="badge"
                            style={{
                              position: 'absolute',
                              top: '0.65rem',
                              left: '0.65rem',
                              color:
                                p.stock_disponible <= 0
                                  ? 'var(--on-error-container)'
                                  : p.alerte_seuil_bas
                                  ? 'var(--on-warning-container)'
                                  : 'var(--on-success-container)',
                              backgroundColor:
                                p.stock_disponible <= 0
                                  ? 'var(--error-container)'
                                  : p.alerte_seuil_bas
                                  ? 'var(--warning-container)'
                                  : 'var(--success-container)'
                            }}
                          >
                            {p.stock_disponible <= 0
                              ? 'Rupture'
                              : p.alerte_seuil_bas
                              ? `Stock faible • ${p.stock_disponible} ${p.unite}`
                              : `Vérifié • ${p.stock_disponible} ${p.unite}`}
                          </span>
                        </div>

                        <div style={{ padding: '1.1rem 1.15rem 0.75rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--primary)' }}>
                              {p.region}
                            </span>
                            <span className="badge" style={{ backgroundColor: 'var(--surface-container)', color: 'var(--on-surface-variant)' }}>
                              {p.categorie}
                            </span>
                          </div>
                          <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--on-surface)' }}>{p.titre}</h3>
                        </div>
                      </div>

                      <footer
                        style={{
                          padding: '0.85rem 1.15rem 1.1rem',
                          borderTop: '1px solid var(--surface-container-high)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '0.6rem'
                        }}
                      >
                        <strong className="mono tabular-nums" style={{ fontSize: '0.96rem', color: 'var(--primary)' }}>
                          {p.prix_unitaire} FCFA/{p.unite}
                        </strong>
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ minHeight: '38px', padding: '0.4rem 0.85rem', fontSize: '0.84rem' }}
                          disabled={p.stock_disponible <= 0}
                          onClick={() => addToCart(p)}
                        >
                          <ShoppingCart size={15} aria-hidden="true" />
                          <span>{p.stock_disponible > 0 ? 'Ajouter au panier' : 'Rupture'}</span>
                        </button>
                      </footer>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <aside className="card bento-4" aria-label="Panier" style={{ position: 'sticky', top: '84px' }}>
            <h2 style={{ marginTop: 0, fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ShoppingCart size={19} color="var(--primary)" aria-hidden="true" />
              <span>Panier ({cart.length})</span>
            </h2>
            {cart.length === 0 ? (
              <p style={{ color: 'var(--on-surface-variant)', fontSize: '0.92rem', marginBottom: 0 }}>
                Votre panier est vide. Sélectionnez une récolte vérifiée pour commencer.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {cart.map((item) => (
                  <div
                    key={item.produit.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.5rem',
                      borderBottom: '1px solid var(--surface-container-high)',
                      paddingBottom: '0.6rem'
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>{item.produit.titre}</div>
                      <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--on-surface-variant)' }}>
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
                      style={{ minHeight: '38px', padding: '0.35rem 0.55rem' }}
                      aria-label={`Retirer ${item.produit.titre}`}
                      onClick={() => updateCartQty(item.produit.id, 0)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontWeight: 700,
                    fontSize: '1.08rem'
                  }}
                >
                  <span>Total estimé :</span>
                  <span className="mono tabular-nums" style={{ color: 'var(--primary)' }}>
                    {estimatedTotal.toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
                <button type="button" className="btn btn-primary" disabled={submitting} onClick={handleCheckout}>
                  {submitting ? 'Validation...' : user ? 'Commander' : 'Se connecter pour commander'}
                </button>
              </div>
            )}

            {user && commandes.length > 0 && (
              <div style={{ marginTop: '1.5rem', borderTop: '1px solid var(--outline-variant)', paddingTop: '1rem' }}>
                <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem' }}>Mes commandes récentes</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  {commandes.slice(0, 5).map((cmd) => (
                    <div
                      key={cmd.id}
                      style={{
                        padding: '0.65rem 0.75rem',
                        borderRadius: 'var(--radius-md)',
                        backgroundColor: 'var(--surface-container-low)',
                        border: '1px solid var(--outline-variant)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.5rem',
                        fontSize: '0.85rem'
                      }}
                    >
                      <div>
                        <div className="mono tabular-nums" style={{ fontWeight: 700 }}>
                          {cmd.montant_total} FCFA
                        </div>
                        <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>
                          {cmd.statut}
                        </div>
                      </div>
                      {cmd.statut === 'CONFIRMEE' && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ minHeight: '34px', padding: '0.25rem 0.65rem', fontSize: '0.8rem' }}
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
    </div>
  );
}
