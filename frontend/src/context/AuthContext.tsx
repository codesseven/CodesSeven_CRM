import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';
import { User, Role } from '../types';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => void;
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
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const initAuth = async () => {
      const token = localStorage.getItem('cs_access_token');
      if (token) {
        try {
          const res = await api.get('/auth/me');
          setUser(res.data.data);
          localStorage.setItem('cs_user', JSON.stringify(res.data.data));
        } catch (e) {
          console.error('Session verification failed:', e);
          localStorage.removeItem('cs_access_token');
          localStorage.removeItem('cs_refresh_token');
          localStorage.removeItem('cs_user');
          setUser(null);
        }
      }
      setLoading(false);
    };

    initAuth();
  }, []);

  const login = async (email: string, password: string): Promise<User> => {
    const res = await api.post('/auth/login', { email, password });
    const { accessToken, refreshToken, user: userData } = res.data.data;

    localStorage.setItem('cs_access_token', accessToken);
    localStorage.setItem('cs_refresh_token', refreshToken);
    localStorage.setItem('cs_user', JSON.stringify(userData));
    setUser(userData);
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

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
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
