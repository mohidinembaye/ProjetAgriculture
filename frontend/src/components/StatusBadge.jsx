import React from 'react';
import { CheckCircle2, Clock, PackageCheck, Shield, Sprout, Truck, XCircle } from 'lucide-react';

const STATUS_CONFIG = {
  SIGNALE: { label: 'En attente', className: 'status-badge--signale', Icon: Clock },
  ASSIGNE: { label: 'Assignée', className: 'status-badge--assigne', Icon: Sprout },
  COLLECTE_STOCKEE: { label: 'Collectée', className: 'status-badge--collecte', Icon: PackageCheck },
  STOCK: { label: 'En stock', className: 'status-badge--stock', Icon: PackageCheck },
  EN_VENTE: { label: 'En vente', className: 'status-badge--envente', Icon: CheckCircle2 },
  REJETE: { label: 'Rejetée', className: 'status-badge--rejete', Icon: XCircle },
  CONFIRMEE: { label: 'Confirmée', className: 'status-badge--confirmee', Icon: CheckCircle2 },
  EN_PREPARATION: { label: 'En préparation', className: 'status-badge--en-preparation', Icon: Clock },
  EXPEDIEE: { label: 'Expédiée', className: 'status-badge--expediee', Icon: Truck },
  LIVREE: { label: 'Livrée', className: 'status-badge--livree', Icon: PackageCheck },
  RECEPTION_CONFIRMEE: { label: 'Reçue', className: 'status-badge--reception-confirmee', Icon: CheckCircle2 },
  ANNULEE: { label: 'Annulée', className: 'status-badge--annulee', Icon: XCircle }
};

export function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.SIGNALE;
  const { Icon } = cfg;
  return (
    <span className={`badge ${cfg.className}`}>
      <Icon size={12} aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

const ROLE_CONFIG = {
  VISITEUR: { label: 'Visiteur', className: 'role-badge--visiteur' },
  CLIENT: { label: 'Client', className: 'role-badge--client' },
  AGRICULTEUR: { label: 'Agriculteur', className: 'role-badge--agriculteur' },
  AGENT_TERRAIN: { label: 'Agent terrain', className: 'role-badge--agent' },
  ADMIN: { label: 'Admin', className: 'role-badge--admin' }
};

export function getRoleLabel(role) {
  return (ROLE_CONFIG[role] || ROLE_CONFIG.VISITEUR).label;
}

export function RoleBadge({ role }) {
  const current = ROLE_CONFIG[role] || ROLE_CONFIG.VISITEUR;
  return (
    <span className={`badge ${current.className}`}>
      <Shield size={12} aria-hidden="true" />
      <span>{current.label}</span>
    </span>
  );
}
