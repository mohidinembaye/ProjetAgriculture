import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Info,
  Lock,
  Plus,
  Send,
  ShieldOff,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiRequest } from '../services/apiClient.js';
import { SENEGAL_ZONES } from '../utils/senegalRegions.js';

const SEVERITY_ORDER = { CRITIQUE: 1, HAUTE: 2, AVERTISSEMENT: 3, INFO: 4 };

const TYPE_OPTIONS = [
  { value: 'METEO_DANGEREUSE', label: 'Météo dangereuse' },
  { value: 'SECHERESSE', label: 'Sécheresse' },
  { value: 'MALADIE_ZONE', label: 'Maladie / Ravageurs' }
];

const SEVERITY_OPTIONS = [
  { value: 'CRITIQUE', label: 'Critique' },
  { value: 'HAUTE', label: 'Haute' },
  { value: 'AVERTISSEMENT', label: 'Avertissement' },
  { value: 'INFO', label: 'Information' }
];

const SEVERITY_META = {
  CRITIQUE: {
    label: 'Critique',
    color: 'var(--on-error-container)',
    bg: 'var(--error-container)',
    Icon: AlertTriangle,
    leftBorder: '3px solid var(--error)'
  },
  HAUTE: {
    label: 'Haute',
    color: 'var(--on-error-container)',
    bg: 'var(--error-container)',
    Icon: AlertCircle,
    leftBorder: '3px solid var(--error)'
  },
  AVERTISSEMENT: {
    label: 'Avertissement',
    color: 'var(--on-warning-container)',
    bg: 'var(--warning-container)',
    Icon: AlertTriangle,
    leftBorder: '3px solid var(--warning)'
  },
  INFO: {
    label: 'Info',
    color: 'var(--on-success-container)',
    bg: 'var(--success-container)',
    Icon: Info,
    leftBorder: '3px solid var(--primary)'
  }
};

function getTypeLabel(type) {
  return TYPE_OPTIONS.find((t) => t.value === type)?.label || type;
}

function getSourceLabel(alerte) {
  const meta = alerte?.metadata || {};
  if (meta.auteur_nom) {
    const roleLabel = meta.auteur_role === 'AGENT_TERRAIN' ? 'Agent' : meta.auteur_role === 'ADMIN' ? 'Admin' : 'Agriculteur';
    return `${roleLabel} : ${meta.auteur_nom}`;
  }
  return 'Alerte zone';
}

