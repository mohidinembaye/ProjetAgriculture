import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  CloudLightning,
  Info,
  Lock,
  RefreshCw,
  Sun,
  TrendingUp
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiRequest } from '../services/apiClient.js';

const SEVERITY_ORDER = { CRITIQUE: 1, HAUTE: 2, AVERTISSEMENT: 3, INFO: 4 };

const SEVERITY_META = {
  CRITIQUE: {
    label: 'CRITIQUE',
    color: 'var(--on-error-container)',
    bg: 'var(--error-container)',
    Icon: AlertTriangle,
    leftBorder: '4px solid var(--error)'
  },
  HAUTE: {
    label: 'HAUTE',
    color: 'var(--on-error-container)',
    bg: 'var(--error-container)',
    Icon: AlertCircle,
    leftBorder: '4px solid var(--error)'
  },
  AVERTISSEMENT: {
    label: 'AVERTISSEMENT',
    color: 'var(--on-warning-container)',
    bg: 'var(--warning-container)',
    Icon: AlertTriangle,
    leftBorder: '4px solid var(--warning)'
  },
  INFO: {
    label: 'INFO',
    color: 'var(--color-info)',
    bg: 'var(--color-info-bg)',
    Icon: Info,
    leftBorder: '4px solid var(--color-info)'
  }
};

function getTypeIcon(type) {
  switch (type) {
    case 'SECHERESSE':
      return Sun;
    case 'METEO_DANGEREUSE':
      return CloudLightning;
    case 'PRIX_FAVORABLE':
      return TrendingUp;
    default:
      return Bell;
  }
}

