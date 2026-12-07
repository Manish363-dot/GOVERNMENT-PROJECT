import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Download, Printer, RefreshCw, Search, Check } from 'lucide-react';
import { TenantListItem } from '../services/rentalUser.service';
import {
  rentalBillingApi,
  BillListItem,
  RentManagementMonthlyRecord,
} from '../services/rentalBilling.service';
import { rentalNoticeApi } from '../services/rentalNotice.service';
import { amountToHindiWords } from '../utils/hindiNumberWords';
import { toAsciiDigits, transliterateToHindiManual } from '../utils/transliterate';

const FORM20_SERIAL_STORAGE_KEY = 'zpa_form20_serial_seq';

const getNextForm20Serial = (rawOverride?: string): string => {
  if (rawOverride) {
    const digits = toAsciiDigits(rawOverride).replace(/\D/g, '');
    if (digits.length >= 4) return digits.slice(-4);
    if (digits.length > 0) return digits.padStart(4, '0');
  }
  try {
    const prev = parseInt(localStorage.getItem(FORM20_SERIAL_STORAGE_KEY) || '2895', 10);
    const next = Number.isFinite(prev) && prev >= 1000 && prev < 9999 ? prev + 1 : 2896;
    localStorage.setItem(FORM20_SERIAL_STORAGE_KEY, String(next));
    return String(next).padStart(4, '0');
  } catch {
    return String(Math.floor(1000 + Math.random() * 9000));
  }
};

export interface Form20DemandRow {
  id: string;
  demandNo: string;
  description: string;
  period: string;
  rupees: string;
  paise: string;
}

export interface Form20InitialData {
  tenantId?: string;
  serialNumber?: string;
  date?: string; // YYYY-MM-DD
  recipientName?: string;
  recipientAddress?: string;
  district?: string;
  rows?: Form20DemandRow[];
  autoDownload?: boolean;
}

interface DemandLetterForm20ModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenants: TenantListItem[];
  initialData?: Form20InitialData | null;
  isHi?: boolean;
  saveRecordOnGenerate?: boolean;
  onSavedRecord?: () => void;
}

export const jpegToPdfBlob = (jpegBytes: Uint8Array, imgWidth: number, imgHeight: number): Blob => {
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

export const wrapLines = (ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] => {
  const paragraphs = (text || '').split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para.trim()) continue;
    const words = para.split(/\s+/);
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width > maxW && line) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
  }
  return lines.length > 0 ? lines : [''];
};

const formatDisplayDate = (isoDate: string): string => {
  if (!isoDate) return new Date().toLocaleDateString('en-GB');
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return isoDate;
};

const HI_MONTH_NAMES = [
  'जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून',
  'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर',
];

const formatHindiMonthYear = (ym: string): string => {
  const m = /^(\d{4})-(\d{1,2})$/.exec((ym || '').trim());
  if (!m) return ym || '—';
  const idx = parseInt(m[2], 10) - 1;
  if (idx >= 0 && idx <= 11) {
    return `${HI_MONTH_NAMES[idx]} ${m[1]}`;
  }
  return ym;
};

export type Form20RecordInput = Pick<
  RentManagementMonthlyRecord,
  'billingMonth' | 'rentAmount' | 'totalAmountDue' | 'balanceDue' | 'status'
>;

/**
 * Converts unpaid monthly records into monthly Form 20 demand rows (each month with its 18% GST).
 */
export function buildForm20RowsFromMonthlyRecords(
  records: Form20RecordInput[]
): Form20DemandRow[] {
  const due = (records || [])
    .filter(
      (r) =>
        r.status !== 'PAID' &&
        r.status !== 'UPCOMING' &&
        r.status !== 'NOT_ALLOTTED' &&
        Number(r.balanceDue || 0) > 0
    )
    .sort((a, b) => a.billingMonth.localeCompare(b.billingMonth));

  if (due.length === 0) {
    return [
      {
        id: `row-${Date.now()}-1`,
        demandNo: '1',
        description: 'किराया @ ₹0 / माह',
        period: '—',
        rupees: '0',
        paise: '00',
      },
    ];
  }

  return due.map((rec, i) => {
    const dueBal = Number(rec.balanceDue || 0);
    const rs = Math.floor(dueBal);
    const ps = String(Math.round((dueBal - rs) * 100)).padStart(2, '0');
    const baseRent = Math.round(Number(rec.rentAmount || 0));
    const gstAmt = Math.max(0, Math.round(Number(rec.totalAmountDue || 0) - baseRent));
    const description =
      gstAmt > 0
        ? `किराया ₹${baseRent.toLocaleString('en-IN')} + 18% GST (₹${gstAmt.toLocaleString('en-IN')})`
        : `किराया @ ₹${baseRent.toLocaleString('en-IN')} / माह`;

    return {
      id: `row-m-${i}-${rec.billingMonth}`,
      demandNo: String(i + 1),
      description,
      period: formatHindiMonthYear(rec.billingMonth),
      rupees: String(rs),
      paise: ps,
    };
  });
}

