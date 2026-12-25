import React from 'react';
import { CheckCircle2, Clock, PackageCheck, Sprout, XCircle, Shield } from 'lucide-react';

const STATUS_CONFIG = {
  SIGNALE: {
    label: 'Signalé',
    color: 'var(--color-info)',
    bg: 'var(--color-info-bg)',
    border: 'var(--color-info)',
    Icon: Clock
  },
  ASSIGNE: {
    label: 'Assigné',
    color: 'var(--color-warning)',
    bg: 'var(--color-warning-bg)',
    border: 'var(--color-warning)',
    Icon: Sprout
  },
  COLLECTE_STOCKEE: {
    label: 'Collecté & stocké',
    color: 'var(--color-success)',
    bg: 'var(--color-success-bg)',
    border: 'var(--color-success)',
    Icon: PackageCheck
  },
  EN_VENTE: {
    label: 'En vente',
    color: 'var(--color-primary)',
    bg: 'var(--color-primary-soft)',
    border: 'var(--color-primary)',
    Icon: CheckCircle2
  },
  REJETE: {
    label: 'Rejeté',
    color: 'var(--color-danger)',
    bg: 'var(--color-danger-bg)',
    border: 'var(--color-danger)',
    Icon: XCircle
  }
};

export function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.SIGNALE;
  const { Icon } = cfg;
  return (
    <span
      className="badge"
      style={{
        color: cfg.color,
        backgroundColor: cfg.bg,
        borderColor: cfg.border,
        borderWidth: status === 'EN_VENTE' ? '1.5px' : '1px'
      }}
    >
      <Icon size={14} aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

const ROLE_STYLES = {
  VISITEUR: { color: '#4E5B51', bg: '#F1EDE4' },
  AGRICULTEUR: { color: '#1E5631', bg: '#E6F2EA' },
  AGENT_TERRAIN: { color: '#9A5B00', bg: '#FEF4E2' },
  ADMIN: { color: '#6941C6', bg: '#F4F3FF' }
};

export function RoleBadge({ role }) {
  const current = role || 'VISITEUR';
  const style = ROLE_STYLES[current] || ROLE_STYLES.VISITEUR;
  return (
    <span className="badge" style={{ color: style.color, backgroundColor: style.bg, borderColor: style.color }}>
      <Shield size={13} aria-hidden="true" />
      <span>{current}</span>
    </span>
  );
}
