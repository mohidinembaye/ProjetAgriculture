import React from 'react';
import {
  Bell,
  Brain,
  Home,
  Leaf,
  LogIn,
  LogOut,
  Moon,
  Package,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sprout,
  Sun,
  Truck,
  User,
  UserCog
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { NotificationsBell } from './NotificationsPopover.jsx';
import { RoleBadge } from './StatusBadge.jsx';

export function getLandingPageForRole(role) {
  if (role === 'ADMIN') return 'admin';
  if (role === 'AGENT_TERRAIN') return 'agent';
  if (role === 'AGRICULTEUR') return 'signalements';
  return 'accueil';
}

function buildNavItems(user) {
  if (!user) {
    return [
      { id: 'accueil', label: 'Accueil', icon: Home },
      { id: 'catalogue', label: 'Catalogue', icon: ShoppingBag }
    ];
  }
  if (user.role === 'CLIENT') {
    return [
      { id: 'accueil', label: 'Accueil', icon: Home },
      { id: 'catalogue', label: 'Catalogue', icon: ShoppingBag },
      { id: 'commandes', label: 'Commandes', icon: Package }
    ];
  }
  if (user.role === 'AGRICULTEUR') {
    return [
      { id: 'accueil', label: 'Accueil', icon: Home },
      { id: 'signalements', label: 'Mes récoltes', icon: Sprout },
      { id: 'catalogue', label: 'Catalogue', icon: ShoppingBag },
      { id: 'alertes', label: 'Vigilance', icon: Bell },
      { id: 'ia', label: 'Conseil IA', icon: Brain }
    ];
  }
  if (user.role === 'AGENT_TERRAIN') {
    return [
      { id: 'agent', label: 'Collectes', icon: Truck },
      { id: 'alertes', label: 'Vigilance', icon: Bell }
    ];
  }
  if (user.role === 'ADMIN') {
    return [
      { id: 'admin', label: 'Pilotage', icon: ShieldCheck }
    ];
  }
  return [
    { id: 'accueil', label: 'Accueil', icon: Home },
    { id: 'catalogue', label: 'Catalogue', icon: ShoppingBag }
  ];
}

export function Navbar({ activePage, onNavigate, onOpenProfile }) {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { itemCount, openCart } = useCart();

  const isClient = user?.role === 'CLIENT';
  const navItems = buildNavItems(user);
  const homeTarget = getLandingPageForRole(user?.role);

  return (
    <>
      <header className="top-navbar">
        <div className="top-navbar-inner">
          <button
            type="button"
            className="brand-btn"
            onClick={() => onNavigate(homeTarget)}
            aria-label="Accueil ProjetAgricole"
          >
            <span className="brand-mark">
              <Leaf size={18} aria-hidden="true" />
            </span>
            <span className="brand-title">ProjetAgricole</span>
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
                  <Icon size={15} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="nav-actions">
            <NotificationsBell />

            {isClient && (
              <button
                type="button"
                className="cart-nav-btn"
                onClick={openCart}
                aria-label={`Ouvrir le panier (${itemCount} articles)`}
                title="Panier"
              >
                <ShoppingCart size={16} aria-hidden="true" />
                {itemCount > 0 && <span className="cart-nav-badge mono">{itemCount}</span>}
              </button>
            )}

            <button
              type="button"
              className="theme-toggle-btn"
              onClick={toggleTheme}
              aria-label={isDark ? 'Activer le mode clair' : 'Activer le mode sombre'}
              title={isDark ? 'Mode clair' : 'Mode sombre'}
            >
              {isDark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            </button>

            {user ? (
              <>
                <button
                  type="button"
                  className="theme-toggle-btn"
                  onClick={onOpenProfile}
                  aria-label="Profil et réglages"
                  title="Profil et réglages"
                >
                  <UserCog size={16} aria-hidden="true" />
                </button>
                <span className="user-pill" title={user.nom}>
                  <User size={13} color="var(--primary)" aria-hidden="true" />
                  <span className="user-pill-name">{user.nom}</span>
                </span>
                <span className="nav-role-badge">
                  <RoleBadge role={user.role} />
                </span>
                <button
                  type="button"
                  className="btn btn-secondary nav-logout-btn"
                  aria-label="Déconnexion"
                  onClick={() => {
                    logout();
                    onNavigate('accueil');
                  }}
                >
                  <LogOut size={14} aria-hidden="true" />
                  <span className="hide-mobile">Quitter</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                className={`btn nav-auth-btn ${activePage === 'auth' ? 'btn-dark' : 'btn-primary'}`}
                aria-label="Connexion"
                onClick={() => onNavigate('auth')}
              >
                <LogIn size={15} aria-hidden="true" />
                <span className="hide-mobile">Connexion</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {navItems.length > 1 && (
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
                <Icon size={16} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}
