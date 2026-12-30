import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Brain,
  Bug,
  Camera,
  Droplets,
  Lock,
  ShieldOff,
  TrendingUp,
  Upload
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiRequest } from '../services/apiClient.js';
import { useToast } from '../components/ToastProvider.jsx';
import { SmartImage } from '../components/SmartImage.jsx';
import { SENEGAL_ZONES, normalizeSevenDayForecast } from '../utils/senegalRegions.js';
import { getDiagnosticPrimaryImage } from '../utils/media.js';
import { humanizeError } from '../utils/humanizeError.js';

const CROPS = [
  { id: 'MAIS', label: 'Maïs' },
  { id: 'MIL', label: 'Mil' },
  { id: 'RIZ', label: 'Riz' },
  { id: 'ARACHIDE', label: 'Arachide' },
  { id: 'TOMATE', label: 'Tomate' },
  { id: 'OIGNON', label: 'Oignon' },
  { id: 'MANGUE', label: 'Mangue' }
];

function getCropLabel(code) {
  if (!code) return '';
  return CROPS.find((c) => c.id === String(code).toUpperCase())?.label || code;
}

const MARKETS = ['Dakar', 'Thiès', 'Saint-Louis', 'Louga', 'Kaolack', 'Ziguinchor', 'Touba'];
const DEFAULT_SELL_THRESHOLDS = {
  OIGNON: '470',
  TOMATE: '520',
  MAIS: '325',
  MIL: '295',
  RIZ: '425',
  ARACHIDE: '510',
  MANGUE: '540'
};
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

const TABS = [
  { id: 'rendements', label: 'Rendements', icon: Brain },
  { id: 'prix', label: 'Prix', icon: TrendingUp },
  { id: 'irrigation', label: 'Irrigation', icon: Droplets },
  { id: 'maladies', label: 'Maladies', icon: Bug }
];

const SOIL_STATES = [
  { id: 'SEC', label: 'Sol sec / poussiéreux' },
  { id: 'MODERE', label: 'Sol légèrement humide' },
  { id: 'HUMIDE', label: 'Sol frais / humide' },
  { id: 'SATURE', label: 'Sol très humide / après forte pluie' }
];

function getSoilStateLabel(code) {
  if (!code) return '—';
  return SOIL_STATES.find((s) => s.id === String(code).toUpperCase())?.label || code;
}

function formatPriceSource(source) {
  if (!source) return null;
  const norm = String(source).toUpperCase();
  if (norm.includes('RELEVE') || norm.includes('TERRAIN') || norm.includes('MARCHE')) {
    return 'Relevés terrain récents';
  }
  return 'Série indicative';
}

function ChartGlassTooltip({ active, payload, label, suffix = '' }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="recharts-glass-tooltip">
      <div style={{ fontWeight: 700, color: '#10B981', marginBottom: '0.18rem' }}>{label}</div>
      {payload.map((entry, idx) => (
        <div key={idx} className="mono" style={{ fontSize: '0.76rem' }}>
          {entry.name} : <strong>{entry.value}{suffix}</strong>
        </div>
      ))}
    </div>
  );
}

