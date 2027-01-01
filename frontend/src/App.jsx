import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Leaf } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { CartProvider } from './context/CartContext.jsx';
import { ToastProvider } from './components/ToastProvider.jsx';
import { Navbar, getLandingPageForRole } from './components/Navbar.jsx';
import { AmbientMotionLayer } from './components/AmbientMotionLayer.jsx';
import { LiquidWaveDivider } from './components/LiquidWaveDivider.jsx';
import { CartDrawerModal } from './components/CartDrawerModal.jsx';
import { ProfileSettingsModal } from './components/ProfileSettingsModal.jsx';
import { BoutiquePage } from './pages/BoutiquePage.jsx';

const LoginRegisterPage = lazy(() =>
  import('./pages/LoginRegisterPage.jsx').then((m) => ({ default: m.LoginRegisterPage }))
);
const SignalementsPage = lazy(() =>
  import('./pages/SignalementsPage.jsx').then((m) => ({ default: m.SignalementsPage }))
);
const CommandesPage = lazy(() =>
  import('./pages/CommandesPage.jsx').then((m) => ({ default: m.CommandesPage }))
);
const AgentTerrainPage = lazy(() =>
  import('./pages/AgentTerrainPage.jsx').then((m) => ({ default: m.AgentTerrainPage }))
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage.jsx').then((m) => ({ default: m.AdminPage }))
);
const IaDashboardPage = lazy(() =>
  import('./pages/IaDashboardPage.jsx').then((m) => ({ default: m.IaDashboardPage }))
);
const AlertesPage = lazy(() =>
  import('./pages/AlertesPage.jsx').then((m) => ({ default: m.AlertesPage }))
);
const WolofVoiceAssistant = lazy(() =>
  import('./components/WolofVoiceAssistant.jsx').then((m) => ({ default: m.WolofVoiceAssistant }))
);

const ROLE_ALLOWED_PAGES = {
  VISITEUR: ['accueil', 'catalogue', 'auth'],
  CLIENT: ['accueil', 'catalogue', 'commandes'],
  AGRICULTEUR: ['accueil', 'signalements', 'catalogue', 'alertes', 'ia'],
  AGENT_TERRAIN: ['agent', 'alertes'],
  ADMIN: ['admin']
};

const VALID_ADMIN_TABS = ['dashboard', 'caisse', 'users', 'seuils', 'audit'];
const VALID_AGENT_TABS = ['dashboard', 'file', 'livraisons', 'stock', 'audit'];

function parseRouteFromPath(pathname) {
  const clean = String(pathname || '/').replace(/\/+$/, '') || '/';
  const parts = clean.split('/').filter(Boolean);
  if (parts.length === 0) return { page: 'accueil', adminTab: 'dashboard', agentTab: 'dashboard' };

  const head = parts[0].toLowerCase();
  const sub = (parts[1] || '').toLowerCase();

  if (head === 'catalogue') return { page: 'catalogue' };
  if (head === 'connexion' || head === 'auth') return { page: 'auth' };
  if (head === 'commandes') return { page: 'commandes' };
  if (head === 'mes-recoltes' || head === 'signalements') return { page: 'signalements' };
  if (head === 'vigilance' || head === 'alertes') return { page: 'alertes' };
  if (head === 'aide' || head === 'ia') return { page: 'ia' };
  if (head === 'admin') {
    return {
      page: 'admin',
      adminTab: VALID_ADMIN_TABS.includes(sub) ? sub : 'dashboard'
    };
  }
  if (head === 'agent') {
    return {
      page: 'agent',
      agentTab: VALID_AGENT_TABS.includes(sub) ? sub : 'dashboard'
    };
  }
  return { page: 'accueil' };
}

function buildPathForRoute(page, adminTab, agentTab) {
  if (page === 'catalogue') return '/catalogue';
  if (page === 'auth') return '/connexion';
  if (page === 'commandes') return '/commandes';
  if (page === 'signalements') return '/mes-recoltes';
  if (page === 'alertes') return '/vigilance';
  if (page === 'ia') return '/aide';
  if (page === 'admin') return adminTab && adminTab !== 'dashboard' ? `/admin/${adminTab}` : '/admin';
  if (page === 'agent') return agentTab && agentTab !== 'dashboard' ? `/agent/${agentTab}` : '/agent';
  return '/';
}

function resolveAllowedPage(role, requestedPage) {
  const effectiveRole = role || 'VISITEUR';
  const allowed = ROLE_ALLOWED_PAGES[effectiveRole] || ROLE_ALLOWED_PAGES.VISITEUR;
  if (allowed.includes(requestedPage)) return requestedPage;
  return getLandingPageForRole(role);
}

function RouteFallback() {
  return (
    <div style={{ padding: '4rem 1.5rem', textAlign: 'center' }}>
      <span className="mono" style={{ color: 'var(--on-surface-variant)', fontSize: '0.88rem' }}>
        Chargement...
      </span>
    </div>
  );
}

