import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Lock, MapPin, Satellite, ShieldOff, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiRequest } from '../services/apiClient.js';
import { StatusBadge } from '../components/StatusBadge.jsx';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;
const STEPS = ['SIGNALE', 'ASSIGNE', 'COLLECTE_STOCKEE', 'EN_VENTE'];

export function SignalementsPage({ onRequireAuth }) {
  const { user, token } = useAuth();
  const [signalements, setSignalements] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [errorBanner, setErrorBanner] = useState(null);
  const [successMsg, setSuccessMsg] = useState('');

  const [titre, setTitre] = useState('');
  const [categorie, setCategorie] = useState('FRUITS');
  const [quantite, setQuantite] = useState('100');
  const [prixSouhaite, setPrixSouhaite] = useState('500');
  const [region, setRegion] = useState('Thiès');
  const [latitude, setLatitude] = useState('14.7886');
  const [longitude, setLongitude] = useState('-16.9260');
  const [uploadedKey, setUploadedKey] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function loadSignalements() {
    if (!token) return;
    setLoadingList(true);
    setErrorBanner(null);
    try {
      const data = await apiRequest('/api/signalements', { token });
      setSignalements(data.signalements || []);
    } catch (err) {
      setErrorBanner({ status: err.status || 500, message: err.message });
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    loadSignalements();
  }, [token]);

  function handleGeolocate() {
    if (!navigator.geolocation) {
      setErrorBanner({ status: 400, message: 'Géolocalisation non supportée par ce navigateur' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
      },
      () => {
        setErrorBanner({ status: 400, message: 'Impossible de récupérer la position GPS' });
      }
    );
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorBanner(null);

    if (!ALLOWED_TYPES.includes(file.type)) {
      setErrorBanner({ status: 400, message: 'Format non autorisé : JPEG, PNG ou WEBP uniquement (SVG interdit)' });
      return;
    }
    if (file.size > MAX_BYTES) {
      setErrorBanner({ status: 400, message: 'Fichier trop volumineux : maximum 5 Mo' });
      return;
    }

    setPreviewUrl(URL.createObjectURL(file));
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('bucket', 'signalements');
      const res = await apiRequest('/api/images/upload', {
        method: 'POST',
        token,
        body: form,
        isFormData: true
      });
      setUploadedKey(res.objectKey);
    } catch (err) {
      setErrorBanner({ status: err.status || 400, message: err.message });
      setUploadedKey('');
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorBanner(null);
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const res = await apiRequest('/api/signalements', {
        method: 'POST',
        token,
        body: {
          titre,
          categorie,
          quantite: Number(quantite),
          prix_souhaite: Number(prixSouhaite),
          region,
          latitude: Number(latitude),
          longitude: Number(longitude),
          image_keys: uploadedKey ? [uploadedKey] : []
        }
      });
      setSignalements((prev) => [res.signalement, ...prev]);
      setTitre('');
      setUploadedKey('');
      setPreviewUrl('');
      setSuccessMsg('Signalement enregistré au statut SIGNALE.');
    } catch (err) {
      setErrorBanner({ status: err.status || 400, message: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) {
    return (
      <div className="card" style={{ maxWidth: '580px', margin: '1rem auto' }}>
        <div className="alert-banner alert-401" style={{ marginBottom: 0 }}>
          <Lock size={20} aria-hidden="true" />
          <div>
            <strong>Authentification requise (401)</strong>
            <p style={{ margin: '0.25rem 0 0.85rem' }}>
              Connectez-vous en tant qu&apos;agriculteur pour créer et suivre vos signalements de récolte.
            </p>
            <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
              Se connecter
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section aria-labelledby="sig-heading" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 id="sig-heading" className="page-title">Mes Signalements de Récolte</h1>
          <p className="page-subtitle">
            Déclarez un nouveau lot disponible sur parcelle et suivez sa progression jusqu&apos;à la mise en vente.
          </p>
        </div>
        <span
          className="badge"
          style={{
            backgroundColor: 'var(--success-container)',
            color: 'var(--on-success-container)',
            padding: '0.4rem 0.85rem'
          }}
        >
          <Satellite size={14} aria-hidden="true" />
          <span>GPS Précis • {region || 'Sénégal'}</span>
        </span>
      </header>

      {errorBanner && (
        <div
          role="alert"
          className={`alert-banner alert-${errorBanner.status === 403 ? '403' : '400'}`}
          style={{ marginBottom: 0 }}
        >
          {errorBanner.status === 403 ? <ShieldOff size={20} aria-hidden="true" /> : <AlertCircle size={20} aria-hidden="true" />}
          <div>
            <strong>Erreur {errorBanner.status}</strong> : {errorBanner.message}
          </div>
        </div>
      )}

      {successMsg && (
        <div role="status" className="alert-banner alert-success" style={{ marginBottom: 0 }}>
          <CheckCircle2 size={20} aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="bento-grid">
        <form className="card bento-7" onSubmit={handleSubmit}>
          <h2 style={{ marginTop: 0, fontSize: '1.3rem' }}>Nouveau signalement terrain</h2>

          <div className="field">
            <label htmlFor="sig-titre">Produit / Titre</label>
            <input
              id="sig-titre"
              required
              value={titre}
              onChange={(e) => setTitre(e.target.value)}
              placeholder="Mangues Kent"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
            <div className="field">
              <label htmlFor="sig-cat">Catégorie</label>
              <select id="sig-cat" value={categorie} onChange={(e) => setCategorie(e.target.value)}>
                <option value="FRUITS">FRUITS</option>
                <option value="LEGUMES">LEGUMES</option>
                <option value="CEREALES">CEREALES</option>
                <option value="TUBERCULES">TUBERCULES</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="sig-region">Région</label>
              <input id="sig-region" required value={region} onChange={(e) => setRegion(e.target.value)} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
            <div className="field">
              <label htmlFor="sig-qte">Quantité estimée (kg)</label>
              <input
                id="sig-qte"
                type="number"
                min="1"
                step="0.1"
                required
                value={quantite}
                onChange={(e) => setQuantite(e.target.value)}
                className="tabular-nums"
              />
            </div>
            <div className="field">
              <label htmlFor="sig-prix">Prix souhaité (FCFA/kg)</label>
              <input
                id="sig-prix"
                type="number"
                min="0"
                step="1"
                required
                value={prixSouhaite}
                onChange={(e) => setPrixSouhaite(e.target.value)}
                className="tabular-nums"
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
            <div className="field">
              <label htmlFor="sig-lat">Latitude</label>
              <input
                id="sig-lat"
                type="number"
                step="any"
                min="-90"
                max="90"
                required
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="mono"
              />
            </div>
            <div className="field">
              <label htmlFor="sig-lon">Longitude</label>
              <input
                id="sig-lon"
                type="number"
                step="any"
                min="-180"
                max="180"
                required
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="mono"
              />
            </div>
          </div>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleGeolocate}
            style={{ marginBottom: '1rem', width: '100%' }}
          >
            <MapPin size={16} aria-hidden="true" />
            <span>Utiliser ma position GPS</span>
          </button>

          <div className="field">
            <label htmlFor="sig-photo">Photo récolte (JPEG/PNG/WEBP, max 5 Mo)</label>
            <input
              id="sig-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
            />
            {uploading && <small>Envoi sécurisé vers MinIO...</small>}
            {uploadedKey && (
              <small className="mono" style={{ color: 'var(--success)' }}>
                Image stockée : {uploadedKey}
              </small>
            )}
            <div style={{ marginTop: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <img
                src={previewUrl || '/images/signalement_parcel_photo.jpg'}
                alt={previewUrl ? 'Aperçu récolte' : 'Exemple de photo de parcelle'}
                style={{
                  width: '120px',
                  height: '80px',
                  borderRadius: 'var(--radius-md)',
                  objectFit: 'cover',
                  border: '1px solid var(--outline-variant)'
                }}
              />
              <span style={{ fontSize: '0.82rem', color: 'var(--on-surface-variant)' }}>
                {previewUrl
                  ? 'Aperçu de votre lot prêt pour inspection.'
                  : 'Ajoutez une photo claire du lot sur parcelle pour accélérer la collecte.'}
              </span>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={submitting || uploading}
          >
            <Upload size={16} aria-hidden="true" />
            <span>{submitting ? 'Enregistrement...' : 'Soumettre le signalement'}</span>
          </button>
        </form>

        <div className="card bento-5">
          <h2 style={{ marginTop: 0, fontSize: '1.3rem' }}>Mes signalements (Isolation ABAC)</h2>
          {loadingList ? (
            <p style={{ color: 'var(--on-surface-variant)' }}>Chargement...</p>
          ) : signalements.length === 0 ? (
            <p style={{ color: 'var(--on-surface-variant)' }}>
              Aucun signalement enregistré pour votre compte.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {signalements.map((sig) => {
                const stepIdx = STEPS.indexOf(sig.statut);
                return (
                  <article
                    key={sig.id}
                    className="bento-card"
                    style={{ padding: '1rem', backgroundColor: 'var(--surface-container-low)' }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.5rem',
                        flexWrap: 'wrap'
                      }}
                    >
                      <strong style={{ fontSize: '1.02rem' }}>{sig.titre}</strong>
                      <StatusBadge status={sig.statut} />
                    </div>
                    <div style={{ fontSize: '0.88rem', color: 'var(--on-surface-variant)', marginTop: '0.4rem' }}>
                      <span className="tabular-nums">
                        {sig.quantite_estimee} {sig.unite || 'kg'}
                      </span>{' '}
                      •{' '}
                      <span className="tabular-nums">{sig.prix_souhaite} FCFA</span> • {sig.region}
                    </div>
                    <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--on-surface-variant)', marginTop: '0.25rem' }}>
                      GPS: {sig.latitude}, {sig.longitude}
                    </div>

                    {sig.statut === 'REJETE' ? (
                      <div className="alert-banner alert-400" style={{ marginTop: '0.7rem', marginBottom: 0 }}>
                        <span>Motif de rejet : {sig.motif_rejet || 'Non précisé'}</span>
                      </div>
                    ) : (
                      <div className="stepper" aria-label="Progression du signalement">
                        {STEPS.map((st, idx) => (
                          <div key={st} className={`step ${stepIdx >= idx ? 'done' : ''}`}>
                            {st.replace('_', ' ')}
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
