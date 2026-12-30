import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  Sprout,
  Truck,
  User
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiRequest } from '../services/apiClient.js';
import { useToast } from '../components/ToastProvider.jsx';
import { AmbientVideoBg } from '../components/AmbientVideoBg.jsx';
import { MultiStepWizard } from '../components/MultiStepWizard.jsx';
import { SENEGAL_ZONES } from '../utils/senegalRegions.js';
import { humanizeError } from '../utils/humanizeError.js';

const REGISTER_STEPS = [
  { id: 'identite', title: 'Identité & Région' },
  { id: 'securite', title: 'Sécurité & Accès' }
];

function RoleIcon({ role }) {
  if (role === 'ADMIN') return <ShieldCheck size={16} aria-hidden="true" />;
  if (role === 'AGENT_TERRAIN') return <Truck size={16} aria-hidden="true" />;
  if (role === 'CLIENT') return <ShoppingBag size={16} aria-hidden="true" />;
  return <Sprout size={16} aria-hidden="true" />;
}

const FALLBACK_DEMO_ACCOUNTS = [
  { role: 'CLIENT', label: 'Client', email: 'client@projetagricole.sn' },
  { role: 'AGRICULTEUR', label: 'Agriculteur', email: 'aminata@ferme.sn' },
  { role: 'AGENT_TERRAIN', label: 'Agent terrain', email: 'agent@projetagricole.sn' },
  { role: 'ADMIN', label: 'Admin', email: 'admin@projetagricole.sn' }
];

