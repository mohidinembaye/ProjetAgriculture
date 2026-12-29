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
  Sliders,
  Sprout,
  Users
} from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { RoleBadge } from '../components/StatusBadge.jsx';

function AdminChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="recharts-glass-tooltip">
      <div style={{ fontWeight: 700, color: '#34D399' }}>{label}</div>
      <div className="mono" style={{ fontSize: '0.78rem' }}>
        {payload[0].value}
      </div>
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
  const [seuilEdits, setSeuilEdits] = useState({});
  const [auditFilter, setAuditFilter] = useState('');
  const [loading, setLoading] = useState(false);

  const isAdmin = user?.role === 'ADMIN';

  async function loadAll(showToast = false) {
    if (!token || !isAdmin) return;
    setLoading(true);
    try {
      const [uData, sData, aData, sigData, prodData, alData] = await Promise.all([
        apiRequest('/api/admin/users', { token }),
        apiRequest('/api/admin/seuils', { token }),
        apiRequest('/api/admin/audit', { token }),
        apiRequest('/api/signalements', { token }).catch(() => ({ signalements: [] })),
        apiRequest('/api/stock/produits', { token }).catch(() => ({ produits: [] })),
        apiRequest('/api/alertes', { token }).catch(() => ({ alertes: [] }))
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
      if (showToast) toast.info('Tableau de bord actualisé.');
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
    for (const u of users) {
      counts[u.role] = (counts[u.role] || 0) + 1;
    }
    return [
      { name: 'Clients', count: counts.CLIENT, fill: '#10B981' },
      { name: 'Agriculteurs', count: counts.AGRICULTEUR, fill: '#047857' },
      { name: 'Agents', count: counts.AGENT_TERRAIN, fill: '#0F6B46' },
      { name: 'Admins', count: counts.ADMIN, fill: '#0E1714' }
    ];
  }, [users]);

  const statusChartData = useMemo(() => {
    const counts = { SIGNALE: 0, ASSIGNE: 0, COLLECTE_STOCKEE: 0, EN_VENTE: 0, REJETE: 0 };
    for (const s of signalements) {
      counts[s.statut] = (counts[s.statut] || 0) + 1;
    }
    return [
      { name: 'Signalés', count: counts.SIGNALE, fill: '#64748B' },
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
            Vue globale, gestion des rôles, seuils métier et journal d’audit immuable.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={() => loadAll(true)} disabled={loading}>
            <RefreshCw size={15} aria-hidden="true" />
            <span>Actualiser</span>
          </button>
        </div>
      </header>

      <div className="tablist-pill" role="tablist" aria-label="Sections administration">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'dashboard'}
          className={`tab-pill ${tab === 'dashboard' ? 'active' : ''}`}
          onClick={() => setTab('dashboard')}
        >
          <BarChart3 size={15} />
          <span>Tableau de bord</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'users'}
          className={`tab-pill ${tab === 'users' ? 'active' : ''}`}
          onClick={() => setTab('users')}
        >
          <Users size={15} />
          <span>Utilisateurs ({users.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'seuils'}
          className={`tab-pill ${tab === 'seuils' ? 'active' : ''}`}
          onClick={() => setTab('seuils')}
        >
          <Sliders size={15} />
          <span>Seuils</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'audit'}
          className={`tab-pill ${tab === 'audit' ? 'active' : ''}`}
          onClick={() => setTab('audit')}
        >
          <FileLock2 size={15} />
          <span>Audit ({audits.length})</span>
        </button>
      </div>

      {tab === 'dashboard' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
          <section className="kpi-grid" aria-label="Indicateurs globaux">
            <div className="kpi-box">
              <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Users size={13} color="var(--primary)" /> Utilisateurs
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
                <Package size={13} color="var(--primary)" /> Stock total
              </div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.7rem', marginTop: '0.2rem' }}>
                {totalStock.toLocaleString('fr-FR')} kg
              </div>
            </div>

            <div className="kpi-box">
              <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Bell size={13} color="var(--primary)" /> Alertes non lues
              </div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.7rem', marginTop: '0.2rem' }}>
                {unreadAlerts}
              </div>
            </div>

            <div className="kpi-box">
              <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Activity size={13} color="var(--primary)" /> Traces d’audit
              </div>
              <div className="font-headline tabular-nums" style={{ fontSize: '1.7rem', marginTop: '0.2rem' }}>
                {audits.length}
              </div>
            </div>
          </section>

          <section className="bento-grid">
            <div className="card bento-6">
              <h2 style={{ margin: '0 0 0.85rem', fontSize: '1.05rem' }}>Utilisateurs par rôle</h2>
              <div style={{ width: '100%', height: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={roleChartData} margin={{ top: 10, right: 12, left: -16, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: 'var(--on-surface-variant)', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'var(--on-surface-variant)', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip content={<AdminChartTooltip />} />
                    <Bar dataKey="count" radius={[7, 7, 0, 0]} maxBarSize={48} isAnimationActive={true}>
                      {roleChartData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} />
                      ))}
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
                      {statusChartData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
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
                    <div style={{ fontWeight: 700, color: 'var(--on-surface)' }}>{u.nom}</div>
                    <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>{u.email}</div>
                  </div>
                  <RoleBadge role={u.role} />
                </div>
                <div className="form-field">
                  <label htmlFor={`role-mob-${u.id}`}>Attribuer un rôle</label>
                  <select
                    id={`role-mob-${u.id}`}
                    className="input"
                    value={u.role}
                    onChange={(e) => handleRoleChange(u.id, e.target.value)}
                  >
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
                      <select
                        aria-label={`Rôle de ${u.email}`}
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        style={{ maxWidth: '185px' }}
                      >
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
            <div
              key={s.cle}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                paddingBottom: '0.8rem',
                borderBottom: '1px solid var(--outline-variant)'
              }}
            >
              <div>
                <div className="mono" style={{ fontWeight: 700 }}>{s.cle}</div>
                <div style={{ fontSize: '0.82rem', color: 'var(--on-surface-variant)' }}>{s.description}</div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="number"
                  step="0.1"
                  aria-label={`Seuil ${s.cle}`}
                  value={seuilEdits[s.cle] ?? ''}
                  onChange={(e) => setSeuilEdits((prev) => ({ ...prev, [s.cle]: e.target.value }))}
                  style={{ width: '110px' }}
                />
                <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--on-surface-variant)' }}>{s.unite}</span>
                <button type="button" className="btn btn-primary" onClick={() => handleSaveSeuil(s.cle)}>
                  Enregistrer
                </button>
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
              <select
                id="audit-filter-select"
                className="input"
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value)}
              >
                <option value="">Tous les événements</option>
                <option value="SUCCES">SUCCES</option>
                <option value="ECHEC">ECHEC</option>
                <option value="SIGNALEMENT">SIGNALEMENT</option>
                <option value="PRODUIT">PRODUIT</option>
                <option value="COMMANDE">COMMANDE</option>
              </select>
            </div>

            <span className="badge mono">
              <FileLock2 size={13} /> Immuable • Lecture seule
            </span>
          </div>

          <div className="agent-mobile-cards">
            {filteredAudits.length === 0 ? (
              <p style={{ margin: 0, textAlign: 'center', color: 'var(--on-surface-variant)', padding: '1rem 0' }}>
                Aucun événement d’audit.
              </p>
            ) : (
              filteredAudits.map((a) => (
                <article key={a.id} className="agent-queue-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <RoleBadge role={a.acteur_role || 'VISITEUR'} />
                    <span
                      className="badge mono"
                      style={{
                        color: a.resultat === 'SUCCES' ? 'var(--primary)' : 'var(--error)',
                        background: a.resultat === 'SUCCES' ? 'var(--emerald-soft)' : 'var(--error-container)'
                      }}
                    >
                      {a.resultat}
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--on-surface)' }}>
                    {a.action}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', fontSize: '0.76rem', color: 'var(--on-surface-variant)' }}>
                    <span className="mono">{a.entite_type}</span>
                    <span className="mono">{new Date(a.created_at).toLocaleString('fr-FR')}</span>
                  </div>
                </article>
              ))
            )}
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
                      <span
                        className="badge mono"
                        style={{
                          color: a.resultat === 'SUCCES' ? 'var(--primary)' : 'var(--error)',
                          background: a.resultat === 'SUCCES' ? 'var(--emerald-soft)' : 'var(--error-container)'
                        }}
                      >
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
    </div>
  );
}