function AppShell() {
  const { user, loading } = useAuth();
  const initialRoute = typeof window !== 'undefined' ? parseRouteFromPath(window.location.pathname) : { page: 'accueil' };
  const [page, setPage] = useState(initialRoute.page || 'accueil');
  const [adminTab, setAdminTab] = useState(initialRoute.adminTab || 'dashboard');
  const [agentTab, setAgentTab] = useState(initialRoute.agentTab || 'dashboard');
  const [catalogRefreshKey, setCatalogRefreshKey] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);

  const isClient = user?.role === 'CLIENT';
  const isFarmer = user?.role === 'AGRICULTEUR';
  const isStaff = user?.role === 'ADMIN' || user?.role === 'AGENT_TERRAIN';

  const navigate = useCallback((nextPage, opts = {}) => {
    setPage(nextPage);
    if (opts.adminTab) setAdminTab(opts.adminTab);
    if (opts.agentTab) setAgentTab(opts.agentTab);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleAdminTabChange = useCallback((nextTab) => {
    setAdminTab(nextTab);
    setPage('admin');
  }, []);

  const handleAgentTabChange = useCallback((nextTab) => {
    setAgentTab(nextTab);
    setPage('agent');
  }, []);

  // Synchronisation navigateur (bouton Précédent / Suivant)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onPopState = () => {
      const route = parseRouteFromPath(window.location.pathname);
      setPage(route.page || 'accueil');
      if (route.adminTab) setAdminTab(route.adminTab);
      if (route.agentTab) setAgentTab(route.agentTab);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Réinitialise l'onglet actif uniquement lors d'un vrai changement d'utilisateur
  const prevUserKeyRef = React.useRef(`${user?.id || ''}:${user?.role || ''}`);
  useEffect(() => {
    const nextKey = `${user?.id || ''}:${user?.role || ''}`;
    if (prevUserKeyRef.current !== nextKey) {
      prevUserKeyRef.current = nextKey;
      setAdminTab('dashboard');
      setAgentTab('dashboard');
    }
  }, [user?.id, user?.role]);

  // Garde RBAC synchrone
  useEffect(() => {
    if (loading) return;
    const resolved = resolveAllowedPage(user?.role, page);
    if (resolved !== page) {
      setPage(resolved);
    }
  }, [loading, user?.id, user?.role, page]);

  // Met à jour l'URL dans la barre d'adresse (Web)
  useEffect(() => {
    if (loading || typeof window === 'undefined') return;
    const resolved = resolveAllowedPage(user?.role, page);
    const targetPath = buildPathForRoute(resolved, adminTab, agentTab);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ page: resolved, adminTab, agentTab }, '', targetPath);
    }
  }, [loading, user?.role, page, adminTab, agentTab]);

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
        onNavigate={navigate}
        onOpenProfile={() => setProfileOpen(true)}
        adminTab={adminTab}
        onAdminTabChange={handleAdminTabChange}
        agentTab={agentTab}
        onAgentTabChange={handleAgentTabChange}
      />
      <main className="main-shell">
        <div
          key={activePage}
          className={isFullBleed ? 'page-reveal' : 'main-content page-reveal'}
        >
          <Suspense fallback={<RouteFallback />}>
            {activePage === 'auth' && !user ? (
              <LoginRegisterPage
                onSuccess={(loggedUser) => navigate(getLandingPageForRole(loggedUser?.role))}
                onBack={() => navigate('accueil')}
              />
            ) : activePage === 'signalements' ? (
              <SignalementsPage onRequireAuth={() => navigate('auth')} />
            ) : activePage === 'commandes' ? (
              <CommandesPage
                onRequireAuth={() => navigate('auth')}
                onNavigate={navigate}
                refreshKey={catalogRefreshKey}
              />
            ) : activePage === 'ia' ? (
              <IaDashboardPage onRequireAuth={() => navigate('auth')} />
            ) : activePage === 'alertes' ? (
              <AlertesPage onRequireAuth={() => navigate('auth')} />
            ) : activePage === 'agent' ? (
              <AgentTerrainPage
                onRequireAuth={() => navigate('auth')}
                activeTab={agentTab}
                onTabChange={handleAgentTabChange}
              />
            ) : activePage === 'admin' ? (
              <AdminPage
                onRequireAuth={() => navigate('auth')}
                activeTab={adminTab}
                onTabChange={handleAdminTabChange}
              />
            ) : activePage === 'catalogue' ? (
              <BoutiquePage view="catalog" onNavigate={navigate} refreshKey={catalogRefreshKey} />
            ) : (
              <BoutiquePage view="home" onNavigate={navigate} refreshKey={catalogRefreshKey} />
            )}
          </Suspense>
        </div>
      </main>

      {isClient && (
        <CartDrawerModal
          onRequireAuth={() => navigate('auth')}
          onOrderSuccess={() => {
            setCatalogRefreshKey((k) => k + 1);
            navigate('commandes');
          }}
        />
      )}

      <ProfileSettingsModal open={profileOpen} onClose={() => setProfileOpen(false)} />

      {canUseIaFloating && (
        <Suspense fallback={null}>
          <WolofVoiceAssistant mode="floating" />
        </Suspense>
      )}

      {!isStaff && <LiquidWaveDivider variant="footer" />}

      <footer className={`app-footer ${isStaff ? '' : 'app-footer--animated'}`}>
        {!isStaff && <div className="footer-sheen" aria-hidden="true" />}
        <div className="app-footer-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Leaf size={15} color="var(--primary)" aria-hidden="true" />
            <strong style={{ color: 'var(--on-surface)' }}>ProjetAgricole Sénégal</strong>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--on-surface-variant)' }}>
            {isStaff
              ? 'Espace opérationnel'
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
