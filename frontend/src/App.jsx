import React, { useEffect, useState } from 'react';
import { Leaf } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { CartProvider } from './context/CartContext.jsx';
import { ToastProvider } from './components/ToastProvider.jsx';
import { Navbar } from './components/Navbar.jsx';
import { AmbientMotionLayer } from './components/AmbientMotionLayer.jsx';
import { LiveAgroTicker } from './components/LiveAgroTicker.jsx';
import { LiquidWaveDivider } from './components/LiquidWaveDivider.jsx';
import { CartDrawerModal } from './components/CartDrawerModal.jsx';
import { WolofVoiceAssistant } from './components/WolofVoiceAssistant.jsx';
import { LoginRegisterPage } from './pages/LoginRegisterPage.jsx';
import { SignalementsPage } from './pages/SignalementsPage.jsx';
import { BoutiquePage } from './pages/BoutiquePage.jsx';
import { CommandesPage } from './pages/CommandesPage.jsx';
import { AgentTerrainPage } from './pages/AgentTerrainPage.jsx';
import { AdminPage } from './pages/AdminPage.jsx';
import { IaDashboardPage } from './pages/IaDashboardPage.jsx';
import { AlertesPage } from './pages/AlertesPage.jsx';

function getLandingPageForRole(role) {
  if (role === 'ADMIN') return 'admin';
  if (role === 'AGENT_TERRAIN') return 'agent';
  if (role === 'AGRICULTEUR') return 'signalements';
  return 'accueil';
}

function AppShell() {
  const { user, loading } = useAuth();
  const [page, setPage] = useState('accueil');
  const [catalogRefreshKey, setCatalogRefreshKey] = useState(0);

  const isClient = user?.role === 'CLIENT';
  const isStaff = user?.role === 'ADMIN' || user?.role === 'AGENT_TERRAIN';

  // Redirige automatiquement les Agents et Admins hors de la boutique vers leur tableau de bord
  useEffect(() => {
    if (!user) return;
    if (isStaff && (page === 'accueil' || page === 'catalogue' || page === 'commandes' || page === 'auth')) {
      setPage(getLandingPageForRole(user.role));
    }
    if (!isClient && page === 'commandes') {
      setPage(getLandingPageForRole(user.role));
    }
  }, [user?.id, user?.role, page, isStaff, isClient]);

  if (loading) {
    return (
      <main style={{ padding: '5rem 1.5rem', textAlign: 'center' }}>
        <span className="mono" style={{ color: 'var(--on-surface-variant)', fontSize: '0.88rem' }}>
          Chargement...
        </span>
      </main>
    );
  }

  let activePage = !user && page === 'auth' ? 'auth' : page;
  if (isStaff && (activePage === 'accueil' || activePage === 'catalogue' || activePage === 'commandes')) {
    activePage = getLandingPageForRole(user.role);
  }

  const isFullBleed =
    activePage === 'accueil' ||
    activePage === 'catalogue' ||
    (activePage === 'auth' && !user) ||
    (activePage !== 'signalements' &&
      activePage !== 'commandes' &&
      activePage !== 'ia' &&
      activePage !== 'alertes' &&
      activePage !== 'agent' &&
      activePage !== 'admin');

  return (
    <div className="app-shell">
      <AmbientMotionLayer />
      <Navbar activePage={activePage} onNavigate={setPage} />
      {!(activePage === 'auth' && !user) && <LiveAgroTicker />}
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
            <AdminPage onRequireAuth={() => setPage('auth')} />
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

      <WolofVoiceAssistant mode="floating" />

      <LiquidWaveDivider variant="footer" />

      <footer className="app-footer app-footer--animated">
        <div className="footer-sheen" aria-hidden="true" />
        <div className="app-footer-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <span className="pulse-dot" style={{ background: '#10B981' }} aria-hidden="true" />
            <Leaf size={15} color="var(--primary)" className="leaf-sway" aria-hidden="true" />
            <strong style={{ color: 'var(--on-surface)' }}>ProjetAgricole Sénégal</strong>
          </div>
          <div className="mono" style={{ fontSize: '0.76rem' }}>
            Niayes • Casamance • Vallée du Fleuve • Bassin Arachidier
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
