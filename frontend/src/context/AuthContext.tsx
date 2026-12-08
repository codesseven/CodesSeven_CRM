import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import api from '../services/api';
import {
  User,
  Role,
  ModuleKey,
  PermissionAction,
  PermissionFlags,
  ClientModuleKey,
  ClientPolicyMatrix,
  ClientPermissionDecision,
} from '../types';

export interface LoginResult {
  user?: User;
  requiresTwoFactor?: boolean;
  tempToken?: string;
  twoFactorMethod?: string;
}

const SETTINGS_KEYS: ModuleKey[] = [
  'SETTINGS_BRANDING',
  'SETTINGS_GST_BANKING',
  'SETTINGS_WHATSAPP',
  'SETTINGS_EMAIL',
  'SETTINGS_BACKUPS',
  'SETTINGS_SECURITY',
];

interface AuthContextType {
  user: User | null;
  loading: boolean;
  permissions: Partial<Record<ModuleKey, PermissionFlags>>;
  clientPermissions: Partial<ClientPolicyMatrix>;
  permissionsLoaded: boolean;
  login: (email: string, password: string, otpCode?: string) => Promise<LoginResult>;
  verifyTwoFactor: (tempToken: string, otpCode: string) => Promise<User>;
  logout: () => void;
  refreshPermissions: () => Promise<void>;
  hasPermission: (moduleKey: ModuleKey, action?: PermissionAction) => boolean;
  hasAnySettingsPermission: () => boolean;
  hasClientModuleEnabled: (moduleKey: ClientModuleKey) => boolean;
  hasClientPermission: (moduleKey: ClientModuleKey, actionKey: string) => boolean;
  getClientPermissionDecision: (moduleKey: ClientModuleKey, actionKey: string) => ClientPermissionDecision;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isSalesManager: boolean;
  isEmployee: boolean;
  isAccounts: boolean;
  isClient: boolean;
  hasRole: (...roles: Role[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('cs_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [permissions, setPermissions] = useState<Partial<Record<ModuleKey, PermissionFlags>>>({});
  const [clientPermissions, setClientPermissions] = useState<Partial<ClientPolicyMatrix>>({});
  const [permissionsLoaded, setPermissionsLoaded] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshInFlightRef = useRef<Promise<void> | null>(null);

  const refreshPermissions = useCallback(async () => {
    const token = localStorage.getItem('cs_access_token');
    if (!token) {
      setPermissions({});
      setPermissionsLoaded(true);
      return;
    }

    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }

    const promise = (async () => {
      try {
        const res = await api.get('/rbac/my-permissions');
        const payload = res.data?.data;
        setPermissions(payload?.permissions || {});
        setClientPermissions(payload?.clientPermissions || {});
        if (payload?.role) {
          setUser((prev) => {
            if (!prev || prev.role === payload.role) return prev;
            const updated = { ...prev, role: payload.role };
            try {
              localStorage.setItem('cs_user', JSON.stringify(updated));
            } catch {
              // ignore storage errors
            }
            return updated;
          });
        }
      } catch (err: any) {
        if (err?.response?.status === 401) {
          setPermissions({});
          setClientPermissions({});
        }
      } finally {
        setPermissionsLoaded(true);
        refreshInFlightRef.current = null;
      }
    })();

    refreshInFlightRef.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    if (!user) return;

    const handleSync = () => {
      void refreshPermissions();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshPermissions();
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'cs_rbac_version') {
        void refreshPermissions();
      }
    };

    window.addEventListener('focus', handleSync);
    window.addEventListener('cs:rbac-refresh', handleSync);
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibility);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('cs_rbac_sync');
        channel.onmessage = () => void refreshPermissions();
      } catch {
        channel = null;
      }
    }

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshPermissions();
      }
    }, 10000);

    return () => {
      window.removeEventListener('focus', handleSync);
      window.removeEventListener('cs:rbac-refresh', handleSync);
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (channel) channel.close();
      window.clearInterval(pollTimer);
    };
  }, [user, refreshPermissions]);

  useEffect(() => {
    const initAuth = async () => {
      const token = localStorage.getItem('cs_access_token');
      if (token) {
        try {
          const [meRes, permRes] = await Promise.all([
            api.get('/auth/me'),
            api.get('/rbac/my-permissions').catch(() => null),
          ]);
          setUser(meRes.data.data);
          localStorage.setItem('cs_user', JSON.stringify(meRes.data.data));
          if (permRes?.data?.data?.permissions) {
            setPermissions(permRes.data.data.permissions);
          }
          if (permRes?.data?.data?.clientPermissions) {
            setClientPermissions(permRes.data.data.clientPermissions);
          }
        } catch (e) {
          console.error('Session verification failed:', e);
          localStorage.removeItem('cs_access_token');
          localStorage.removeItem('cs_refresh_token');
          localStorage.removeItem('cs_user');
          setUser(null);
          setPermissions({});
          setClientPermissions({});
        }
      }
      setPermissionsLoaded(true);
      setLoading(false);
    };

    initAuth();
  }, []);

  const login = async (email: string, password: string, otpCode?: string): Promise<LoginResult> => {
    const res = await api.post('/auth/login', { email, password, ...(otpCode ? { otpCode } : {}) });
    if (res.data.requiresTwoFactor) {
      return {
        requiresTwoFactor: true,
        tempToken: res.data.tempToken,
        twoFactorMethod: res.data.twoFactorMethod,
      };
    }

    const { accessToken, refreshToken, user: userData } = res.data.data;

    localStorage.setItem('cs_access_token', accessToken);
    localStorage.setItem('cs_refresh_token', refreshToken);
    localStorage.setItem('cs_user', JSON.stringify(userData));
    setUser(userData);
    await refreshPermissions();
    return { user: userData };
  };

  const verifyTwoFactor = async (tempToken: string, otpCode: string): Promise<User> => {
    const res = await api.post('/auth/verify-2fa', { tempToken, otpCode });
    const { accessToken, refreshToken, user: userData } = res.data.data;

    localStorage.setItem('cs_access_token', accessToken);
    localStorage.setItem('cs_refresh_token', refreshToken);
    localStorage.setItem('cs_user', JSON.stringify(userData));
    setUser(userData);
    await refreshPermissions();
    return userData;
  };

  const logout = () => {
    const refreshToken = localStorage.getItem('cs_refresh_token');
    if (refreshToken) {
      api.post('/auth/logout', { refreshToken }).catch(() => {});
    }
    localStorage.removeItem('cs_access_token');
    localStorage.removeItem('cs_refresh_token');
    localStorage.removeItem('cs_user');
    setUser(null);
    setPermissions({});
    setClientPermissions({});
    window.location.href = '/login';
  };

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isAdmin = user?.role === 'ADMIN' || isSuperAdmin;
  const isSalesManager = user?.role === 'SALES_MANAGER';
  const isEmployee = user?.role === 'EMPLOYEE';
  const isAccounts = user?.role === 'ACCOUNTS';
  const isClient = user?.role === 'CLIENT';

  const hasRole = (...roles: Role[]) => {
    if (!user) return false;
    if (user.role === 'SUPER_ADMIN') return true;
    return roles.includes(user.role);
  };

  const hasPermission = useCallback(
    (moduleKey: ModuleKey, action: PermissionAction = 'view'): boolean => {
      if (!user) return false;
      if (user.role === 'SUPER_ADMIN') return true;
      if (user.role === 'CLIENT') return false;
      return Boolean(permissions[moduleKey]?.[action]);
    },
    [user, permissions]
  );

  const hasAnySettingsPermission = useCallback((): boolean => {
    if (!user) return false;
    if (user.role === 'SUPER_ADMIN') return true;
    if (user.role === 'CLIENT') return false;
    return SETTINGS_KEYS.some((k) => Boolean(permissions[k]?.view));
  }, [user, permissions]);

  const hasClientModuleEnabled = useCallback(
    (moduleKey: ClientModuleKey): boolean => {
      if (!user) return false;
      if (user.role === 'SUPER_ADMIN') return true;
      if (user.role !== 'CLIENT') return false;
      return Boolean(clientPermissions[moduleKey]?.enabled);
    },
    [user, clientPermissions]
  );

  const getClientPermissionDecision = useCallback(
    (moduleKey: ClientModuleKey, actionKey: string): ClientPermissionDecision => {
      if (!user) return 'DENY';
      if (user.role === 'SUPER_ADMIN') return 'ALLOW';
      if (user.role !== 'CLIENT') return 'DENY';
      const mod = clientPermissions[moduleKey];
      if (!mod || !mod.enabled) return 'DENY';
      return mod.permissions?.[actionKey] || 'DENY';
    },
    [user, clientPermissions]
  );

  const hasClientPermission = useCallback(
    (moduleKey: ClientModuleKey, actionKey: string): boolean => {
      return getClientPermissionDecision(moduleKey, actionKey) === 'ALLOW';
    },
    [getClientPermissionDecision]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        permissions,
        clientPermissions,
        permissionsLoaded,
        login,
        verifyTwoFactor,
        logout,
        refreshPermissions,
        hasPermission,
        hasAnySettingsPermission,
        hasClientModuleEnabled,
        hasClientPermission,
        getClientPermissionDecision,
        isSuperAdmin,
        isAdmin,
        isSalesManager,
        isEmployee,
        isAccounts,
        isClient,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
