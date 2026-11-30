import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../context/LanguageContext';

export const HeroSimple: React.FC = React.memo(() => {
  const { i18n } = useTranslation();
  const { language } = useLanguage();
  const isHi = (i18n.language === 'hi' || language === 'hi') && !i18n.language?.startsWith('en');

  return (
    <section className="relative w-full overflow-hidden border-b border-slate-200 bg-white min-h-[300px] sm:min-h-[330px] md:min-h-[350px] lg:min-h-[365px] flex items-center">
      {/* Right-anchored full-height banner so snow peaks, house roof, coins & key fit 100% inside compact hero height */}
      <img
        src="/rental-hero-bg.webp"
        onError={(e) => {
          const img = e.currentTarget;
          if (!img.src.endsWith('/rental-hero-bg.jpg')) {
            img.src = '/rental-hero-bg.jpg';
          }
        }}
        alt="Zila Panchayat Almora — Commercial Asset & Rental Management"
        className="absolute right-0 inset-y-0 h-full w-full sm:w-auto sm:min-w-[65%] object-cover object-right select-none pointer-events-none"
      />

      {/* Smooth left white fog feathering seamlessly over the image seam (Responsive across phone/tablet/desktop) */}
      <div
        className="absolute inset-0 pointer-events-none bg-[linear-gradient(to_right,rgba(255,255,255,0.96)_0%,rgba(255,255,255,0.93)_62%,rgba(255,255,255,0.76)_100%)] sm:bg-[linear-gradient(to_right,#ffffff_0%,#ffffff_54%,rgba(255,255,255,0.92)_68%,rgba(255,255,255,0.55)_84%,rgba(255,255,255,0.2)_100%)] lg:bg-[linear-gradient(to_right,#ffffff_0%,#ffffff_37%,rgba(255,255,255,0.95)_44%,rgba(255,255,255,0.65)_52%,rgba(255,255,255,0.18)_59%,transparent_66%)]"
      />

      {/* Left-aligned Heading & Action Buttons (Matches SWM Portal Hero) */}
      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 py-7 sm:px-8 sm:py-10 md:py-12 lg:px-14">
        <div className="flex flex-col max-w-[640px] lg:max-w-[700px]">
          <h1
            className={`mb-5 sm:mb-6 font-extrabold text-[#0b2447] text-[1.35rem] min-[375px]:text-[1.5rem] sm:text-[clamp(1.7rem,3.1vw,2.5rem)] ${
              isHi
                ? 'leading-[1.42] sm:leading-[1.38] tracking-normal'
                : 'leading-[1.25] sm:leading-[1.2] tracking-tight'
            }`}
          >
            {isHi ? (
              <>
                <span className="block sm:whitespace-nowrap">दुकान आवंटन, संपत्ति एवं</span>
                <span className="block sm:whitespace-nowrap">किराया प्रबंधन पोर्टल</span>
              </>
            ) : (
              <>
                <span className="block sm:whitespace-nowrap">Commercial Asset, Shop Allotment</span>
                <span className="block sm:whitespace-nowrap">&amp; Rental Management Portal</span>
              </>
            )}
          </h1>

          <div className="flex flex-col items-stretch gap-2.5 sm:gap-3 sm:flex-row sm:items-center w-full max-w-[580px]">
            <Link
              to="/rental/check-status"
              className="group relative flex flex-1 items-center justify-center gap-2 sm:gap-2.5 overflow-hidden whitespace-nowrap rounded-xl border border-emerald-400/50 bg-gradient-to-r from-emerald-600/90 via-emerald-700/90 to-teal-700/90 px-3.5 min-[380px]:px-4 lg:px-5 py-3 sm:py-3.5 text-xs min-[375px]:text-[13px] sm:text-xs md:text-sm font-bold text-white shadow-xl shadow-emerald-700/20 ring-1 ring-white/30 transition-all duration-300 hover:from-emerald-600 hover:via-emerald-700 hover:to-teal-700 hover:shadow-2xl active:scale-[0.99] cursor-pointer"
            >
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/25 via-white/5 to-transparent" />
              <span className="relative z-10 tracking-normal lg:tracking-wide shrink-0">
                {isHi ? 'किराया स्थिति जांचें' : 'Check Rent Status'}
              </span>
              <ArrowRight className="relative z-10 h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" />
            </Link>

            <Link
              to="/safai-portal"
              className="group relative flex flex-1 items-center justify-center gap-2 sm:gap-2.5 overflow-hidden whitespace-nowrap rounded-xl border border-blue-400/40 bg-gradient-to-r from-blue-700/95 via-blue-800/95 to-[#0b1b36]/95 px-3.5 min-[380px]:px-4 lg:px-5 py-3 sm:py-3.5 text-xs min-[375px]:text-[13px] sm:text-xs md:text-sm font-bold text-white shadow-xl shadow-blue-900/25 ring-1 ring-white/30 transition-all duration-300 hover:from-blue-600 hover:via-blue-700 hover:to-blue-900 hover:shadow-2xl active:scale-[0.99] cursor-pointer"
            >
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/25 via-white/5 to-transparent" />
              <span className="relative z-10 tracking-normal lg:tracking-wide shrink-0">
                {isHi ? 'ठोस अपशिष्ट प्रबंधन प्रकोष्ठ' : 'Solid Waste Management Cell'}
              </span>
              <ArrowRight className="relative z-10 h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
});

HeroSimple.displayName = 'HeroSimple';

export default HeroSimple;
