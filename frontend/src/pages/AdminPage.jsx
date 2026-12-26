import React, { useEffect, useState } from 'react';
import { FileLock2, Lock, ShieldCheck, ShieldOff, Sliders, Users } from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { RoleBadge } from '../components/StatusBadge.jsx';

export function AdminPage({ onRequireAuth }) {
  const { user, token } = useAuth();
  const [tab, setTab] = useState('users'); // 'users' | 'seuils' | 'audit'
  const [users, setUsers] = useState([]);
  const [seuils, setSeuils] = useState([]);
  const [audits, setAudits] = useState([]);
  const [seuilEdits, setSeuilEdits] = useState({});
  const [feedback, setFeedback] = useState(null);

  const isAdmin = user?.role === 'ADMIN';

  async function loadAll() {
    if (!token || !isAdmin) return;
    try {
      const [uData, sData, aData] = await Promise.all([
        apiRequest('/api/admin/users', { token }),
        apiRequest('/api/admin/seuils', { token }),
        apiRequest('/api/admin/audit', { token })
      ]);
      setUsers(uData.users || []);
      setSeuils(sData.seuils || []);
      const edits = {};
      for (const s of sData.seuils || []) edits[s.cle] = String(s.valeur_num);
      setSeuilEdits(edits);
      setAudits(aData.audits || []);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  useEffect(() => {
    loadAll();
  }, [token, isAdmin]);

  if (!user) {
    return (
      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Lock size={20} color="var(--error)" aria-hidden="true" />
          <span>Authentification requise pour accéder à l&apos;administration.</span>
        </div>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Se connecter
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="alert-banner alert-403" role="alert" style={{ marginBottom: 0 }}>
        <ShieldOff size={20} aria-hidden="true" />
        <strong>403 Forbidden — Espace strictement réservé au rôle ADMIN.</strong>
      </div>
    );
  }

  async function handleRoleChange(userId, role) {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        token,
        body: { role }
      });
      setFeedback({ type: 'success', message: 'Rôle utilisateur mis à jour.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  async function handleSaveSeuil(cle) {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/seuils/${cle}`, {
        method: 'PUT',
        token,
        body: { valeur_num: Number(seuilEdits[cle]) }
      });
      setFeedback({ type: 'success', message: `Seuil "${cle}" mis à jour.` });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Administration &amp; Audit</h1>
          <p className="page-subtitle">
            Gestion des rôles, seuils Q06 et journal d&apos;audit immuable.
          </p>
        </div>
        <div className="tablist-pill" role="tablist" aria-label="Sections d'administration">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'users'}
            className={`tab-pill ${tab === 'users' ? 'active' : ''}`}
            onClick={() => setTab('users')}
          >
            <Users size={16} aria-hidden="true" />
            <span>Utilisateurs ({users.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'seuils'}
            className={`tab-pill ${tab === 'seuils' ? 'active' : ''}`}
            onClick={() => setTab('seuils')}
          >
            <Sliders size={16} aria-hidden="true" />
            <span>Seuils</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'audit'}
            className={`tab-pill ${tab === 'audit' ? 'active' : ''}`}
            onClick={() => setTab('audit')}
          >
            <ShieldCheck size={16} aria-hidden="true" />
            <span>Audit ({audits.length})</span>
          </button>
        </div>
      </header>

      {feedback && (
        <div
          role="alert"
          className={`alert-banner ${feedback.type === 'success' ? 'alert-success' : 'alert-400'}`}
          style={{ marginBottom: 0 }}
        >
          <span>{feedback.message}</span>
        </div>
      )}

      {tab === 'users' && (
        <section className="card" aria-label="Utilisateurs et rôles">
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nom</th>
                  <th>Email</th>
                  <th>Rôle actuel</th>
                  <th>Modifier le rôle</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 700 }}>{u.nom}</td>
                    <td className="mono">{u.email}</td>
                    <td>
                      <RoleBadge role={u.role} />
                    </td>
                    <td>
                      <select
                        aria-label={`Rôle de ${u.nom}`}
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                      >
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
        <section className="card" aria-label="Configuration des seuils">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {seuils.map((s) => (
              <div
                key={s.cle}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                  borderBottom: '1px solid var(--surface-container-high)',
                  paddingBottom: '0.75rem'
                }}
              >
                <div>
                  <div className="mono" style={{ fontWeight: 700 }}>{s.cle}</div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--on-surface-variant)' }}>{s.description}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <input
                    type="number"
                    step="0.1"
                    aria-label={`Valeur pour ${s.cle}`}
                    value={seuilEdits[s.cle] ?? ''}
                    onChange={(e) => setSeuilEdits((prev) => ({ ...prev, [s.cle]: e.target.value }))}
                    style={{ width: '110px' }}
                  />
                  <span className="mono" style={{ fontSize: '0.84rem' }}>{s.unite}</span>
                  <button type="button" className="btn btn-primary" onClick={() => handleSaveSeuil(s.cle)}>
                    Enregistrer
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'audit' && (
        <section className="card" aria-label="Journal d'audit immuable">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Journal d&apos;audit sécurité &amp; opérations</h2>
            <span className="badge mono" style={{ backgroundColor: 'var(--surface-container)', color: 'var(--on-surface-variant)' }}>
              <FileLock2 size={14} aria-hidden="true" />
              <span>Registre immuable (lecture seule)</span>
            </span>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Action</th>
                  <th>Entité</th>
                  <th>Rôle</th>
                  <th>Résultat</th>
                </tr>
              </thead>
              <tbody>
                {audits.map((a) => (
                  <tr key={a.id}>
                    <td className="mono">{new Date(a.created_at).toLocaleString('fr-FR')}</td>
                    <td className="mono" style={{ fontWeight: 700 }}>{a.action}</td>
                    <td>{a.entite_type}</td>
                    <td className="mono">{a.acteur_role || '-'}</td>
                    <td>
                      <span
                        className="badge mono"
                        style={{
                          backgroundColor: a.resultat === 'SUCCES' ? 'var(--success-container)' : 'var(--surface-container)',
                          color: a.resultat === 'SUCCES' ? 'var(--on-success-container)' : 'var(--on-surface-variant)'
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
