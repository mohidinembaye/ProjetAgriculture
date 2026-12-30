import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  AlertTriangle,
  Bell,
  Download,
  Lock,
  Package,
  Pencil,
  ShieldOff,
  ShoppingBag,
  Sprout,
  UserPlus,
  Users,
  Wallet,
  X
} from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { SENEGAL_ZONES } from '../utils/senegalRegions.js';
import { humanizeError } from '../utils/humanizeError.js';

function AdminChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="recharts-glass-tooltip">
      <div style={{ fontWeight: 700, color: '#34D399' }}>{label}</div>
      <div className="mono" style={{ fontSize: '0.78rem' }}>{payload[0].value}</div>
    </div>
  );
}

const ADMIN_SECTION_META = {
  dashboard: { title: 'Tableau de bord' },
  caisse: { title: 'Boutique & Caisse' },
  users: { title: 'Gestion des comptes' },
  seuils: { title: 'Seuils système' },
  audit: { title: 'Journal d’audit' }
};

const ROLE_LABELS = {
  CLIENT: 'Client',
  AGRICULTEUR: 'Agriculteur',
  AGENT_TERRAIN: 'Agent de terrain',
  ADMIN: 'Administrateur',
  VISITEUR: 'Visiteur'
};

const ENTITY_LABELS = {
  SIGNALEMENT: 'Signalement',
  PRODUIT: 'Produit',
  COMMANDE: 'Commande',
  USER: 'Utilisateur',
  CONFIG_SEUIL: 'Seuil système',
  ALERTE: 'Alerte',
  STOCK_MOUVEMENT: 'Mouvement stock',
  HISTORIQUE_PRIX: 'Relevé prix',
  DIAGNOSTIC_MALADIE: 'Diagnostic maladie',
  PREDICTION_RENDEMENT: 'Prédiction rendement',
  PLAN_IRRIGATION: 'Plan irrigation',
  PAIEMENT_COMMANDE: 'Paiement client',
  PAIEMENT_AGRI: 'Paiement producteur'
};

function formatAuditResult(val) {
  if (val === 'SUCCES') return 'Succès';
  if (val === 'ECHEC') return 'Échec';
  if (val === 'REFUS') return 'Refus';
  return val || '—';
}

