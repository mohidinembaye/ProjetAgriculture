import React, { useEffect, useMemo, useState } from 'react';
import {
  Apple,
  ArrowRight,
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
  ShoppingBag,
  ShoppingCart,
  Sprout,
  Tag,
  Wheat
} from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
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

function ProductCard({ produit, onAdd }) {
  const primaryImg = getProductPrimaryImage(produit);
  const fallbackImg = getProductFallbackImage(produit);

  return (
    <article className="product-card">
      <div>
        <div className="product-media">
          <SmartImage
            src={primaryImg}
            fallbackSrc={fallbackImg}
            alt={produit.titre}
            style={{ width: '100%', height: '100%' }}
          />
          <span
            className="badge mono"
            style={{
              position: 'absolute',
              top: '0.65rem',
              left: '0.65rem',
              background: produit.stock_disponible <= 0 ? 'var(--error)' : 'rgba(14, 23, 20, 0.84)',
              color: '#FFFFFF',
              borderColor: 'transparent'
            }}
          >
            {produit.stock_disponible <= 0
              ? 'Rupture'
              : `${produit.stock_disponible} ${produit.unite}`}
          </span>
        </div>

        <div style={{ padding: '1rem 1.15rem 0.65rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
            <MapPin size={12} aria-hidden="true" />
            {produit.region}
          </span>
          <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--on-surface)' }}>{produit.titre}</h3>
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
            {Number(produit.prix_unitaire).toLocaleString('fr-FR')} FCFA
          </strong>
          <span style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>/{produit.unite}</span>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          style={{ minHeight: '42px', padding: '0.4rem 0.9rem', fontSize: '0.84rem' }}
          disabled={produit.stock_disponible <= 0}
          onClick={() => onAdd(produit)}
        >
          <ShoppingCart size={14} aria-hidden="true" />
          <span>{produit.stock_disponible > 0 ? 'Ajouter' : 'Épuisé'}</span>
        </button>
      </footer>
    </article>
  );
}

export function BoutiquePage({ view = 'home', onNavigate, refreshKey = 0 }) {
  const { user, token } = useAuth();
  const { addToCart, itemCount, openCart } = useCart();
  const toast = useToast();

  const [allProduits, setAllProduits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedRegion, setSelectedRegion] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [commandes, setCommandes] = useState([]);
  const [ambientPaused, setAmbientPaused] = useState(false);

  const isCatalog = view === 'catalog';

  async function loadProduits(showToast = false) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (isCatalog && selectedCategory) params.set('categorie', selectedCategory);
      if (selectedRegion) params.set('region', selectedRegion);
      if (isCatalog && statusFilter === 'IN_STOCK') params.set('en_stock', 'true');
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
  }, [view, selectedCategory, selectedRegion, statusFilter, refreshKey]);

  useEffect(() => {
    loadCommandes();
  }, [token, refreshKey]);

  const produits = useMemo(() => {
    return allProduits.filter((p) => {
      if (!isCatalog) return true;
      if (statusFilter === 'IN_STOCK') return Number(p.stock_disponible) > 0;
      if (statusFilter === 'LIMITED') return Number(p.stock_disponible) > 0 && Boolean(p.alerte_seuil_bas);
      if (statusFilter === 'BUDGET') return Number(p.prix_unitaire) <= 600;
      return true;
    });
  }, [allProduits, statusFilter, isCatalog]);

  const featuredProduits = useMemo(() => {
    const inStock = produits.filter((p) => Number(p.stock_disponible) > 0);
    return (inStock.length > 0 ? inStock : produits).slice(0, 3);
  }, [produits]);

  async function handleCancelOrder(id) {
    try {
      await apiRequest(`/api/commandes/${id}/annuler`, { method: 'POST', token });
      toast.success('Commande annulée et stock restitué.');
      await Promise.all([loadProduits(), loadCommandes()]);
    } catch (err) {
      toast.apiError(err);
    }
  }

  const totalStock = allProduits.reduce((sum, p) => sum + Number(p.stock_disponible || 0), 0);
  const activeWeatherRegion = selectedRegion || user?.region || 'Thiès';

  if (isCatalog) {
    return (
      <div className="page-container" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
        <header className="page-header" style={{ marginBottom: 0 }}>
          <div>
            <h1 className="page-title">Catalogue des récoltes</h1>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.88rem', color: 'var(--on-surface-variant)' }}>
              {produits.length} lot(s) certifié(s) disponibles • Commande vérifiée via le panier
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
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
            <button type="button" className="btn btn-primary" onClick={openCart}>
              <ShoppingCart size={15} aria-hidden="true" />
              <span>Panier ({itemCount})</span>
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
                  onClick={() => setSelectedRegion(active ? '' : z.region)}
                >
                  {z.region}
                </button>
              );
            })}
          </div>
        </div>

        {loading ? (
          <div className="product-grid">
            {[1, 2, 3, 4, 5, 6].map((n) => (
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
            {produits.map((p) => (
              <ProductCard key={p.id} produit={p} onAdd={addToCart} />
            ))}
          </div>
        )}

        {user && commandes.length > 0 && (
          <section className="card" aria-label="Mes commandes récentes">
            <h2 style={{ margin: '0 0 0.85rem', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <ShoppingBag size={18} color="var(--primary)" aria-hidden="true" />
              <span>Mes commandes récentes</span>
            </h2>
            <div style={{ display: 'grid', gap: '0.6rem' }}>
              {commandes.slice(0, 6).map((cmd) => (
                <div
                  key={cmd.id}
                  style={{
                    padding: '0.7rem 0.9rem',
                    borderRadius: 'var(--radius-default)',
                    backgroundColor: 'var(--surface-container-low)',
                    border: '1px solid var(--outline-variant)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.5rem',
                    fontSize: '0.86rem'
                  }}
                >
                  <div>
                    <div className="mono tabular-nums" style={{ fontWeight: 700, color: 'var(--on-surface)' }}>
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
                      style={{ minHeight: '38px', padding: '0.25rem 0.8rem', fontSize: '0.8rem' }}
                      onClick={() => handleCancelOrder(cmd.id)}
                    >
                      Annuler
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  // Vue Accueil : Hero immersif + Carte/Météo + Produits phares uniquement
  return (
    <div>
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
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onNavigate?.('catalogue')}
              >
                <ShoppingBag size={16} aria-hidden="true" />
                <span>Explorer le catalogue</span>
              </button>
              <a href="#carte-meteo-senegal" className="glass-pill" style={{ minHeight: '44px', padding: '0.5rem 1.05rem', textDecoration: 'none' }}>
                <Compass size={15} aria-hidden="true" />
                <span>Carte météo</span>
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

          <div className="bento-5 hero-kpi-grid">
            <div className="glass-card-dark hero-float-card hero-float-card--1 hero-kpi-span-2" style={{ padding: '1.15rem' }}>
              <div style={{ fontSize: '0.72rem', color: 'rgba(246,248,247,0.88)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Stock certifié disponible
              </div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.85rem', marginTop: '0.2rem' }}>
                {totalStock > 0 ? `${totalStock.toLocaleString('fr-FR')} kg` : '14 820 kg'}
              </div>
            </div>

            <div className="glass-card-dark hero-float-card hero-float-card--2" style={{ padding: '1rem' }}>
              <div style={{ fontSize: '0.72rem', color: 'rgba(246,248,247,0.88)' }}>Lots en vente</div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.5rem', marginTop: '0.15rem' }}>
                {allProduits.length}
              </div>
            </div>

            <div className="glass-card-dark hero-float-card hero-float-card--3" style={{ padding: '1rem' }}>
              <div style={{ fontSize: '0.72rem', color: 'rgba(246,248,247,0.88)' }}>Zones suivies</div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.5rem', marginTop: '0.15rem' }}>
                6 régions
              </div>
            </div>
          </div>
        </div>
        <LiquidWaveDivider variant="hero" />
      </AmbientVideoBg>

      <div className="page-container" style={{ display: 'flex', flexDirection: 'column', gap: '2.2rem' }}>
        {/* Produits phares uniquement sur l'Accueil */}
        <section aria-label="Produits phares" style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
          <header className="page-header" style={{ marginBottom: 0 }}>
            <div>
              <h2 className="page-title">Produits phares</h2>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.88rem', color: 'var(--on-surface-variant)' }}>
                Sélection du moment issue des zones agricoles suivies.
              </p>
            </div>
            <button type="button" className="btn btn-primary" onClick={() => onNavigate?.('catalogue')}>
              <span>Voir tout le catalogue</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </header>

          {loading ? (
            <div className="product-grid">
              {[1, 2, 3].map((n) => (
                <div key={n} className="product-card" style={{ minHeight: 280 }}>
                  <div className="smart-image-wrap loading" style={{ height: 192 }} />
                </div>
              ))}
            </div>
          ) : (
            <div className="product-grid">
              {featuredProduits.map((p) => (
                <ProductCard key={p.id} produit={p} onAdd={addToCart} />
              ))}
            </div>
          )}
        </section>

        {/* Carte Interactive + Météo 7 jours */}
        <section id="carte-meteo-senegal" className="bento-grid" aria-label="Carte et météo">
          <div className="card bento-7">
            <SenegalAgroMap
              produits={allProduits}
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
      </div>
    </div>
  );
}
