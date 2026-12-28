import React, { useEffect, useMemo, useState } from 'react';
import {
  Apple,
  Carrot,
  CheckCircle2,
  Compass,
  Flame,
  LayoutGrid,
  MapPin,
  PackageCheck,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShoppingCart,
  Sprout,
  Tag,
  Trash2,
  Wheat
} from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { AmbientVideoBg } from '../components/AmbientVideoBg.jsx';
import { LiquidWaveDivider } from '../components/LiquidWaveDivider.jsx';
import { SmartImage } from '../components/SmartImage.jsx';
import { SenegalAgroMap } from '../components/SenegalAgroMap.jsx';
import { WeatherLiveWidget } from '../components/WeatherLiveWidget.jsx';
import { SENEGAL_ZONES } from '../utils/senegalRegions.js';
import { getProductFallbackImage, getProductPrimaryImage } from '../utils/media.js';

const CATEGORY_CHIPS = [
  { value: '', label: 'Tous', icon: LayoutGrid },
  { value: 'FRUITS', label: 'Fruits', icon: Apple },
  { value: 'LEGUMES', label: 'Légumes', icon: Carrot },
  { value: 'CEREALES', label: 'Céréales', icon: Wheat },
  { value: 'TUBERCULES', label: 'Tubercules', icon: Sprout }
];

const STATUS_PILLS = [
  { id: 'ALL', label: 'Tout', icon: PackageCheck },
  { id: 'IN_STOCK', label: 'En stock', icon: CheckCircle2 },
  { id: 'LIMITED', label: 'Stock bas', icon: Flame },
  { id: 'BUDGET', label: '≤ 600 FCFA', icon: Tag }
];

