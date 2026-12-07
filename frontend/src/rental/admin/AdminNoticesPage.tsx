import React, { useState, useEffect } from 'react';
import { AdminLayout } from './AdminLayout';
import { AdminConfirmModal } from './AdminConfirmModal';
import { useLanguage } from '../context/LanguageContext';
import { api } from '@/services/api';
import {
  rentalNoticeApi,
  NoticeItem,
  WhatsAppApiStatus,
} from '../services/rentalNotice.service';
import { rentalUserApi, TenantListItem } from '../services/rentalUser.service';
import {
  rentalBillingApi,
  BillListItem,
  RentManagementTenantCard,
} from '../services/rentalBilling.service';
import {
  DemandLetterForm20Modal,
  Form20InitialData,
  Form20DemandRow,
  jpegToPdfBlob,
  wrapLines,
} from '../components/DemandLetterForm20Modal';
import { toAsciiDigits, transliterateToHindiManual } from '../utils/transliterate';
import {
  RefreshCw,
  Trash2,
  AlertCircle,
  Check,
  CheckCircle2,
  Calendar,
  MessageCircle,
  ExternalLink,
  Send,
  FileText,
  Search,
  X,
  Upload,
  Paperclip,
  Download,
  Eye,
} from 'lucide-react';

const formatNoticeDate = (isoDate: string): string => {
  if (!isoDate) return new Date().toLocaleDateString('en-GB');
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-GB');
};

const isManualForm20Notice = (notice: NoticeItem): boolean =>
  notice.title.includes('प्रपत्र-20') ||
  notice.title.includes('मैनुअल नोटिस') ||
  (notice.message || '').includes('प्रपत्र संख्या - 20');

const extractRecipientDisplayName = (notice: NoticeItem): string => {
  if (notice.recipient?.fullName) return notice.recipient.fullName;
  const matched = /(?:किरायेदार|नाम)[:：\s]*([^\n\r]+)/i.exec(notice.message || '');
  if (matched?.[1]?.trim()) return matched[1].trim();
  return notice.title;
};

