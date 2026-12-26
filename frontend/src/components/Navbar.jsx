import React from 'react';
import {
  Bell,
  Brain,
  Leaf,
  LogIn,
  LogOut,
  ShieldCheck,
  ShoppingBag,
  Sprout,
  Truck,
  User
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { RoleBadge } from './StatusBadge.jsx';

export function Navbar({ activePage, onNavigate }) {
  const { user, logout } = useAuth();

  const navItems = [
    { id: 'boutique', label: 'Boutique', icon: ShoppingBag },
    { id: 'signalements', label: 'Signalements', icon: Sprout },
    ...(user ? [{ id: 'alertes', label: 'Alertes', icon: Bell }] : []),
    ...(user && (user.role === 'AGRICULTEUR' || user.role === 'AGENT_TERRAIN' || user.role === 'ADMIN')
      ? [{ id: 'ia', label: 'Suite IA', icon: Brain }]
      : []),
    ...(user && (user.role === 'AGENT_TERRAIN' || user.role === 'ADMIN')
      ? [{ id: 'agent', label: 'Agent & Stock', icon: Truck }]
      : []),
    ...(user && user.role === 'ADMIN'
      ? [{ id: 'admin', label: 'Administration', icon: ShieldCheck }]
      : [])
  ];

  return (
    <>
      <header className="top-navbar">
        <div className="top-navbar-inner">
          <button
            type="button"
            className="brand-btn"
            onClick={() => onNavigate('boutique')}
            aria-label="Accueil ProjetAgricole"
          >
            <span className="brand-mark">
              <Leaf size={20} aria-hidden="true" />
            </span>
            <span>
              <span className="brand-title" style={{ display: 'block' }}>ProjetAgricole</span>
              <span className="brand-sub" style={{ display: 'block' }}>Terroir &amp; Décision 2026</span>
            </span>
          </button>

          <nav className="top-nav-links" aria-label="Navigation principale">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  className={`nav-btn ${isActive ? 'active' : ''}`}
                  onClick={() => onNavigate(item.id)}
                >
                  <Icon size={17} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="nav-actions">
            {user ? (
              <>
                <span className="user-pill">
                  <User size={14} color="var(--primary)" aria-hidden="true" />
                  <span>{user.nom}{user.region ? ` • ${user.region}` : ''}</span>
                </span>
                <RoleBadge role={user.role} />
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: '38px', padding: '0.35rem 0.75rem', fontSize: '0.82rem' }}
                  onClick={logout}
                >
                  <LogOut size={15} aria-hidden="true" />
                  <span>Déconnexion</span>
                </button>
              </>
            ) : (
              <>
                <RoleBadge role="VISITEUR" />
                <button
                  type="button"
                  className={`btn ${activePage === 'auth' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ minHeight: '38px', padding: '0.35rem 0.85rem', fontSize: '0.85rem' }}
                  onClick={() => onNavigate('auth')}
                >
                  <LogIn size={15} aria-hidden="true" />
                  <span>Connexion</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <nav className="mobile-nav" aria-label="Navigation mobile">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              className={`nav-btn ${isActive ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
            >
              <Icon size={17} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
        {!user ? (
          <button
            type="button"
            className={`nav-btn ${activePage === 'auth' ? 'active' : ''}`}
            onClick={() => onNavigate('auth')}
          >
            <LogIn size={17} aria-hidden="true" />
            <span>Connexion</span>
          </button>
        ) : (
          <button type="button" className="nav-btn" onClick={logout} aria-label="Déconnexion">
            <LogOut size={17} aria-hidden="true" />
            <span>Quitter</span>
          </button>
        )}
      </nav>
    </>
  );
}
