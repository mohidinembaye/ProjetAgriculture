import React, { useState } from 'react';
import { AlertCircle, Lock, RefreshCw, Sprout } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function LoginRegisterPage({ onSuccess }) {
  const { login, register, enableDemoSeed } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
    <section aria-labelledby="auth-title" style={{ maxWidth: '480px', margin: '1rem auto' }}>
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1rem' }}>
          <Sprout size={24} color="var(--color-primary)" aria-hidden="true" />
          <h1 id="auth-title" style={{ margin: 0, fontSize: '1.35rem' }}>
            {mode === 'login' ? 'Connexion à ProjetAgricole' : 'Créer un compte Agriculteur'}
          </h1>
        </div>

        <div role="tablist" aria-label="Mode d'authentification" style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`btn ${mode === 'login' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ flex: 1 }}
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
            className={`btn ${mode === 'register' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ flex: 1 }}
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
          >
            {errorState.status === 401 && <Lock size={20} aria-hidden="true" />}
            {errorState.status === 409 && <RefreshCw size={20} aria-hidden="true" />}
            {errorState.status !== 401 && errorState.status !== 409 && <AlertCircle size={20} aria-hidden="true" />}
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700 }}>
                {errorState.status === 401
                  ? 'Identifiants invalides'
                  : errorState.status === 409
                  ? 'Compte déjà existant (409)'
                  : `Validation requise (${errorState.status})`}
              </div>
              <div>{errorState.message}</div>
              {errorState.status === 409 && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ marginTop: '0.5rem' }}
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
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="aminata@ferme.sn"
            />
          </div>

          <div className="field">
            <label htmlFor="auth-password">Mot de passe (8 caractères minimum)</label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Traitement...' : mode === 'login' ? 'Se connecter' : 'Créer mon compte agriculteur'}
          </button>
        </form>

        {enableDemoSeed && (
          <div className="alert-banner alert-info" style={{ marginTop: '1rem', marginBottom: 0 }}>
            <div>
              <strong>Mode démo activé</strong> : utilisez les comptes générés par le script de seed local (`aminata@ferme.sn`, `agent@projetagricole.sn`).
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
