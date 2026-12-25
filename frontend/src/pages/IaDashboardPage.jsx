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
      <section className="card">
        <h2>Suite IA &amp; Aide à la Décision</h2>
        <p style={{ color: 'var(--text-secondary)' }}>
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
      <section className="card" role="alert">
        <h2>Accès restreint (RBAC)</h2>
        <p style={{ color: 'var(--text-secondary)' }}>
          La suite IA est réservée aux rôles AGRICULTEUR, AGENT_TERRAIN et ADMIN.
        </p>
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <header>
        <h1 style={{ margin: 0 }}>Suite IA &amp; Aide à la Décision</h1>
        <p style={{ margin: '0.25rem 0 0', color: 'var(--text-secondary)' }}>
          Prédiction des rendements ML (Open-Meteo résilient) &amp; diagnostic phytosanitaire par vision MinIO.
        </p>
      </header>

      {errorBanner && (
        <div className="alert alert-error" role="alert" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertCircle size={18} aria-hidden="true" />
          <span>
            [{errorBanner.status}] {errorBanner.message}
          </span>
        </div>
      )}

      <div
        role="tablist"
        aria-label="Modules IA Agricole"
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', borderBottom: '1px solid var(--border-default)', paddingBottom: '0.5rem' }}
      >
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
              className={`btn ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'rendements' && (
        <div id="panel-rendements" role="tabpanel" aria-labelledby="tab-rendements" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <section className="card">
            <h2>Estimer le rendement d’une parcelle</h2>
            <form onSubmit={handlePredictYield} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.9rem' }}>
              <label className="form-field">
                <span>Culture</span>
                <select value={cultureYield} onChange={(e) => setCultureYield(e.target.value)}>
                  {CROPS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>

              <label className="form-field">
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

              <label className="form-field">
                <span>Région</span>
                <input type="text" required value={regionYield} onChange={(e) => setRegionYield(e.target.value)} />
              </label>

              <label className="form-field">
                <span>Latitude</span>
                <input type="number" step="0.0001" required value={latYield} onChange={(e) => setLatYield(e.target.value)} />
              </label>

              <label className="form-field">
                <span>Longitude</span>
                <input type="number" step="0.0001" required value={lonYield} onChange={(e) => setLonYield(e.target.value)} />
              </label>

              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button type="submit" className="btn btn-primary" disabled={submittingYield}>
                  <Activity size={16} aria-hidden="true" />
                  <span>{submittingYield ? 'Calcul en cours...' : 'Calculer la prédiction'}</span>
                </button>
              </div>
            </form>
          </section>

          {latestPrediction && (
            <section className="card" aria-live="polite">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3 style={{ margin: 0 }}>Résultat : {latestPrediction.culture} ({latestPrediction.region})</h3>
                <span
                  className="badge"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.25rem 0.65rem',
                    borderRadius: '999px',
                    fontWeight: 700,
                    background: latestPrediction.meteo_snapshot?.source === 'live' ? 'var(--color-success-bg, #dcfce7)' : 'var(--color-warning-bg, #fef3c7)',
                    color: latestPrediction.meteo_snapshot?.source === 'live' ? '#166534' : '#92400e'
                  }}
                >
                  <CloudSun size={14} aria-hidden="true" />
                  <span>Météo: {latestPrediction.meteo_snapshot?.source === 'live' ? 'Live' : 'Fallback'}</span>
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginTop: '1rem' }}>
                <div className="kpi-box">
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Rendement unitaire</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800 }}>{latestPrediction.rendement_unitaire_tha} t/ha</div>
                </div>
                <div className="kpi-box">
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Production estimée</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--color-primary)' }}>{latestPrediction.rendement_estime_t} tonnes</div>
                </div>
                <div className="kpi-box">
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Intervalle de confiance</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>
                    [{latestPrediction.confiance_min_t} ; {latestPrediction.confiance_max_t}] t
                  </div>
                </div>
              </div>

              <table style={{ width: '100%', marginTop: '1rem', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Facteur</th>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Valeur</th>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Impact</th>
                  </tr>
                </thead>
                <tbody>
                  {(latestPrediction.facteurs || []).map((f, idx) => (
                    <tr key={idx}>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>{f.nom}</td>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>{f.valeur}</td>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>{f.impact}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <section className="card">
            <h3>Historique des prédictions ({predictions.length})</h3>
            {predictions.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)' }}>Aucune prédiction enregistrée pour le moment.</p>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Culture</th>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Région</th>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Surface</th>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Estimation</th>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Météo</th>
                  </tr>
                </thead>
                <tbody>
                  {predictions.map((p) => (
                    <tr key={p.id}>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>{p.culture}</td>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>{p.region}</td>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>{p.superficie_ha} ha</td>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>
                        <strong>{p.rendement_estime_t} t</strong> [{p.confiance_min_t}–{p.confiance_max_t}]
                      </td>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>
                        Météo: {p.meteo_snapshot?.source === 'live' ? 'Live' : 'Fallback'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}

      {activeTab === 'maladies' && (
        <div id="panel-maladies" role="tabpanel" aria-labelledby="tab-maladies" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <section className="card">
            <h2>Diagnostic phytosanitaire par photo MinIO</h2>
            <form onSubmit={handleDiagnoseDisease} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.9rem' }}>
                <label className="form-field">
                  <span>Culture observée</span>
                  <select value={cultureDisease} onChange={(e) => setCultureDisease(e.target.value)}>
                    {CROPS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>

                <label className="form-field">
                  <span>Région</span>
                  <input type="text" value={regionDisease} onChange={(e) => setRegionDisease(e.target.value)} />
                </label>

                <label className="form-field">
                  <span>Photo de la feuille/plante (JPEG/PNG/WEBP ≤ 5 Mo)</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleDiseaseFileChange} />
                </label>
              </div>

              {previewUrl && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <img src={previewUrl} alt="Aperçu diagnostic" style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 8 }} />
                  <span style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                    {uploading ? 'Téléversement sécurisé vers MinIO (bucket diagnostics)...' : `Clé MinIO : ${uploadedKey}`}
                  </span>
                </div>
              )}

              <div>
                <button type="submit" className="btn btn-primary" disabled={uploading || submittingDisease || !uploadedKey}>
                  <Upload size={16} aria-hidden="true" />
                  <span>{submittingDisease ? 'Analyse CV en cours...' : 'Lancer le diagnostic'}</span>
                </button>
              </div>
            </form>
          </section>

          {latestDiagnostic && (
            <section className="card" aria-live="polite">
              <h3>Résultat du diagnostic : {latestDiagnostic.maladie_detectee}</h3>
              <p>
                Culture : <strong>{latestDiagnostic.culture}</strong> — Indice de confiance :{' '}
                <strong>{Math.round(latestDiagnostic.score_confiance * 100)}%</strong>
              </p>
              <h4>Recommandations phytosanitaires</h4>
              <ul>
                {(latestDiagnostic.recommandations || []).map((rec, idx) => (
                  <li key={idx}>{rec}</li>
                ))}
              </ul>
            </section>
          )}

          <section className="card">
            <h3>Historique des diagnostics ({diagnostics.length})</h3>
            {diagnostics.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)' }}>Aucun diagnostic enregistré pour le moment.</p>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Culture</th>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Maladie détectée</th>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Confiance</th>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Région</th>
                  </tr>
                </thead>
                <tbody>
                  {diagnostics.map((d) => (
                    <tr key={d.id}>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>{d.culture}</td>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}><strong>{d.maladie_detectee}</strong></td>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>{Math.round(d.score_confiance * 100)}%</td>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>{d.region || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}

      {activeTab === 'prix' && (
        <div id="panel-prix" role="tabpanel" aria-labelledby="tab-prix" style={{ display: 'grid', gap: '1rem' }}>
          <section className="card">
            <h2>Prédiction des Prix des Marchés</h2>
            <form onSubmit={handlePredictPrice} style={{ display: 'grid', gap: '0.85rem', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
              <label>
                Culture
                <select value={culturePrice} onChange={(e) => setCulturePrice(e.target.value)} className="input">
                  {CROPS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label>
                Marché
                <input type="text" value={marchePrice} onChange={(e) => setMarchePrice(e.target.value)} className="input" required />
              </label>
              <label>
                Horizon (jours, 1–90)
                <input type="number" min="1" max="90" value={horizonJours} onChange={(e) => setHorizonJours(e.target.value)} className="input" required />
              </label>
              <label>
                Seuil vente favorable (FCFA/kg)
                <input type="number" min="1" value={seuilFavorable} onChange={(e) => setSeuilFavorable(e.target.value)} className="input" />
              </label>
              <div style={{ alignSelf: 'end' }}>
                <button type="submit" className="btn btn-primary" disabled={submittingPrice}>
                  {submittingPrice ? 'Analyse...' : 'Analyser la tendance'}
                </button>
              </div>
            </form>
          </section>

          {priceForecast && (
            <section className="card" aria-live="polite" style={{ display: 'grid', gap: '1rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                <div>
                  <h3 style={{ margin: 0 }}>
                    {priceForecast.culture} — Marché de {priceForecast.marche}
                  </h3>
                  <p style={{ margin: '0.25rem 0 0', color: 'var(--text-secondary)' }}>
                    Prix actuel : <strong>{priceForecast.prix_actuel_kg} FCFA/kg</strong> → Projeté à J+{priceForecast.horizon_jours} :{' '}
                    <strong style={{ fontSize: '1.1rem', color: 'var(--color-primary)' }}>
                      {priceForecast.prix_projete_kg} FCFA/kg
                    </strong>
                  </p>
                </div>

                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.35rem 0.75rem',
                    borderRadius: 'var(--radius-pill)',
                    fontWeight: 700,
                    background:
                      priceForecast.tendance === 'HAUSSE'
                        ? 'var(--color-success-bg)'
                        : priceForecast.tendance === 'BAISSE'
                          ? 'var(--color-danger-bg)'
                          : 'var(--bg-subtle)',
                    color:
                      priceForecast.tendance === 'HAUSSE'
                        ? 'var(--color-success)'
                        : priceForecast.tendance === 'BAISSE'
                          ? 'var(--color-danger)'
                          : 'var(--text-primary)',
                    border: '1px solid currentColor'
                  }}
                >
                  {priceForecast.tendance === 'HAUSSE' ? (
                    <ArrowUpRight size={16} aria-hidden="true" />
                  ) : priceForecast.tendance === 'BAISSE' ? (
                    <ArrowDownRight size={16} aria-hidden="true" />
                  ) : (
                    <ArrowRight size={16} aria-hidden="true" />
                  )}
                  <span>Tendance : {priceForecast.tendance}</span>
                </span>
              </div>

              {priceForecast.vente_favorable && (
                <div
                  role="status"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.6rem',
                    padding: '0.85rem 1rem',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--color-success-bg)',
                    color: 'var(--color-success)',
                    borderLeft: '4px solid var(--color-success)'
                  }}
                >
                  <CheckCircle2 size={20} aria-hidden="true" />
                  <div>
                    <strong>Fenêtre de vente favorable</strong>
                    <div style={{ fontSize: '0.92rem' }}>{priceForecast.recommandation}</div>
                  </div>
                </div>
              )}

              {!priceForecast.vente_favorable && (
                <p style={{ margin: 0, color: 'var(--text-secondary)' }}>{priceForecast.recommandation}</p>
              )}

              {Array.isArray(priceForecast.previsions) && priceForecast.previsions.length >= 2 && (() => {
                const pts = priceForecast.previsions;
                const prices = pts.map((p) => p.prix_kg);
                const minP = Math.min(...prices) - 10;
                const maxP = Math.max(...prices) + 10;
                const span = Math.max(1, maxP - minP);
                const w = 480;
                const h = 150;
                const pad = 24;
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
                      style={{ width: '100%', maxWidth: '520px', height: 'auto', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-md)' }}
                    >
                      <polyline
                        fill="none"
                        stroke="var(--color-primary)"
                        strokeWidth="3"
                        points={polylinePoints}
                      />
                      {coords.map((c) => (
                        <g key={c.jour}>
                          <circle cx={c.x} cy={c.y} r="4" fill="var(--color-accent)" />
                          <text x={c.x} y={h - 6} textAnchor="middle" fontSize="10" fill="var(--text-secondary)">
                            {c.jour}
                          </text>
                          <text x={c.x} y={c.y - 8} textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--text-primary)">
                            {c.prix_kg}
                          </text>
                        </g>
                      ))}
                    </svg>
                  </div>
                );
              })()}

              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Échéance</th>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Prix projeté (FCFA/kg)</th>
                  </tr>
                </thead>
                <tbody>
                  {(priceForecast.previsions || []).map((row) => (
                    <tr key={row.jour}>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>{row.jour}</td>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>
                        <strong>{row.prix_kg} FCFA</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>
      )}

      {activeTab === 'irrigation' && (
        <div id="panel-irrigation" role="tabpanel" aria-labelledby="tab-irrigation" style={{ display: 'grid', gap: '1rem' }}>
          <section className="card">
            <h2>Optimisation de l’Irrigation</h2>
            <form onSubmit={handleComputeIrrigation} style={{ display: 'grid', gap: '0.85rem', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
              <label>
                Culture
                <select value={cultureIrrig} onChange={(e) => setCultureIrrig(e.target.value)} className="input">
                  {CROPS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label>
                Humidité du sol (0–100 %)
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
              <label>
                Superficie (m²)
                <input
                  type="number"
                  min="1"
                  value={superficieM2}
                  onChange={(e) => setSuperficieM2(e.target.value)}
                  className="input"
                  required
                />
              </label>
              <label>
                Latitude
                <input type="number" step="0.0001" value={latIrrig} onChange={(e) => setLatIrrig(e.target.value)} className="input" required />
              </label>
              <label>
                Longitude
                <input type="number" step="0.0001" value={lonIrrig} onChange={(e) => setLonIrrig(e.target.value)} className="input" required />
              </label>
              <div style={{ alignSelf: 'end' }}>
                <button type="submit" className="btn btn-primary" disabled={submittingIrrig}>
                  {submittingIrrig ? 'Calcul...' : 'Calculer le besoin en eau'}
                </button>
              </div>
            </form>
          </section>

          {latestPlan && (
            <section className="card" aria-live="polite" style={{ display: 'grid', gap: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                <h3 style={{ margin: 0 }}>Plan d’irrigation — {latestPlan.culture}</h3>
                {latestPlan.meteo_snapshot && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.25rem 0.65rem',
                      borderRadius: 'var(--radius-pill)',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      background: latestPlan.meteo_snapshot.source === 'live' ? 'var(--color-info-bg)' : 'var(--color-warning-bg)',
                      color: latestPlan.meteo_snapshot.source === 'live' ? 'var(--color-info)' : 'var(--color-warning)'
                    }}
                  >
                    <CloudSun size={14} aria-hidden="true" />
                    <span>Météo: {latestPlan.meteo_snapshot.source === 'live' ? 'Live' : 'Fallback'}</span>
                  </span>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
                <div style={{ padding: '0.75rem', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-md)' }}>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Dose recommandée</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-info)' }}>{latestPlan.besoin_mm} mm</div>
                </div>
                <div style={{ padding: '0.75rem', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-md)' }}>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Volume total</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-primary)' }}>
                    {latestPlan.volume_litres} L
                  </div>
                </div>
                <div style={{ padding: '0.75rem', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-md)' }}>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Créneau conseillé</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{latestPlan.creneau_conseille}</div>
                </div>
              </div>

              <p style={{ margin: 0, color: 'var(--text-secondary)' }}>{latestPlan.justification}</p>
            </section>
          )}

          <section className="card">
            <h3>Historique des plans d’irrigation ({irrigationPlans.length})</h3>
            {irrigationPlans.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)' }}>Aucun plan d’irrigation enregistré.</p>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Culture</th>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Humidité sol</th>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Besoin (mm)</th>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Volume (L)</th>
                    <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>Créneau</th>
                  </tr>
                </thead>
                <tbody>
                  {irrigationPlans.map((p) => (
                    <tr key={p.id}>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>{p.culture}</td>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>{p.humidite_sol_pct}%</td>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}><strong>{p.besoin_mm} mm</strong></td>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>{p.volume_litres} L</td>
                      <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-default)' }}>{p.creneau_conseille}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
