import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  Lock,
  PlusCircle,
  ShieldOff,
  X
} from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { SmartImage } from '../components/SmartImage.jsx';
import { getSignalementPrimaryImage } from '../utils/media.js';
import { SENEGAL_ZONES } from '../utils/senegalRegions.js';
import { humanizeError } from '../utils/humanizeError.js';

const MARKET_CROPS = [
  { id: 'MAIS', label: 'Maïs' },
  { id: 'MIL', label: 'Mil' },
  { id: 'RIZ', label: 'Riz' },
  { id: 'ARACHIDE', label: 'Arachide' },
  { id: 'TOMATE', label: 'Tomate' },
  { id: 'OIGNON', label: 'Oignon' },
  { id: 'MANGUE', label: 'Mangue' }
];

function getMarketCropLabel(code) {
  if (!code) return '—';
  return MARKET_CROPS.find((c) => c.id === String(code).toUpperCase())?.label || code;
}

function getTodayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

const QUEUE_STATUS_OPTIONS = [
  { value: '', label: 'Tous' },
  { value: 'SIGNALE', label: 'À prendre' },
  { value: 'ASSIGNE', label: 'Assignés' },
  { value: 'COLLECTE_STOCKEE', label: 'À publier' },
  { value: 'EN_VENTE', label: 'En vente' },
  { value: 'REJETE', label: 'Rejetés' }
];

const QUICK_REJECTION_MOTIFS = [
  'Qualité non conforme au calibrage',
  'Lot inaccessible lors du passage',
  'Quantité insuffisante pour collecte',
  'Lot endommagé'
];

function StockTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  return (
    <div className="recharts-glass-tooltip">
      <div style={{ fontWeight: 700, color: '#10B981' }}>{item?.fullTitle || label}</div>
      <div className="mono" style={{ fontSize: '0.78rem', marginTop: '0.18rem' }}>
        Stock : <strong>{item?.stock_disponible} {item?.unite || 'kg'}</strong> (seuil {item?.seuil_alerte})
      </div>
    </div>
  );
}

const AGENT_SECTION_META = {
  dashboard: { title: 'Tableau de bord' },
  file: { title: 'Collectes' },
  livraisons: { title: 'Livraisons' },
  stock: { title: 'Stock & Mouvements' },
  audit: { title: 'Mon audit' }
};

function formatAuditResult(val) {
  if (val === 'SUCCES') return 'Succès';
  if (val === 'ECHEC') return 'Échec';
  return val || '—';
}

