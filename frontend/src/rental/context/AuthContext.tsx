import React, { createContext, useContext, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/services/api';
import { isAdminPortalHost } from '@/utils/domain';

export interface UserProfile {
  id: string;
  name: string;
  identifier: string;
  mobile?: string;
  role: 'SUPER_ADMIN' | 'SUB_ADMIN' | 'admin' | 'user';
  adminRole?: 'SUPER_ADMIN' | 'SUB_ADMIN';
  permissions?: string[];
  shopNo?: string;
  market?: string;
  userCode?: string;
}

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isVerifying: boolean;
  login: (userData: UserProfile) => void;
  logout: () => void;
  requireAuth: (callback?: () => void, redirectTarget?: string) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const LEGACY_STORAGE_KEYS = ['zp_rental_auth_user', 'zp_rental_admin_token', 'access_token'] as const;

const clearLegacyAuthKeys = () => {
  if (typeof window === 'undefined') return;
  try {
    for (const key of LEGACY_STORAGE_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
};

const shouldVerifyAdminSession = (): boolean => {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname;
  return (
    isAdminPortalHost() ||
    path.startsWith('/rental/admin') ||
    path.startsWith('/dashboard') ||
    path.startsWith('/portal-select')
  );
};

const normalizeUserData = (userData: UserProfile): UserProfile => {
  const isSuper = userData.role === 'SUPER_ADMIN';
  const resolvedRole: UserProfile['role'] = isSuper
    ? 'SUPER_ADMIN'
    : userData.role === 'SUB_ADMIN'
      ? 'SUB_ADMIN'
      : 'user';

  return {
    ...userData,
    role: resolvedRole,
    adminRole: resolvedRole === 'SUPER_ADMIN' || resolvedRole === 'SUB_ADMIN' ? resolvedRole : undefined,
  };
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Never hydrate admin privileges from client storage; session state lives strictly in memory after backend check.
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isVerifying, setIsVerifying] = useState<boolean>(() => shouldVerifyAdminSession());

  const navigate = useNavigate();

  // 1. Clear session state if api helper emits an unauthenticated event (e.g. 401)
  useEffect(() => {
    const handleAuthCleared = () => {
      setUser(null);
      clearLegacyAuthKeys();
    };

    window.addEventListener('rental-auth-change', handleAuthCleared);
    return () => {
      window.removeEventListener('rental-auth-change', handleAuthCleared);
    };
  }, []);

  // 2. Validate current HttpOnly session cookie with backend /rental/auth/admin/me
  useEffect(() => {
    clearLegacyAuthKeys();

    if (!shouldVerifyAdminSession()) {
      setIsVerifying(false);
      return;
    }

    let cancelled = false;

    const verifySessionWithBackend = async () => {
      try {
        const res = await api.get<{
          success: boolean;
          data: {
            admin?: {
              id: string;
              fullName: string;
              role: 'SUPER_ADMIN' | 'SUB_ADMIN';
              mobile: string;
              email?: string;
              permissions: string[];
            };
          };
        }>('/rental/auth/admin/me', { force: true });

        if (cancelled) return;

        if (
          res?.data?.admin &&
          (res.data.admin.role === 'SUPER_ADMIN' || res.data.admin.role === 'SUB_ADMIN')
        ) {
          const adm = res.data.admin;
          const resolvedRole: 'SUPER_ADMIN' | 'SUB_ADMIN' =
            adm.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'SUB_ADMIN';

          setUser({
            id: adm.id,
            name: adm.fullName || adm.mobile,
            identifier: adm.mobile || adm.id,
            mobile: adm.mobile,
            role: resolvedRole,
            adminRole: resolvedRole,
            permissions: adm.permissions || [],
          });
        } else {
          setUser(null);
        }
      } catch {
        // Fail closed on any auth, 4xx/5xx, or network error
        if (cancelled) return;
        setUser(null);
        clearLegacyAuthKeys();
        if (typeof window !== 'undefined') {
          const path = window.location.pathname;
          if (
            path.startsWith('/rental/admin') ||
            path.startsWith('/dashboard') ||
            path.startsWith('/portal-select')
          ) {
            navigate(isAdminPortalHost() ? '/' : '/login', { replace: true });
          }
        }
      } finally {
        if (!cancelled) {
          setIsVerifying(false);
        }
      }
    };

    verifySessionWithBackend();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = (userData: UserProfile) => {
    clearLegacyAuthKeys();
    const normalized = normalizeUserData(userData);
    setUser(normalized);
    setIsVerifying(false);
  };

  const logout = () => {
    setUser(null);
    setIsVerifying(false);
    clearLegacyAuthKeys();
    api.invalidateCache();
    api.post('/rental/auth/admin/logout', {}).catch(() => {});
  };

  const requireAuth = (callback?: () => void, redirectTarget = 'quick-pay'): boolean => {
    if (user) {
      if (callback) callback();
      return true;
    }
    navigate(`${isAdminPortalHost() ? '/' : '/login'}?redirect=${encodeURIComponent(redirectTarget)}`);
    return false;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isVerifying,
        login,
        logout,
        requireAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    return {
      user: null,
      isAuthenticated: false,
      isVerifying: false,
      login: () => {},
      logout: () => {
        clearLegacyAuthKeys();
        api.invalidateCache();
        api.post('/rental/auth/admin/logout', {}).catch(() => {});
      },
      requireAuth: () => false,
    };
  }
  return context;
};