const extractRecipientAddress = (notice: NoticeItem): string => {
  const parts = [
    notice.recipient?.shopNumber ? `दुकान सं० ${toAsciiDigits(notice.recipient.shopNumber)}` : '',
    notice.recipient?.address || '',
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(' • ');
  const matched = /दुकान का पता[:：\s]*([^\n\r]+)/i.exec(notice.message || '');
  return matched?.[1]?.trim() || '';
};

const extractForm20Serial = (notice: NoticeItem): string => {
  const matched = /(?:क्रमांक|क्र\.|Serial)[:：\s]*(\d{4})/i.exec(
    `${notice.title}\n${notice.message || ''}`
  );
  return matched?.[1] || notice.noticeNumber;
};

const parseManualForm20Rows = (message: string): Form20DemandRow[] | undefined => {
  const parsed: Form20DemandRow[] = [];
  const lines = (message || '').split(/\r?\n/);
  for (const line of lines) {
    const m = /^(\d+)\.\s+(.+?)\s+—\s+(.+?)\s+:\s+₹([\d,]+)/.exec(line.trim());
    if (m) {
      parsed.push({
        id: `row-parsed-${parsed.length + 1}`,
        demandNo: m[1],
        period: m[2].trim(),
        description: m[3].trim(),
        rupees: m[4].replace(/,/g, ''),
        paise: '00',
      });
    }
  }
  return parsed.length > 0 ? parsed : undefined;
};

const HI_MONTH_NAMES = [
  'जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून',
  'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर',
];
const EN_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const formatBillingMonthLabel = (ym: string, isHi: boolean): string => {
  const m = /^(\d{4})-(\d{1,2})$/.exec((ym || '').trim());
  if (!m) return ym || '—';
  const yr = m[1];
  const idx = parseInt(m[2], 10) - 1;
  if (idx >= 0 && idx <= 11) {
    return `${isHi ? HI_MONTH_NAMES[idx] : EN_MONTH_NAMES[idx]} ${yr}`;
  }
  return ym;
};

const buildTemplateNoticePreview = (params: {
  tenantName: string;
  issueDateIso: string;
  shopAddress: string;
  subject: string;
  dueAmount: string;
  dueMonths: string;
}): string => {
  const name = toAsciiDigits(params.tenantName || 'किरायेदार');
  const dateStr = formatNoticeDate(params.issueDateIso);
  const addr = toAsciiDigits(params.shopAddress || 'जिला पंचायत परिसर अल्मोड़ा');
  const subj = (params.subject || 'कृपया अपना बकाया दुकान किराया नियत तिथि तक जमा करें।').trim();
  const amt = toAsciiDigits((params.dueAmount || '₹0').trim());
  const months = toAsciiDigits((params.dueMonths || '0').trim());

  return `कार्यालय जिला पंचायत अल्मोड़ा

नमस्ते ${name},
दिनांक : ${dateStr}
दुकान का पता : ${addr}

आपके आवंटन के संबंध में आधिकारिक सूचना जारी की गई है:

विषय: ${subj}
बकाया:${amt}
बकाया महीने : ${months}

इस धनराशि का भुगतान इसके प्रस्तुत किये जाने के 15 दिन के भीतर अवश्य दिया जाना चाहिये अन्यथा मांग का नोटिस, और यदि आवश्यक हो, तो अभिहरण एवं कुर्की के अधिपत्र (वारंट) जारी किये जायेंगे ।

कर अधिकारी द्वारा सूचित`;
};

const extractTenantDemandFields = (
  card: RentManagementTenantCard,
  bills: BillListItem[] = []
): {
  shopAddress: string;
  subject: string;
  dueAmount: string;
  dueMonths: string;
} => {
  const shopParts = [
    card.shop?.shopCode ? `दुकान सं० ${toAsciiDigits(card.shop.shopCode)}` : '',
    card.shop?.address || card.shop?.location || '',
  ].filter(Boolean);
  const shopAddress = toAsciiDigits(shopParts.join(' ')) || 'जिला पंचायत परिसर अल्मोड़ा';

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

  const unpaidBills = bills
    .filter(
      (b) =>
        b.status !== 'PAID' &&
        b.status !== 'CANCELLED' &&
        Number(b.balanceDue || 0) > 0
    )
    .sort((a, b) => normalizeBillYm(a).localeCompare(normalizeBillYm(b)));

  const dueMonthsFromCard = (card.monthlyRecords || [])
    .filter(
      (r) =>
        r.status !== 'PAID' &&
        r.status !== 'UPCOMING' &&
        r.status !== 'NOT_ALLOTTED' &&
        Number(r.balanceDue || 0) > 0
    )
    .sort((a, b) => a.billingMonth.localeCompare(b.billingMonth));

  const useBills = unpaidBills.length > 0;
  const totalDue = useBills
    ? Math.round(unpaidBills.reduce((sum, b) => sum + Number(b.balanceDue || 0), 0))
    : dueMonthsFromCard.length > 0
      ? Math.round(dueMonthsFromCard.reduce((sum, r) => sum + Number(r.balanceDue || 0), 0))
      : Math.round(Number(card.summary?.outstandingAmount || 0));

  const monthLabels = useBills
    ? unpaidBills.map((b) => formatBillingMonthLabel(normalizeBillYm(b), true))
    : dueMonthsFromCard.map((m) => formatBillingMonthLabel(m.billingMonth, true));

  const dueCount = monthLabels.length > 0 ? monthLabels.length : Number(card.summary?.unpaidMonthsCount || 0);
  const dueMonths =
    monthLabels.length > 0
      ? `${dueCount} (${monthLabels.join(', ')})`
      : dueCount > 0
        ? String(dueCount)
        : '0';

  const subject =
    totalDue > 0 || dueCount > 0
      ? 'कृपया अपना बकाया दुकान किराया नियत तिथि तक जमा करें।'
      : 'आपके आवंटन के संबंध में आधिकारिक सूचना।';

  return {
    shopAddress,
    subject,
    dueAmount: `₹${totalDue.toLocaleString('en-IN')}`,
    dueMonths,
  };
};

export const AdminNoticesPage: React.FC = () => {
  const { language } = useLanguage();
  const isHi = language === 'hi';
  const todayIso = new Date().toISOString().slice(0, 10);

  // Clean Top Separation: INDIVIDUAL vs PUBLIC
  const [activeTab, setActiveTab] = useState<'INDIVIDUAL' | 'PUBLIC'>('INDIVIDUAL');

  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [search, setSearch] = useState('');
  const [translatingSearch, setTranslatingSearch] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toastNotice, setToastNotice] = useState<{
    id: number;
    messageHi: string;
    messageEn: string;
    closing: boolean;
  } | null>(null);
  const [waStatus, setWaStatus] = useState<WhatsAppApiStatus | null>(null);
  const [sendingWaId, setSendingWaId] = useState<string | null>(null);
  const [whatsappBanner, setWhatsappBanner] = useState<{
    url: string;
    mobile: string;
    tenantName: string;
    sentViaApi: boolean;
    messageId?: string;
    error?: string;
  } | null>(null);

  const showSuccessToast = (messageHi: string, messageEn: string) => {
    setToastNotice({
      id: Date.now(),
      messageHi,
      messageEn,
      closing: false,
    });
  };

  const dismissSuccessToast = () => {
    setToastNotice((prev) => (prev ? { ...prev, closing: true } : null));
    setTimeout(() => {
      setToastNotice((prev) => (prev?.closing ? null : prev));
    }, 320);
  };

  useEffect(() => {
    if (!toastNotice?.id) return;
    const currentId = toastNotice.id;
    const closeAnimTimer = setTimeout(() => {
      setToastNotice((prev) => (prev && prev.id === currentId ? { ...prev, closing: true } : prev));
    }, 4650);
    const removeTimer = setTimeout(() => {
      setToastNotice((prev) => (prev && prev.id === currentId ? null : prev));
    }, 5000);
    return () => {
      clearTimeout(closeAnimTimer);
      clearTimeout(removeTimer);
    };
  }, [toastNotice?.id]);

  // Tenants list
  const [tenants, setTenants] = useState<TenantListItem[]>([]);
  const [tenantSearch, setTenantSearch] = useState('');
  const [translatingTenantSearch, setTranslatingTenantSearch] = useState(false);

  // Individual Notice Composer Modal (Auto-fetched fields for zpa_rental_notice)
  const [indModalOpen, setIndModalOpen] = useState(false);
  const [indTenantId, setIndTenantId] = useState('');
  const [indShopAddress, setIndShopAddress] = useState('');
  const [indTitle, setIndTitle] = useState('');
  const [indDueAmount, setIndDueAmount] = useState('₹0');
  const [indDueMonths, setIndDueMonths] = useState('0');
  const [indTenantCard, setIndTenantCard] = useState<RentManagementTenantCard | null>(null);
  const [loadingIndDues, setLoadingIndDues] = useState(false);
  const [submittingInd, setSubmittingInd] = useState(false);

  // Public Notice Composer Modal (Date + Description + Optional PDF/Image Attachment)
  const [pubModalOpen, setPubModalOpen] = useState(false);
  const [pubDate, setPubDate] = useState(todayIso);
  const [pubMessage, setPubMessage] = useState('');
  const [pubAttachmentFile, setPubAttachmentFile] = useState<File | null>(null);
  const [translatingPubMsg, setTranslatingPubMsg] = useState(false);
  const [submittingPub, setSubmittingPub] = useState(false);

  // Manual Form 20 PDF Modal & Individual Notice Detail Modal
  const [form20Open, setForm20Open] = useState(false);
  const [form20Initial, setForm20Initial] = useState<Form20InitialData | null>(null);
  const [form20SaveOnGenerate, setForm20SaveOnGenerate] = useState(false);
  const [detailNotice, setDetailNotice] = useState<NoticeItem | null>(null);
  const [downloadingNoticeId, setDownloadingNoticeId] = useState<string | null>(null);

  // Delete Confirmation Modal
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    noticeId: string | null;
    title: string;
    loading: boolean;
  }>({
    isOpen: false,
    noticeId: null,
    title: '',
    loading: false,
  });

  const refreshWaStatus = () => {
    rentalNoticeApi
      .getWhatsAppStatus()
      .then((res) => {
        if (res?.data) setWaStatus(res.data);
      })
      .catch(() => { });
  };

  const fetchNotices = async (force = false, searchOverride?: string) => {
    if (force) {
      api.invalidateCache('/rental/notices');
      refreshWaStatus();
    }
    setLoading(true);
    setError('');
    try {
      const q = (searchOverride !== undefined ? searchOverride : search).trim();
      const res = await rentalNoticeApi.listNotices({
        category: activeTab,
        search: toAsciiDigits(q) || undefined,
        page: 1,
        limit: 50,
      });
      if (res && res.data) {
        setNotices(res.data.data || []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load notices.');
    } finally {
      setLoading(false);
    }
  };

  const loadTenantsList = async (): Promise<TenantListItem[]> => {
    if (tenants.length > 0) return tenants;
    try {
      const res = await rentalUserApi.listTenants({ limit: 500 });
      const list = res.data?.data || [];
      setTenants(list);
      return list;
    } catch (err) {
      console.error('Failed to load tenants:', err);
      return [];
    }
  };

  useEffect(() => {
    fetchNotices(false);
  }, [activeTab]);

  useEffect(() => {
    refreshWaStatus();
    loadTenantsList();
  }, []);

  const loadTenantDuesForComposer = async (tenantId: string) => {
    if (!tenantId) {
      setIndTenantCard(null);
      return;
    }
    setLoadingIndDues(true);
    try {
      const [overviewRes, billsRes] = await Promise.all([
        rentalBillingApi.getRentManagementOverview({ tenantId }),
        rentalBillingApi.listBills({ userId: tenantId, limit: 100 }),
      ]);
      const card = overviewRes?.data?.tenants?.[0] || null;
      const bills = billsRes?.data?.data || [];
      setIndTenantCard(card);
      if (card) {
        const fields = extractTenantDemandFields(card, bills);
        setIndShopAddress(fields.shopAddress);
        setIndTitle(fields.subject);
        setIndDueAmount(fields.dueAmount);
        setIndDueMonths(fields.dueMonths);
      }
    } catch (err) {
      console.warn('Could not load tenant month-wise dues:', err);
    } finally {
      setLoadingIndDues(false);
    }
  };

  const handleOpenIndividualModal = async () => {
    setError('');
    setTenantSearch('');
    setIndModalOpen(true);
    const list = await loadTenantsList();
    if (list.length > 0) {
      const targetId = indTenantId || list[0].id;
      setIndTenantId(targetId);
      await loadTenantDuesForComposer(targetId);
    }
  };

  const normalizedTenantQuery = toAsciiDigits(tenantSearch).trim().toLowerCase();
  const filteredTenants = normalizedTenantQuery
    ? tenants.filter((t) => {
      const name = (t.fullName || '').toLowerCase();
      const mobile = (t.mobile || '').toLowerCase();
      const shop = (t.assignedProperty?.propertyNumber || '').toLowerCase();
      const code = (t.userCode || '').toLowerCase();
      return (
        name.includes(normalizedTenantQuery) ||
        mobile.includes(normalizedTenantQuery) ||
        shop.includes(normalizedTenantQuery) ||
        code.includes(normalizedTenantQuery)
      );
    })
    : tenants;

  const selectedTenantBasic = tenants.find((t) => t.id === indTenantId);
  const liveTemplateMessage = buildTemplateNoticePreview({
    tenantName: indTenantCard?.fullName || selectedTenantBasic?.fullName || '',
    issueDateIso: todayIso,
    shopAddress: indShopAddress,
    subject: indTitle,
    dueAmount: indDueAmount,
    dueMonths: indDueMonths,
  });

  const handleCreateIndividualNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!indTenantId) {
      setError(isHi ? 'कृपया किरायेदार चुनें।' : 'Please select a recipient tenant.');
      return;
    }

    setSubmittingInd(true);
    setError('');
    setWhatsappBanner(null);
    try {
      const res = await rentalNoticeApi.createNotice({
        title: indTitle.trim(),
        message: liveTemplateMessage,
        category: 'INDIVIDUAL',
        recipientUserId: indTenantId,
        priority: indDueAmount !== '₹0' ? 'IMPORTANT' : 'NORMAL',
        issueDate: todayIso,
        shopAddress: indShopAddress.trim(),
        dueAmount: indDueAmount.trim(),
        dueMonths: indDueMonths.trim(),
      });
      const created = res.data;

      if (created?.whatsapp) {
        const wa = created.whatsapp;
        const recipientName = created.recipient?.fullName || indTenantCard?.fullName || '';
        if (wa.sent) {
          showSuccessToast(
            'सूचना सफलतापूर्वक भेज दी गई है।',
            'Notice has been sent successfully.'
          );
        } else {
          setWhatsappBanner({
            url: wa.whatsappUrl,
            mobile: wa.mobile,
            tenantName: recipientName,
            sentViaApi: false,
            messageId: wa.messageId,
            error: wa.error,
          });
          setError(
            isHi
              ? `सूचना सुरक्षित हो गई है, लेकिन WhatsApp डिलीवरी नहीं हो सकी: ${wa.error || 'अज्ञात त्रुटि'}`
              : `Notice saved, but WhatsApp delivery failed: ${wa.error || 'Unknown error'}`
          );
        }
      } else {
        showSuccessToast(
          'सूचना सफलतापूर्वक जारी कर दी गई है।',
          'Notice has been created successfully.'
        );
      }

      setIndModalOpen(false);
      fetchNotices(true);
    } catch (err: any) {
      setError(err.message || 'Failed to publish individual notice.');
    } finally {
      setSubmittingInd(false);
    }
  };

  const handleOpenPublicModal = () => {
    setError('');
    setPubDate(todayIso);
    setPubMessage('');
    setPubAttachmentFile(null);
    setPubModalOpen(true);
  };

  const handleCreatePublicNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    const desc = pubMessage.trim();
    if (!desc) {
      setError(isHi ? 'कृपया सार्वजनिक सूचना का विवरण दर्ज करें।' : 'Please enter notice description.');
      return;
    }
    setSubmittingPub(true);
    setError('');
    setWhatsappBanner(null);
    try {
      await rentalNoticeApi.createNotice({
        message: desc,
        category: 'PUBLIC',
        priority: 'NORMAL',
        issueDate: pubDate,
        attachmentFile: pubAttachmentFile,
      });
      showSuccessToast(
        'सूचना सफलतापूर्वक प्रकाशित कर दी गई है।',
        'Notice has been published successfully.'
      );
      setPubModalOpen(false);
      setPubAttachmentFile(null);
      fetchNotices(true);
    } catch (err: any) {
      setError(err.message || 'Failed to publish public notice.');
    } finally {
      setSubmittingPub(false);
    }
  };

  const handleOpenForm20Manual = async () => {
    await loadTenantsList();
    setForm20SaveOnGenerate(true);
    setForm20Initial(null);
    setForm20Open(true);
  };

  const handleOpenForm20ForNotice = async (notice: NoticeItem, autoDownload = false) => {
    await loadTenantsList();
    setForm20SaveOnGenerate(false);
    const issueIso = notice.publishedAt
      ? new Date(notice.publishedAt).toISOString().slice(0, 10)
      : todayIso;

    setForm20Initial({
      tenantId: notice.recipient?.id,
      serialNumber: extractForm20Serial(notice),
      date: issueIso,
      recipientName: extractRecipientDisplayName(notice),
      recipientAddress: extractRecipientAddress(notice),
      district: 'अल्मोड़ा',
      rows: notice.recipient?.id ? undefined : parseManualForm20Rows(notice.message || ''),
      autoDownload,
    });
    setForm20Open(true);
  };

  const loadPdfLogo = (src: string): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  const downloadOnlineNoticePdf = async (notice: NoticeItem) => {
    setDownloadingNoticeId(notice.id);
    try {
      const [ukLogoImg, prLogoImg] = await Promise.all([
        loadPdfLogo('/assets/logo1.webp'),
        loadPdfLogo('/assets/logo2.webp'),
      ]);

      const canvas = document.createElement('canvas');
      canvas.width = 1240;
      canvas.height = 1754;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = canvas.width;
      const H = canvas.height;
      const padX = 76;
      const contentW = W - padX * 2;
      const fontBase = '"Noto Sans Devanagari", "Nirmala UI", "Mangal", Arial, sans-serif';

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = '#0B3B60';
      ctx.lineWidth = 3;
      ctx.strokeRect(32, 32, W - 64, H - 64);

      const drawBoxLogo = (img: HTMLImageElement | null, x: number, y: number, size: number) => {
        if (!img || !img.naturalWidth || !img.naturalHeight) return;
        const ratio = Math.min(size / img.naturalWidth, size / img.naturalHeight);
        const w = img.naturalWidth * ratio;
        const h = img.naturalHeight * ratio;
        ctx.drawImage(img, x + (size - w) / 2, y + (size - h) / 2, w, h);
      };

      drawBoxLogo(ukLogoImg, padX, 62, 88);
      drawBoxLogo(prLogoImg, W - padX - 88, 62, 88);

      ctx.fillStyle = '#0B3B60';
      ctx.textAlign = 'center';
      ctx.font = `bold 28px ${fontBase}`;
      ctx.fillText('कार्यालय जिला पंचायत, अल्मोड़ा', W / 2, 95);
      ctx.fillStyle = '#334155';
      ctx.font = `600 17px ${fontBase}`;
      ctx.fillText('उत्तराखण्ड शासन • व्यावसायिक परिसंपत्ति एवं किराया प्रबंधन प्रकोष्ठ', W / 2, 127);

      ctx.fillStyle = '#0f172a';
      ctx.font = `bold 21px ${fontBase}`;
      ctx.fillText('आधिकारिक व्यक्तिगत सूचना / मांग नोटिस', W / 2, 168);

      ctx.strokeStyle = '#0B3B60';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(padX, 192);
      ctx.lineTo(W - padX, 192);
      ctx.stroke();

      let curY = 232;
      ctx.font = `bold 17px ${fontBase}`;
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'left';
      ctx.fillText(`सूचना संदर्भ सं०: ${notice.noticeNumber}`, padX, curY);
      ctx.textAlign = 'right';
      ctx.fillText(`दिनांक: ${formatNoticeDate(notice.publishedAt)}`, W - padX, curY);

      curY += 34;
      const recipientName = extractRecipientDisplayName(notice);
      const recipientAddr = extractRecipientAddress(notice);
      const recipientMobile = notice.recipient?.mobile || '';

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(padX, curY, contentW, recipientMobile ? 128 : 100);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(padX, curY, contentW, recipientMobile ? 128 : 100);

      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'left';
      ctx.font = `bold 18px ${fontBase}`;
      ctx.fillText(`प्रति:  ${recipientName}`, padX + 20, curY + 34);
      ctx.font = `600 16px ${fontBase}`;
      ctx.fillStyle = '#334155';
      ctx.fillText(`दुकान / पता:  ${recipientAddr || '—'}`, padX + 20, curY + 66);
      if (recipientMobile) {
        ctx.fillText(`मोबाइल:  +91 ${recipientMobile}`, padX + 20, curY + 98);
      }

      curY += (recipientMobile ? 128 : 100) + 42;
      ctx.fillStyle = '#0B3B60';
      ctx.font = `bold 20px ${fontBase}`;
      const titleLines = wrapLines(ctx, `विषय: ${notice.title}`, contentW);
      for (const tl of titleLines) {
        ctx.fillText(tl, padX, curY);
        curY += 30;
      }

      curY += 14;
      ctx.fillStyle = '#1e293b';
      ctx.font = `500 17px ${fontBase}`;
      const paragraphs = (notice.message || '').split(/\r?\n/);
      for (const para of paragraphs) {
        if (!para.trim()) {
          curY += 16;
          continue;
        }
        const wrapped = wrapLines(ctx, para, contentW);
        for (const wl of wrapped) {
          if (curY > H - 200) break;
          ctx.fillText(wl, padX, curY);
          curY += 28;
        }
      }

      const footerY = H - 120;
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, footerY - 36);
      ctx.lineTo(W - padX, footerY - 36);
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = `bold 16px ${fontBase}`;
      ctx.textAlign = 'left';
      ctx.fillText(`जारी दिनांक: ${formatNoticeDate(notice.publishedAt)}`, padX, footerY);
      ctx.textAlign = 'right';
      ctx.fillText('अपर मुख्य अधिकारी / कर अधिकारी', W - padX, footerY);
      ctx.font = `600 15px ${fontBase}`;
      ctx.fillText('जिला पंचायत, अल्मोड़ा', W - padX, footerY + 26);

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, H - 78);
      ctx.lineTo(W - padX, H - 78);
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.textAlign = 'center';
      ctx.font = `600 14px ${fontBase}`;
      ctx.fillText('नोट: यह सिस्टम द्वारा जनरेट किया गया नोटिस है।', W / 2, H - 54);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
      const base64 = dataUrl.split(',')[1];
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const pdfBlob = jpegToPdfBlob(bytes, W, H);
      const url = URL.createObjectURL(pdfBlob);
      const link = document.createElement('a');
      const safeName = recipientName.replace(/[^a-zA-Z0-9\u0900-\u097F]+/g, '_').slice(0, 30);
      link.href = url;
      link.download = `Notice_${notice.noticeNumber}_${safeName}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } finally {
      setDownloadingNoticeId(null);
    }
  };

  const handleDownloadNoticePdf = async (notice: NoticeItem) => {
    if (isManualForm20Notice(notice)) {
      await handleOpenForm20ForNotice(notice, true);
      return;
    }
    await downloadOnlineNoticePdf(notice);
  };

  const handleConfirmDeleteNotice = async () => {
    if (!deleteModal.noticeId) return;
    setDeleteModal((prev) => ({ ...prev, loading: true }));
    try {
      await rentalNoticeApi.deleteNotice(deleteModal.noticeId);
      showSuccessToast(
        'सूचना सफलतापूर्वक हटा दी गई है।',
        'Notice has been deleted successfully.'
      );
      setDeleteModal({ isOpen: false, noticeId: null, title: '', loading: false });
      fetchNotices(true);
    } catch (err: any) {
      setError(err.message || 'Failed to delete notice.');
      setDeleteModal((prev) => ({ ...prev, loading: false }));
    }
  };

  const handleSendViaMetaApi = async (notice: NoticeItem) => {
    setSendingWaId(notice.id);
    setError('');
    setWhatsappBanner(null);
    try {
      const res = await rentalNoticeApi.sendWhatsAppNotice(notice.id);
      const wa = res.data;
      refreshWaStatus();
      const recipientName = notice.recipient?.fullName || '';
      if (wa.sent) {
        showSuccessToast(
          'सूचना सफलतापूर्वक भेज दी गई है।',
          'Notice has been sent successfully.'
        );
      } else {
        setWhatsappBanner({
          url: wa.whatsappUrl,
          mobile: wa.mobile,
          tenantName: recipientName,
          sentViaApi: false,
          messageId: wa.messageId,
          error: wa.error,
        });
        setError(
          isHi
            ? `WhatsApp API त्रुटि (${notice.noticeNumber}): ${wa.error || 'संदेश नहीं भेजा जा सका'}`
            : `WhatsApp API error (${notice.noticeNumber}): ${wa.error || 'Could not dispatch'}`
        );
      }
    } catch (err: any) {
      setError(err.message || 'Failed to dispatch via WhatsApp API.');
    } finally {
      setSendingWaId(null);
    }
  };

  const handleTransliterateSearch = async () => {
    if (!search.trim()) return;
    setTranslatingSearch(true);
    try {
      const converted = await transliterateToHindiManual(search);
      setSearch(converted);
      await fetchNotices(false, converted);
    } finally {
      setTranslatingSearch(false);
    }
  };

  const handleTransliterateTenantSearch = async () => {
    if (!tenantSearch.trim()) return;
    setTranslatingTenantSearch(true);
    try {
      const converted = await transliterateToHindiManual(tenantSearch);
      setTenantSearch(converted);
    } finally {
      setTranslatingTenantSearch(false);
    }
  };

  const handleTransliteratePubMessage = async () => {
    if (!pubMessage.trim()) return;
    setTranslatingPubMsg(true);
    try {
      setPubMessage(await transliterateToHindiManual(pubMessage));
    } finally {
      setTranslatingPubMsg(false);
    }
  };

  return (
    <AdminLayout
      title={isHi ? 'सूचना एवं मांग पत्र प्रबंधन' : 'Notices & Demand Letters'}
      breadcrumbs={[{ label: isHi ? 'सूचना एवं मांग पत्र' : 'Notices' }]}
    >
      {/* Print media rules for Form 20 Sheet + Top-Right Toast Animations */}
      <style>{`
        @keyframes zpaToastEnter {
          0% {
            opacity: 0;
            transform: translate3d(28px, -6px, 0) scale(0.96);
          }
          100% {
            opacity: 1;
            transform: translate3d(0, 0, 0) scale(1);
          }
        }
        @keyframes zpaToastExit {
          0% {
            opacity: 1;
            transform: translate3d(0, 0, 0) scale(1);
          }
          100% {
            opacity: 0;
            transform: translate3d(32px, -4px, 0) scale(0.96);
          }
        }
        .zpa-toast-enter {
          animation: zpaToastEnter 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .zpa-toast-exit {
          animation: zpaToastExit 0.32s cubic-bezier(0.4, 0, 1, 1) forwards;
        }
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
            max-width: 100% !important;
            margin: 0 !important;
            padding: 10mm 12mm !important;
            background: #ffffff !important;
            box-shadow: none !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Official Top-Right Success Toast Popup (Auto-closes in 5s with smooth exit animation) */}
      {toastNotice && (
        <div
          role="status"
          aria-live="polite"
          className={`no-print fixed top-20 right-4 sm:top-28 sm:right-6 z-[120] w-[calc(100vw-2rem)] max-w-[370px] rounded-xl bg-[#eafaf0] border border-[#9be3b5] border-l-[5px] border-l-[#12a150] shadow-[0_12px_28px_-6px_rgba(16,185,129,0.24),0_4px_12px_-2px_rgba(15,23,42,0.08)] px-4 py-3.5 flex items-center gap-3.5 ${toastNotice.closing ? 'zpa-toast-exit pointer-events-none' : 'zpa-toast-enter'
            }`}
        >
          <div className="w-9 h-9 rounded-full bg-[#12a150] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Check className="w-5 h-5 stroke-[2.8]" />
          </div>

          <div className="flex-1 min-w-0">
            <p className="text-sm sm:text-[15px] font-extrabold text-[#0c6b34] leading-tight">
              {isHi ? 'सफल!' : 'Success!'}
            </p>
            <p className="text-xs sm:text-[13px] font-medium text-[#15733f] mt-0.5 leading-snug">
              {isHi ? toastNotice.messageHi : toastNotice.messageEn}
            </p>
          </div>

          <button
            type="button"
            onClick={dismissSuccessToast}
            aria-label="Close notification"
            className="text-slate-500 hover:text-slate-800 p-1 rounded-md hover:bg-emerald-200/40 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 stroke-[2.2]" />
          </button>
        </div>
      )}

      <div className="space-y-5">
        {/* ── Separated Tabs: Individual Notices vs Public Notices ── */}
        <div className="bg-white rounded-2xl border border-slate-200 p-2 shadow-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('INDIVIDUAL');
                setSearch('');
              }}
              className={`px-4 py-3 rounded-xl text-left transition cursor-pointer border ${activeTab === 'INDIVIDUAL'
                  ? 'bg-[#0B3B60] text-white border-[#0B3B60] shadow-xs'
                  : 'bg-slate-50/60 hover:bg-slate-100 text-slate-800 border-slate-200'
                }`}
            >
              <div className="text-xs sm:text-sm font-extrabold">
                {isHi
                  ? 'व्यक्तिगत किरायेदार मांग पत्र '
                  : 'Individual Tenant Notices'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('PUBLIC');
                setSearch('');
              }}
              className={`px-4 py-3 rounded-xl text-left transition cursor-pointer border ${activeTab === 'PUBLIC'
                  ? 'bg-[#0B3B60] text-white border-[#0B3B60] shadow-xs'
                  : 'bg-slate-50/60 hover:bg-slate-100 text-slate-800 border-slate-200'
                }`}
            >
              <div className="text-xs sm:text-sm font-extrabold">
                {isHi
                  ? 'सार्वजनिक सूचनाएं '
                  : 'Public Notices'}
              </div>
            </button>
          </div>
        </div>

        {/* ── Action Bar + Search Filter for Current Section ── */}
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {activeTab === 'INDIVIDUAL' ? (
              <>
                <button
                  type="button"
                  onClick={handleOpenIndividualModal}
                  className="px-4 py-2.5 bg-[#0B3B60] hover:bg-slate-900 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer"
                >
                  <span>
                    {isHi ? 'ऑनलाइन नोटिस' : 'Online Notice'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenForm20Manual}
                  className="px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer"
                >
                  <span>
                    {isHi ? 'मैनुअल नोटिस' : 'Manual Notice'}
                  </span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleOpenPublicModal}
                className="px-4 py-2.5 bg-[#0B3B60] hover:bg-slate-900 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer"
              >
                <span>
                  {isHi ? 'नई सार्वजनिक सूचना जारी करें' : 'Publish Public Notice'}
                </span>
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchNotices(false);
            }}
            className="flex items-center gap-2 w-full lg:w-auto lg:min-w-[260px] xl:min-w-[340px]"
          >
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  isHi
                    ? activeTab === 'INDIVIDUAL'
                      ? 'नाम या विषय से खोजें...'
                      : 'शीर्षक से खोजें...'
                    : 'Search notices by title...'
                }
                className="w-full pl-9 pr-12 py-2 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-[#0B3B60]"
              />
              <button
                type="button"
                onClick={handleTransliterateSearch}
                disabled={translatingSearch || !search.trim()}
                title="English -> Hindi"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded font-semibold cursor-pointer disabled:opacity-45"
              >
                {translatingSearch ? <RefreshCw className="w-3 h-3 animate-spin" /> : '🌐'}
              </button>
            </div>
            <button
              type="submit"
              className="shrink-0 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              {isHi ? 'खोजें' : 'Search'}
            </button>
          </form>
        </div>

        {/* Error Notification (with Manual WhatsApp Fallback if API dispatch fails) */}
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            {whatsappBanner && !whatsappBanner.sentViaApi && whatsappBanner.url && (
              <a
                href={whatsappBanner.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-wrap items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs shadow-xs transition break-words"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>
                  {isHi
                    ? `मैनुअल WhatsApp Web (+91 ${whatsappBanner.mobile})`
                    : `Manual WhatsApp Web (+91 ${whatsappBanner.mobile})`}
                </span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}

        {/* Notice Cards Grid */}
        {loading ? (
          <div className="py-14 text-center text-slate-500">
            <RefreshCw className="w-7 h-7 animate-spin mx-auto mb-2 text-[#0B3B60]" />
            <p className="text-xs">{isHi ? 'सूचनाएं लोड हो रही हैं...' : 'Loading notices...'}</p>
          </div>
        ) : notices.length === 0 ? (
          <div className="py-14 text-center text-slate-500 bg-white rounded-2xl border border-slate-200 p-8 space-y-2">
            <p className="text-sm font-bold text-slate-700">
              {activeTab === 'INDIVIDUAL'
                ? isHi
                  ? 'अभी कोई व्यक्तिगत सूचना जारी नहीं की गई है।'
                  : 'No individual tenant notices issued yet.'
                : isHi
                  ? 'अभी कोई सार्वजनिक सूचना प्रकाशित नहीं की गई है।'
                  : 'No public notices published yet.'}
            </p>
          </div>
        ) : (
          <div
            className={`grid gap-4 ${activeTab === 'INDIVIDUAL'
                ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
                : 'grid-cols-1 lg:grid-cols-2'
              }`}
          >
            {notices.map((notice) => {
              if (notice.category === 'INDIVIDUAL') {
                const isManual = isManualForm20Notice(notice);
                const recipientName = extractRecipientDisplayName(notice);
                return (
                  <div
                    key={notice.id}
                    onClick={() => setDetailNotice(notice)}
                    className="min-w-0 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs hover:border-[#0B3B60]/50 hover:shadow-md transition cursor-pointer flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <h4 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                            {recipientName}
                          </h4>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${isManual
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-sky-50 text-sky-800 border-sky-200'
                                }`}
                            >
                              {isManual
                                ? isHi
                                  ? 'मैनुअल'
                                  : 'Manual'
                                : isHi
                                  ? 'ऑनलाइन सूचना'
                                  : 'Online Notice'}
                            </span>
                            {notice.recipient?.shopNumber && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                                दुकान {toAsciiDigits(notice.recipient.shopNumber)}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteModal({
                              isOpen: true,
                              noticeId: notice.id,
                              title: recipientName,
                              loading: false,
                            });
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded transition cursor-pointer shrink-0"
                          title={isHi ? 'सूचना हटाएं' : 'Delete Notice'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                        <span>
                          {isHi ? 'दिनांक:' : 'Sent:'} {formatNoticeDate(notice.publishedAt)}
                        </span>
                      </div>
                    </div>

                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => setDetailNotice(notice)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px] transition cursor-pointer"
                      >
                        <span>{isHi ? 'जानकारी देखें' : 'View Info'}</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDownloadNoticePdf(notice)}
                          disabled={downloadingNoticeId === notice.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-[#0B3B60] font-bold text-[11px] transition cursor-pointer"
                          title={isHi ? 'नोटिस PDF डाउनलोड करें' : 'Download Notice PDF'}
                        >
                          {downloadingNoticeId === notice.id ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : (
                            <Download className="w-3 h-3" />
                          )}
                          <span>{isHi ? 'डाउनलोड' : 'Download'}</span>
                        </button>

                        {!isManual && notice.recipient?.mobile && (
                          <button
                            type="button"
                            onClick={() => handleSendViaMetaApi(notice)}
                            disabled={sendingWaId === notice.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white font-bold text-[11px] transition cursor-pointer"
                            title={isHi ? 'WhatsApp पर भेजें' : 'Send on WhatsApp'}
                          >
                            {sendingWaId === notice.id ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : (
                              <Send className="w-3 h-3" />
                            )}
                            <span>{isHi ? 'भेजें' : 'Send'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={notice.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 leading-relaxed whitespace-pre-line break-words min-w-0 flex-1">
                        {notice.message || notice.title}
                      </p>

                      <button
                        type="button"
                        onClick={() =>
                          setDeleteModal({
                            isOpen: true,
                            noticeId: notice.id,
                            title: notice.title,
                            loading: false,
                          })
                        }
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded transition cursor-pointer shrink-0"
                        title={isHi ? 'सूचना हटाएं' : 'Delete Notice'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <div className="inline-flex items-center gap-1.5">
                      <span>{formatNoticeDate(notice.publishedAt)}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {notice.attachmentUrl && (
                        <a
                          href={notice.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[#0B3B60] font-bold text-[11px] transition"
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                          <span>{isHi ? 'संलग्न फ़ाइल' : 'Attachment'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── MODAL 1: INDIVIDUAL DEMAND NOTICE COMPOSER (Wide Responsive 2-Column Layout) ── */}
        {indModalOpen && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-2.5 sm:p-6 backdrop-blur-sm"
            onClick={() => !submittingInd && setIndModalOpen(false)}
          >
            <div
              className="bg-white rounded-2xl w-full max-w-5xl shadow-2xl border border-slate-200/80 overflow-hidden my-auto max-h-[92dvh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-[#0B3B60] to-[#0F4C7A] text-white flex items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-extrabold truncate">
                      {isHi ? 'व्यक्तिगत नोटिस भेजें' : 'Send Individual Notice'}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => !submittingInd && setIndModalOpen(false)}
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateIndividualNotice} className="flex flex-col flex-1 min-h-0">
                <div className="p-4 sm:p-6 overflow-y-auto flex-1">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                    {/* LEFT COLUMN: Searchable Tenant Picker */}
                    <div className="lg:col-span-5 flex flex-col space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-bold text-slate-700">
                          {isHi ? 'किरायेदार चुनें' : 'Select Tenant'}
                        </label>
                      </div>

                      {/* Search Input with Clear & Hindi Translate Button */}
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={tenantSearch}
                          onChange={(e) => setTenantSearch(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') e.preventDefault();
                          }}
                          placeholder={
                            isHi
                              ? 'नाम, मोबाइल नंबर या दुकान नं० से खोजें...'
                              : 'Search by name, mobile, or shop no...'
                          }
                          className="w-full pl-9 pr-16 py-2.5 border border-slate-300 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-[#0B3B60] focus:ring-2 focus:ring-[#0B3B60]/10 transition"
                        />
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                          {tenantSearch && (
                            <button
                              type="button"
                              onClick={() => setTenantSearch('')}
                              title={isHi ? 'खोज साफ़ करें' : 'Clear search'}
                              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleTransliterateTenantSearch}
                            disabled={translatingTenantSearch || !tenantSearch.trim()}
                            title="English -> Hindi (नाम हिंदी में बदलें)"
                            className="text-xs bg-blue-50 hover:bg-blue-100 text-blue-700 px-1.5 py-1 rounded-md font-semibold cursor-pointer disabled:opacity-45 transition"
                          >
                            {translatingTenantSearch ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              '🌐'
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Scrollable Matching Tenants List */}
                      <div className="flex-1 min-h-[150px] sm:min-h-[190px] max-h-56 lg:max-h-[360px] overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/40">
                        {filteredTenants.length === 0 ? (
                          <div className="px-4 py-8 text-center text-xs text-slate-500">
                            {isHi
                              ? 'कोई मिलता-जुलता किरायेदार नहीं मिला। नाम हिंदी में बदलने के लिए 🌐 दबाएं।'
                              : 'No matching tenant found. Click 🌐 to convert English name to Hindi.'}
                          </div>
                        ) : (
                          filteredTenants.map((t) => {
                            const isSelected = t.id === indTenantId;
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => {
                                  setIndTenantId(t.id);
                                  loadTenantDuesForComposer(t.id);
                                }}
                                className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2.5 transition cursor-pointer ${isSelected
                                    ? 'bg-blue-50/95 text-[#0B3B60] shadow-[inset_3px_0_0_#0B3B60]'
                                    : 'bg-white hover:bg-slate-50 text-slate-800'
                                  }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className={`text-xs sm:text-sm truncate ${isSelected ? 'font-bold' : 'font-semibold'}`}>
                                    {t.fullName}
                                  </div>
                                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                                    <span className="tabular-nums font-medium">{t.mobile}</span>
                                    {t.assignedProperty?.propertyNumber && (
                                      <span className="px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px] font-bold">
                                        {t.assignedProperty.propertyNumber}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                {isSelected && (
                                  <CheckCircle2 className="w-4 h-4 text-[#0B3B60] shrink-0" />
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* RIGHT COLUMN: Full Plain-Text Notice Preview */}
                    <div className="lg:col-span-7 flex flex-col space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700">
                          {isHi ? 'संदेश पूर्वावलोकन' : 'Notice Preview'}
                        </span>
                        {loadingIndDues ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0B3B60]">
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          </span>
                        ) : (
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full tabular-nums ${indDueAmount !== '₹0'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              }`}
                          >
                            {isHi ? `कुल बकाया: ${indDueAmount}` : `Total Due: ${indDueAmount}`}
                          </span>
                        )}
                      </div>

                      <div className="flex-1 rounded-xl bg-slate-50 border border-slate-200 p-3.5 sm:p-5 text-xs sm:text-[13px] text-slate-900 whitespace-pre-line leading-relaxed select-text shadow-2xs break-words overflow-x-hidden">
                        {liveTemplateMessage}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Pinned Footer */}
                <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
                  <div className="flex flex-col-reverse min-[400px]:flex-row items-stretch min-[400px]:items-center justify-end gap-2.5 w-full sm:w-auto">
                    <button
                      type="button"
                      disabled={submittingInd}
                      onClick={() => setIndModalOpen(false)}
                      className="w-full min-[400px]:w-auto text-center px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-xl cursor-pointer transition"
                    >
                      {isHi ? 'रद्द करें' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      disabled={submittingInd || loadingIndDues || !indTenantId}
                      className="w-full min-[400px]:w-auto flex-1 sm:flex-initial justify-center px-5 py-2.5 text-xs font-bold bg-[#16A34A] hover:bg-[#15803D] text-white rounded-xl inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer disabled:opacity-50"
                    >
                      <span>
                        {submittingInd
                          ? isHi
                            ? 'भेजा जा रहा है...'
                            : 'Sending...'
                          : isHi
                            ? 'WhatsApp पर भेजें'
                            : 'Send Notice'}
                      </span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ── MODAL 2: PUBLIC NOTICE COMPOSER (Date + Description + Optional PDF / Image) ── */}
        {pubModalOpen && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-2.5 sm:p-6 backdrop-blur-sm"
            onClick={() => !submittingPub && setPubModalOpen(false)}
          >
            <div
              className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200/80 overflow-hidden my-auto max-h-[92dvh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 sm:px-5 py-4 bg-gradient-to-r from-[#0B3B60] to-[#0F4C7A] text-white flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-extrabold truncate">
                    {isHi ? 'नई सार्वजनिक सूचना प्रकाशित करें' : 'Publish Public Notice'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => !submittingPub && setPubModalOpen(false)}
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreatePublicNotice} className="p-4 sm:p-5 space-y-4 overflow-y-auto">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isHi ? 'दिनांक' : 'Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={pubDate}
                    onChange={(e) => setPubDate(e.target.value)}
                    className="w-full min-w-0 max-w-full px-3 py-2.5 border border-slate-300 rounded-xl text-xs sm:text-sm outline-none focus:border-[#0B3B60]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      {isHi ? 'सार्वजनिक सूचना विवरण' : 'Notice Description'}
                    </label>
                    <button
                      type="button"
                      onClick={handleTransliteratePubMessage}
                      disabled={translatingPubMsg || !pubMessage.trim()}
                      title="English -> Hindi"
                      className="inline-flex items-center gap-1 text-[11px] bg-blue-50 hover:bg-blue-100 text-blue-700 px-2 py-0.5 rounded-md font-semibold cursor-pointer disabled:opacity-45"
                    >
                      {translatingPubMsg ? (
                        <RefreshCw className="w-3 h-3 animate-spin" />
                      ) : (
                        <>
                          <span>🌐</span>
                        </>
                      )}
                    </button>
                  </div>
                  <textarea
                    required
                    rows={5}
                    value={pubMessage}
                    onChange={(e) => setPubMessage(e.target.value)}
                    placeholder={
                      isHi
                        ? 'सार्वजनिक सूचना का विवरण दर्ज करें...'
                        : 'Enter public notice description...'
                    }
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-xs sm:text-sm outline-none focus:border-[#0B3B60]"
                  />
                </div>

                {/* Optional File Upload (PDF or Any Image) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isHi
                      ? 'फ़ाइल संलग्न करें (वैकल्पिक)'
                      : 'Attach File (Optional)'}
                  </label>

                  {!pubAttachmentFile ? (
                    <label className="flex flex-col items-center justify-center gap-1.5 p-4 border-2 border-dashed border-slate-300 hover:border-[#0B3B60] rounded-xl bg-slate-50/70 hover:bg-blue-50/30 transition cursor-pointer text-center">
                      <Upload className="w-5 h-5 text-[#0B3B60]" />
                      <span className="text-xs font-bold text-slate-700">
                        {isHi
                          ? 'PDF या कोई भी इमेज फ़ाइल चुनने के लिए क्लिक करें'
                          : 'Click to upload PDF or any image file'}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {isHi
                          ? 'PDF, JPG, PNG, WEBP, GIF, BMP, HEIC, SVG आदि (अधिकतम 15 MB)'
                          : 'Supports PDF and all image formats (max 15 MB)'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,application/pdf,image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          if (file && file.size > 15 * 1024 * 1024) {
                            setError(isHi ? 'फ़ाइल का आकार 15 MB से कम होना चाहिए।' : 'File size must be under 15 MB.');
                            e.target.value = '';
                            return;
                          }
                          setError('');
                          setPubAttachmentFile(file);
                        }}
                        className="hidden"
                      />
                    </label>
                  ) : (
                    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-blue-200 bg-blue-50/60">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#0B3B60] text-white flex items-center justify-center shrink-0">
                          <Paperclip className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {pubAttachmentFile.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {(pubAttachmentFile.size / 1024).toFixed(1)} KB
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPubAttachmentFile(null)}
                        title={isHi ? 'फ़ाइल हटाएं' : 'Remove file'}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    disabled={submittingPub}
                    onClick={() => setPubModalOpen(false)}
                    className="w-full sm:w-auto text-center px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                  >
                    {isHi ? 'रद्द करें' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={submittingPub}
                    className="w-full sm:w-auto text-center px-5 py-2.5 text-xs font-bold bg-[#0B3B60] hover:bg-slate-900 text-white rounded-xl transition cursor-pointer disabled:opacity-50"
                  >
                    {submittingPub
                      ? isHi
                        ? 'प्रकाशित हो रही है...'
                        : 'Publishing...'
                      : isHi
                        ? 'सार्वजनिक सूचना जारी करें'
                        : 'Publish Notice'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Individual Notice Detail Info Modal */}
        {detailNotice && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-3 sm:p-5 backdrop-blur-xs"
            onClick={() => setDetailNotice(null)}
          >
            <div
              className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[90vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 bg-[#0B3B60] text-white flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-extrabold truncate">
                    {extractRecipientDisplayName(detailNotice)}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailNotice(null)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/25 text-white transition cursor-pointer shrink-0"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4 text-xs sm:text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      {isHi ? 'किरायेदार का नाम' : 'Tenant Name'}
                    </span>
                    <span className="font-bold text-slate-900">
                      {extractRecipientDisplayName(detailNotice)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      {isHi ? 'नोटिस जारी दिनांक' : 'Issued Date'}
                    </span>
                    <span className="font-bold text-slate-900">
                      {formatNoticeDate(detailNotice.publishedAt)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      {isHi ? 'मोबाइल नंबर' : 'Mobile'}
                    </span>
                    <span className="font-bold text-slate-900">
                      {detailNotice.recipient?.mobile ? `+91 ${detailNotice.recipient.mobile}` : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      {isHi ? 'दुकान / पता' : 'Shop / Address'}
                    </span>
                    <span className="font-bold text-slate-900 break-words">
                      {extractRecipientAddress(detailNotice) || '—'}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-[#0B3B60]">
                    {detailNotice.title}
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs sm:text-sm text-slate-800 whitespace-pre-line leading-relaxed break-words">
                    {detailNotice.message}
                  </div>
                </div>

                {detailNotice.attachmentUrl && (
                  <a
                    href={detailNotice.attachmentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[#0B3B60] font-bold text-xs transition"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>{isHi ? 'संलग्न फ़ाइल देखें' : 'Open Attachment'}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadNoticePdf(detailNotice)}
                    disabled={downloadingNoticeId === detailNotice.id}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold transition cursor-pointer"
                  >
                    {downloadingNoticeId === detailNotice.id ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>{isHi ? 'डाउनलोड' : 'Download'}</span>
                  </button>

                  {isManualForm20Notice(detailNotice) && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = detailNotice;
                        setDetailNotice(null);
                        handleOpenForm20ForNotice(target, false);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B3B60] hover:bg-slate-900 text-white text-xs font-bold transition cursor-pointer"
                    >
                      <span>{isHi ? 'देखें' : 'Open'}</span>
                    </button>
                  )}

                  {!isManualForm20Notice(detailNotice) && detailNotice.recipient?.mobile && (
                    <button
                      type="button"
                      onClick={() => handleSendViaMetaApi(detailNotice)}
                      disabled={sendingWaId === detailNotice.id}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white text-xs font-bold transition cursor-pointer"
                    >
                      {sendingWaId === detailNotice.id ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>{isHi ? 'भेजें' : 'Send'}</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setDetailNotice(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  {isHi ? 'बंद करें' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Official Form 20 (Prapatra 20) PDF Generator Modal */}
        <DemandLetterForm20Modal
          isOpen={form20Open}
          onClose={() => setForm20Open(false)}
          tenants={tenants}
          initialData={form20Initial}
          isHi={isHi}
          saveRecordOnGenerate={form20SaveOnGenerate}
          onSavedRecord={() => {
            fetchNotices(true);
            showSuccessToast(
              'सूचना सफलतापूर्वक जारी कर दी गई है।',
              'Notice has been created successfully.'
            );
          }}
        />

        {/* Delete Confirmation Dialog */}
        <AdminConfirmModal
          isOpen={deleteModal.isOpen}
          title={isHi ? 'आधिकारिक सूचना हटाएं' : 'Delete Notice'}
          message={
            isHi
              ? 'क्या आप वाकई इस आधिकारिक सूचना को पोर्टल से स्थायी रूप से हटाना चाहते हैं?'
              : 'Are you sure you want to permanently delete this official notice?'
          }
          subject={deleteModal.title || undefined}
          variant="danger"
          iconType="trash"
          confirmText={isHi ? 'हां, हटाएं' : 'Delete Notice'}
          denyText={isHi ? 'रद्द करें' : 'Cancel'}
          loading={deleteModal.loading}
          onConfirm={handleConfirmDeleteNotice}
          onDeny={() => setDeleteModal({ isOpen: false, noticeId: null, title: '', loading: false })}
        />
      </div>
    </AdminLayout>
  );
};
