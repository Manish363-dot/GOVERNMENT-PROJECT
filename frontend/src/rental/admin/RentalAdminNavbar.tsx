import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TopBarLogos } from '@/components/TopBarLogos';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useTranslation } from 'react-i18next';
import { Menu, LogOut, ArrowLeft, PanelLeftOpen, Calendar } from 'lucide-react';

interface RentalAdminNavbarProps {
  onMobileMenuToggle?: () => void;
  showMobileToggle?: boolean;
  showPortalSwitch?: boolean;
  showDateTime?: boolean;
  onLogout?: () => void;
  desktopSidebarClosed?: boolean;
  onDesktopSidebarExpand?: () => void;
}

const formatLiveDateTime = (d: Date): string => {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const hh = String(hours).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${minutes} ${ampm}`;
};

export const RentalAdminNavbar: React.FC<RentalAdminNavbarProps> = ({
  onMobileMenuToggle,
  showMobileToggle = true,
  showPortalSwitch = true,
  showDateTime = false,
  onLogout,
  desktopSidebarClosed = false,
  onDesktopSidebarExpand,
}) => {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language === 'hi' || Boolean(i18n.language?.startsWith('hi'));
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    if (!showDateTime) return;
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [showDateTime]);

  return (
    <>
      {/* ───────────────────────────────────────────────────────────────────────
          Official Government Logos Top Strip (Stable, No Flickering)
      ──────────────────────────────────────────────────────────────────────── */}
      <div className="w-full select-none bg-[#faf8f5] border-b border-slate-200/80">
        <TopBarLogos variant="public" />
      </div>

      {/* ───────────────────────────────────────────────────────────────────────
          Sticky Header - Official Government Strip
      ──────────────────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 w-full select-none flex flex-col shadow-xs">
        <div className="bg-navy-900 text-slate-200 text-[11px] py-1.5 px-2.5 sm:px-4 lg:px-6 border-b border-navy-800 shadow-sm">
          <div className="max-w-[1700px] mx-auto flex items-center justify-between gap-2">
            {/* Left: State Badge & Department (Drawer toggle on <lg) */}
            <div className="flex items-center gap-1.5 sm:gap-2 font-medium min-w-0">
              {showMobileToggle && (
                <button
                  type="button"
                  onClick={onMobileMenuToggle}
                  className="lg:hidden p-1 rounded hover:bg-navy-800 text-slate-300 mr-0.5 shrink-0 cursor-pointer"
                  title={isHi ? 'मेनू' : 'Menu'}
                >
                  <Menu className="w-4 h-4 text-amber-400" />
                </button>
              )}
              {desktopSidebarClosed && onDesktopSidebarExpand && (
                <button
                  type="button"
                  onClick={onDesktopSidebarExpand}
                  className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-navy-800 hover:bg-navy-700 text-amber-300 border border-amber-400/40 text-[11px] font-bold transition cursor-pointer mr-1 shrink-0"
                  title={isHi ? 'साइडबार खोलें' : 'Open Menu'}
                >
                  <PanelLeftOpen className="w-3.5 h-3.5 text-amber-400" />
                  <span>{isHi ? 'मेनू खोलें' : 'Open Menu'}</span>
                </button>
              )}
              <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-ukgreen-900/60 text-emerald-300 text-[9.5px] sm:text-[10px] font-semibold tracking-wide uppercase border border-emerald-700/40 whitespace-nowrap truncate max-w-[130px] min-[380px]:max-w-none">
                {t('nav.govBadgeHi', 'उत्तराखण्ड शासन')}
              </span>
              {showDateTime && (
                <>
                  <span className="hidden sm:inline text-slate-400">|</span>
                  <span className="inline-flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-0.5 rounded-full bg-emerald-950/75 text-emerald-200 text-[9.5px] sm:text-[11px] font-semibold tracking-wide border border-emerald-700/50 whitespace-nowrap tabular-nums">
                    <Calendar className="w-3 h-3 text-emerald-400 shrink-0" />
                    <span>{formatLiveDateTime(now)}</span>
                  </span>
                </>
              )}
              <span className="hidden xl:inline text-slate-300">|</span>
              <span className={`${showDateTime ? 'hidden md:inline' : 'hidden sm:inline'} text-slate-300 font-semibold truncate`}>
                {!showPortalSwitch
                  ? isHi
                    ? 'एडमिन पैनल (Admin Panel)'
                    : 'Admin Panel'
                  : isHi
                    ? 'वाणिज्यिक परिसंपत्ति एवं किराया प्रबंधन प्रकोष्ठ'
                    : 'Commercial Asset & Rental Management Cell'}
              </span>
            </div>

            {/* Right: Switch Portal + Language Switcher + Logout Button */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 text-slate-300 shrink-0">
              {showPortalSwitch && (
                <Link
                  to="/portal-select"
                  className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-md bg-navy-800/80 hover:bg-navy-700 text-amber-300 border border-slate-700/70 text-[11px] font-bold transition whitespace-nowrap"
                  title={isHi ? 'पोर्टल चुनें (SWM / Rental)' : 'Switch Portal (SWM / Rental)'}
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">
                    {isHi ? 'पोर्टल बदलें' : 'Switch Portal'}
                  </span>
                </Link>
              )}
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 px-2 sm:px-3 py-1 rounded-md bg-red-900/70 hover:bg-red-800 text-red-100 border border-red-700/70 text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
                  title={isHi ? 'लॉगआउट' : 'Logout'}
                >
                  <LogOut className="w-3.5 h-3.5 text-red-300 shrink-0" />
                  <span className="hidden min-[400px]:inline">{isHi ? 'लॉगआउट' : 'Logout'}</span>
                </button>
              )}
              <LanguageSwitcher />
            </div>
          </div>
        </div>
      </header>
    </>
  );
};

export default RentalAdminNavbar;
