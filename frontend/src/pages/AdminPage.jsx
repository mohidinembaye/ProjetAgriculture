import React, { useEffect, useState } from 'react';
import { FileLock2, Lock, ShieldCheck, ShieldOff, Sliders, Users } from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { RoleBadge } from '../components/StatusBadge.jsx';

export function AdminPage({ onRequireAuth }) {
  const { user, token } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [seuils, setSeuils] = useState([]);
  const [audits, setAudits] = useState([]);
  const [seuilEdits, setSeuilEdits] = useState({});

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
      toast.apiError(err);
    }
  }

  useEffect(() => {
    loadAll();
  }, [token, isAdmin]);

  if (!user) {
    return (
      <div className="card" style={{ maxWidth: '520px', margin: '1.5rem auto', textAlign: 'center', padding: '2.2rem 1.8rem' }}>
        <span className="brand-mark" style={{ margin: '0 auto 0.9rem', width: 46, height: 46 }}>
          <Lock size={20} />
        </span>
        <h2 style={{ margin: '0 0 0.45rem' }}>Administration</h2>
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
        <h1 className="page-title">Administration</h1>
        <div className="tablist-pill" role="tablist">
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
            <ShieldCheck size={15} />
            <span>Audit ({audits.length})</span>
          </button>
        </div>
      </header>

      {tab === 'users' && (
        <section className="card">
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nom</th>
                  <th>Email</th>
                  <th>Rôle</th>
                  <th>Modifier</th>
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
        <section className="card">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            {seuils.map((s) => (
              <div
                key={s.cle}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.7rem',
                  borderBottom: '1px solid var(--outline-variant)',
                  paddingBottom: '0.75rem'
                }}
              >
                <div>
                  <div className="mono" style={{ fontWeight: 700 }}>{s.cle}</div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--on-surface-variant)' }}>{s.description}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <input
                    type="number"
                    step="0.1"
                    aria-label={`Valeur pour ${s.cle}`}
                    value={seuilEdits[s.cle] ?? ''}
                    onChange={(e) => setSeuilEdits((prev) => ({ ...prev, [s.cle]: e.target.value }))}
                    style={{ width: '105px' }}
                  />
                  <span className="mono" style={{ fontSize: '0.82rem' }}>{s.unite}</span>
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Journal d’audit</h2>
            <span className="badge mono">
              <FileLock2 size={13} /> Lecture seule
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
                      <span className="badge mono">{a.resultat}</span>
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
