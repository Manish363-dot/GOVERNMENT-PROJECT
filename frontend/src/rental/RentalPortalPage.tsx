import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { RentalNavbar } from './components/RentalNavbar';
import { HeroSimple } from './components/HeroSection';
import { AvailableShopsSection } from './components/AvailableShopsSection';
import { AboutSection } from './components/AboutSection';
import { NoticesSection } from './components/NoticesSection';
import { Footer } from '@/components/Footer';

const RentalLandingContent: React.FC = () => {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const id = hash.replace('#', '');
      const scrollToTarget = () => {
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      };
      // Attempt immediately and once more after layout settles
      scrollToTarget();
      const timer = setTimeout(scrollToTarget, 150);
      return () => clearTimeout(timer);
    } else {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash]);

  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc] w-full overflow-x-clip font-sans">
      <RentalNavbar />
      {/* 🚀 Main Page Content */}
      <main className="flex-1 w-full">
        {/* 1. Official Government Hero Section */}
        <div id="home">
          <HeroSimple />
        </div>

        {/* 2. About Zila Panchayat Almora Commercial Assets */}
        <AboutSection />

        {/* 3. Currently Available (Vacant) Shops for Allotment */}
        <AvailableShopsSection />

        {/* 4. Public Notices & Orders */}
        <NoticesSection />
      </main>

      {/* 🏛️ Official Website Footer */}
      <Footer />
    </div>
  );
};

export const RentalPortalPage: React.FC = () => {
  return <RentalLandingContent />;
};

export default RentalPortalPage;
