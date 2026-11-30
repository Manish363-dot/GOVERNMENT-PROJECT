import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Mail, MapPin, Facebook } from 'lucide-react';
import { PANCHAYATI_RAJ_LOGO_URL } from './TopBarLogos';
import { cn } from '@/lib/utils';

const FACEBOOK_PAGE_URL = 'https://www.facebook.com/profile.php?id=61595890664499';

export const Footer = React.memo(() => {
  const { i18n } = useTranslation();
  const [showDeveloperContact, setShowDeveloperContact] = useState(false);
  const isHi = i18n.language === 'hi';

  const navLinks = React.useMemo(() => [
    { label: isHi ? 'मुख्य पृष्ठ' : 'Home', href: '/' },
    { label: isHi ? 'परिचय' : 'About Us', href: '#about-zp' },
    { label: isHi ? 'हमारी पहल' : 'Our Initiative', href: '/our-initiative' },
    { label: isHi ? 'विज़न और मिशन' : 'Vision & Mission', href: '/vision-mission' },
    { label: isHi ? 'अधिकारी विवरण' : 'Staff Directory', href: '/staff-directory' },
    { label: isHi ? 'ठोस अपशिष्ट प्रबन्धन' : 'SWM Portal', href: '/safai-portal' },
    { label: isHi ? 'किराया प्रबंधन पोर्टल' : 'Rental Portal', href: '/rental-portal' },
    { label: isHi ? 'किराया स्थिति जांचें' : 'Check Rent Status', href: '/rental/check-status' },
    { label: isHi ? 'उपलब्ध दुकानें' : 'Available Shops', href: '/rental/available-shops' },
    { label: isHi ? '11 विकासखण्ड' : '11 Blocks', href: '/blocks' },
    { label: isHi ? 'हमारा मीडिया' : 'Our Media', href: '/media' },
    { label: isHi ? 'सूचनाएं एवं अपडेट' : 'Notices & Updates', href: '/#Notices' },
    { label: isHi ? 'नवीनतम सूचनाएं' : 'Latest Notifications', href: '/#updates' },
    { label: isHi ? 'दैनिक कार्य' : 'Daily Work', href: '/#blogs' },
    { label: isHi ? 'शिकायत दर्ज करें' : 'Register Complaint', href: '/complaint' },
    { label: isHi ? 'कचरा पृथक्करण नियम' : 'Waste Segregation', href: '/safai-portal#waste-protocol' },
    { label: isHi ? 'शासकीय उपविधि एवं नियम' : 'Bylaws & Rules', href: '/bylaws' },
    { label: isHi ? 'स्वच्छता शपथ' : 'Swachhata Pledge', href: '/safai-portal#pledge' }
  ], [isHi]);

  return (
    <footer className="relative z-20 bg-navy-950 text-white font-sans">
      {/* Tricolor top ribbon */}
      <div className="uk-tricolor-line" />

      {/* Horizontal divider with Dept Name & Official Social Handle */}
      <div className="border-b border-navy-800 bg-navy-900/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img src={PANCHAYATI_RAJ_LOGO_URL} alt="Zila Panchayat Logo" className="w-8 h-8 object-contain rounded bg-white p-0.5 border border-slate-300 shrink-0" />
            <div>
              <p className={cn(
                "text-[10px] font-semibold text-amber-400 uppercase leading-none",
                isHi ? "tracking-normal" : "tracking-widest"
              )}>
                {isHi ? 'उत्तराखंड सरकार • पंचायती राज विभाग' : 'Govt. of Uttarakhand • Panchayati Raj Department'}
              </p>
              <p className="font-poppins text-sm sm:text-base font-bold text-white leading-tight mt-0.5">
                {isHi ? 'जिला पंचायत अल्मोड़ा' : 'Zila Panchayat Almora'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main 3-Column Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-10">

          {/* Col 1: About Portal */}
          <div className="md:col-span-4 lg:col-span-4 space-y-3.5">
            <h4 className={cn(
              "text-sm sm:text-base font-bold text-amber-400 uppercase border-b border-navy-800 pb-2 mb-4",
              isHi ? "tracking-normal" : "tracking-wider"
            )}>
              {isHi ? 'पोर्टल के बारे में' : 'About This Portal'}
            </h4>
            <p className="text-sm sm:text-[14.5px] text-slate-300 leading-relaxed">
              {isHi
                ? 'जिला पंचायत अल्मोड़ा का आधिकारिक पोर्टल डिजिटल सुविधाएँ, कर एवं संपत्ति प्रबंधन, सार्वजनिक सूचनाएँ तथा जनशिकायत निवारण सेवाएँ प्रदान करता है। इसका उद्देश्य पारदर्शी, कुशल और सुलभ प्रशासन के माध्यम से नागरिकों को बेहतर सेवाएँ उपलब्ध कराना है।'
                : 'Official portal of Zila Panchayat Almora, providing essential digital facilities, tax and property management, public information, and citizen grievance redressal to promote transparent, efficient, and accessible governance.'}
            </p>
            <div className="flex items-center gap-2 text-xs sm:text-sm text-emerald-400 font-semibold italic pt-1">
              <span>{isHi ? '“डिजिटल उत्तराखंड • सशक्त उत्तराखंड”' : '"Digital Uttarakhand • Stronger Uttarakhand"'}</span>
            </div>

            <p className="text-xs sm:text-sm italic text-amber-300 font-medium">
              {isHi ? '“स्वच्छ भारत • स्वच्छ देवभूमि”' : '"Swachh Bharat • Swachh Devbhoomi"'}
            </p>
          </div>

          {/* Col 2: Quick Navigation */}
          <div className="md:col-span-5 lg:col-span-5">
            <h4 className={cn(
              "text-sm sm:text-base font-bold text-amber-400 uppercase border-b border-navy-800 pb-2 mb-4",
              isHi ? "tracking-normal" : "tracking-wider"
            )}>
              {isHi ? 'त्वरित लिंक' : 'Quick Links'}
            </h4>
            <ul className="grid grid-cols-2 gap-y-2.5 sm:gap-y-3 gap-x-3 sm:gap-x-6 lg:gap-x-8">
              {navLinks.map((link) => (
                <li key={link.href} className="min-w-0">
                  {link.href.startsWith('/#') ? (
                    <a
                      href={link.href}
                      className="text-xs sm:text-sm text-slate-300 hover:text-white transition-colors flex items-start gap-1.5 sm:gap-2 group leading-snug"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-600 group-hover:bg-amber-400 transition-colors shrink-0 mt-1 sm:mt-1.5" />
                      <span className="break-words min-w-0">{link.label}</span>
                    </a>
                  ) : (
                    <Link
                      to={link.href}
                      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                      className="text-xs sm:text-sm text-slate-300 hover:text-white transition-colors flex items-start gap-1.5 sm:gap-2 group leading-snug"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-600 group-hover:bg-amber-400 transition-colors shrink-0 mt-1 sm:mt-1.5" />
                      <span className="break-words min-w-0">{link.label}</span>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Col 3: Contact & Helpline */}
          <div className="md:col-span-3 lg:col-span-3">
            <h4 className={cn(
              "text-sm sm:text-base font-bold text-amber-400 uppercase border-b border-navy-800 pb-2 mb-4",
              isHi ? "tracking-normal" : "tracking-wider"
            )}>
              {isHi ? 'संपर्क एवं हेल्पलाइन' : 'Contact & Helpline'}
            </h4>

            {/* Toll-free highlight */}
            <div className="bg-navy-900 border border-amber-500/40 rounded-lg p-3.5 sm:p-4 mb-4">
              <p className={cn(
                "text-xs font-bold uppercase text-amber-400 mb-1",
                isHi ? "tracking-normal" : "tracking-wider"
              )}>
                {isHi ? 'टोल-फ्री हेल्पलाइन' : 'Toll-Free Helpline'}
              </p>
              <p className="font-mono font-bold text-white text-xl sm:text-2xl tracking-wide">+91 9456790163</p>
              <p className="text-xs text-slate-300 mt-1">
                {isHi ? 'सोम-शनि: सुबह 9 बजे से शाम 6 बजे तक' : 'Mon-Sat: 9:00 AM – 6:00 PM'}
              </p>
            </div>

            <ul className="space-y-3 text-xs sm:text-sm text-slate-300">
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="font-mono text-xs sm:text-sm break-all">ama@zilapanchayatalmora.in</span>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <span className="text-xs sm:text-sm leading-relaxed">
                  {isHi
                    ? ' धारानौला जिला पंचायत अल्मोड़ा, उत्तराखंड - 263601'
                    : 'Dharanaula Zila Panchayat Almora, Uttarakhand - 263601'}
                </span>
              </li>
            </ul>

            {/* Official Social Media Connection */}
            <div className="pt-3.5 mt-3.5 border-t border-navy-800/80">
              <p className={cn(
                "text-[11px] sm:text-xs font-bold text-amber-400 uppercase mb-2",
                isHi ? "tracking-normal" : "tracking-wider"
              )}>
                {isHi ? 'सोशल मीडिया पर जुड़ें' : 'Connect With Us'}
              </p>
              <a
                href={FACEBOOK_PAGE_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={isHi ? 'जिला पंचायत अल्मोड़ा आधिकारिक फेसबुक पेज' : 'Zila Panchayat Almora Official Facebook Page'}
                className="flex items-center gap-2.5 p-2 rounded-lg bg-navy-900/90 hover:bg-[#1877F2]/20 border border-slate-700/60 hover:border-[#1877F2]/60 text-slate-200 hover:text-white transition-all duration-200 group w-full shadow-xs"
              >
                <div className="w-8 h-8 rounded-md bg-[#1877F2] text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-xs">
                  <Facebook className="w-4 h-4 fill-white text-white" />
                </div>
                <div className="flex flex-col text-left min-w-0">
                  <span className="text-xs font-bold text-white group-hover:text-amber-300 transition-colors leading-snug truncate">
                    {isHi ? 'जिला पंचायत अल्मोड़ा' : 'Zila Panchayat Almora'}
                  </span>
                </div>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Policy Bar */}
      <div className="border-t border-navy-900 bg-navy-900/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 sm:gap-x-3 gap-y-1">
            <span className="flex items-center gap-2 sm:gap-3">
              <Link
                to="/about-website"
                className="text-[11px] text-slate-300 hover:text-amber-300 transition-colors hover:underline"
              >
                {isHi ? 'इस पोर्टल के बारे में' : 'About This Website'}
              </Link>
              <span className="text-navy-700 text-[10px]">|</span>
            </span>
            <span className="flex items-center gap-2 sm:gap-3">
              <Link
                to="/terms-of-use"
                className="text-[11px] text-slate-300 hover:text-amber-300 transition-colors hover:underline"
              >
                {isHi ? 'उपयोग की शर्तें' : 'Terms of Use'}
              </Link>
              <span className="text-navy-700 text-[10px]">|</span>
            </span>
            <span className="flex items-center gap-2 sm:gap-3">
              <Link
                to="/website-policy"
                className="text-[11px] text-slate-300 hover:text-amber-300 transition-colors hover:underline"
              >
                {isHi ? 'वेबसाइट नीति' : 'Website Policy'}
              </Link>
              <span className="text-navy-700 text-[10px]">|</span>
            </span>
            <span className="flex items-center gap-2 sm:gap-3">
              <Link
                to="/sitemap"
                className="text-[11px] text-slate-300 hover:text-amber-300 transition-colors hover:underline"
              >
                {isHi ? 'साइट मैप' : 'Site Map'}
              </Link>
              <span className="text-navy-700 text-[10px]">|</span>
            </span>
            <Link
              to="/contact"
              className="text-[11px] text-slate-300 hover:text-amber-300 transition-colors hover:underline"
            >
              {isHi ? 'संपर्क' : 'Contact Us'}
            </Link>
          </div>
          <p className="text-[10px] text-slate-400 shrink-0">
            © {new Date().getFullYear()} {isHi ? 'जिला पंचायत अल्मोड़ा • उत्तराखंड सरकार' : 'District Panchayat Almora • Govt. of Uttarakhand'}
          </p>
        </div>

        {/* Developer Programme */}
        <div className="border-t border-navy-900 py-2 text-center px-4">
          <p className="text-[10px] text-slate-400 flex items-center justify-center gap-1.5 flex-wrap">
            {isHi
              ? 'डिज़ाइन, विकास, होस्टिंग एवं प्रबंधन जिला पंचायत विभाग, अल्मोड़ा, उत्तराखंड द्वारा।'
              : 'Design, Development, Hosting and Managed by Department Of Zila Panchayat Almora, Uttarakhand'}
          </p>
        </div>
      </div>
    </footer>
  );
});
