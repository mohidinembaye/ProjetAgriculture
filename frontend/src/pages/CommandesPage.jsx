import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Lock,
  MapPin,
  Package,
  PackageCheck,
  Phone,
  ShoppingBag,
  ShoppingCart,
  Truck,
  User,
  Wallet,
  XCircle
} from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { humanizeError } from '../utils/humanizeError.js';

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

const PAYMENT_LABELS = {
  LIVRAISON: 'Paiement à la livraison',
  WAVE: 'Wave Mobile Money',
  ORANGE_MONEY: 'Orange Money'
};

const PAYMENT_STATUS_LABELS = {
  A_LA_LIVRAISON: 'À la livraison',
  EN_ATTENTE: 'En attente',
  PAYE: 'Payé',
  PAYEE: 'Payé',
  ECHOUE: 'Échoué',
  REMBOURSE: 'Remboursé'
};

const TIMELINE_STEPS = [
  { key: 'CONFIRMEE', label: 'Confirmée', Icon: CheckCircle2 },
  { key: 'EN_PREPARATION', label: 'En préparation', Icon: Clock },
  { key: 'EXPEDIEE', label: 'Expédiée', Icon: Truck },
  { key: 'LIVREE', label: 'Livrée', Icon: PackageCheck },
  { key: 'RECEPTION_CONFIRMEE', label: 'Reçue', Icon: CheckCircle2 }
];

const STATUS_INDEX = {
  CONFIRMEE: 0,
  EN_PREPARATION: 1,
  EXPEDIEE: 2,
  LIVREE: 3,
  RECEPTION_CONFIRMEE: 4
};

function getOrderLines(cmd) {
  if (Array.isArray(cmd?.lignes) && cmd.lignes.length > 0) return cmd.lignes;
  if (Array.isArray(cmd?.items) && cmd.items.length > 0) return cmd.items;
  return [];
}

