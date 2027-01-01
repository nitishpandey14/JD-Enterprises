'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { createApiClient } from '@jd/api-client';
import type { RoleName } from '@jd/shared';

export interface PortalUserProfile {
  id: string;
  email: string;
  fullName: string;
  role: RoleName;
  roleDisplayName: string;
  buyerId: string | null;
  status: 'active' | 'invited' | 'suspended';
  mfaEnabled: boolean;
}

interface PortalAuthContextValue {
  user: PortalUserProfile | null;
  loading: boolean;
  setUser: (u: PortalUserProfile | null) => void;
  refreshUser: () => Promise<PortalUserProfile | null>;
  logout: () => Promise<void>;
}

const PortalAuthContext = createContext<PortalAuthContextValue | null>(null);

export function PortalAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PortalUserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const api = createApiClient();
      const me = await api.request<PortalUserProfile>('/auth/me');
      if (me.role !== 'buyer' || !me.buyerId) {
        setUser(null);
        return null;
      }
      setUser(me);
      return me;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      const api = createApiClient();
      await api.request('/auth/logout', { method: 'POST', body: '{}' });
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      setUser,
      refreshUser,
      logout,
    }),
    [user, loading, refreshUser, logout],
  );

  return <PortalAuthContext.Provider value={value}>{children}</PortalAuthContext.Provider>;
}

export function usePortalAuth(): PortalAuthContextValue {
  const ctx = useContext(PortalAuthContext);
  if (!ctx) {
    throw new Error('usePortalAuth must be used inside PortalAuthProvider');
  }
  return ctx;
}