export function BoutiquePage({ onRequireAuth }) {
  const { user, token } = useAuth();
  const toast = useToast();

  const [allProduits, setAllProduits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedRegion, setSelectedRegion] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [cart, setCart] = useState([]);
  const [commandes, setCommandes] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [ambientPaused, setAmbientPaused] = useState(false);

  async function loadProduits(showToast = false) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedCategory) params.set('categorie', selectedCategory);
      if (selectedRegion) params.set('region', selectedRegion);
      if (statusFilter === 'IN_STOCK') params.set('en_stock', 'true');
      const qs = params.toString();
      const data = await apiRequest(`/api/boutique/produits${qs ? `?${qs}` : ''}`);
      setAllProduits(data.produits || []);
      if (showToast) toast.info('Catalogue actualisé.');
    } catch (err) {
      toast.apiError(err);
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
    } catch {}
  }

  useEffect(() => {
    loadProduits();
  }, [selectedCategory, selectedRegion, statusFilter]);

  useEffect(() => {
    loadCommandes();
  }, [token]);

  const produits = useMemo(() => {
    return allProduits.filter((p) => {
      if (statusFilter === 'IN_STOCK') return Number(p.stock_disponible) > 0;
      if (statusFilter === 'LIMITED') return Number(p.stock_disponible) > 0 && Boolean(p.alerte_seuil_bas);
      if (statusFilter === 'BUDGET') return Number(p.prix_unitaire) <= 600;
      return true;
    });
  }, [allProduits, statusFilter]);

  function addToCart(produit) {
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.produit.id === produit.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantite: next[idx].quantite + 1 };
        return next;
      }
      return [...prev, { produit, quantite: 1 }];
    });
    toast.success(`${produit.titre} ajouté au panier.`, { duration: 2400 });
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
    toast.info('Quantité ajustée au stock disponible.');
    loadProduits();
  }

  async function handleCheckout() {
    if (!user || !token) {
      toast.info('Connectez-vous pour valider votre commande.');
      onRequireAuth?.();
      return;
    }
    if (cart.length === 0) return;

    setSubmitting(true);
    try {
      const items = cart.map((c) => ({ produit_id: c.produit.id, quantite: c.quantite }));
      const data = await apiRequest('/api/commandes', {
        method: 'POST',
        token,
        body: { items }
      });
      setCart([]);
      toast.success(
        `Commande confirmée (${Number(data.commande.montant_total).toLocaleString('fr-FR')} FCFA).`,
        { title: 'Commande validée' }
      );
      await Promise.all([loadProduits(), loadCommandes()]);
    } catch (err) {
      if (err.status === 409 && err.details?.produit_id) {
        toast.apiError(err, 'checkout', {
          action: {
            label: `Ajuster (${err.details.stock_disponible})`,
            onClick: () => adjustToRealStock(err.details)
          }
        });
      } else {
        toast.apiError(err, 'checkout');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelOrder(id) {
    try {
      await apiRequest(`/api/commandes/${id}/annuler`, { method: 'POST', token });
      toast.success('Commande annulée et stock restitué.');
      await Promise.all([loadProduits(), loadCommandes()]);
    } catch (err) {
      toast.apiError(err);
    }
  }

  const estimatedTotal = cart.reduce((sum, item) => sum + item.produit.prix_unitaire * item.quantite, 0);
  const totalStock = produits.reduce((sum, p) => sum + Number(p.stock_disponible || 0), 0);
  const activeWeatherRegion = selectedRegion || user?.region || 'Thiès';

  return (
    <div>
      {/* Grand Hero immersif avec photo/vidéo agrandie et vraie vague liquide animée */}
      <AmbientVideoBg
        poster="/images/hero_senegal_harvest.jpg"
        alt="Récoltes agricoles du Sénégal"
        paused={ambientPaused}
        className="hero-showcase"
      >
        <div className="hero-inner">
          <div className="bento-7" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div className="glass-pill hero-eyebrow">
              <span className="pulse-dot" style={{ background: '#34D399' }} aria-hidden="true" />
              <span>Agriculture de précision • Sénégal</span>
            </div>

            <h1 className="hero-title">
              Récoltes directes du Sénégal, <span className="hero-title-accent">météo et IA intégrées.</span>
            </h1>

            <p className="hero-desc">
              Lots vérifiés par nos agents de terrain dans les 6 grandes zones agricoles.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.7rem', alignItems: 'center' }}>
              <a href="#carte-meteo-senegal" className="btn btn-primary">
                <Compass size={16} aria-hidden="true" />
                <span>Carte météo</span>
              </a>
              <a href="#catalogue-recoltes" className="glass-pill" style={{ minHeight: '44px', padding: '0.5rem 1.05rem', textDecoration: 'none' }}>
                <ShoppingCart size={15} aria-hidden="true" />
                <span>Catalogue</span>
              </a>
              <button
                type="button"
                className="glass-pill"
                style={{ cursor: 'pointer', minHeight: '44px' }}
                onClick={() => setAmbientPaused((p) => !p)}
              >
                {ambientPaused ? <PlayCircle size={15} /> : <PauseCircle size={15} />}
                <span>{ambientPaused ? 'Animer' : 'Pause'}</span>
              </button>
            </div>
          </div>

          <div className="bento-5" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
            <div className="glass-card-dark hero-float-card hero-float-card--1" style={{ gridColumn: 'span 2', padding: '1.15rem' }}>
              <div style={{ fontSize: '0.72rem', color: 'rgba(246,248,247,0.82)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Stock certifié disponible
              </div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.85rem', marginTop: '0.2rem' }}>
                {totalStock > 0 ? `${totalStock.toLocaleString('fr-FR')} kg` : '14 820 kg'}
              </div>
            </div>

            <div className="glass-card-dark hero-float-card hero-float-card--2" style={{ padding: '1rem' }}>
              <div style={{ fontSize: '0.72rem', color: 'rgba(246,248,247,0.82)' }}>Lots en vente</div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.5rem', marginTop: '0.15rem' }}>
                {produits.length}
              </div>
            </div>

            <div className="glass-card-dark hero-float-card hero-float-card--3" style={{ padding: '1rem' }}>
              <div style={{ fontSize: '0.72rem', color: 'rgba(246,248,247,0.82)' }}>Zones suivies</div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.5rem', marginTop: '0.15rem' }}>
                6 régions
              </div>
            </div>
          </div>
        </div>
        <LiquidWaveDivider variant="hero" />
      </AmbientVideoBg>

      <div className="page-container" style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        {/* Carte Interactive + Météo 7 jours */}
        <section id="carte-meteo-senegal" className="bento-grid" aria-label="Carte et météo">
          <div className="card bento-7">
            <SenegalAgroMap
              produits={produits}
              selectedRegion={selectedRegion}
              onRegionSelect={(reg) => setSelectedRegion(reg)}
              height="395px"
              title="Zones agricoles & météo"
            />
          </div>
          <div className="bento-5">
            <WeatherLiveWidget
              region={activeWeatherRegion}
              onRegionChange={(reg) => setSelectedRegion(reg)}
            />
          </div>
        </section>

        {/* Catalogue & Filtres visuels (ZÉRO barre de recherche) */}
        <section id="catalogue-recoltes" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <header className="page-header" style={{ marginBottom: 0 }}>
            <h2 className="page-title">Catalogue</h2>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {(selectedCategory || selectedRegion || statusFilter !== 'ALL') && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setSelectedCategory('');
                    setSelectedRegion('');
                    setStatusFilter('ALL');
                  }}
                >
                  Réinitialiser
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={() => loadProduits(true)}>
                <RefreshCw size={15} aria-hidden="true" />
                <span>Actualiser</span>
              </button>
            </div>
          </header>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }} aria-label="Filtres visuels">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.75rem' }}>
              <div className="chip-group" role="group" aria-label="Catégories">
                {CATEGORY_CHIPS.map((cat) => {
                  const Icon = cat.icon;
                  return (
                    <button
                      key={cat.value || 'ALL'}
                      type="button"
                      className={`filter-chip ${selectedCategory === cat.value ? 'active' : ''}`}
                      onClick={() => setSelectedCategory(cat.value)}
                    >
                      <Icon size={15} aria-hidden="true" />
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="chip-group" role="group" aria-label="Disponibilité">
                {STATUS_PILLS.map((pill) => {
                  const Icon = pill.icon;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      className={`filter-chip ${statusFilter === pill.id ? 'active-subtle' : ''}`}
                      onClick={() => setStatusFilter(pill.id)}
                    >
                      <Icon size={14} aria-hidden="true" />
                      <span>{pill.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="chip-group" role="group" aria-label="Régions">
              <button
                type="button"
                className={`filter-chip ${selectedRegion === '' ? 'active-subtle' : ''}`}
                style={{ minHeight: '34px', padding: '0.28rem 0.78rem', fontSize: '0.8rem' }}
                onClick={() => setSelectedRegion('')}
              >
                <MapPin size={13} />
                <span>Toutes régions</span>
              </button>
              {SENEGAL_ZONES.map((z) => {
                const active = selectedRegion.toLowerCase() === z.region.toLowerCase();
                return (
                  <button
                    key={z.region}
                    type="button"
                    className={`filter-chip ${active ? 'active-subtle' : ''}`}
                    style={{ minHeight: '34px', padding: '0.28rem 0.78rem', fontSize: '0.8rem' }}
                    onClick={() => setSelectedRegion(active ? '' : z.region)}
                  >
                    {z.region}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bento-grid">
            <section className="bento-8" aria-label="Produits">
              {loading ? (
                <div className="product-grid">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="product-card" style={{ minHeight: 280 }}>
                      <div className="smart-image-wrap loading" style={{ height: 192 }} />
                      <div style={{ padding: '1rem' }}>
                        <div className="smart-image-wrap loading" style={{ height: 16, borderRadius: 6, width: '65%' }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : produits.length === 0 ? (
                <div className="card" style={{ textAlign: 'center', padding: '2.2rem 1.5rem' }}>
                  <p style={{ margin: '0 0 1rem', color: 'var(--on-surface-variant)' }}>
                    Aucun lot disponible pour cette sélection.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setSelectedCategory('');
                      setSelectedRegion('');
                      setStatusFilter('ALL');
                    }}
                  >
                    Voir tous les lots
                  </button>
                </div>
              ) : (
                <div className="product-grid">
                  {produits.map((p) => {
                    const primaryImg = getProductPrimaryImage(p);
                    const fallbackImg = getProductFallbackImage(p);

                    return (
                      <article key={p.id} className="product-card">
                        <div>
                          <div className="product-media">
                            <SmartImage
                              src={primaryImg}
                              fallbackSrc={fallbackImg}
                              alt={p.titre}
                              style={{ width: '100%', height: '100%' }}
                            />
                            <span
                              className="badge mono"
                              style={{
                                position: 'absolute',
                                top: '0.65rem',
                                left: '0.65rem',
                                background: p.stock_disponible <= 0 ? 'var(--error)' : 'rgba(14, 23, 20, 0.84)',
                                color: '#FFFFFF',
                                borderColor: 'transparent'
                              }}
                            >
                              {p.stock_disponible <= 0
                                ? 'Rupture'
                                : `${p.stock_disponible} ${p.unite}`}
                            </span>
                          </div>

                          <div style={{ padding: '1rem 1.15rem 0.65rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                            <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                              <MapPin size={12} aria-hidden="true" />
                              {p.region}
                            </span>
                            <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--on-surface)' }}>{p.titre}</h3>
                          </div>
                        </div>

                        <footer
                          style={{
                            padding: '0.8rem 1.15rem 1.05rem',
                            borderTop: '1px solid var(--outline-variant)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '0.5rem'
                          }}
                        >
                          <div>
                            <strong className="mono tabular-nums" style={{ fontSize: '0.98rem' }}>
                              {Number(p.prix_unitaire).toLocaleString('fr-FR')} FCFA
                            </strong>
                            <span style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>/{p.unite}</span>
                          </div>
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ minHeight: '36px', padding: '0.35rem 0.85rem', fontSize: '0.82rem' }}
                            disabled={p.stock_disponible <= 0}
                            onClick={() => addToCart(p)}
                          >
                            <ShoppingCart size={14} aria-hidden="true" />
                            <span>{p.stock_disponible > 0 ? 'Ajouter' : 'Épuisé'}</span>
                          </button>
                        </footer>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Panier épuré */}
            <aside className="card bento-4" aria-label="Panier" style={{ position: 'sticky', top: '82px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.18rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <ShoppingCart size={18} color="var(--primary)" aria-hidden="true" />
                  <span>Panier</span>
                </h2>
                <span className="badge mono">{cart.reduce((s, i) => s + i.quantite, 0)}</span>
              </div>

              {cart.length === 0 ? (
                <p style={{ color: 'var(--on-surface-variant)', fontSize: '0.88rem', margin: 0 }}>
                  Votre panier est vide.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                  {cart.map((item) => (
                    <div
                      key={item.produit.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.5rem',
                        borderBottom: '1px solid var(--outline-variant)',
                        paddingBottom: '0.6rem'
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{item.produit.titre}</div>
                        <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>
                          {item.produit.prix_unitaire} FCFA/{item.produit.unite}
                        </div>
                      </div>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        aria-label={`Quantité pour ${item.produit.titre}`}
                        value={item.quantite}
                        onChange={(e) => updateCartQty(item.produit.id, e.target.value)}
                        style={{ width: '70px' }}
                      />
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: '36px', padding: '0.3rem 0.5rem' }}
                        aria-label={`Retirer ${item.produit.titre}`}
                        onClick={() => updateCartQty(item.produit.id, 0)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 700, fontSize: '1.02rem' }}>
                    <span>Total</span>
                    <span className="mono tabular-nums" style={{ color: 'var(--primary)' }}>
                      {estimatedTotal.toLocaleString('fr-FR')} FCFA
                    </span>
                  </div>

                  <button type="button" className="btn btn-primary" disabled={submitting} onClick={handleCheckout}>
                    {submitting ? 'Validation...' : user ? 'Commander' : 'Se connecter'}
                  </button>
                </div>
              )}

              {user && commandes.length > 0 && (
                <div style={{ marginTop: '1.35rem', borderTop: '1px solid var(--outline-variant)', paddingTop: '1rem' }}>
                  <h3 style={{ margin: '0 0 0.65rem', fontSize: '0.94rem' }}>Commandes récentes</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {commandes.slice(0, 5).map((cmd) => (
                      <div
                        key={cmd.id}
                        style={{
                          padding: '0.6rem 0.75rem',
                          borderRadius: 'var(--radius-default)',
                          backgroundColor: 'var(--surface-container-low)',
                          border: '1px solid var(--outline-variant)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: '0.84rem'
                        }}
                      >
                        <div>
                          <div className="mono tabular-nums" style={{ fontWeight: 700 }}>
                            {Number(cmd.montant_total).toLocaleString('fr-FR')} FCFA
                          </div>
                          <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--on-surface-variant)' }}>
                            {cmd.statut}
                          </div>
                        </div>
                        {cmd.statut === 'CONFIRMEE' && (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ minHeight: '32px', padding: '0.2rem 0.65rem', fontSize: '0.76rem' }}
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
        </section>
      </div>
    </div>
  );
}
