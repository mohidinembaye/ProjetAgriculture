import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Apple,
  Camera,
  Carrot,
  CheckCircle2,
  Lock,
  MapPin,
  Pencil,
  ShieldOff,
  Sprout,
  Wheat,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiRequest } from '../services/apiClient.js';
import { useToast } from '../components/ToastProvider.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { SmartImage } from '../components/SmartImage.jsx';
import { getSignalementPrimaryImage } from '../utils/media.js';
import { SENEGAL_ZONES } from '../utils/senegalRegions.js';
import { humanizeError } from '../utils/humanizeError.js';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

const CATEGORIES = [
  { value: 'FRUITS', label: 'Fruits', icon: Apple },
  { value: 'LEGUMES', label: 'Légumes', icon: Carrot },
  { value: 'CEREALES', label: 'Céréales', icon: Wheat },
  { value: 'TUBERCULES', label: 'Tubercules', icon: Sprout }
];

const STATUS_FILTER_PILLS = [
  { value: '', label: 'Tous' },
  { value: 'SIGNALE', label: 'En attente' },
  { value: 'ASSIGNE', label: 'Assignés' },
  { value: 'COLLECTE_STOCKEE', label: 'Collectés' },
  { value: 'EN_VENTE', label: 'En vente' },
  { value: 'REJETE', label: 'Rejetés' }
];

const PAIEMENT_AGRI_LABELS = {
  A_DECAISSER: 'À décaisser',
  DECAISSE: 'Décaissé',
  PAYE: 'Payé'
};

