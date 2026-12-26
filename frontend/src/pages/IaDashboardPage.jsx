import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Brain,
  Bug,
  CheckCircle2,
  CloudSun,
  Droplets,
  Lock,
  TrendingUp,
  Upload
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiRequest } from '../services/apiClient.js';

const CROPS = ['MAIS', 'MIL', 'RIZ', 'ARACHIDE', 'TOMATE', 'OIGNON', 'MANGUE'];
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

const TABS = [
  { id: 'rendements', label: 'Rendements ML', icon: Brain },
  { id: 'maladies', label: 'Maladies Photo MinIO', icon: Bug },
  { id: 'prix', label: 'Prix Marchés', icon: TrendingUp },
  { id: 'irrigation', label: 'Irrigation', icon: Droplets }
];

export function IaDashboardPage({ onRequireAuth }) {
  const { user, token } = useAuth();
  const isAgentOnly = user?.role === 'AGENT_TERRAIN';
  const [activeTab, setActiveTab] = useState(isAgentOnly ? 'prix' : 'rendements');
  const [errorBanner, setErrorBanner] = useState(null);

  // Onglet 1 : Rendements ML
  const [cultureYield, setCultureYield] = useState('MAIS');
  const [superficieHa, setSuperficieHa] = useState('2.5');
  const [regionYield, setRegionYield] = useState('Thiès');
  const [latYield, setLatYield] = useState('14.7886');
  const [lonYield, setLonYield] = useState('-16.9260');
  const [submittingYield, setSubmittingYield] = useState(false);
  const [latestPrediction, setLatestPrediction] = useState(null);
  const [predictions, setPredictions] = useState([]);

  // Onglet 2 : Maladies Photo MinIO
  const [cultureDisease, setCultureDisease] = useState('TOMATE');
  const [regionDisease, setRegionDisease] = useState('Thiès');
  const [uploadedKey, setUploadedKey] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submittingDisease, setSubmittingDisease] = useState(false);
  const [latestDiagnostic, setLatestDiagnostic] = useState(null);
  const [diagnostics, setDiagnostics] = useState([]);

  // Onglet 3 : Prédiction Prix Marchés
  const [culturePrice, setCulturePrice] = useState('OIGNON');
  const [marchePrice, setMarchePrice] = useState('Dakar');
  const [horizonJours, setHorizonJours] = useState('7');
  const [seuilFavorable, setSeuilFavorable] = useState('470');
  const [submittingPrice, setSubmittingPrice] = useState(false);
  const [priceForecast, setPriceForecast] = useState(null);

  // Onglet 4 : Optimisation Irrigation
  const [cultureIrrig, setCultureIrrig] = useState('TOMATE');
  const [humiditeSol, setHumiditeSol] = useState('25');
  const [superficieM2, setSuperficieM2] = useState('1000');
  const [latIrrig, setLatIrrig] = useState('14.7886');
  const [lonIrrig, setLonIrrig] = useState('-16.9260');
  const [submittingIrrig, setSubmittingIrrig] = useState(false);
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
    } catch (err) {
      setErrorBanner({ status: err.status || 500, message: err.message });
    }
  }

  useEffect(() => {
    if (user?.role === 'AGENT_TERRAIN') {
      setActiveTab('prix');
    }
    if (user && (user.role === 'AGRICULTEUR' || user.role === 'ADMIN')) {
      loadHistory();
    }
  }, [token, user?.role]);

  if (!user) {
    return (
      <section className="card" style={{ maxWidth: '580px', margin: '1rem auto' }}>
        <h2 style={{ marginTop: 0 }}>Suite IA &amp; Aide à la Décision</h2>
        <p style={{ color: 'var(--on-surface-variant)' }}>
          Connectez-vous avec un compte Agriculteur pour accéder aux prédictions de rendement et diagnostics phytosanitaires.
        </p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          <Lock size={16} aria-hidden="true" />
          <span>Se connecter</span>
        </button>
      </section>
    );
  }

  if (user.role !== 'AGRICULTEUR' && user.role !== 'AGENT_TERRAIN' && user.role !== 'ADMIN') {
    return (
      <section className="alert-banner alert-403" role="alert" style={{ marginBottom: 0 }}>
        <div>
          <strong>Accès restreint (RBAC)</strong>
          <p style={{ margin: '0.25rem 0 0' }}>
            La suite IA est réservée aux rôles AGRICULTEUR, AGENT_TERRAIN et ADMIN.
          </p>
        </div>
      </section>
    );
  }

  async function handlePredictPrice(e) {
    e.preventDefault();
    setErrorBanner(null);
    setSubmittingPrice(true);
    try {
      const body = {
        culture: culturePrice,
        marche: marchePrice,
        horizon_jours: Number(horizonJours)
      };
      if (seuilFavorable !== '' && Number.isFinite(Number(seuilFavorable))) {
        body.seuil_vente_favorable = Number(seuilFavorable);
      }
      const data = await apiRequest('/api/ia/prix', {
        method: 'POST',
        token,
        body
      });
      setPriceForecast(data.prevision);
    } catch (err) {
      setErrorBanner({ status: err.status || 400, message: err.message });
    } finally {
      setSubmittingPrice(false);
    }
  }

  async function handleComputeIrrigation(e) {
    e.preventDefault();
    setErrorBanner(null);
    setSubmittingIrrig(true);
    try {
      const data = await apiRequest('/api/ia/irrigation', {
        method: 'POST',
        token,
        body: {
          culture: cultureIrrig,
          humidite_sol_pct: Number(humiditeSol),
          superficie_m2: Number(superficieM2),
          latitude: Number(latIrrig),
          longitude: Number(lonIrrig)
        }
      });
      setLatestPlan(data.plan);
      setIrrigationPlans((prev) => [data.plan, ...prev]);
    } catch (err) {
      setErrorBanner({ status: err.status || 400, message: err.message });
    } finally {
      setSubmittingIrrig(false);
    }
  }

  async function handlePredictYield(e) {
    e.preventDefault();
    setErrorBanner(null);
    setSubmittingYield(true);
    try {
      const data = await apiRequest('/api/ia/rendements', {
        method: 'POST',
        token,
        body: {
          culture: cultureYield,
          superficie_ha: Number(superficieHa),
          region: regionYield,
          latitude: Number(latYield),
          longitude: Number(lonYield)
        }
      });
      setLatestPrediction(data.prediction);
      setPredictions((prev) => [data.prediction, ...prev]);
    } catch (err) {
      setErrorBanner({ status: err.status || 400, message: err.message });
    } finally {
      setSubmittingYield(false);
    }
  }

  async function handleDiseaseFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorBanner(null);
    if (!ALLOWED_TYPES.includes(file.type)) {
      setErrorBanner({ status: 400, message: 'Format non autorisé : JPEG, PNG ou WEBP uniquement' });
      return;
    }
    if (file.size > MAX_BYTES) {
      setErrorBanner({ status: 400, message: 'Fichier trop volumineux : maximum 5 Mo' });
      return;
    }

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
    } catch (err) {
      setErrorBanner({ status: err.status || 400, message: err.message });
    } finally {
      setUploading(false);
    }
  }

  async function handleDiagnoseDisease(e) {
    e.preventDefault();
    if (!uploadedKey) {
      setErrorBanner({ status: 400, message: 'Veuillez d’abord téléverser une photo de la plante.' });
      return;
    }
    setErrorBanner(null);
    setSubmittingDisease(true);
    try {
      const data = await apiRequest('/api/ia/maladies', {
        method: 'POST',
        token,
        body: {
          culture: cultureDisease,
          region: regionDisease,
          image_key: uploadedKey,
          latitude: Number(latYield),
          longitude: Number(lonYield)
        }
      });
      setLatestDiagnostic(data.diagnostic);
      setDiagnostics((prev) => [data.diagnostic, ...prev]);
    } catch (err) {
      setErrorBanner({ status: err.status || 400, message: err.message });
    } finally {
      setSubmittingDisease(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Suite IA Agritech Sénégal</h1>
          <p className="page-subtitle">
            Prédiction des rendements ML (Open-Meteo résilient) &amp; diagnostic phytosanitaire par vision MinIO.
          </p>
        </div>
        <span
          className="badge mono"
          style={{
            backgroundColor: 'var(--secondary-container)',
            color: 'var(--on-secondary-container)',
            padding: '0.45rem 0.9rem'
          }}
        >
          <CloudSun size={15} aria-hidden="true" />
          <span>Modèles calibrés Sahel • Open-Meteo</span>
        </span>
      </header>

      {errorBanner && (
        <div className="alert-banner alert-400" role="alert" style={{ marginBottom: 0 }}>
          <AlertCircle size={18} aria-hidden="true" />
          <span>
            [{errorBanner.status}] {errorBanner.message}
          </span>
        </div>
      )}

      <div className="tablist-pill" role="tablist" aria-label="Modules IA Agricole" style={{ alignSelf: 'flex-start' }}>
        {TABS.filter((tab) => !isAgentOnly || tab.id === 'prix').map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              role="tab"
              type="button"
              aria-selected={isSelected}
              aria-controls={`panel-${tab.id}`}
              className={`tab-pill ${isSelected ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'rendements' && (
        <div id="panel-rendements" role="tabpanel" aria-labelledby="tab-rendements" style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          <section className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.25rem' }}>Estimer le rendement d’une parcelle</h2>
            <form onSubmit={handlePredictYield} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.9rem' }}>
              <label className="form-field" style={{ marginBottom: 0 }}>
                <span>Culture</span>
                <select value={cultureYield} onChange={(e) => setCultureYield(e.target.value)}>
                  {CROPS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>

              <label className="form-field" style={{ marginBottom: 0 }}>
                <span>Superficie (ha)</span>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={superficieHa}
                  onChange={(e) => setSuperficieHa(e.target.value)}
                />
              </label>

              <label className="form-field" style={{ marginBottom: 0 }}>
                <span>Région</span>
                <input type="text" required value={regionYield} onChange={(e) => setRegionYield(e.target.value)} />
              </label>

              <label className="form-field" style={{ marginBottom: 0 }}>
                <span>Latitude</span>
                <input type="number" step="0.0001" required value={latYield} onChange={(e) => setLatYield(e.target.value)} className="mono" />
              </label>

              <label className="form-field" style={{ marginBottom: 0 }}>
                <span>Longitude</span>
                <input type="number" step="0.0001" required value={lonYield} onChange={(e) => setLonYield(e.target.value)} className="mono" />
              </label>

              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submittingYield}>
                  <Activity size={16} aria-hidden="true" />
                  <span>{submittingYield ? 'Calcul...' : 'Calculer la prédiction'}</span>
                </button>
              </div>
            </form>
          </section>

          {latestPrediction && (
            <section className="card surface-enter" aria-live="polite">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.15rem' }}>
                  Résultat : {latestPrediction.culture} ({latestPrediction.region})
                </h3>
                <span
                  className="badge"
                  style={{
                    background: latestPrediction.meteo_snapshot?.source === 'live' ? 'var(--success-container)' : 'var(--warning-container)',
                    color: latestPrediction.meteo_snapshot?.source === 'live' ? 'var(--on-success-container)' : 'var(--on-warning-container)'
                  }}
                >
                  <CloudSun size={14} aria-hidden="true" />
                  <span>Météo: {latestPrediction.meteo_snapshot?.source === 'live' ? 'Live' : 'Fallback'}</span>
                </span>
              </div>

              <div className="kpi-grid" style={{ marginTop: '1rem' }}>
                <div className="kpi-box">
                  <div className="kpi-label">Rendement unitaire</div>
                  <div className="kpi-value">{latestPrediction.rendement_unitaire_tha} t/ha</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Production estimée</div>
                  <div className="kpi-value">{latestPrediction.rendement_estime_t} tonnes</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Intervalle de confiance</div>
                  <div className="kpi-value mono" style={{ fontSize: '1.15rem', color: 'var(--on-surface)' }}>
                    [{latestPrediction.confiance_min_t} ; {latestPrediction.confiance_max_t}] t
                  </div>
                </div>
              </div>

              <div className="data-table-wrap" style={{ marginTop: '1rem' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Facteur</th>
                      <th>Valeur</th>
                      <th>Impact</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(latestPrediction.facteurs || []).map((f, idx) => (
                      <tr key={idx}>
                        <td style={{ fontWeight: 700 }}>{f.nom}</td>
                        <td className="mono">{f.valeur}</td>
                        <td>{f.impact}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Historique des prédictions ({predictions.length})</h3>
            {predictions.length === 0 ? (
              <p style={{ color: 'var(--on-surface-variant)', marginBottom: 0 }}>
                Aucune prédiction enregistrée pour le moment.
              </p>
            ) : (
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Culture</th>
                      <th>Région</th>
                      <th>Surface</th>
                      <th>Estimation</th>
                      <th>Météo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {predictions.map((p) => (
                      <tr key={p.id}>
                        <td style={{ fontWeight: 700 }}>{p.culture}</td>
                        <td>{p.region}</td>
                        <td className="mono tabular-nums">{p.superficie_ha} ha</td>
                        <td className="mono tabular-nums">
                          <strong>{p.rendement_estime_t} t</strong> [{p.confiance_min_t}–{p.confiance_max_t}]
                        </td>
                        <td>Météo: {p.meteo_snapshot?.source === 'live' ? 'Live' : 'Fallback'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'maladies' && (
        <div id="panel-maladies" role="tabpanel" aria-labelledby="tab-maladies" style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          <section className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.25rem' }}>Diagnostic phytosanitaire par photo MinIO</h2>
            <form onSubmit={handleDiagnoseDisease} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.9rem' }}>
                <label className="form-field" style={{ marginBottom: 0 }}>
                  <span>Culture observée</span>
                  <select value={cultureDisease} onChange={(e) => setCultureDisease(e.target.value)}>
                    {CROPS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>

                <label className="form-field" style={{ marginBottom: 0 }}>
                  <span>Région</span>
                  <input type="text" value={regionDisease} onChange={(e) => setRegionDisease(e.target.value)} />
                </label>

                <label className="form-field" style={{ marginBottom: 0 }}>
                  <span>Photo de la feuille/plante (JPEG/PNG/WEBP ≤ 5 Mo)</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleDiseaseFileChange} />
                </label>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <img
                  src={previewUrl || '/images/disease_leaf_scan.jpg'}
                  alt={previewUrl ? 'Aperçu diagnostic' : 'Exemple de scan phytosanitaire'}
                  style={{
                    width: 112,
                    height: 84,
                    objectFit: 'cover',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--outline-variant)'
                  }}
                />
                <span className="mono" style={{ fontSize: '0.84rem', color: 'var(--on-surface-variant)' }}>
                  {uploading
                    ? 'Téléversement sécurisé vers MinIO (bucket diagnostics)...'
                    : uploadedKey
                    ? `Clé MinIO : ${uploadedKey}`
                    : 'Téléversez une photo nette de feuille pour lancer le diagnostic.'}
                </span>
              </div>

              <div>
                <button type="submit" className="btn btn-primary" disabled={uploading || submittingDisease || !uploadedKey}>
                  <Upload size={16} aria-hidden="true" />
                  <span>{submittingDisease ? 'Analyse CV en cours...' : 'Lancer le diagnostic'}</span>
                </button>
              </div>
            </form>
          </section>

          {latestDiagnostic && (
            <section className="card surface-enter" aria-live="polite">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3 style={{ margin: 0 }}>Résultat du diagnostic : {latestDiagnostic.maladie_detectee}</h3>
                <span className="badge mono" style={{ backgroundColor: 'var(--warning-container)', color: 'var(--on-warning-container)' }}>
                  Confiance : {Math.round(latestDiagnostic.score_confiance * 100)}%
                </span>
              </div>
              <p style={{ marginTop: '0.5rem' }}>
                Culture : <strong>{latestDiagnostic.culture}</strong>
              </p>
              <h4 style={{ marginBottom: '0.4rem' }}>Recommandations phytosanitaires</h4>
              <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                {(latestDiagnostic.recommandations || []).map((rec, idx) => (
                  <li key={idx}>{rec}</li>
                ))}
              </ul>
            </section>
          )}

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Historique des diagnostics ({diagnostics.length})</h3>
            {diagnostics.length === 0 ? (
              <p style={{ color: 'var(--on-surface-variant)', marginBottom: 0 }}>
                Aucun diagnostic enregistré pour le moment.
              </p>
            ) : (
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Culture</th>
                      <th>Maladie détectée</th>
                      <th>Confiance</th>
                      <th>Région</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diagnostics.map((d) => (
                      <tr key={d.id}>
                        <td>{d.culture}</td>
                        <td style={{ fontWeight: 700 }}>{d.maladie_detectee}</td>
                        <td className="mono tabular-nums">{Math.round(d.score_confiance * 100)}%</td>
                        <td>{d.region || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'prix' && (
        <div id="panel-prix" role="tabpanel" aria-labelledby="tab-prix" style={{ display: 'grid', gap: '1.15rem' }}>
          <section className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.25rem' }}>Prédiction des Prix des Marchés</h2>
            <form onSubmit={handlePredictPrice} style={{ display: 'grid', gap: '0.85rem', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))' }}>
              <label className="form-field" style={{ marginBottom: 0 }}>
                <span>Culture</span>
                <select value={culturePrice} onChange={(e) => setCulturePrice(e.target.value)} className="input">
                  {CROPS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="form-field" style={{ marginBottom: 0 }}>
                <span>Marché</span>
                <input type="text" value={marchePrice} onChange={(e) => setMarchePrice(e.target.value)} className="input" required />
              </label>
              <label className="form-field" style={{ marginBottom: 0 }}>
                <span>Horizon (jours, 1–90)</span>
                <input type="number" min="1" max="90" value={horizonJours} onChange={(e) => setHorizonJours(e.target.value)} className="input" required />
              </label>
              <label className="form-field" style={{ marginBottom: 0 }}>
                <span>Seuil vente favorable (FCFA/kg)</span>
                <input type="number" min="1" value={seuilFavorable} onChange={(e) => setSeuilFavorable(e.target.value)} className="input" />
              </label>
              <div style={{ alignSelf: 'end' }}>
                <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submittingPrice}>
                  {submittingPrice ? 'Analyse...' : 'Analyser la tendance'}
                </button>
              </div>
            </form>
          </section>

          {priceForecast && (
            <section className="card surface-enter" aria-live="polite" style={{ display: 'grid', gap: '1rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                <div>
                  <h3 style={{ margin: 0 }}>
                    {priceForecast.culture} — Marché de {priceForecast.marche}
                  </h3>
                  <p style={{ margin: '0.25rem 0 0', color: 'var(--on-surface-variant)' }}>
                    Prix actuel : <strong className="mono">{priceForecast.prix_actuel_kg} FCFA/kg</strong> → Projeté à J+{priceForecast.horizon_jours} :{' '}
                    <strong className="mono" style={{ fontSize: '1.1rem', color: 'var(--primary)' }}>
                      {priceForecast.prix_projete_kg} FCFA/kg
                    </strong>
                  </p>
                </div>

                <span
                  className="badge"
                  style={{
                    background:
                      priceForecast.tendance === 'HAUSSE'
                        ? 'var(--success-container)'
                        : priceForecast.tendance === 'BAISSE'
                        ? 'var(--error-container)'
                        : 'var(--surface-container)',
                    color:
                      priceForecast.tendance === 'HAUSSE'
                        ? 'var(--on-success-container)'
                        : priceForecast.tendance === 'BAISSE'
                        ? 'var(--on-error-container)'
                        : 'var(--on-surface)',
                    borderColor: 'currentColor'
                  }}
                >
                  {priceForecast.tendance === 'HAUSSE' ? (
                    <ArrowUpRight size={15} aria-hidden="true" />
                  ) : priceForecast.tendance === 'BAISSE' ? (
                    <ArrowDownRight size={15} aria-hidden="true" />
                  ) : (
                    <ArrowRight size={15} aria-hidden="true" />
                  )}
                  <span>Tendance : {priceForecast.tendance}</span>
                </span>
              </div>

              {priceForecast.vente_favorable ? (
                <div role="status" className="alert-banner alert-success" style={{ marginBottom: 0 }}>
                  <CheckCircle2 size={20} aria-hidden="true" />
                  <div>
                    <strong>Fenêtre de vente favorable</strong>
                    <div style={{ fontSize: '0.92rem' }}>{priceForecast.recommandation}</div>
                  </div>
                </div>
              ) : (
                <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>{priceForecast.recommandation}</p>
              )}

              {Array.isArray(priceForecast.previsions) && priceForecast.previsions.length >= 2 && (() => {
                const pts = priceForecast.previsions;
                const prices = pts.map((p) => p.prix_kg);
                const minP = Math.min(...prices) - 10;
                const maxP = Math.max(...prices) + 10;
                const span = Math.max(1, maxP - minP);
                const w = 540;
                const h = 170;
                const pad = 28;
                const coords = pts.map((p, idx) => {
                  const x = pad + (idx / (pts.length - 1)) * (w - pad * 2);
                  const y = h - pad - ((p.prix_kg - minP) / span) * (h - pad * 2);
                  return { x, y, ...p };
                });
                const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

                return (
                  <div style={{ overflowX: 'auto' }}>
                    <svg
                      viewBox={`0 0 ${w} ${h}`}
                      role="img"
                      aria-label={`Courbe de prévision de prix pour ${priceForecast.culture} à ${priceForecast.marche}`}
                      style={{
                        width: '100%',
                        maxWidth: '600px',
                        height: 'auto',
                        background: 'var(--surface-container-low)',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--outline-variant)'
                      }}
                    >
                      <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke="var(--outline-variant)" strokeWidth="1" />
                      <line x1={pad} y1={h / 2} x2={w - pad} y2={h / 2} stroke="var(--surface-container-highest)" strokeDasharray="4 4" strokeWidth="1" />
                      <polyline
                        fill="none"
                        stroke="var(--primary)"
                        strokeWidth="3"
                        points={polylinePoints}
                      />
                      {coords.map((c) => (
                        <g key={c.jour}>
                          <circle cx={c.x} cy={c.y} r="4.5" fill="var(--accent)" />
                          <text x={c.x} y={h - 8} textAnchor="middle" fontSize="10" fill="var(--on-surface-variant)">
                            {c.jour}
                          </text>
                          <text x={c.x} y={c.y - 9} textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--on-surface)">
                            {c.prix_kg}
                          </text>
                        </g>
                      ))}
                    </svg>
                  </div>
                );
              })()}

              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Échéance</th>
                      <th>Prix projeté (FCFA/kg)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(priceForecast.previsions || []).map((row) => (
                      <tr key={row.jour}>
                        <td className="mono">{row.jour}</td>
                        <td className="mono tabular-nums">
                          <strong>{row.prix_kg} FCFA</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {activeTab === 'irrigation' && (
        <div id="panel-irrigation" role="tabpanel" aria-labelledby="tab-irrigation" style={{ display: 'grid', gap: '1.15rem' }}>
          <section className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.25rem' }}>Optimisation de l’Irrigation</h2>
            <form onSubmit={handleComputeIrrigation} style={{ display: 'grid', gap: '0.85rem', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))' }}>
              <label className="form-field" style={{ marginBottom: 0 }}>
                <span>Culture</span>
                <select value={cultureIrrig} onChange={(e) => setCultureIrrig(e.target.value)} className="input">
                  {CROPS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="form-field" style={{ marginBottom: 0 }}>
                <span>Humidité du sol (0–100 %)</span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={humiditeSol}
                  onChange={(e) => setHumiditeSol(e.target.value)}
                  className="input"
                  required
                />
              </label>
              <label className="form-field" style={{ marginBottom: 0 }}>
                <span>Superficie (m²)</span>
                <input
                  type="number"
                  min="1"
                  value={superficieM2}
                  onChange={(e) => setSuperficieM2(e.target.value)}
                  className="input"
                  required
                />
              </label>
              <label className="form-field" style={{ marginBottom: 0 }}>
                <span>Latitude</span>
                <input type="number" step="0.0001" value={latIrrig} onChange={(e) => setLatIrrig(e.target.value)} className="input mono" required />
              </label>
              <label className="form-field" style={{ marginBottom: 0 }}>
                <span>Longitude</span>
                <input type="number" step="0.0001" value={lonIrrig} onChange={(e) => setLonIrrig(e.target.value)} className="input mono" required />
              </label>
              <div style={{ alignSelf: 'end' }}>
                <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submittingIrrig}>
                  {submittingIrrig ? 'Calcul...' : 'Calculer le besoin en eau'}
                </button>
              </div>
            </form>
          </section>

          {latestPlan && (
            <section className="card surface-enter" aria-live="polite" style={{ display: 'grid', gap: '0.9rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                <h3 style={{ margin: 0 }}>Plan d’irrigation — {latestPlan.culture}</h3>
                {latestPlan.meteo_snapshot && (
                  <span
                    className="badge"
                    style={{
                      background: latestPlan.meteo_snapshot.source === 'live' ? 'var(--color-info-bg)' : 'var(--warning-container)',
                      color: latestPlan.meteo_snapshot.source === 'live' ? 'var(--color-info)' : 'var(--on-warning-container)'
                    }}
                  >
                    <CloudSun size={14} aria-hidden="true" />
                    <span>Météo: {latestPlan.meteo_snapshot.source === 'live' ? 'Live' : 'Fallback'}</span>
                  </span>
                )}
              </div>

              <div className="kpi-grid">
                <div className="kpi-box">
                  <div className="kpi-label">Dose recommandée</div>
                  <div className="kpi-value" style={{ color: 'var(--color-info)' }}>{latestPlan.besoin_mm} mm</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Volume total</div>
                  <div className="kpi-value">{latestPlan.volume_litres} L</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Créneau conseillé</div>
                  <div className="kpi-value" style={{ fontSize: '1.15rem', color: 'var(--on-surface)' }}>
                    {latestPlan.creneau_conseille}
                  </div>
                </div>
              </div>

              <p style={{ margin: 0, color: 'var(--on-surface-variant)' }}>{latestPlan.justification}</p>
            </section>
          )}

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Historique des plans d’irrigation ({irrigationPlans.length})</h3>
            {irrigationPlans.length === 0 ? (
              <p style={{ color: 'var(--on-surface-variant)', marginBottom: 0 }}>
                Aucun plan d’irrigation enregistré.
              </p>
            ) : (
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Culture</th>
                      <th>Humidité sol</th>
                      <th>Besoin (mm)</th>
                      <th>Volume (L)</th>
                      <th>Créneau</th>
                    </tr>
                  </thead>
                  <tbody>
                    {irrigationPlans.map((p) => (
                      <tr key={p.id}>
                        <td style={{ fontWeight: 700 }}>{p.culture}</td>
                        <td className="mono tabular-nums">{p.humidite_sol_pct}%</td>
                        <td className="mono tabular-nums"><strong>{p.besoin_mm} mm</strong></td>
                        <td className="mono tabular-nums">{p.volume_litres} L</td>
                        <td>{p.creneau_conseille}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
