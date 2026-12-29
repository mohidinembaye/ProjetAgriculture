import React, { useEffect, useState } from 'react';
import { Globe, Moon, Save, Settings2, Sun, User, UserCog, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from './ToastProvider.jsx';
import { SENEGAL_ZONES } from '../utils/senegalRegions.js';
import { RoleBadge } from './StatusBadge.jsx';

export function ProfileSettingsModal({ open, onClose }) {
  const { user, updateProfile } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const toast = useToast();

  const [nom, setNom] = useState('');
  const [region, setRegion] = useState('Dakar');
  const [langue, setLangue] = useState(() => localStorage.getItem('pa_lang') || 'fr');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && user) {
      setNom(user.nom || '');
      setRegion(user.region || 'Dakar');
    }
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !user) return null;

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({ nom, region });
      localStorage.setItem('pa_lang', langue);
      toast.success('Profil et réglages enregistrés.');
      onClose?.();
    } catch (err) {
      toast.apiError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop-center"
      role="dialog"
      aria-modal="true"
      aria-label="Profil et réglages"
      onClick={onClose}
    >
      <form
        className="card surface-enter"
        style={{ width: '100%', maxWidth: '460px', maxHeight: 'calc(100dvh - 2rem)', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSave}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
            <span className="brand-mark" style={{ width: 34, height: 34, flexShrink: 0 }}>
              <UserCog size={16} aria-hidden="true" />
            </span>
            <div style={{ minWidth: 0 }}>
              <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Profil &amp; Réglages</h2>
              <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--on-surface-variant)', overflowWrap: 'anywhere' }}>
                {user.email}
              </div>
            </div>
          </div>
          <button type="button" className="theme-toggle-btn" style={{ flexShrink: 0 }} aria-label="Fermer" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.8rem', color: 'var(--on-surface-variant)' }}>Rôle actuel :</span>
          <RoleBadge role={user.role} />
        </div>

        <div className="form-field">
          <label htmlFor="prof-nom">
            <User size={14} /> Nom complet
          </label>
          <input
            id="prof-nom"
            className="input"
            type="text"
            required
            minLength={2}
            value={nom}
            onChange={(e) => setNom(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="prof-region">Région par défaut</label>
          <select
            id="prof-region"
            className="input"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
          >
            {SENEGAL_ZONES.map((z) => (
              <option key={z.region} value={z.region}>
                {z.region}
              </option>
            ))}
          </select>
        </div>

        <div style={{ borderTop: '1px solid var(--outline-variant)', paddingTop: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', fontWeight: 700, color: 'var(--on-surface-variant)', textTransform: 'uppercase' }}>
            <Settings2 size={14} color="var(--primary)" /> Réglages de l’application
          </div>

          <div className="form-field">
            <label htmlFor="prof-lang">
              <Globe size={14} /> Langue préférée
            </label>
            <select
              id="prof-lang"
              className="input"
              value={langue}
              onChange={(e) => setLangue(e.target.value)}
            >
              <option value="fr">Français</option>
              <option value="wo">Wolof</option>
            </select>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.65rem 0.85rem', borderRadius: 'var(--radius-md)', background: 'var(--surface-container-low)', border: '1px solid var(--outline-variant)' }}>
            <span style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--on-surface)' }}>
              Apparence ({isDark ? 'Mode sombre' : 'Mode clair'})
            </span>
            <button type="button" className="btn btn-secondary" onClick={toggleTheme} style={{ minHeight: '38px' }}>
              {isDark ? <Sun size={15} /> : <Moon size={15} />}
              <span>{isDark ? 'Clair' : 'Sombre'}</span>
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.2rem' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Fermer
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <Save size={15} />
            <span>{saving ? 'Enregistrement...' : 'Enregistrer'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
