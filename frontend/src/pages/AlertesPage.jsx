import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Bug,
  Check,
  CheckCircle2,
  CloudLightning,
  Info,
  Lock,
  Package,
  Radar,
  RefreshCw,
  Sun,
  TrendingUp
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiRequest } from '../services/apiClient.js';
import { useToast } from '../components/ToastProvider.jsx';
import { SenegalAgroMap } from '../components/SenegalAgroMap.jsx';

const SEVERITY_ORDER = { CRITIQUE: 1, HAUTE: 2, AVERTISSEMENT: 3, INFO: 4 };

const SEVERITY_META = {
  CRITIQUE: {
    label: 'CRITIQUE',
    color: 'var(--on-error-container)',
    bg: 'var(--error-container)',
    Icon: AlertTriangle,
    leftBorder: '3px solid var(--error)'
  },
  HAUTE: {
    label: 'HAUTE',
    color: 'var(--on-error-container)',
    bg: 'var(--error-container)',
    Icon: AlertCircle,
    leftBorder: '3px solid var(--error)'
  },
  AVERTISSEMENT: {
    label: 'AVERTISSEMENT',
    color: 'var(--on-warning-container)',
    bg: 'var(--warning-container)',
    Icon: AlertTriangle,
    leftBorder: '3px solid var(--warning)'
  },
  INFO: {
    label: 'INFO',
    color: 'var(--on-success-container)',
    bg: 'var(--success-container)',
    Icon: Info,
    leftBorder: '3px solid var(--primary)'
  }
};

const TYPE_PILLS = [
  { value: '', label: 'Tous', icon: Bell },
  { value: 'SECHERESSE', label: 'Sécheresse', icon: Sun },
  { value: 'MALADIE_ZONE', label: 'Maladie', icon: Bug },
  { value: 'METEO_DANGEREUSE', label: 'Météo', icon: CloudLightning },
  { value: 'PRIX_FAVORABLE', label: 'Prix', icon: TrendingUp },
  { value: 'STOCK_BAS', label: 'Stock', icon: Package }
];

const SEVERITY_PILLS = [
  { value: '', label: 'Toutes' },
  { value: 'CRITIQUE', label: 'Critique' },
  { value: 'HAUTE', label: 'Haute' },
  { value: 'AVERTISSEMENT', label: 'Avertissement' },
  { value: 'INFO', label: 'Info' }
];

