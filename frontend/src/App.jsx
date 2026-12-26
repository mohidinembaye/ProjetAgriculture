import React, { useState } from 'react';
import { Leaf } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { Navbar } from './components/Navbar.jsx';
import { LoginRegisterPage } from './pages/LoginRegisterPage.jsx';
import { SignalementsPage } from './pages/SignalementsPage.jsx';
import { BoutiquePage } from './pages/BoutiquePage.jsx';
import { AgentTerrainPage } from './pages/AgentTerrainPage.jsx';
import { AdminPage } from './pages/AdminPage.jsx';
import { IaDashboardPage } from './pages/IaDashboardPage.jsx';
import { AlertesPage } from './pages/AlertesPage.jsx';

function AppShell() {
  const { user, loading } = useAuth();
  const [page, setPage] = useState('boutique');

  if (loading) {
    return (
      <main style={{ padding: '4rem 1.5rem', textAlign: 'center' }}>
        <p className="mono" style={{ color: 'var(--on-surface-variant)' }}>
          Chargement de votre session ProjetAgricole...
        </p>
      </main>
    );
  }

  const activePage = !user && page === 'auth' ? 'auth' : page;
  const isFullBleed =
    activePage === 'boutique' ||
    (activePage === 'auth' && !user) ||
    (activePage !== 'signalements' &&
      activePage !== 'ia' &&
      activePage !== 'alertes' &&
      activePage !== 'agent' &&
      activePage !== 'admin');

  return (
    <div className="app-shell">
      <Navbar activePage={activePage} onNavigate={setPage} />
      <main className="main-shell">
        <div className={isFullBleed ? 'surface-enter' : 'main-content surface-enter'}>
          {activePage === 'auth' && !user ? (
            <LoginRegisterPage onSuccess={() => setPage('boutique')} onBack={() => setPage('boutique')} />
          ) : activePage === 'signalements' ? (
            <SignalementsPage onRequireAuth={() => setPage('auth')} />
          ) : activePage === 'ia' ? (
            <IaDashboardPage onRequireAuth={() => setPage('auth')} />
          ) : activePage === 'alertes' ? (
            <AlertesPage onRequireAuth={() => setPage('auth')} />
          ) : activePage === 'agent' ? (
            <AgentTerrainPage onRequireAuth={() => setPage('auth')} />
          ) : activePage === 'admin' ? (
            <AdminPage onRequireAuth={() => setPage('auth')} />
          ) : (
            <BoutiquePage onRequireAuth={() => setPage('auth')} />
          )}
        </div>
      </main>

      <footer className="app-footer">
        <div className="app-footer-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Leaf size={16} color="var(--primary)" aria-hidden="true" />
            <strong style={{ color: 'var(--on-surface)' }}>© 2026 ProjetAgricole Sénégal</strong>
            <span>— Chaîne agricole de la récolte au marché</span>
          </div>
          <div className="mono" style={{ fontSize: '0.78rem' }}>
            Niayes • Casamance • Vallée du Fleuve • Bassin Arachidier
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
