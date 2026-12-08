import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
} from 'lucide-react';
import { useRentalComingSoon } from '@/contexts/RentalComingSoonContext';

const S3_BUCKET = import.meta.env.VITE_AWS_S3_BUCKET_URL;

// Clean S3 background image for Safai Portal card preview (without baked-in English text)
export const SAFAI_PORTAL_CARD_IMG = `${S3_BUCKET}/portal-logos/swm-bg.webp`;

export const ZilaServicesHubSection = React.memo(() => {
  const { i18n } = useTranslation();
  const { openRentalComingSoon } = useRentalComingSoon();
  const isHi = i18n.language === 'hi';

  return (
    <section id="services-hub" className="py-14 sm:py-20 bg-slate-50 border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Section Header */}
        <div className="pt-6 sm:pt-8 mb-8 sm:mb-10">
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight font-poppins">
            {isHi ? 'डिजिटल पोर्टल' : 'Digital Portals'}
          </h2>
          <div className="h-1 w-20 bg-amber-400 rounded-full mt-3 mb-6" />

        </div>

        {/* 2 Primary Featured Portal Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8 mb-12">

          {/* PORTAL 1: SAFAI PORTAL (Active & Live) */}
          <div className="bg-gradient-to-br from-emerald-900 via-teal-950 to-slate-900 text-white rounded-2xl p-4 min-[380px]:p-6 sm:p-8 border border-emerald-500/30 shadow-lg relative overflow-hidden flex flex-col justify-between group">
            <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />
            <div>
              <div className="flex items-center gap-3 mb-3">
                <h3 className="text-xl sm:text-2xl font-bold text-white group-hover:text-emerald-300 transition-colors">
                  {isHi ? 'ठोस अपशिष्ट प्रबंधन एवं सफाई पोर्टल' : 'Solid Waste Management & Safai Portal'}
                </h3>
              </div>

              <p className="text-slate-200 text-sm leading-relaxed mb-4">
                {isHi
                  ? 'जनपद अल्मोड़ा के ग्रामीण व उपनगरीय क्षेत्रों में कचरा संकलन, शिकायत पंजीकरण, जीपीएस वाहन लाइव ट्रैकिंग, कचरा पृथक्करण दिशा-निर्देश, एवं स्वच्छता शपथ प्रणाली।'
                  : 'District-wide rural waste collection, live GPS sanitation fleet tracking, instant citizen grievance registration & tracking, and Swachhata pledge.'}
              </p>
            </div>

            {/* Middle Safai Hero Preview Banner (Live Bilingual, Matches Rental Card Style) */}
            <div className="flex-1 flex flex-col justify-end my-4 sm:my-5">
              <Link
                to="/safai-portal"
                aria-label={isHi ? 'ठोस अपशिष्ट प्रबंधन एवं सफाई पोर्टल खोलें' : 'Open Safai Portal'}
                className="flex items-center w-full min-h-[10rem] h-auto py-3 sm:py-0 sm:h-48 rounded-xl overflow-hidden border border-emerald-500/25 bg-white shadow-inner relative group/img select-none"
              >
                {/* Right-bottom anchored clean SWM truck & hills background */}
                <img
                  src={SAFAI_PORTAL_CARD_IMG}
                  alt={isHi ? 'ठोस अपशिष्ट प्रबंधन एवं सफाई पोर्टल' : 'Safai Portal Preview'}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover object-right-bottom transition-transform duration-300 group-hover/img:scale-[1.01]"
                />

                {/* Smooth Left White Fog (Matches Rental Card Preview) */}
                <div
                  className="absolute inset-0 pointer-events-none bg-[linear-gradient(to_right,#ffffff_0%,#ffffff_58%,rgba(255,255,255,0.92)_74%,rgba(255,255,255,0.48)_90%,rgba(255,255,255,0.18)_100%)] sm:bg-[linear-gradient(to_right,#ffffff_0%,#ffffff_36%,rgba(255,255,255,0.95)_44%,rgba(255,255,255,0.62)_52%,rgba(255,255,255,0.15)_60%,transparent_67%)] lg:max-xl:bg-[linear-gradient(to_right,#ffffff_0%,#ffffff_48%,rgba(255,255,255,0.94)_60%,rgba(255,255,255,0.55)_74%,transparent_88%)]"
                />

                {/* Left-Aligned Live Bilingual Mini Hero Content */}
                <div className="relative z-10 h-full flex flex-col justify-center px-3 sm:px-5 max-w-[84%] sm:max-w-[68%] xl:max-w-[64%]">
                  <div className="font-extrabold leading-[1.2] tracking-tight text-[#0b2447] text-[10.5px] min-[380px]:text-[11.5px] sm:text-[13px] lg:max-xl:text-[12px] xl:text-[14.5px] mb-2 sm:mb-3">
                    {isHi ? (
                      <>
                        <span className="block min-[360px]:whitespace-nowrap">ठोस अपशिष्ट प्रबंधन एवं</span>
                        <span className="block min-[360px]:whitespace-nowrap">नागरिक शिकायत निवारण पोर्टल</span>
                      </>
                    ) : (
                      <>
                        <span className="block min-[360px]:whitespace-nowrap">Solid Waste Management &amp;</span>
                        <span className="block min-[360px]:whitespace-nowrap">Citizen Grievance Portal</span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-col items-start gap-1 min-[480px]:flex-row min-[480px]:items-center sm:gap-2 lg:max-xl:flex-wrap">
                    <span className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md border border-emerald-400/50 bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-700 px-2 xl:px-2.5 py-1 xl:py-1.5 text-[7px] sm:text-[7.5px] xl:text-[8.5px] font-bold text-white shadow-sm">
                      <span>{isHi ? 'स्वच्छता शपथ लें' : 'Take Swachhata Pledge'}</span>
                      <ArrowRight className="w-2.5 h-2.5 shrink-0" />
                    </span>

                    <span className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md border border-blue-400/40 bg-gradient-to-r from-blue-700 via-blue-800 to-[#0b1b36] px-2 xl:px-2.5 py-1 xl:py-1.5 text-[7px] sm:text-[7.5px] xl:text-[8.5px] font-bold text-white shadow-sm">
                      <span>{isHi ? 'दुकान आवंटन एवं किराया पोर्टल' : 'Asset & Rental Portal'}</span>
                      <ArrowRight className="w-2.5 h-2.5 shrink-0" />
                    </span>
                  </div>
                </div>
              </Link>
            </div>

            {/* Quick Actions */}
            <div className="pt-4 border-t border-emerald-800/60 flex flex-wrap items-center gap-3">
              <Link
                to="/safai-portal"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs sm:text-sm hover:bg-emerald-400 transition-colors shadow-md"
              >
                <span>{isHi ? 'सफाई पोर्टल में प्रवेश करें' : 'Open Safai Portal'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* PORTAL 2: COMMERCIAL RENTAL & LEASE */}
          <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-4 min-[380px]:p-6 sm:p-8 border border-indigo-500/30 shadow-lg relative overflow-hidden flex flex-col justify-between group">
            <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />

            <div>
              <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
                <h3 className="text-xl sm:text-2xl font-bold text-white group-hover:text-indigo-300 transition-colors">
                  {isHi ? 'दुकान आवंटन, संपत्ति एवं किराया प्रबंधन पोर्टल' : 'Commercial Asset, Shop Allotment & Rental Management Portal'}
                </h3>

              </div>

              <p className="text-slate-300 text-sm leading-relaxed mb-4">
                {isHi
                  ? 'जिला पंचायत अल्मोड़ा की रिक्त दुकानों, भूमि, गैरेज एवं अन्य संपत्तियों को किराये पर उपलब्ध कराने, ऑनलाइन आवेदन, किरायेदारी प्रबंधन और किराया भुगतान की प्रक्रिया को सरल, पारदर्शी एवं सुविधाजनक बनाने के लिए एक डिजिटल पहल।'
                  : 'A digital initiative by the District Panchayat Almora to simplify, ensure transparency, and facilitate the process of renting out vacant shops, lands, garages, and other properties. It allows for online applications, tenancy management, and rent payments.'}
              </p>
            </div>

            {/* Middle Rental Hero Preview Banner (Matches Safai Portal Card Style) */}
            <div className="flex-1 flex flex-col justify-end my-4 sm:my-5">
              <Link
                to="/rental-portal"
                aria-label={isHi ? 'किराया प्रबंधन पोर्टल खोलें' : 'Open Rental Management Portal'}
                className="flex items-center w-full min-h-[10rem] h-auto py-3 sm:py-0 sm:h-48 rounded-xl overflow-hidden border border-indigo-400/30 bg-white shadow-inner relative group/rental select-none"
              >
                {/* Right-anchored Rental Hero Background */}
                <img
                  src="/rental-hero-bg.webp"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.src.endsWith('/rental-hero-bg.jpg')) {
                      img.src = '/rental-hero-bg.jpg';
                    }
                  }}
                  alt={isHi ? 'दुकान आवंटन एवं किराया प्रबंधन पोर्टल' : 'Rental Portal Preview'}
                  loading="lazy"
                  className="absolute right-0 inset-y-0 h-full w-full object-cover object-right transition-transform duration-300 group-hover/rental:scale-[1.01]"
                />

                {/* Smooth Left White Fog (Responsive on mobile/laptop/desktop) */}
                <div
                  className="absolute inset-0 pointer-events-none bg-[linear-gradient(to_right,#ffffff_0%,#ffffff_58%,rgba(255,255,255,0.92)_74%,rgba(255,255,255,0.48)_90%,rgba(255,255,255,0.18)_100%)] sm:bg-[linear-gradient(to_right,#ffffff_0%,#ffffff_36%,rgba(255,255,255,0.95)_44%,rgba(255,255,255,0.62)_52%,rgba(255,255,255,0.15)_60%,transparent_67%)] lg:max-xl:bg-[linear-gradient(to_right,#ffffff_0%,#ffffff_48%,rgba(255,255,255,0.94)_60%,rgba(255,255,255,0.55)_74%,transparent_88%)]"
                />

                {/* Left-Aligned Mini Hero Content */}
                <div className="relative z-10 h-full flex flex-col justify-center px-3 sm:px-5 max-w-[84%] sm:max-w-[68%] xl:max-w-[64%]">
                  <div className="font-extrabold leading-[1.2] tracking-tight text-[#0b2447] text-[10.5px] min-[380px]:text-[11.5px] sm:text-[13px] lg:max-xl:text-[12px] xl:text-[14.5px] mb-2 sm:mb-3">
                    {isHi ? (
                      <>
                        <span className="block min-[360px]:whitespace-nowrap">दुकान आवंटन, संपत्ति एवं</span>
                        <span className="block min-[360px]:whitespace-nowrap">किराया प्रबंधन पोर्टल</span>
                      </>
                    ) : (
                      <>
                        <span className="block min-[360px]:whitespace-nowrap">Commercial Asset, Shop Allotment</span>
                        <span className="block min-[360px]:whitespace-nowrap">&amp; Rental Management Portal</span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-col items-start gap-1 min-[480px]:flex-row min-[480px]:items-center sm:gap-2 lg:max-xl:flex-wrap">
                    <span className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md border border-emerald-400/50 bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-700 px-2 xl:px-2.5 py-1 xl:py-1.5 text-[7px] sm:text-[7.5px] xl:text-[8.5px] font-bold text-white shadow-sm">
                      <span>{isHi ? 'किराया स्थिति जांचें' : 'Check Rent Status'}</span>
                      <ArrowRight className="w-2.5 h-2.5 shrink-0" />
                    </span>

                    <span className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md border border-blue-400/40 bg-gradient-to-r from-blue-700 via-blue-800 to-[#0b1b36] px-2 xl:px-2.5 py-1 xl:py-1.5 text-[7px] sm:text-[7.5px] xl:text-[8.5px] font-bold text-white shadow-sm">
                      <span>{isHi ? 'ठोस अपशिष्ट प्रबंधन प्रकोष्ठ' : 'Solid Waste Management Cell'}</span>
                      <ArrowRight className="w-2.5 h-2.5 shrink-0" />
                    </span>
                  </div>
                </div>
              </Link>
            </div>
            {/* Quick Actions */}
            <div className="pt-4 border-t border-indigo-800/60 flex flex-wrap items-center gap-3">
              <Link
                to="/rental-portal"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs sm:text-sm transition-colors shadow-md cursor-pointer active:scale-95"
              >
                <span>{isHi ? 'किराया पोर्टल में प्रवेश करें' : 'Open Rental Portal'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
});

ZilaServicesHubSection.displayName = 'ZilaServicesHubSection';