export function AlertesPage({ onRequireAuth }) {
  const { user, token } = useAuth();
  const toast = useToast();

  const [alertes, setAlertes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [filterType, setFilterType] = useState('');
  const [filterSeverity, setFilterSeverity] = useState('');

  const [evalRegion, setEvalRegion] = useState('Louga');
  const [evalLat, setEvalLat] = useState('15.6144');
  const [evalLon, setEvalLon] = useState('-16.2287');
  const [evaluating, setEvaluating] = useState(false);

  const canEvaluate = user?.role === 'AGENT_TERRAIN' || user?.role === 'ADMIN';

  async function loadAlertes(showToast = false) {
    if (!token) return;
    setLoading(true);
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
      if (showToast) toast.info('Alertes actualisées.');
    } catch (err) {
      toast.apiError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user && token) loadAlertes();
  }, [token, user?.id, onlyUnread, filterType, filterSeverity]);

  if (!user) {
    return (
      <section className="card" style={{ maxWidth: '520px', margin: '1.5rem auto', textAlign: 'center', padding: '2.2rem 1.8rem' }}>
        <span className="brand-mark" style={{ margin: '0 auto 0.9rem', width: 46, height: 46 }}>
          <Lock size={20} />
        </span>
        <h2 style={{ margin: '0 0 0.45rem' }}>Vigilance</h2>
        <p style={{ margin: '0 0 1.25rem', color: 'var(--on-surface-variant)' }}>
          Connectez-vous pour consulter les alertes géolocalisées.
        </p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Se connecter
        </button>
      </section>
    );
  }

  async function handleMarkRead(id) {
    try {
      const data = await apiRequest(`/api/alertes/${id}/lire`, { method: 'PATCH', token });
      setAlertes((prev) => {
        const updated = prev.map((a) => (a.id === id ? data.alerte : a));
        return onlyUnread ? updated.filter((a) => !a.est_lue) : updated;
      });
      toast.success('Marquée comme lue.', { duration: 2200 });
    } catch (err) {
      toast.apiError(err);
    }
  }

  async function handleEvaluateZone(e) {
    e.preventDefault();
    setEvaluating(true);
    try {
      const data = await apiRequest('/api/alertes/evaluer', {
        method: 'POST',
        token,
        body: { region: evalRegion, latitude: Number(evalLat), longitude: Number(evalLon) }
      });
      const count = (data.alertes_generees || []).length;
      if (count > 0) {
        toast.warning(`${count} alerte(s) détectée(s) sur ${evalRegion}.`);
      } else {
        toast.success(`Aucun risque critique sur ${evalRegion}.`);
      }
      await loadAlertes();
    } catch (err) {
      toast.apiError(err);
    } finally {
      setEvaluating(false);
    }
  }

  const unreadCount = alertes.filter((a) => !a.est_lue).length;

  return (
    <div style={{ display: 'grid', gap: '1.35rem' }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Vigilance ({unreadCount} non lues)</h1>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => loadAlertes(true)} disabled={loading}>
          <RefreshCw size={15} aria-hidden="true" />
          <span>Actualiser</span>
        </button>
      </header>

      <section className="card">
        <SenegalAgroMap
          alertes={alertes}
          selectable={canEvaluate}
          selectedRegion={evalRegion}
          selectedPosition={canEvaluate ? { latitude: Number(evalLat), longitude: Number(evalLon) } : null}
          onSelectLocation={({ latitude, longitude, region }) => {
            setEvalLat(String(latitude));
            setEvalLon(String(longitude));
            setEvalRegion(region);
          }}
          height="340px"
          title="Zones d’alerte (rayon 20 km)"
        />

        {canEvaluate && (
          <form
            onSubmit={handleEvaluateZone}
            style={{
              marginTop: '0.9rem',
              paddingTop: '0.9rem',
              borderTop: '1px solid var(--outline-variant)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.75rem'
            }}
          >
            <span className="mono" style={{ fontSize: '0.82rem', color: 'var(--on-surface-variant)' }}>
              Zone cible : <strong style={{ color: 'var(--on-surface)' }}>{evalRegion}</strong> ({evalLat}, {evalLon})
            </span>
            <button type="submit" className="btn btn-primary" disabled={evaluating}>
              <Radar size={15} />
              <span>{evaluating ? 'Analyse...' : `Évaluer ${evalRegion}`}</span>
            </button>
          </form>
        )}
      </section>

      <section className="card filter-select-grid" aria-label="Filtres des alertes">
        <div className="form-field">
          <label htmlFor="alerte-type-select">
            <Bell size={14} aria-hidden="true" /> Type d’alerte
          </label>
          <select
            id="alerte-type-select"
            className="input"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
          >
            {TYPE_PILLS.map((t) => (
              <option key={t.value || 'ALL'} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label htmlFor="alerte-severity-select">
            <AlertTriangle size={14} aria-hidden="true" /> Sévérité
          </label>
          <select
            id="alerte-severity-select"
            className="input"
            value={filterSeverity}
            onChange={(e) => setFilterSeverity(e.target.value)}
          >
            {SEVERITY_PILLS.map((s) => (
              <option key={s.value || 'ALL'} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label htmlFor="alerte-status-select">
            <CheckCircle2 size={14} aria-hidden="true" /> Statut
          </label>
          <select
            id="alerte-status-select"
            className="input"
            value={onlyUnread ? 'UNREAD' : 'ALL'}
            onChange={(e) => setOnlyUnread(e.target.value === 'UNREAD')}
          >
            <option value="ALL">Toutes les alertes</option>
            <option value="UNREAD">Non lues uniquement</option>
          </select>
        </div>
      </section>

      <section style={{ display: 'grid', gap: '0.8rem' }}>
        {alertes.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '1.8rem' }}>
            <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>Aucune alerte active.</p>
          </div>
        ) : (
          alertes.map((alerte) => {
            const sev = SEVERITY_META[alerte.severite] || SEVERITY_META.INFO;
            const SevIcon = sev.Icon;
            return (
              <article
                key={alerte.id}
                className="bento-card"
                style={{ borderLeft: sev.leftBorder, opacity: alerte.est_lue ? 0.72 : 1, display: 'grid', gap: '0.45rem' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span className="badge mono" style={{ background: sev.bg, color: sev.color, borderColor: 'transparent' }}>
                      <SevIcon size={12} />
                      <span>{sev.label}</span>
                    </span>
                    <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--on-surface-variant)' }}>
                      {alerte.type_alerte} • {alerte.region}
                    </span>
                  </div>

                  {alerte.est_lue ? (
                    <span className="badge" style={{ color: 'var(--primary)', background: 'var(--emerald-soft)' }}>
                      <CheckCircle2 size={12} /> Lue
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: '34px', padding: '0.25rem 0.75rem', fontSize: '0.8rem' }}
                      onClick={() => handleMarkRead(alerte.id)}
                    >
                      <Check size={14} /> Marquer lue
                    </button>
                  )}
                </div>

                <h3 style={{ margin: 0, fontSize: '1.02rem' }}>{alerte.titre}</h3>
                <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--on-surface-variant)' }}>{alerte.message}</p>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
