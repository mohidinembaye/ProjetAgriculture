import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Lock, Mail, RefreshCw, Sprout } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { AmbientVideoBg } from '../components/AmbientVideoBg.jsx';

export function LoginRegisterPage({ onSuccess, onBack }) {
  const { login, register, enableDemoSeed } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [nom, setNom] = useState('');
  const [region, setRegion] = useState('Thiès');
  const [submitting, setSubmitting] = useState(false);
  const [errorState, setErrorState] = useState(null); // { status, message }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorState(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({ email, password, nom, region });
      }
      if (onSuccess) onSuccess();
    } catch (err) {
      setErrorState({
        status: err.status || 400,
        message: err.message || 'Une erreur est survenue'
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-split">
      {/* Split gauche : Vidéo agricole ambiante + poster animé */}
      <AmbientVideoBg
        poster="/images/auth_farm_sunrise.jpg"
        alt="Agronome sénégalais inspectant les cultures dans les Niayes au lever du jour"
        variant="vertical"
        className="auth-split-left"
      >
        <div
          style={{
            position: 'relative',
            zIndex: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem'
          }}
        >
          {onBack ? (
            <button
              type="button"
              className="glass-pill"
              style={{ cursor: 'pointer', minHeight: '38px' }}
              onClick={onBack}
            >
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Retour à la Boutique</span>
            </button>
          ) : (
            <span />
          )}
          <span className="glass-pill mono">Niayes • En direct</span>
        </div>

        <div
          style={{
            position: 'relative',
            zIndex: 10,
            maxWidth: '32rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.9rem',
            marginTop: '2rem'
          }}
        >
          <span
            className="badge"
            style={{
              alignSelf: 'flex-start',
              backgroundColor: 'var(--accent)',
              color: 'var(--on-accent)'
            }}
          >
            Plateforme Agritech 2026
          </span>
          <h1
            className="font-headline"
            style={{
              margin: 0,
              fontSize: 'clamp(1.75rem, 2.8vw, 2.4rem)',
              lineHeight: 1.2,
              color: 'var(--inverse-on-surface)'
            }}
          >
            Un accès unifié pour producteurs, agents de terrain et acheteurs.
          </h1>
          <p style={{ margin: 0, fontSize: '1rem', color: 'rgba(239, 242, 236, 0.9)' }}>
            Déclarez vos récoltes, suivez les inspections GPS en temps réel et pilotez vos stocks en toute transparence.
          </p>
        </div>
      </AmbientVideoBg>

      {/* Split droit : Carte d'authentification glassmorphique */}
      <section className="auth-split-right" aria-labelledby="auth-title">
        <div
          className="glass-card"
          style={{
            width: '100%',
            maxWidth: '460px',
            padding: '2rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1.15rem',
            border: '1px solid var(--outline-variant)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <span className="brand-mark">
              <Sprout size={20} aria-hidden="true" />
            </span>
            <div>
              <h2 id="auth-title" style={{ margin: 0, fontSize: '1.4rem' }}>
                {mode === 'login' ? 'Connexion à votre espace' : 'Créer un compte Agriculteur'}
              </h2>
              <p style={{ margin: '0.15rem 0 0', fontSize: '0.88rem', color: 'var(--on-surface-variant)' }}>
                Accès sécurisé RBAC/ABAC ProjetAgricole
              </p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Mode d'authentification"
            className="tablist-pill"
            style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', width: '100%' }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`tab-pill ${mode === 'login' ? 'active' : ''}`}
              style={{ justifyContent: 'center' }}
              onClick={() => {
                setMode('login');
                setErrorState(null);
              }}
            >
              Connexion
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`tab-pill ${mode === 'register' ? 'active' : ''}`}
              style={{ justifyContent: 'center' }}
              onClick={() => {
                setMode('register');
                setErrorState(null);
              }}
            >
              Créer un compte
            </button>
          </div>

          {errorState && (
            <div
              role="alert"
              className={`alert-banner ${
                errorState.status === 409 ? 'alert-409' : `alert-${errorState.status === 401 ? '401' : '400'}`
              }`}
              style={{ marginBottom: 0 }}
            >
              {errorState.status === 401 && <Lock size={20} aria-hidden="true" />}
              {errorState.status === 409 && <RefreshCw size={20} aria-hidden="true" />}
              {errorState.status !== 401 && errorState.status !== 409 && <AlertCircle size={20} aria-hidden="true" />}
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700 }}>
                  {errorState.status === 401
                    ? 'Identifiants invalides (401)'
                    : errorState.status === 409
                    ? 'Compte déjà existant (409)'
                    : `Validation requise (${errorState.status})`}
                </div>
                <div style={{ fontSize: '0.9rem' }}>{errorState.message}</div>
                {errorState.status === 409 && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ marginTop: '0.55rem' }}
                    onClick={() => {
                      setMode('login');
                      setErrorState(null);
                    }}
                  >
                    Se connecter avec cet email
                  </button>
                )}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            {mode === 'register' && (
              <>
                <div className="field">
                  <label htmlFor="auth-nom">Nom complet</label>
                  <input
                    id="auth-nom"
                    type="text"
                    required
                    minLength={2}
                    value={nom}
                    onChange={(e) => setNom(e.target.value)}
                    placeholder="Aminata Diop"
                  />
                </div>
                <div className="field">
                  <label htmlFor="auth-region">Région</label>
                  <select id="auth-region" value={region} onChange={(e) => setRegion(e.target.value)}>
                    <option value="Thiès">Thiès</option>
                    <option value="Dakar">Dakar</option>
                    <option value="Louga">Louga</option>
                    <option value="Saint-Louis">Saint-Louis</option>
                    <option value="Kaolack">Kaolack</option>
                    <option value="Ziguinchor">Ziguinchor</option>
                  </select>
                </div>
              </>
            )}

            <div className="field">
              <label htmlFor="auth-email">Adresse email</label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <Mail
                  size={16}
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    left: '0.85rem',
                    color: 'var(--on-surface-variant)',
                    pointerEvents: 'none'
                  }}
                />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="aminata@ferme.sn"
                  style={{ paddingLeft: '2.4rem' }}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="auth-password">Mot de passe (8 caractères minimum)</label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  style={{ paddingRight: '2.75rem' }}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  onClick={() => setShowPassword((s) => !s)}
                  style={{
                    position: 'absolute',
                    right: '0.35rem',
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--on-surface-variant)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: '36px',
                    minWidth: '36px'
                  }}
                >
                  {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
              {submitting ? 'Traitement...' : mode === 'login' ? 'Se connecter' : 'Créer mon compte agriculteur'}
            </button>
          </form>

          {enableDemoSeed && (
            <div className="alert-banner alert-info" style={{ marginTop: 0, marginBottom: 0 }}>
              <div style={{ fontSize: '0.86rem' }}>
                <strong>Mode démo activé</strong> : utilisez les comptes générés par le script de seed local (
                <span className="mono">aminata@ferme.sn</span>, <span className="mono">agent@projetagricole.sn</span>).
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
