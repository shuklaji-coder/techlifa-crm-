import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { apiFetch } from '../lib/api';
import { getClientAuth } from '../lib/firebase';
import type { AuthUser, LeadMeta } from '../types/crm';

interface AuthContextValue {
  user: AuthUser | null;
  meta: LeadMeta | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [meta, setMeta] = useState<LeadMeta | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadSession = async () => {
    const [meRes, metaRes] = await Promise.all([
      apiFetch<{ user: AuthUser }>('/api/auth/me'),
      apiFetch<LeadMeta>('/api/leads/meta'),
    ]);
    setUser(meRes.user);
    setMeta(metaRes);
  };

  useEffect(() => {
    const auth = getClientAuth();
    if (!auth) {
      setIsLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setMeta(null);
        setIsLoading(false);
        return;
      }

      try {
        await loadSession();
      } catch {
        setUser(null);
        setMeta(null);
      } finally {
        setIsLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const login = async (email: string, password: string) => {
    const auth = getClientAuth();
    if (!auth) {
      throw new Error('Firebase client is not configured.');
    }

    await signInWithEmailAndPassword(auth, email.trim(), password);
    try {
      await loadSession();
      await apiFetch('/api/auth/session-log', { method: 'POST' }).catch(() => undefined);
    } catch (err) {
      await signOut(auth).catch(() => undefined);
      throw err;
    }
  };

  const loginWithGoogle = async () => {
    const auth = getClientAuth();
    if (!auth) {
      throw new Error('Firebase client is not configured.');
    }

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(auth, provider);
    try {
      await loadSession();
      await apiFetch('/api/auth/session-log', { method: 'POST' }).catch(() => undefined);
    } catch (err) {
      await signOut(auth).catch(() => undefined);
      throw err;
    }
  };

  const logout = async () => {
    const auth = getClientAuth();
    if (auth) {
      await signOut(auth);
    }
    setUser(null);
    setMeta(null);
  };

  return (
    <AuthContext.Provider value={{ user, meta, isLoading, login, loginWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