export function IaDashboardPage({ onRequireAuth }) {
  const { user, token } = useAuth();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState('rendements');

  const defaultZone =
    SENEGAL_ZONES.find((z) => z.region === user?.region) ||
    SENEGAL_ZONES.find((z) => z.region === 'Thiès') ||
    SENEGAL_ZONES[0];

  const [cultureYield, setCultureYield] = useState('MAIS');
  const [superficieHa, setSuperficieHa] = useState('2.5');
  const [regionYield, setRegionYield] = useState(defaultZone.region);
  const [latYield, setLatYield] = useState(String(defaultZone.latitude));
  const [lonYield, setLonYield] = useState(String(defaultZone.longitude));
  const [submittingYield, setSubmittingYield] = useState(false);
  const [yieldFeedback, setYieldFeedback] = useState(null);
  const [latestPrediction, setLatestPrediction] = useState(null);
  const [predictions, setPredictions] = useState([]);

  const [cultureDisease, setCultureDisease] = useState('TOMATE');
  const [regionDisease, setRegionDisease] = useState(defaultZone.region);
  const [uploadedKey, setUploadedKey] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submittingDisease, setSubmittingDisease] = useState(false);
  const [diseaseFeedback, setDiseaseFeedback] = useState(null);
  const [latestDiagnostic, setLatestDiagnostic] = useState(null);
  const [diagnostics, setDiagnostics] = useState([]);

  const [culturePrice, setCulturePrice] = useState('OIGNON');
  const [marchePrice, setMarchePrice] = useState(MARKETS.includes(user?.region) ? user.region : 'Dakar');
  const [horizonJours, setHorizonJours] = useState('14');
  const [seuilFavorable, setSeuilFavorable] = useState(DEFAULT_SELL_THRESHOLDS.OIGNON);
  const [submittingPrice, setSubmittingPrice] = useState(false);
  const [priceFeedback, setPriceFeedback] = useState(null);
  const [priceForecast, setPriceForecast] = useState(null);

  const [cultureIrrig, setCultureIrrig] = useState('TOMATE');
  const [regionIrrig, setRegionIrrig] = useState(defaultZone.region);
  const [etatSol, setEtatSol] = useState('MODERE');
  const [superficieM2, setSuperficieM2] = useState('1200');
  const [latIrrig, setLatIrrig] = useState(String(defaultZone.latitude));
  const [lonIrrig, setLonIrrig] = useState(String(defaultZone.longitude));
  const [submittingIrrig, setSubmittingIrrig] = useState(false);
  const [irrigFeedback, setIrrigFeedback] = useState(null);
  const [latestPlan, setLatestPlan] = useState(null);
  const [irrigationPlans, setIrrigationPlans] = useState([]);

  async function loadHistory() {
    if (!token) return;
    try {
      const [yRes, dRes, iRes] = await Promise.all([
        apiRequest('/api/ia/rendements', { token }),
        apiRequest('/api/ia/maladies', { token }),
        apiRequest('/api/ia/irrigation', { token })
      ]);
      setPredictions(yRes.predictions || []);
      setDiagnostics(dRes.diagnostics || []);
      setIrrigationPlans(iRes.plans || []);
      if (yRes.predictions?.[0] && !latestPrediction) setLatestPrediction(yRes.predictions[0]);
      if (iRes.plans?.[0] && !latestPlan) setLatestPlan(iRes.plans[0]);
    } catch (err) {
      toast.apiError(err);
    }
  }

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!user || user.role !== 'AGRICULTEUR') {
      setPredictions([]);
      setDiagnostics([]);
      setIrrigationPlans([]);
      setLatestPrediction(null);
      setLatestDiagnostic(null);
      setLatestPlan(null);
      return;
    }
    loadHistory();
  }, [token, user?.role]);

  if (!user) {
    return (
      <section className="card" style={{ maxWidth: '520px', margin: '1.5rem auto', textAlign: 'center', padding: '2.2rem 1.8rem' }}>
        <span className="brand-mark" style={{ margin: '0 auto 0.9rem', width: 46, height: 46 }}>
          <Lock size={20} />
        </span>
        <h2 style={{ margin: '0 0 0.45rem' }}>Aide</h2>
        <p style={{ margin: '0 0 1.25rem', color: 'var(--on-surface-variant)' }}>
          Connectez-vous pour accéder aux simulateurs IA.
        </p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Se connecter
        </button>
      </section>
    );
  }

  if (user.role !== 'AGRICULTEUR') {
    return (
      <section className="alert-banner alert-warning" role="alert" style={{ marginBottom: 0 }}>
        <ShieldOff size={18} />
        <span>Accès réservé aux agriculteurs.</span>
      </section>
    );
  }

  async function handlePredictYield(e) {
    e.preventDefault();
    const ha = Number(superficieHa);
    if (!Number.isFinite(ha) || ha <= 0) {
      setYieldFeedback({ type: 'error', text: 'Superficie positive requise.' });
      toast.warning('Superficie positive requise.');
      return;
    }
    setYieldFeedback(null);
    setSubmittingYield(true);
    try {
      const data = await apiRequest('/api/ia/rendements', {
        method: 'POST',
        token,
        body: {
          culture: cultureYield,
          superficie_ha: ha,
          region: regionYield,
          latitude: Number(latYield),
          longitude: Number(lonYield)
        }
      });
      setLatestPrediction(data.prediction);
      setPredictions((prev) => [data.prediction, ...prev]);
      setYieldFeedback({ type: 'success', text: `Estimation : ${data.prediction.rendement_estime_t} t.` });
      toast.success(`Estimation : ${data.prediction.rendement_estime_t} t.`);
    } catch (err) {
      setYieldFeedback({ type: 'error', text: humanizeError(err).message });
      toast.apiError(err);
    } finally {
      setSubmittingYield(false);
    }
  }

  async function handlePredictPrice(e) {
    e.preventDefault();
    setPriceFeedback(null);
    setSubmittingPrice(true);
    try {
      const body = { culture: culturePrice, marche: marchePrice, horizon_jours: Number(horizonJours) };
      if (seuilFavorable !== '' && Number.isFinite(Number(seuilFavorable))) {
        body.seuil_vente_favorable = Number(seuilFavorable);
      }
      const data = await apiRequest('/api/ia/prix', { method: 'POST', token, body });
      setPriceForecast(data.prevision);
      setPriceFeedback({ type: 'success', text: `Prévision J+${horizonJours} calculée.` });
      toast.success(`Prévision J+${horizonJours} calculée.`);
    } catch (err) {
      setPriceFeedback({ type: 'error', text: humanizeError(err).message });
      toast.apiError(err);
    } finally {
      setSubmittingPrice(false);
    }
  }

  async function handleComputeIrrigation(e) {
    e.preventDefault();
    const area = Number(superficieM2);
    if (!Number.isFinite(area) || area < 10) {
      setIrrigFeedback({ type: 'error', text: 'Superficie minimale : 10 m².' });
      return;
    }
    setIrrigFeedback(null);
    setSubmittingIrrig(true);
    try {
      const data = await apiRequest('/api/ia/irrigation', {
        method: 'POST',
        token,
        body: {
          culture: cultureIrrig,
          etat_sol: etatSol,
          superficie_m2: area,
          latitude: Number(latIrrig),
          longitude: Number(lonIrrig)
        }
      });
      setLatestPlan(data.plan);
      setIrrigationPlans((prev) => [data.plan, ...prev]);
      setIrrigFeedback({ type: 'success', text: `Dose : ${data.plan.besoin_mm} mm (${data.plan.volume_litres} L).` });
      toast.success(`Dose : ${data.plan.besoin_mm} mm (${data.plan.volume_litres} L).`);
    } catch (err) {
      setIrrigFeedback({ type: 'error', text: humanizeError(err).message });
      toast.apiError(err);
    } finally {
      setSubmittingIrrig(false);
    }
  }

  async function handleDiseaseFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      setDiseaseFeedback({ type: 'error', text: 'Format accepté : JPEG, PNG ou WEBP.' });
      toast.warning('Format accepté : JPEG, PNG ou WEBP.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setDiseaseFeedback({ type: 'error', text: 'Taille maximale : 5 Mo.' });
      toast.warning('Taille maximale : 5 Mo.');
      return;
    }

    setDiseaseFeedback(null);
    setPreviewUrl(URL.createObjectURL(file));
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('bucket', 'diagnostics');
      formData.append('file', file);
      const res = await apiRequest('/api/images/upload', {
        method: 'POST',
        token,
        body: formData,
        isFormData: true
      });
      setUploadedKey(res.objectKey);
      setDiseaseFeedback({ type: 'success', text: 'Photo téléversée.' });
      toast.success('Photo téléversée.');
    } catch (err) {
      setDiseaseFeedback({ type: 'error', text: humanizeError(err).message });
      toast.apiError(err);
    } finally {
      setUploading(false);
    }
  }

  async function handleDiagnoseDisease(e) {
    e.preventDefault();
    if (!uploadedKey) {
      setDiseaseFeedback({ type: 'error', text: 'Téléversez d’abord une photo de feuille.' });
      toast.warning('Téléversez d’abord une photo de feuille.');
      return;
    }
    setDiseaseFeedback(null);
    setSubmittingDisease(true);
    try {
      const zone = SENEGAL_ZONES.find((z) => z.region === regionDisease);
      const data = await apiRequest('/api/ia/maladies', {
        method: 'POST',
        token,
        body: {
          culture: cultureDisease,
          region: regionDisease,
          image_key: uploadedKey,
          latitude: zone ? Number(zone.latitude) : Number(latYield),
          longitude: zone ? Number(zone.longitude) : Number(lonYield)
        }
      });
      setLatestDiagnostic(data.diagnostic);
      setDiagnostics((prev) => [data.diagnostic, ...prev]);
      setDiseaseFeedback({ type: 'success', text: `Résultat : ${data.diagnostic.maladie_detectee}.` });
      toast.success(`Résultat : ${data.diagnostic.maladie_detectee}.`);
    } catch (err) {
      setDiseaseFeedback({ type: 'error', text: humanizeError(err).message });
      toast.apiError(err);
    } finally {
      setSubmittingDisease(false);
    }
  }

  const yieldBarData = latestPrediction
    ? [
        { name: 'Min', tonnes: Number(latestPrediction.confiance_min_t), fill: '#94A3B8' },
        { name: 'Estimé', tonnes: Number(latestPrediction.rendement_estime_t), fill: '#0F6B46' },
        { name: 'Max', tonnes: Number(latestPrediction.confiance_max_t), fill: '#10B981' }
      ]
    : [];

  const priceAreaData = priceForecast
    ? [
        { jour: 'J-4', prix_kg: Math.round(priceForecast.prix_actuel_kg * 0.96) },
        { jour: 'J-2', prix_kg: Math.round(priceForecast.prix_actuel_kg * 0.985) },
        { jour: 'Auj.', prix_kg: Number(priceForecast.prix_actuel_kg) },
        ...(priceForecast.previsions || []).map((pt) => ({ jour: pt.jour, prix_kg: Number(pt.prix_kg) }))
      ]
    : [];

  const irrigationChartData = latestPlan
    ? normalizeSevenDayForecast(
        null,
        Number(latestPlan.meteo_snapshot?.temp_moy_c || 30),
        Number(latestPlan.meteo_snapshot?.pluie_7j_mm || 12)
      ).map((d, idx) => ({
        ...d,
        irrigation_mm: Math.max(
          0,
          Math.round((Number(latestPlan.besoin_mm || 0) * (idx === 0 ? 1 : 0.78 + (idx % 3) * 0.1) - d.pluie_mm * 0.4) * 10) / 10
        )
      }))
    : [];

  const priceSourceLabel = formatPriceSource(priceForecast?.source_donnees);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      <header className="page-header" style={{ marginBottom: 0, alignItems: 'flex-end' }}>
        <h1 className="page-title">Aide</h1>
        <div className="form-field" style={{ marginBottom: 0, minWidth: 'min(260px, 100%)' }}>
          <label htmlFor="ia-module-select">Module</label>
          <select
            id="ia-module-select"
            className="input"
            value={activeTab}
            onChange={(e) => setActiveTab(e.target.value)}
          >
            {TABS.map((tab) => (
              <option key={tab.id} value={tab.id}>
                {tab.label}
              </option>
            ))}
          </select>
        </div>
      </header>

      {/* ONGLET 1 : RENDEMENTS ML */}
      {activeTab === 'rendements' && (
        <div id="panel-rendements" role="tabpanel" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <section className="card">
            <form onSubmit={handlePredictYield} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="form-grid-2">
                <div className="form-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="yield-culture-select">Culture</label>
                  <select
                    id="yield-culture-select"
                    className="input"
                    value={cultureYield}
                    onChange={(e) => setCultureYield(e.target.value)}
                  >
                    {CROPS.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div className="form-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="yield-region-select">Région</label>
                  <select
                    id="yield-region-select"
                    className="input"
                    value={regionYield}
                    onChange={(e) => {
                      const zone = SENEGAL_ZONES.find((z) => z.region === e.target.value);
                      setRegionYield(e.target.value);
                      if (zone) {
                        setLatYield(String(zone.latitude));
                        setLonYield(String(zone.longitude));
                      }
                    }}
                  >
                    {SENEGAL_ZONES.map((z) => (
                      <option key={z.region} value={z.region}>{z.region}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', alignItems: 'flex-end' }}>
                <div className="form-field" style={{ marginBottom: 0, flex: '1 1 180px', maxWidth: '240px' }}>
                  <label htmlFor="yield-ha-input">Superficie (ha)</label>
                  <input
                    id="yield-ha-input"
                    type="number"
                    step="0.1"
                    min="0.1"
                    required
                    value={superficieHa}
                    onChange={(e) => setSuperficieHa(e.target.value)}
                    className="input mono"
                  />
                </div>
                <button type="submit" className="btn btn-primary" disabled={submittingYield}>
                  <span>{submittingYield ? 'Calcul...' : 'Calculer'}</span>
                </button>
              </div>

              {yieldFeedback && (
                <div
                  role={yieldFeedback.type === 'error' ? 'alert' : 'status'}
                  style={{
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    color: yieldFeedback.type === 'error' ? 'var(--error)' : 'var(--primary)'
                  }}
                >
                  {yieldFeedback.text}
                </div>
              )}
            </form>
          </section>

          {latestPrediction && (
            <section className="card surface-enter" aria-live="polite" style={{ display: 'grid', gap: '1.1rem' }}>
              <div className="kpi-grid">
                <div className="kpi-box">
                  <div className="kpi-label">Rendement</div>
                  <div className="kpi-value" style={{ color: 'var(--primary)' }}>
                    {latestPrediction.rendement_unitaire_tha} t/ha
                  </div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Production</div>
                  <div className="kpi-value">{latestPrediction.rendement_estime_t} t</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Intervalle</div>
                  <div className="kpi-value mono" style={{ fontSize: '1.15rem' }}>
                    [{latestPrediction.confiance_min_t} ; {latestPrediction.confiance_max_t}] t
                  </div>
                </div>
              </div>

              <div style={{ width: '100%', height: 225 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={yieldBarData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: 'var(--on-surface-variant)', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'var(--on-surface-variant)', fontSize: 11 }} axisLine={false} tickLine={false} unit=" t" />
                    <Tooltip content={<ChartGlassTooltip suffix=" t" />} />
                    <Bar dataKey="tonnes" name="Tonnes" radius={[8, 8, 0, 0]} barSize={52} isAnimationActive={true}>
                      {yieldBarData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {predictions.length > 0 && (
            <section className="card">
              <h3 style={{ marginTop: 0, marginBottom: '0.85rem', fontSize: '1rem' }}>Historique ({predictions.length})</h3>
              <div className="agent-desktop-table data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Culture</th>
                      <th>Région</th>
                      <th style={{ textAlign: 'right' }}>Surface</th>
                      <th style={{ textAlign: 'right' }}>Estimation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {predictions.map((p) => (
                      <tr key={p.id}>
                        <td style={{ fontWeight: 700 }}>{getCropLabel(p.culture)}</td>
                        <td>{p.region}</td>
                        <td className="mono" style={{ textAlign: 'right' }}>{p.superficie_ha} ha</td>
                        <td className="mono" style={{ textAlign: 'right' }}><strong>{p.rendement_estime_t} t</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="agent-mobile-cards">
                {predictions.map((p) => (
                  <article key={p.id} className="agent-queue-card" style={{ gap: '0.35rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                      <strong style={{ overflowWrap: 'anywhere' }}>{getCropLabel(p.culture)}</strong>
                      <span className="mono" style={{ fontWeight: 700, color: 'var(--primary)', flexShrink: 0 }}>{p.rendement_estime_t} t</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--on-surface-variant)' }}>
                      <span>{p.region}</span>
                      <span className="mono">{p.superficie_ha} ha</span>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ONGLET 2 : PRIX MARCHÉS */}
      {activeTab === 'prix' && (
        <div id="panel-prix" role="tabpanel" style={{ display: 'grid', gap: '1.25rem' }}>
          <section className="card">
            <form onSubmit={handlePredictPrice} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="form-grid-2">
                <div className="form-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="price-culture-select">Culture</label>
                  <select
                    id="price-culture-select"
                    className="input"
                    value={culturePrice}
                    onChange={(e) => {
                      const next = e.target.value;
                      setCulturePrice(next);
                      setSeuilFavorable(DEFAULT_SELL_THRESHOLDS[next] || '');
                    }}
                  >
                    {CROPS.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>

                <div className="form-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="price-market-select">Marché</label>
                  <select
                    id="price-market-select"
                    className="input"
                    value={marchePrice}
                    onChange={(e) => setMarchePrice(e.target.value)}
                  >
                    {MARKETS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', alignItems: 'end' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                    <label htmlFor="price-horizon" className="field-label">Horizon</label>
                    <strong className="mono">J+{horizonJours}</strong>
                  </div>
                  <input
                    id="price-horizon"
                    type="range"
                    min="7"
                    max="60"
                    className="agri-slider"
                    value={horizonJours}
                    onChange={(e) => setHorizonJours(e.target.value)}
                  />
                </div>

                <label className="form-field" style={{ marginBottom: 0 }}>
                  <span>Seuil vente (FCFA/kg)</span>
                  <input
                    type="number"
                    min="50"
                    value={seuilFavorable}
                    onChange={(e) => setSeuilFavorable(e.target.value)}
                    className="input mono"
                  />
                </label>

                <button type="submit" className="btn btn-primary" disabled={submittingPrice}>
                  <Activity size={15} />
                  <span>{submittingPrice ? 'Analyse...' : 'Analyser'}</span>
                </button>
              </div>
              {priceFeedback && (
                <div
                  role={priceFeedback.type === 'error' ? 'alert' : 'status'}
                  style={{
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    color: priceFeedback.type === 'error' ? 'var(--error)' : 'var(--primary)'
                  }}
                >
                  {priceFeedback.text}
                </div>
              )}
            </form>
          </section>

          {priceForecast && (
            <section className="card surface-enter" aria-live="polite" style={{ display: 'grid', gap: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
                <div>
                  <h3 style={{ margin: 0 }}>{getCropLabel(priceForecast.culture)} • {priceForecast.marche}</h3>
                  <div className="mono" style={{ fontSize: '0.9rem', color: 'var(--on-surface-variant)', marginTop: '0.2rem' }}>
                    {priceForecast.prix_actuel_kg} → <strong style={{ color: 'var(--primary)' }}>{priceForecast.prix_projete_kg} FCFA/kg</strong>
                  </div>
                  {priceSourceLabel && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--on-surface-variant)', marginTop: '0.22rem' }}>
                      Source : {priceSourceLabel}
                    </div>
                  )}
                </div>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.84rem', fontWeight: 700, color: 'var(--primary)' }}>
                  {priceForecast.tendance === 'HAUSSE' ? <ArrowUpRight size={15} /> : priceForecast.tendance === 'BAISSE' ? <ArrowDownRight size={15} /> : <ArrowRight size={15} />}
                  <span>Tendance {priceForecast.tendance.toLowerCase()}</span>
                </span>
              </div>

              <div style={{ width: '100%', height: 255 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={priceAreaData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="priceEmeraldFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" vertical={false} />
                    <XAxis dataKey="jour" tick={{ fill: 'var(--on-surface-variant)', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'var(--on-surface-variant)', fontSize: 11 }} axisLine={false} tickLine={false} domain={['auto', 'auto']} />
                    <Tooltip content={<ChartGlassTooltip suffix=" FCFA" />} />
                    {Number(seuilFavorable) > 0 && (
                      <ReferenceLine y={Number(seuilFavorable)} stroke="var(--on-surface)" strokeDasharray="5 4" strokeWidth={1.5} />
                    )}
                    <Area
                      type="monotone"
                      dataKey="prix_kg"
                      name="Prix"
                      stroke="#0F6B46"
                      strokeWidth={2.5}
                      fill="url(#priceEmeraldFill)"
                      dot={{ r: 3.5, fill: '#0F6B46' }}
                      isAnimationActive={true}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}
        </div>
      )}

      {/* ONGLET 3 : IRRIGATION */}
      {activeTab === 'irrigation' && (
        <div id="panel-irrigation" role="tabpanel" style={{ display: 'grid', gap: '1.25rem' }}>
          <section className="card">
            <form onSubmit={handleComputeIrrigation} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="form-grid-2">
                <div className="form-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="irrig-culture-select">Culture</label>
                  <select
                    id="irrig-culture-select"
                    className="input"
                    value={cultureIrrig}
                    onChange={(e) => setCultureIrrig(e.target.value)}
                  >
                    {CROPS.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div className="form-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="irrig-region-select">Région</label>
                  <select
                    id="irrig-region-select"
                    className="input"
                    value={regionIrrig}
                    onChange={(e) => {
                      const zone = SENEGAL_ZONES.find((z) => z.region === e.target.value);
                      setRegionIrrig(e.target.value);
                      if (zone) {
                        setLatIrrig(String(zone.latitude));
                        setLonIrrig(String(zone.longitude));
                      }
                    }}
                  >
                    {SENEGAL_ZONES.map((z) => (
                      <option key={z.region} value={z.region}>{z.region}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-grid-2" style={{ alignItems: 'flex-end' }}>
                <div className="form-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="irrig-soil-state">État du sol</label>
                  <select
                    id="irrig-soil-state"
                    className="input"
                    value={etatSol}
                    onChange={(e) => setEtatSol(e.target.value)}
                  >
                    {SOIL_STATES.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </div>
                <div className="form-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="irrig-area">Superficie (m²)</label>
                  <input
                    id="irrig-area"
                    type="number"
                    min="10"
                    step="10"
                    required
                    value={superficieM2}
                    onChange={(e) => setSuperficieM2(e.target.value)}
                    className="input mono"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
                <button type="submit" className="btn btn-primary" disabled={submittingIrrig}>
                  <span>{submittingIrrig ? 'Calcul...' : 'Calculer le besoin'}</span>
                </button>
                {irrigFeedback && (
                  <span
                    role={irrigFeedback.type === 'error' ? 'alert' : 'status'}
                    style={{
                      fontSize: '0.84rem',
                      fontWeight: 600,
                      color: irrigFeedback.type === 'error' ? 'var(--error)' : 'var(--primary)'
                    }}
                  >
                    {irrigFeedback.text}
                  </span>
                )}
              </div>
            </form>
          </section>

          {latestPlan && (
            <section className="card surface-enter" aria-live="polite" style={{ display: 'grid', gap: '1rem' }}>
              <div className="kpi-grid">
                <div className="kpi-box">
                  <div className="kpi-label">Dose</div>
                  <div className="kpi-value" style={{ color: 'var(--primary)' }}>{latestPlan.besoin_mm} mm</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Volume</div>
                  <div className="kpi-value">{Number(latestPlan.volume_litres).toLocaleString('fr-FR')} L</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Créneau</div>
                  <div className="kpi-value" style={{ fontSize: '1.1rem' }}>{latestPlan.creneau_conseille}</div>
                </div>
              </div>

              <div style={{ width: '100%', height: 245 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={irrigationChartData} margin={{ top: 10, right: 14, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" vertical={false} />
                    <XAxis dataKey="jour" tick={{ fill: 'var(--on-surface-variant)', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="mm" tick={{ fill: 'var(--on-surface-variant)', fontSize: 11 }} axisLine={false} tickLine={false} unit="mm" />
                    <YAxis yAxisId="temp" orientation="right" tick={{ fill: 'var(--on-surface-variant)', fontSize: 11 }} axisLine={false} tickLine={false} unit="°C" />
                    <Tooltip content={<ChartGlassTooltip />} />
                    <Legend />
                    <Bar yAxisId="mm" dataKey="pluie_mm" name="Pluie (mm)" fill="#CBD5E1" radius={[5, 5, 0, 0]} barSize={14} isAnimationActive={true} />
                    <Bar yAxisId="mm" dataKey="irrigation_mm" name="Irrigation (mm)" fill="#10B981" radius={[5, 5, 0, 0]} barSize={14} isAnimationActive={true} />
                    <Line yAxisId="temp" type="monotone" dataKey="temp_max_c" name="T° Max (°C)" stroke="var(--on-surface)" strokeWidth={2.5} dot={{ r: 3.5 }} isAnimationActive={true} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {irrigationPlans.length > 0 && (
            <section className="card">
              <h3 style={{ marginTop: 0, marginBottom: '0.85rem', fontSize: '1rem' }}>Historique ({irrigationPlans.length})</h3>
              <div className="agent-desktop-table data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Culture</th>
                      <th style={{ textAlign: 'right' }}>État du sol</th>
                      <th style={{ textAlign: 'right' }}>Dose</th>
                      <th style={{ textAlign: 'right' }}>Volume</th>
                      <th>Créneau</th>
                    </tr>
                  </thead>
                  <tbody>
                    {irrigationPlans.map((p) => (
                      <tr key={p.id}>
                        <td style={{ fontWeight: 700 }}>{getCropLabel(p.culture)}</td>
                        <td style={{ textAlign: 'right' }}>
                          {p.etat_sol ? getSoilStateLabel(p.etat_sol) : (p.humidite_sol_pct != null ? `${p.humidite_sol_pct}%` : '—')}
                        </td>
                        <td className="mono" style={{ textAlign: 'right' }}><strong>{p.besoin_mm} mm</strong></td>
                        <td className="mono" style={{ textAlign: 'right' }}>{p.volume_litres} L</td>
                        <td>{p.creneau_conseille}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="agent-mobile-cards">
                {irrigationPlans.map((p) => (
                  <article key={p.id} className="agent-queue-card" style={{ gap: '0.4rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                      <strong style={{ overflowWrap: 'anywhere' }}>{getCropLabel(p.culture)}</strong>
                      <span className="mono" style={{ fontWeight: 700, color: 'var(--primary)', flexShrink: 0 }}>{p.besoin_mm} mm</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.3rem', fontSize: '0.8rem', color: 'var(--on-surface-variant)' }}>
                      <span>Sol : {p.etat_sol ? getSoilStateLabel(p.etat_sol) : (p.humidite_sol_pct != null ? `${p.humidite_sol_pct}%` : '—')}</span>
                      <span className="mono" style={{ textAlign: 'right' }}>{p.volume_litres} L</span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--on-surface-variant)' }}>
                      Créneau : <strong style={{ color: 'var(--on-surface)' }}>{p.creneau_conseille}</strong>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ONGLET 4 : MALADIES PHOTO MINIO */}
      {activeTab === 'maladies' && (
        <div id="panel-maladies" role="tabpanel" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <section className="card">
            <form onSubmit={handleDiagnoseDisease} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="form-grid-2">
                <div className="form-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="disease-culture-select">Culture</label>
                  <select
                    id="disease-culture-select"
                    className="input"
                    value={cultureDisease}
                    onChange={(e) => setCultureDisease(e.target.value)}
                  >
                    {CROPS.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>

                <div className="form-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="disease-region-select">Région</label>
                  <select
                    id="disease-region-select"
                    className="input"
                    value={regionDisease}
                    onChange={(e) => setRegionDisease(e.target.value)}
                  >
                    {SENEGAL_ZONES.map((z) => (
                      <option key={z.region} value={z.region}>{z.region}</option>
                    ))}
                  </select>
                </div>
              </div>

              <label htmlFor="diag-photo" className="upload-dropzone">
                <Camera size={24} color="var(--primary)" />
                <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                  {uploading ? 'Envoi de la photo...' : 'Photo de la plante (JPEG, PNG, WEBP ≤ 5 Mo)'}
                </div>
                <input
                  id="diag-photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleDiseaseFileChange}
                  style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
                />
              </label>

              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                {previewUrl && (
                  <SmartImage
                    src={previewUrl}
                    fallbackSrc="/images/disease_leaf_scan.jpg"
                    alt="Aperçu"
                    style={{ width: 120, height: 84, borderRadius: '10px' }}
                  />
                )}
                <button type="submit" className="btn btn-primary" disabled={uploading || submittingDisease || !uploadedKey}>
                  <Upload size={15} />
                  <span>{submittingDisease ? 'Analyse...' : 'Analyser la photo'}</span>
                </button>
              </div>
              {diseaseFeedback && (
                <div
                  role={diseaseFeedback.type === 'error' ? 'alert' : 'status'}
                  style={{
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    color: diseaseFeedback.type === 'error' ? 'var(--error)' : 'var(--primary)'
                  }}
                >
                  {diseaseFeedback.text}
                </div>
              )}
            </form>
          </section>

          {latestDiagnostic && (
            <section className="card surface-enter" aria-live="polite">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: '1.2rem', alignItems: 'center' }}>
                <div>
                  <h3 style={{ margin: '0 0 0.6rem', fontSize: '1.2rem' }}>{latestDiagnostic.maladie_detectee}</h3>
                  <ul style={{ margin: 0, paddingLeft: '1.15rem', display: 'grid', gap: '0.3rem', fontSize: '0.9rem', color: 'var(--on-surface-variant)' }}>
                    {(latestDiagnostic.recommandations || []).map((rec, idx) => (
                      <li key={idx}>{rec}</li>
                    ))}
                  </ul>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <div style={{ position: 'relative', width: 170, height: 170 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <RadialBarChart
                        innerRadius="72%"
                        outerRadius="100%"
                        data={[{ name: 'Confiance', value: Math.round(latestDiagnostic.score_confiance * 100), fill: '#0F6B46' }]}
                        startAngle={210}
                        endAngle={-30}
                      >
                        <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                        <RadialBar dataKey="value" cornerRadius={10} background={{ fill: 'var(--surface-container-high)' }} isAnimationActive={true} />
                      </RadialBarChart>
                    </ResponsiveContainer>
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        pointerEvents: 'none',
                        paddingTop: '0.4rem'
                      }}
                    >
                      <div className="mono" style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--on-surface)', lineHeight: 1.1 }}>
                        {Math.round(latestDiagnostic.score_confiance * 100)}%
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--on-surface-variant)', marginTop: '0.15rem' }}>Confiance</div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {diagnostics.length > 0 && (
            <section className="card">
              <h3 style={{ marginTop: 0, marginBottom: '0.85rem', fontSize: '1rem' }}>Historique ({diagnostics.length})</h3>
              <div className="agent-desktop-table data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ width: 68 }}>Photo</th>
                      <th>Culture</th>
                      <th>Diagnostic</th>
                      <th style={{ textAlign: 'right' }}>Confiance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diagnostics.map((d) => (
                      <tr key={d.id}>
                        <td>
                          <SmartImage
                            src={getDiagnosticPrimaryImage(d)}
                            fallbackSrc="/images/disease_leaf_scan.jpg"
                            token={token}
                            alt={d.maladie_detectee}
                            style={{ width: 52, height: 38, borderRadius: 8, objectFit: 'cover' }}
                          />
                        </td>
                        <td>{getCropLabel(d.culture)}</td>
                        <td style={{ fontWeight: 700 }}>{d.maladie_detectee}</td>
                        <td className="mono" style={{ textAlign: 'right' }}>{Math.round(d.score_confiance * 100)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="agent-mobile-cards">
                {diagnostics.map((d) => (
                  <article key={d.id} className="agent-queue-card">
                    <div className="agent-queue-card-top">
                      <SmartImage
                        src={getDiagnosticPrimaryImage(d)}
                        fallbackSrc="/images/disease_leaf_scan.jpg"
                        token={token}
                        alt={d.maladie_detectee}
                        style={{ width: 54, height: 54, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <strong style={{ display: 'block', overflowWrap: 'anywhere' }}>{d.maladie_detectee}</strong>
                        <div style={{ fontSize: '0.82rem', color: 'var(--on-surface-variant)', marginTop: '0.15rem', display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                          <span>{getCropLabel(d.culture)}</span>
                          <span className="mono" style={{ fontWeight: 700, color: 'var(--primary)', flexShrink: 0 }}>
                            {Math.round(d.score_confiance * 100)}%
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