export function LoginRegisterPage({ onSuccess, onBack }) {
  const { login, register, loginPhone, registerPhone, enableDemoSeed, demoAccounts, demoPassword } = useAuth();
  const toast = useToast();

  const [mode, setMode] = useState('login');
  const [authChannel, setAuthChannel] = useState('email'); // 'email' | 'phone'
  const [regStep, setRegStep] = useState(0);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [telephone, setTelephone] = useState('');
  const [pin, setPin] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [requestingOtp, setRequestingOtp] = useState(false);
  const [selectedDemoRole, setSelectedDemoRole] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [nom, setNom] = useState('');
  const [region, setRegion] = useState('Thiès');
  const [role, setRole] = useState('CLIENT');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [formErrorStatus, setFormErrorStatus] = useState(null);

  function handlePrefillDemo(account) {
    setMode('login');
    setAuthChannel('email');
    setEmail(account.email);
    setPassword(demoPassword || '');
    setSelectedDemoRole(account.role);
    setFieldErrors({});
    setFormError('');
    setFormErrorStatus(null);
  }

  const displayedDemoAccounts = demoAccounts.length > 0 ? demoAccounts : FALLBACK_DEMO_ACCOUNTS;

  function clearFieldError(field) {
    setFormError('');
    setFormErrorStatus(null);
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    setFormError('');
    setFormErrorStatus(null);
    if (authChannel === 'phone') {
      if (!telephone.trim() || pin.trim().length < 4) {
        setFormError('Renseignez un numéro (+221) et un code PIN (4 à 6 chiffres).');
        toast.warning('Renseignez votre téléphone et votre PIN.');
        return;
      }
      setSubmitting(true);
      try {
        const loggedUser = await loginPhone(telephone.trim(), pin.trim());
        toast.success(`Bonjour ${loggedUser.nom}.`, { title: 'Connecté' });
        onSuccess?.(loggedUser);
      } catch (err) {
        const info = humanizeError(err, 'auth');
        setFormError(info.message);
        setFormErrorStatus(err?.status ?? null);
        toast.apiError(err, 'auth');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const errs = {};
    if (!email.trim() || !email.includes('@')) errs.email = 'Adresse email invalide.';
    if (password.length < 8) errs.password = '8 caractères minimum.';
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setFormError('Vérifiez les champs indiqués.');
      toast.warning('Vérifiez les champs indiqués.');
      return;
    }

    setSubmitting(true);
    try {
      const loggedUser = await login(email.trim(), password);
      toast.success(`Bonjour ${loggedUser.nom}.`, { title: 'Connecté' });
      onSuccess?.(loggedUser);
    } catch (err) {
      const info = humanizeError(err, 'auth');
      setFormError(info.message);
      setFormErrorStatus(err?.status ?? null);
      toast.apiError(err, 'auth');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRequestOtp() {
    setFormError('');
    setFormErrorStatus(null);
    if (!telephone.trim()) {
      setFormError('Renseignez votre numéro sénégalais (+221).');
      return;
    }
    setRequestingOtp(true);
    try {
      await apiRequest('/api/auth/otp/request', {
        method: 'POST',
        body: { telephone: telephone.trim(), purpose: 'REGISTER' }
      });
      setOtpSent(true);
      toast.success('Si ce numéro est valide, un code de vérification a été envoyé.');
    } catch (err) {
      const info = humanizeError(err, 'auth');
      setFormError(info.message);
      toast.apiError(err, 'auth');
    } finally {
      setRequestingOtp(false);
    }
  }

  function handleRegisterNext() {
    if (regStep === 0) {
      if (nom.trim().length < 2) {
        setFieldErrors({ nom: 'Indiquez votre nom complet.' });
        setFormError('Renseignez votre nom pour continuer.');
        toast.warning('Renseignez votre nom pour continuer.');
        return;
      }
      setFieldErrors({});
      setFormError('');
      setFormErrorStatus(null);
      setRegStep(1);
    }
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    setFormError('');
    setFormErrorStatus(null);
    if (authChannel === 'phone') {
      if (!telephone.trim() || pin.trim().length < 4 || otpCode.trim().length !== 6) {
        setFormError('Renseignez le téléphone (+221), le code OTP (6 chiffres) et un PIN (4 à 6 chiffres).');
        return;
      }
      setSubmitting(true);
      try {
        const createdUser = await registerPhone({
          telephone: telephone.trim(),
          pin: pin.trim(),
          otp_code: otpCode.trim(),
          nom: nom.trim(),
          region,
          role
        });
        toast.success(`Bienvenue ${createdUser.nom}.`, { title: 'Compte créé' });
        onSuccess?.(createdUser);
      } catch (err) {
        const info = humanizeError(err, 'auth');
        setFormError(info.message);
        setFormErrorStatus(err?.status ?? null);
        toast.apiError(err, 'auth');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const errs = {};
    if (!email.trim() || !email.includes('@')) errs.email = 'Adresse email invalide.';
    if (password.length < 8) errs.password = '8 caractères minimum.';
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setFormError('Complétez vos identifiants.');
      toast.warning('Complétez vos identifiants.');
      return;
    }

    setSubmitting(true);
    try {
      const createdUser = await register({ email: email.trim(), password, nom: nom.trim(), region, role });
      toast.success(`Bienvenue ${createdUser.nom}.`, { title: 'Compte créé' });
      onSuccess?.(createdUser);
    } catch (err) {
      const info = humanizeError(err, 'auth');
      setFormError(info.message);
      setFormErrorStatus(err?.status ?? null);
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
              <span>Accueil</span>
            </button>
          )}
        </div>

        <div style={{ position: 'relative', zIndex: 10, maxWidth: '30rem', marginTop: '2rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <h1 className="font-headline" style={{ margin: 0, fontSize: 'clamp(1.75rem, 2.8vw, 2.35rem)', color: '#FFFFFF', lineHeight: 1.18 }}>
            Votre espace agricole, simple et direct.
          </h1>
          <p style={{ margin: 0, fontSize: '0.96rem', color: '#F0F7F4' }}>
            Récoltes, météo en direct et assistant IA en Wolof.
          </p>
        </div>
      </AmbientVideoBg>

      <section
        className="auth-split-right"
        aria-labelledby="auth-title"
        style={{
          position: 'relative',
          overflow: 'hidden',
          backgroundImage:
            'radial-gradient(circle at 18% 12%, rgba(16,185,129,0.09), transparent 42%), radial-gradient(circle at 85% 88%, rgba(15,107,70,0.07), transparent 40%), linear-gradient(rgba(15,107,70,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(15,107,70,0.03) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 100% 100%, 28px 28px, 28px 28px'
        }}
      >
        <div
          className="card auth-card"
          style={{
            position: 'relative',
            overflow: 'hidden',
            width: '100%',
            maxWidth: '490px',
            display: 'flex',
            flexDirection: 'column',
            gap: '1.2rem',
            boxShadow: '0 18px 42px rgba(14, 23, 20, 0.08)'
          }}
        >
          {/* Décoration SVG botanique discrète en coin */}
          <svg
            width="130"
            height="130"
            viewBox="0 0 120 120"
            fill="none"
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: '-24px',
              right: '-24px',
              opacity: 0.07,
              pointerEvents: 'none',
              color: 'var(--primary)'
            }}
          >
            <path d="M18 102C20 52 54 18 104 18C104 68 70 102 18 102Z" stroke="currentColor" strokeWidth="3" />
            <path d="M20 100C44 74 72 46 100 20" stroke="currentColor" strokeWidth="2" />
            <circle cx="88" cy="34" r="24" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 4" />
          </svg>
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
                setFormError('');
                setFormErrorStatus(null);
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
                setFormError('');
                setFormErrorStatus(null);
              }}
            >
              Inscription
            </button>
          </div>

          {formError && (
            <div
              className="alert-banner alert-error"
              role="alert"
              style={{ marginBottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem' }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                <AlertCircle size={16} aria-hidden="true" />
                <span>{formError}</span>
              </span>
              {mode === 'register' && formErrorStatus === 409 && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: '34px', padding: '0.25rem 0.7rem', fontSize: '0.8rem' }}
                  onClick={() => {
                    setMode('login');
                    setRegStep(0);
                    setFormError('');
                    setFormErrorStatus(null);
                  }}
                >
                  Se connecter
                </button>
              )}
            </div>
          )}

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="auth-channel-select">Méthode d’authentification</label>
            <select
              id="auth-channel-select"
              className="input"
              value={authChannel}
              onChange={(e) => {
                setAuthChannel(e.target.value);
                setFieldErrors({});
                setFormError('');
                setFormErrorStatus(null);
              }}
            >
              <option value="email">Email</option>
              <option value="phone">Téléphone (+221)</option>
            </select>
          </div>

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} noValidate>
              {authChannel === 'phone' ? (
                <>
                  <div className="field">
                    <label htmlFor="auth-tel">Téléphone (+221)</label>
                    <input
                      id="auth-tel"
                      type="tel"
                      className="input mono"
                      required
                      value={telephone}
                      onChange={(e) => {
                        setTelephone(e.target.value);
                        setFormError('');
                      }}
                      placeholder="+221 77 123 45 67"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="auth-pin">Code PIN (4 à 6 chiffres)</label>
                    <input
                      id="auth-pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      className="input mono"
                      required
                      value={pin}
                      onChange={(e) => {
                        setPin(e.target.value.replace(/\D/g, ''));
                        setFormError('');
                      }}
                      placeholder="••••"
                    />
                  </div>
                </>
              ) : (
                <>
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
                </>
              )}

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

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="reg-role">Type de compte</label>
                    <select
                      id="reg-role"
                      className="input"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                    >
                      <option value="CLIENT">Client (acheter sur la boutique)</option>
                      <option value="AGRICULTEUR">Agriculteur (mettre en vente ses récoltes)</option>
                    </select>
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
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--on-surface-variant)', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span>{nom}</span>
                    <span>{role === 'CLIENT' ? 'Client' : 'Agriculteur'} • {region}</span>
                  </div>

                  {authChannel === 'phone' ? (
                    <>
                      <div className="field" style={{ marginBottom: 0 }}>
                        <label htmlFor="reg-tel">Téléphone (+221)</label>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <input
                            id="reg-tel"
                            type="tel"
                            className="input mono"
                            required
                            value={telephone}
                            onChange={(e) => setTelephone(e.target.value)}
                            placeholder="+221 77 123 45 67"
                          />
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={requestingOtp}
                            onClick={handleRequestOtp}
                            style={{ flexShrink: 0 }}
                          >
                            {requestingOtp ? 'Envoi...' : otpSent ? 'Renvoyer' : 'Recevoir OTP'}
                          </button>
                        </div>
                      </div>

                      <div className="field" style={{ marginBottom: 0 }}>
                        <label htmlFor="reg-otp">Code OTP (6 chiffres)</label>
                        <input
                          id="reg-otp"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          className="input mono"
                          required
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                          placeholder="000000"
                        />
                      </div>

                      <div className="field" style={{ marginBottom: 0 }}>
                        <label htmlFor="reg-pin">Code PIN (4 à 6 chiffres)</label>
                        <input
                          id="reg-pin"
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          className="input mono"
                          required
                          value={pin}
                          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                          placeholder="••••"
                        />
                      </div>
                    </>
                  ) : (
                    <>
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
                    </>
                  )}
                </div>
              )}
            </MultiStepWizard>
          )}

          {displayedDemoAccounts.length > 0 && (
            <div
              style={{
                borderTop: '1px solid var(--outline-variant)',
                paddingTop: '1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.6rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: 700, color: 'var(--on-surface-variant)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                <span>Comptes de test</span>
                <span className="mono" style={{ color: 'var(--primary)' }}>Préremplir</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: '0.5rem' }}>
                {displayedDemoAccounts.map((acc) => {
                  const isActive = selectedDemoRole === acc.role && email === acc.email;
                  return (
                    <button
                      key={acc.role}
                      type="button"
                      onClick={() => handlePrefillDemo(acc)}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.3rem',
                        minHeight: '56px',
                        padding: '0.65rem 0.45rem',
                        borderRadius: '12px',
                        border: isActive ? '1.5px solid var(--primary)' : '1px solid var(--outline-variant)',
                        background: isActive ? 'var(--emerald-soft)' : 'var(--surface-container-low)',
                        color: isActive ? 'var(--primary)' : 'var(--on-surface)',
                        cursor: 'pointer',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        transition: 'transform 150ms ease, border-color 150ms ease, background 150ms ease'
                      }}
                    >
                      <RoleIcon role={acc.role} />
                      <span>{acc.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
