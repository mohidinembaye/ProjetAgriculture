import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../services/apiClient.js';

const AuthContext = createContext(null);
const TOKEN_STORAGE_KEY = 'pa_jwt_token';

function readStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(value) {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, value);
  } catch {}
}

function clearStoredToken() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {}
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => readStoredToken());
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(readStoredToken()));
  const [enableDemoSeed, setEnableDemoSeed] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [demoPassword, setDemoPassword] = useState('');

  useEffect(() => {
    apiRequest('/api/config/public')
      .then((cfg) => {
        const active = Boolean(cfg?.enableDemoSeed);
        setEnableDemoSeed(active);
        setDemoAccounts(active && Array.isArray(cfg?.demoAccounts) ? cfg.demoAccounts : []);
        setDemoPassword(active && typeof cfg?.demoPassword === 'string' ? cfg.demoPassword : '');
      })
      .catch(() => {
        setEnableDemoSeed(false);
        setDemoAccounts([]);
        setDemoPassword('');
      });
  }, []);

  useEffect(() => {
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    apiRequest('/api/auth/me', { token })
      .then((res) => setUser(res.user))
      .catch((err) => {
        if (err?.status === 401 || err?.status === 403) {
          clearStoredToken();
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => setLoading(false));
  }, [token]);

  async function login(email, password) {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email, password }
    });
    writeStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }

  async function register({ email, password, nom, region, role = 'CLIENT' }) {
    const res = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: { email, password, nom, region, role }
    });
    writeStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }

  async function loginPhone(telephone, pin) {
    const res = await apiRequest('/api/auth/login-phone', {
      method: 'POST',
      body: { telephone, pin }
    });
    writeStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }

  async function registerPhone({ telephone, pin, otp_code, nom, region, role = 'CLIENT' }) {
    const res = await apiRequest('/api/auth/register-phone', {
      method: 'POST',
      body: { telephone, pin, otp_code, nom, region, role }
    });
    writeStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }

  function logout() {
    clearStoredToken();
    setToken(null);
    setUser(null);
  }

  async function updateProfile({ nom, region }) {
    const res = await apiRequest('/api/auth/me', {
      method: 'PATCH',
      token,
      body: { nom, region }
    });
    setUser(res.user);
    return res.user;
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        enableDemoSeed,
        demoAccounts,
        demoPassword,
        login,
        register,
        loginPhone,
        registerPhone,
        logout,
        updateProfile
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider');
  return ctx;
}