function OrderTimeline({ statut }) {
  if (statut === 'ANNULEE') {
    return (
      <div className="order-timeline-cancelled" role="status">
        <XCircle size={14} aria-hidden="true" />
        <span>Commande annulée — stock restitué</span>
      </div>
    );
  }

  const currentIdx = STATUS_INDEX[statut] ?? 0;

  return (
    <ol className="order-timeline" aria-label="Suivi de la commande">
      {TIMELINE_STEPS.map((step, idx) => {
        const done = idx < currentIdx;
        const active = idx === currentIdx;
        const StepIcon = step.Icon;
        return (
          <li
            key={step.key}
            className={`order-timeline-step ${done ? 'is-done' : ''} ${active ? 'is-active' : ''}`}
            aria-current={active ? 'step' : undefined}
          >
            <span className="order-timeline-dot" aria-hidden="true">
              <StepIcon size={12} />
            </span>
            <span className="order-timeline-label">{step.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function CommandesPage({ onNavigate, onRequireAuth, refreshKey = 0 }) {
  const { user, token } = useAuth();
  const { itemCount, openCart } = useCart();
  const toast = useToast();

  const isClient = user?.role === 'CLIENT';
  const [commandes, setCommandes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [confirmCancelId, setConfirmCancelId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const [confirmingReceiptId, setConfirmingReceiptId] = useState(null);
  const [payingOrderId, setPayingOrderId] = useState(null);
  const [payChoice, setPayChoice] = useState({ id: null, fournisseur: 'WAVE' });
  const [payResult, setPayResult] = useState(null);
  const [actionError, setActionError] = useState('');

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
    const activeOrders = commandes.filter((c) => c.statut !== 'ANNULEE');
    const amount = activeOrders.reduce((sum, c) => sum + Number(c.montant_total || 0), 0);
    return {
      total,
      activeCount: activeOrders.length,
      totalAmount: amount
    };
  }, [commandes]);

  async function handleCancelOrder(id) {
    setActionError('');
    setCancellingId(id);
    try {
      await apiRequest(`/api/commandes/${id}/annuler`, { method: 'POST', token });
      toast.success('Commande annulée et stock restitué.');
      setConfirmCancelId(null);
      await loadCommandes();
    } catch (err) {
      setActionError(humanizeError(err).message);
      toast.apiError(err);
    } finally {
      setCancellingId(null);
    }
  }

  async function handleConfirmReceipt(id) {
    setActionError('');
    setConfirmingReceiptId(id);
    try {
      await apiRequest(`/api/commandes/${id}/confirmer-reception`, { method: 'POST', token });
      toast.success('Réception confirmée. Merci pour votre commande.');
      await loadCommandes();
    } catch (err) {
      setActionError(humanizeError(err).message);
      toast.apiError(err);
    } finally {
      setConfirmingReceiptId(null);
    }
  }

  async function handleInitierPaiement(commandeId, fournisseur) {
    setActionError('');
    setPayingOrderId(commandeId);
    try {
      const data = await apiRequest(`/api/paiements/commandes/${commandeId}/initier`, {
        method: 'POST',
        token,
        body: { fournisseur }
      });
      setPayResult({
        commandeId,
        fournisseur,
        reference: data.reference_locale,
        checkoutUrl: data.checkout_url
      });
      setPayChoice({ id: null, fournisseur: 'WAVE' });
      toast.success(`Paiement ${fournisseur === 'WAVE' ? 'Wave' : 'Orange Money'} initié (${data.reference_locale}).`);
      await loadCommandes();
    } catch (err) {
      setActionError(humanizeError(err).message);
      toast.apiError(err);
    } finally {
      setPayingOrderId(null);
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
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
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

      {actionError && (
        <div className="alert-banner alert-error" role="alert" style={{ marginBottom: 0 }}>
          <span>{actionError}</span>
        </div>
      )}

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
            <span>Actives</span>
          </div>
          <div className="orders-kpi-value mono tabular-nums">{kpis.activeCount}</div>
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
        <div className="form-field" style={{ maxWidth: '300px', width: '100%' }}>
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
            <option value="EN_PREPARATION">En préparation</option>
            <option value="EXPEDIEE">Expédiées</option>
            <option value="LIVREE">Livrées</option>
            <option value="RECEPTION_CONFIRMEE">Reçues</option>
            <option value="ANNULEE">Annulées</option>
          </select>
        </div>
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
            const canCancel = cmd.statut === 'CONFIRMEE' || cmd.statut === 'EN_PREPARATION';
            const canConfirmReceipt = cmd.statut === 'LIVREE';
            const canPayMobileMoney = cmd.statut !== 'ANNULEE' && cmd.statut_paiement === 'EN_ATTENTE';
            const hasDeliveryInfo =
              cmd.destinataire_nom || cmd.telephone || cmd.region || cmd.adresse_livraison || cmd.mode_paiement;

            return (
              <article key={cmd.id} className="card order-card">
                <div className="order-card-top">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                      <strong className="mono" style={{ fontSize: '0.94rem', color: 'var(--on-surface)' }}>
                        REF #{refShort}
                      </strong>
                    </div>
                    <span style={{ fontSize: '0.8rem', color: 'var(--on-surface-variant)' }}>
                      {formatOrderDate(cmd.created_at || cmd.date_commande)}
                    </span>
                  </div>

                  <div className="order-card-amount">
                    <strong className="mono tabular-nums" style={{ fontSize: '1.12rem', color: 'var(--primary)' }}>
                      {Number(cmd.montant_total || 0).toLocaleString('fr-FR')} FCFA
                    </strong>
                  </div>
                </div>

                <OrderTimeline statut={cmd.statut} />

                {hasDeliveryInfo && (
                  <div className="order-delivery-meta">
                    {cmd.destinataire_nom && (
                      <span className="order-meta-chip">
                        <User size={13} aria-hidden="true" />
                        <span>{cmd.destinataire_nom}</span>
                      </span>
                    )}
                    {cmd.telephone && (
                      <span className="order-meta-chip mono">
                        <Phone size={13} aria-hidden="true" />
                        <span>{cmd.telephone}</span>
                      </span>
                    )}
                    {(cmd.region || cmd.adresse_livraison) && (
                      <span className="order-meta-chip">
                        <MapPin size={13} aria-hidden="true" />
                        <span>
                          {[cmd.region, cmd.adresse_livraison].filter(Boolean).join(' — ')}
                        </span>
                      </span>
                    )}
                    {cmd.mode_paiement && (
                      <span className="order-meta-chip">
                        <CreditCard size={13} aria-hidden="true" />
                        <span>
                          {PAYMENT_LABELS[cmd.mode_paiement] || cmd.mode_paiement}
                          {cmd.statut_paiement
                            ? ` — ${PAYMENT_STATUS_LABELS[cmd.statut_paiement] || cmd.statut_paiement}`
                            : ''}
                        </span>
                      </span>
                    )}
                  </div>
                )}

                {lines.length > 0 && (
                  <div className="order-card-items">
                    {lines.map((line, idx) => {
                      const label = line.titre || line.produit_titre || line.nom || `Lot ${String(line.produit_id || idx + 1).slice(0, 6)}`;
                      const qty = Number(line.quantite || 0);
                      const unitPrice = Number(line.prix_unitaire || 0);
                      const lineTotal = Number(line.sous_total || 0) || (unitPrice > 0 ? unitPrice * qty : 0);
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

                {(canConfirmReceipt || canCancel || canPayMobileMoney) && (
                  <div className="order-card-actions" style={{ flexWrap: 'wrap', gap: '0.55rem' }}>
                    {canPayMobileMoney && payChoice.id !== cmd.id && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ minHeight: '40px', padding: '0.35rem 0.95rem', fontSize: '0.82rem' }}
                        onClick={() => setPayChoice({ id: cmd.id, fournisseur: cmd.mode_paiement === 'ORANGE_MONEY' ? 'ORANGE_MONEY' : 'WAVE' })}
                      >
                        <CreditCard size={15} aria-hidden="true" />
                        <span>Payer (Wave / OM)</span>
                      </button>
                    )}

                    {canPayMobileMoney && payChoice.id === cmd.id && (
                      <div className="order-cancel-confirm" role="region" aria-label="Choisir le mode de paiement mobile">
                        <label htmlFor={`pay-provider-${cmd.id}`} style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                          Mode
                        </label>
                        <select
                          id={`pay-provider-${cmd.id}`}
                          className="input"
                          style={{ minHeight: '36px', maxWidth: '170px', fontSize: '0.8rem' }}
                          value={payChoice.fournisseur}
                          onChange={(e) => setPayChoice((prev) => ({ ...prev, fournisseur: e.target.value }))}
                        >
                          <option value="WAVE">Wave Mobile Money</option>
                          <option value="ORANGE_MONEY">Orange Money</option>
                        </select>
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ minHeight: '36px', padding: '0.25rem 0.8rem', fontSize: '0.78rem' }}
                          disabled={payingOrderId === cmd.id}
                          onClick={() => handleInitierPaiement(cmd.id, payChoice.fournisseur)}
                        >
                          {payingOrderId === cmd.id ? 'Initiation...' : 'Confirmer'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ minHeight: '36px', padding: '0.25rem 0.7rem', fontSize: '0.78rem' }}
                          disabled={payingOrderId === cmd.id}
                          onClick={() => setPayChoice({ id: null, fournisseur: 'WAVE' })}
                        >
                          Fermer
                        </button>
                      </div>
                    )}

                    {payResult && payResult.commandeId === cmd.id && (
                      <div
                        className="alert-banner alert-info"
                        style={{ width: '100%', marginBottom: 0, fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}
                      >
                        <span>
                          Paiement simulé initié ({payResult.fournisseur}) — Réf. <strong className="mono">{payResult.reference}</strong>
                        </span>
                      </div>
                    )}

                    {canConfirmReceipt && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ minHeight: '40px', padding: '0.35rem 0.95rem', fontSize: '0.82rem' }}
                        disabled={confirmingReceiptId === cmd.id}
                        onClick={() => handleConfirmReceipt(cmd.id)}
                      >
                        <PackageCheck size={15} aria-hidden="true" />
                        <span>{confirmingReceiptId === cmd.id ? 'Confirmation...' : 'Confirmer la réception'}</span>
                      </button>
                    )}

                    {canCancel && confirmCancelId !== cmd.id && (
                      <button
                        type="button"
                        className="btn btn-danger-outline"
                        style={{ minHeight: '40px', padding: '0.35rem 0.9rem', fontSize: '0.82rem' }}
                        onClick={() => setConfirmCancelId(cmd.id)}
                      >
                        <XCircle size={15} aria-hidden="true" />
                        <span>Annuler</span>
                      </button>
                    )}

                    {canCancel && confirmCancelId === cmd.id && (
                      <div className="order-cancel-confirm" role="alertdialog" aria-label="Confirmer l'annulation">
                        <span style={{ fontSize: '0.8rem', color: 'var(--on-surface)' }}>
                          Confirmer l’annulation ?
                        </span>
                        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ minHeight: '36px', padding: '0.25rem 0.75rem', fontSize: '0.78rem' }}
                            disabled={cancellingId === cmd.id}
                            onClick={() => setConfirmCancelId(null)}
                          >
                            Conserver
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger-outline"
                            style={{ minHeight: '36px', padding: '0.25rem 0.75rem', fontSize: '0.78rem' }}
                            disabled={cancellingId === cmd.id}
                            onClick={() => handleCancelOrder(cmd.id)}
                          >
                            <XCircle size={14} aria-hidden="true" />
                            <span>{cancellingId === cmd.id ? 'Annulation...' : 'Oui, annuler'}</span>
                          </button>
                        </div>
                      </div>
                    )}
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