export function AgentTerrainPage({ onRequireAuth, activeTab, onTabChange }) {
  const { user, token } = useAuth();
  const toast = useToast();

  const [internalTab, setInternalTab] = useState('dashboard');
  const tab = activeTab || internalTab;
  const setTab = onTabChange || setInternalTab;
  const sectionMeta = AGENT_SECTION_META[tab] || AGENT_SECTION_META.dashboard;
  const [statusFilter, setStatusFilter] = useState('');
  const [signalements, setSignalements] = useState([]);
  const [stockProduits, setStockProduits] = useState([]);
  const [alertesSeuil, setAlertesSeuil] = useState([]);
  const [mouvements, setMouvements] = useState([]);
  const [mesAudits, setMesAudits] = useState([]);
  const [commandes, setCommandes] = useState([]);
  const [paiementsAgri, setPaiementsAgri] = useState([]);
  const [payingAgriId, setPayingAgriId] = useState(null);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);

  const [modal, setModal] = useState(null);
  const [modalInput, setModalInput] = useState('');
  const [modalError, setModalError] = useState('');
  const [submittingModal, setSubmittingModal] = useState(false);

  const [ajustement, setAjustement] = useState({
    produit_id: '',
    type_mouvement: 'AJUSTEMENT',
    quantite_delta: '',
    motif: ''
  });
  const [ajustementFeedback, setAjustementFeedback] = useState(null);
  const [actionError, setActionError] = useState('');

  const [releves, setReleves] = useState([]);
  const [releveForm, setReleveForm] = useState({
    region: user?.region || 'Thiès',
    culture: 'OIGNON',
    marche: '',
    prix_fcfa_kg: '',
    date_releve: getTodayIsoDate()
  });
  const [submittingReleve, setSubmittingReleve] = useState(false);
  const [releveFeedback, setReleveFeedback] = useState(null);

  const isAllowed = user?.role === 'AGENT_TERRAIN';

  async function loadAll() {
    if (!token || !isAllowed) return;
    try {
      const [sigData, stkData, alrData, mvtData, audData, cmdData, relData, paData] = await Promise.all([
        apiRequest('/api/signalements', { token }),
        apiRequest('/api/stock', { token }),
        apiRequest('/api/stock/alertes-seuil', { token }),
        apiRequest('/api/stock/mouvements', { token }),
        apiRequest('/api/signalements/audit/mes-collectes', { token }).catch(() => ({ audits: [] })),
        apiRequest('/api/commandes', { token }).catch(() => ({ commandes: [] })),
        apiRequest('/api/marches/releves', { token }).catch(() => ({ releves: [] })),
        apiRequest('/api/paiements-agriculteurs', { token }).catch(() => ({ paiements: [] }))
      ]);
      setSignalements(sigData.signalements || []);
      setStockProduits(stkData.produits || []);
      setAlertesSeuil(alrData.produits || []);
      setMouvements(mvtData.mouvements || []);
      setMesAudits(audData.audits || []);
      setCommandes(cmdData.commandes || []);
      setReleves(relData.releves || relData.items || []);
      setPaiementsAgri(paData.paiements || []);
    } catch (err) {
      toast.apiError(err);
    }
  }

  useEffect(() => {
    loadAll();
  }, [token, isAllowed]);

  useEffect(() => {
    if (!modal) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submittingModal) setModal(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [modal, submittingModal]);

  const filteredSignalements = useMemo(() => {
    if (!statusFilter) return signalements;
    return signalements.filter((s) => s.statut === statusFilter);
  }, [signalements, statusFilter]);

  const stockChartData = useMemo(() => {
    return stockProduits.slice(0, 10).map((p) => ({
      name: p.titre.length > 14 ? `${p.titre.slice(0, 14)}…` : p.titre,
      fullTitle: p.titre,
      stock_disponible: Number(p.stock_disponible || 0),
      seuil_alerte: Number(p.seuil_alerte || 10),
      unite: p.unite || 'kg',
      alerte: Boolean(p.alerte_seuil_bas)
    }));
  }, [stockProduits]);

  const avgThreshold = useMemo(() => {
    if (stockChartData.length === 0) return 10;
    return Math.round(stockChartData.reduce((acc, item) => acc + item.seuil_alerte, 0) / stockChartData.length);
  }, [stockChartData]);

  if (!user) {
    return (
      <div className="card" style={{ maxWidth: '520px', margin: '1.5rem auto', textAlign: 'center', padding: '2.2rem 1.8rem' }}>
        <span className="brand-mark" style={{ margin: '0 auto 0.9rem', width: 46, height: 46 }}>
          <Lock size={20} />
        </span>
        <h2 style={{ margin: '0 0 0.45rem' }}>Collectes &amp; Stock</h2>
        <p style={{ margin: '0 0 1.25rem', color: 'var(--on-surface-variant)' }}>
          Connectez-vous pour gérer les collectes et les stocks.
        </p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Se connecter
        </button>
      </div>
    );
  }

  if (!isAllowed) {
    return (
      <div className="alert-banner alert-warning" role="alert" style={{ marginBottom: 0 }}>
        <ShieldOff size={18} />
        <span>La gestion des collectes et de la mise en vente est réservée exclusivement aux agents de terrain.</span>
      </div>
    );
  }

  function openWorkflowModal(type, sig) {
    setModal({ type, sig });
    setModalError('');
    if (type === 'collecter') setModalInput(String(sig.quantite_estimee || 100));
    else if (type === 'publier') setModalInput(String(sig.prix_souhaite || 500));
    else setModalInput('');
  }

  async function handleAssigner(id) {
    setActionError('');
    try {
      await apiRequest(`/api/signalements/${id}/assigner`, { method: 'PATCH', token });
      toast.success('Lot pris en charge.');
      await loadAll();
    } catch (err) {
      setActionError(humanizeError(err).message);
      toast.apiError(err);
    }
  }

  async function handleSignalerPaye(id) {
    setActionError('');
    setPayingAgriId(id);
    try {
      await apiRequest(`/api/paiements-agriculteurs/${id}/payer`, {
        method: 'PATCH',
        token,
        body: { note_paiement: 'Paiement confirmé sur le terrain par l\'agent collecteur' }
      });
      toast.success('Paiement producteur signalé comme payé.');
      await loadAll();
    } catch (err) {
      setActionError(humanizeError(err).message);
      toast.apiError(err);
    } finally {
      setPayingAgriId(null);
    }
  }

  async function handleModalSubmit(e) {
    e.preventDefault();
    if (!modal) return;
    if (modal.type === 'rejeter' && !modalInput.trim()) {
      setModalError('Indiquez un motif de rejet.');
      return;
    }
    if ((modal.type === 'collecter' || modal.type === 'publier') && (!Number.isFinite(Number(modalInput)) || Number(modalInput) <= 0)) {
      setModalError('Saisissez une valeur positive.');
      return;
    }
    setModalError('');
    setSubmittingModal(true);
    try {
      if (modal.type === 'collecter') {
        await apiRequest(`/api/signalements/${modal.sig.id}/collecter`, {
          method: 'PATCH',
          token,
          body: { quantite_collectee: Number(modalInput) }
        });
        toast.success('Collecte enregistrée en stock.');
      } else if (modal.type === 'rejeter') {
        await apiRequest(`/api/signalements/${modal.sig.id}/rejeter`, {
          method: 'PATCH',
          token,
          body: { motif_rejet: modalInput.trim() }
        });
        toast.info('Lot rejeté.');
      } else if (modal.type === 'publier') {
        await apiRequest(`/api/signalements/${modal.sig.id}/publier`, {
          method: 'PATCH',
          token,
          body: { prix_unitaire: Number(modalInput) }
        });
        toast.success('Lot publié en boutique.');
      }
      setModal(null);
      setModalInput('');
      setModalError('');
      await loadAll();
    } catch (err) {
      setModalError(humanizeError(err).message);
      toast.apiError(err);
    } finally {
      setSubmittingModal(false);
    }
  }

  async function handleCreateReleve(e) {
    e.preventDefault();
    const prix = Number(releveForm.prix_fcfa_kg);
    if (!releveForm.marche.trim()) {
      setReleveFeedback({ type: 'error', text: 'Indiquez le nom du marché.' });
      return;
    }
    if (!Number.isFinite(prix) || prix < 10) {
      setReleveFeedback({ type: 'error', text: 'Prix minimum : 10 FCFA/kg.' });
      return;
    }
    setReleveFeedback(null);
    setSubmittingReleve(true);
    try {
      const res = await apiRequest('/api/marches/releves', {
        method: 'POST',
        token,
        body: {
          region: releveForm.region,
          culture: releveForm.culture,
          marche: releveForm.marche.trim(),
          prix_kg: prix,
          date_releve: releveForm.date_releve
        }
      });
      const created = res.releve || res.item || {
        id: `local-${Date.now()}`,
        region: releveForm.region,
        culture: releveForm.culture,
        marche: releveForm.marche.trim(),
        prix_kg: prix,
        date_releve: releveForm.date_releve
      };
      setReleves((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
      setReleveForm((prev) => ({ ...prev, marche: '', prix_fcfa_kg: '' }));
      setReleveFeedback({ type: 'success', text: 'Relevé enregistré.' });
      toast.success('Relevé enregistré.');
    } catch (err) {
      setReleveFeedback({ type: 'error', text: humanizeError(err).message });
      toast.apiError(err);
    } finally {
      setSubmittingReleve(false);
    }
  }

  async function handleOrderStatut(orderId, nextStatut, label) {
    setActionError('');
    setUpdatingOrderId(orderId);
    try {
      await apiRequest(`/api/commandes/${orderId}/statut`, {
        method: 'PATCH',
        token,
        body: { statut: nextStatut }
      });
      toast.success(`Commande passée à : ${label}.`);
      await loadAll();
    } catch (err) {
      setActionError(humanizeError(err).message);
      toast.apiError(err);
    } finally {
      setUpdatingOrderId(null);
    }
  }

  async function handleAjustement(e) {
    e.preventDefault();
    setAjustementFeedback(null);
    try {
      await apiRequest('/api/stock/ajustements', {
        method: 'POST',
        token,
        body: {
          produit_id: ajustement.produit_id,
          type_mouvement: ajustement.type_mouvement,
          quantite_delta: Number(ajustement.quantite_delta),
          motif: ajustement.motif
        }
      });
      setAjustement({ produit_id: '', type_mouvement: 'AJUSTEMENT', quantite_delta: '', motif: '' });
      setAjustementFeedback({ type: 'success', text: 'Mouvement enregistré.' });
      toast.success('Mouvement enregistré.');
      await loadAll();
    } catch (err) {
      setAjustementFeedback({ type: 'error', text: humanizeError(err).message });
      toast.apiError(err);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">{sectionMeta.title}</h1>
        </div>
      </header>

      {actionError && (
        <div className="alert-banner alert-error" role="alert" style={{ marginBottom: 0 }}>
          <span>{actionError}</span>
        </div>
      )}

      {tab === 'dashboard' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <section className="kpi-grid admin-kpi-grid" aria-label="Tableau de bord agent">
            <div className="kpi-box">
              <div className="kpi-label">À collecter</div>
              <div className="font-headline tabular-nums admin-kpi-value">
                {signalements.filter((s) => s.statut === 'SIGNALE').length}
              </div>
            </div>
            <div className="kpi-box">
              <div className="kpi-label">Collectes en cours</div>
              <div className="font-headline tabular-nums admin-kpi-value">
                {signalements.filter((s) => s.statut === 'ASSIGNE').length}
              </div>
            </div>
            <div className="kpi-box">
              <div className="kpi-label">En stock / publiées</div>
              <div className="font-headline tabular-nums admin-kpi-value" style={{ color: 'var(--primary)' }}>
                {signalements.filter((s) => s.statut === 'COLLECTE_STOCKEE' || s.statut === 'EN_VENTE').length}
              </div>
            </div>
            <div className="kpi-box">
              <div className="kpi-label">Livraisons actives</div>
              <div className="font-headline tabular-nums admin-kpi-value">
                {commandes.filter((c) => ['CONFIRMEE', 'EN_PREPARATION', 'EXPEDIEE'].includes(c.statut)).length}
              </div>
            </div>
            <div className="kpi-box">
              <div className="kpi-label">Livraisons terminées</div>
              <div className="font-headline tabular-nums admin-kpi-value" style={{ color: 'var(--primary)' }}>
                {commandes.filter((c) => c.statut === 'LIVREE' || c.statut === 'RECEPTION_CONFIRMEE').length}
              </div>
            </div>
            <div className="kpi-box">
              <div className="kpi-label">Alertes stock bas</div>
              <div className="font-headline tabular-nums admin-kpi-value" style={{ color: alertesSeuil.length > 0 ? 'var(--error)' : 'var(--on-surface)' }}>
                {alertesSeuil.length}
              </div>
            </div>
          </section>

          <div className="bento-grid">
            <section className="card bento-6" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '1.02rem' }}>Récoltes prioritaires</h2>
                <button type="button" className="btn btn-secondary" style={{ minHeight: '34px', padding: '0.2rem 0.7rem', fontSize: '0.8rem' }} onClick={() => setTab('file')}>
                  Voir tout
                </button>
              </div>
              {signalements.filter((s) => s.statut === 'SIGNALE' || s.statut === 'ASSIGNE').length === 0 ? (
                <p style={{ margin: 0, color: 'var(--on-surface-variant)', fontSize: '0.88rem' }}>Aucune récolte en attente.</p>
              ) : (
                <div style={{ display: 'grid', gap: '0.6rem' }}>
                  {signalements
                    .filter((s) => s.statut === 'SIGNALE' || s.statut === 'ASSIGNE')
                    .slice(0, 4)
                    .map((sig) => (
                      <div
                        key={sig.id}
                        className="agent-queue-card"
                        style={{ padding: '0.7rem 0.85rem', gap: '0.25rem' }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                          <strong style={{ overflowWrap: 'anywhere', fontSize: '0.9rem' }}>{sig.titre}</strong>
                          <StatusBadge status={sig.statut} />
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--on-surface-variant)' }}>
                          {sig.region} • {sig.quantite_estimee} {sig.unite || 'kg'}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </section>

            <section className="card bento-6" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '1.02rem' }}>Livraisons à traiter</h2>
                <button type="button" className="btn btn-secondary" style={{ minHeight: '34px', padding: '0.2rem 0.7rem', fontSize: '0.8rem' }} onClick={() => setTab('livraisons')}>
                  Voir tout
                </button>
              </div>
              {commandes.filter((c) => ['CONFIRMEE', 'EN_PREPARATION', 'EXPEDIEE'].includes(c.statut)).length === 0 ? (
                <p style={{ margin: 0, color: 'var(--on-surface-variant)', fontSize: '0.88rem' }}>Aucune livraison en cours.</p>
              ) : (
                <div style={{ display: 'grid', gap: '0.6rem' }}>
                  {commandes
                    .filter((c) => ['CONFIRMEE', 'EN_PREPARATION', 'EXPEDIEE'].includes(c.statut))
                    .slice(0, 4)
                    .map((cmd) => (
                      <div
                        key={cmd.id}
                        className="agent-queue-card"
                        style={{ padding: '0.7rem 0.85rem', gap: '0.25rem' }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                          <strong style={{ overflowWrap: 'anywhere', fontSize: '0.9rem' }}>
                            {cmd.destinataire_nom || cmd.client_nom || 'Client'}
                          </strong>
                          <StatusBadge status={cmd.statut} />
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--on-surface-variant)', display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                          <span>{cmd.region || '—'}</span>
                          <span className="mono">{Number(cmd.montant_total || 0).toLocaleString('fr-FR')} FCFA</span>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </section>
          </div>

          {alertesSeuil.length > 0 && (
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '1.02rem' }}>Produits sous seuil</h2>
                <button type="button" className="btn btn-secondary" style={{ minHeight: '34px', padding: '0.2rem 0.7rem', fontSize: '0.8rem' }} onClick={() => setTab('stock')}>
                  Gérer le stock
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(210px, 100%), 1fr))', gap: '0.6rem' }}>
                {alertesSeuil.slice(0, 4).map((p) => (
                  <div key={p.id} className="agent-queue-card" style={{ padding: '0.65rem 0.85rem', gap: '0.2rem' }}>
                    <strong style={{ fontSize: '0.88rem', overflowWrap: 'anywhere' }}>{p.titre}</strong>
                    <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--error)', fontWeight: 700 }}>
                      Reste {p.stock_disponible} {p.unite || 'kg'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : tab === 'livraisons' ? (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Suivi des livraisons ({commandes.length})</h2>
          </div>

          {commandes.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>Aucune commande à livrer pour le moment.</p>
          ) : (
            <>
              <div className="agent-mobile-cards">
                {commandes.map((cmd) => {
                  const refShort = String(cmd.id || '').slice(0, 8).toUpperCase();
                  const nextAction =
                    cmd.statut === 'CONFIRMEE'
                      ? { statut: 'EN_PREPARATION', label: 'Prendre en charge' }
                      : cmd.statut === 'EN_PREPARATION'
                      ? { statut: 'EXPEDIEE', label: 'Expédier' }
                      : cmd.statut === 'EXPEDIEE'
                      ? { statut: 'LIVREE', label: 'Marquer livrée' }
                      : null;
                  return (
                    <article key={cmd.id} className="agent-queue-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <strong className="mono">#{refShort}</strong>
                        <StatusBadge status={cmd.statut} />
                      </div>
                      <div style={{ fontSize: '0.84rem', color: 'var(--on-surface)' }}>
                        <strong>{cmd.destinataire_nom || 'Client'}</strong>
                        {cmd.region ? ` • ${cmd.region}` : ''}
                      </div>
                      {(cmd.telephone || cmd.adresse_livraison) && (
                        <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>
                          {[cmd.telephone, cmd.adresse_livraison].filter(Boolean).join(' • ')}
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span className="mono" style={{ fontWeight: 700, color: 'var(--primary)', fontSize: '0.84rem' }}>
                          {Number(cmd.montant_total || 0).toLocaleString('fr-FR')} FCFA
                        </span>
                        {nextAction && (
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ minHeight: '40px', padding: '0.3rem 0.85rem', fontSize: '0.8rem' }}
                            disabled={updatingOrderId === cmd.id}
                            onClick={() => handleOrderStatut(cmd.id, nextAction.statut, nextAction.label)}
                          >
                            {updatingOrderId === cmd.id ? 'Mise à jour...' : nextAction.label}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              <div className="data-table-wrap agent-desktop-table">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Réf.</th>
                      <th>Destinataire</th>
                      <th>Zone</th>
                      <th>Montant</th>
                      <th>Statut</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {commandes.map((cmd) => {
                      const refShort = String(cmd.id || '').slice(0, 8).toUpperCase();
                      const nextAction =
                        cmd.statut === 'CONFIRMEE'
                          ? { statut: 'EN_PREPARATION', label: 'Prendre en charge' }
                          : cmd.statut === 'EN_PREPARATION'
                          ? { statut: 'EXPEDIEE', label: 'Expédier' }
                          : cmd.statut === 'EXPEDIEE'
                          ? { statut: 'LIVREE', label: 'Marquer livrée' }
                          : null;
                      return (
                        <tr key={cmd.id}>
                          <td className="mono">#{refShort}</td>
                          <td>
                            <div style={{ fontWeight: 700 }}>{cmd.destinataire_nom || 'Client'}</div>
                            {cmd.telephone && (
                              <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>
                                {cmd.telephone}
                              </div>
                            )}
                          </td>
                          <td>
                            <div>{cmd.region || '—'}</div>
                            {cmd.adresse_livraison && (
                              <div style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>
                                {cmd.adresse_livraison}
                              </div>
                            )}
                          </td>
                          <td className="mono" style={{ fontWeight: 700 }}>
                            {Number(cmd.montant_total || 0).toLocaleString('fr-FR')} FCFA
                          </td>
                          <td><StatusBadge status={cmd.statut} /></td>
                          <td>
                            {nextAction ? (
                              <button
                                type="button"
                                className="btn btn-primary"
                                style={{ minHeight: '38px', padding: '0.3rem 0.85rem', fontSize: '0.8rem' }}
                                disabled={updatingOrderId === cmd.id}
                                onClick={() => handleOrderStatut(cmd.id, nextAction.statut, nextAction.label)}
                              >
                                {updatingOrderId === cmd.id ? 'Mise à jour...' : nextAction.label}
                              </button>
                            ) : (
                              <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      ) : tab === 'audit' ? (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Audit de mes collectes</h2>
          </div>
          {mesAudits.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>Aucune action enregistrée pour votre compte.</p>
          ) : (
            <>
              <div className="agent-mobile-cards">
                {mesAudits.map((a) => (
                  <article key={a.id} className="agent-queue-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <strong className="mono" style={{ fontSize: '0.82rem', minWidth: 0, overflowWrap: 'anywhere' }}>{a.action}</strong>
                      <span className={`badge ${a.resultat === 'SUCCES' ? 'audit-result--success' : 'audit-result--error'}`}>{formatAuditResult(a.resultat)}</span>
                    </div>
                    <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--on-surface-variant)' }}>
                      {a.entite_type} • {new Date(a.created_at).toLocaleString('fr-FR')}
                    </div>
                  </article>
                ))}
              </div>
              <div className="data-table-wrap agent-desktop-table">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Action</th>
                      <th>Entité</th>
                      <th>Résultat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mesAudits.map((a) => (
                      <tr key={a.id}>
                        <td className="mono">{new Date(a.created_at).toLocaleString('fr-FR')}</td>
                        <td className="mono" style={{ fontWeight: 700 }}>{a.action}</td>
                        <td className="mono">{a.entite_type}</td>
                        <td><span className={`badge ${a.resultat === 'SUCCES' ? 'audit-result--success' : 'audit-result--error'}`}>{formatAuditResult(a.resultat)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      ) : tab === 'file' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="form-field" style={{ maxWidth: '300px' }}>
            <label htmlFor="agent-status-select">Filtrer par statut</label>
            <select
              id="agent-status-select"
              className="input"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              {QUEUE_STATUS_OPTIONS.map((pill) => (
                <option key={pill.value || 'ALL'} value={pill.value}>
                  {pill.label}
                </option>
              ))}
            </select>
          </div>

          {/* Vue cartes dédiée mobile (< 768px) */}
          <div className="agent-mobile-cards">
            {filteredSignalements.length === 0 ? (
              <p style={{ margin: 0, textAlign: 'center', color: 'var(--on-surface-variant)', padding: '1rem 0' }}>
                Aucun signalement pour ce statut.
              </p>
            ) : (
              filteredSignalements.map((sig) => (
                <article key={sig.id} className="agent-queue-card">
                  <div className="agent-queue-card-top">
                    <SmartImage
                      src={getSignalementPrimaryImage(sig)}
                      fallbackSrc="/images/signalement_parcel_photo.jpg"
                      token={token}
                      alt={sig.titre}
                      style={{ width: 64, height: 52, borderRadius: 10, flexShrink: 0 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--on-surface)' }}>
                        {sig.titre}
                      </div>
                      <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--on-surface-variant)', marginTop: '0.18rem' }}>
                        {sig.region} • {sig.quantite_collectee ?? sig.quantite_estimee} {sig.unite || 'kg'}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <StatusBadge status={sig.statut} />
                    <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', flex: '1 1 auto', justifyContent: 'flex-end' }}>
                      {sig.statut === 'SIGNALE' && (
                        <button type="button" className="btn btn-primary" style={{ minHeight: '42px', flex: '1 1 120px' }} onClick={() => handleAssigner(sig.id)}>
                          Prendre
                        </button>
                      )}
                      {sig.statut === 'ASSIGNE' && (
                        <>
                          <button type="button" className="btn btn-primary" style={{ minHeight: '42px', flex: '1 1 110px' }} onClick={() => openWorkflowModal('collecter', sig)}>
                            Collecter
                          </button>
                          <button type="button" className="btn btn-danger-outline" style={{ minHeight: '42px', flex: '1 1 100px' }} onClick={() => openWorkflowModal('rejeter', sig)}>
                            Rejeter
                          </button>
                        </>
                      )}
                      {sig.statut === 'COLLECTE_STOCKEE' && (
                        <button type="button" className="btn btn-dark" style={{ minHeight: '42px', flex: '1 1 120px' }} onClick={() => openWorkflowModal('publier', sig)}>
                          Publier
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>

          {/* Vue tableau dédiée tablette / desktop (>= 768px) */}
          <div className="data-table-wrap agent-desktop-table">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Photo</th>
                  <th>Lot</th>
                  <th>Région</th>
                  <th>Volume</th>
                  <th>Statut</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredSignalements.map((sig) => (
                  <tr key={sig.id}>
                    <td>
                      <SmartImage
                        src={getSignalementPrimaryImage(sig)}
                        fallbackSrc="/images/signalement_parcel_photo.jpg"
                        token={token}
                        alt={sig.titre}
                        style={{ width: 48, height: 36, borderRadius: 6 }}
                      />
                    </td>
                    <td style={{ fontWeight: 700 }}>{sig.titre}</td>
                    <td>{sig.region}</td>
                    <td className="mono">{sig.quantite_collectee ?? sig.quantite_estimee} {sig.unite || 'kg'}</td>
                    <td><StatusBadge status={sig.statut} /></td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        {sig.statut === 'SIGNALE' && (
                          <button type="button" className="btn btn-primary" onClick={() => handleAssigner(sig.id)}>
                            Prendre
                          </button>
                        )}
                        {sig.statut === 'ASSIGNE' && (
                          <>
                            <button type="button" className="btn btn-primary" onClick={() => openWorkflowModal('collecter', sig)}>
                              Collecter
                            </button>
                            <button type="button" className="btn btn-danger-outline" onClick={() => openWorkflowModal('rejeter', sig)}>
                              Rejeter
                            </button>
                          </>
                        )}
                        {sig.statut === 'COLLECTE_STOCKEE' && (
                          <button type="button" className="btn btn-dark" onClick={() => openWorkflowModal('publier', sig)}>
                            Publier
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="card" style={{ marginTop: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Paiements agriculteurs ({paiementsAgri.length})</h2>
          {paiementsAgri.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--on-surface-variant)', fontSize: '0.88rem' }}>
              Aucun reçu généré sur vos collectes pour le moment.
            </p>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>N° Reçu</th>
                    <th>Producteur</th>
                    <th>Net à verser</th>
                    <th>Statut</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {paiementsAgri.map((pa) => (
                    <tr key={pa.id}>
                      <td className="mono" style={{ fontWeight: 700 }}>{pa.numero_recu}</td>
                      <td>{pa.agriculteur_nom || 'Producteur'}</td>
                      <td className="mono" style={{ fontWeight: 700, color: 'var(--primary)' }}>
                        {Number(pa.montant_net_producteur || 0).toLocaleString('fr-FR')} FCFA
                      </td>
                      <td>
                        <span className="badge">
                          {pa.statut === 'A_DECAISSER'
                            ? 'En attente de décaissement admin'
                            : pa.statut === 'DECAISSE'
                            ? 'Décaissé'
                            : 'Payé'}
                        </span>
                      </td>
                      <td>
                        {pa.statut === 'DECAISSE' ? (
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ minHeight: '36px', padding: '0.25rem 0.75rem', fontSize: '0.8rem' }}
                            disabled={payingAgriId === pa.id}
                            onClick={() => handleSignalerPaye(pa.id)}
                          >
                            {payingAgriId === pa.id ? 'Envoi...' : 'Signaler payé'}
                          </button>
                        ) : pa.statut === 'A_DECAISSER' ? (
                          <span style={{ fontSize: '0.8rem', color: 'var(--on-surface-variant)' }}>Attente admin</span>
                        ) : (
                          <span style={{ fontSize: '0.8rem', color: 'var(--primary)', fontWeight: 600 }}>Confirmé</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <section className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Niveaux de stock</h2>
            </div>

            {stockChartData.length === 0 ? (
              <p style={{ color: 'var(--on-surface-variant)', margin: 0 }}>Aucun stock enregistré.</p>
            ) : (
              <div style={{ width: '100%', height: 250 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stockChartData} margin={{ top: 10, right: 16, left: -12, bottom: 12 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: 'var(--on-surface-variant)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'var(--on-surface-variant)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<StockTooltip />} />
                    <ReferenceLine y={avgThreshold} stroke="#B45309" strokeDasharray="5 4" strokeWidth={1.5} />
                    <Bar dataKey="stock_disponible" name="Stock" radius={[7, 7, 0, 0]} maxBarSize={46} isAnimationActive={true}>
                      {stockChartData.map((entry, idx) => (
                        <Cell
                          key={idx}
                          fill={
                            entry.stock_disponible <= 0
                              ? '#B91C1C'
                              : entry.alerte
                              ? '#B45309'
                              : '#0F6B46'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <PlusCircle size={17} color="var(--primary)" />
              <span>Ajustement compensatoire</span>
            </h2>
            <form
              onSubmit={handleAjustement}
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.8rem', alignItems: 'end' }}
            >
              <div>
                <label htmlFor="adj-prod" className="field-label" style={{ display: 'block', marginBottom: '0.28rem' }}>Produit</label>
                <select
                  id="adj-prod"
                  className="input"
                  required
                  value={ajustement.produit_id}
                  onChange={(e) => setAjustement((a) => ({ ...a, produit_id: e.target.value }))}
                >
                  <option value="">Sélectionner...</option>
                  {stockProduits.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.titre} ({p.stock_disponible})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="adj-type" className="field-label" style={{ display: 'block', marginBottom: '0.28rem' }}>Type</label>
                <select
                  id="adj-type"
                  className="input"
                  value={ajustement.type_mouvement}
                  onChange={(e) => setAjustement((a) => ({ ...a, type_mouvement: e.target.value }))}
                >
                  <option value="AJUSTEMENT">Ajustement</option>
                  <option value="RETOUR">Retour</option>
                </select>
              </div>
              <div>
                <label htmlFor="adj-delta" className="field-label" style={{ display: 'block', marginBottom: '0.28rem' }}>Delta</label>
                <input
                  id="adj-delta"
                  type="number"
                  step="0.01"
                  required
                  value={ajustement.quantite_delta}
                  onChange={(e) => setAjustement((a) => ({ ...a, quantite_delta: e.target.value }))}
                />
              </div>
              <div>
                <label htmlFor="adj-motif" className="field-label" style={{ display: 'block', marginBottom: '0.28rem' }}>Motif</label>
                <input
                  id="adj-motif"
                  type="text"
                  required
                  value={ajustement.motif}
                  onChange={(e) => setAjustement((a) => ({ ...a, motif: e.target.value }))}
                />
              </div>
              <button type="submit" className="btn btn-primary">Enregistrer</button>
            </form>
            {ajustementFeedback && (
              <div
                role={ajustementFeedback.type === 'error' ? 'alert' : 'status'}
                style={{
                  marginTop: '0.65rem',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  color: ajustementFeedback.type === 'error' ? 'var(--error)' : 'var(--primary)'
                }}
              >
                {ajustementFeedback.text}
              </div>
            )}
          </section>

          <section className="card" aria-label="Relevé de prix marché Louma" style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Relevé de prix marché (Louma)</h2>
            <form
              onSubmit={handleCreateReleve}
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem', alignItems: 'end' }}
            >
              <div className="form-field" style={{ marginBottom: 0 }}>
                <label htmlFor="rel-region">Région</label>
                <select
                  id="rel-region"
                  className="input"
                  value={releveForm.region}
                  onChange={(e) => setReleveForm((prev) => ({ ...prev, region: e.target.value }))}
                >
                  {SENEGAL_ZONES.map((z) => (
                    <option key={z.region} value={z.region}>{z.region}</option>
                  ))}
                </select>
              </div>
              <div className="form-field" style={{ marginBottom: 0 }}>
                <label htmlFor="rel-culture">Culture</label>
                <select
                  id="rel-culture"
                  className="input"
                  value={releveForm.culture}
                  onChange={(e) => setReleveForm((prev) => ({ ...prev, culture: e.target.value }))}
                >
                  {MARKET_CROPS.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div className="form-field" style={{ marginBottom: 0 }}>
                <label htmlFor="rel-marche">Marché</label>
                <input
                  id="rel-marche"
                  type="text"
                  required
                  className="input"
                  placeholder="Ex : Louma Touba"
                  value={releveForm.marche}
                  onChange={(e) => setReleveForm((prev) => ({ ...prev, marche: e.target.value }))}
                />
              </div>
              <div className="form-field" style={{ marginBottom: 0 }}>
                <label htmlFor="rel-prix">Prix (FCFA/kg)</label>
                <input
                  id="rel-prix"
                  type="number"
                  min="10"
                  step="1"
                  required
                  className="input mono"
                  value={releveForm.prix_fcfa_kg}
                  onChange={(e) => setReleveForm((prev) => ({ ...prev, prix_fcfa_kg: e.target.value }))}
                />
              </div>
              <div className="form-field" style={{ marginBottom: 0 }}>
                <label htmlFor="rel-date">Date</label>
                <input
                  id="rel-date"
                  type="date"
                  required
                  className="input mono"
                  value={releveForm.date_releve}
                  onChange={(e) => setReleveForm((prev) => ({ ...prev, date_releve: e.target.value }))}
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={submittingReleve}>
                {submittingReleve ? 'Envoi...' : 'Enregistrer'}
              </button>
            </form>

            {releveFeedback && (
              <div
                role={releveFeedback.type === 'error' ? 'alert' : 'status'}
                style={{
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  color: releveFeedback.type === 'error' ? 'var(--error)' : 'var(--primary)'
                }}
              >
                {releveFeedback.text}
              </div>
            )}

            {releves.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--on-surface-variant)' }}>
                Aucun relevé enregistré pour le moment.
              </p>
            ) : (
              <>
                <div className="agent-mobile-cards">
                  {releves.slice(0, 8).map((r, idx) => (
                    <article key={r.id || idx} className="agent-queue-card" style={{ gap: '0.25rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                        <strong style={{ fontSize: '0.9rem' }}>{getMarketCropLabel(r.culture)} • {r.marche}</strong>
                        <span className="mono" style={{ fontWeight: 700, color: 'var(--primary)', fontSize: '0.84rem' }}>
                          {Number(r.prix_fcfa_kg ?? r.prix_kg ?? r.prix ?? 0).toLocaleString('fr-FR')} FCFA/kg
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--on-surface-variant)' }}>
                        <span>{r.region}</span>
                        <span className="mono">{r.date_releve ? new Date(r.date_releve).toLocaleDateString('fr-FR') : (r.created_at ? new Date(r.created_at).toLocaleDateString('fr-FR') : '—')}</span>
                      </div>
                    </article>
                  ))}
                </div>
                <div className="data-table-wrap agent-desktop-table">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Région</th>
                        <th>Marché</th>
                        <th>Culture</th>
                        <th style={{ textAlign: 'right' }}>Prix (FCFA/kg)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {releves.slice(0, 10).map((r, idx) => (
                        <tr key={r.id || idx}>
                          <td className="mono">{r.date_releve ? new Date(r.date_releve).toLocaleDateString('fr-FR') : (r.created_at ? new Date(r.created_at).toLocaleDateString('fr-FR') : '—')}</td>
                          <td>{r.region}</td>
                          <td style={{ fontWeight: 700 }}>{r.marche}</td>
                          <td>{getMarketCropLabel(r.culture)}</td>
                          <td className="mono" style={{ textAlign: 'right', fontWeight: 700, color: 'var(--primary)' }}>
                            {Number(r.prix_fcfa_kg ?? r.prix_kg ?? r.prix ?? 0).toLocaleString('fr-FR')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          <section className="card" aria-label="Registre stock immuable">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Mouvements de stock</h2>
            </div>
            <div className="agent-mobile-cards">
              {mouvements.map((m) => (
                <article key={m.id} className="agent-queue-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <strong style={{ fontSize: '0.9rem', color: 'var(--on-surface)' }}>
                      {m.produit_titre || 'Produit'}
                    </strong>
                    <span className="badge mono">{m.type_mouvement}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                    <span className="mono" style={{ color: m.quantite_delta >= 0 ? 'var(--primary)' : 'var(--error)', fontWeight: 700 }}>
                      {m.quantite_delta > 0 ? `+${m.quantite_delta}` : m.quantite_delta} ({m.stock_avant} → {m.stock_apres})
                    </span>
                    <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--on-surface-variant)' }}>
                      {new Date(m.created_at).toLocaleDateString('fr-FR')}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--on-surface-variant)' }}>{m.motif}</div>
                </article>
              ))}
            </div>

            <div className="data-table-wrap agent-desktop-table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Produit</th>
                    <th>Type</th>
                    <th>Delta</th>
                    <th>Stock</th>
                    <th>Motif</th>
                  </tr>
                </thead>
                <tbody>
                  {mouvements.map((m) => (
                    <tr key={m.id}>
                      <td className="mono">{new Date(m.created_at).toLocaleString('fr-FR')}</td>
                      <td style={{ fontWeight: 700 }}>{m.produit_titre || 'Produit'}</td>
                      <td><span className="badge mono">{m.type_mouvement}</span></td>
                      <td className="mono" style={{ color: m.quantite_delta >= 0 ? 'var(--primary)' : 'var(--error)', fontWeight: 700 }}>
                        {m.quantite_delta > 0 ? `+${m.quantite_delta}` : m.quantite_delta}
                      </td>
                      <td className="mono">{m.stock_avant} → {m.stock_apres}</td>
                      <td>{m.motif}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {modal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            modal.type === 'collecter'
              ? `Collecter ${modal.sig.titre}`
              : modal.type === 'publier'
              ? `Publier ${modal.sig.titre}`
              : `Rejeter ${modal.sig.titre}`
          }
          onClick={() => {
            if (!submittingModal) setModal(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(14, 23, 20, 0.55)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 900
          }}
        >
          <div
            className="card surface-enter"
            style={{ width: '100%', maxWidth: '500px', maxHeight: 'calc(100dvh - 2rem)', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.18rem' }}>{modal.sig.titre}</h2>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setModal(null)}
                className="btn btn-secondary"
                style={{ minHeight: '34px', padding: '0.25rem 0.45rem' }}
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleModalSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
              <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'center', padding: '0.65rem', borderRadius: 'var(--radius-md)', background: 'var(--surface-container-low)' }}>
                <SmartImage
                  src={getSignalementPrimaryImage(modal.sig)}
                  fallbackSrc="/images/signalement_parcel_photo.jpg"
                  token={token}
                  alt={modal.sig.titre}
                  style={{ width: 72, height: 54, borderRadius: 10, flexShrink: 0 }}
                />
                <div style={{ fontSize: '0.84rem', minWidth: 0 }}>
                  <div style={{ fontWeight: 700 }}>{modal.sig.region} • {modal.sig.categorie}</div>
                  <div className="mono" style={{ color: 'var(--on-surface-variant)', marginTop: '0.18rem' }}>
                    {modal.sig.quantite_collectee ?? modal.sig.quantite_estimee} {modal.sig.unite || 'kg'} • {modal.sig.prix_souhaite} FCFA
                  </div>
                </div>
              </div>

              {modal.type === 'collecter' && (
                <div className="form-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="modal-qte">Quantité collectée ({modal.sig.unite || 'kg'})</label>
                  <input
                    id="modal-qte"
                    type="number"
                    step="0.01"
                    min="0.1"
                    required
                    className="input mono"
                    value={modalInput}
                    onChange={(e) => setModalInput(e.target.value)}
                  />
                </div>
              )}

              {modal.type === 'publier' && (
                <div className="form-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="modal-prix">Prix boutique (FCFA / {modal.sig.unite || 'kg'})</label>
                  <input
                    id="modal-prix"
                    type="number"
                    step="1"
                    min="1"
                    required
                    className="input mono"
                    value={modalInput}
                    onChange={(e) => setModalInput(e.target.value)}
                  />
                </div>
              )}

              {modal.type === 'rejeter' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  <div className="chip-group">
                    {QUICK_REJECTION_MOTIFS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={`filter-chip ${modalInput === m ? 'active-alert' : ''}`}
                        style={{ fontSize: '0.76rem', minHeight: '32px', padding: '0.25rem 0.65rem' }}
                        onClick={() => setModalInput(m)}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <div className="form-field" style={{ marginBottom: 0 }}>
                    <label htmlFor="modal-motif">Motif du rejet</label>
                    <input
                      id="modal-motif"
                      type="text"
                      required
                      className="input"
                      value={modalInput}
                      onChange={(e) => setModalInput(e.target.value)}
                      placeholder="Motif du rejet..."
                    />
                  </div>
                </div>
              )}

              {modalError && (
                <div role="alert" style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--error)' }}>
                  {modalError}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setModal(null)} disabled={submittingModal}>
                  Annuler
                </button>
                <button type="submit" className="btn btn-primary" disabled={submittingModal}>
                  {submittingModal
                    ? 'Validation...'
                    : modal.type === 'collecter'
                    ? 'Valider la collecte'
                    : modal.type === 'publier'
                    ? 'Mettre en vente'
                    : 'Confirmer le rejet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
