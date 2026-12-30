import React from 'react';
import { CheckCircle2, Clock, PackageCheck, Shield, Sprout, Truck, XCircle } from 'lucide-react';

const STATUS_CONFIG = {
  SIGNALE: { label: 'SIGNALE', className: 'status-badge--signale', Icon: Clock },
  ASSIGNE: { label: 'ASSIGNE', className: 'status-badge--assigne', Icon: Sprout },
  COLLECTE_STOCKEE: { label: 'COLLECTE_STOCKEE', className: 'status-badge--collecte', Icon: PackageCheck },
  STOCK: { label: 'STOCK', className: 'status-badge--stock', Icon: PackageCheck },
  EN_VENTE: { label: 'EN_VENTE', className: 'status-badge--envente', Icon: CheckCircle2 },
  REJETE: { label: 'REJETE', className: 'status-badge--rejete', Icon: XCircle },
  CONFIRMEE: { label: 'CONFIRMEE', className: 'status-badge--confirmee', Icon: CheckCircle2 },
  EN_PREPARATION: { label: 'EN_PREPARATION', className: 'status-badge--en-preparation', Icon: Clock },
  EXPEDIEE: { label: 'EXPEDIEE', className: 'status-badge--expediee', Icon: Truck },
  LIVREE: { label: 'LIVREE', className: 'status-badge--livree', Icon: PackageCheck },
  RECEPTION_CONFIRMEE: { label: 'RECEPTION_CONFIRMEE', className: 'status-badge--reception-confirmee', Icon: CheckCircle2 },
  ANNULEE: { label: 'ANNULEE', className: 'status-badge--annulee', Icon: XCircle }
};

export function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.SIGNALE;
  const { Icon } = cfg;
  return (
    <span className={`badge mono ${cfg.className}`}>
      <Icon size={12} aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

const ROLE_CLASSES = {
  VISITEUR: 'role-badge--visiteur',
  CLIENT: 'role-badge--client',
  AGRICULTEUR: 'role-badge--agriculteur',
  AGENT_TERRAIN: 'role-badge--agent',
  ADMIN: 'role-badge--admin'
};

export function RoleBadge({ role }) {
  const current = role || 'VISITEUR';
  const cls = ROLE_CLASSES[current] || ROLE_CLASSES.VISITEUR;
  return (
    <span className={`badge mono ${cls}`}>
      <Shield size={12} aria-hidden="true" />
      <span>{current}</span>
    </span>
  );
}
