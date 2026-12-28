import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  Sprout,
  User
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { AmbientVideoBg } from '../components/AmbientVideoBg.jsx';
import { MultiStepWizard } from '../components/MultiStepWizard.jsx';
import { SENEGAL_ZONES } from '../utils/senegalRegions.js';

const REGISTER_STEPS = [
  { id: 'identite', title: 'Identité & Région' },
  { id: 'securite', title: 'Sécurité & Accès' }
];

export function LoginRegisterPage({ onSuccess, onBack }) {
  const { login, register, enableDemoSeed } = useAuth();
  const toast = useToast();

  const [mode, setMode] = useState('login');
  const [regStep, setRegStep] = useState(0);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [nom, setNom] = useState('');
  const [region, setRegion] = useState('Thiès');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  function clearFieldError(field) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    const errs = {};
    if (!email.trim() || !email.includes('@')) errs.email = 'Adresse email invalide.';
    if (password.length < 8) errs.password = '8 caractères minimum.';
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      toast.warning('Vérifiez les champs indiqués.');
      return;
    }

    setSubmitting(true);
    try {
      const loggedUser = await login(email.trim(), password);
      toast.success(`Bonjour ${loggedUser.nom}.`, { title: 'Connecté' });
      onSuccess?.();
    } catch (err) {
      toast.apiError(err, 'auth');
    } finally {
      setSubmitting(false);
    }
  }

  function handleRegisterNext() {
    if (regStep === 0) {
      if (nom.trim().length < 2) {
        setFieldErrors({ nom: 'Indiquez votre nom complet.' });
        toast.warning('Renseignez votre nom pour continuer.');
        return;
      }
      setFieldErrors({});
      setRegStep(1);
    }
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    const errs = {};
    if (!email.trim() || !email.includes('@')) errs.email = 'Adresse email invalide.';
    if (password.length < 8) errs.password = '8 caractères minimum.';
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      toast.warning('Complétez vos identifiants.');
      return;
    }

    setSubmitting(true);
    try {
      const createdUser = await register({ email: email.trim(), password, nom: nom.trim(), region });
      toast.success(`Bienvenue ${createdUser.nom}.`, { title: 'Compte créé' });
      onSuccess?.();
    } catch (err) {
      if (err.status === 409) {
        toast.apiError(err, 'auth', {
          action: {
            label: 'Se connecter',
            onClick: () => {
              setMode('login');
              setRegStep(0);
            }
          }
        });
      } else {
        toast.apiError(err, 'auth');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const pwdStrength = password.length >= 12 ? 3 : password.length >= 8 ? 2 : password.length >= 4 ? 1 : 0;

  return (
    <div className="auth-split">
      <AmbientVideoBg
        poster="/images/auth_farm_sunrise.jpg"
        videoSrc="/videos/farm-sunrise.mp4"
        alt="Cultures agricoles au lever du jour"
        variant="vertical"
        className="auth-split-left"
      >
        <div style={{ position: 'relative', zIndex: 10 }}>
          {onBack && (
            <button type="button" className="glass-pill" style={{ cursor: 'pointer', minHeight: '36px' }} onClick={onBack}>
              <ArrowLeft size={14} aria-hidden="true" />
              <span>Boutique</span>
            </button>
          )}
        </div>

        <div style={{ position: 'relative', zIndex: 10, maxWidth: '30rem', marginTop: '2rem' }}>
          <h1 className="font-headline" style={{ margin: 0, fontSize: 'clamp(1.75rem, 2.8vw, 2.35rem)', color: '#FFFFFF', lineHeight: 1.18 }}>
            Votre espace agricole, simple et direct.
          </h1>
          <p style={{ margin: '0.75rem 0 0', fontSize: '0.96rem', color: 'rgba(246, 248, 247, 0.8)' }}>
            Récoltes, météo en direct et assistant IA en Wolof.
          </p>
        </div>
      </AmbientVideoBg>

      <section className="auth-split-right" aria-labelledby="auth-title">
        <div className="card" style={{ width: '100%', maxWidth: '480px', padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
            <span className="brand-mark">
              <Sprout size={19} aria-hidden="true" />
            </span>
            <h2 id="auth-title" style={{ margin: 0, fontSize: '1.35rem' }}>
              {mode === 'login' ? 'Connexion' : 'Créer un compte'}
            </h2>
          </div>

          <div role="tablist" className="tablist-pill" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', width: '100%' }}>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`tab-pill ${mode === 'login' ? 'active' : ''}`}
              style={{ justifyContent: 'center' }}
              onClick={() => {
                setMode('login');
                setFieldErrors({});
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
                setRegStep(0);
                setFieldErrors({});
              }}
            >
              Inscription
            </button>
          </div>

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} noValidate>
              <div className="field">
                <label htmlFor="auth-email">Email</label>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <Mail size={15} style={{ position: 'absolute', left: '0.9rem', color: 'var(--on-surface-variant)', pointerEvents: 'none' }} />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    className={fieldErrors.email ? 'input-invalid' : ''}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearFieldError('email');
                    }}
                    placeholder="aminata@ferme.sn"
                    style={{ paddingLeft: '2.45rem' }}
                  />
                </div>
                {fieldErrors.email && <span className="field-hint-error">{fieldErrors.email}</span>}
              </div>

              <div className="field">
                <label htmlFor="auth-password">Mot de passe</label>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <Lock size={15} style={{ position: 'absolute', left: '0.9rem', color: 'var(--on-surface-variant)', pointerEvents: 'none' }} />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    className={fieldErrors.password ? 'input-invalid' : ''}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearFieldError('password');
                    }}
                    placeholder="••••••••"
                    style={{ paddingLeft: '2.45rem', paddingRight: '2.6rem' }}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Masquer' : 'Afficher'}
                    onClick={() => setShowPassword((s) => !s)}
                    style={{
                      position: 'absolute',
                      right: '0.35rem',
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--on-surface-variant)',
                      cursor: 'pointer',
                      minHeight: '34px',
                      minWidth: '34px'
                    }}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {fieldErrors.password && <span className="field-hint-error">{fieldErrors.password}</span>}
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
                {submitting ? 'Connexion...' : 'Se connecter'}
              </button>
            </form>
          ) : (
            <MultiStepWizard
              steps={REGISTER_STEPS}
              currentStep={regStep}
              onStepChange={(idx) => setRegStep(idx)}
              onNext={handleRegisterNext}
              onPrev={() => setRegStep((s) => Math.max(0, s - 1))}
              onSubmit={handleRegisterSubmit}
              submitting={submitting}
              submitLabel="Créer le compte"
            >
              {regStep === 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="reg-nom">Nom complet</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <User size={15} style={{ position: 'absolute', left: '0.9rem', color: 'var(--on-surface-variant)', pointerEvents: 'none' }} />
                      <input
                        id="reg-nom"
                        type="text"
                        required
                        value={nom}
                        className={fieldErrors.nom ? 'input-invalid' : ''}
                        onChange={(e) => {
                          setNom(e.target.value);
                          clearFieldError('nom');
                        }}
                        placeholder="Aminata Diop"
                        style={{ paddingLeft: '2.45rem' }}
                      />
                    </div>
                    {fieldErrors.nom && <span className="field-hint-error">{fieldErrors.nom}</span>}
                  </div>

                  <div>
                    <label className="field-label" style={{ display: 'block', marginBottom: '0.45rem' }}>
                      Région
                    </label>
                    <div className="choice-grid">
                      {SENEGAL_ZONES.map((z) => {
                        const selected = region === z.region;
                        return (
                          <button
                            key={z.region}
                            type="button"
                            className={`choice-card ${selected ? 'selected' : ''}`}
                            onClick={() => setRegion(z.region)}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                              <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>{z.region}</span>
                              {selected ? <CheckCircle2 size={14} color="var(--primary)" /> : <MapPin size={13} color="var(--outline)" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {regStep === 1 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--on-surface-variant)' }}>
                    <span>{nom}</span>
                    <span className="mono">{region}</span>
                  </div>

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="reg-email">Email</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <Mail size={15} style={{ position: 'absolute', left: '0.9rem', color: 'var(--on-surface-variant)', pointerEvents: 'none' }} />
                      <input
                        id="reg-email"
                        type="email"
                        required
                        value={email}
                        className={fieldErrors.email ? 'input-invalid' : ''}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          clearFieldError('email');
                        }}
                        placeholder="aminata@ferme.sn"
                        style={{ paddingLeft: '2.45rem' }}
                      />
                    </div>
                    {fieldErrors.email && <span className="field-hint-error">{fieldErrors.email}</span>}
                  </div>

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="reg-password">Mot de passe (8+ caractères)</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <ShieldCheck size={15} style={{ position: 'absolute', left: '0.9rem', color: 'var(--on-surface-variant)', pointerEvents: 'none' }} />
                      <input
                        id="reg-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={password}
                        className={fieldErrors.password ? 'input-invalid' : ''}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          clearFieldError('password');
                        }}
                        placeholder="••••••••"
                        style={{ paddingLeft: '2.45rem', paddingRight: '2.6rem' }}
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Masquer' : 'Afficher'}
                        onClick={() => setShowPassword((s) => !s)}
                        style={{
                          position: 'absolute',
                          right: '0.35rem',
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--on-surface-variant)',
                          cursor: 'pointer',
                          minHeight: '34px',
                          minWidth: '34px'
                        }}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.3rem', marginTop: '0.35rem' }}>
                      {[1, 2, 3].map((lvl) => (
                        <div
                          key={lvl}
                          style={{
                            height: 4,
                            borderRadius: 9999,
                            background: pwdStrength >= lvl ? 'var(--primary)' : 'var(--surface-container-high)'
                          }}
                        />
                      ))}
                    </div>
                    {fieldErrors.password && <span className="field-hint-error">{fieldErrors.password}</span>}
                  </div>
                </div>
              )}
            </MultiStepWizard>
          )}

          {enableDemoSeed && (
            <div className="alert-banner alert-info" style={{ margin: 0, fontSize: '0.8rem' }}>
              <span>
                Démo : <span className="mono">aminata@ferme.sn</span> / <span className="mono">agent@projetagricole.sn</span>
              </span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
