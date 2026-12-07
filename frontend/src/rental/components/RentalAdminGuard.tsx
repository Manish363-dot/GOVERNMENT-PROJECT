import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isAdminPortalHost } from '@/utils/domain';

export const RentalAdminGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated, isVerifying } = useAuth();
  const location = useLocation();

  if (isVerifying) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#071329]">
        <div className="w-8 h-8 border-[3px] border-amber-400 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const isAdmin = Boolean(
    isAuthenticated &&
      user &&
      (user.role === 'SUPER_ADMIN' || user.role === 'SUB_ADMIN')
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
};
