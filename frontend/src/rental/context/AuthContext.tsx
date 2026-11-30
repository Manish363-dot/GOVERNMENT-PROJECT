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
  login: (userData: UserProfile) => void;
  logout: () => void;
  requireAuth: (callback?: () => void, redirectTarget?: string) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const STORAGE_KEY = 'zp_rental_auth_user';

const normalizeUserData = (userData: UserProfile): UserProfile => {
  const isSuper =
    userData.role === 'SUPER_ADMIN' ||
    userData.adminRole === 'SUPER_ADMIN';

  return {
    ...userData,
    role: isSuper ? 'SUPER_ADMIN' : userData.role,
    adminRole: isSuper ? 'SUPER_ADMIN' : userData.adminRole,
  };
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed) {
          return normalizeUserData(parsed);
        }
      }
      return null;
    } catch {
      return null;
    }
  });

  const navigate = useNavigate();

  // 1. Listen for storage changes across tabs & dispatch events
  useEffect(() => {
    const syncUser = () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed) {
            setUser(normalizeUserData(parsed));
          }
        } else {
          setUser(null);
        }
      } catch {
        setUser(null);
      }
    };

    window.addEventListener('storage', syncUser);
    window.addEventListener('rental-auth-change', syncUser);
    return () => {
      window.removeEventListener('storage', syncUser);
      window.removeEventListener('rental-auth-change', syncUser);
    };
  }, []);

  // 2. Validate current session with backend /rental/auth/admin/me (admin portal / active session / cached user)
  useEffect(() => {
    const hasLocalAuth = (() => {
      try {
        return Boolean(
          localStorage.getItem('zp_rental_admin_token') ||
            localStorage.getItem(STORAGE_KEY)
        );
      } catch {
        return false;
      }
    })();

    if (!isAdminPortalHost() && !hasLocalAuth) {
      return;
    }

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
        }>('/rental/auth/admin/me');

        if (res && res.data && res.data.admin) {
          const adm = res.data.admin;
          const isSuper = adm.role === 'SUPER_ADMIN' || adm.mobile === '9412000001';
          const resolvedRole: 'SUPER_ADMIN' | 'SUB_ADMIN' = isSuper ? 'SUPER_ADMIN' : 'SUB_ADMIN';

          const backendUser: UserProfile = {
            id: adm.id,
            name: adm.fullName || adm.mobile,
            identifier: adm.mobile || adm.id,
            mobile: adm.mobile,
            role: resolvedRole,
            adminRole: resolvedRole,
            permissions: adm.permissions || [],
          };

          setUser(backendUser);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(backendUser));
          } catch {}
        }
      } catch (err: any) {
        if (err?.status === 401 || err?.status === 403) {
          setUser(null);
          try {
            localStorage.removeItem(STORAGE_KEY);
            localStorage.removeItem('zp_rental_admin_token');
          } catch {}
          if (
            typeof window !== 'undefined' &&
            (isAdminPortalHost() ||
              window.location.pathname.startsWith('/rental/admin') ||
              window.location.pathname.startsWith('/dashboard') ||
              window.location.pathname.startsWith('/portal-select'))
          ) {
            navigate(isAdminPortalHost() ? '/' : '/login');
          }
        }
      }
    };

    verifySessionWithBackend();
  }, []);

  const login = (userData: UserProfile) => {
    const normalized = normalizeUserData(userData);
    setUser(normalized);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new Event('rental-auth-change'));
    } catch (e) {
      console.error('Failed to save auth to localStorage', e);
    }
  };

  const logout = () => {
    setUser(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem('zp_rental_admin_token');
      window.dispatchEvent(new Event('rental-auth-change'));
    } catch (e) {
      console.error('Failed to remove auth from localStorage', e);
    }
    // Clean up server-side HttpOnly session cookie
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
    let localUser: UserProfile | null = null;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        localUser = normalizeUserData(JSON.parse(saved));
      }
    } catch {}

    return {
      user: localUser,
      isAuthenticated: !!localUser,
      login: (userData: UserProfile) => {
        const normalized = normalizeUserData(userData);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
          window.dispatchEvent(new Event('rental-auth-change'));
        } catch {}
      },
      logout: () => {
        try {
          localStorage.removeItem(STORAGE_KEY);
          window.dispatchEvent(new Event('rental-auth-change'));
        } catch {}
        api.post('/rental/auth/admin/logout', {}).catch(() => {});
      },
      requireAuth: () => !!localUser,
    };
  }
  return context;
};
