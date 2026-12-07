import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AdminLayout } from './AdminLayout';
import { useLanguage } from '../context/LanguageContext';
import { api } from '@/services/api';
import { rentalPaymentApi, AuditLedgerResponse, AuditRecord } from '../services/rentalPayment.service';
import { OfficialStatutoryReceipt } from '../components/OfficialStatutoryReceipt';
import { toAsciiDigits, transliterateToHindiManual } from '../utils/transliterate';
import {
  Search,
  Download,
  Printer,
  Calendar,
  Receipt,
  FileSpreadsheet,
  X,
  FileText,
  RefreshCw,
} from 'lucide-react';

const HI_MONTHS = [
  'जनवरी',
  'फ़रवरी',
  'मार्च',
  'अप्रैल',
  'मई',
  'जून',
  'जुलाई',
  'अगस्त',
  'सितंबर',
  'अक्टूबर',
  'नवंबर',
  'दिसंबर',
];

const formatHindiDate = (isoOrDate: string | Date): string => {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = HI_MONTHS[d.getMonth()] || '';
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
};

const formatHindiTime = (isoOrDate: string | Date): string => {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const period = h >= 12 ? 'अपराह्न' : 'पूर्वाह्न';
  const h12 = String(h % 12 || 12).padStart(2, '0');
  return `${h12}:${m} ${period}`;
};

