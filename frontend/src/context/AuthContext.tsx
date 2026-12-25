import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  api,
  saveRememberedIdentifier,
  clearRememberedLogin,
  clearAllRememberedLogins,
} from '../services/api';
import { connectSocket, disconnectSocket } from '../services/socket';
import { UserRole, UserSummary } from '../types';

interface AuthContextValue {
  user: UserSummary | null;
  token: string | null;
  loading: boolean;
  login: (
    role: UserRole,
    payload: { identifier?: string; email?: string; password: string },
    rememberMe?: boolean
  ) => Promise<UserSummary>;
  logout: () => Promise<void>;
  forgetSavedLogin: (role: UserRole) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function getStoredToken(): string | null {
  return localStorage.getItem('kec_token') || sessionStorage.getItem('kec_token');
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [loading, setLoading] = useState<boolean>(true);

  const refreshUser = useCallback(async () => {
    const activeToken = getStoredToken();

    try {
      // Checks Bearer token if stored, or persistent HttpOnly kec_session cookie when Remember Password was checked
      const res = await api.get('/auth/me');
      setUser(res.data.user);
      setToken(activeToken);
      connectSocket(activeToken);
    } catch {
      localStorage.removeItem('kec_token');
      sessionStorage.removeItem('kec_token');
      disconnectSocket();
      setUser(null);
      setToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (
    role: UserRole,
    payload: { identifier?: string; email?: string; password: string },
    rememberMe = false
  ): Promise<UserSummary> => {
    const res = await api.post(`/auth/login/${role}`, {
      ...payload,
      rememberMe: Boolean(rememberMe),
    });
    const { token: newToken, user: loggedInUser } = res.data;

    localStorage.removeItem('kec_token');
    sessionStorage.removeItem('kec_token');

    if (rememberMe) {
      localStorage.setItem('kec_token', newToken);
      saveRememberedIdentifier(role, payload.identifier || payload.email || '');
    } else {
      sessionStorage.setItem('kec_token', newToken);
      clearRememberedLogin(role);
    }

    setToken(newToken);
    setUser(loggedInUser);
    connectSocket(newToken);
    return loggedInUser;
  };

  const forgetSavedLogin = async (role: UserRole) => {
    clearRememberedLogin(role);
    localStorage.removeItem('kec_token');
    sessionStorage.removeItem('kec_token');
    try {
      await api.post('/auth/clear-session');
    } catch {
      // ignore network errors when clearing session
    }
    disconnectSocket();
    setToken(null);
    setUser(null);
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore network error during logout cleanup
    } finally {
      localStorage.removeItem('kec_token');
      sessionStorage.removeItem('kec_token');
      clearAllRememberedLogins();
      disconnectSocket();
      setToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, token, loading, login, logout, forgetSavedLogin, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
