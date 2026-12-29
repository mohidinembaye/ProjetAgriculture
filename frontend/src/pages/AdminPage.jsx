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
  Activity,
  BarChart3,
  Bell,
  FileLock2,
  Lock,
  Package,
  RefreshCw,
  ShieldOff,
  ShoppingBag,
  Sliders,
  Sprout,
  UserPlus,
  Users,
  Wallet,
  X
} from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { RoleBadge, StatusBadge } from '../components/StatusBadge.jsx';
import { SENEGAL_ZONES } from '../utils/senegalRegions.js';

function AdminChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="recharts-glass-tooltip">
      <div style={{ fontWeight: 700, color: '#34D399' }}>{label}</div>
      <div className="mono" style={{ fontSize: '0.78rem' }}>{payload[0].value}</div>
    </div>
  );
}

export function AdminPage({ onRequireAuth }) {
  const { user, token } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState('dashboard');
  const [users, setUsers] = useState([]);
  const [seuils, setSeuils] = useState([]);
  const [audits, setAudits] = useState([]);
  const [signalements, setSignalements] = useState([]);
  const [produits, setProduits] = useState([]);
  const [alertes, setAlertes] = useState([]);
  const [caisse, setCaisse] = useState({
    total_commandes: 0,
    commandes_confirmees: 0,
    commandes_annulees: 0,
    chiffre_affaires: 0,
    produits_en_vente: 0,
    valeur_stock: 0,
    commandes: []
  });
  const [seuilEdits, setSeuilEdits] = useState({});
  const [auditFilter, setAuditFilter] = useState('');
  const [loading, setLoading] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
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
    try {
      const [uData, sData, aData, sigData, prodData, alData, cData] = await Promise.all([
        apiRequest('/api/admin/users', { token }),
        apiRequest('/api/admin/seuils', { token }),
        apiRequest('/api/admin/audit', { token }),
        apiRequest('/api/signalements', { token }).catch(() => ({ signalements: [] })),
        apiRequest('/api/stock', { token }).catch(() => ({ produits: [] })),
        apiRequest('/api/alertes', { token }).catch(() => ({ alertes: [] })),
        apiRequest('/api/admin/caisse', { token }).catch(() => null)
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
      if (showToast) toast.info('Données de pilotage actualisées.');
    } catch (err) {
      toast.apiError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [token, isAdmin]);

  const roleChartData = useMemo(() => {
    const counts = { CLIENT: 0, AGRICULTEUR: 0, AGENT_TERRAIN: 0, ADMIN: 0 };
    for (const u of users) counts[u.role] = (counts[u.role] || 0) + 1;
    return [
      { name: 'Clients', count: counts.CLIENT, fill: '#10B981' },
      { name: 'Agriculteurs', count: counts.AGRICULTEUR, fill: '#047857' },
      { name: 'Agents', count: counts.AGENT_TERRAIN, fill: '#0F6B46' },
      { name: 'Admins', count: counts.ADMIN, fill: '#1E332B' }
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

  const filteredAudits = useMemo(() => {
    if (!auditFilter) return audits;
    return audits.filter((a) => a.resultat === auditFilter || a.entite_type === auditFilter);
  }, [audits, auditFilter]);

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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Pilotage &amp; Administration</h1>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.86rem', color: 'var(--on-surface-variant)' }}>
            Vision globale, caisse &amp; boutique, création de comptes, seuils et audit immuable.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
            <UserPlus size={15} aria-hidden="true" />
            <span>Créer un compte</span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => loadAll(true)} disabled={loading}>
            <RefreshCw size={15} aria-hidden="true" />
            <span>Actualiser</span>
          </button>
        </div>
      </header>

      <div className="tablist-pill" role="tablist" aria-label="Sections administration">
        <button type="button" role="tab" aria-selected={tab === 'dashboard'} className={`tab-pill ${tab === 'dashboard' ? 'active' : ''}`} onClick={() => setTab('dashboard')}>
          <BarChart3 size={15} />
          <span>Tableau de bord</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'caisse'} className={`tab-pill ${tab === 'caisse' ? 'active' : ''}`} onClick={() => setTab('caisse')}>
          <Wallet size={15} />
          <span>Boutique &amp; Caisse</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'users'} className={`tab-pill ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>
          <Users size={15} />
          <span>Comptes ({users.length})</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'seuils'} className={`tab-pill ${tab === 'seuils' ? 'active' : ''}`} onClick={() => setTab('seuils')}>
          <Sliders size={15} />
          <span>Seuils</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'audit'} className={`tab-pill ${tab === 'audit' ? 'active' : ''}`} onClick={() => setTab('audit')}>
          <FileLock2 size={15} />
          <span>Audit ({audits.length})</span>
        </button>
      </div>

      {tab === 'dashboard' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
          <section className="kpi-grid" aria-label="Indicateurs globaux">
            <div className="kpi-box">
              <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Wallet size={13} color="var(--primary)" /> Chiffre d’affaires
              </div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.55rem', marginTop: '0.2rem' }}>
                {Number(caisse.chiffre_affaires || 0).toLocaleString('fr-FR')} FCFA
              </div>
            </div>

            <div className="kpi-box">
              <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Users size={13} color="var(--primary)" /> Comptes
              </div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.7rem', marginTop: '0.2rem' }}>
                {users.length}
              </div>
            </div>

            <div className="kpi-box">
              <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Sprout size={13} color="var(--primary)" /> Récoltes suivies
              </div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.7rem', marginTop: '0.2rem' }}>
                {signalements.length}
              </div>
            </div>

            <div className="kpi-box">
              <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Package size={13} color="var(--primary)" /> Stock global
              </div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.7rem', marginTop: '0.2rem' }}>
                {totalStock.toLocaleString('fr-FR')} kg
              </div>
            </div>

            <div className="kpi-box">
              <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Bell size={13} color="var(--primary)" /> Alertes actives
              </div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.7rem', marginTop: '0.2rem' }}>
                {unreadAlerts}
              </div>
            </div>

            <div className="kpi-box">
              <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Activity size={13} color="var(--primary)" /> Audit
              </div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.7rem', marginTop: '0.2rem' }}>
                {audits.length}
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
          <section className="kpi-grid">
            <div className="kpi-box">
              <div className="kpi-label">Caisse encaissée</div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.6rem', color: 'var(--primary)' }}>
                {Number(caisse.chiffre_affaires || 0).toLocaleString('fr-FR')} FCFA
              </div>
            </div>
            <div className="kpi-box">
              <div className="kpi-label">Commandes confirmées</div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.6rem' }}>
                {caisse.commandes_confirmees}
              </div>
            </div>
            <div className="kpi-box">
              <div className="kpi-label">Commandes annulées</div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.6rem' }}>
                {caisse.commandes_annulees}
              </div>
            </div>
            <div className="kpi-box">
              <div className="kpi-label">Valeur stock en vente</div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.6rem' }}>
                {Number(caisse.valeur_stock || 0).toLocaleString('fr-FR')} FCFA
              </div>
            </div>
          </section>

          <section className="card">
            <h2 style={{ margin: '0 0 0.85rem', fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <ShoppingBag size={17} color="var(--primary)" /> Commandes boutique ({caisse.total_commandes})
            </h2>
            {(caisse.commandes || []).length === 0 ? (
              <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>Aucune commande enregistrée.</p>
            ) : (
              <>
                <div className="agent-mobile-cards">
                  {(caisse.commandes || []).map((c) => (
                    <article key={c.id} className="agent-queue-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                        <strong className="mono">#{String(c.id).slice(0, 8)}</strong>
                        <StatusBadge status={c.statut} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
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
                          <td className="mono">#{String(c.id).slice(0, 8)}</td>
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
              <Package size={17} color="var(--primary)" /> Catalogue &amp; stock ({produits.length})
            </h2>
            <div className="agent-mobile-cards">
              {produits.map((p) => (
                <article key={p.id} className="agent-queue-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <strong>{p.titre}</strong>
                    <span className="badge mono">{p.est_en_vente ? 'EN_VENTE' : 'STOCK'}</span>
                  </div>
                  <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--on-surface-variant)' }}>
                    {p.stock_disponible} {p.unite} • {Number(p.prix_unitaire).toLocaleString('fr-FR')} FCFA • {p.region}
                  </div>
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
                  </tr>
                </thead>
                <tbody>
                  {produits.map((p) => (
                    <tr key={p.id}>
                      <td style={{ fontWeight: 700 }}>{p.titre}</td>
                      <td>{p.region}</td>
                      <td className="mono">{Number(p.prix_unitaire).toLocaleString('fr-FR')} FCFA</td>
                      <td className="mono">{p.stock_disponible} {p.unite}</td>
                      <td><span className="badge mono">{p.est_en_vente ? 'EN_VENTE' : 'STOCK'}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'users' && (
        <section className="card">
          <div className="agent-mobile-cards">
            {users.map((u) => (
              <article key={u.id} className="agent-queue-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>{u.nom}</div>
                    <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>{u.email}</div>
                  </div>
                  <RoleBadge role={u.role} />
                </div>
                <div className="form-field">
                  <label htmlFor={`role-mob-${u.id}`}>Changer le rôle</label>
                  <select id={`role-mob-${u.id}`} className="input" value={u.role} onChange={(e) => handleRoleChange(u.id, e.target.value)}>
                    <option value="CLIENT">CLIENT</option>
                    <option value="AGRICULTEUR">AGRICULTEUR</option>
                    <option value="AGENT_TERRAIN">AGENT_TERRAIN</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
              </article>
            ))}
          </div>

          <div className="data-table-wrap agent-desktop-table">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nom</th>
                  <th>Email</th>
                  <th>Rôle</th>
                  <th>Changer le rôle</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 700 }}>{u.nom}</td>
                    <td className="mono">{u.email}</td>
                    <td><RoleBadge role={u.role} /></td>
                    <td>
                      <select aria-label={`Rôle de ${u.email}`} value={u.role} onChange={(e) => handleRoleChange(u.id, e.target.value)} style={{ maxWidth: '185px' }}>
                        <option value="CLIENT">CLIENT</option>
                        <option value="AGRICULTEUR">AGRICULTEUR</option>
                        <option value="AGENT_TERRAIN">AGENT_TERRAIN</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'seuils' && (
        <section className="card" style={{ display: 'grid', gap: '0.85rem' }}>
          {seuils.map((s) => (
            <div key={s.cle} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', paddingBottom: '0.8rem', borderBottom: '1px solid var(--outline-variant)' }}>
              <div>
                <div className="mono" style={{ fontWeight: 700 }}>{s.cle}</div>
                <div style={{ fontSize: '0.82rem', color: 'var(--on-surface-variant)' }}>{s.description}</div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <input type="number" step="0.1" aria-label={`Seuil ${s.cle}`} value={seuilEdits[s.cle] ?? ''} onChange={(e) => setSeuilEdits((prev) => ({ ...prev, [s.cle]: e.target.value }))} style={{ width: '110px' }} />
                <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--on-surface-variant)' }}>{s.unite}</span>
                <button type="button" className="btn btn-primary" onClick={() => handleSaveSeuil(s.cle)}>Enregistrer</button>
              </div>
            </div>
          ))}
        </section>
      )}

      {tab === 'audit' && (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div className="form-field" style={{ minWidth: '220px' }}>
              <label htmlFor="audit-filter-select">Filtrer l’audit</label>
              <select id="audit-filter-select" className="input" value={auditFilter} onChange={(e) => setAuditFilter(e.target.value)}>
                <option value="">Tous les événements</option>
                <option value="SUCCES">SUCCES</option>
                <option value="ECHEC">ECHEC</option>
                <option value="SIGNALEMENT">SIGNALEMENT</option>
                <option value="PRODUIT">PRODUIT</option>
                <option value="COMMANDE">COMMANDE</option>
              </select>
            </div>
            <span className="badge mono"><FileLock2 size={13} /> Immuable • Lecture seule</span>
          </div>

          <div className="agent-mobile-cards">
            {filteredAudits.map((a) => (
              <article key={a.id} className="agent-queue-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <RoleBadge role={a.acteur_role || 'VISITEUR'} />
                  <span className="badge mono" style={{ color: a.resultat === 'SUCCES' ? 'var(--primary)' : 'var(--error)', background: a.resultat === 'SUCCES' ? 'var(--emerald-soft)' : 'var(--error-container)' }}>
                    {a.resultat}
                  </span>
                </div>
                <div className="mono" style={{ fontWeight: 700, fontSize: '0.82rem' }}>{a.action}</div>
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
                    <td><RoleBadge role={a.acteur_role || 'VISITEUR'} /></td>
                    <td className="mono" style={{ fontWeight: 700 }}>{a.action}</td>
                    <td className="mono">{a.entite_type}</td>
                    <td>
                      <span className="badge mono" style={{ color: a.resultat === 'SUCCES' ? 'var(--primary)' : 'var(--error)', background: a.resultat === 'SUCCES' ? 'var(--emerald-soft)' : 'var(--error-container)' }}>
                        {a.resultat}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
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