const formatHindiTimestamp = (d: Date): string => {
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}, ${formatHindiTime(d)}`;
};

const formatHindiShopLabel = (rawShop?: string): string => {
  const trimmed = String(rawShop || '').trim();
  if (!trimmed) return '—';
  if (/^shop\s*[-#:]?\s*/i.test(trimmed)) {
    return trimmed.replace(/^shop\s*[-#:]?\s*/i, 'दुकान सं० ');
  }
  if (/^\d+$/.test(trimmed)) {
    return `दुकान सं० ${trimmed}`;
  }
  return trimmed;
};

const loadImage = (src: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

const jpegToPdfBlob = (jpegBytes: Uint8Array, imgWidth: number, imgHeight: number): Blob => {
  const pdfW = 595.28;
  const pdfH = Math.round((imgHeight / imgWidth) * pdfW * 100) / 100;

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let currentOffset = 0;

  const pushStr = (str: string) => {
    const bytes = encoder.encode(str);
    chunks.push(bytes);
    currentOffset += bytes.length;
  };

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    currentOffset += bytes.length;
  };

  const startObj = (id: number) => {
    offsets[id] = currentOffset;
    pushStr(`${id} 0 obj\n`);
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  startObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  startObj(2);
  pushStr('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  startObj(3);
  pushStr(
    `<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Im1 4 0 R >> >> /MediaBox [0 0 ${pdfW} ${pdfH}] /Contents 5 0 R >>\nendobj\n`
  );

  startObj(4);
  pushStr(
    `<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  const contentStream = `q ${pdfW} 0 0 ${pdfH} 0 0 cm /Im1 Do Q\n`;
  startObj(5);
  pushStr(`<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  const xrefOffset = currentOffset;
  pushStr('xref\n0 6\n0000000000 65535 f \n');
  for (let i = 1; i <= 5; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  return new Blob(chunks as unknown as BlobPart[], { type: 'application/pdf' });
};

const wrapTextLines = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] => {
  const clean = String(text || '—').trim();
  if (!clean) return ['—'];
  if (ctx.measureText(clean).width <= maxWidth) return [clean];

  const tokens = clean.includes(' ') ? clean.split(/\s+/) : clean.split('');
  const joiner = clean.includes(' ') ? ' ' : '';
  const lines: string[] = [];
  let current = '';

  for (const tok of tokens) {
    const candidate = current ? `${current}${joiner}${tok}` : tok;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(tok).width > maxWidth) {
        let sub = '';
        for (const ch of tok) {
          if (ctx.measureText(sub + ch).width <= maxWidth) {
            sub += ch;
          } else {
            if (sub) lines.push(sub);
            sub = ch;
          }
        }
        current = sub;
      } else {
        current = tok;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : ['—'];
};

export const RecordsAuditPage: React.FC = () => {
  const { language } = useLanguage();
  const isHi = language === 'hi';

  const now = new Date();
  const currentYear = now.getFullYear().toString();
  const currentMonth = `${currentYear}-${(now.getMonth() + 1).toString().padStart(2, '0')}`;

  const [yearFilter, setYearFilter] = useState(currentYear);
  const [monthFilter, setMonthFilter] = useState(currentMonth);
  const [dateFilter, setDateFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [translatingSearch, setTranslatingSearch] = useState(false);

  const initialAuditCache = api.peekCache<{ data: AuditLedgerResponse }>(
    `/rental/payments/audit?month=${currentMonth}&year=${currentYear}&limit=100`
  )?.data;
  const [loading, setLoading] = useState(!initialAuditCache);
  const [records, setRecords] = useState<AuditRecord[]>(initialAuditCache?.records || []);
  const [totalAmount, setTotalAmount] = useState(initialAuditCache?.totalAmount || 0);
  const [totalCount, setTotalCount] = useState(initialAuditCache?.total || 0);

  const [selectedReceipt, setSelectedReceipt] = useState<AuditRecord | null>(null);
  const [isStatementOpen, setIsStatementOpen] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const fetchRecords = async (force = false, searchOverride?: string) => {
    if (force) api.invalidateCache('/rental/payments/audit');
    if (force || records.length === 0) setLoading(true);
    const activeSearch = searchOverride !== undefined ? searchOverride : searchTerm;
    try {
      const res = await rentalPaymentApi.getAuditLedger({
        year: dateFilter ? undefined : yearFilter !== 'ALL' ? yearFilter : undefined,
        month: dateFilter ? undefined : monthFilter !== 'ALL' ? monthFilter : undefined,
        date: dateFilter || undefined,
        search: toAsciiDigits(activeSearch.trim()) || undefined,
        limit: 100,
      });

      if (res && res.data) {
        setRecords(res.data.records);
        setTotalAmount(res.data.totalAmount);
        setTotalCount(res.data.total);
      }
    } catch (err) {
      console.error('Failed to load audit records', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [yearFilter, monthFilter, dateFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchRecords();
  };

  const handleTransliterateSearch = async () => {
    if (!searchTerm.trim()) return;
    setTranslatingSearch(true);
    try {
      const converted = await transliterateToHindiManual(searchTerm);
      setSearchTerm(converted);
      await fetchRecords(false, converted);
    } finally {
      setTranslatingSearch(false);
    }
  };

  const formatCurrency = (amt: number) => {
    return '₹' + Number(amt || 0).toLocaleString('en-IN');
  };

  const formatHindiPaymentMode = (method: string) => {
    const upper = String(method || '').toUpperCase();
    if (upper === 'CASH') return 'नकद';
    if (upper === 'UPI') return 'यूपीआई';
    if (upper === 'CHEQUE_DD') return 'चेक / डीडी';
    if (upper === 'BANK_TRANSFER') return 'बैंक ट्रांसफर';
    if (upper === 'NEFT_RTGS') return 'एनईएफटी / आरटीजीएस';
    if (upper === 'POS_MACHINE') return 'पीओएस कार्ड';
    return 'ऑनलाइन';
  };

  const formatHindiBillingPeriod = (rawPeriod: string) => {
    if (!rawPeriod) return '—';
    const parts = rawPeriod
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return rawPeriod;
    return parts
      .map((part) => {
        const match = /^(\d{4})-(\d{2})$/.exec(part);
        if (!match) return part;
        const y = match[1];
        const mIdx = parseInt(match[2], 10) - 1;
        if (mIdx < 0 || mIdx > 11) return part;
        return `${HI_MONTHS[mIdx]} ${y}`;
      })
      .join(', ');
  };

  const getHindiPeriodLabel = () => {
    let base = '';
    if (dateFilter) {
      const dParts = dateFilter.split('-');
      const formattedD =
        dParts.length === 3 ? `${dParts[2]}/${dParts[1]}/${dParts[0]}` : dateFilter;
      base = `दिनांक ${formattedD}`;
    } else if (yearFilter === 'ALL') {
      base = 'समस्त वर्ष';
    } else if (monthFilter === 'ALL') {
      base = `वर्ष ${yearFilter} (संपूर्ण वर्ष)`;
    } else {
      const [yStr, mStr] = monthFilter.split('-');
      const mIdx = parseInt(mStr, 10) - 1;
      if (mIdx >= 0 && mIdx <= 11) {
        base = `${HI_MONTHS[mIdx]} ${yStr}`;
      } else {
        base = monthFilter;
      }
    }
    if (searchTerm.trim()) {
      return `${base} • खोज: "${searchTerm.trim()}"`;
    }
    return base;
  };

  const escapeCsvCell = (value: unknown): string => {
    const str = String(value ?? '').replace(/\r?\n/g, ' ').trim();
    return `"${str.replace(/"/g, '""')}"`;
  };

  // One-click CSV Export (UTF-8 BOM + RFC-4180 escaping so Hindi names & locations open cleanly in Excel)
  const exportToCSV = () => {
    if (records.length === 0) {
      alert(isHi ? 'डाउनलोड करने के लिए कोई रिकॉर्ड उपलब्ध नहीं है।' : 'No records available to export.');
      return;
    }

    const headers = isHi
      ? [
          'दिनांक एवं समय',
          'रसीद संख्या',
          'किरायेदार का नाम',
          'मोबाइल नंबर',
          'किरायेदार कोड',
          'दुकान संख्या',
          'स्थान / बाजार',
          'संपत्ति प्रकार',
          'बिल माह',
          'बिल संख्या',
          'राशि (INR)',
          'भुगतान माध्यम',
          'भुगतान संदर्भ',
        ]
      : [
          'Date & Time',
          'Receipt Number',
          'Tenant Name',
          'Tenant Mobile',
          'Tenant Code',
          'Shop Number',
          'Location',
          'Property Type',
          'Billing Period',
          'Bill Number',
          'Amount (INR)',
          'Payment Mode',
          'Payment Reference',
        ];

    const rows = records.map((r) => [
      new Date(r.date).toLocaleString('en-IN'),
      r.receiptNumber || '—',
      r.tenantName || '—',
      r.tenantMobile || '—',
      r.tenantCode || '—',
      r.shopNumber || '—',
      r.location || '—',
      r.propertyType || '—',
      r.billingMonth || '—',
      r.billNumber || '—',
      r.amount ?? 0,
      r.paymentMethod || '—',
      r.gatewayRef || r.paymentReference || '—',
    ]);

    const csvLines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((row) => row.map(escapeCsvCell).join(',')),
    ];
    const csvBlob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(csvBlob);
    const link = document.createElement('a');
    link.href = url;
    const periodLabel = dateFilter || monthFilter || yearFilter || 'All';
    link.download = `ZPA_Financial_Audit_Ledger_${periodLabel}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  // Group by payment method
  const onlineRecords = records.filter((r) => !['CASH', 'CHEQUE_DD'].includes(r.paymentMethod));
  const counterRecords = records.filter((r) => ['CASH', 'CHEQUE_DD'].includes(r.paymentMethod));
  const onlineCount = onlineRecords.length;
  const counterCount = counterRecords.length;
  const onlineSum = onlineRecords.reduce((acc, r) => acc + Number(r.amount || 0), 0);
  const counterSum = counterRecords.reduce((acc, r) => acc + Number(r.amount || 0), 0);
  const statementTotalSum = records.reduce((acc, r) => acc + Number(r.amount || 0), 0);

  const generatedTimestampHindi = formatHindiTimestamp(new Date());

  // One-click Official Audit Statement PDF Download (100% Pure Hindi, 8 Columns)
  const handleDownloadStatementPdf = async () => {
    setDownloadingPdf(true);
    try {
      const scale = 2;
      const W = 960;
      const padX = 36;
      const innerW = W - padX * 2; // 888px
      const fontBase = "'Noto Sans Devanagari', 'Segoe UI', Arial, sans-serif";

      // 8 Columns (Ref / Txn ID removed): S.No, Date & Time, Receipt No, Tenant & Mobile, Shop & Market, Billing Month, Mode, Amount
      const colWidths = [40, 112, 82, 180, 152, 154, 76, 92];
      const colX: number[] = [];
      let accX = padX;
      for (const w of colWidths) {
        colX.push(accX);
        accX += w;
      }

      // Measure wrapped rows using an offscreen context first
      const measureCanvas = document.createElement('canvas');
      const mCtx = measureCanvas.getContext('2d');
      if (!mCtx) return;
      mCtx.font = `bold 11px ${fontBase}`;

      const preparedRows = records.map((r, idx) => {
        const dateStr = formatHindiDate(r.date);
        const timeStr = formatHindiTime(r.date);

        const colLines: string[][] = [
          [String(idx + 1)],
          [dateStr, timeStr].filter(Boolean),
          wrapTextLines(mCtx, r.receiptNumber || '—', colWidths[2] - 10),
          [
            ...wrapTextLines(mCtx, r.tenantName || '—', colWidths[3] - 12),
            r.tenantMobile ? `मो०: ${r.tenantMobile}` : '',
          ].filter(Boolean),
          [
            ...wrapTextLines(mCtx, formatHindiShopLabel(r.shopNumber), colWidths[4] - 12),
            ...wrapTextLines(mCtx, r.location || '', colWidths[4] - 12),
          ].filter(Boolean),
          wrapTextLines(mCtx, formatHindiBillingPeriod(r.billingMonth), colWidths[5] - 12),
          wrapTextLines(mCtx, formatHindiPaymentMode(r.paymentMethod), colWidths[6] - 10),
          [`₹${Number(r.amount || 0).toLocaleString('en-IN')}`],
        ];

        const maxLines = Math.max(...colLines.map((l) => l.length), 1);
        const rowH = Math.max(38, maxLines * 15 + 12);
        return { colLines, rowH };
      });

      const headerRowH = 34;
      const totalRowH = 36;
      const bodyRowsH =
        preparedRows.length > 0
          ? preparedRows.reduce((s, r) => s + r.rowH, 0) + totalRowH
          : 44;

      const H = 290 + headerRowH + bodyRowsH + 150;
      const canvas = document.createElement('canvas');
      canvas.width = W * scale;
      canvas.height = H * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.scale(scale, scale);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);

      const [logoLeft, logoRight] = await Promise.all([
        loadImage('/assets/logo1.webp'),
        loadImage('/assets/logo2.webp'),
      ]);

      if (logoLeft) ctx.drawImage(logoLeft, padX, 22, 62, 62);
      if (logoRight) ctx.drawImage(logoRight, W - padX - 62, 22, 62, 62);

      // Official Pure Hindi Header
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'center';
      ctx.font = `bold 12.5px ${fontBase}`;
      ctx.fillText('उत्तराखण्ड शासन • पंचायती राज विभाग', W / 2, 32);
      ctx.font = `800 22px ${fontBase}`;
      ctx.fillText('कार्यालय जिला पंचायत अल्मोड़ा', W / 2, 56);
      ctx.font = `600 12.5px ${fontBase}`;
      ctx.fillText('वाणिज्यिक परिसंपत्ति एवं किराया प्रबंधन प्रकोष्ठ', W / 2, 74);
      ctx.font = `bold 14.5px ${fontBase}`;
      ctx.fillText('वित्तीय किराया वसूली एवं ऑडिट लेजर विवरण पत्र', W / 2, 94);

      // Reference & Period Strip
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(padX, 108);
      ctx.lineTo(W - padX, 108);
      ctx.moveTo(padX, 134);
      ctx.lineTo(W - padX, 134);
      ctx.stroke();

      ctx.font = `bold 12px ${fontBase}`;
      ctx.textAlign = 'left';
      ctx.fillText(`चयनित ऑडिट अवधि: ${getHindiPeriodLabel()}`, padX + 4, 125);
      ctx.textAlign = 'right';
      ctx.fillText(`जारी दिनांक एवं समय: ${generatedTimestampHindi}`, W - padX - 4, 125);

      // Section 1: Summary Box
      let curY = 156;
      ctx.textAlign = 'left';
      ctx.font = `bold 13px ${fontBase}`;
      ctx.fillText('1. चयनित अवधि का किराया वसूली सारांश:', padX, curY);

      curY += 10;
      const sumBoxH = 56;
      const sumColW = innerW / 4;
      ctx.lineWidth = 1;
      ctx.strokeRect(padX, curY, innerW, sumBoxH);

      for (let i = 1; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(padX + sumColW * i, curY);
        ctx.lineTo(padX + sumColW * i, curY + sumBoxH);
        ctx.stroke();
      }

      const summaryCells = [
        {
          label: 'कुल वसूली राशि',
          val: `₹${statementTotalSum.toLocaleString('en-IN')}/-`,
        },
        {
          label: 'कुल प्रमाणित रसीदें',
          val: String(records.length),
        },
        {
          label: 'ऑनलाइन भुगतान',
          val: `${onlineCount} (₹${onlineSum.toLocaleString('en-IN')})`,
        },
        {
          label: 'काउंटर नकद / चेक / डीडी',
          val: `${counterCount} (₹${counterSum.toLocaleString('en-IN')})`,
        },
      ];

      summaryCells.forEach((cell, idx) => {
        const sx = padX + sumColW * idx + 12;
        ctx.textAlign = 'left';
        ctx.font = `600 11px ${fontBase}`;
        ctx.fillStyle = '#334155';
        ctx.fillText(cell.label, sx, curY + 20, sumColW - 20);
        ctx.font = `bold 14.5px ${fontBase}`;
        ctx.fillStyle = '#000000';
        ctx.fillText(cell.val, sx, curY + 42, sumColW - 20);
      });

      // Section 2: Detailed Table
      curY += sumBoxH + 26;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#000000';
      ctx.font = `bold 13px ${fontBase}`;
      ctx.fillText('2. रसीदवार किराया वसूली एवं ऑडिट लेजर विवरण:', padX, curY);

      curY += 10;
      const totalTableH = headerRowH + bodyRowsH;
      ctx.lineWidth = 1;
      ctx.strokeRect(padX, curY, innerW, totalTableH);

      // Header bottom border
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(padX, curY + headerRowH);
      ctx.lineTo(padX + innerW, curY + headerRowH);
      ctx.stroke();
      ctx.lineWidth = 1;

      const headers: Array<{ label: string; align: CanvasTextAlign }> = [
        { label: 'क्र.', align: 'center' },
        { label: 'दिनांक व समय', align: 'left' },
        { label: 'रसीद सं.', align: 'center' },
        { label: 'किरायेदार व मोबाइल', align: 'left' },
        { label: 'दुकान व बाजार', align: 'left' },
        { label: 'बिल माह', align: 'left' },
        { label: 'माध्यम', align: 'center' },
        { label: 'जमा राशि (₹)', align: 'right' },
      ];

      headers.forEach((h, idx) => {
        const cx = colX[idx];
        const cw = colWidths[idx];
        ctx.font = `bold 11px ${fontBase}`;
        ctx.fillStyle = '#000000';
        ctx.textAlign = h.align;
        const tx =
          h.align === 'center' ? cx + cw / 2 : h.align === 'right' ? cx + cw - 6 : cx + 6;
        ctx.fillText(h.label, tx, curY + 21, cw - 8);
      });

      if (preparedRows.length === 0) {
        ctx.textAlign = 'center';
        ctx.font = `normal 12.5px ${fontBase}`;
        ctx.fillText(
          'चयनित अवधि में कोई ऑडिट रिकॉर्ड उपलब्ध नहीं है।',
          W / 2,
          curY + headerRowH + 26
        );
      } else {
        const rowsBottomY = curY + totalTableH - totalRowH;
        for (let c = 1; c < colWidths.length; c++) {
          ctx.beginPath();
          ctx.moveTo(colX[c], curY);
          ctx.lineTo(colX[c], rowsBottomY);
          ctx.stroke();
        }

        let rowY = curY + headerRowH;
        preparedRows.forEach((row) => {
          ctx.beginPath();
          ctx.moveTo(padX, rowY + row.rowH);
          ctx.lineTo(padX + innerW, rowY + row.rowH);
          ctx.stroke();

          row.colLines.forEach((lines, cIdx) => {
            const cx = colX[cIdx];
            const cw = colWidths[cIdx];
            const align = headers[cIdx].align;
            ctx.textAlign = align;
            const tx =
              align === 'center' ? cx + cw / 2 : align === 'right' ? cx + cw - 6 : cx + 6;

            lines.forEach((lineStr, lIdx) => {
              const isSecondaryLine = lIdx > 0 && (cIdx === 1 || cIdx === 3 || cIdx === 4);
              ctx.font = `${isSecondaryLine ? 'normal' : 'bold'} ${
                isSecondaryLine ? '10px' : '11px'
              } ${fontBase}`;
              ctx.fillStyle = isSecondaryLine ? '#334155' : '#000000';
              ctx.fillText(lineStr, tx, rowY + 17 + lIdx * 14, cw - 8);
            });
          });

          rowY += row.rowH;
        });

        // Grand Total Row (Column 7 is Amount)
        ctx.beginPath();
        ctx.moveTo(colX[7], rowY);
        ctx.lineTo(colX[7], rowY + totalRowH);
        ctx.stroke();

        ctx.fillStyle = '#000000';
        ctx.font = `bold 12.5px ${fontBase}`;
        ctx.textAlign = 'right';
        ctx.fillText('कुल वसूली योग :', colX[7] - 10, rowY + 23);
        ctx.fillText(
          `₹${statementTotalSum.toLocaleString('en-IN')}/-`,
          colX[7] + colWidths[7] - 6,
          rowY + 23,
          colWidths[7] - 8
        );
      }

      // Signatories Footer (100% Pure Hindi)
      const signY = curY + totalTableH + 54;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000000';

      ctx.font = `normal 11.5px ${fontBase}`;
      ctx.fillText('हस्ताक्षर', padX + 105, signY);
      ctx.fillText('कार्यालय मुहर', W / 2, signY);
      ctx.fillText('हस्ताक्षर', W - padX - 115, signY);

      ctx.font = `bold 12.5px ${fontBase}`;
      ctx.fillText('मांग एवं वसूली लिपिक', padX + 105, signY + 22);
      ctx.fillText('कार्यालय जिला पंचायत अल्मोड़ा', W / 2, signY + 22);
      ctx.fillText('कर अधिकारी / अपर मुख्य अधिकारी', W - padX - 115, signY + 22);

      ctx.font = `normal 11px ${fontBase}`;
      ctx.fillText('जिला पंचायत अल्मोड़ा', padX + 105, signY + 39);
      ctx.fillText('उत्तराखण्ड शासन', W / 2, signY + 39);
      ctx.fillText('जिला पंचायत अल्मोड़ा', W - padX - 115, signY + 39);

      ctx.beginPath();
      ctx.moveTo(padX, signY + 55);
      ctx.lineTo(W - padX, signY + 55);
      ctx.stroke();

      ctx.font = `normal 10.5px ${fontBase}`;
      ctx.fillText(
        'नोट: यह विवरण कार्यालय जिला पंचायत अल्मोड़ा के वाणिज्यिक परिसंपत्ति एवं किराया प्रबंधन पोर्टल द्वारा प्रमाणित शासकीय ऑडिट अभिलेख है।',
        W / 2,
        signY + 73
      );

      const dataUrl = canvas.toDataURL('image/jpeg', 0.98);
      const base64 = dataUrl.split(',')[1];
      const binaryStr = atob(base64);
      const jpegBytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) {
        jpegBytes[i] = binaryStr.charCodeAt(i);
      }

      const pdfBlob = jpegToPdfBlob(jpegBytes, canvas.width, canvas.height);
      const url = URL.createObjectURL(pdfBlob);
      const link = document.createElement('a');
      link.href = url;
      const periodSlug = (dateFilter || monthFilter || yearFilter || 'All').replace(/\s+/g, '_');
      link.download = `ZPA_Audit_Statement_${periodSlug}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to generate Audit Statement PDF:', err);
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <AdminLayout
      title={isHi ? 'वित्तीय रिकॉर्ड्स एवं ऑडिट लेजर' : 'Financial Records & Audit Ledger'}
      breadcrumbs={[{ label: isHi ? 'ऑडिट रिकॉर्ड्स' : 'Audit Records' }]}
    >
      {/* ───────────────────────────────────────────────────────────────────────
          PERIOD SUMMARY METRIC CARDS
      ──────────────────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] sm:text-xs font-bold text-slate-500 uppercase tracking-wide leading-tight">
              {isHi ? 'चयनित अवधि की कुल वसूली' : 'Total Revenue Collected'}
            </span>
          </div>
          <div className="mt-1.5 sm:mt-2">
            <div className="text-lg sm:text-2xl font-black text-emerald-700 tracking-tight truncate">
              {loading ? '...' : formatCurrency(totalAmount)}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] sm:text-xs font-bold text-slate-500 uppercase tracking-wide leading-tight">
              {isHi ? 'कुल भुगतान संख्या' : 'Total Transactions'}
            </span>
          </div>
          <div className="mt-1.5 sm:mt-2">
            <div className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight truncate">
              {loading ? '...' : totalCount}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] sm:text-xs font-bold text-slate-500 uppercase tracking-wide leading-tight">
              {isHi ? 'ऑनलाइन गेटवे भुगतान' : 'Online Payments'}
            </span>
          </div>
          <div className="mt-1.5 sm:mt-2">
            <div className="text-lg sm:text-2xl font-black text-purple-700 tracking-tight truncate">
              {loading ? '...' : onlineCount}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] sm:text-xs font-bold text-slate-500 uppercase tracking-wide leading-tight">
              {isHi ? 'कार्यालय काउंटर वसूली' : 'Counter Cash / DD'}
            </span>
          </div>
          <div className="mt-1.5 sm:mt-2">
            <div className="text-lg sm:text-2xl font-black text-amber-700 tracking-tight truncate">
              {loading ? '...' : counterCount}
            </div>
          </div>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────────────────
          FILTER CONTROLS & EXPORT BAR
      ──────────────────────────────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Left: Filters */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Year Filter */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50">
              <span className="font-bold text-slate-600">{isHi ? 'वर्ष:' : 'Year:'}</span>
              <select
                value={yearFilter}
                onChange={(e) => {
                  const nextYear = e.target.value;
                  setYearFilter(nextYear);
                  setDateFilter('');
                  if (nextYear === 'ALL') {
                    setMonthFilter('ALL');
                  } else if (monthFilter !== 'ALL') {
                    const mPart =
                      monthFilter.split('-')[1] ||
                      (now.getMonth() + 1).toString().padStart(2, '0');
                    setMonthFilter(`${nextYear}-${mPart}`);
                  }
                }}
                className="bg-transparent font-bold text-slate-800 outline-none cursor-pointer"
              >
                <option value="2026">2026</option>
                <option value="2025">2025</option>
                <option value="2024">2024</option>
                <option value="ALL">{isHi ? 'सभी वर्ष' : 'All Years'}</option>
              </select>
            </div>

            {/* Month Filter (All 12 Months + Full Year) */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50">
              <span className="font-bold text-slate-600">{isHi ? 'माह:' : 'Month:'}</span>
              <select
                value={yearFilter === 'ALL' ? 'ALL' : monthFilter}
                disabled={yearFilter === 'ALL'}
                onChange={(e) => {
                  setMonthFilter(e.target.value);
                  setDateFilter('');
                }}
                className="bg-transparent font-bold text-slate-800 outline-none cursor-pointer disabled:opacity-60"
              >
                <option value={`${yearFilter}-12`}>{isHi ? 'दिसंबर' : 'December'}</option>
                <option value={`${yearFilter}-11`}>{isHi ? 'नवंबर' : 'November'}</option>
                <option value={`${yearFilter}-10`}>{isHi ? 'अक्टूबर' : 'October'}</option>
                <option value={`${yearFilter}-09`}>{isHi ? 'सितंबर' : 'September'}</option>
                <option value={`${yearFilter}-08`}>{isHi ? 'अगस्त' : 'August'}</option>
                <option value={`${yearFilter}-07`}>{isHi ? 'जुलाई' : 'July'}</option>
                <option value={`${yearFilter}-06`}>{isHi ? 'जून' : 'June'}</option>
                <option value={`${yearFilter}-05`}>{isHi ? 'मई' : 'May'}</option>
                <option value={`${yearFilter}-04`}>{isHi ? 'अप्रैल' : 'April'}</option>
                <option value={`${yearFilter}-03`}>{isHi ? 'मार्च' : 'March'}</option>
                <option value={`${yearFilter}-02`}>{isHi ? 'फ़रवरी' : 'February'}</option>
                <option value={`${yearFilter}-01`}>{isHi ? 'जनवरी' : 'January'}</option>
                <option value="ALL">{isHi ? 'संपूर्ण वर्ष' : 'Full Year'}</option>
              </select>
            </div>

            {/* Specific Date Picker */}
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl border border-slate-300 bg-slate-50 max-w-full min-w-0">
              <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="bg-transparent text-xs text-slate-800 outline-none cursor-pointer font-mono min-w-0 max-w-full"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="text-slate-400 hover:text-slate-700 ml-1 font-bold"
                >
                  ✕
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                const todayStr = new Date().toISOString().slice(0, 10);
                setDateFilter(todayStr);
              }}
              className="px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 border border-amber-500/30 font-bold cursor-pointer"
            >
              {isHi ? 'आज का देखें' : 'Today Only'}
            </button>
          </div>

          {/* Right: Export & Print Statement Buttons */}
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={exportToCSV}
              className="flex-1 sm:flex-initial justify-center whitespace-nowrap inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm cursor-pointer"
              title={isHi ? 'सीएसवी डाउनलोड करें' : 'Download Excel / CSV'}
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>{isHi ? 'सीएसवी डाउनलोड' : 'Download CSV'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsStatementOpen(true)}
              className="flex-1 sm:flex-initial justify-center whitespace-nowrap inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0b1b36] hover:bg-slate-800 text-amber-400 text-xs font-bold transition shadow-sm cursor-pointer"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>{isHi ? 'विवरण प्रिंट करें' : 'Print Statement'}</span>
            </button>
          </div>
        </div>

        {/* Tenant Search Bar */}
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-100">
          <div className="relative flex-1 w-full min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                isHi
                  ? 'किरायेदार का नाम, मोबाइल नंबर, दुकान संख्या या रसीद संख्या से खोजें...'
                  : 'Search by tenant name, mobile, shop no, or receipt no...'
              }
              className="w-full pl-9 pr-12 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 outline-none focus:border-amber-500 bg-slate-50/50"
            />
            <button
              type="button"
              onClick={handleTransliterateSearch}
              disabled={translatingSearch || !searchTerm.trim()}
              title={isHi ? 'English शब्द को हिंदी में बदलें' : 'Convert English search text to Hindi'}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 disabled:opacity-45 px-2 py-1 rounded font-semibold transition cursor-pointer"
            >
              {translatingSearch ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-600" />
              ) : (
                '🌐'
              )}
            </button>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              className="flex-1 sm:flex-initial px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition cursor-pointer"
            >
              {isHi ? 'खोजें' : 'Search'}
            </button>
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  fetchRecords(false, '');
                }}
                className="flex-1 sm:flex-initial px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-medium cursor-pointer"
              >
                {isHi ? 'रीसेट' : 'Reset'}
              </button>
            )}
          </div>
        </form>
      </div>

      {/* ───────────────────────────────────────────────────────────────────────
          AUDIT LEDGER (MOBILE CARDS + DESKTOP TABLE)
      ──────────────────────────────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        {records.length > 0 ? (
          <>
            {/* Mobile Cards (<md) */}
            <div className="md:hidden divide-y divide-slate-100">
              {records.map((r) => (
                <div key={r.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-xs text-blue-700">
                        #{r.receiptNumber}
                      </span>
                      <div className="font-bold text-sm text-slate-900 mt-0.5 break-words">
                        {r.tenantName}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {r.tenantMobile}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-black text-emerald-700 text-sm font-mono">
                        {formatCurrency(r.amount)}
                      </div>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        {r.paymentMethod}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
                    <span className="min-w-0 break-words">
                      <strong className="text-slate-800">{r.shopNumber}</strong>
                      {r.location ? ` • ${r.location}` : ''}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {new Date(r.date).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 bg-slate-50 px-2.5 py-1 rounded border border-slate-100 break-words">
                    {isHi ? 'माह: ' : 'Period: '}
                    <span className="font-semibold text-slate-800">{r.billingMonth}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>=md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-600 font-bold uppercase text-xs sm:text-sm">
                    <th className="py-3.5 px-4 whitespace-nowrap">{isHi ? 'दिनांक एवं समय' : 'Date & Time'}</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">{isHi ? 'रसीद संख्या' : 'Receipt Number'}</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">{isHi ? 'किरायेदार' : 'Tenant Name'}</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">{isHi ? 'दुकान व बाजार' : 'Shop & Location'}</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">{isHi ? 'बिल माह' : 'Period'}</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">{isHi ? 'राशि (₹)' : 'Amount (₹)'}</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">{isHi ? 'भुगतान विधि' : 'Mode'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {records.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                        {new Date(r.date).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                        <div className="text-[10px] text-slate-400">
                          {new Date(r.date).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-blue-700 whitespace-nowrap">
                        {r.receiptNumber}
                      </td>
                      <td className="py-3 px-4 min-w-[140px]">
                        <div className="font-bold text-slate-900">{r.tenantName}</div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {r.tenantMobile} • {r.tenantCode}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 min-w-[140px]">
                        <div className="font-semibold">{r.shopNumber}</div>
                        <div className="text-[10px] text-slate-500">{r.location}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 font-semibold max-w-[180px] break-words">
                        {r.billingMonth}
                      </td>
                      <td className="py-3 px-4 font-black text-emerald-700 text-sm whitespace-nowrap">
                        {formatCurrency(r.amount)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {r.paymentMethod}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="p-12 text-center text-slate-400 space-y-3">
            <Receipt className="w-12 h-12 mx-auto text-slate-300" />
            <div className="text-base font-bold text-slate-700">
              {isHi
                ? 'इस अवधि में कोई ऑडिट रिकॉर्ड नहीं मिला।'
                : 'No audit records match the selected filters.'}
            </div>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              {isHi
                ? 'कृपया फ़िल्टर में माह, वर्ष या किरायेदार का नाम बदलकर पुनः प्रयास करें।'
                : 'Try selecting a different month, year, or clearing the search keyword.'}
            </p>
          </div>
        )}
      </div>

      {/* ───────────────────────────────────────────────────────────────────────
          OFFICIAL AUDIT STATEMENT PREVIEW, PDF & PRINT MODAL (PORTAL)
      ──────────────────────────────────────────────────────────────────────── */}
      {isStatementOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="audit-print-portal-root fixed inset-0 z-[90] flex items-start justify-center bg-slate-950/80 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto">
            <style>{`
              @media print {
                body > #root {
                  display: none !important;
                }
                html, body {
                  background: #ffffff !important;
                  margin: 0 !important;
                  padding: 0 !important;
                  height: auto !important;
                  overflow: visible !important;
                }
                .audit-print-portal-root,
                .audit-print-portal-root * {
                  visibility: visible !important;
                }
                .audit-print-portal-root {
                  position: static !important;
                  display: block !important;
                  width: 100% !important;
                  height: auto !important;
                  max-height: none !important;
                  overflow: visible !important;
                  background: #ffffff !important;
                  padding: 0 !important;
                  margin: 0 !important;
                }
                .audit-print-modal-shell {
                  max-width: none !important;
                  width: 100% !important;
                  max-height: none !important;
                  height: auto !important;
                  overflow: visible !important;
                  border: none !important;
                  border-radius: 0 !important;
                  box-shadow: none !important;
                  margin: 0 !important;
                  padding: 0 !important;
                }
                #official-audit-statement-print {
                  position: static !important;
                  width: 100% !important;
                  max-width: none !important;
                  max-height: none !important;
                  height: auto !important;
                  overflow: visible !important;
                  padding: 4mm !important;
                  margin: 0 !important;
                  background: #ffffff !important;
                  color: #000000 !important;
                }
                .audit-print-portal-root .no-print {
                  display: none !important;
                }
                #official-audit-statement-print table {
                  page-break-inside: auto;
                }
                #official-audit-statement-print tr {
                  page-break-inside: avoid;
                  break-inside: avoid;
                }
                #official-audit-statement-print thead {
                  display: table-header-group;
                }
                @page {
                  size: A4 portrait;
                  margin: 10mm;
                }
              }
            `}</style>

            <div className="audit-print-modal-shell bg-white rounded-xl shadow-2xl border border-slate-300 overflow-hidden text-black flex flex-col w-full max-w-5xl my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100vh-3rem)]">
              {/* Top Action Bar (Hidden when printing) */}
              <div className="no-print bg-[#0B1B36] px-3.5 sm:px-5 py-2.5 sm:py-3 text-white flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs sm:text-sm font-bold truncate">
                    शासकीय वित्तीय ऑडिट विवरण पत्र — {getHindiPeriodLabel()}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={handleDownloadStatementPdf}
                    className="flex-1 sm:flex-initial justify-center whitespace-nowrap inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 sm:px-3.5 py-1.5 text-xs font-bold transition cursor-pointer disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>{downloadingPdf ? 'डाउनलोड हो रहा है...' : 'पीडीएफ डाउनलोड'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex-1 sm:flex-initial justify-center whitespace-nowrap inline-flex items-center gap-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 px-2.5 sm:px-3.5 py-1.5 text-xs font-bold transition cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 shrink-0" />
                    <span>प्रिंट करें</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsStatementOpen(false)}
                    className="rounded-lg px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap"
                    title="बंद करें"
                  >
                    <X className="w-4 h-4 shrink-0" />
                    <span>बंद करें</span>
                  </button>
                </div>
              </div>

              {/* Printable Official Paper Statement (100% Pure Hindi, No Ref/Txn ID Column) */}
              <div
                id="official-audit-statement-print"
                className="pt-5 px-3.5 pb-6 sm:pt-8 sm:px-8 sm:pb-8 bg-white text-black flex-1 overflow-y-auto"
                style={{
                  fontFamily: "'Noto Sans Devanagari', 'Segoe UI', Arial, sans-serif",
                }}
              >
                {/* 1. Official Government Header with Left & Right Logos */}
                <div className="flex items-center justify-between gap-2 sm:gap-4 pb-3">
                  <img
                    src="/assets/logo1.webp"
                    alt="उत्तराखण्ड शासन"
                    className="w-10 h-10 sm:w-14 sm:h-14 print:w-14 print:h-14 object-contain shrink-0"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />

                  <div className="text-center leading-snug min-w-0">
                    <p className="text-[11px] sm:text-xs print:text-xs font-bold text-black">
                      उत्तराखण्ड शासन • पंचायती राज विभाग
                    </p>
                    <h2 className="text-base min-[400px]:text-lg sm:text-2xl print:text-2xl font-black text-black tracking-tight">
                      कार्यालय जिला पंचायत अल्मोड़ा
                    </h2>
                    <p className="text-[11px] sm:text-xs print:text-xs font-semibold text-black">
                      वाणिज्यिक परिसंपत्ति एवं किराया प्रबंधन प्रकोष्ठ
                    </p>
                    <p className="text-xs sm:text-sm print:text-sm font-bold text-black mt-0.5">
                      वित्तीय किराया वसूली एवं ऑडिट लेजर विवरण पत्र
                    </p>
                  </div>

                  <img
                    src="/assets/logo2.webp"
                    alt="पंचायती राज"
                    className="w-10 h-10 sm:w-14 sm:h-14 print:w-14 print:h-14 object-contain shrink-0"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                </div>

                {/* 2. Reference & Selected Period Bar */}
                <div className="border-y border-black py-1.5 px-1 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-black">
                  <span>चयनित ऑडिट अवधि: {getHindiPeriodLabel()}</span>
                  <span>जारी दिनांक एवं समय: {generatedTimestampHindi}</span>
                </div>

                {/* 3. Summary Section */}
                <div className="mt-5">
                  <p className="text-xs sm:text-sm font-bold text-black mb-2">
                    1. चयनित अवधि का किराया वसूली सारांश:
                  </p>
                  <div className="overflow-x-auto print:overflow-visible">
                    <table className="w-full min-w-[520px] print:min-w-0 border border-black border-collapse text-xs text-black">
                      <tbody>
                        <tr>
                          <td className="border-r border-black px-3 py-2.5 w-1/4">
                            <div className="text-[11px] font-semibold text-slate-700">
                              कुल वसूली राशि
                            </div>
                            <div className="text-sm sm:text-base font-black text-black mt-0.5">
                              {formatCurrency(statementTotalSum)}/-
                            </div>
                          </td>
                          <td className="border-r border-black px-3 py-2.5 w-1/4">
                            <div className="text-[11px] font-semibold text-slate-700">
                              कुल प्रमाणित रसीदें
                            </div>
                            <div className="text-sm sm:text-base font-black text-black mt-0.5">
                              {records.length}
                            </div>
                          </td>
                          <td className="border-r border-black px-3 py-2.5 w-1/4">
                            <div className="text-[11px] font-semibold text-slate-700">
                              ऑनलाइन भुगतान
                            </div>
                            <div className="text-sm sm:text-base font-black text-black mt-0.5">
                              {onlineCount} ({formatCurrency(onlineSum)})
                            </div>
                          </td>
                          <td className="px-3 py-2.5 w-1/4">
                            <div className="text-[11px] font-semibold text-slate-700">
                              काउंटर नकद / चेक / डीडी
                            </div>
                            <div className="text-sm sm:text-base font-black text-black mt-0.5">
                              {counterCount} ({formatCurrency(counterSum)})
                            </div>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 4. Detailed Audit Records Table (8 Columns — No Ref/Txn ID) */}
                <div className="mt-6">
                  <p className="text-xs sm:text-sm font-bold text-black mb-2">
                    2. रसीदवार किराया वसूली एवं ऑडिट लेजर विवरण:
                  </p>
                  <div className="overflow-x-auto print:overflow-visible">
                    <table className="w-full min-w-[680px] print:min-w-0 border border-black border-collapse text-xs text-black">
                      <thead>
                        <tr className="border-b-2 border-black bg-slate-50">
                          <th className="border-r border-black px-2 py-2 text-center font-bold w-[42px]">
                            क्र.
                          </th>
                          <th className="border-r border-black px-2.5 py-2 text-left font-bold whitespace-nowrap">
                            दिनांक व समय
                          </th>
                          <th className="border-r border-black px-2.5 py-2 text-center font-bold whitespace-nowrap">
                            रसीद सं.
                          </th>
                          <th className="border-r border-black px-2.5 py-2 text-left font-bold">
                            किरायेदार व मोबाइल
                          </th>
                          <th className="border-r border-black px-2.5 py-2 text-left font-bold">
                            दुकान व बाजार
                          </th>
                          <th className="border-r border-black px-2.5 py-2 text-left font-bold">
                            बिल माह
                          </th>
                          <th className="border-r border-black px-2 py-2 text-center font-bold whitespace-nowrap">
                            माध्यम
                          </th>
                          <th className="px-2.5 py-2 text-right font-bold whitespace-nowrap">
                            जमा राशि (₹)
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {records.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-4 py-6 text-center font-semibold">
                              चयनित अवधि में कोई ऑडिट रिकॉर्ड उपलब्ध नहीं है।
                            </td>
                          </tr>
                        ) : (
                          <>
                            {records.map((r, idx) => (
                              <tr key={r.id} className="border-b border-black align-top">
                                <td className="border-r border-black px-2 py-2 text-center font-bold">
                                  {idx + 1}
                                </td>
                                <td className="border-r border-black px-2.5 py-2 whitespace-nowrap text-[11px]">
                                  <div className="font-bold text-black">
                                    {formatHindiDate(r.date)}
                                  </div>
                                  <div className="text-[10px] text-slate-700">
                                    {formatHindiTime(r.date)}
                                  </div>
                                </td>
                                <td className="border-r border-black px-2.5 py-2 text-center font-mono font-bold">
                                  {r.receiptNumber}
                                </td>
                                <td className="border-r border-black px-2.5 py-2">
                                  <div className="font-bold text-black">{r.tenantName}</div>
                                  {r.tenantMobile && (
                                    <div className="text-[10px] text-slate-700">
                                      मो०: <span className="font-mono">{r.tenantMobile}</span>
                                    </div>
                                  )}
                                </td>
                                <td className="border-r border-black px-2.5 py-2">
                                  <div className="font-bold text-black">
                                    {formatHindiShopLabel(r.shopNumber)}
                                  </div>
                                  <div className="text-[10px] text-slate-700">{r.location}</div>
                                </td>
                                <td className="border-r border-black px-2.5 py-2 font-semibold leading-snug max-w-[200px]">
                                  {formatHindiBillingPeriod(r.billingMonth)}
                                </td>
                                <td className="border-r border-black px-2 py-2 text-center font-bold whitespace-nowrap">
                                  {formatHindiPaymentMode(r.paymentMethod)}
                                </td>
                                <td className="px-2.5 py-2 text-right font-mono font-black whitespace-nowrap">
                                  {formatCurrency(r.amount)}
                                </td>
                              </tr>
                            ))}

                            {/* Grand Total Footer Row */}
                            <tr className="font-black bg-slate-50">
                              <td
                                colSpan={7}
                                className="border-r border-black px-3 py-2.5 text-right text-xs sm:text-sm"
                              >
                                कुल वसूली योग :
                              </td>
                              <td className="px-2.5 py-2.5 text-right font-mono text-xs sm:text-sm whitespace-nowrap">
                                {formatCurrency(statementTotalSum)}/-
                              </td>
                            </tr>
                          </>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 5. Official Signatories (Pure Hindi) */}
                <div className="mt-8 sm:mt-12 grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-5 sm:gap-4 text-center text-xs text-black">
                  <div>
                    <p className="text-slate-700">हस्ताक्षर</p>
                    <p className="font-bold mt-5">मांग एवं वसूली लिपिक</p>
                    <p>जिला पंचायत अल्मोड़ा</p>
                  </div>
                  <div>
                    <p className="text-slate-700">कार्यालय मुहर</p>
                    <p className="font-bold mt-5">कार्यालय जिला पंचायत अल्मोड़ा</p>
                    <p>उत्तराखण्ड शासन</p>
                  </div>
                  <div>
                    <p className="text-slate-700">हस्ताक्षर</p>
                    <p className="font-bold mt-5">कर अधिकारी / अपर मुख्य अधिकारी</p>
                    <p>जिला पंचायत अल्मोड़ा</p>
                  </div>
                </div>

                {/* 6. Statutory Footer Note */}
                <div className="mt-6 pt-2 border-t border-black text-center text-[11px] text-black">
                  नोट: यह विवरण कार्यालय जिला पंचायत अल्मोड़ा के वाणिज्यिक परिसंपत्ति एवं किराया प्रबंधन पोर्टल द्वारा प्रमाणित शासकीय ऑडिट अभिलेख है।
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ───────────────────────────────────────────────────────────────────────
          SINGLE OFFICIAL STATUTORY RECEIPT PREVIEW, PDF & PRINT MODAL (PORTAL)
      ──────────────────────────────────────────────────────────────────────── */}
      {selectedReceipt &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="receipt-print-portal-root fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto p-3 sm:p-6 bg-slate-950/80 backdrop-blur-sm">
            <style>{`
              @media print {
                body > #root {
                  display: none !important;
                }
                html, body {
                  background: #ffffff !important;
                  margin: 0 !important;
                  padding: 0 !important;
                  height: auto !important;
                  overflow: visible !important;
                }
                .receipt-print-portal-root,
                .receipt-print-portal-root * {
                  visibility: visible !important;
                }
                .receipt-print-portal-root {
                  position: static !important;
                  display: block !important;
                  width: 100% !important;
                  height: auto !important;
                  overflow: visible !important;
                  background: #ffffff !important;
                  padding: 0 !important;
                  margin: 0 !important;
                }
                .receipt-print-portal-root .no-print {
                  display: none !important;
                }
                @page {
                  size: A4 portrait;
                  margin: 10mm;
                }
              }
            `}</style>
            <div className="w-full max-w-2xl my-auto">
              <OfficialStatutoryReceipt
                data={{
                  receiptNumber: selectedReceipt.receiptNumber,
                  demandRegisterNumber: selectedReceipt.tenantCode,
                  tenantName: selectedReceipt.tenantName,
                  shopNumber: String(selectedReceipt.shopNumber || '').replace(
                    /^shop\s*[-#:]?\s*/i,
                    ''
                  ),
                  location: selectedReceipt.location,
                  amount: selectedReceipt.amount,
                  isFullPayment: true,
                  billNumber: selectedReceipt.billNumber,
                  billingMonth: formatHindiBillingPeriod(selectedReceipt.billingMonth),
                  dateStr: new Date(selectedReceipt.date).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  }),
                }}
                onClose={() => setSelectedReceipt(null)}
              />
            </div>
          </div>,
          document.body
        )}
    </AdminLayout>
  );
};

export default RecordsAuditPage;
