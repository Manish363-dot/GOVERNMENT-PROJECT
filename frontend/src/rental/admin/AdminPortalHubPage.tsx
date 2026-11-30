import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { RentalAdminNavbar } from './RentalAdminNavbar';
import { isAdminPortalHost } from '@/utils/domain';
import { Truck, Building2, ArrowRight, ShieldCheck } from 'lucide-react';

export const AdminPortalHubPage: React.FC = () => {
  const { language } = useLanguage();
  const isHi = language === 'hi';
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const isSuperAdmin =
    user?.role === 'SUPER_ADMIN' ||
    user?.adminRole === 'SUPER_ADMIN' ||
    user?.mobile === '9412000001' ||
    user?.identifier === '9412000001';

  const handleLogout = () => {
    logout();
    navigate(isAdminPortalHost() ? '/' : '/login', { replace: true });
  };

  return (
    <div className="min-h-screen w-full bg-[#eef1f6] flex flex-col font-sans text-slate-800">
      <RentalAdminNavbar
        showMobileToggle={false}
        showPortalSwitch={false}
        onLogout={handleLogout}
      />

      <main className="flex-1 flex flex-col justify-center max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* Welcome / Officer Identity Strip */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 mb-6 sm:mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight pt-1">
              {isHi
                ? `स्वागत है, ${user?.name || 'अधिकारी'}`
                : `Welcome, ${user?.name || 'Officer'}`}
            </h1>
          </div>
        </div>

        {/* 2 Separate Portal Selection Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* OPTION 1: SWM PORTAL */}
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="group text-left bg-white rounded-2xl border-2 border-slate-200 hover:border-emerald-600 p-6 sm:p-7 shadow-xs hover:shadow-xl transition-all duration-200 flex flex-col justify-between cursor-pointer"
          >
            <div className="space-y-4">
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 group-hover:text-emerald-800 transition-colors">
                  {isHi
                    ? 'सफ़ाई एवं वाहन प्रबंधन पोर्टल'
                    : 'SWM & Fleet Management Portal'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                  {isHi
                    ? 'वाहन लाइव GPS ट्रैकिंग, रूट इतिहास व रीप्ले, नागरिक शिकायत निवारण, वाहन रजिस्टर और दैनिक कार्य मीडिया प्रबंधन।'
                    : 'Live GPS fleet tracking, route history replay, citizen grievance redressal, vehicles, and daily work media.'}
                </p>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-slate-100 flex items-center justify-between text-xs sm:text-sm font-bold text-emerald-700 group-hover:text-emerald-800">
              <span>{isHi ? 'डैशबोर्ड खोलें' : 'Open Dashboard'}</span>
              <span className="w-9 h-9 rounded-xl bg-emerald-50 group-hover:bg-emerald-600 group-hover:text-white flex items-center justify-center transition-colors">
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </div>
          </button>

          {/* OPTION 2: RENTAL PORTAL */}
          <button
            type="button"
            onClick={() => navigate('/rental/admin/dashboard')}
            className="group text-left bg-white rounded-2xl border-2 border-slate-200 hover:border-[#0B3B60] p-6 sm:p-7 shadow-xs hover:shadow-xl transition-all duration-200 flex flex-col justify-between cursor-pointer"
          >
            <div className="space-y-4">
             

              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 group-hover:text-[#0B3B60] transition-colors">
                  {isHi
                    ? 'वाणिज्यिक परिसंपत्ति एवं किराया पोर्टल'
                    : 'Commercial Asset & Rental Portal'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                  {isHi
                    ? 'दुकान/संपत्ति प्रबंधन, किरायेदार पंजीकरण, बिलिंग व वसूली, राजस्व बहीखाता, ऑडिट लॉग और सूचना'
                    : 'Shops & properties, tenant registry, rent billing & collections, ledger, audit trail, notices'}
                </p>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-slate-100 flex items-center justify-between text-xs sm:text-sm font-bold text-[#0B3B60]">
              <span>{isHi ? 'डैशबोर्ड खोलें' : 'Open Dashboard'}</span>
              <span className="w-9 h-9 rounded-xl bg-blue-50 group-hover:bg-[#0B3B60] group-hover:text-white flex items-center justify-center transition-colors">
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </div>
          </button>
        </div>
      </main>
    </div>
  );
};

export default AdminPortalHubPage;
