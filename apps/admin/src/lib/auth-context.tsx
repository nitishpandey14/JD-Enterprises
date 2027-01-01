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
import { PERMISSIONS, type RoleName } from '@jd/shared';

export interface AdminUserProfile {
  id: string;
  email: string;
  fullName: string;
  role: RoleName;
  roleDisplayName: string;
  permissions: string[];
  buyerId: string | null;
  status: 'active' | 'invited' | 'suspended';
  mfaEnabled: boolean;
  mfaEnrollmentRequired: boolean;
  lastLoginAt: string | null;
  activeSessionsCount?: number;
}

interface AuthContextValue {
  user: AdminUserProfile | null;
  loading: boolean;
  setUser: (user: AdminUserProfile | null) => void;
  refreshUser: () => Promise<AdminUserProfile | null>;
  logout: () => Promise<void>;
  hasPermission: (perm: string) => boolean;
}

const AdminAuthContext = createContext<AuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AdminUserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const api = createApiClient();
      const me = await api.request<AdminUserProfile>('/auth/me');
      if (me.role === 'buyer') {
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

  const hasPermission = useCallback(
    (perm: string) => {
      if (!user) return false;
      if (user.permissions.includes(PERMISSIONS.ALL)) return true;
      return user.permissions.includes(perm);
    },
    [user],
  );

  const value = useMemo(
    () => ({
      user,
      loading,
      setUser,
      refreshUser,
      logout,
      hasPermission,
    }),
    [user, loading, refreshUser, logout, hasPermission],
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useAdminAuth(): AuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error('useAdminAuth must be used within AdminAuthProvider');
  }
  return ctx;
}
