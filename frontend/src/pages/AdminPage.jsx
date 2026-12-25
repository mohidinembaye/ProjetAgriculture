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
      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Lock size={20} color="var(--color-danger)" />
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
      <div className="card" role="alert" style={{ borderColor: 'var(--color-danger)', backgroundColor: 'var(--color-danger-bg)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontWeight: 700, color: 'var(--color-danger)' }}>
          <ShieldOff size={20} />
          <span>403 Forbidden — Espace strictement réservé au rôle ADMIN.</span>
        </div>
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.6rem', color: 'var(--color-primary)' }}>
            Administration &amp; Audit
          </h1>
          <p style={{ margin: '0.25rem 0 0', color: 'var(--text-secondary)' }}>
            Gestion des rôles, seuils Q06 et journal d&apos;audit immuable.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${tab === 'users' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('users')}
          >
            <Users size={16} />
            <span>Utilisateurs ({users.length})</span>
          </button>
          <button
            type="button"
            className={`btn ${tab === 'seuils' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('seuils')}
          >
            <Sliders size={16} />
            <span>Seuils</span>
          </button>
          <button
            type="button"
            className={`btn ${tab === 'audit' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('audit')}
          >
            <ShieldCheck size={16} />
            <span>Audit ({audits.length})</span>
          </button>
        </div>
      </header>

      {feedback && (
        <div
          role="alert"
          className="card"
          style={{
            borderColor: feedback.type === 'success' ? 'var(--color-success)' : 'var(--color-danger)',
            backgroundColor: feedback.type === 'success' ? 'var(--color-success-bg)' : 'var(--color-danger-bg)'
          }}
        >
          {feedback.message}
        </div>
      )}

      {tab === 'users' && (
        <section className="card" aria-label="Utilisateurs et rôles">
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-subtle)', textAlign: 'left' }}>
                  <th style={{ padding: '0.6rem' }}>Nom</th>
                  <th style={{ padding: '0.6rem' }}>Email</th>
                  <th style={{ padding: '0.6rem' }}>Rôle actuel</th>
                  <th style={{ padding: '0.6rem' }}>Modifier le rôle</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} style={{ borderBottom: '1px solid var(--border-default)' }}>
                    <td style={{ padding: '0.6rem', fontWeight: 600 }}>{u.nom}</td>
                    <td style={{ padding: '0.6rem' }}>{u.email}</td>
                    <td style={{ padding: '0.6rem' }}>
                      <RoleBadge role={u.role} />
                    </td>
                    <td style={{ padding: '0.6rem' }}>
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {seuils.map((s) => (
              <div
                key={s.cle}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                  borderBottom: '1px solid var(--border-default)',
                  paddingBottom: '0.6rem'
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{s.cle}</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{s.description}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <input
                    type="number"
                    step="0.1"
                    aria-label={`Valeur pour ${s.cle}`}
                    value={seuilEdits[s.cle] ?? ''}
                    onChange={(e) => setSeuilEdits((prev) => ({ ...prev, [s.cle]: e.target.value }))}
                    style={{ width: '100px' }}
                  />
                  <span>{s.unite}</span>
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Journal d&apos;audit sécurité &amp; opérations</h2>
            <span className="badge" style={{ backgroundColor: 'var(--bg-subtle)' }}>
              <FileLock2 size={14} aria-hidden="true" />
              <span>Registre immuable (lecture seule)</span>
            </span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-subtle)', textAlign: 'left' }}>
                  <th style={{ padding: '0.55rem' }}>Date</th>
                  <th style={{ padding: '0.55rem' }}>Action</th>
                  <th style={{ padding: '0.55rem' }}>Entité</th>
                  <th style={{ padding: '0.55rem' }}>Rôle</th>
                  <th style={{ padding: '0.55rem' }}>Résultat</th>
                </tr>
              </thead>
              <tbody>
                {audits.map((a) => (
                  <tr key={a.id} style={{ borderBottom: '1px solid var(--border-default)' }}>
                    <td style={{ padding: '0.55rem', fontFamily: 'var(--font-mono)' }}>
                      {new Date(a.created_at).toLocaleString('fr-FR')}
                    </td>
                    <td style={{ padding: '0.55rem', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>{a.action}</td>
                    <td style={{ padding: '0.55rem' }}>{a.entite_type}</td>
                    <td style={{ padding: '0.55rem' }}>{a.acteur_role || '-'}</td>
                    <td style={{ padding: '0.55rem' }}>{a.resultat}</td>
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
