import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Lock,
  Package,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  Wallet,
  XCircle
} from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

function formatOrderDate(value) {
  if (!value) return 'Date inconnue';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date inconnue';
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

const ROLE_LABELS = {
  AGRICULTEUR: 'Agriculteur',
  AGENT_TERRAIN: 'Agent de terrain',
  ADMIN: 'Administrateur',
  CLIENT: 'Client'
};

function getOrderLines(cmd) {
  if (Array.isArray(cmd?.lignes) && cmd.lignes.length > 0) return cmd.lignes;
  if (Array.isArray(cmd?.items) && cmd.items.length > 0) return cmd.items;
  return [];
}

export function CommandesPage({ onNavigate, onRequireAuth, refreshKey = 0 }) {
  const { user, token } = useAuth();
  const { itemCount, openCart } = useCart();
  const toast = useToast();

  const isClient = user?.role === 'CLIENT';
  const [commandes, setCommandes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [cancellingId, setCancellingId] = useState(null);

  async function loadCommandes(showToast = false) {
    if (!token || !isClient) {
      setCommandes([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest('/api/commandes', { token });
      setCommandes(data.commandes || []);
      if (showToast) toast.info('Liste des commandes actualisée.');
    } catch (err) {
      toast.apiError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCommandes();
  }, [token, isClient, refreshKey]);

  const filteredCommandes = useMemo(() => {
    if (statusFilter === 'ALL') return commandes;
    return commandes.filter((cmd) => cmd.statut === statusFilter);
  }, [commandes, statusFilter]);

  const kpis = useMemo(() => {
    const total = commandes.length;
    const confirmed = commandes.filter((c) => c.statut === 'CONFIRMEE');
    const amount = confirmed.reduce((sum, c) => sum + Number(c.montant_total || 0), 0);
    return {
      total,
      confirmedCount: confirmed.length,
      totalAmount: amount
    };
  }, [commandes]);

  async function handleCancelOrder(id) {
    setCancellingId(id);
    try {
      await apiRequest(`/api/commandes/${id}/annuler`, { method: 'POST', token });
      toast.success('Commande annulée et stock restitué.');
      await loadCommandes();
    } catch (err) {
      toast.apiError(err);
    } finally {
      setCancellingId(null);
    }
  }

  if (!isClient) {
    return (
      <div className="orders-page">
        <div className="card orders-restricted-card">
          <span className="brand-mark" style={{ width: 46, height: 46 }}>
            <Lock size={22} aria-hidden="true" />
          </span>
          <h1 className="page-title" style={{ textAlign: 'center' }}>
            Espace Commandes réservé aux Clients
          </h1>
          <p style={{ margin: 0, maxWidth: '46ch', textAlign: 'center', color: 'var(--on-surface-variant)', fontSize: '0.92rem' }}>
            {user
              ? `Votre compte actuel (${ROLE_LABELS[user.role] || user.role}) n'est pas un compte Client. Seuls les comptes Client disposent d'un panier et d'un historique de commandes.`
              : 'Connectez-vous ou créez un compte Client pour passer commande sur la boutique et suivre vos livraisons.'}
          </p>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', justifyContent: 'center' }}>
            {!user && (
              <button type="button" className="btn btn-primary" onClick={() => onRequireAuth?.()}>
                <ShoppingBag size={16} aria-hidden="true" />
                <span>Se connecter en tant que Client</span>
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={() => onNavigate?.('catalogue')}>
              <span>Aller au catalogue</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="orders-page">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Package size={24} color="var(--primary)" aria-hidden="true" />
            <span>Mes commandes</span>
          </h1>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.88rem', color: 'var(--on-surface-variant)' }}>
            {commandes.length} commande(s) enregistrée(s) sur votre compte Client
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={() => loadCommandes(true)}>
            <RefreshCw size={15} aria-hidden="true" />
            <span>Actualiser</span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => onNavigate?.('catalogue')}>
            <ShoppingBag size={15} aria-hidden="true" />
            <span>Aller au catalogue</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={openCart}>
            <ShoppingCart size={15} aria-hidden="true" />
            <span>Ouvrir le panier ({itemCount})</span>
          </button>
        </div>
      </header>

      {/* 3 mini-KPI */}
      <section className="orders-kpi-grid" aria-label="Synthèse des commandes">
        <div className="card orders-kpi-card">
          <div className="orders-kpi-label">
            <Package size={15} color="var(--primary)" aria-hidden="true" />
            <span>Total commandes</span>
          </div>
          <div className="orders-kpi-value mono tabular-nums">{kpis.total}</div>
        </div>

        <div className="card orders-kpi-card">
          <div className="orders-kpi-label">
            <CheckCircle2 size={15} color="var(--primary)" aria-hidden="true" />
            <span>Confirmées</span>
          </div>
          <div className="orders-kpi-value mono tabular-nums">{kpis.confirmedCount}</div>
        </div>

        <div className="card orders-kpi-card">
          <div className="orders-kpi-label">
            <Wallet size={15} color="var(--primary)" aria-hidden="true" />
            <span>Montant cumulé</span>
          </div>
          <div className="orders-kpi-value mono tabular-nums">
            {kpis.totalAmount.toLocaleString('fr-FR')} FCFA
          </div>
        </div>
      </section>

      {/* Filtre par statut */}
      <div className="card orders-filter-bar">
        <div className="form-field" style={{ maxWidth: '280px', width: '100%' }}>
          <label htmlFor="orders-status-filter">
            <Clock size={14} aria-hidden="true" /> Filtrer par statut
          </label>
          <select
            id="orders-status-filter"
            className="input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">Toutes</option>
            <option value="CONFIRMEE">Confirmées</option>
            <option value="ANNULEE">Annulées</option>
          </select>
        </div>
        <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--on-surface-variant)' }}>
          {filteredCommandes.length} affichée(s)
        </span>
      </div>

      {/* Liste des commandes */}
      {loading ? (
        <div className="orders-list">
          {[1, 2, 3].map((n) => (
            <div key={n} className="card order-card" style={{ minHeight: 112 }}>
              <div className="smart-image-wrap loading" style={{ height: 18, width: '35%', borderRadius: 6 }} />
              <div className="smart-image-wrap loading" style={{ height: 14, width: '55%', borderRadius: 6, marginTop: 12 }} />
            </div>
          ))}
        </div>
      ) : filteredCommandes.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.4rem 1.5rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.8rem' }}>
          <Package size={34} color="var(--on-surface-variant)" aria-hidden="true" />
          <strong style={{ color: 'var(--on-surface)' }}>
            {commandes.length === 0 ? 'Aucune commande pour le moment' : 'Aucune commande pour ce statut'}
          </strong>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--on-surface-variant)', maxWidth: '38ch' }}>
            {commandes.length === 0
              ? 'Parcourez notre catalogue de récoltes certifiées et ajoutez vos premiers produits au panier.'
              : 'Changez le filtre de statut pour consulter vos autres commandes.'}
          </p>
          {commandes.length === 0 ? (
            <button type="button" className="btn btn-primary" onClick={() => onNavigate?.('catalogue')}>
              <ShoppingBag size={16} aria-hidden="true" />
              <span>Explorer le catalogue</span>
            </button>
          ) : (
            <button type="button" className="btn btn-secondary" onClick={() => setStatusFilter('ALL')}>
              Afficher toutes les commandes
            </button>
          )}
        </div>
      ) : (
        <div className="orders-list">
          {filteredCommandes.map((cmd) => {
            const refShort = String(cmd.id || '').slice(0, 8).toUpperCase() || 'CMD';
            const lines = getOrderLines(cmd);
            return (
              <article key={cmd.id} className="card order-card">
                <div className="order-card-top">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                      <strong className="mono" style={{ fontSize: '0.94rem', color: 'var(--on-surface)' }}>
                        REF #{refShort}
                      </strong>
                      <StatusBadge status={cmd.statut} />
                    </div>
                    <span style={{ fontSize: '0.8rem', color: 'var(--on-surface-variant)' }}>
                      {formatOrderDate(cmd.created_at || cmd.date_commande)}
                    </span>
                  </div>

                  <div className="order-card-amount">
                    <span style={{ fontSize: '0.72rem', color: 'var(--on-surface-variant)', textTransform: 'uppercase' }}>
                      Montant total
                    </span>
                    <strong className="mono tabular-nums" style={{ fontSize: '1.12rem', color: 'var(--primary)' }}>
                      {Number(cmd.montant_total || 0).toLocaleString('fr-FR')} FCFA
                    </strong>
                  </div>
                </div>

                {lines.length > 0 && (
                  <div className="order-card-items">
                    {lines.map((line, idx) => {
                      const label = line.titre || line.produit_titre || line.nom || `Lot ${String(line.produit_id || idx + 1).slice(0, 6)}`;
                      const qty = Number(line.quantite || 0);
                      const unitPrice = Number(line.prix_unitaire || 0);
                      const lineTotal = unitPrice > 0 ? unitPrice * qty : Number(line.sous_total || 0);
                      return (
                        <div key={`${cmd.id}-${line.produit_id || idx}`} className="order-item-row">
                          <span style={{ color: 'var(--on-surface)' }}>
                            <span className="mono" style={{ fontWeight: 700 }}>{qty}×</span> {label}
                          </span>
                          {lineTotal > 0 && (
                            <span className="mono tabular-nums" style={{ color: 'var(--on-surface-variant)', fontSize: '0.82rem' }}>
                              {lineTotal.toLocaleString('fr-FR')} FCFA
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {cmd.statut === 'CONFIRMEE' && (
                  <div className="order-card-actions">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: '40px', padding: '0.35rem 0.9rem', fontSize: '0.82rem' }}
                      disabled={cancellingId === cmd.id}
                      onClick={() => handleCancelOrder(cmd.id)}
                    >
                      <XCircle size={15} aria-hidden="true" />
                      <span>{cancellingId === cmd.id ? 'Annulation...' : 'Annuler'}</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