export function SignalementsPage({ onRequireAuth }) {
  const { user, token } = useAuth();
  const toast = useToast();

  const [signalements, setSignalements] = useState([]);
  const [paiementsAgri, setPaiementsAgri] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');

  const initialZone =
    SENEGAL_ZONES.find((z) => z.region === user?.region) ||
    SENEGAL_ZONES.find((z) => z.region === 'Thiès') ||
    SENEGAL_ZONES[0];

  const [titre, setTitre] = useState('');
  const [categorie, setCategorie] = useState('FRUITS');
  const [quantite, setQuantite] = useState('120');
  const [prixSouhaite, setPrixSouhaite] = useState('550');
  const [region, setRegion] = useState(initialZone.region);
  const [latitude, setLatitude] = useState(String(initialZone.latitude));
  const [longitude, setLongitude] = useState(String(initialZone.longitude));
  const [uploadedKey, setUploadedKey] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [editingSig, setEditingSig] = useState(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function loadSignalements() {
    if (!token) return;
    setLoadingList(true);
    try {
      const [data, payData] = await Promise.all([
        apiRequest('/api/signalements', { token }),
        user?.role === 'AGRICULTEUR'
          ? apiRequest('/api/paiements-agriculteurs/mes-paiements', { token }).catch(() => ({ paiements: [] }))
          : Promise.resolve({ paiements: [] })
      ]);
      setSignalements(data.signalements || []);
      setPaiementsAgri(payData.paiements || []);
    } catch (err) {
      toast.apiError(err);
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    loadSignalements();
  }, [token]);

  useEffect(() => {
    if (!createOpen && !editingSig) return;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (editingSig && !editSaving) setEditingSig(null);
      else if (createOpen && !submitting) setCreateOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [createOpen, editingSig, editSaving, submitting]);

  function handleGeolocate() {
    if (!navigator.geolocation) {
      toast.info('Sélectionnez votre région ci-dessous.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(5));
        setLongitude(pos.coords.longitude.toFixed(5));
        toast.success('Position GPS capturée.');
      },
      () => toast.info('Sélectionnez votre région ci-dessous.')
    );
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setUploadError('Format accepté : JPEG, PNG ou WEBP.');
      toast.warning('Format accepté : JPEG, PNG ou WEBP.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setUploadError('Taille maximale : 5 Mo.');
      toast.warning('Taille maximale : 5 Mo.');
      return;
    }

    setUploadError('');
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
      toast.success('Photo enregistrée.');
    } catch (err) {
      setUploadError(humanizeError(err).message);
      toast.apiError(err);
      setUploadedKey('');
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errs = {};
    if (titre.trim().length < 2) errs.titre = 'Indiquez le nom du produit.';
    const q = Number(quantite);
    const p = Number(prixSouhaite);
    if (!Number.isFinite(q) || q <= 0) errs.quantite = 'Quantité positive requise.';
    if (!Number.isFinite(p) || p < 0) errs.prix = 'Prix valide requis.';
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setSubmitError('Vérifiez les champs indiqués ci-dessous.');
      return false;
    }

    setFieldErrors({});
    setSubmitError('');
    setSubmitting(true);
    try {
      const res = await apiRequest('/api/signalements', {
        method: 'POST',
        token,
        body: {
          titre: titre.trim(),
          categorie,
          quantite: q,
          prix_souhaite: p,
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
      setSubmitError('');
      setCreateOpen(false);
      toast.success('Signalement enregistré.', { title: 'Envoyé' });
      return true;
    } catch (err) {
      setSubmitError(humanizeError(err).message);
      toast.apiError(err);
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  const filteredSignalements = useMemo(() => {
    if (!statusFilter) return signalements;
    return signalements.filter((s) => s.statut === statusFilter);
  }, [signalements, statusFilter]);

  if (!user) {
    return (
      <div className="card" style={{ maxWidth: '520px', margin: '1.5rem auto', textAlign: 'center', padding: '2.2rem 1.8rem' }}>
        <span className="brand-mark" style={{ margin: '0 auto 0.9rem', width: 46, height: 46 }}>
          <Lock size={20} />
        </span>
        <h2 style={{ margin: '0 0 0.45rem' }}>Mes récoltes</h2>
        <p style={{ margin: '0 0 1.25rem', color: 'var(--on-surface-variant)' }}>
          Connectez-vous pour déclarer une récolte et suivre sa collecte.
        </p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Se connecter
        </button>
      </div>
    );
  }

  if (user.role !== 'AGRICULTEUR' && user.role !== 'ADMIN') {
    return (
      <div className="alert-banner alert-warning" role="alert" style={{ marginBottom: 0 }}>
        <ShieldOff size={18} aria-hidden="true" />
        <span>Accès réservé aux agriculteurs.</span>
      </div>
    );
  }

  const estimatedRevenue = Math.max(0, Number(quantite || 0) * Number(prixSouhaite || 0));

  return (
    <section aria-labelledby="sig-heading" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 id="sig-heading" className="page-title">Mes récoltes ({signalements.length})</h1>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setFieldErrors({});
            setSubmitError('');
            setCreateOpen(true);
          }}
        >
          <Sprout size={16} aria-hidden="true" />
          <span>Signaler une récolte</span>
        </button>
      </header>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div className="form-field" style={{ maxWidth: '280px' }}>
          <label htmlFor="sig-status-select">Filtrer par état</label>
          <select
            id="sig-status-select"
            className="input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            {STATUS_FILTER_PILLS.map((p) => (
              <option key={p.value || 'ALL'} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        {loadingList ? (
          <p style={{ color: 'var(--on-surface-variant)' }}>Chargement...</p>
        ) : filteredSignalements.length === 0 ? (
          <p style={{ color: 'var(--on-surface-variant)', margin: 0 }}>Aucune récolte déclarée pour cet état.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(290px, 100%), 1fr))', gap: '0.9rem' }}>
            {filteredSignalements.map((sig) => {
              const canEdit = sig.statut === 'SIGNALE' || sig.statut === 'ASSIGNE';
              return (
                <article key={sig.id} className="bento-card" style={{ padding: '0.95rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                    <SmartImage
                      src={getSignalementPrimaryImage(sig)}
                      fallbackSrc="/images/signalement_parcel_photo.jpg"
                      token={token}
                      alt={sig.titre}
                      style={{ width: 64, height: 64, borderRadius: '10px', flexShrink: 0 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ fontSize: '0.96rem', display: 'block' }}>{sig.titre}</strong>
                      <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--on-surface-variant)', marginTop: '0.2rem' }}>
                        {sig.quantite_estimee} {sig.unite || 'kg'} • {sig.prix_souhaite} FCFA • {sig.region}
                      </div>
                    </div>
                  </div>

                  {/* Un seul état affiché à la fois */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <StatusBadge status={sig.statut} />
                    {canEdit && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: '38px', padding: '0.25rem 0.75rem', fontSize: '0.8rem' }}
                        onClick={() => {
                          setEditError('');
                          setEditingSig({
                            id: sig.id,
                            titre: sig.titre || '',
                            categorie: sig.categorie || 'FRUITS',
                            region: sig.region || 'Thiès',
                            quantite_estimee: String(sig.quantite_estimee ?? ''),
                            prix_souhaite: String(sig.prix_souhaite ?? '')
                          });
                        }}
                      >
                        <Pencil size={13} aria-hidden="true" />
                        <span>Modifier</span>
                      </button>
                    )}
                  </div>

                  {sig.statut === 'REJETE' && sig.motif_rejet && (
                    <div className="alert-banner alert-error" style={{ margin: 0, padding: '0.55rem 0.75rem', fontSize: '0.8rem' }}>
                      <span>{sig.motif_rejet}</span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Pop-up de déclaration d'une récolte */}
      {createOpen && (
        <div
          className="modal-backdrop-center"
          role="dialog"
          aria-modal="true"
          aria-label="Signaler une récolte"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="card surface-enter"
            style={{ width: '100%', maxWidth: '640px', maxHeight: 'calc(100dvh - 2rem)', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Signaler une récolte</h2>
              <button type="button" className="theme-toggle-btn" aria-label="Fermer" onClick={() => setCreateOpen(false)}>
                <X size={16} />
              </button>
            </div>

            {submitError && (
              <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertCircle size={16} aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="sig-titre">Produit</label>
                  <input
                    id="sig-titre"
                    type="text"
                    required
                    value={titre}
                    className={fieldErrors.titre ? 'input-invalid' : ''}
                    onChange={(e) => {
                      setTitre(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, titre: undefined }));
                    }}
                    placeholder="Ex : Mangues Kent"
                  />
                  {fieldErrors.titre && <span className="field-hint-error">{fieldErrors.titre}</span>}
                </div>

                <div>
                  <label className="field-label" style={{ display: 'block', marginBottom: '0.45rem' }}>
                    Catégorie
                  </label>
                  <div className="choice-grid">
                    {CATEGORIES.map((cat) => {
                      const Icon = cat.icon;
                      const selected = categorie === cat.value;
                      return (
                        <button
                          key={cat.value}
                          type="button"
                          className={`choice-card ${selected ? 'selected' : ''}`}
                          onClick={() => setCategorie(cat.value)}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
                              <Icon size={16} color={selected ? 'var(--primary)' : 'var(--on-surface-variant)'} />
                              <span>{cat.label}</span>
                            </span>
                            {selected && <CheckCircle2 size={15} color="var(--primary)" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', borderTop: '1px solid var(--outline-variant)', paddingTop: '0.95rem' }}>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <div className="form-field" style={{ flex: '1 1 220px', marginBottom: 0 }}>
                    <label htmlFor="sig-region">Région</label>
                    <select
                      id="sig-region"
                      className="input"
                      value={region}
                      onChange={(e) => {
                        const selected = e.target.value;
                        setRegion(selected);
                        const zone = SENEGAL_ZONES.find((z) => z.region === selected);
                        if (zone) {
                          setLatitude(String(zone.latitude));
                          setLongitude(String(zone.longitude));
                        }
                      }}
                    >
                      {SENEGAL_ZONES.map((z) => (
                        <option key={z.region} value={z.region}>
                          {z.region}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button type="button" className="btn btn-secondary" onClick={handleGeolocate} style={{ minHeight: '42px' }}>
                    <MapPin size={14} aria-hidden="true" />
                    <span>Ma position</span>
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.85rem' }}>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="sig-qte">Quantité (kg)</label>
                    <input
                      id="sig-qte"
                      type="number"
                      min="1"
                      step="0.5"
                      required
                      value={quantite}
                      className={`tabular-nums ${fieldErrors.quantite ? 'input-invalid' : ''}`}
                      onChange={(e) => {
                        setQuantite(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, quantite: undefined }));
                      }}
                    />
                    {fieldErrors.quantite && <span className="field-hint-error">{fieldErrors.quantite}</span>}
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="sig-prix">Prix souhaité (FCFA/kg)</label>
                    <input
                      id="sig-prix"
                      type="number"
                      min="0"
                      step="10"
                      required
                      value={prixSouhaite}
                      className={`tabular-nums ${fieldErrors.prix ? 'input-invalid' : ''}`}
                      onChange={(e) => {
                        setPrixSouhaite(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, prix: undefined }));
                      }}
                    />
                    {fieldErrors.prix && <span className="field-hint-error">{fieldErrors.prix}</span>}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', borderTop: '1px solid var(--outline-variant)', paddingTop: '0.95rem' }}>
                <label htmlFor="sig-photo" className="upload-dropzone">
                  <Camera size={24} color="var(--primary)" />
                  <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                    {uploading ? 'Envoi de la photo...' : 'Photo optionnelle (JPEG, PNG, WEBP ≤ 5 Mo)'}
                  </div>
                  <input
                    id="sig-photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
                  />
                </label>

                {uploadError && (
                  <div role="alert" style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--error)' }}>
                    {uploadError}
                  </div>
                )}

                {previewUrl && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                    <SmartImage
                      src={previewUrl}
                      fallbackSrc="/images/signalement_parcel_photo.jpg"
                      alt="Aperçu"
                      style={{ width: 120, height: 84, borderRadius: 'var(--radius-md)' }}
                    />
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div style={{ fontSize: '0.84rem', color: 'var(--on-surface-variant)' }}>
                    Estimation : <strong className="mono" style={{ color: 'var(--primary)' }}>{estimatedRevenue.toLocaleString('fr-FR')} FCFA</strong>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button type="button" className="btn btn-secondary" onClick={() => setCreateOpen(false)} disabled={submitting}>
                      Annuler
                    </button>
                    <button type="submit" className="btn btn-primary" disabled={submitting || uploading}>
                      {submitting ? 'Envoi...' : 'Soumettre'}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingSig && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Modifier ma récolte"
          onClick={() => {
            if (!editSaving) setEditingSig(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(14, 23, 20, 0.58)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 950
          }}
        >
          <form
            className="card surface-enter"
            style={{ width: '100%', maxWidth: '460px', maxHeight: 'calc(100dvh - 2rem)', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              setEditError('');
              setEditSaving(true);
              try {
                await apiRequest(`/api/signalements/${editingSig.id}`, {
                  method: 'PATCH',
                  token,
                  body: {
                    titre: editingSig.titre,
                    categorie: editingSig.categorie,
                    region: editingSig.region,
                    quantite_estimee: Number(editingSig.quantite_estimee),
                    prix_souhaite: Number(editingSig.prix_souhaite)
                  }
                });
                toast.success('Récolte mise à jour.');
                setEditingSig(null);
                await loadSignalements();
              } catch (err) {
                setEditError(humanizeError(err).message);
                toast.apiError(err);
              } finally {
                setEditSaving(false);
              }
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Modifier ma récolte</h2>
              <button
                type="button"
                className="theme-toggle-btn"
                aria-label="Fermer"
                onClick={() => setEditingSig(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="form-field">
              <label htmlFor="edit-sig-titre">Titre du lot</label>
              <input
                id="edit-sig-titre"
                className="input"
                type="text"
                required
                value={editingSig.titre}
                onChange={(e) => setEditingSig((prev) => ({ ...prev, titre: e.target.value }))}
              />
            </div>

            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="edit-sig-cat">Catégorie</label>
                <select
                  id="edit-sig-cat"
                  className="input"
                  value={editingSig.categorie}
                  onChange={(e) => setEditingSig((prev) => ({ ...prev, categorie: e.target.value }))}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="edit-sig-region">Région</label>
                <select
                  id="edit-sig-region"
                  className="input"
                  required
                  value={editingSig.region}
                  onChange={(e) => setEditingSig((prev) => ({ ...prev, region: e.target.value }))}
                >
                  {SENEGAL_ZONES.map((z) => (
                    <option key={z.region} value={z.region}>{z.region}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="edit-sig-qty">Quantité estimée</label>
                <input
                  id="edit-sig-qty"
                  className="input mono"
                  type="number"
                  min="1"
                  step="0.1"
                  required
                  value={editingSig.quantite_estimee}
                  onChange={(e) => setEditingSig((prev) => ({ ...prev, quantite_estimee: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label htmlFor="edit-sig-prix">Prix souhaité (FCFA)</label>
                <input
                  id="edit-sig-prix"
                  className="input mono"
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={editingSig.prix_souhaite}
                  onChange={(e) => setEditingSig((prev) => ({ ...prev, prix_souhaite: e.target.value }))}
                />
              </div>
            </div>

            {editError && (
              <div role="alert" style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--error)' }}>
                {editError}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setEditingSig(null)}>
                Annuler
              </button>
              <button type="submit" className="btn btn-primary" disabled={editSaving}>
                {editSaving ? 'Enregistrement...' : 'Enregistrer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {user?.role === 'AGRICULTEUR' && (
        <section className="card" style={{ marginTop: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Mes paiements / reçus ({paiementsAgri.length})</h2>
          </div>
          {paiementsAgri.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--on-surface-variant)', fontSize: '0.88rem' }}>
              Aucun reçu de collecte disponible pour le moment. Un reçu est généré automatiquement dès qu’un agent collecte votre lot.
            </p>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>N° Reçu</th>
                    <th>Quantité</th>
                    <th>Brut</th>
                    <th>Commission</th>
                    <th>Net producteur</th>
                    <th>Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {paiementsAgri.map((pa) => (
                    <tr key={pa.id}>
                      <td className="mono" style={{ fontWeight: 700 }}>{pa.numero_recu}</td>
                      <td className="mono">{pa.quantite_collectee} {pa.unite}</td>
                      <td className="mono">{Number(pa.montant_brut || 0).toLocaleString('fr-FR')} FCFA</td>
                      <td className="mono">{Number(pa.montant_commission || 0).toLocaleString('fr-FR')} FCFA ({pa.taux_commission_pct}%)</td>
                      <td className="mono" style={{ fontWeight: 700, color: 'var(--primary)' }}>
                        {Number(pa.montant_net_producteur || 0).toLocaleString('fr-FR')} FCFA
                      </td>
                      <td>
                        <span className="badge">
                          {PAIEMENT_AGRI_LABELS[pa.statut] || pa.statut}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </section>
  );
}
