import React, { useState } from 'react';
import { Download, Printer, X, FileText } from 'lucide-react';
import { amountToHindiWords } from '../utils/hindiNumberWords';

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

const EN_TO_HI_MONTH_MAP: Record<string, string> = {
  january: 'जनवरी',
  jan: 'जनवरी',
  february: 'फ़रवरी',
  feb: 'फ़रवरी',
  march: 'मार्च',
  mar: 'मार्च',
  april: 'अप्रैल',
  apr: 'अप्रैल',
  may: 'मई',
  june: 'जून',
  jun: 'जून',
  july: 'जुलाई',
  jul: 'जुलाई',
  august: 'अगस्त',
  aug: 'अगस्त',
  september: 'सितंबर',
  sept: 'सितंबर',
  sep: 'सितंबर',
  october: 'अक्टूबर',
  oct: 'अक्टूबर',
  november: 'नवंबर',
  nov: 'नवंबर',
  december: 'दिसंबर',
  dec: 'दिसंबर',
};

/**
 * Normalizes shop numbers like "SHOP-114" or "Shop 02" -> "114" / "02"
 */
const normalizeHindiShopNumber = (raw?: string): string => {
  if (!raw) return '';
  return String(raw)
    .trim()
    .replace(/^(?:दुकान\s*(?:सं०|संख्या)?\s*|shop\s*[-#:]?\s*)/i, '')
    .trim();
};

/**
 * Normalizes book number like "B-2026/SHOP-114" -> "2026/114" (Pure numeric/Hindi)
 */
const normalizeBookNumber = (rawBook?: string, cleanShop?: string): string => {
  const year = new Date().getFullYear();
  if (!rawBook) {
    return `${year}/${cleanShop || '01'}`;
  }
  const cleaned = String(rawBook)
    .trim()
    .replace(/^B-/i, '')
    .replace(/SHOP-?/gi, '')
    .replace(/[A-Za-z]+-?/g, '')
    .replace(/^\/+|\/+$/g, '');
  return cleaned || `${year}/${cleanShop || '01'}`;
};

/**
 * Strips English prefixes like "BL-SHOP-114-" / "BL-" / trailing hex IDs from bill numbers
 * e.g. "BL-SHOP-114-2026-11" -> "2026-11"
 */
const normalizeBillNumber = (rawBill?: string): string => {
  if (!rawBill) return '—';
  let cleaned = String(rawBill).trim();
  // Remove BL-SHOP-<num>- or BL-<num>- prefix when followed by YYYY-MM
  cleaned = cleaned.replace(/^BL-(?:SHOP-?)?\d+-?(?=\d{4}-\d{2})/i, '');
  // Remove any remaining leading English prefix like BL-, MULTI-, SHOP-
  cleaned = cleaned.replace(/^(?:BL|BILL|SHOP|MULTI|ZPA|ALM|RENT)-?/gi, '');
  cleaned = cleaned.replace(/^(?:SHOP-?)?\d+-?(?=\d{4}-\d{2})/i, '');
  // Remove random 4-char alphanumeric assignment suffix after YYYY-MM (e.g. 2026-11-A1B2 -> 2026-11)
  cleaned = cleaned.replace(/^(\d{4}-\d{2})-[A-Za-z0-9]{4}$/, '$1');
  // Strip any leftover English letters
  cleaned = cleaned.replace(/[A-Za-z]+-?/g, '').replace(/^-+|-+$/g, '');
  return cleaned || '01';
};

/**
 * Converts any month string ("November 2026", "Nov 2026", "2026-11", "2026-10, 2026-11") into pure Hindi
 */
const toHindiMonthLabel = (rawMonth?: string): string => {
  if (!rawMonth) return '';
  return String(rawMonth)
    .split(',')
    .map((part) => {
      const trimmed = part.trim();
      if (!trimmed) return '';
      const ymMatch = /^(\d{4})-(\d{1,2})$/.exec(trimmed);
      if (ymMatch) {
        const y = ymMatch[1];
        const mIdx = parseInt(ymMatch[2], 10) - 1;
        if (mIdx >= 0 && mIdx <= 11) {
          return `${HI_MONTHS[mIdx]} ${y}`;
        }
      }
      return trimmed.replace(
        /\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\b/gi,
        (matched) => EN_TO_HI_MONTH_MAP[matched.toLowerCase()] || matched
      );
    })
    .filter(Boolean)
    .join(', ');
};

/**
 * Helper to load an image URL into an HTMLImageElement for canvas rendering
 */
const loadImage = (src: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

/**
 * Wraps a JPEG Uint8Array into a valid single-page PDF Blob (Zero external dependencies)
 */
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

export interface StatutoryReceiptData {
  receiptNumber: string | number;
  bookNumber?: string;
  demandRegisterNumber?: string;
  tenantName: string;
  shopNumber?: string;
  location?: string;
  amount: number;
  baseRentAmount?: number;
  gstAmount?: number;
  isFullPayment: boolean;
  billNumber: string;
  billingMonth?: string;
  place?: string;
  dateStr?: string;
  collectorName?: string;
}

interface Props {
  data: StatutoryReceiptData;
  onPrint?: () => void;
  onClose?: () => void;
}

export const OfficialStatutoryReceipt: React.FC<Props> = ({ data, onPrint, onClose }) => {
  const [downloading, setDownloading] = useState(false);
  const amountInWords = amountToHindiWords(data.amount);
  const formattedDate =
    data.dateStr ||
    new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

  // Extract numeric serial number (e.g. 286482)
  const rawReceipt = String(data.receiptNumber || '286480');
  const digitsOnly = rawReceipt.replace(/\D/g, '');
  const displayReceiptNumber = digitsOnly.length >= 3 ? digitsOnly.slice(-6) : rawReceipt;

  // Normalized 100% pure Hindi / numeric display fields (removes ALM-RENT-..., SHOP-, BL-SHOP-, English months)
  const cleanShop = normalizeHindiShopNumber(data.shopNumber);
  const cleanBookNo = normalizeBookNumber(data.bookNumber, cleanShop);
  const cleanBillNo = normalizeBillNumber(data.billNumber);
  const hindiBillingMonth = toHindiMonthLabel(data.billingMonth);
  const cleanPlace =
    !data.place || /^almora$/i.test(data.place.trim()) ? 'अल्मोड़ा' : data.place;

  const tenantDisplayLine = `${data.tenantName}${
    cleanShop
      ? ` (दुकान सं० ${cleanShop}${data.location ? `, ${data.location}` : ''})`
      : data.location
        ? ` (${data.location})`
        : ''
  }`;

  const billDisplayLine = `${cleanBillNo}${
    hindiBillingMonth ? ` (माह: ${hindiBillingMonth})` : ''
  }`;

  const hasGstBreakdown = Boolean(data.gstAmount && data.gstAmount > 0);
  const rentHeadLabel = hasGstBreakdown
    ? `वाणिज्यिक दुकान किराया (₹${Number(data.baseRentAmount || 0).toLocaleString('en-IN')} + 18% जीएसटी ₹${Number(data.gstAmount).toLocaleString('en-IN')})`
    : 'वाणिज्यिक दुकान किराया';

  const handlePrint = () => {
    if (onPrint) {
      onPrint();
    } else {
      window.print();
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const scale = 2;
      const W = 800;
      const H = 640;
      const canvas = document.createElement('canvas');
      canvas.width = W * scale;
      canvas.height = H * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.scale(scale, scale);

      // Pure white background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);

      const fontBase = "'Noto Sans Devanagari', 'Segoe UI', Arial, sans-serif";
      const padX = 48;
      const contentW = W - padX * 2;

      // Load Left & Right Logos
      const [logoLeft, logoRight] = await Promise.all([
        loadImage('/assets/logo1.webp'),
        loadImage('/assets/logo2.webp'),
      ]);

      if (logoLeft) {
        ctx.drawImage(logoLeft, padX, 26, 56, 56);
      }
      if (logoRight) {
        ctx.drawImage(logoRight, W - padX - 56, 26, 56, 56);
      }

      // 1. Header Centered
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'center';
      ctx.font = `bold 20px ${fontBase}`;
      ctx.fillText('जिला पंचायत/क्षेत्र समिति प्रपत्र संख्या 5', W / 2, 44);

      ctx.font = `600 14px ${fontBase}`;
      ctx.fillText('(नियम 41 देखिये)', W / 2, 65);

      ctx.font = `normal 12px ${fontBase}`;
      ctx.fillText('(“डबल साइडेड कार्बन पेपर” पर अमिट पेन्सिल से लिखा जायेगा)', W / 2, 84);

      // 2. Parallel Horizontal Lines with Rubber Stamp
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, 98);
      ctx.lineTo(W - padX, 98);
      ctx.stroke();

      ctx.font = `600 12px ${fontBase}`;
      ctx.fillText('जिला पंचायत/जिले के नाम सहित क्षेत्र समिति के नाम का रबड़ स्टाम्प', W / 2, 116);
      ctx.font = `bold 14px ${fontBase}`;
      ctx.fillText('कार्यालय जिला पंचायत अल्मोड़ा (उत्तराखण्ड)', W / 2, 136);

      ctx.beginPath();
      ctx.moveTo(padX, 146);
      ctx.lineTo(W - padX, 146);
      ctx.stroke();

      const drawLine = (x1: number, x2: number, y: number) => {
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x2, y);
        ctx.stroke();
      };

      // 3. Row 1: बही संख्या & रसीद संख्या
      const row1Y = 182;
      ctx.textAlign = 'left';
      ctx.font = `bold 14px ${fontBase}`;
      ctx.fillText('बही संख्या', padX, row1Y);
      drawLine(padX + 68, 420, row1Y + 4);
      ctx.textAlign = 'center';
      ctx.fillText(cleanBookNo, (padX + 68 + 420) / 2, row1Y);

      ctx.textAlign = 'left';
      ctx.font = `bold 24px monospace`;
      ctx.fillText(displayReceiptNumber, 450, row1Y);

      ctx.font = `bold 14px ${fontBase}`;
      ctx.fillText('रसीद संख्या', 565, row1Y);
      drawLine(642, W - padX, row1Y + 4);

      // 4. Row 2: मांग रजिस्टर संख्या [Tenant Name & Shop] से (No ALM-RENT code)
      const row2Y = 218;
      ctx.textAlign = 'left';
      ctx.font = `bold 14px ${fontBase}`;
      ctx.fillText('मांग रजिस्टर संख्या', padX, row2Y);
      ctx.textAlign = 'right';
      ctx.fillText('से', W - padX, row2Y);

      drawLine(padX + 122, W - padX - 24, row2Y + 4);
      ctx.textAlign = 'left';
      ctx.font = `bold 13.5px ${fontBase}`;
      ctx.fillText(tenantDisplayLine, padX + 128, row2Y, contentW - 156);

      // 5. Row 3: __________________ रुपया (शब्दों में)
      const row3Y = 254;
      ctx.textAlign = 'right';
      ctx.font = `bold 14px ${fontBase}`;
      ctx.fillText('रुपया (शब्दों में)', W - padX, row3Y);
      drawLine(padX, W - padX - 105, row3Y + 4);
      ctx.textAlign = 'left';
      ctx.fillText(amountInWords, padX + 8, row3Y, contentW - 120);

      // 6. Row 4: बिल संख्या __________________ के पूर्ण/आंशिक भुगतान
      const row4Y = 290;
      ctx.textAlign = 'left';
      ctx.font = `bold 14px ${fontBase}`;
      ctx.fillText('बिल संख्या', padX, row4Y);

      drawLine(padX + 70, W - padX - 165, row4Y + 4);
      ctx.textAlign = 'center';
      ctx.fillText(billDisplayLine, (padX + 70 + (W - padX - 165)) / 2, row4Y, contentW - 245);

      ctx.textAlign = 'right';
      const statusSuffix = data.isFullPayment ? 'के पूर्ण /आंशिक भुगतान' : 'के पूर्ण/ आंशिक भुगतान';
      ctx.fillText(statusSuffix, W - padX, row4Y);

      // 7. Row 5: वाणिज्यिक दुकान किराया ... के मद प्राप्त हुआ।
      const row5Y = 326;
      ctx.textAlign = 'right';
      ctx.font = `bold 14px ${fontBase}`;
      ctx.fillText('के मद प्राप्त हुआ।', W - padX, row5Y);
      drawLine(padX, W - padX - 115, row5Y + 4);
      ctx.textAlign = 'left';
      ctx.fillText(rentHeadLabel, padX + 8, row5Y, contentW - 130);

      // 8. Lower Section: Left (Amount, Place, Date, Cashier) & Right (Officers)
      const amountY = 376;
      drawLine(padX, 320, amountY + 4);
      ctx.textAlign = 'center';
      ctx.font = `bold 16px monospace`;
      ctx.fillText(`₹ ${data.amount.toLocaleString('en-IN')}/-`, (padX + 320) / 2, amountY);
      ctx.textAlign = 'left';
      ctx.font = `bold 14px ${fontBase}`;
      ctx.fillText('रुपया', 330, amountY);

      ctx.textAlign = 'right';
      ctx.fillText('मुख्य अधिकारी/खण्ड विकास अधिकारी', W - padX, amountY + 4);

      const placeY = 414;
      ctx.textAlign = 'left';
      ctx.fillText('स्थान', padX, placeY);
      drawLine(padX + 44, 370, placeY + 4);
      ctx.textAlign = 'center';
      ctx.fillText(cleanPlace, (padX + 44 + 370) / 2, placeY);

      ctx.textAlign = 'right';
      ctx.fillText('कर समाहर्ता (टैक्स कलेक्टर)', W - padX, placeY + 22);

      const dateY = 452;
      ctx.textAlign = 'left';
      ctx.fillText('दिनांक', padX, dateY);
      drawLine(padX + 48, 370, dateY + 4);
      ctx.textAlign = 'center';
      ctx.font = `bold 14px monospace`;
      ctx.fillText(formattedDate, (padX + 48 + 370) / 2, dateY);

      // रोकड़िया
      ctx.font = `bold 14px ${fontBase}`;
      ctx.fillText('रोकड़िया', (padX + 370) / 2, 496);

      // Bottom Signatures Row
      const bottomSignY = 550;
      ctx.textAlign = 'left';
      ctx.fillText('लेखाकार', padX, bottomSignY);
      ctx.textAlign = 'center';
      ctx.fillText('मांग तथा वसूली का प्रभारी लिपिक', W / 2, bottomSignY);
      ctx.textAlign = 'right';
      ctx.fillText('कर अधिकारी', W - padX, bottomSignY);

      // 9. Footer
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      drawLine(padX, W - padX, 575);
      ctx.textAlign = 'left';
      ctx.font = `normal 11px ${fontBase}`;
      ctx.fillText(
        'पी०एस०यू० (आर०ई०) 02 पंचायतीराज / 124-10-12-2021-2,000 बुक्स (कम्प्यूटर/ऑफसेट)।',
        padX,
        596
      );
      ctx.textAlign = 'center';
      ctx.font = `600 11.5px ${fontBase}`;
      ctx.fillText('नोट: यह सिस्टम द्वारा जनरेट की गई रसीद है।', W / 2, 620);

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
      link.download = `ZPA_Receipt_${displayReceiptNumber}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to download receipt:', err);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-3">
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #official-statutory-receipt-print,
          #official-statutory-receipt-print * {
            visibility: visible !important;
          }
          #official-statutory-receipt-print {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 8mm !important;
            background: #ffffff !important;
            box-shadow: none !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Official Toolbar — Pure Hindi (Hidden when printing) */}
      <div className="max-w-2xl mx-auto no-print bg-white border border-slate-300 rounded-lg px-3 sm:px-4 py-2.5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-slate-700 shrink-0" />
          <span className="text-xs font-bold text-slate-800 truncate">
            शासकीय किराया रसीद
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="flex-1 sm:flex-none justify-center px-2.5 sm:px-3.5 py-1.5 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 border border-slate-300 rounded-md text-xs font-bold transition shadow-2xs cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-slate-700 shrink-0" />
            <span>{downloading ? 'डाउनलोड हो रहा है...' : 'पीडीएफ डाउनलोड'}</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 sm:flex-none justify-center px-2.5 sm:px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white border border-slate-900 rounded-md text-xs font-bold transition shadow-2xs cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span>प्रिंट करें</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="बंद करें"
              className="flex-1 sm:flex-none justify-center px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-md text-xs font-bold transition cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5 shrink-0" />
              <span>बंद करें</span>
            </button>
          )}
        </div>
      </div>

      {/* ════════ 100% PURE HINDI STATUTORY FORM 5 RECEIPT ════════ */}
      <div
        id="official-statutory-receipt-print"
        className="printable-receipt bg-white text-black p-3.5 min-[400px]:p-5 sm:p-10 max-w-2xl mx-auto text-xs sm:text-sm print:m-0 print:p-4 print:max-w-none print:text-sm"
        style={{
          fontFamily: "'Noto Sans Devanagari', 'Segoe UI', Arial, sans-serif",
          color: '#000000',
          backgroundColor: '#ffffff',
          lineHeight: '1.6',
        }}
      >
        {/* 1. Header (Centered with Left & Right Official Logos) */}
        <div className="flex items-center justify-between gap-2 sm:gap-4 print:gap-4">
          <img
            src="/assets/logo1.webp"
            alt="उत्तराखण्ड शासन"
            className="w-9 h-9 min-[400px]:w-11 min-[400px]:h-11 sm:w-14 sm:h-14 print:w-14 print:h-14 object-contain shrink-0"
            onError={(e) => {
              (e.target as HTMLElement).style.display = 'none';
            }}
          />

          <div className="text-center space-y-0.5 flex-1 min-w-0">
            <h1 className="text-sm min-[400px]:text-base sm:text-xl print:text-xl font-bold text-black tracking-normal leading-snug">
              जिला पंचायत/क्षेत्र समिति प्रपत्र संख्या 5
            </h1>
            <p className="text-xs sm:text-sm print:text-sm font-semibold text-black">(नियम 41 देखिये)</p>
            <p className="text-[10.5px] sm:text-xs print:text-xs text-black">
              (&ldquo;डबल साइडेड कार्बन पेपर&rdquo; पर अमिट पेन्सिल से लिखा जायेगा)
            </p>
          </div>

          <img
            src="/assets/logo2.webp"
            alt="पंचायती राज"
            className="w-9 h-9 min-[400px]:w-11 min-[400px]:h-11 sm:w-14 sm:h-14 print:w-14 print:h-14 object-contain shrink-0"
            onError={(e) => {
              (e.target as HTMLElement).style.display = 'none';
            }}
          />
        </div>

        {/* 2. Parallel Horizontal Lines with Rubber Stamp */}
        <div className="border-t border-black my-2"></div>
        <div className="text-center py-0.5">
          <div className="text-[11px] sm:text-xs print:text-xs text-black font-semibold">
            जिला पंचायत/जिले के नाम सहित क्षेत्र समिति के नाम का रबड़ स्टाम्प
          </div>
          <div className="text-xs sm:text-sm print:text-sm font-bold text-black tracking-wide">
            कार्यालय जिला पंचायत अल्मोड़ा (उत्तराखण्ड)
          </div>
        </div>
        <div className="border-b border-black mb-3"></div>

        {/* 3. Row 1: बही संख्या & रसीद संख्या */}
        <div className="flex flex-col min-[520px]:flex-row print:flex-row min-[520px]:items-end print:items-end justify-between gap-2 text-xs sm:text-sm print:text-sm py-1">
          <div className="flex items-baseline gap-2 flex-1 min-w-0">
            <span className="font-bold text-black shrink-0">बही संख्या</span>
            <span className="border-b border-black font-bold text-black px-2 flex-1 min-w-[60px] sm:min-w-[100px] text-center">
              {cleanBookNo}
            </span>
          </div>

          <div className="flex items-baseline justify-between min-[520px]:justify-end gap-2 min-[520px]:pl-4 print:pl-4">
            <span className="font-mono font-bold text-xl sm:text-2xl print:text-2xl text-black tracking-wider">
              {displayReceiptNumber}
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="font-bold text-black shrink-0">रसीद संख्या</span>
              <span className="border-b border-black w-10 sm:w-14 inline-block"></span>
            </div>
          </div>
        </div>

        {/* 4. Row 2: मांग रजिस्टर संख्या __________________ से */}
        <div className="flex items-baseline gap-2 text-xs sm:text-sm print:text-sm py-1.5">
          <span className="font-bold text-black shrink-0">मांग रजिस्टर संख्या</span>
          <span className="border-b border-black font-bold text-black px-2 flex-1 min-w-0 break-words">
            {tenantDisplayLine}
          </span>
          <span className="font-bold text-black shrink-0">से</span>
        </div>

        {/* 5. Row 3: __________________ रुपया (शब्दों में) */}
        <div className="flex items-baseline gap-2 text-xs sm:text-sm print:text-sm py-1.5">
          <span className="border-b border-black font-bold text-black px-2 flex-1 min-w-0 break-words">
            {amountInWords}
          </span>
          <span className="font-bold text-black shrink-0">रुपया (शब्दों में)</span>
        </div>

        {/* 6. Row 4: बिल संख्या __________________ के पूर्ण/आंशिक भुगतान */}
        <div className="flex flex-wrap sm:flex-nowrap print:flex-nowrap items-baseline gap-x-2 gap-y-1 text-xs sm:text-sm print:text-sm py-1.5">
          <span className="font-bold text-black shrink-0">बिल संख्या</span>
          <span className="border-b border-black font-bold text-black px-2 flex-1 min-w-[120px] text-center break-words">
            {billDisplayLine}
          </span>
          <span className="font-bold text-black shrink-0 flex items-center gap-1 ml-auto">
            के{' '}
            <span className="font-bold underline">{data.isFullPayment ? 'पूर्ण' : 'आंशिक'}</span>
            <span className="text-slate-400 line-through text-xs">
              {data.isFullPayment ? '/आंशिक' : 'पूर्ण/'}
            </span>{' '}
            भुगतान
          </span>
        </div>

        {/* 7. Row 5: __________________ के मद प्राप्त हुआ। */}
        <div className="flex flex-wrap sm:flex-nowrap print:flex-nowrap items-baseline gap-x-2 gap-y-1 text-xs sm:text-sm print:text-sm py-1.5">
          <span className="border-b border-black font-bold text-black px-2 flex-1 min-w-[140px] break-words">
            {rentHeadLabel}
          </span>
          <span className="font-bold text-black shrink-0 ml-auto">के मद प्राप्त हुआ।</span>
        </div>

        {/* 8. Lower Section: Amount, Place, Date & Staggered Signatures */}
        <div className="pt-4 pb-2 text-xs sm:text-sm print:text-sm">
          <div className="grid grid-cols-1 min-[480px]:grid-cols-2 print:grid-cols-2 gap-4 sm:gap-6 print:gap-6 items-start">
            {/* Left Sub-column */}
            <div className="space-y-3">
              <div className="flex items-baseline gap-2">
                <span className="border-b border-black font-mono font-bold text-sm sm:text-base print:text-base text-black px-2 sm:px-3 flex-1 text-center">
                  ₹ {data.amount.toLocaleString('en-IN')}/-
                </span>
                <span className="font-bold text-black shrink-0">रुपया</span>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="font-bold text-black shrink-0">स्थान</span>
                <span className="border-b border-black font-bold text-black px-2 flex-1 text-center">
                  {cleanPlace}
                </span>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="font-bold text-black shrink-0">दिनांक</span>
                <span className="border-b border-black font-mono font-bold text-black px-2 flex-1 text-center">
                  {formattedDate}
                </span>
              </div>

              <div className="pt-3 font-bold text-black text-center">रोकड़िया</div>
            </div>

            {/* Right Sub-column (Staggered Signatures as in original receipt) */}
            <div className="space-y-4 sm:space-y-6 text-right font-bold text-black pr-1 sm:pr-2">
              <div className="pt-1">मुख्य अधिकारी/खण्ड विकास अधिकारी</div>
              <div className="pt-2">कर समाहर्ता (टैक्स कलेक्टर)</div>
            </div>
          </div>

          {/* Bottom Signatures Row */}
          <div className="pt-6 flex items-end justify-between gap-2 text-[11px] sm:text-sm print:text-sm font-bold text-black">
            <div className="w-1/4 text-left">लेखाकार</div>
            <div className="w-2/4 text-center">मांग तथा वसूली का प्रभारी लिपिक</div>
            <div className="w-1/4 text-right">कर अधिकारी</div>
          </div>
        </div>

        {/* 9. Statutory Printing Press / Department Footer */}
        <div className="pt-3 border-t border-black/40 text-[10px] text-black space-y-1">
          <div>पी०एस०यू० (आर०ई०) 02 पंचायतीराज / 124-10-12-2021-2,000 बुक्स (कम्प्यूटर/ऑफसेट)।</div>
          <div className="text-center text-[11px] font-semibold">
            नोट: यह सिस्टम द्वारा जनरेट की गई रसीद है।
          </div>
        </div>
      </div>
    </div>
  );
};

export default OfficialStatutoryReceipt;
