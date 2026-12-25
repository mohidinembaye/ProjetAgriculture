import React from 'react';
import { Bell, Brain, Leaf, LogIn, LogOut, ShieldCheck, ShoppingBag, Sprout, Truck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { RoleBadge } from './StatusBadge.jsx';

export function Navbar({ activePage, onNavigate }) {
  const { user, logout } = useAuth();

  const navItems = [
    { id: 'boutique', label: 'Boutique', icon: ShoppingBag },
    { id: 'signalements', label: 'Signalements', icon: Sprout },
    ...(user
      ? [{ id: 'alertes', label: 'Alertes', icon: Bell }]
      : []),
    ...(user && (user.role === 'AGRICULTEUR' || user.role === 'AGENT_TERRAIN' || user.role === 'ADMIN')
      ? [{ id: 'ia', label: 'Suite IA', icon: Brain }]
      : []),
    ...(user && (user.role === 'AGENT_TERRAIN' || user.role === 'ADMIN')
      ? [{ id: 'agent', label: 'Agent & Stock', icon: Truck }]
      : []),
    ...(user && user.role === 'ADMIN'
      ? [{ id: 'admin', label: 'Administration', icon: ShieldCheck }]
      : []),
    ...(!user ? [{ id: 'auth', label: 'Connexion', icon: LogIn }] : [])
  ];

  return (
    <>
      <aside className="sidebar" aria-label="Navigation principale">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1.5rem' }}>
          <Leaf size={26} color="var(--color-primary)" aria-hidden="true" />
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--color-primary)' }}>ProjetAgricole</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Terroir &amp; Décision</div>
          </div>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', flex: 1 }}>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-btn ${activePage === item.id ? 'active' : ''}`}
                onClick={() => onNavigate(item.id)}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div style={{ borderTop: '1px solid var(--border-default)', paddingTop: '1rem' }}>
          {user ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{user.nom}</div>
              <RoleBadge role={user.role} />
              <button type="button" className="btn btn-secondary" onClick={logout}>
                <LogOut size={16} aria-hidden="true" />
                <span>Déconnexion</span>
              </button>
            </div>
          ) : (
            <RoleBadge role="VISITEUR" />
          )}
        </div>
      </aside>

      <nav className="mobile-nav" aria-label="Navigation mobile">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-btn ${activePage === item.id ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
        {user && (
          <button type="button" className="nav-btn" onClick={logout} aria-label="Déconnexion">
            <LogOut size={18} aria-hidden="true" />
            <span>Quitter</span>
          </button>
        )}
      </nav>
    </>
  );
}
