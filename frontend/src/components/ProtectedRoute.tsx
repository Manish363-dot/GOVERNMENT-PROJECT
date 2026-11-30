import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/rental/context/AuthContext';
import { isAdminPortalHost } from '@/utils/domain';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();

  const isAdmin = Boolean(
    isAuthenticated &&
      user &&
      (user.role === 'SUPER_ADMIN' || user.role === 'SUB_ADMIN' || user.adminRole)
  );

  if (!isAdmin) {
    const loginPath = isAdminPortalHost() ? '/' : '/login';
    return (
      <Navigate
        to={`${loginPath}?redirect=${encodeURIComponent(location.pathname)}`}
        replace
      />
    );
  }

  return <>{children}</>;
}