export function AlertesPage({ onRequireAuth }) {
  const { user, token } = useAuth();

  const [alertes, setAlertes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    region: user?.region || 'Thiès',
    type_alerte: 'METEO_DANGEREUSE',
    severite: 'HAUTE',
    titre: '',
    message: ''
  });

  const isAllowed = user?.role === 'AGRICULTEUR' || user?.role === 'AGENT_TERRAIN';

  async function loadAlertes() {
    if (!token || !isAllowed) return;
    setLoading(true);
    try {
      const data = await apiRequest('/api/alertes', { token });
      const dangerOnly = (data.alertes || []).filter(
        (a) => a.type_alerte !== 'STOCK_BAS' && a.type_alerte !== 'PRIX_FAVORABLE'
      );
      dangerOnly.sort((a, b) => {
        const dateDiff = String(b.created_at).localeCompare(String(a.created_at));
        if (dateDiff !== 0) return dateDiff;
        return (SEVERITY_ORDER[a.severite] ?? 9) - (SEVERITY_ORDER[b.severite] ?? 9);
      });
      setAlertes(dangerOnly);
    } catch {
      // silencieux
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user && token && isAllowed) loadAlertes();
  }, [token, user?.id, isAllowed]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) setModalOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [modalOpen, submitting]);

  if (!user) {
    return (
      <section className="card" style={{ maxWidth: '520px', margin: '1.5rem auto', textAlign: 'center', padding: '2.2rem 1.8rem' }}>
        <span className="brand-mark" style={{ margin: '0 auto 0.9rem', width: 46, height: 46 }}>
          <Lock size={20} />
        </span>
        <h2 style={{ margin: '0 0 0.45rem' }}>Vigilance</h2>
        <p style={{ margin: '0 0 1.25rem', color: 'var(--on-surface-variant)' }}>
          Connectez-vous en tant qu’agriculteur ou agent de terrain pour consulter ou lancer une alerte.
        </p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Se connecter
        </button>
      </section>
    );
  }

  if (!isAllowed) {
    return (
      <div className="alert-banner alert-warning" role="alert" style={{ marginBottom: 0 }}>
        <ShieldOff size={18} />
        <span>Les alertes de vigilance sont réservées aux agriculteurs et aux agents de terrain.</span>
      </div>
    );
  }

  async function handleMarkRead(id) {
    try {
      const data = await apiRequest(`/api/alertes/${id}/lire`, { method: 'PATCH', token });
      setAlertes((prev) => prev.map((a) => (a.id === id ? data.alerte : a)));
    } catch {
      // silencieux
    }
  }

  async function handleCreateAlerte(e) {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      const zone = SENEGAL_ZONES.find((z) => z.region === form.region);
      await apiRequest('/api/alertes', {
        method: 'POST',
        token,
        body: {
          region: form.region,
          type_alerte: form.type_alerte,
          severite: form.severite,
          titre: form.titre.trim(),
          message: form.message.trim(),
          latitude: zone?.latitude ?? 14.7886,
          longitude: zone?.longitude ?? -16.926
        }
      });
      setModalOpen(false);
      setForm({
        region: user?.region || 'Thiès',
        type_alerte: 'METEO_DANGEREUSE',
        severite: 'HAUTE',
        titre: '',
        message: ''
      });
      await loadAlertes();
    } catch (err) {
      setFormError(err?.message || 'Impossible de lancer cette alerte.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Vigilance</h1>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.88rem', color: 'var(--on-surface-variant)' }}>
            Dernières alertes lancées par les agriculteurs et les agents de terrain.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setFormError('');
            setModalOpen(true);
          }}
        >
          <Plus size={16} aria-hidden="true" />
          <span>Lancer une alerte</span>
        </button>
      </header>

      <section style={{ display: 'grid', gap: '0.85rem' }} aria-label="Dernières alertes">
        {loading && alertes.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--on-surface-variant)' }}>
            Chargement des alertes...
          </div>
        ) : alertes.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '2rem' }}>
            <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>Aucune alerte lancée pour le moment.</p>
          </div>
        ) : (
          alertes.map((alerte) => {
            const sev = SEVERITY_META[alerte.severite] || SEVERITY_META.INFO;
            const SevIcon = sev.Icon;
            const dateLabel = alerte.created_at
              ? new Date(alerte.created_at).toLocaleString('fr-FR', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit'
                })
              : '';
            return (
              <article
                key={alerte.id}
                className="bento-card"
                style={{
                  borderLeft: sev.leftBorder,
                  opacity: alerte.est_lue ? 0.72 : 1,
                  display: 'grid',
                  gap: '0.5rem',
                  minWidth: 0
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', minWidth: 0 }}>
                    <span className="badge mono" style={{ background: sev.bg, color: sev.color, borderColor: 'transparent' }}>
                      <SevIcon size={12} />
                      <span>{sev.label}</span>
                    </span>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--on-surface-variant)' }}>
                      {getTypeLabel(alerte.type_alerte)} • {alerte.region}
                    </span>
                  </div>

                  {alerte.est_lue ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.78rem', fontWeight: 600, color: 'var(--primary)' }}>
                      <CheckCircle2 size={14} /> Lue
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: '36px', padding: '0.25rem 0.75rem', fontSize: '0.8rem' }}
                      onClick={() => handleMarkRead(alerte.id)}
                    >
                      <Check size={14} /> Marquer lue
                    </button>
                  )}
                </div>

                <h3 style={{ margin: 0, fontSize: '1.02rem' }}>{alerte.titre || getTypeLabel(alerte.type_alerte)}</h3>
                <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--on-surface-variant)' }}>{alerte.message}</p>

                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem', fontSize: '0.76rem', color: 'var(--on-surface-variant)' }}>
                  <span>{getSourceLabel(alerte)}</span>
                  <span className="mono">{dateLabel}</span>
                </div>
              </article>
            );
          })
        )}
      </section>

      {modalOpen && (
        <div
          className="modal-backdrop-center"
          role="dialog"
          aria-modal="true"
          aria-label="Lancer une alerte"
          onClick={() => !submitting && setModalOpen(false)}
        >
          <form
            className="card surface-enter"
            style={{ width: '100%', maxWidth: '480px', display: 'grid', gap: '0.95rem' }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateAlerte}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Lancer une alerte</h2>
              <button
                type="button"
                className="theme-toggle-btn"
                aria-label="Fermer"
                onClick={() => !submitting && setModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            {formError && (
              <div className="alert-banner alert-error" role="alert" style={{ marginBottom: 0 }}>
                <AlertTriangle size={16} />
                <span>{formError}</span>
              </div>
            )}

            <div className="form-grid-2">
              <div className="form-field" style={{ marginBottom: 0 }}>
                <label htmlFor="alerte-region">Région</label>
                <select
                  id="alerte-region"
                  className="input"
                  value={form.region}
                  onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
                >
                  {SENEGAL_ZONES.map((z) => (
                    <option key={z.region} value={z.region}>
                      {z.region}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field" style={{ marginBottom: 0 }}>
                <label htmlFor="alerte-severite">Gravité</label>
                <select
                  id="alerte-severite"
                  className="input"
                  value={form.severite}
                  onChange={(e) => setForm((f) => ({ ...f, severite: e.target.value }))}
                >
                  {SEVERITY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-field" style={{ marginBottom: 0 }}>
              <label htmlFor="alerte-type">Type d’alerte</label>
              <select
                id="alerte-type"
                className="input"
                value={form.type_alerte}
                onChange={(e) => setForm((f) => ({ ...f, type_alerte: e.target.value }))}
              >
                {TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field" style={{ marginBottom: 0 }}>
              <label htmlFor="alerte-titre">Titre</label>
              <input
                id="alerte-titre"
                className="input"
                type="text"
                required
                minLength={3}
                placeholder="Ex: Forte attaque de chenilles sur maïs"
                value={form.titre}
                onChange={(e) => setForm((f) => ({ ...f, titre: e.target.value }))}
              />
            </div>

            <div className="form-field" style={{ marginBottom: 0 }}>
              <label htmlFor="alerte-message">Description</label>
              <textarea
                id="alerte-message"
                className="input"
                rows={3}
                required
                minLength={5}
                placeholder="Décrivez précisément le danger et la zone concernée..."
                value={form.message}
                onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)} disabled={submitting}>
                Annuler
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <Send size={15} />
                <span>{submitting ? 'Envoi...' : 'Publier l’alerte'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
