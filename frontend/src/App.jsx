import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { Navbar } from './components/Navbar.jsx';
import { LoginRegisterPage } from './pages/LoginRegisterPage.jsx';
import { SignalementsPage } from './pages/SignalementsPage.jsx';

function AppShell() {
  const { user, loading } = useAuth();
  const [page, setPage] = useState('signalements');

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
          <LoginRegisterPage onSuccess={() => setPage('signalements')} />
        ) : (
          <SignalementsPage onRequireAuth={() => setPage('auth')} />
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
