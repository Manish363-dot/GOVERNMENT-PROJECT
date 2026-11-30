import React, { useEffect, useState } from 'react';
import { Calendar, ExternalLink, Paperclip } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { api } from '@/services/api';
import { NoticeItem, NoticeListResponse, rentalNoticeApi } from '../services/rentalNotice.service';

export const NoticesSection: React.FC = () => {
  const { t, language } = useLanguage();
  const isHi = language === 'hi';

  const endpoint = '/rental/notices?category=PUBLIC&limit=20';
  const initialCached = api.peekCache<{ data: NoticeListResponse }>(endpoint)?.data?.data;

  const [notices, setNotices] = useState<NoticeItem[]>(initialCached || []);
  const [loading, setLoading] = useState(!initialCached);

  useEffect(() => {
    let active = true;
    rentalNoticeApi
      .listNotices({ category: 'PUBLIC', limit: 20 })
      .then((res) => {
        if (!active) return;
        const rows = (res?.data?.data || []).filter((n) => n.category === 'PUBLIC');
        setNotices(rows);
      })
      .catch(() => {
        // Keep currently loaded notices cleanly on transient error
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const formatNoticeDate = (iso: string) => {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  return (
    <section id="notices" className="py-10 sm:py-20 bg-white border-b border-slate-200 scroll-mt-24 sm:scroll-mt-28">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="pt-2 sm:pt-4 mb-6 sm:mb-10">
          <h2 className="text-xl min-[375px]:text-2xl sm:text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight leading-snug font-poppins">
            {t.notices.title}
          </h2>
          <div className="h-1 w-20 bg-emerald-400 rounded-full mt-3 mb-4" />
        </div>

        {/* Live Published Public Notices (Date + Description + Attached File) */}
        <div className="space-y-3">
          {loading ? (
            <div className="py-10 text-center text-slate-500 flex items-center justify-center gap-2 text-xs font-semibold">
              <span>{isHi ? 'सार्वजनिक सूचनाएं लोड हो रही हैं...' : 'Loading official notices...'}</span>
            </div>
          ) : notices.length === 0 ? (
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-8 text-center">
              <p className="text-sm font-bold text-slate-700">
                {isHi
                  ? 'वर्तमान में कोई सार्वजनिक सूचना / प्रशासनिक आदेश प्रकाशित नहीं है।'
                  : 'No public notices or administrative orders are published at the moment.'}
              </p>
            </div>
          ) : (
            notices.map((item) => (
              <div
                key={item.id}
                className="bg-slate-50 hover:bg-slate-100/80 rounded-xl p-4 sm:p-5 border border-slate-200 transition-colors flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 sm:gap-4"
              >
                <div className="space-y-1.5 flex-1 min-w-0 w-full">
                  <div className="inline-flex items-center gap-1.5 text-slate-500 text-xs font-medium">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <span>{formatNoticeDate(item.publishedAt)}</span>
                  </div>

                  <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed whitespace-pre-line break-words [overflow-wrap:anywhere]">
                    {item.message || item.title}
                  </p>
                </div>

                {item.attachmentUrl && (
                  <div className="flex items-center shrink-0 w-full sm:w-auto">
                    <a
                      href={item.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 text-[#0b1b36] border border-slate-300 font-semibold px-3.5 py-2.5 sm:py-2 rounded-lg text-xs shadow-xs transition"
                    >
                      <Paperclip className="w-3.5 h-3.5 text-[#0B3B60]" />
                      <span>{isHi ? 'संलग्न फ़ाइल देखें' : 'Attachment'}</span>
                      <ExternalLink className="w-3 h-3 text-slate-500" />
                    </a>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
};