export function AdminPage({ onRequireAuth, activeTab, onTabChange }) {
  const { user, token } = useAuth();
  const toast = useToast();

  const [internalTab, setInternalTab] = useState('dashboard');
  const tab = activeTab || internalTab;
  const setTab = onTabChange || setInternalTab;
  const [users, setUsers] = useState([]);
  const [seuils, setSeuils] = useState([]);
  const [audits, setAudits] = useState([]);
  const [signalements, setSignalements] = useState([]);
  const [produits, setProduits] = useState([]);
  const [alertes, setAlertes] = useState([]);
  const [paiementsAgri, setPaiementsAgri] = useState([]);
  const [disburseTarget, setDisburseTarget] = useState({ id: null, mode_paiement: 'WAVE', reference_paiement: '' });
  const [disbursingId, setDisbursingId] = useState(null);
  const [caisse, setCaisse] = useState({
    total_commandes: 0,
    commandes_confirmees: 0,
    commandes_en_livraison: 0,
    commandes_livrees: 0,
    commandes_annulees: 0,
    chiffre_affaires: 0,
    chiffre_affaires_encaisse: 0,
    produits_en_vente: 0,
    valeur_stock: 0,
    commandes: [],
    encaissements_par_agent: [],
    journal_transactions: []
  });
  const [seuilEdits, setSeuilEdits] = useState({});
  const [auditResultFilter, setAuditResultFilter] = useState('');
  const [auditEntityFilter, setAuditEntityFilter] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [updatingUserStatusId, setUpdatingUserStatusId] = useState(null);
  const [editingProduit, setEditingProduit] = useState(null);
  const [savingProduit, setSavingProduit] = useState(false);
  const [produitError, setProduitError] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [hasLoaded, setHasLoaded] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [newUser, setNewUser] = useState({
    nom: '',
    email: '',
    password: '',
    role: 'AGENT_TERRAIN',
    region: 'Dakar'
  });

  const isAdmin = user?.role === 'ADMIN';

  async function loadAll(showToast = false) {
    if (!token || !isAdmin) return;
    setLoading(true);
    setLoadError('');
    try {
      const [uData, sData, aData, sigData, prodData, alData, cData, paData] = await Promise.all([
        apiRequest('/api/admin/users', { token }),
        apiRequest('/api/admin/seuils', { token }),
        apiRequest('/api/admin/audit', { token }),
        apiRequest('/api/signalements', { token }).catch(() => ({ signalements: [] })),
        apiRequest('/api/stock', { token }).catch(() => ({ produits: [] })),
        apiRequest('/api/alertes', { token }).catch(() => ({ alertes: [] })),
        apiRequest('/api/admin/caisse', { token }).catch(() => null),
        apiRequest('/api/admin/paiements-agriculteurs', { token }).catch(() => ({ paiements: [] }))
      ]);
      setUsers(uData.users || []);
      setSeuils(sData.seuils || []);
      const edits = {};
      for (const s of sData.seuils || []) edits[s.cle] = String(s.valeur_num);
      setSeuilEdits(edits);
      setAudits(aData.audits || []);
      setSignalements(sigData.signalements || []);
      setProduits(prodData.produits || []);
      setAlertes(alData.alertes || []);
      if (cData?.caisse) setCaisse(cData.caisse);
      setPaiementsAgri(paData.paiements || []);
      setHasLoaded(true);
      if (showToast) toast.info('Données de pilotage actualisées.');
    } catch (err) {
      setLoadError('Impossible de charger les données de pilotage. Vérifiez la connexion et réessayez.');
      toast.apiError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [token, isAdmin]);

  useEffect(() => {
    if (!createOpen && !editingProduit) return;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (editingProduit && !savingProduit) setEditingProduit(null);
      else if (createOpen && !creating) setCreateOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [createOpen, creating, editingProduit, savingProduit]);

  const roleChartData = useMemo(() => {
    const counts = { CLIENT: 0, AGRICULTEUR: 0, AGENT_TERRAIN: 0, ADMIN: 0 };
    for (const u of users) counts[u.role] = (counts[u.role] || 0) + 1;
    return [
      { name: 'Clients', count: counts.CLIENT, fill: '#10B981' },
      { name: 'Agriculteurs', count: counts.AGRICULTEUR, fill: '#047857' },
      { name: 'Agents', count: counts.AGENT_TERRAIN, fill: '#0F6B46' },
      { name: 'Admins', count: counts.ADMIN, fill: '#059669' }
    ];
  }, [users]);

  const statusChartData = useMemo(() => {
    const counts = { SIGNALE: 0, ASSIGNE: 0, COLLECTE_STOCKEE: 0, EN_VENTE: 0, REJETE: 0 };
    for (const s of signalements) counts[s.statut] = (counts[s.statut] || 0) + 1;
    return [
      { name: 'En attente', count: counts.SIGNALE, fill: '#64748B' },
      { name: 'Assignés', count: counts.ASSIGNE, fill: '#B45309' },
      { name: 'Stockés', count: counts.COLLECTE_STOCKEE, fill: '#0F6B46' },
      { name: 'En vente', count: counts.EN_VENTE, fill: '#10B981' },
      { name: 'Rejetés', count: counts.REJETE, fill: '#B91C1C' }
    ];
  }, [signalements]);

  const filteredUsers = useMemo(() => {
    if (!userRoleFilter) return users;
    return users.filter((u) => u.role === userRoleFilter);
  }, [users, userRoleFilter]);

  const filteredAudits = useMemo(() => {
    return audits.filter((a) => {
      if (auditResultFilter && a.resultat !== auditResultFilter) return false;
      if (auditEntityFilter && a.entite_type !== auditEntityFilter) return false;
      return true;
    });
  }, [audits, auditResultFilter, auditEntityFilter]);

  const totalStock = produits.reduce((sum, p) => sum + Number(p.stock_disponible || 0), 0);
  const unreadAlerts = alertes.filter((a) => !a.est_lue).length;

  if (!user) {
    return (
      <div className="card" style={{ maxWidth: '520px', margin: '1.5rem auto', textAlign: 'center', padding: '2.2rem 1.8rem' }}>
        <span className="brand-mark" style={{ margin: '0 auto 0.9rem', width: 46, height: 46 }}>
          <Lock size={20} />
        </span>
        <h2 style={{ margin: '0 0 0.45rem' }}>Pilotage &amp; Administration</h2>
        <p style={{ margin: '0 0 1.25rem', color: 'var(--on-surface-variant)' }}>
          Connectez-vous avec un compte administrateur.
        </p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Se connecter
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="alert-banner alert-warning" role="alert" style={{ marginBottom: 0 }}>
        <ShieldOff size={18} />
        <span>Accès réservé à l’administration.</span>
      </div>
    );
  }

  async function handleToggleUserStatus(targetUser) {
    const nextActive = targetUser.is_active === false;
    setUpdatingUserStatusId(targetUser.id);
    try {
      await apiRequest(`/api/admin/users/${targetUser.id}/status`, {
        method: 'PATCH',
        token,
        body: { is_active: nextActive }
      });
      toast.success(nextActive ? `Compte ${targetUser.email} réactivé.` : `Compte ${targetUser.email} suspendu.`);
      await loadAll();
    } catch (err) {
      toast.apiError(err);
    } finally {
      setUpdatingUserStatusId(null);
    }
  }

  async function handleSaveProduit(e) {
    e.preventDefault();
    if (!editingProduit) return;
    setProduitError('');
    setSavingProduit(true);
    try {
      await apiRequest(`/api/admin/produits/${editingProduit.id}`, {
        method: 'PATCH',
        token,
        body: {
          prix_unitaire: Number(editingProduit.prix_unitaire),
          seuil_alerte: Number(editingProduit.seuil_alerte),
          est_en_vente: Boolean(editingProduit.est_en_vente)
        }
      });
      toast.success('Produit mis à jour.');
      setEditingProduit(null);
      await loadAll();
    } catch (err) {
      setProduitError(humanizeError(err).message);
      toast.apiError(err);
    } finally {
      setSavingProduit(false);
    }
  }

  function handleExportOrdersCsv() {
    const rows = caisse.commandes || [];
    if (rows.length === 0) {
      toast.info('Aucune commande à exporter.');
      return;
    }
    const header = ['Reference', 'Date', 'Destinataire', 'Region', 'Mode_paiement', 'Statut', 'Montant_FCFA'];
    const escapeCsv = (val) => {
      const str = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csvLines = [
      header.join(';'),
      ...rows.map((c) =>
        [
          `#${String(c.id).slice(0, 8).toUpperCase()}`,
          new Date(c.created_at).toISOString(),
          c.destinataire_nom || '',
          c.region || '',
          c.mode_paiement || '',
          c.statut || '',
          Number(c.montant_total || 0)
        ]
          .map(escapeCsv)
          .join(';')
      )
    ];
    const blob = new Blob([`\uFEFF${csvLines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `commandes-projetagricole-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Export CSV généré.');
  }

  async function handleRoleChange(userId, role) {
    try {
      await apiRequest(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        token,
        body: { role }
      });
      toast.success(`Rôle mis à jour : ${role}.`);
      await loadAll();
    } catch (err) {
      toast.apiError(err);
    }
  }

  async function handleCreateUser(e) {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      await apiRequest('/api/admin/users', {
        method: 'POST',
        token,
        body: newUser
      });
      toast.success(`Compte ${newUser.role} créé pour ${newUser.email}.`);
      setNewUser({ nom: '', email: '', password: '', role: 'AGENT_TERRAIN', region: 'Dakar' });
      setCreateOpen(false);
      await loadAll();
    } catch (err) {
      setCreateError(humanizeError(err).message);
      toast.apiError(err);
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveSeuil(cle) {
    try {
      await apiRequest(`/api/admin/seuils/${cle}`, {
        method: 'PUT',
        token,
        body: { valeur_num: Number(seuilEdits[cle]) }
      });
      toast.success(`Seuil ${cle} enregistré.`);
      await loadAll();
    } catch (err) {
      toast.apiError(err);
    }
  }

  const sectionMeta = ADMIN_SECTION_META[tab] || ADMIN_SECTION_META.dashboard;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem', minWidth: 0 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div style={{ minWidth: 0 }}>
          <h1 className="page-title">{sectionMeta.title}</h1>
        </div>
      </header>

      {loadError && (
        <div className="alert-banner alert-error" role="alert" style={{ marginBottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
            <AlertTriangle size={17} aria-hidden="true" />
            <span>{loadError}</span>
          </span>
          <button type="button" className="btn btn-secondary" onClick={() => loadAll(false)}>
            Réessayer
          </button>
        </div>
      )}

      {loading && !hasLoaded && !loadError && (
        <section className="card" style={{ textAlign: 'center', padding: '2rem 1.25rem' }}>
          <span className="mono" style={{ color: 'var(--on-surface-variant)', fontSize: '0.88rem' }}>
            Chargement des données de pilotage...
          </span>
        </section>
      )}

      {tab === 'dashboard' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem', minWidth: 0 }}>
          <section className="kpi-grid admin-kpi-grid" aria-label="Indicateurs globaux">
            <div className="kpi-box">
              <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Wallet size={13} color="var(--primary)" aria-hidden="true" /> Chiffre d’affaires
              </div>
              <div className="kpi-value admin-kpi-value" style={{ color: 'var(--primary)' }}>
                {Number(caisse.chiffre_affaires || 0).toLocaleString('fr-FR')} <span className="admin-kpi-unit">FCFA</span>
              </div>
            </div>

            <div className="kpi-box">
              <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Users size={13} color="var(--primary)" aria-hidden="true" /> Comptes
              </div>
              <div className="kpi-value admin-kpi-value">
                {users.length}
              </div>
            </div>

            <div className="kpi-box">
              <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Sprout size={13} color="var(--primary)" aria-hidden="true" /> Récoltes suivies
              </div>
              <div className="kpi-value admin-kpi-value">
                {signalements.length}
              </div>
            </div>

            <div className="kpi-box">
              <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Package size={13} color="var(--primary)" aria-hidden="true" /> Stock global
              </div>
              <div className="kpi-value admin-kpi-value">
                {totalStock.toLocaleString('fr-FR')} <span className="admin-kpi-unit">kg</span>
              </div>
            </div>

            <div className="kpi-box">
              <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Bell size={13} color="var(--primary)" aria-hidden="true" /> Alertes actives
              </div>
              <div className="kpi-value admin-kpi-value">
                {unreadAlerts}
              </div>
            </div>
          </section>

          <section className="bento-grid">
            <div className="card bento-6">
              <h2 style={{ margin: '0 0 0.85rem', fontSize: '1.05rem' }}>Comptes par rôle</h2>
              <div style={{ width: '100%', height: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={roleChartData} margin={{ top: 10, right: 12, left: -16, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: 'var(--on-surface-variant)', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'var(--on-surface-variant)', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip content={<AdminChartTooltip />} />
                    <Bar dataKey="count" radius={[7, 7, 0, 0]} maxBarSize={48} isAnimationActive={true}>
                      {roleChartData.map((entry, idx) => <Cell key={idx} fill={entry.fill} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card bento-6">
              <h2 style={{ margin: '0 0 0.85rem', fontSize: '1.05rem' }}>Flux des récoltes</h2>
              <div style={{ width: '100%', height: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusChartData} margin={{ top: 10, right: 12, left: -16, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: 'var(--on-surface-variant)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'var(--on-surface-variant)', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip content={<AdminChartTooltip />} />
                    <Bar dataKey="count" radius={[7, 7, 0, 0]} maxBarSize={48} isAnimationActive={true}>
                      {statusChartData.map((entry, idx) => <Cell key={idx} fill={entry.fill} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>
        </div>
      )}

      {tab === 'caisse' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem', minWidth: 0 }}>
          <section className="kpi-grid admin-kpi-grid">
            <div className="kpi-box">
              <div className="kpi-label">Chiffre d’affaires commandé</div>
              <div className="kpi-value admin-kpi-value" style={{ color: 'var(--primary)' }}>
                {Number(caisse.chiffre_affaires || 0).toLocaleString('fr-FR')} <span className="admin-kpi-unit">FCFA</span>
              </div>
            </div>
            <div className="kpi-box">
              <div className="kpi-label">Encaissé (livré)</div>
              <div className="kpi-value admin-kpi-value" style={{ color: 'var(--primary)' }}>
                {Number(caisse.chiffre_affaires_encaisse || 0).toLocaleString('fr-FR')} <span className="admin-kpi-unit">FCFA</span>
              </div>
            </div>
            <div className="kpi-box">
              <div className="kpi-label">Commandes confirmées</div>
              <div className="kpi-value admin-kpi-value">
                {caisse.commandes_confirmees}
              </div>
            </div>
            <div className="kpi-box">
              <div className="kpi-label">Commandes annulées</div>
              <div className="kpi-value admin-kpi-value">
                {caisse.commandes_annulees}
              </div>
            </div>
            <div className="kpi-box">
              <div className="kpi-label">Valeur stock en vente</div>
              <div className="kpi-value admin-kpi-value">
                {Number(caisse.valeur_stock || 0).toLocaleString('fr-FR')} <span className="admin-kpi-unit">FCFA</span>
              </div>
            </div>
          </section>

          <section className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <ShoppingBag size={17} color="var(--primary)" aria-hidden="true" /> Commandes boutique ({caisse.total_commandes})
              </h2>
              <button type="button" className="btn btn-secondary" onClick={handleExportOrdersCsv}>
                <Download size={15} aria-hidden="true" />
                <span>Exporter CSV</span>
              </button>
            </div>
            {(caisse.commandes || []).length === 0 ? (
              <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>Aucune commande enregistrée.</p>
            ) : (
              <>
                <div className="agent-mobile-cards">
                  {(caisse.commandes || []).map((c) => (
                    <article key={c.id} className="agent-queue-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <strong className="mono" style={{ minWidth: 0 }}>#{String(c.id).slice(0, 8).toUpperCase()}</strong>
                        <StatusBadge status={c.statut} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', fontSize: '0.84rem' }}>
                        <span className="mono" style={{ fontWeight: 700, color: 'var(--primary)' }}>
                          {Number(c.montant_total || 0).toLocaleString('fr-FR')} FCFA
                        </span>
                        <span className="mono" style={{ color: 'var(--on-surface-variant)' }}>
                          {new Date(c.created_at).toLocaleDateString('fr-FR')}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
                <div className="data-table-wrap agent-desktop-table">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Référence</th>
                        <th>Date</th>
                        <th>Montant</th>
                        <th>Statut</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(caisse.commandes || []).map((c) => (
                        <tr key={c.id}>
                          <td className="mono">#{String(c.id).slice(0, 8).toUpperCase()}</td>
                          <td className="mono">{new Date(c.created_at).toLocaleString('fr-FR')}</td>
                          <td className="mono" style={{ fontWeight: 700 }}>
                            {Number(c.montant_total || 0).toLocaleString('fr-FR')} FCFA
                          </td>
                          <td><StatusBadge status={c.statut} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          <section className="card">
            <h2 style={{ margin: '0 0 0.85rem', fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Package size={17} color="var(--primary)" aria-hidden="true" /> Catalogue &amp; stock ({produits.length})
            </h2>
            {produits.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>Aucun produit enregistré dans le catalogue.</p>
            ) : (
              <>
                <div className="agent-mobile-cards">
                  {produits.map((p) => (
                    <article key={p.id} className="agent-queue-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <strong style={{ minWidth: 0, overflowWrap: 'break-word' }}>{p.titre}</strong>
                        <StatusBadge status={p.est_en_vente ? 'EN_VENTE' : 'STOCK'} />
                      </div>
                      <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--on-surface-variant)' }}>
                        {p.stock_disponible} {p.unite} • {Number(p.prix_unitaire).toLocaleString('fr-FR')} FCFA • {p.region}
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: '38px', padding: '0.25rem 0.75rem', fontSize: '0.8rem', alignSelf: 'flex-start' }}
                        onClick={() => {
                          setProduitError('');
                          setEditingProduit({
                            id: p.id,
                            titre: p.titre,
                            prix_unitaire: String(p.prix_unitaire ?? ''),
                            seuil_alerte: String(p.seuil_alerte ?? 10),
                            est_en_vente: Boolean(p.est_en_vente)
                          });
                        }}
                      >
                        <Pencil size={13} aria-hidden="true" />
                        <span>Modifier</span>
                      </button>
                    </article>
                  ))}
                </div>
                <div className="data-table-wrap agent-desktop-table">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Produit</th>
                        <th>Région</th>
                        <th>Prix</th>
                        <th>Stock</th>
                        <th>État</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {produits.map((p) => (
                        <tr key={p.id}>
                          <td style={{ fontWeight: 700 }}>{p.titre}</td>
                          <td>{p.region}</td>
                          <td className="mono">{Number(p.prix_unitaire).toLocaleString('fr-FR')} FCFA</td>
                          <td className="mono">{p.stock_disponible} {p.unite}</td>
                          <td><StatusBadge status={p.est_en_vente ? 'EN_VENTE' : 'STOCK'} /></td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ minHeight: '36px', padding: '0.25rem 0.75rem', fontSize: '0.8rem' }}
                              onClick={() => {
                                setProduitError('');
                                setEditingProduit({
                                  id: p.id,
                                  titre: p.titre,
                                  prix_unitaire: String(p.prix_unitaire ?? ''),
                                  seuil_alerte: String(p.seuil_alerte ?? 10),
                                  est_en_vente: Boolean(p.est_en_vente)
                                });
                              }}
                            >
                              <Pencil size={13} aria-hidden="true" />
                              <span>Modifier</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Wallet size={17} color="var(--primary)" aria-hidden="true" /> Rémunérations producteurs ({paiementsAgri.length})
            </h2>
            {paiementsAgri.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>Aucun reçu producteur enregistré.</p>
            ) : (
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>N° Reçu</th>
                      <th>Producteur</th>
                      <th>Net</th>
                      <th>Commission</th>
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
                        <td className="mono">
                          {Number(pa.montant_commission || 0).toLocaleString('fr-FR')} FCFA ({pa.taux_commission_pct}%)
                        </td>
                        <td>
                          <span className="badge">
                            {pa.statut === 'A_DECAISSER'
                              ? 'À décaisser'
                              : pa.statut === 'DECAISSE'
                              ? 'Décaissé'
                              : 'Payé'}
                          </span>
                        </td>
                        <td>
                          {pa.statut === 'A_DECAISSER' ? (
                            disburseTarget.id === pa.id ? (
                              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                <select
                                  className="input"
                                  aria-label="Mode de décaissement"
                                  style={{ minHeight: '34px', width: '130px', fontSize: '0.78rem' }}
                                  value={disburseTarget.mode_paiement}
                                  onChange={(e) => setDisburseTarget((prev) => ({ ...prev, mode_paiement: e.target.value }))}
                                >
                                  <option value="WAVE">Wave</option>
                                  <option value="ORANGE_MONEY">Orange Money</option>
                                  <option value="ESPECES">Espèces</option>
                                </select>
                                <input
                                  type="text"
                                  className="input mono"
                                  placeholder="Réf. (optionnel)"
                                  style={{ minHeight: '34px', width: '130px', fontSize: '0.78rem' }}
                                  value={disburseTarget.reference_paiement}
                                  onChange={(e) => setDisburseTarget((prev) => ({ ...prev, reference_paiement: e.target.value }))}
                                />
                                <button
                                  type="button"
                                  className="btn btn-primary"
                                  style={{ minHeight: '34px', padding: '0.2rem 0.65rem', fontSize: '0.78rem' }}
                                  disabled={disbursingId === pa.id}
                                  onClick={async () => {
                                    setDisbursingId(pa.id);
                                    try {
                                      await apiRequest(`/api/admin/paiements-agriculteurs/${pa.id}/decaisser`, {
                                        method: 'PATCH',
                                        token,
                                        body: {
                                          mode_paiement: disburseTarget.mode_paiement,
                                          reference_paiement: disburseTarget.reference_paiement || null
                                        }
                                      });
                                      toast.success(`Décaissement ${pa.numero_recu} enregistré.`);
                                      setDisburseTarget({ id: null, mode_paiement: 'WAVE', reference_paiement: '' });
                                      await loadAll();
                                    } catch (err) {
                                      toast.apiError(err);
                                    } finally {
                                      setDisbursingId(null);
                                    }
                                  }}
                                >
                                  {disbursingId === pa.id ? '...' : 'Confirmer'}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary"
                                  style={{ minHeight: '34px', padding: '0.2rem 0.6rem', fontSize: '0.78rem' }}
                                  onClick={() => setDisburseTarget({ id: null, mode_paiement: 'WAVE', reference_paiement: '' })}
                                >
                                  Annuler
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-primary"
                                style={{ minHeight: '36px', padding: '0.25rem 0.75rem', fontSize: '0.8rem' }}
                                onClick={() => setDisburseTarget({ id: pa.id, mode_paiement: 'WAVE', reference_paiement: '' })}
                              >
                                Décaisser
                              </button>
                            )
                          ) : (
                            <span style={{ fontSize: '0.8rem', color: 'var(--on-surface-variant)' }}>
                              {pa.mode_paiement || '—'} {pa.reference_paiement ? `(${pa.reference_paiement})` : ''}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Users size={17} color="var(--primary)" aria-hidden="true" /> Compte rendu des agents ({(caisse.encaissements_par_agent || []).length})
            </h2>
            {(caisse.encaissements_par_agent || []).length === 0 ? (
              <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>Aucun encaissement ou versement agent enregistré.</p>
            ) : (
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Agent</th>
                      <th>Livraisons</th>
                      <th>Total encaissé</th>
                      <th>Paiements agri</th>
                      <th>Total versé</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(caisse.encaissements_par_agent || []).map((ag) => (
                      <tr key={ag.agent_id}>
                        <td style={{ fontWeight: 700 }}>{ag.agent_nom}</td>
                        <td className="mono">{ag.nb_commandes_livrees}</td>
                        <td className="mono" style={{ color: 'var(--primary)', fontWeight: 700 }}>
                          {Number(ag.total_encaisse || 0).toLocaleString('fr-FR')} FCFA
                        </td>
                        <td className="mono">{ag.nb_paiements_agri}</td>
                        <td className="mono">
                          {Number(ag.total_verse_agriculteurs || 0).toLocaleString('fr-FR')} FCFA
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Wallet size={17} color="var(--primary)" aria-hidden="true" /> Parcours complet des transactions ({(caisse.journal_transactions || []).length})
            </h2>
            {(caisse.journal_transactions || []).length === 0 ? (
              <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>Aucune transaction enregistrée.</p>
            ) : (
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Type</th>
                      <th>Acteur</th>
                      <th>Réf.</th>
                      <th>Montant</th>
                      <th>Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(caisse.journal_transactions || []).map((tx) => (
                      <tr key={tx.id}>
                        <td className="mono">{tx.date ? new Date(tx.date).toLocaleString('fr-FR') : '—'}</td>
                        <td style={{ fontWeight: 600 }}>{tx.type}</td>
                        <td>{tx.acteur_nom} ({ROLE_LABELS[tx.acteur_role] || tx.acteur_role})</td>
                        <td className="mono">{tx.reference}</td>
                        <td className="mono" style={{ fontWeight: 700, color: tx.sens === 'ENTREE' ? 'var(--primary)' : 'var(--on-surface)' }}>
                          {tx.sens === 'SORTIE' ? '-' : '+'}{Number(tx.montant || 0).toLocaleString('fr-FR')} FCFA
                        </td>
                        <td><span className="badge">{tx.statut}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'users' && (
        <section className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.75rem', flexWrap: 'wrap', flex: '1 1 280px' }}>
              <h2 style={{ margin: '0 0 0.45rem', fontSize: '1.08rem' }}>Comptes ({filteredUsers.length})</h2>
              <div className="form-field" style={{ minWidth: '180px', maxWidth: '220px', marginBottom: 0 }}>
                <label htmlFor="admin-user-role-filter">Filtrer par rôle</label>
                <select
                  id="admin-user-role-filter"
                  className="input"
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value)}
                >
                  <option value="">Tous les rôles</option>
                  <option value="CLIENT">Client</option>
                  <option value="AGRICULTEUR">Agriculteur</option>
                  <option value="AGENT_TERRAIN">Agent de terrain</option>
                  <option value="ADMIN">Administrateur</option>
                </select>
              </div>
            </div>
            <button type="button" className="btn btn-primary" onClick={() => { setCreateError(''); setCreateOpen(true); }}>
              <UserPlus size={15} aria-hidden="true" />
              <span>Créer un compte</span>
            </button>
          </div>
          {filteredUsers.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>Aucun compte trouvé.</p>
          ) : (
            <>
              <div className="agent-mobile-cards">
                {filteredUsers.map((u) => {
                  const isActive = u.is_active !== false;
                  const isSelf = u.id === user?.id;
                  return (
                    <article key={u.id} className="agent-queue-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontWeight: 700, overflowWrap: 'break-word' }}>{u.nom}</div>
                          <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)', overflowWrap: 'anywhere' }}>{u.email}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--on-surface-variant)', marginTop: '0.15rem' }}>
                            {u.region || '—'}
                          </div>
                        </div>
                        <span
                          style={{
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            color: isActive ? 'var(--primary)' : 'var(--error)',
                            flexShrink: 0
                          }}
                        >
                          {isActive ? 'Actif' : 'Suspendu'}
                        </span>
                      </div>
                      <div className="form-field" style={{ marginBottom: 0 }}>
                        <label htmlFor={`role-mob-${u.id}`}>Rôle</label>
                        <select id={`role-mob-${u.id}`} className="input" value={u.role} onChange={(e) => handleRoleChange(u.id, e.target.value)}>
                          <option value="CLIENT">Client</option>
                          <option value="AGRICULTEUR">Agriculteur</option>
                          <option value="AGENT_TERRAIN">Agent de terrain</option>
                          <option value="ADMIN">Administrateur</option>
                        </select>
                      </div>
                      {!isSelf && (
                        <button
                          type="button"
                          className={`btn ${isActive ? 'btn-danger-outline' : 'btn-secondary'}`}
                          style={{ minHeight: '38px', fontSize: '0.8rem', alignSelf: 'flex-start' }}
                          disabled={updatingUserStatusId === u.id}
                          onClick={() => handleToggleUserStatus(u)}
                        >
                          {updatingUserStatusId === u.id ? 'Mise à jour...' : isActive ? 'Suspendre' : 'Réactiver'}
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>

              <div className="data-table-wrap agent-desktop-table">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Nom</th>
                      <th>Email</th>
                      <th>Région</th>
                      <th>Rôle</th>
                      <th>Statut</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => {
                      const isActive = u.is_active !== false;
                      const isSelf = u.id === user?.id;
                      return (
                        <tr key={u.id}>
                          <td style={{ fontWeight: 700 }}>{u.nom}</td>
                          <td className="mono">{u.email}</td>
                          <td>{u.region || '—'}</td>
                          <td>
                            <select
                              className="input"
                              aria-label={`Rôle de ${u.email}`}
                              value={u.role}
                              onChange={(e) => handleRoleChange(u.id, e.target.value)}
                              style={{ minWidth: '155px', maxWidth: '185px' }}
                            >
                              <option value="CLIENT">Client</option>
                              <option value="AGRICULTEUR">Agriculteur</option>
                              <option value="AGENT_TERRAIN">Agent de terrain</option>
                              <option value="ADMIN">Administrateur</option>
                            </select>
                          </td>
                          <td>
                            <span
                              style={{
                                fontSize: '0.82rem',
                                fontWeight: 700,
                                color: isActive ? 'var(--primary)' : 'var(--error)'
                              }}
                            >
                              {isActive ? 'Actif' : 'Suspendu'}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            {isSelf ? (
                              <span style={{ fontSize: '0.8rem', color: 'var(--on-surface-variant)' }}>Vous</span>
                            ) : (
                              <button
                                type="button"
                                className={`btn ${isActive ? 'btn-danger-outline' : 'btn-secondary'}`}
                                style={{ minHeight: '36px', padding: '0.25rem 0.7rem', fontSize: '0.78rem' }}
                                disabled={updatingUserStatusId === u.id}
                                onClick={() => handleToggleUserStatus(u)}
                              >
                                {updatingUserStatusId === u.id ? '...' : isActive ? 'Suspendre' : 'Réactiver'}
                              </button>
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
      )}

      {tab === 'seuils' && (
        <section className="card" style={{ display: 'grid', gap: '0.85rem' }}>
          {seuils.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>Aucun seuil configuré.</p>
          ) : (
            seuils.map((s) => (
              <div
                key={s.cle}
                className="admin-seuil-row"
              >
                <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                  <div style={{ fontWeight: 700, overflowWrap: 'anywhere', color: 'var(--on-surface)' }}>
                    {s.description || s.cle}
                  </div>
                  {s.description && s.cle && (
                    <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--on-surface-variant)', marginTop: '0.15rem' }}>
                      {s.cle}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <input
                    className="input mono"
                    type="number"
                    step="0.1"
                    aria-label={`Seuil ${s.cle}`}
                    value={seuilEdits[s.cle] ?? ''}
                    onChange={(e) => setSeuilEdits((prev) => ({ ...prev, [s.cle]: e.target.value }))}
                    style={{ width: '112px' }}
                  />
                  <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--on-surface-variant)', minWidth: '32px' }}>{s.unite}</span>
                  <button type="button" className="btn btn-primary" onClick={() => handleSaveSeuil(s.cle)}>Enregistrer</button>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {tab === 'audit' && (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', flex: '1 1 320px' }}>
              <div className="form-field" style={{ minWidth: 'min(180px, 100%)', flex: '1 1 180px', maxWidth: '240px', marginBottom: 0 }}>
                <label htmlFor="audit-result-select">Résultat</label>
                <select id="audit-result-select" className="input" value={auditResultFilter} onChange={(e) => setAuditResultFilter(e.target.value)}>
                  <option value="">Tous les résultats</option>
                  <option value="SUCCES">Succès</option>
                  <option value="ECHEC">Échec</option>
                  <option value="REFUS">Refus</option>
                </select>
              </div>
              <div className="form-field" style={{ minWidth: 'min(180px, 100%)', flex: '1 1 180px', maxWidth: '240px', marginBottom: 0 }}>
                <label htmlFor="audit-entity-select">Entité</label>
                <select id="audit-entity-select" className="input" value={auditEntityFilter} onChange={(e) => setAuditEntityFilter(e.target.value)}>
                  <option value="">Toutes les entités</option>
                  <option value="SIGNALEMENT">Signalement</option>
                  <option value="PRODUIT">Produit</option>
                  <option value="COMMANDE">Commande</option>
                  <option value="USER">Utilisateur</option>
                  <option value="CONFIG_SEUIL">Seuil système</option>
                  <option value="ALERTE">Alerte</option>
                  <option value="STOCK_MOUVEMENT">Mouvement stock</option>
                  <option value="HISTORIQUE_PRIX">Relevé prix</option>
                  <option value="DIAGNOSTIC_MALADIE">Diagnostic maladie</option>
                  <option value="PREDICTION_RENDEMENT">Prédiction rendement</option>
                  <option value="PLAN_IRRIGATION">Plan irrigation</option>
                  <option value="PAIEMENT_COMMANDE">Paiement client</option>
                  <option value="PAIEMENT_AGRI">Paiement producteur</option>
                </select>
              </div>
            </div>
          </div>

          {filteredAudits.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>Aucun événement d’audit pour ce filtre.</p>
          ) : (
            <>
              <div className="agent-mobile-cards">
                {filteredAudits.map((a) => (
                  <article key={a.id} className="agent-queue-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--on-surface)' }}>
                        {ROLE_LABELS[a.acteur_role] || 'Visiteur'}
                      </span>
                      <span className={`badge ${a.resultat === 'SUCCES' ? 'audit-result--success' : 'audit-result--error'}`}>
                        {formatAuditResult(a.resultat)}
                      </span>
                    </div>
                    <div className="mono" style={{ fontWeight: 700, fontSize: '0.82rem', overflowWrap: 'anywhere' }}>{a.action}</div>
                    <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--on-surface-variant)' }}>
                      {ENTITY_LABELS[a.entite_type] || a.entite_type} • {new Date(a.created_at).toLocaleString('fr-FR')}
                    </div>
                  </article>
                ))}
              </div>

              <div className="data-table-wrap agent-desktop-table">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Rôle</th>
                      <th>Action</th>
                      <th>Entité</th>
                      <th>Résultat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAudits.map((a) => (
                      <tr key={a.id}>
                        <td className="mono">{new Date(a.created_at).toLocaleString('fr-FR')}</td>
                        <td>{ROLE_LABELS[a.acteur_role] || 'Visiteur'}</td>
                        <td className="mono" style={{ fontWeight: 700 }}>{a.action}</td>
                        <td>{ENTITY_LABELS[a.entite_type] || a.entite_type}</td>
                        <td>
                          <span className={`badge ${a.resultat === 'SUCCES' ? 'audit-result--success' : 'audit-result--error'}`}>
                            {formatAuditResult(a.resultat)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {editingProduit && (
        <div className="modal-backdrop-center" role="dialog" aria-modal="true" aria-label="Modifier le produit" onClick={() => setEditingProduit(null)}>
          <form
            className="card surface-enter"
            style={{ width: '100%', maxWidth: '440px', maxHeight: 'calc(100dvh - 2rem)', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveProduit}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>{editingProduit.titre}</h2>
              <button type="button" className="theme-toggle-btn" aria-label="Fermer" onClick={() => setEditingProduit(null)}>
                <X size={16} />
              </button>
            </div>

            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="admin-prod-prix">Prix unitaire (FCFA)</label>
                <input
                  id="admin-prod-prix"
                  className="input mono"
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={editingProduit.prix_unitaire}
                  onChange={(e) => setEditingProduit((p) => ({ ...p, prix_unitaire: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label htmlFor="admin-prod-seuil">Seuil d’alerte</label>
                <input
                  id="admin-prod-seuil"
                  className="input mono"
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={editingProduit.seuil_alerte}
                  onChange={(e) => setEditingProduit((p) => ({ ...p, seuil_alerte: e.target.value }))}
                />
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.86rem', color: 'var(--on-surface)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={editingProduit.est_en_vente}
                onChange={(e) => setEditingProduit((p) => ({ ...p, est_en_vente: e.target.checked }))}
              />
              <span>Produit visible en vente dans la boutique</span>
            </label>

            {produitError && (
              <div role="alert" style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--error)' }}>
                {produitError}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setEditingProduit(null)}>Annuler</button>
              <button type="submit" className="btn btn-primary" disabled={savingProduit}>
                {savingProduit ? 'Enregistrement...' : 'Enregistrer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {createOpen && (
        <div className="modal-backdrop-center" role="dialog" aria-modal="true" aria-label="Créer un compte" onClick={() => setCreateOpen(false)}>
          <form
            className="card surface-enter"
            style={{ width: '100%', maxWidth: '460px', maxHeight: 'calc(100dvh - 2rem)', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateUser}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Créer un compte</h2>
              <button type="button" className="theme-toggle-btn" aria-label="Fermer" onClick={() => setCreateOpen(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="form-field">
              <label htmlFor="admin-new-nom">Nom complet</label>
              <input id="admin-new-nom" className="input" type="text" required value={newUser.nom} onChange={(e) => setNewUser((p) => ({ ...p, nom: e.target.value }))} />
            </div>

            <div className="form-field">
              <label htmlFor="admin-new-email">Email</label>
              <input id="admin-new-email" className="input" type="email" required value={newUser.email} onChange={(e) => setNewUser((p) => ({ ...p, email: e.target.value }))} />
            </div>

            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="admin-new-role">Rôle</label>
                <select id="admin-new-role" className="input" value={newUser.role} onChange={(e) => setNewUser((p) => ({ ...p, role: e.target.value }))}>
                  <option value="AGENT_TERRAIN">Agent de terrain</option>
                  <option value="AGRICULTEUR">Agriculteur</option>
                  <option value="CLIENT">Client</option>
                  <option value="ADMIN">Administrateur</option>
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="admin-new-region">Région</label>
                <select id="admin-new-region" className="input" value={newUser.region} onChange={(e) => setNewUser((p) => ({ ...p, region: e.target.value }))}>
                  {SENEGAL_ZONES.map((z) => <option key={z.region} value={z.region}>{z.region}</option>)}
                </select>
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="admin-new-pwd">Mot de passe (8+ caractères)</label>
              <input id="admin-new-pwd" className="input" type="password" minLength={8} required value={newUser.password} onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))} />
            </div>

            {createError && (
              <div role="alert" style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--error)' }}>
                {createError}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setCreateOpen(false)}>Annuler</button>
              <button type="submit" className="btn btn-primary" disabled={creating}>{creating ? 'Création...' : 'Créer le compte'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