export const DemandLetterForm20Modal: React.FC<DemandLetterForm20ModalProps> = ({
  isOpen,
  onClose,
  tenants,
  initialData,
  isHi = true,
  saveRecordOnGenerate = false,
  onSavedRecord,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const savedRecordKeyRef = useRef<string | null>(null);
  const autoDownloadTriggeredRef = useRef(false);
  const handleDownloadPdfRef = useRef<() => Promise<void>>(async () => {});

  const [selectedTenantId, setSelectedTenantId] = useState('');
  const [tenantSearch, setTenantSearch] = useState('');
  const [translatingSearch, setTranslatingSearch] = useState(false);
  const [loadingTenantDues, setLoadingTenantDues] = useState(false);
  const [savingRecord, setSavingRecord] = useState(false);
  const [savedRecordId, setSavedRecordId] = useState<string | null>(null);
  const [formReadyForAutoDownload, setFormReadyForAutoDownload] = useState(false);

  // Official Letterhead constants (automatically filled)
  const panNo = 'AAALZ0285A';
  const gstNo = '05AAALZ0285A1Z9';
  const bankAccountNo = '0415104000031073';
  const officePhones = '05962 - 230028, 05962 - 230006';
  const zilaName = 'अल्मोड़ा';
  const designation = 'कर अधिकारी / जिला पंचायत अल्मोड़ा';

  const [serialNumber, setSerialNumber] = useState('');
  const [issueDate, setIssueDate] = useState(todayIso);
  const [recipientName, setRecipientName] = useState('');
  const [recipientAddress, setRecipientAddress] = useState('');
  const [districtName, setDistrictName] = useState('अल्मोड़ा');
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const [rows, setRows] = useState<Form20DemandRow[]>([
    {
      id: 'row-init-1',
      demandNo: '1',
      description: 'किराया @ ₹0 / माह',
      period: '—',
      rupees: '0',
      paise: '00',
    },
  ]);

  const normalizeBillYm = (b: BillListItem): string => {
    const bm = (b.billingMonth || '').trim();
    if (/^\d{4}-\d{1,2}$/.test(bm)) {
      const [y, m] = bm.split('-');
      return `${y}-${m.padStart(2, '0')}`;
    }
    if (/^\d{1,2}$/.test(bm) && b.billingYear) {
      return `${b.billingYear}-${bm.padStart(2, '0')}`;
    }
    return bm || String(b.billingYear || '');
  };

  const loadTenantIntoForm = async (tenantId: string) => {
    if (!tenantId) return;
    setLoadingTenantDues(true);
    try {
      const [overviewRes, billsRes] = await Promise.all([
        rentalBillingApi.getRentManagementOverview({ tenantId }),
        rentalBillingApi.listBills({ userId: tenantId, limit: 100 }),
      ]);
      const card = overviewRes?.data?.tenants?.[0];
      const allBills = billsRes?.data?.data || [];

      if (card) {
        setRecipientName(toAsciiDigits(card.fullName));
        const addrParts = [
          card.shop?.shopCode ? `दुकान सं० ${toAsciiDigits(card.shop.shopCode)}` : '',
          card.shop?.address || card.shop?.location || '',
        ].filter(Boolean);
        setRecipientAddress(toAsciiDigits(addrParts.join(', ')));
      }

      const unpaidBillRecords: Form20RecordInput[] = allBills
        .filter(
          (b) =>
            b.status !== 'PAID' &&
            b.status !== 'CANCELLED' &&
            Number(b.balanceDue || 0) > 0
        )
        .map((b) => ({
          billingMonth: normalizeBillYm(b),
          rentAmount: Number(b.rentAmount || 0),
          totalAmountDue: Number(b.totalAmountDue || 0),
          balanceDue: Number(b.balanceDue || 0),
          status:
            b.status === 'PENDING'
              ? 'UNPAID'
              : (b.status as Form20RecordInput['status']),
        }));

      const sourceRecords =
        unpaidBillRecords.length > 0 ? unpaidBillRecords : card?.monthlyRecords || [];
      setRows(buildForm20RowsFromMonthlyRecords(sourceRecords));
    } catch (err) {
      console.warn('Could not load tenant dues for Form 20:', err);
    } finally {
      setLoadingTenantDues(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      savedRecordKeyRef.current = null;
      autoDownloadTriggeredRef.current = false;
      setSavedRecordId(null);
      setFormReadyForAutoDownload(false);
      return;
    }

    let cancelled = false;
    savedRecordKeyRef.current = null;
    autoDownloadTriggeredRef.current = false;
    setSavedRecordId(null);
    setFormReadyForAutoDownload(false);
    setTenantSearch('');
    setSerialNumber(getNextForm20Serial(initialData?.serialNumber));
    setIssueDate(initialData?.date || todayIso);
    setDistrictName(initialData?.district || 'अल्मोड़ा');

    const hasCustomInitial =
      initialData != null &&
      !initialData.tenantId &&
      Boolean(initialData.recipientName || (initialData.rows && initialData.rows.length > 0));
    const targetTenantId = hasCustomInitial
      ? ''
      : initialData?.tenantId || tenants[0]?.id || '';

    const hydrate = async () => {
      if (targetTenantId) {
        setSelectedTenantId(targetTenantId);
        if (initialData?.tenantId === targetTenantId && initialData.recipientName) {
          setRecipientName(initialData.recipientName);
        }
        if (initialData?.tenantId === targetTenantId && initialData.recipientAddress) {
          setRecipientAddress(initialData.recipientAddress);
        }
        if (initialData?.tenantId === targetTenantId && initialData.rows && initialData.rows.length > 0) {
          setRows(initialData.rows);
        } else {
          await loadTenantIntoForm(targetTenantId);
        }
      } else {
        setSelectedTenantId('');
        setRecipientName(initialData?.recipientName || '');
        setRecipientAddress(initialData?.recipientAddress || '');
        setRows(
          initialData?.rows && initialData.rows.length > 0
            ? initialData.rows
            : [
                {
                  id: `row-${Date.now()}-1`,
                  demandNo: '1',
                  description: 'किराया @ ₹0 / माह',
                  period: '—',
                  rupees: '0',
                  paise: '00',
                },
              ]
        );
      }
      if (!cancelled) {
        setFormReadyForAutoDownload(true);
      }
    };

    hydrate();
    return () => {
      cancelled = true;
    };
  }, [isOpen, initialData]);

  const normalizedTenantSearch = toAsciiDigits(tenantSearch).trim().toLowerCase();
  const filteredTenants = useMemo(() => {
    if (!normalizedTenantSearch) return tenants;
    return tenants.filter((t) => {
      const name = (t.fullName || '').toLowerCase();
      const mobile = (t.mobile || '').toLowerCase();
      const shop = (t.assignedProperty?.propertyNumber || '').toLowerCase();
      const code = (t.userCode || '').toLowerCase();
      return (
        name.includes(normalizedTenantSearch) ||
        mobile.includes(normalizedTenantSearch) ||
        shop.includes(normalizedTenantSearch) ||
        code.includes(normalizedTenantSearch)
      );
    });
  }, [tenants, normalizedTenantSearch]);

  const totals = useMemo(() => {
    let totalPaiseSum = 0;
    for (const r of rows) {
      const rs = Math.max(0, parseInt(toAsciiDigits(r.rupees).replace(/\D/g, '') || '0', 10));
      const ps = Math.max(0, Math.min(99, parseInt(toAsciiDigits(r.paise).replace(/\D/g, '') || '0', 10)));
      totalPaiseSum += rs * 100 + ps;
    }
    const rupees = Math.floor(totalPaiseSum / 100);
    const paise = String(totalPaiseSum % 100).padStart(2, '0');
    const amountNum = totalPaiseSum / 100;
    return {
      rupees,
      paise,
      amountNum,
      words: amountToHindiWords(rupees),
    };
  }, [rows]);

  useEffect(() => {
    if (
      isOpen &&
      initialData?.autoDownload &&
      formReadyForAutoDownload &&
      !loadingTenantDues &&
      !autoDownloadTriggeredRef.current &&
      (Boolean(selectedTenantId) || Boolean(recipientName.trim()))
    ) {
      autoDownloadTriggeredRef.current = true;
      const timer = setTimeout(() => {
        handleDownloadPdfRef.current();
      }, 80);
      return () => clearTimeout(timer);
    }
  }, [isOpen, initialData, formReadyForAutoDownload, loadingTenantDues, selectedTenantId, recipientName]);

  if (!isOpen) return null;

  const handleSelectTenant = (tid: string) => {
    savedRecordKeyRef.current = null;
    setSavedRecordId(null);
    setSelectedTenantId(tid);
    if (!tid) return;
    setSerialNumber(getNextForm20Serial());
    loadTenantIntoForm(tid);
  };

  const handleTransliterateSearch = async () => {
    if (!tenantSearch.trim()) return;
    setTranslatingSearch(true);
    try {
      const converted = await transliterateToHindiManual(tenantSearch);
      setTenantSearch(converted);
      const q = toAsciiDigits(converted).trim().toLowerCase();
      const matches = tenants.filter(
        (t) =>
          (t.fullName || '').toLowerCase().includes(q) ||
          (t.mobile || '').toLowerCase().includes(q) ||
          (t.assignedProperty?.propertyNumber || '').toLowerCase().includes(q)
      );
      if (matches.length > 0 && !matches.some((m) => m.id === selectedTenantId)) {
        handleSelectTenant(matches[0].id);
      }
    } finally {
      setTranslatingSearch(false);
    }
  };

  const loadImage = (src: string): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  const drawContainedImage = (
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement | null,
    boxX: number,
    boxY: number,
    boxSize: number
  ) => {
    if (!img || !img.naturalWidth || !img.naturalHeight) return;
    const ratio = Math.min(boxSize / img.naturalWidth, boxSize / img.naturalHeight);
    const w = img.naturalWidth * ratio;
    const h = img.naturalHeight * ratio;
    const x = boxX + (boxSize - w) / 2;
    const y = boxY + (boxSize - h) / 2;
    ctx.drawImage(img, x, y, w, h);
  };

  const saveManualNoticeRecordIfNeeded = async () => {
    if (!saveRecordOnGenerate) return;
    const recipientLabel = recipientName.trim();
    if (!recipientLabel) return;
    const cleanSerial = toAsciiDigits(serialNumber || '0001');
    const recordKey = `${selectedTenantId || recipientLabel}:${cleanSerial}`;
    if (savedRecordKeyRef.current === recordKey) return;

    setSavingRecord(true);
    try {
      const breakdownLines = rows
        .map((r, idx) => `${idx + 1}. ${r.period || '—'} — ${r.description} : ₹${r.rupees || '0'}`)
        .join('\n');
      const summaryMessage = [
        'प्रपत्र संख्या - 20 (मांग का बिल / मैनुअल नोटिस)',
        `क्रमांक: ${cleanSerial}`,
        `दिनांक: ${formatDisplayDate(issueDate)}`,
        `किरायेदार: ${recipientLabel}`,
        `दुकान का पता: ${recipientAddress.trim() || '—'}`,
        '',
        'मासिक विवरण:',
        breakdownLines,
        '',
        `कुल बकाया: ₹${totals.rupees.toLocaleString('en-IN')} (${totals.words})`,
      ].join('\n');

      const res = await rentalNoticeApi.createNotice({
        title: `मैनुअल नोटिस (प्रपत्र-20 • क्र. ${cleanSerial})`,
        message: summaryMessage,
        category: 'INDIVIDUAL',
        recipientUserId: selectedTenantId || undefined,
        priority: 'NORMAL',
        issueDate,
        shopAddress: recipientAddress.trim() || undefined,
        dueAmount: `₹${totals.rupees.toLocaleString('en-IN')}`,
        skipWhatsApp: true,
      });

      savedRecordKeyRef.current = recordKey;
      setSavedRecordId(res?.data?.id || recordKey);
      onSavedRecord?.();
    } catch (err) {
      console.warn('Could not save manual Form 20 notice record:', err);
    } finally {
      setSavingRecord(false);
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      await saveManualNoticeRecordIfNeeded();
      const [ukLogoImg, prLogoImg] = await Promise.all([
        loadImage('/assets/logo1.webp'),
        loadImage('/assets/logo2.webp'),
      ]);

      const scale = 2;
      const W = 840;
      const padX = 48;
      const contentW = W - padX * 2;
      const fontBase = "'Noto Sans Devanagari', 'Segoe UI', Arial, sans-serif";

      const measureCanvas = document.createElement('canvas');
      const mCtx = measureCanvas.getContext('2d');
      if (!mCtx) return;

      // Measure row heights first
      mCtx.font = `600 13px ${fontBase}`;
      const rowLayouts = rows.map((r) => {
        const descLines = wrapLines(mCtx, r.description || '—', 255);
        const periodLines = wrapLines(mCtx, r.period || '—', 185);
        const maxLines = Math.max(descLines.length, periodLines.length, 1);
        const rowH = Math.max(38, maxLines * 20 + 16);
        return { r, descLines, periodLines, rowH };
      });

      const tableRowsHeight = rowLayouts.reduce((s, item) => s + item.rowH, 0);
      const minFillerHeight = Math.max(40, 250 - tableRowsHeight);
      const H = Math.max(1110, 615 + tableRowsHeight + minFillerHeight);

      const canvas = document.createElement('canvas');
      canvas.width = W * scale;
      canvas.height = H * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.scale(scale, scale);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);

      // Clean outer border
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(24, 24, W - 48, H - 48);

      // Top PAN / GST / Bank (Left) & Office Phone (Right)
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'left';
      ctx.font = `600 12.5px ${fontBase}`;
      ctx.fillText(`पैन नं. - ${toAsciiDigits(panNo)}`, padX, 54);
      ctx.fillText(`जी. एस. टी. नं. - ${toAsciiDigits(gstNo)}`, padX, 74);
      ctx.fillText(`जी.एस.टी. आई.डी.बी.आई बैंक खाता सं. - ${toAsciiDigits(bankAccountNo)}`, padX, 94);

      ctx.textAlign = 'right';
      ctx.fillText(`कार्यालय दूरभाष: ${toAsciiDigits(officePhones)}`, W - padX, 54);

      // Left (Uttarakhand State Emblem) & Right (Panchayati Raj Logo) beside Form Title
      drawContainedImage(ctx, ukLogoImg, padX, 112, 66);
      drawContainedImage(ctx, prLogoImg, W - padX - 66, 112, 66);

      // Center Title
      ctx.textAlign = 'center';
      ctx.font = `bold 20px ${fontBase}`;
      ctx.fillText('जिला पंचायत/क्षेत्र पंचायत - प्रपत्र संख्या - 20', W / 2, 138);
      ctx.font = `bold 16px ${fontBase}`;
      ctx.fillText('(नियम 96 (1) देखिये)', W / 2, 162);

      // Zila Panchayat Line
      ctx.textAlign = 'left';
      ctx.font = `600 14px ${fontBase}`;
      ctx.fillText(`जिला पंचायत क्षेत्र पंचायत:  ${zilaName || 'अल्मोड़ा'}`, padX, 204);
      ctx.textAlign = 'right';
      ctx.fillText(`जिला:  ${districtName || 'अल्मोड़ा'}`, W - padX, 204);

      // Mang ka Patra + Kramank
      ctx.textAlign = 'center';
      ctx.font = `bold 18px ${fontBase}`;
      ctx.fillText('मांग का पत्र', W / 2, 242);
      ctx.textAlign = 'right';
      ctx.font = `bold 14px ${fontBase}`;
      ctx.fillText(`क्रमांक: ${toAsciiDigits(serialNumber || '—')}`, W - padX, 234);

      // Addressee Section
      ctx.textAlign = 'left';
      ctx.font = `600 14px ${fontBase}`;
      ctx.fillText('सेवा में,', padX, 276);
      ctx.fillText(`(नाम) श्री / श्रीमती:  ${recipientName || '...................................................'}`, padX + 24, 302);

      const addrLines = wrapLines(ctx, `पता:  ${recipientAddress || '...................................................'}`, contentW - 24);
      let curY = 328;
      for (const line of addrLines) {
        ctx.fillText(line, padX + 24, curY);
        curY += 22;
      }
      ctx.fillText(`जिला:  ${districtName || 'अल्मोड़ा'}`, padX + 24, curY);
      curY += 20;

      // Table Coordinates
      const col1W = 68; // मांग संख्या
      const col2W = 282; // मांग का प्रकार और विवरण
      const col3W = 214; // अवधि
      const col4RupeesW = 120; // रु०
      const col4PaiseW = contentW - (col1W + col2W + col3W + col4RupeesW); // पै०
      const x1 = padX;
      const x2 = x1 + col1W;
      const x3 = x2 + col2W;
      const x4 = x3 + col3W;
      const x5 = x4 + col4RupeesW;
      const xEnd = padX + contentW;

      const headerH = 48;
      const tableTop = curY + 8;

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x1, tableTop, contentW, headerH);
      ctx.strokeRect(x1, tableTop, contentW, headerH);

      // Vertical header separators
      ctx.beginPath();
      ctx.moveTo(x2, tableTop); ctx.lineTo(x2, tableTop + headerH);
      ctx.moveTo(x3, tableTop); ctx.lineTo(x3, tableTop + headerH);
      ctx.moveTo(x4, tableTop); ctx.lineTo(x4, tableTop + headerH);
      ctx.moveTo(x4, tableTop + 24); ctx.lineTo(xEnd, tableTop + 24);
      ctx.moveTo(x5, tableTop + 24); ctx.lineTo(x5, tableTop + headerH);
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.font = `bold 12.5px ${fontBase}`;
      ctx.fillText('मांग', x1 + col1W / 2, tableTop + 20);
      ctx.fillText('संख्या', x1 + col1W / 2, tableTop + 37);
      ctx.fillText('मांग का प्रकार और विवरण', x2 + col2W / 2, tableTop + 29);
      ctx.fillText('अवधि', x3 + col3W / 2, tableTop + 29);
      ctx.fillText('धनराशि', x4 + (col4RupeesW + col4PaiseW) / 2, tableTop + 17);
      ctx.fillText('रु०', x4 + col4RupeesW / 2, tableTop + 40);
      ctx.fillText('पै०', x5 + col4PaiseW / 2, tableTop + 40);

      // Table body rows
      let rowY = tableTop + headerH;
      ctx.font = `600 13px ${fontBase}`;

      for (const item of rowLayouts) {
        const { r, descLines, periodLines, rowH } = item;
        ctx.strokeRect(x1, rowY, contentW, rowH);
        ctx.beginPath();
        ctx.moveTo(x2, rowY); ctx.lineTo(x2, rowY + rowH);
        ctx.moveTo(x3, rowY); ctx.lineTo(x3, rowY + rowH);
        ctx.moveTo(x4, rowY); ctx.lineTo(x4, rowY + rowH);
        ctx.moveTo(x5, rowY); ctx.lineTo(x5, rowY + rowH);
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.fillText(toAsciiDigits(r.demandNo || ''), x1 + col1W / 2, rowY + 23);

        ctx.textAlign = 'left';
        descLines.forEach((line, lIdx) => {
          ctx.fillText(line, x2 + 10, rowY + 22 + lIdx * 19);
        });
        periodLines.forEach((line, lIdx) => {
          ctx.fillText(line, x3 + 10, rowY + 22 + lIdx * 19);
        });

        ctx.textAlign = 'right';
        ctx.fillText(Number(r.rupees || 0).toLocaleString('en-IN'), x5 - 10, rowY + 23);
        ctx.textAlign = 'center';
        ctx.fillText((r.paise || '00').padStart(2, '0'), x5 + col4PaiseW / 2, rowY + 23);

        rowY += rowH;
      }

      // Blank filler box to match Form 20 register proportions
      if (minFillerHeight > 0) {
        ctx.strokeRect(x1, rowY, contentW, minFillerHeight);
        ctx.beginPath();
        ctx.moveTo(x2, rowY); ctx.lineTo(x2, rowY + minFillerHeight);
        ctx.moveTo(x3, rowY); ctx.lineTo(x3, rowY + minFillerHeight);
        ctx.moveTo(x4, rowY); ctx.lineTo(x4, rowY + minFillerHeight);
        ctx.moveTo(x5, rowY); ctx.lineTo(x5, rowY + minFillerHeight);
        ctx.stroke();
        rowY += minFillerHeight;
      }

      // Total Row
      const totalRowH = 42;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x1, rowY, contentW, totalRowH);
      ctx.strokeRect(x1, rowY, contentW, totalRowH);
      ctx.beginPath();
      ctx.moveTo(x4, rowY); ctx.lineTo(x4, rowY + totalRowH);
      ctx.moveTo(x5, rowY); ctx.lineTo(x5, rowY + totalRowH);
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'left';
      ctx.font = `600 12.5px ${fontBase}`;
      ctx.fillText(`(${totals.words})`, x1 + 10, rowY + 26);

      ctx.textAlign = 'right';
      ctx.font = `bold 14.5px ${fontBase}`;
      ctx.fillText('कुल योग', x4 - 14, rowY + 26);
      ctx.fillText(totals.rupees.toLocaleString('en-IN'), x5 - 10, rowY + 26);
      ctx.textAlign = 'center';
      ctx.fillText(totals.paise, x5 + col4PaiseW / 2, rowY + 26);

      rowY += totalRowH + 22;

      // Warning Footnote (Exact wording from Form 20)
      ctx.textAlign = 'left';
      ctx.font = `600 12.5px ${fontBase}`;
      const warningText =
        'इस बिल की धनराशि का भुगतान इसके प्रस्तुत किये जाने के 15 दिन के भीतर अवश्य दिया जाना चाहिये अन्यथा मांग का नोटिस, और यदि आवश्यक हो, तो अभिहरण एवं कुर्की के अधिपत्र (वारंट) जारी किये जायेंगे ।';
      const warningLines = wrapLines(ctx, warningText, contentW);
      for (const wl of warningLines) {
        ctx.fillText(wl, padX, rowY);
        rowY += 19;
      }

      // Footer Signatures
      const footerY = Math.max(rowY + 42, H - 134);
      ctx.font = `bold 13.5px ${fontBase}`;
      ctx.textAlign = 'left';
      ctx.fillText(`दिनांक:  ${formatDisplayDate(issueDate)}`, padX, footerY);
      ctx.fillText('मोहर', padX, footerY + 34);

      ctx.textAlign = 'right';
      ctx.fillText('हस्ताक्षर ............................................', W - padX, footerY);
      ctx.font = `600 13px ${fontBase}`;
      ctx.fillText(`पदनाम: ${designation}`, W - padX, footerY + 28);

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, footerY + 48);
      ctx.lineTo(W - padX, footerY + 48);
      ctx.stroke();

      ctx.fillStyle = '#334155';
      ctx.textAlign = 'center';
      ctx.font = `600 12px ${fontBase}`;
      ctx.fillText('नोट: यह सिस्टम द्वारा जनरेट किया गया नोटिस है।', W / 2, footerY + 70);

      // Convert Canvas -> JPEG -> PDF
      const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
      const base64 = dataUrl.split(',')[1];
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const pdfBlob = jpegToPdfBlob(bytes, canvas.width, canvas.height);
      const url = URL.createObjectURL(pdfBlob);
      const link = document.createElement('a');
      const safeName = (recipientName || 'Demand').replace(/[^a-zA-Z0-9\u0900-\u097F]+/g, '_').slice(0, 30);
      link.href = url;
      link.download = `Prapatra_20_${toAsciiDigits(serialNumber || safeName)}_${issueDate}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      if (initialData?.autoDownload) {
        setTimeout(() => {
          onClose();
        }, 250);
      }
    } finally {
      setDownloadingPdf(false);
    }
  };

  handleDownloadPdfRef.current = handleDownloadPdf;

  const handlePrintNotice = async () => {
    await saveManualNoticeRecordIfNeeded();
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-950/80 p-2.5 sm:p-5 backdrop-blur-sm"
      onClick={onClose}
    >
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #official-form20-print,
          #official-form20-print * {
            visibility: visible !important;
          }
          #official-form20-print {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 8mm !important;
            background: #ffffff !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>
      <div
        className="bg-white rounded-2xl max-w-5xl w-full shadow-2xl border border-slate-300 overflow-hidden print:overflow-visible print:shadow-none print:border-0 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Toolbar (Hidden in Print) */}
        <div className="no-print px-3.5 py-3 sm:px-6 sm:py-4 bg-[#0B3B60] text-white flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold">
              {isHi
                ? 'मैनुअल नोटिस'
                : 'Manual Notice'}
            </h3>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            {saveRecordOnGenerate && (
              <button
                type="button"
                onClick={saveManualNoticeRecordIfNeeded}
                disabled={savingRecord || Boolean(savedRecordId) || !recipientName.trim()}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-75 whitespace-nowrap ${
                  savedRecordId
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                    : 'bg-amber-500 hover:bg-amber-600 text-white'
                }`}
              >
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {savedRecordId
                    ? isHi
                      ? 'रिकॉर्ड सेव हो गया'
                      : 'Record Saved'
                    : savingRecord
                      ? isHi
                        ? 'सेव हो रहा है...'
                        : 'Saving...'
                      : isHi
                        ? 'रिकॉर्ड सेव करें'
                        : 'Save Record'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>
                {downloadingPdf
                  ? isHi
                    ? 'PDF बन रहा है...'
                    : 'Generating PDF...'
                  : isHi
                    ? 'PDF डाउनलोड करें'
                    : 'Download PDF'}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePrintNotice}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>{isHi ? 'प्रिंट' : 'Print'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 sm:p-6 space-y-4 sm:space-y-5 max-h-[calc(100dvh-5.5rem)] sm:max-h-[calc(100vh-8rem)] overflow-y-auto print:max-h-none print:overflow-visible">
          {/* Minimal Tenant Selector Bar (Hidden in Print) */}
          <div className="no-print bg-slate-50 border border-slate-200 rounded-xl p-3.5 sm:p-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              {/* Search Box with Hindi Transliteration */}
              <div className="md:col-span-5">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  {isHi ? 'नाम या नंबर से खोजें' : 'Search by Name or Number'}
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={tenantSearch}
                    onChange={(e) => setTenantSearch(e.target.value)}
                    placeholder={isHi ? 'नाम, मोबाइल या दुकान नं०...' : 'Name, mobile or shop no...'}
                    className="w-full pl-9 pr-14 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 outline-none focus:border-[#0B3B60]"
                  />
                  <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {tenantSearch && (
                      <button
                        type="button"
                        onClick={() => setTenantSearch('')}
                        className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                        title={isHi ? 'साफ़ करें' : 'Clear'}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleTransliterateSearch}
                      disabled={translatingSearch || !tenantSearch.trim()}
                      title="English -> Hindi"
                      className="text-[11px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold cursor-pointer disabled:opacity-40"
                    >
                      {translatingSearch ? <RefreshCw className="w-3 h-3 animate-spin" /> : '🌐'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Tenant Dropdown */}
              <div className="md:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  {isHi
                    ? `किरायेदार चुनें`
                    : `Select Tenant`}
                </label>
                <select
                  value={selectedTenantId}
                  onChange={(e) => handleSelectTenant(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-[#0B3B60]"
                >
                  {filteredTenants.length === 0 ? (
                    <option value="">
                      {isHi ? 'कोई किरायेदार नहीं मिला' : 'No matching tenant'}
                    </option>
                  ) : (
                    filteredTenants.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName} ({t.mobile})
                        {t.assignedProperty?.propertyNumber ? ` • ${t.assignedProperty.propertyNumber}` : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Auto 4-digit Serial Badge */}
              <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-2">
                {loadingTenantDues && (
                  <RefreshCw className="w-4 h-4 animate-spin text-[#0B3B60]" />
                )}
                <span className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-bold text-[#0B3B60] tabular-nums">
                  <span>{isHi ? 'क्रमांक:' : 'Serial:'}</span>
                  <span>{toAsciiDigits(serialNumber)}</span>
                </span>
              </div>
            </div>
          </div>

          {/* ── PRINTABLE OFFICIAL PRAPATRA - 20 SHEET PREVIEW ── */}
          <div
            id="official-form20-print"
            className="bg-white border-2 border-slate-900 p-3.5 min-[400px]:p-5 sm:p-8 print:p-8 text-slate-900 text-xs sm:text-[13px] leading-relaxed"
          >
            {/* Header Top Bar */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-[11px] sm:text-xs font-semibold">
              <div className="space-y-0.5 break-words">
                <div>पैन नं. – {toAsciiDigits(panNo)}</div>
                <div>जी. एस. टी. नं. – {toAsciiDigits(gstNo)}</div>
                <div>जी.एस.टी. आई.डी.बी.आई बैंक खाता सं. – {toAsciiDigits(bankAccountNo)}</div>
              </div>
              <div className="sm:text-right">
                <div>कार्यालय दूरभाष: {toAsciiDigits(officePhones)}</div>
              </div>
            </div>

            {/* Form Title with Left Uttarakhand Logo & Right Panchayati Raj Logo */}
            <div className="mt-4 flex items-center justify-between gap-2 sm:gap-3 print:gap-3">
              <img
                src="/assets/logo1.webp"
                alt="उत्तराखंड शासन राजचिह्न"
                className="w-9 h-9 min-[400px]:w-12 min-[400px]:h-12 sm:w-16 sm:h-16 print:w-16 print:h-16 object-contain shrink-0"
              />
              <div className="text-center space-y-0.5 flex-1 min-w-0">
                <h2 className="text-xs min-[400px]:text-sm sm:text-lg print:text-lg font-extrabold text-slate-900 leading-snug">
                  जिला पंचायत/क्षेत्र पंचायत - प्रपत्र संख्या - 20
                </h2>
                <p className="text-[11px] sm:text-sm print:text-sm font-bold text-slate-900">(नियम 96 (1) देखिये)</p>
              </div>
              <img
                src="/assets/logo2.webp"
                alt="पंचायती राज प्रतीक"
                className="w-9 h-9 min-[400px]:w-12 min-[400px]:h-12 sm:w-16 sm:h-16 print:w-16 print:h-16 object-contain shrink-0"
              />
            </div>

            {/* Zila & Serial Row */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-[13px]">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span>
                  जिला पंचायत क्षेत्र पंचायत{' '}
                  <strong className="border-b border-dotted border-slate-700 px-2">
                    {zilaName}
                  </strong>
                </span>
                <span>
                  जिला{' '}
                  <strong className="border-b border-dotted border-slate-700 px-2">
                    {districtName}
                  </strong>
                </span>
              </div>
              <div className="font-bold">
                क्रमांक{' '}
                <span className="border-b border-dotted border-slate-700 px-2 tabular-nums">
                  {toAsciiDigits(serialNumber || '—')}
                </span>
              </div>
            </div>

            <div className="text-center mt-3 mb-2">
              <h3 className="text-sm sm:text-base font-extrabold underline underline-offset-4">
                मांग का पत्र
              </h3>
            </div>

            {/* Addressee */}
            <div className="space-y-1.5 mb-4">
              <div className="font-semibold">सेवा में,</div>
              <div className="pl-2 sm:pl-6 print:pl-6 flex flex-wrap gap-1.5">
                <span>(नाम) श्री / श्रीमती</span>
                <strong className="border-b border-dotted border-slate-700 flex-1 min-w-[120px] sm:min-w-[180px] break-words">
                  {recipientName || ' '}
                </strong>
              </div>
              <div className="pl-2 sm:pl-6 print:pl-6 flex flex-wrap gap-1.5">
                <span>पता</span>
                <strong className="border-b border-dotted border-slate-700 flex-1 min-w-[120px] sm:min-w-[200px] break-words">
                  {recipientAddress || ' '}
                </strong>
              </div>
              <div className="pl-2 sm:pl-6 print:pl-6 flex flex-wrap gap-1.5">
                <span>जिला</span>
                <strong className="border-b border-dotted border-slate-700 min-w-[110px] sm:min-w-[140px]">
                  {districtName}
                </strong>
              </div>
            </div>

            {/* Demand Table */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] print:min-w-0 border-collapse border border-slate-900 text-xs sm:text-[13px]">
                <thead>
                  <tr className="bg-slate-50 font-bold text-center">
                    <th rowSpan={2} className="border border-slate-900 px-2 py-2 w-14">
                      मांग संख्या
                    </th>
                    <th rowSpan={2} className="border border-slate-900 px-3 py-2">
                      मांग का प्रकार और विवरण
                    </th>
                    <th rowSpan={2} className="border border-slate-900 px-3 py-2">
                      अवधि
                    </th>
                    <th colSpan={2} className="border border-slate-900 px-2 py-1">
                      धनराशि
                    </th>
                  </tr>
                  <tr className="bg-slate-50 font-bold text-center">
                    <th className="border border-slate-900 px-2 py-1 w-24">रु०</th>
                    <th className="border border-slate-900 px-2 py-1 w-12">पै०</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="border border-slate-900 px-2 py-2 text-center align-top font-semibold tabular-nums">
                        {toAsciiDigits(r.demandNo || '')}
                      </td>
                      <td className="border border-slate-900 px-3 py-2 align-top font-medium">
                        {r.description || '—'}
                      </td>
                      <td className="border border-slate-900 px-3 py-2 align-top">
                        {r.period || '—'}
                      </td>
                      <td className="border border-slate-900 px-2 py-2 text-right align-top font-semibold tabular-nums">
                        {Number(r.rupees || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="border border-slate-900 px-2 py-2 text-center align-top tabular-nums">
                        {(r.paise || '00').padStart(2, '0')}
                      </td>
                    </tr>
                  ))}

                  <tr className="bg-slate-50 font-bold">
                    <td colSpan={3} className="border border-slate-900 px-3 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[11.5px]">({totals.words})</span>
                        <span className="text-sm font-extrabold">कुल योग</span>
                      </div>
                    </td>
                    <td className="border border-slate-900 px-2 py-2 text-right font-extrabold tabular-nums">
                      {totals.rupees.toLocaleString('en-IN')}
                    </td>
                    <td className="border border-slate-900 px-2 py-2 text-center font-extrabold tabular-nums">
                      {totals.paise}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Legal 15-Day Statutory Notice Paragraph */}
            <p className="mt-4 text-[11.5px] sm:text-xs font-semibold leading-relaxed">
              इस बिल की धनराशि का भुगतान इसके प्रस्तुत किये जाने के 15 दिन के भीतर अवश्य दिया जाना चाहिये अन्यथा मांग का नोटिस, और यदि आवश्यक हो, तो अभिहरण एवं कुर्की के अधिपत्र (वारंट) जारी किये जायेंगे ।
            </p>

            {/* Date & Signature */}
            <div className="mt-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-xs sm:text-[13px]">
              <div className="space-y-4">
                <div>
                  दिनांक:{' '}
                  <strong className="border-b border-dotted border-slate-700 px-2 tabular-nums">
                    {formatDisplayDate(issueDate)}
                  </strong>
                </div>
                <div className="font-semibold">मोहर</div>
              </div>

              <div className="sm:text-right space-y-1">
                <div className="flex items-baseline sm:justify-end gap-1.5">
                  <span>हस्ताक्षर</span>
                  <span className="inline-block border-b border-dotted border-slate-900 w-32 sm:w-44 print:w-44" />
                </div>
                <div className="font-bold">पदनाम: {designation}</div>
              </div>
            </div>

            <div className="mt-5 pt-2.5 border-t border-slate-300 text-center text-[11px] font-semibold text-slate-700">
              नोट: यह सिस्टम द्वारा जनरेट किया गया नोटिस है।
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
export default DemandLetterForm20Modal;
