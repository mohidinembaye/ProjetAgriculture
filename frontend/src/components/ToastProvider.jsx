import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { humanizeError } from '../utils/humanizeError.js';

const ToastContext = createContext(null);

const TONE_ICONS = {
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertTriangle,
  info: Info
};

function ToastCard({ item, onDismiss }) {
  const Icon = item.icon || TONE_ICONS[item.tone] || Info;
  const duration = item.duration ?? 4800;

  return (
    <div
      role={item.tone === 'error' || item.tone === 'warning' ? 'alert' : 'status'}
      className={`toast-item toast-item--${item.tone}`}
    >
      <div className="toast-icon-wrap" aria-hidden="true">
        <Icon size={17} />
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        {item.title && (
          <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--on-surface)', lineHeight: 1.25 }}>
            {item.title}
          </div>
        )}
        <div style={{ fontSize: '0.83rem', color: 'var(--on-surface-variant)', marginTop: item.title ? '0.15rem' : 0 }}>
          {item.message}
        </div>
        {item.action && (
          <button
            type="button"
            className="btn btn-primary"
            style={{ minHeight: '40px', padding: '0.25rem 0.7rem', fontSize: '0.78rem', marginTop: '0.5rem' }}
            onClick={() => {
              item.action.onClick?.();
              onDismiss(item.id);
            }}
          >
            {item.action.label}
          </button>
        )}
      </div>

      <button
        type="button"
        aria-label="Fermer"
        onClick={() => onDismiss(item.id)}
        style={{
          background: 'transparent',
          border: 'none',
          color: 'var(--outline)',
          cursor: 'pointer',
          padding: '0.15rem',
          minHeight: '40px',
          minWidth: '40px',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        <X size={15} />
      </button>

      <div className="toast-progress-track" aria-hidden="true">
        <div className="toast-progress-bar" style={{ animationDuration: `${duration}ms` }} />
      </div>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismiss = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    ({ tone = 'info', title = '', message, duration, action }) => {
      if (!message) return null;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const ms = duration ?? (action ? 8000 : 4800);

      setToasts((prev) => [{ id, tone, title, message, duration: ms, action }, ...prev].slice(0, 4));

      const timer = setTimeout(() => {
        dismiss(id);
      }, ms);
      timersRef.current.set(id, timer);
      return id;
    },
    [dismiss]
  );

  const api = useMemo(
    () => ({
      success(message, opts = {}) {
        return push({ tone: 'success', title: opts.title || 'Effectué', message, ...opts });
      },
      info(message, opts = {}) {
        return push({ tone: 'info', title: opts.title || 'Info', message, ...opts });
      },
      warning(message, opts = {}) {
        return push({ tone: 'warning', title: opts.title || 'Attention', message, ...opts });
      },
      error(errOrMessage, opts = {}) {
        if (typeof errOrMessage === 'string') {
          return push({ tone: 'error', title: opts.title || 'Vérification requise', message: errOrMessage, ...opts });
        }
        const friendly = humanizeError(errOrMessage, opts.context);
        return push({ tone: friendly.tone, title: opts.title || friendly.title, message: friendly.message, ...opts });
      },
      apiError(err, context = '', opts = {}) {
        const friendly = humanizeError(err, context);
        return push({ tone: friendly.tone, title: opts.title || friendly.title, message: friendly.message, ...opts });
      },
      dismiss
    }),
    [push, dismiss]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-viewport" aria-live="polite" aria-label="Notifications">
        {toasts.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast doit être utilisé dans ToastProvider');
  return ctx;
}
