import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { RentalAdminNavbar } from './RentalAdminNavbar';
import { isAdminPortalHost } from '@/utils/domain';
import { ArrowRight } from 'lucide-react';

export const AdminPortalHubPage: React.FC = () => {
  const { language } = useLanguage();
  const isHi = language === 'hi';
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate(isAdminPortalHost() ? '/' : '/login', { replace: true });
  };

  return (
    <div className="min-h-screen w-full bg-[#eef1f6] flex flex-col font-sans text-slate-800">
      <RentalAdminNavbar
        showMobileToggle={false}
        showPortalSwitch={false}
        showDateTime={true}
        onLogout={handleLogout}
      />

      <div
        className="flex-1 w-full flex flex-col bg-cover bg-bottom bg-no-repeat"
        style={{ backgroundImage: "url('/admin-hub-bg.png')" }}
      >
        <main className="flex-1 flex flex-col justify-center max-w-[920px] w-full mx-auto px-4 sm:px-6 pt-8 pb-10 sm:py-12">
          {/* Welcome / Officer Identity Strip */}
          <div className="bg-white rounded-xl border border-slate-200/80 border-l-[7px] border-l-[#1d63b8] shadow-md px-5 sm:px-7 py-4 sm:py-5 mb-5 sm:mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                {isHi
                  ? `स्वागत है, ${user?.name || 'अधिकारी'}`
                  : `Welcome, ${user?.name || 'Officer'}`}
              </h1>
            </div>
          </div>

          {/* 2 Separate Portal Selection Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 items-stretch">
            {/* OPTION 1: SWM PORTAL (Royal Blue Left Accent) */}
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="group text-left bg-white rounded-xl border border-slate-200/80 border-l-[7px] border-l-[#1d63b8] hover:border-l-[#154c91] p-6 sm:p-7 shadow-md hover:shadow-xl transition-all duration-200 flex flex-col justify-between cursor-pointer"
            >
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 group-hover:text-[#1d63b8] transition-colors">
                  {isHi
                    ? 'सफ़ाई एवं वाहन प्रबंधन पोर्टल'
                    : 'SWM & Fleet Management Portal'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
                  {isHi
                    ? 'वाहन लाइव GPS ट्रैकिंग, रूट इतिहास व रीप्ले, नागरिक शिकायत निवारण, वाहन रजिस्टर और दैनिक कार्य मीडिया प्रबंधन।'
                    : 'Live GPS fleet tracking, route history replay, citizen grievance redressal, vehicles, and daily work media.'}
                </p>
              </div>

              <div className="pt-5 mt-6 border-t border-slate-100 flex items-center justify-between text-xs sm:text-sm font-bold text-[#1e3a5f] group-hover:text-[#1d63b8] transition-colors">
                <span>{isHi ? 'डैशबोर्ड खोलें' : 'Open Dashboard'}</span>
                <span className="w-9 h-9 rounded-full bg-[#dce8f8] text-[#1e3a5f] group-hover:bg-[#1d63b8] group-hover:text-white flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </button>

            {/* OPTION 2: RENTAL PORTAL (Warm Saffron/Orange Left Accent) */}
            <button
              type="button"
              onClick={() => navigate('/rental/admin/dashboard')}
              className="group text-left bg-white rounded-xl border border-slate-200/80 border-l-[7px] border-l-[#e0823d] hover:border-l-[#c96a26] p-6 sm:p-7 shadow-md hover:shadow-xl transition-all duration-200 flex flex-col justify-between cursor-pointer"
            >
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 group-hover:text-[#c96a26] transition-colors">
                  {isHi
                    ? 'वाणिज्यिक परिसंपत्ति एवं किराया पोर्टल'
                    : 'Commercial Asset & Rental Portal'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
                  {isHi
                    ? 'दुकान/संपत्ति प्रबंधन, किरायेदार पंजीकरण, बिलिंग व वसूली, राजस्व बहीखाता, ऑडिट लॉग और सूचना।'
                    : 'Shops & properties, tenant registry, rent billing & collections, ledger, audit trail, notices.'}
                </p>
              </div>

              <div className="pt-5 mt-6 border-t border-slate-100 flex items-center justify-between text-xs sm:text-sm font-bold text-[#1e3a5f] group-hover:text-[#c96a26] transition-colors">
                <span>{isHi ? 'डैशबोर्ड खोलें' : 'Open Dashboard'}</span>
                <span className="w-9 h-9 rounded-full bg-[#dce8f8] text-[#1e3a5f] group-hover:bg-[#e0823d] group-hover:text-white flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </button>
          </div>
        </main>

        {/* Bottom Copyright Strip over the Dark Navy Wave */}
        <footer className="mt-auto w-full py-2.5 sm:py-3 px-4 text-center text-[11px] sm:text-xs font-medium text-white/95 bg-[#041c4e]/90 sm:bg-transparent tracking-wide">
          {isHi
            ? '© जिला पंचायत अल्मोड़ा, पंचायती राज विभाग, उत्तराखण्ड शासन'
            : '© Zila Panchayat Almora, Department of Panchayati Raj, Government of Uttarakhand'}
        </footer>
      </div>
    </div>
  );
};

export default AdminPortalHubPage;
