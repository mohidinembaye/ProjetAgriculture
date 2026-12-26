import React from 'react';
import { CheckCircle2, Clock, PackageCheck, Sprout, XCircle, Shield } from 'lucide-react';

const STATUS_CONFIG = {
  SIGNALE: {
    label: 'SIGNALE',
    color: 'var(--color-info)',
    bg: 'var(--color-info-bg)',
    border: 'rgba(23, 92, 211, 0.35)',
    Icon: Clock
  },
  ASSIGNE: {
    label: 'ASSIGNE',
    color: 'var(--on-warning-container)',
    bg: 'var(--warning-container)',
    border: 'rgba(146, 64, 14, 0.35)',
    Icon: Sprout
  },
  COLLECTE_STOCKEE: {
    label: 'COLLECTE_STOCKEE',
    color: 'var(--on-secondary-container)',
    bg: 'var(--secondary-container)',
    border: 'rgba(20, 83, 45, 0.3)',
    Icon: PackageCheck
  },
  EN_VENTE: {
    label: 'EN_VENTE',
    color: 'var(--on-success-container)',
    bg: 'var(--success-container)',
    border: 'rgba(20, 83, 45, 0.45)',
    Icon: CheckCircle2
  },
  REJETE: {
    label: 'REJETE',
    color: 'var(--on-error-container)',
    bg: 'var(--error-container)',
    border: 'rgba(186, 26, 26, 0.35)',
    Icon: XCircle
  }
};

export function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.SIGNALE;
  const { Icon } = cfg;
  return (
    <span
      className="badge mono"
      style={{
        color: cfg.color,
        backgroundColor: cfg.bg,
        borderColor: cfg.border,
        borderWidth: status === 'EN_VENTE' ? '1.5px' : '1px'
      }}
    >
      <Icon size={13} aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

const ROLE_STYLES = {
  VISITEUR: { color: 'var(--on-surface-variant)', bg: 'var(--surface-container)', border: 'var(--outline-variant)' },
  AGRICULTEUR: { color: 'var(--on-success-container)', bg: 'var(--success-container)', border: 'rgba(20, 83, 45, 0.3)' },
  AGENT_TERRAIN: { color: 'var(--on-warning-container)', bg: 'var(--warning-container)', border: 'rgba(146, 64, 14, 0.3)' },
  ADMIN: { color: 'var(--on-accent-container)', bg: 'var(--accent-container)', border: 'rgba(200, 100, 40, 0.35)' }
};

export function RoleBadge({ role }) {
  const current = role || 'VISITEUR';
  const style = ROLE_STYLES[current] || ROLE_STYLES.VISITEUR;
  return (
    <span
      className="badge mono"
      style={{
        color: style.color,
        backgroundColor: style.bg,
        borderColor: style.border
      }}
    >
      <Shield size={12} aria-hidden="true" />
      <span>{current}</span>
    </span>
  );
}