export function AlertesPage({ onRequireAuth }) {
  const { user, token } = useAuth();
  const [alertes, setAlertes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState(null);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [filterType, setFilterType] = useState('');
  const [filterSeverity, setFilterSeverity] = useState('');

  // Formulaire évaluation zone (AGENT_TERRAIN / ADMIN)
  const [evalRegion, setEvalRegion] = useState('Louga');
  const [evalLat, setEvalLat] = useState('15.6144');
  const [evalLon, setEvalLon] = useState('-16.2287');
  const [evaluating, setEvaluating] = useState(false);
  const [evalInfo, setEvalInfo] = useState('');

  async function loadAlertes() {
    if (!token) return;
    setLoading(true);
    setErrorBanner(null);
    try {
      const params = new URLSearchParams();
      if (onlyUnread) params.set('non_lues', 'true');
      if (filterType) params.set('type', filterType);
      if (filterSeverity) params.set('severite', filterSeverity);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const data = await apiRequest(`/api/alertes${qs}`, { token });
      const sorted = [...(data.alertes || [])].sort((a, b) => {
        const diff = (SEVERITY_ORDER[a.severite] ?? 9) - (SEVERITY_ORDER[b.severite] ?? 9);
        return diff !== 0 ? diff : String(b.created_at).localeCompare(String(a.created_at));
      });
      setAlertes(sorted);
    } catch (err) {
      setErrorBanner({ status: err.status || 500, message: err.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user && token) {
      loadAlertes();
    }
  }, [token, user?.id, onlyUnread, filterType, filterSeverity]);

  if (!user) {
    return (
      <section className="card" style={{ maxWidth: '580px', margin: '1rem auto' }}>
        <h2 style={{ marginTop: 0 }}>Centre d’Alertes Intelligentes</h2>
        <p style={{ color: 'var(--on-surface-variant)' }}>
          Connectez-vous pour consulter les alertes sécheresse, maladies et opportunités de marché de votre zone.
        </p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          <Lock size={16} aria-hidden="true" />
          <span>Se connecter</span>
        </button>
      </section>
    );
  }

  async function handleMarkRead(id) {
    setErrorBanner(null);
    try {
      const data = await apiRequest(`/api/alertes/${id}/lire`, {
        method: 'PATCH',
        token
      });
      setAlertes((prev) => {
        const updated = prev.map((a) => (a.id === id ? data.alerte : a));
        return onlyUnread ? updated.filter((a) => !a.est_lue) : updated;
      });
    } catch (err) {
      setErrorBanner({ status: err.status || 400, message: err.message });
    }
  }

  async function handleEvaluateZone(e) {
    e.preventDefault();
    setErrorBanner(null);
    setEvalInfo('');
    setEvaluating(true);
    try {
      const data = await apiRequest('/api/alertes/evaluer', {
        method: 'POST',
        token,
        body: {
          region: evalRegion,
          latitude: Number(evalLat),
          longitude: Number(evalLon)
        }
      });
      const count = (data.alertes_generees || []).length;
      setEvalInfo(`${count} alerte(s) générée(s) pour ${evalRegion}.`);
      await loadAlertes();
    } catch (err) {
      setErrorBanner({ status: err.status || 400, message: err.message });
    } finally {
      setEvaluating(false);
    }
  }

  const unreadCount = alertes.filter((a) => !a.est_lue).length;

  return (
    <div style={{ display: 'grid', gap: '1.35rem' }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Centre d’Alertes Intelligentes</h1>
          <p className="page-subtitle">
            Alertes géolocalisées (sécheresse, foyers maladies, météo sévère, prix favorables) —{' '}
            <strong className="mono">{unreadCount} non lue(s)</strong>
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={loadAlertes} disabled={loading}>
          <RefreshCw size={16} aria-hidden="true" />
          <span>Actualiser</span>
        </button>
      </header>

      {errorBanner && (
        <div role="alert" className="alert-banner alert-400" style={{ marginBottom: 0 }}>
          <div>
            <strong>Erreur HTTP {errorBanner.status} :</strong> {errorBanner.message}
          </div>
        </div>
      )}

      {(user.role === 'AGENT_TERRAIN' || user.role === 'ADMIN') && (
        <section className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>Évaluation des risques par zone (Q06)</h2>
          <form onSubmit={handleEvaluateZone} style={{ display: 'grid', gap: '0.85rem', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
            <label className="form-field" style={{ marginBottom: 0 }}>
              <span>Région</span>
              <input type="text" value={evalRegion} onChange={(e) => setEvalRegion(e.target.value)} className="input" required />
            </label>
            <label className="form-field" style={{ marginBottom: 0 }}>
              <span>Latitude</span>
              <input type="number" step="0.0001" value={evalLat} onChange={(e) => setEvalLat(e.target.value)} className="input mono" required />
            </label>
            <label className="form-field" style={{ marginBottom: 0 }}>
              <span>Longitude</span>
              <input type="number" step="0.0001" value={evalLon} onChange={(e) => setEvalLon(e.target.value)} className="input mono" required />
            </label>
            <div style={{ alignSelf: 'end' }}>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={evaluating}>
                {evaluating ? 'Évaluation...' : 'Évaluer la zone'}
              </button>
            </div>
          </form>
          {evalInfo && (
            <p role="status" style={{ margin: '0.75rem 0 0', color: 'var(--success)', fontWeight: 700 }}>
              {evalInfo}
            </p>
          )}
        </section>
      )}

      <section className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', minHeight: 'var(--touch-target)' }}>
          <input
            type="checkbox"
            checked={onlyUnread}
            onChange={(e) => setOnlyUnread(e.target.checked)}
          />
          <span style={{ fontWeight: 700 }}>Non lues uniquement</span>
        </label>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontWeight: 700 }}>Type :</span>
          <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="input" style={{ width: 'auto' }}>
            <option value="">Tous</option>
            <option value="SECHERESSE">Sécheresse</option>
            <option value="MALADIE_ZONE">Foyer Maladie</option>
            <option value="METEO_DANGEREUSE">Météo dangereuse</option>
            <option value="PRIX_FAVORABLE">Prix favorable</option>
            <option value="STOCK_BAS">Stock bas</option>
          </select>
        </label>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontWeight: 700 }}>Sévérité :</span>
          <select value={filterSeverity} onChange={(e) => setFilterSeverity(e.target.value)} className="input" style={{ width: 'auto' }}>
            <option value="">Toutes</option>
            <option value="CRITIQUE">Critique</option>
            <option value="HAUTE">Haute</option>
            <option value="AVERTISSEMENT">Avertissement</option>
            <option value="INFO">Info</option>
          </select>
        </label>
      </section>

      <section style={{ display: 'grid', gap: '0.9rem' }}>
        {alertes.length === 0 ? (
          <div className="card">
            <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>
              Aucune alerte correspondant aux critères sélectionnés.
            </p>
          </div>
        ) : (
          alertes.map((alerte) => {
            const sev = SEVERITY_META[alerte.severite] || SEVERITY_META.INFO;
            const SevIcon = sev.Icon;
            const TypeIcon = getTypeIcon(alerte.type_alerte);

            return (
              <article
                key={alerte.id}
                className="bento-card"
                style={{
                  borderLeft: sev.leftBorder,
                  opacity: alerte.est_lue ? 0.78 : 1,
                  display: 'grid',
                  gap: '0.55rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                    <span
                      className="badge mono"
                      style={{
                        background: sev.bg,
                        color: sev.color
                      }}
                    >
                      <SevIcon size={13} aria-hidden="true" />
                      <span>{sev.label}</span>
                    </span>
                    <span
                      className="mono"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        fontSize: '0.8rem',
                        color: 'var(--on-surface-variant)',
                        fontWeight: 700
                      }}
                    >
                      <TypeIcon size={14} aria-hidden="true" />
                      <span>{alerte.type_alerte}</span>
                    </span>
                    <span style={{ fontSize: '0.85rem', color: 'var(--on-surface-variant)' }}>• {alerte.region}</span>
                  </div>

                  {alerte.est_lue ? (
                    <span
                      className="badge"
                      style={{
                        backgroundColor: 'var(--success-container)',
                        color: 'var(--on-success-container)'
                      }}
                    >
                      <CheckCircle2 size={13} aria-hidden="true" />
                      <span>Lue</span>
                    </span>
                  ) : (
                    <button type="button" className="btn btn-secondary" onClick={() => handleMarkRead(alerte.id)}>
                      <Check size={16} aria-hidden="true" />
                      <span>Marquer comme lue</span>
                    </button>
                  )}
                </div>

                <h3 style={{ margin: 0, fontSize: '1.08rem' }}>{alerte.titre}</h3>
                <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>{alerte.message}</p>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
