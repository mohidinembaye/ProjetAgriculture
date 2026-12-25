import React, { useState } from 'react';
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
      <main style={{ padding: '2rem', textAlign: 'center' }}>
        <p>Chargement de votre session...</p>
      </main>
    );
  }

  const activePage = !user && page === 'auth' ? 'auth' : page;

  return (
    <div className="app-shell">
      <Navbar activePage={activePage} onNavigate={setPage} />
      <main className="main-content">
        {activePage === 'auth' && !user ? (
          <LoginRegisterPage onSuccess={() => setPage('boutique')} />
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
      </main>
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
