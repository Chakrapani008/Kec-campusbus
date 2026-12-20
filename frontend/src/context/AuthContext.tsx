import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../services/api';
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
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function getStoredToken(): string | null {
  return localStorage.getItem('kec_token') || sessionStorage.getItem('kec_token');
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [loading, setLoading] = useState<boolean>(Boolean(getStoredToken()));

  const refreshUser = useCallback(async () => {
    const activeToken = getStoredToken();
    if (!activeToken) {
      setUser(null);
      setToken(null);
      setLoading(false);
      return;
    }

    try {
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
    rememberMe = true
  ): Promise<UserSummary> => {
    const res = await api.post(`/auth/login/${role}`, payload);
    const { token: newToken, user: loggedInUser } = res.data;

    localStorage.removeItem('kec_token');
    sessionStorage.removeItem('kec_token');
    if (rememberMe) {
      localStorage.setItem('kec_token', newToken);
    } else {
      sessionStorage.setItem('kec_token', newToken);
    }

    setToken(newToken);
    setUser(loggedInUser);
    connectSocket(newToken);
    return loggedInUser;
  };

  const logout = async () => {
    try {
      if (getStoredToken()) {
        await api.post('/auth/logout');
      }
    } catch {
      // ignore network error during logout cleanup
    } finally {
      localStorage.removeItem('kec_token');
      sessionStorage.removeItem('kec_token');
      disconnectSocket();
      setToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
