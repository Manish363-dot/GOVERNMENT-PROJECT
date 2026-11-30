import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { X, ArrowLeft } from 'lucide-react';
import { OfficialGovTopBar } from '@/components/OfficialGovTopBar';
import { PANCHAYATI_RAJ_LOGO_URL } from '@/components/TopBarLogos';
import { useLanguage } from '../context/LanguageContext';

const RENTAL_LANDING_PATHS = ['/rental', '/rental-portal', '/rental-system'];

export const RentalNavbar: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();
  const { i18n } = useTranslation();
  const { language } = useLanguage();
  const isHi = i18n.language === 'hi' || (language === 'hi' && !i18n.language?.startsWith('en'));

  const isOnRentalLanding = RENTAL_LANDING_PATHS.includes(pathname.replace(/\/+$/, ''));

  const handleHomeClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    setMobileOpen(false);
    if (isOnRentalLanding) {
      e.preventDefault();
      window.history.replaceState(null, '', '/rental');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleNoticesClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    setMobileOpen(false);
    if (isOnRentalLanding) {
      e.preventDefault();
      window.history.replaceState(null, '', '/rental#notices');
      const el = document.getElementById('notices');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  return (
    <OfficialGovTopBar>
      {/* 🏛️ Commercial Asset & Rental White Navbar (Matches SWM Navbar exactly) */}
      <div className="bg-white border-b border-slate-200 shadow-xs">
        {/* Uttarakhand Accent Tricolor Line */}
        <div className="uk-tricolor-line" />

        <div className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-6 xl:px-8 2xl:px-12">
          <div className="flex items-center justify-between h-14 sm:h-20 gap-2">
            
            {/* Brand Logo & Title on Left (Matches Safai & Main Portal) */}
            <div className="flex items-center justify-start min-w-0 flex-1 xl:flex-initial xl:shrink-0 mr-1 sm:mr-2 xl:mr-3 2xl:mr-6">
              <Link to="/rental" className="flex items-center gap-2 sm:gap-3 group min-w-0">
                <img
                  src={PANCHAYATI_RAJ_LOGO_URL}
                  alt="Zila Panchayat Logo"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = '/assets/logos/logo2.png';
                  }}
                  className="w-9 h-9 min-[375px]:w-11 min-[375px]:h-11 sm:w-14 sm:h-14 object-contain rounded-lg shadow-xs shrink-0"
                />
                <div className="flex flex-col justify-center min-w-0">
                  <span className="font-poppins font-bold text-navy-900 text-[11.5px] min-[375px]:text-[13px] sm:text-base xl:text-base 2xl:text-xl tracking-tight leading-tight sm:leading-none mb-[2px] sm:mb-0 sm:whitespace-nowrap">
                    {isHi ? 'वाणिज्यिक परिसंपत्ति एवं किराया प्रकोष्ठ' : 'Commercial Asset & Rental Cell'}
                  </span>
                </div>
              </Link>
            </div>

            {/* Desktop Navigation Links (Exact SWM Navbar fonts, weights and sizes) */}
            <nav className="hidden xl:flex items-center justify-end gap-0.5 2xl:gap-2 shrink-0 ml-auto mr-2 xl:mr-3 2xl:mr-6">
              {/* Back to Main Zila Panchayat Portal */}
              <Link
                to="/"
                className="px-2 2xl:px-2.5 py-1.5 text-xs xl:text-[13px] 2xl:text-sm font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200/80 rounded-lg transition-colors whitespace-nowrap inline-flex items-center gap-1.5 shadow-2xs mr-1"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>{isHi ? 'मुख्य पोर्टल' : 'Main Portal'}</span>
              </Link>
              <Link
                to="/rental"
                onClick={handleHomeClick}
                className="px-2 2xl:px-3 py-2 text-[13px] 2xl:text-sm font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
              >
                <span>{isHi ? 'मुख्य पृष्ठ' : 'Home'}</span>
              </Link>
              <Link
                to="/rental/check-status"
                className="px-2 2xl:px-3 py-2 text-[13px] 2xl:text-sm font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
              >
                <span>{isHi ? 'किराया स्थिति' : 'Check Rent Status'}</span>
              </Link>
              <Link
                to="/rental/available-shops"
                className="px-2 2xl:px-3 py-2 text-[13px] 2xl:text-sm font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
              >
                <span>{isHi ? 'उपलब्ध दुकानें' : 'Available Shops'}</span>
              </Link>
              <Link
                to="/rental#notices"
                onClick={handleNoticesClick}
                className="px-2 2xl:px-3 py-2 text-[13px] 2xl:text-sm font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
              >
                <span>{isHi ? 'सूचनाएं' : 'Notices'}</span>
              </Link>
              <Link
                to="/contact"
                className="px-2 2xl:px-3 py-2 text-[13px] 2xl:text-sm font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
              >
                <span>{isHi ? 'संपर्क' : 'Contact Us'}</span>
              </Link>
            </nav>

            {/* Mobile/Tablet Menu Button */}
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="xl:hidden p-2 min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0 rounded-md text-navy-900 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Toggle menu"
            >
              {mobileOpen ? (
                <X className="w-6 h-6 text-slate-800" />
              ) : (
                <div className="flex flex-col gap-[4px] w-6 h-6 justify-center items-center">
                  <span className="w-6 h-[2.5px] bg-[#FF9933] rounded-full" />
                  <span className="w-6 h-[2.5px] bg-slate-300 rounded-full" />
                  <span className="w-6 h-[2.5px] bg-[#138808] rounded-full" />
                </div>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileOpen && (
          <div className="xl:hidden bg-slate-50 border-t border-slate-200 px-4 pb-4 pt-2.5 space-y-1">
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 px-3 py-2.5 text-sm font-bold text-blue-900 bg-blue-50/80 hover:bg-blue-100 border border-blue-200/80 rounded-md mb-1"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>{isHi ? 'मुख्य पोर्टल पर वापस जाएं' : 'Back to Main Portal'}</span>
            </Link>
            <Link
              to="/rental"
              onClick={handleHomeClick}
              className="block px-3 py-2.5 text-sm font-bold text-slate-700 hover:text-navy-900 hover:bg-slate-200 rounded-md"
            >
              {isHi ? 'मुख्य पृष्ठ' : 'Home'}
            </Link>
            <Link
              to="/rental/check-status"
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2.5 text-sm font-bold text-slate-700 hover:text-navy-900 hover:bg-slate-200 rounded-md"
            >
              {isHi ? 'किराया स्थिति' : 'Check Rent Status'}
            </Link>
            <Link
              to="/rental/available-shops"
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2.5 text-sm font-bold text-slate-700 hover:text-navy-900 hover:bg-slate-200 rounded-md"
            >
              {isHi ? 'उपलब्ध दुकानें' : 'Available Shops'}
            </Link>
            <Link
              to="/rental#notices"
              onClick={handleNoticesClick}
              className="block px-3 py-2.5 text-sm font-bold text-slate-700 hover:text-navy-900 hover:bg-slate-200 rounded-md"
            >
              {isHi ? 'सूचनाएं' : 'Notices'}
            </Link>
            <Link
              to="/contact"
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2.5 text-sm font-bold text-slate-700 hover:text-navy-900 hover:bg-slate-200 rounded-md"
            >
              {isHi ? 'संपर्क' : 'Contact Us'}
            </Link>
          </div>
        )}
      </div>
    </OfficialGovTopBar>
  );
};

export default RentalNavbar;
