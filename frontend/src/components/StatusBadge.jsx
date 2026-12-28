import React from 'react';
import { CheckCircle2, Clock, PackageCheck, Shield, Sprout, XCircle } from 'lucide-react';

const STATUS_CONFIG = {
  SIGNALE: {
    label: 'SIGNALE',
    color: '#596A63',
    bg: '#F4F7F5',
    border: '#E2E8E5',
    Icon: Clock
  },
  ASSIGNE: {
    label: 'ASSIGNE',
    color: '#92400E',
    bg: '#FEF8EC',
    border: 'rgba(180, 83, 9, 0.22)',
    Icon: Sprout
  },
  COLLECTE_STOCKEE: {
    label: 'COLLECTE_STOCKEE',
    color: '#0F6B46',
    bg: '#ECF6F1',
    border: 'rgba(15, 107, 70, 0.22)',
    Icon: PackageCheck
  },
  EN_VENTE: {
    label: 'EN_VENTE',
    color: '#FFFFFF',
    bg: '#0F6B46',
    border: '#0F6B46',
    Icon: CheckCircle2
  },
  REJETE: {
    label: 'REJETE',
    color: '#991B1B',
    bg: '#FEF2F2',
    border: 'rgba(185, 28, 28, 0.22)',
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
        borderColor: cfg.border
      }}
    >
      <Icon size={12} aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

const ROLE_STYLES = {
  VISITEUR: { color: '#596A63', bg: '#F4F7F5', border: '#E2E8E5' },
  AGRICULTEUR: { color: '#0F6B46', bg: '#ECF6F1', border: 'rgba(15, 107, 70, 0.22)' },
  AGENT_TERRAIN: { color: '#0E1714', bg: '#EEF2F0', border: '#D8E2DE' },
  ADMIN: { color: '#FFFFFF', bg: '#0E1714', border: '#0E1714' }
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
