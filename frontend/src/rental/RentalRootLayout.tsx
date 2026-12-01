import React from 'react';
import { Outlet } from 'react-router-dom';
import { LanguageProvider } from './context/LanguageContext';
import { AuthProvider } from './context/AuthContext';
import { BackToTop } from '@/components/BackToTop';

export const RentalRootLayout: React.FC = () => {
  return (
    <LanguageProvider>
      <AuthProvider>
        <Outlet />
        <BackToTop />
      </AuthProvider>
    </LanguageProvider>
  );
};

export default RentalRootLayout;
