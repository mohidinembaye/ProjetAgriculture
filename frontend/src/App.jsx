import React, { useEffect, useState } from 'react';
import { Leaf } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { CartProvider } from './context/CartContext.jsx';
import { ToastProvider } from './components/ToastProvider.jsx';
import { Navbar, getLandingPageForRole } from './components/Navbar.jsx';
import { AmbientMotionLayer } from './components/AmbientMotionLayer.jsx';
import { LiveAgroTicker } from './components/LiveAgroTicker.jsx';
import { LiquidWaveDivider } from './components/LiquidWaveDivider.jsx';
import { CartDrawerModal } from './components/CartDrawerModal.jsx';
import { ProfileSettingsModal } from './components/ProfileSettingsModal.jsx';
import { WolofVoiceAssistant } from './components/WolofVoiceAssistant.jsx';
import { LoginRegisterPage } from './pages/LoginRegisterPage.jsx';
import { SignalementsPage } from './pages/SignalementsPage.jsx';
import { BoutiquePage } from './pages/BoutiquePage.jsx';
import { CommandesPage } from './pages/CommandesPage.jsx';
import { AgentTerrainPage } from './pages/AgentTerrainPage.jsx';
import { AdminPage } from './pages/AdminPage.jsx';
import { IaDashboardPage } from './pages/IaDashboardPage.jsx';
import { AlertesPage } from './pages/AlertesPage.jsx';

const ROLE_ALLOWED_PAGES = {
  VISITEUR: ['accueil', 'catalogue', 'auth'],
  CLIENT: ['accueil', 'catalogue', 'commandes'],
  AGRICULTEUR: ['accueil', 'signalements', 'catalogue', 'alertes', 'ia'],
  AGENT_TERRAIN: ['agent', 'alertes'],
  ADMIN: ['admin']
};

function resolveAllowedPage(role, requestedPage) {
  const effectiveRole = role || 'VISITEUR';
  const allowed = ROLE_ALLOWED_PAGES[effectiveRole] || ROLE_ALLOWED_PAGES.VISITEUR;
  if (allowed.includes(requestedPage)) return requestedPage;
  return getLandingPageForRole(role);
}

function AppShell() {
  const { user, loading } = useAuth();
  const [page, setPage] = useState('accueil');
  const [adminTab, setAdminTab] = useState('dashboard');
  const [catalogRefreshKey, setCatalogRefreshKey] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);

  const isClient = user?.role === 'CLIENT';
  const isFarmer = user?.role === 'AGRICULTEUR';
  const isStaff = user?.role === 'ADMIN' || user?.role === 'AGENT_TERRAIN';

  useEffect(() => {
    setAdminTab('dashboard');
  }, [user?.id, user?.role]);

  useEffect(() => {
    const resolved = resolveAllowedPage(user?.role, page);
    if (resolved !== page) {
      setPage(resolved);
    }
  }, [user?.id, user?.role, page]);

  if (loading) {
    return (
      <main style={{ padding: '5rem 1.5rem', textAlign: 'center' }}>
        <span className="mono" style={{ color: 'var(--on-surface-variant)', fontSize: '0.88rem' }}>
          Chargement...
        </span>
      </main>
    );
  }

  const activePage = resolveAllowedPage(user?.role, page);
  const canUseIaFloating = isFarmer && activePage !== 'auth';

  const isFullBleed =
    activePage === 'accueil' ||
    activePage === 'catalogue' ||
    (activePage === 'auth' && !user);

  return (
    <div className={`app-shell ${isStaff ? 'app-shell--cockpit' : ''}`}>
      <AmbientMotionLayer />
      <Navbar
        activePage={activePage}
        onNavigate={setPage}
        onOpenProfile={() => setProfileOpen(true)}
        adminTab={adminTab}
        onAdminTabChange={setAdminTab}
      />
      {!isStaff && !(activePage === 'auth' && !user) && <LiveAgroTicker />}
      <main className="main-shell">
        <div
          key={activePage}
          className={isFullBleed ? 'page-reveal' : 'main-content page-reveal'}
        >
          {activePage === 'auth' && !user ? (
            <LoginRegisterPage
              onSuccess={(loggedUser) => setPage(getLandingPageForRole(loggedUser?.role))}
              onBack={() => setPage('accueil')}
            />
          ) : activePage === 'signalements' ? (
            <SignalementsPage onRequireAuth={() => setPage('auth')} />
          ) : activePage === 'commandes' ? (
            <CommandesPage
              onRequireAuth={() => setPage('auth')}
              onNavigate={setPage}
              refreshKey={catalogRefreshKey}
            />
          ) : activePage === 'ia' ? (
            <IaDashboardPage onRequireAuth={() => setPage('auth')} />
          ) : activePage === 'alertes' ? (
            <AlertesPage onRequireAuth={() => setPage('auth')} />
          ) : activePage === 'agent' ? (
            <AgentTerrainPage onRequireAuth={() => setPage('auth')} />
          ) : activePage === 'admin' ? (
            <AdminPage
              onRequireAuth={() => setPage('auth')}
              activeTab={adminTab}
              onTabChange={setAdminTab}
            />
          ) : activePage === 'catalogue' ? (
            <BoutiquePage view="catalog" onNavigate={setPage} refreshKey={catalogRefreshKey} />
          ) : (
            <BoutiquePage view="home" onNavigate={setPage} refreshKey={catalogRefreshKey} />
          )}
        </div>
      </main>

      {isClient && (
        <CartDrawerModal
          onRequireAuth={() => setPage('auth')}
          onOrderSuccess={() => {
            setCatalogRefreshKey((k) => k + 1);
            setPage('commandes');
          }}
        />
      )}

      <ProfileSettingsModal open={profileOpen} onClose={() => setProfileOpen(false)} />

      {canUseIaFloating && <WolofVoiceAssistant mode="floating" />}

      {!isStaff && <LiquidWaveDivider variant="footer" />}

      <footer className={`app-footer ${isStaff ? '' : 'app-footer--animated'}`}>
        {!isStaff && <div className="footer-sheen" aria-hidden="true" />}
        <div className="app-footer-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <span className="pulse-dot" style={{ background: '#10B981' }} aria-hidden="true" />
            <Leaf size={15} color="var(--primary)" className="leaf-sway" aria-hidden="true" />
            <strong style={{ color: 'var(--on-surface)' }}>ProjetAgricole Sénégal</strong>
          </div>
          <div className="mono" style={{ fontSize: '0.76rem' }}>
            {isStaff
              ? 'Espace opérationnel sécurisé • Journal d’audit actif'
              : 'Niayes • Casamance • Vallée du Fleuve • Bassin Arachidier'}
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <AppShell />
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
