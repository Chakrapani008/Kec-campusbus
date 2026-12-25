import axios from 'axios';
import type { UserRole } from '../types';

const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').trim();

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token =
    localStorage.getItem('kec_token') || sessionStorage.getItem('kec_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const url = error.config?.url || '';
      if (!url.includes('/auth/login')) {
        localStorage.removeItem('kec_token');
        sessionStorage.removeItem('kec_token');
      }
    }
    return Promise.reject(error);
  }
);

export function extractErrorMessage(err: unknown, fallback = 'Request failed') {
  if (axios.isAxiosError(err)) {
    return (err.response?.data as { message?: string })?.message || err.message || fallback;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

const REMEMBER_KEY_PREFIX = 'kec_remember_';

export function getRememberedIdentifier(role: UserRole): string {
  try {
    const raw = localStorage.getItem(`${REMEMBER_KEY_PREFIX}${role}`);
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { identifier?: string; optedIn?: boolean };
    if (parsed?.optedIn && typeof parsed.identifier === 'string') {
      return parsed.identifier;
    }
  } catch {
    return '';
  }
  return '';
}

export function saveRememberedIdentifier(role: UserRole, identifier: string): void {
  const trimmed = identifier.trim();
  if (!trimmed) return;
  localStorage.setItem(
    `${REMEMBER_KEY_PREFIX}${role}`,
    JSON.stringify({ identifier: trimmed, optedIn: true })
  );
}

export function clearRememberedLogin(role: UserRole): void {
  localStorage.removeItem(`${REMEMBER_KEY_PREFIX}${role}`);
}

export function clearAllRememberedLogins(): void {
  (['student', 'driver', 'admin'] as UserRole[]).forEach((role) => {
    localStorage.removeItem(`${REMEMBER_KEY_PREFIX}${role}`);
  });
}
