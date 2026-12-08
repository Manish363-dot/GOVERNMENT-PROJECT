import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  History,
  IndianRupee,
  MapPin,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Store,
  UserCheck,
  Users,
} from 'lucide-react';
import { AdminLayout } from './AdminLayout';
import { useLanguage } from '../context/LanguageContext';
import {
  rentalPropertyApi,
  ShopAllotmentBillItem,
  ShopAllotmentHistoryResponse,
  ShopAllotmentRecord,
} from '../services/rentalProperty.service';
import {
  OfficialLedgerData,
  OfficialRentLedgerDocument,
} from '../components/OfficialRentLedgerDocument';
import {
  OfficialStatutoryReceipt,
  StatutoryReceiptData,
} from '../components/OfficialStatutoryReceipt';
import { toAsciiDigits } from '../utils/transliterate';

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

const EN_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const formatDate = (iso?: string | null): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

const formatBillingMonth = (yyyyMm: string, isHi: boolean): string => {
  if (!yyyyMm) return '—';
  const [yStr, mStr] = yyyyMm.split('-');
  const idx = parseInt(mStr, 10) - 1;
  const label = isHi ? HI_MONTHS[idx] : EN_MONTHS[idx];
  return label ? `${label} ${yStr}` : yyyyMm;
};

const formatINR = (val: number): string =>
  `₹${Math.round(val || 0).toLocaleString('en-IN')}`;

export const ShopAllotmentHistoryPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { language } = useLanguage();
  const isHi = language === 'hi';
  const navigate = useNavigate();

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'PAST'>('ALL');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [ledgerFilter, setLedgerFilter] = useState<'ALL' | 'PAID' | 'DUE'>('ALL');
  const [searchInput, setSearchInput] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');

  const [data, setData] = useState<ShopAllotmentHistoryResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  const [expandedAssignId, setExpandedAssignId] = useState<string | null>(null);
  const [activeInnerTabByAssign, setActiveInnerTabByAssign] = useState<
    Record<string, 'BILLS' | 'LEDGER' | 'REVISIONS'>
  >({});
  const [ledgerModalData, setLedgerModalData] = useState<OfficialLedgerData | null>(null);
  const [receiptModalData, setReceiptModalData] = useState<StatutoryReceiptData | null>(null);

  const fetchHistory = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const res = await rentalPropertyApi.getAllotmentHistory(id, {
        status: statusFilter,
        year: yearFilter,
        month: monthFilter,
        ledgerStatus: ledgerFilter,
        search: appliedSearch,
      });
      setData(res.data);
      setExpandedAssignId((prev) => {
        if (prev && res.data.allotments.some((a) => a.assignmentId === prev)) {
          return prev;
        }
        return res.data.allotments[0]?.assignmentId || null;
      });
    } catch (err: any) {
      setError(
        err?.message ||
          (isHi ? 'दुकान का आवंटन इतिहास लोड करने में त्रुटि हुई।' : 'Failed to load shop allotment history.')
      );
    } finally {
      setLoading(false);
    }
  }, [id, statusFilter, yearFilter, monthFilter, ledgerFilter, appliedSearch, isHi]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const hasActiveFilters =
    statusFilter !== 'ALL' ||
    yearFilter !== 'ALL' ||
    monthFilter !== 'ALL' ||
    ledgerFilter !== 'ALL' ||
    appliedSearch.trim() !== '';

  const handleResetFilters = () => {
    setStatusFilter('ALL');
    setYearFilter('ALL');
    setMonthFilter('ALL');
    setLedgerFilter('ALL');
    setSearchInput('');
    setAppliedSearch('');
  };

  const getPropertyStatusLabel = (status?: string) => {
    if (!status) return '—';
    if (!isHi) return status;
    if (status === 'VACANT') return 'रिक्त';
    if (status === 'ALLOTTED') return 'आवंटित';
    if (status === 'MAINTENANCE') return 'रखरखाव';
    if (status === 'INACTIVE') return 'निष्क्रिय';
    return status;
  };

  const getLedgerEntryTypeLabel = (entryType: string) => {
    if (!isHi) return entryType.replace(/_/g, ' ');
    const map: Record<string, string> = {
      RENT_CHARGE: 'किराया मांग',
      PAYMENT: 'भुगतान जमा',
      OPENING_BALANCE: 'प्रारंभिक शेष',
      ADJUSTMENT: 'समायोजन',
      REFUND: 'वापसी',
      REVERSAL: 'निरस्तीकरण',
    };
    return map[entryType] || entryType;
  };

  const getBillStatusBadge = (status: string, balanceDue: number) => {
    if (status === 'PAID' || balanceDue <= 0) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
          {isHi ? 'पूर्ण चुकता' : 'PAID'}
        </span>
      );
    }
    if (status === 'PARTIALLY_PAID') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-200">
          {isHi ? 'आंशिक जमा' : 'PARTIAL'}
        </span>
      );
    }
    if (status === 'OVERDUE') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800 border border-red-200">
          {isHi ? 'अतिदेय' : 'OVERDUE'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
        {isHi ? 'लंबित / बकाया' : 'PENDING'}
      </span>
    );
  };

  const openOfficialLedger = (record: ShopAllotmentRecord) => {
    const nowYm = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    const currentBill = record.bills.find((b) => b.billingMonth === nowYm);
    const isCurrentMonthPaid = currentBill
      ? currentBill.status === 'PAID' || currentBill.balanceDue <= 0
      : record.financialSummary.totalBalanceDue <= 0;

    setLedgerModalData({
      tenantName: toAsciiDigits(record.tenant.fullName),
      tenantCode: record.tenant.userCode,
      mobile: record.tenant.mobile,
      shopNumber: toAsciiDigits(data?.property.propertyNumber || '—'),
      location: toAsciiDigits(data?.property.address || data?.property.location || 'अल्मोड़ा'),
      totalOutstanding: record.financialSummary.totalBalanceDue,
      isCurrentMonthPaid,
      bills: record.bills.map((b) => ({
        billNumber: b.billNumber,
        billingMonth: b.billingMonth,
        rentAmount: b.rentAmount,
        gstAmount: b.gstAmount,
        totalAmountDue: b.totalAmountDue,
        amountPaid: b.amountPaid,
        balanceDue: b.balanceDue,
        status: b.status,
        receiptNumber: b.receiptNumber || null,
      })),
    });
  };

  const openOfficialReceipt = (record: ShopAllotmentRecord, bill: ShopAllotmentBillItem) => {
    if (!bill.receiptNumber) return;
    const isFullPayment = bill.status === 'PAID' || bill.balanceDue <= 0;
    const receiptDate = bill.paidAt
      ? formatDate(bill.paidAt)
      : new Date().toLocaleDateString('en-IN', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        });

    setReceiptModalData({
      receiptNumber: bill.receiptNumber,
      bookNumber: `${bill.billingYear || new Date().getFullYear()}/${toAsciiDigits(data?.property.propertyNumber || '01')}`,
      tenantName: toAsciiDigits(record.tenant.fullName),
      shopNumber: toAsciiDigits(data?.property.propertyNumber || ''),
      location: toAsciiDigits(data?.property.address || data?.property.location || 'अल्मोड़ा'),
      amount: bill.amountPaid > 0 ? bill.amountPaid : bill.totalAmountDue,
      baseRentAmount: bill.rentAmount,
      gstAmount: bill.gstAmount,
      isFullPayment,
      billNumber: bill.billNumber,
      billingMonth: bill.billingMonth,
      place: toAsciiDigits(data?.property.location || 'अल्मोड़ा'),
      dateStr: receiptDate,
    });
  };

  const getInnerTab = (assignId: string): 'BILLS' | 'LEDGER' | 'REVISIONS' =>
    activeInnerTabByAssign[assignId] || 'BILLS';

  const setInnerTab = (assignId: string, tab: 'BILLS' | 'LEDGER' | 'REVISIONS') => {
    setActiveInnerTabByAssign((prev) => ({ ...prev, [assignId]: tab }));
  };

  const propInfo = data?.property;
  const availableYears = data?.availableYears || [];
  const summary = data?.summary || {
    totalAllottees: 0,
    activeCount: 0,
    pastCount: 0,
    totalBilled: 0,
    totalCollected: 0,
    totalOutstanding: 0,
  };
  const allotments = data?.allotments || [];

  return (
    <AdminLayout
      title={isHi ? 'दुकान आवंटन इतिहास एवं खाता बही' : 'Shop Allotment History & Ledger'}
      breadcrumbs={[
        { label: isHi ? 'दुकानें व संपत्तियां' : 'Properties', to: '/rental/admin/properties' },
        { label: isHi ? 'आवंटन इतिहास' : 'Allotment History' },
      ]}
    >
      <div className="space-y-5 pb-10">
        {/* Top Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/rental/admin/properties')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs sm:text-sm font-bold shadow-2xs transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#0B3B60]" />
            <span>{isHi ? 'दुकानें व संपत्तियां पर लौटें' : 'Back to Properties'}</span>
          </button>

          <button
            type="button"
            onClick={fetchHistory}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold shadow-2xs transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isHi ? 'रीफ्रेश करें' : 'Refresh'}</span>
          </button>
        </div>

        {/* Shop Banner Header */}
        <div className="rounded-2xl bg-gradient-to-r from-[#0B3B60] to-[#134d7a] text-white p-5 sm:p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white/15 border border-white/25 font-mono font-bold text-xs">
                <Store className="w-3.5 h-3.5 text-amber-300" />
                {toAsciiDigits(propInfo?.propertyNumber || '—')}
              </span>
              {propInfo?.status && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    propInfo.status === 'VACANT'
                      ? 'bg-emerald-500 text-white'
                      : propInfo.status === 'ALLOTTED'
                        ? 'bg-blue-500 text-white'
                        : 'bg-amber-400 text-slate-950'
                  }`}
                >
                  {getPropertyStatusLabel(propInfo.status)}
                </span>
              )}
            </div>
            <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight break-words flex items-center gap-2">
              <Users className="w-5 h-5 text-amber-300 shrink-0 hidden sm:inline" />
              <span>
                {propInfo
                  ? isHi
                    ? `दुकान आवंटन इतिहास — ${toAsciiDigits(propInfo.propertyName || propInfo.propertyNumber)}`
                    : `Shop Allotment History — ${toAsciiDigits(propInfo.propertyName || propInfo.propertyNumber)}`
                  : isHi
                    ? 'दुकान आवंटन इतिहास'
                    : 'Shop Allotment History'}
              </span>
            </h1>
            {propInfo && (
              <p className="text-xs sm:text-sm text-slate-200 flex items-center gap-1.5 break-words">
                <MapPin className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                <span>{toAsciiDigits(propInfo.address || propInfo.location)}</span>
              </p>
            )}
          </div>

          {propInfo && (
            <div className="bg-white/10 border border-white/20 rounded-xl px-4 py-3 shrink-0 sm:text-right">
              <span className="text-[11px] font-semibold text-slate-200 block">
                {isHi ? 'मानक मासिक किराया' : 'Base Monthly Rent'}
              </span>
              <span className="text-lg sm:text-xl font-extrabold font-mono text-amber-300">
                {formatINR(propInfo.baseMonthlyRent)} / {isHi ? 'माह' : 'mo'}
              </span>
            </div>
          )}
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
            <span className="text-[11px] font-bold uppercase text-slate-500 block">
              {isHi ? 'कुल आवंटन रिकॉर्ड' : 'Total Allottees'}
            </span>
            <div className="text-2xl font-extrabold text-[#0B3B60] mt-1">
              {summary.totalAllottees}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {isHi
                ? `वर्तमान: ${summary.activeCount} • पूर्व: ${summary.pastCount}`
                : `Active: ${summary.activeCount} • Past: ${summary.pastCount}`}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
            <span className="text-[11px] font-bold uppercase text-slate-500 block">
              {isHi ? 'कुल बिल मांग' : 'Total Billed'}
            </span>
            <div className="text-2xl font-extrabold text-slate-900 font-mono mt-1">
              {formatINR(summary.totalBilled)}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {isHi ? 'चयनित फ़िल्टर के अनुसार' : 'For selected filters'}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
            <span className="text-[11px] font-bold uppercase text-slate-500 block">
              {isHi ? 'कुल वसूली / जमा' : 'Total Collected'}
            </span>
            <div className="text-2xl font-extrabold text-emerald-700 font-mono mt-1">
              {formatINR(summary.totalCollected)}
            </div>
            <div className="text-xs text-emerald-600 mt-0.5">
              {isHi ? 'रसीद सहित प्राप्त राशि' : 'Verified payments'}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
            <span className="text-[11px] font-bold uppercase text-slate-500 block">
              {isHi ? 'कुल अवशेष बकाया' : 'Total Outstanding'}
            </span>
            <div
              className={`text-2xl font-extrabold font-mono mt-1 ${
                summary.totalOutstanding > 0 ? 'text-amber-700' : 'text-slate-700'
              }`}
            >
              {formatINR(summary.totalOutstanding)}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {isHi ? 'लंबित बकाया राशि' : 'Pending dues'}
            </div>
          </div>
        </div>

        {/* Full-Width Filter Bar */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 uppercase tracking-wide">
              <Filter className="w-3.5 h-3.5 text-[#0B3B60]" />
              <span>{isHi ? 'इतिहास एवं खाता फ़िल्टर' : 'Filter Allottees & Ledger'}</span>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{isHi ? 'फ़िल्टर रीसेट करें' : 'Reset Filters'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'PAST')}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#0B3B60] focus:bg-white focus:outline-none"
            >
              <option value="ALL">{isHi ? 'सभी आवंटी (वर्तमान + पूर्व)' : 'All Allottees (Current + Past)'}</option>
              <option value="ACTIVE">{isHi ? 'वर्तमान किरायेदार' : 'Current Tenant Only'}</option>
              <option value="PAST">{isHi ? 'पूर्व किरायेदार' : 'Past Allottees Only'}</option>
            </select>

            {/* Year Filter */}
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#0B3B60] focus:bg-white focus:outline-none"
            >
              <option value="ALL">{isHi ? 'सभी वर्ष' : 'All Years'}</option>
              {availableYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>

            {/* Month Filter */}
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#0B3B60] focus:bg-white focus:outline-none"
            >
              <option value="ALL">{isHi ? 'सभी माह' : 'All Months'}</option>
              {Array.from({ length: 12 }, (_, idx) => {
                const val = String(idx + 1).padStart(2, '0');
                return (
                  <option key={val} value={val}>
                    {isHi ? HI_MONTHS[idx] : EN_MONTHS[idx]}
                  </option>
                );
              })}
            </select>

            {/* Ledger Status Filter */}
            <select
              value={ledgerFilter}
              onChange={(e) => setLedgerFilter(e.target.value as 'ALL' | 'PAID' | 'DUE')}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#0B3B60] focus:bg-white focus:outline-none"
            >
              <option value="ALL">{isHi ? 'सभी खाता बही' : 'All Ledger (Paid + Due)'}</option>
              <option value="PAID">{isHi ? 'केवल चुकता बिल' : 'Paid Bills Only'}</option>
              <option value="DUE">{isHi ? 'केवल बकाया बिल' : 'Pending / Due Bills Only'}</option>
            </select>

            {/* Search Tenant */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAppliedSearch(searchInput.trim());
              }}
              className="flex items-center gap-1.5 sm:col-span-2 lg:col-span-1"
            >
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={isHi ? 'नाम / मोबाइल / कोड...' : 'Name / mobile / code...'}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2 py-2 text-xs text-slate-800 focus:border-[#0B3B60] focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-[#0B3B60] hover:bg-slate-900 text-white text-xs font-bold shrink-0 cursor-pointer"
              >
                {isHi ? 'खोजें' : 'Go'}
              </button>
            </form>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-bold text-red-700">
            {error}
          </div>
        )}

        {/* Allottee Timeline Cards */}
        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-14 text-center text-slate-500">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2.5 text-[#0B3B60]" />
            <p className="text-sm font-semibold">
              {isHi ? 'दुकान आवंटन इतिहास और खाता बही लोड हो रहा है...' : 'Loading shop allotment history and ledger...'}
            </p>
          </div>
        ) : allotments.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center space-y-2.5">
            <Users className="w-11 h-11 mx-auto text-slate-300" />
            <p className="text-sm font-bold text-slate-700">
              {hasActiveFilters
                ? isHi
                  ? 'चयनित फ़िल्टर के अनुसार इस दुकान का कोई आवंटन रिकॉर्ड नहीं मिला।'
                  : 'No allotment records match the selected filters.'
                : isHi
                  ? 'इस दुकान को अभी तक किसी भी किरायेदार को आवंटित नहीं किया गया है।'
                  : 'This shop has not been allotted to any tenant yet.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isHi ? 'सभी रिकॉर्ड दिखाएं' : 'Show All Records'}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {allotments.map((record, index) => {
              const isExpanded = expandedAssignId === record.assignmentId;
              const innerTab = getInnerTab(record.assignmentId);

              return (
                <div
                  key={record.assignmentId}
                  className={`bg-white rounded-xl border shadow-xs overflow-hidden transition ${
                    record.isActive
                      ? 'border-blue-300 ring-1 ring-blue-100'
                      : 'border-slate-200'
                  }`}
                >
                  {/* Top Tenant & Tenure Card */}
                  <div className="p-4 sm:p-6 space-y-4">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        {record.tenant.profilePhotoUrl ? (
                          <img
                            src={record.tenant.profilePhotoUrl}
                            alt={record.tenant.fullName}
                            className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div
                            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl flex items-center justify-center font-black text-lg shrink-0 text-white ${
                              record.isActive ? 'bg-[#0B3B60]' : 'bg-slate-600'
                            }`}
                          >
                            {(record.tenant.fullName || 'T').charAt(0).toUpperCase()}
                          </div>
                        )}

                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                                record.isActive
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-900 border border-amber-200'
                              }`}
                            >
                              <UserCheck className="w-3 h-3" />
                              {record.isActive
                                ? isHi
                                  ? 'वर्तमान किरायेदार'
                                  : 'Current Tenant'
                                : isHi
                                  ? `पूर्व किरायेदार #${index + 1}`
                                  : `Previous Allottee #${index + 1}`}
                            </span>
                          </div>

                          <h2 className="text-base sm:text-xl font-extrabold text-slate-900 break-words">
                            {toAsciiDigits(record.tenant.fullName)}
                          </h2>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1 font-mono font-semibold text-blue-800">
                              <Phone className="w-3.5 h-3.5 text-slate-400" />
                              {record.tenant.mobile}
                            </span>
                            {record.tenant.email && (
                              <span className="break-all">{record.tenant.email}</span>
                            )}
                            {record.tenant.aadhaarMasked && (
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                {isHi ? 'आधार:' : 'Aadhaar:'} {record.tenant.aadhaarMasked}
                              </span>
                            )}
                            {record.tenant.panMasked && (
                              <span className="font-mono text-[11px] text-slate-500">
                                {isHi ? 'पैन:' : 'PAN:'} {record.tenant.panMasked}
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-slate-500 break-words">
                            <span className="font-semibold text-slate-600">
                              {isHi ? 'पता:' : 'Address:'}
                            </span>{' '}
                            {toAsciiDigits(record.tenant.currentAddress || record.tenant.permanentAddress)}
                          </p>
                        </div>
                      </div>

                      {/* Right Action Buttons */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto">
                        <button
                          type="button"
                          onClick={() => openOfficialLedger(record)}
                          className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B3B60] hover:bg-slate-900 text-white text-xs font-bold shadow-2xs transition cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>{isHi ? 'खाता बही' : 'Official Ledger'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => navigate(`/rental/admin/tenants/${record.tenant.id}`)}
                          className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold transition cursor-pointer"
                        >
                          <span>{isHi ? 'प्रोफ़ाइल' : 'Profile'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Tenure & Rent Info Strip */}
                    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs">
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          {isHi ? 'आवंटन अवधि' : 'Allotment Tenure'}
                        </span>
                        <span className="font-bold text-slate-800 inline-flex items-center gap-1 mt-0.5">
                          <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                          {formatDate(record.leaseStartDate)} ➔{' '}
                          {record.isActive
                            ? isHi
                              ? 'वर्तमान'
                              : 'Present'
                            : formatDate(record.deactivatedAt || record.leaseEndDate)}
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          {isHi ? 'निर्धारित मासिक किराया' : 'Agreed Rent'}
                        </span>
                        <span className="font-extrabold text-indigo-700 font-mono mt-0.5 block">
                          {formatINR(record.monthlyRent)} / {isHi ? 'माह' : 'mo'}
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          {isHi ? 'कुल बिल / जमा' : 'Billed / Paid'}
                        </span>
                        <span className="font-bold text-slate-800 font-mono mt-0.5 block">
                          {formatINR(record.financialSummary.totalAmountDue)}{' '}
                          <span className="text-slate-400">/</span>{' '}
                          <span className="text-emerald-700">
                            {formatINR(record.financialSummary.totalAmountPaid)}
                          </span>
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          {isHi ? 'अवशेष बकाया' : 'Balance Due'}
                        </span>
                        <span
                          className={`font-extrabold font-mono mt-0.5 block ${
                            record.financialSummary.totalBalanceDue > 0
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {formatINR(record.financialSummary.totalBalanceDue)}
                        </span>
                      </div>
                    </div>

                    {/* Assigned By */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        {isHi ? 'आवंटितकर्ता अधिकारी:' : 'Allotted By:'}{' '}
                        <strong className="text-slate-700">{record.assignedByName}</strong>
                      </span>
                    </div>

                    {/* Toggle Detailed Bills/Ledger Drawer */}
                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-end">

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedAssignId(isExpanded ? null : record.assignmentId)
                        }
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#0B3B60] hover:text-indigo-700 cursor-pointer"
                      >
                        <span>
                          {isExpanded
                            ? isHi
                              ? 'विवरण छुपाएं'
                              : 'Hide Details'
                            : isHi
                              ? 'बिल एवं खाता विवरण देखें'
                              : 'View Bills & Ledger'}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Tabs & Tables */}
                  {isExpanded && (
                    <div className="border-t border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setInnerTab(record.assignmentId, 'BILLS')}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                            innerTab === 'BILLS'
                              ? 'bg-[#0B3B60] text-white shadow-2xs'
                              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <IndianRupee className="w-3.5 h-3.5" />
                          <span>
                            {isHi ? 'माहवार बिल व रसीद' : 'Monthly Bills'} ({record.bills.length})
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setInnerTab(record.assignmentId, 'LEDGER')}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                            innerTab === 'LEDGER'
                              ? 'bg-[#0B3B60] text-white shadow-2xs'
                              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>
                            {isHi ? 'खाता बही प्रविष्टियाँ' : 'Ledger Entries'} ({record.ledgerEntries.length})
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setInnerTab(record.assignmentId, 'REVISIONS')}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                            innerTab === 'REVISIONS'
                              ? 'bg-[#0B3B60] text-white shadow-2xs'
                              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>
                            {isHi ? 'किराया संशोधन' : 'Rent Revisions'} ({record.rentRevisions.length})
                          </span>
                        </button>
                      </div>

                      {/* Tab 1: Monthly Bills & Receipts */}
                      {innerTab === 'BILLS' && (
                        <>
                          {record.bills.length === 0 ? (
                            <div className="bg-white rounded-xl border border-slate-200 p-5 text-center text-xs font-semibold text-slate-500">
                              {isHi
                                ? 'चयनित फ़िल्टर के अंतर्गत कोई माहवार बिल रिकॉर्ड नहीं मिला।'
                                : 'No monthly bill records found for this filter.'}
                            </div>
                          ) : (
                            <>
                              {/* Mobile Cards */}
                              <div className="md:hidden space-y-2">
                                {record.bills.map((b) => (
                                  <div
                                    key={b.id}
                                    className="bg-white rounded-xl border border-slate-200 p-3 text-xs space-y-1.5"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-bold text-slate-900">
                                        {formatBillingMonth(b.billingMonth, isHi)}
                                      </span>
                                      {getBillStatusBadge(b.status, b.balanceDue)}
                                    </div>
                                    <div className="flex justify-between text-[11px] text-slate-600">
                                      <span>
                                        {isHi ? 'कुल देय:' : 'Due:'} {formatINR(b.totalAmountDue)}
                                      </span>
                                      <span className="font-bold text-emerald-700">
                                        {isHi ? 'जमा:' : 'Paid:'} {formatINR(b.amountPaid)}
                                      </span>
                                      <span className="font-bold text-slate-900">
                                        {isHi ? 'बकाया:' : 'Bal:'} {formatINR(b.balanceDue)}
                                      </span>
                                    </div>
                                    {b.receiptNumber && (
                                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                                        <span className="text-[11px] font-mono font-bold text-indigo-700">
                                          {isHi ? 'रसीद:' : 'Receipt:'} #{b.receiptNumber}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => openOfficialReceipt(record, b)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold transition cursor-pointer"
                                          title={isHi ? 'रसीद डाउनलोड करें' : 'Download Receipt'}
                                        >
                                          <Download className="w-3 h-3" />
                                          <span>{isHi ? 'डाउनलोड' : 'Download'}</span>
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>

                              {/* Desktop Table */}
                              <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-x-auto">
                                <table className="w-full text-xs text-left border-collapse">
                                  <thead>
                                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                                      <th className="py-2.5 px-3">{isHi ? 'बिल माह' : 'Month'}</th>
                                      <th className="py-2.5 px-3 text-right">{isHi ? 'किराया' : 'Rent'}</th>
                                      <th className="py-2.5 px-3 text-right">{isHi ? '18% जीएसटी' : '18% GST'}</th>
                                      <th className="py-2.5 px-3 text-right">{isHi ? 'कुल देय' : 'Total Due'}</th>
                                      <th className="py-2.5 px-3 text-right">{isHi ? 'जमा राशि' : 'Paid'}</th>
                                      <th className="py-2.5 px-3 text-right">{isHi ? 'बकाया' : 'Balance'}</th>
                                      <th className="py-2.5 px-3 text-center">{isHi ? 'स्थिति' : 'Status'}</th>
                                      <th className="py-2.5 px-3 text-center">{isHi ? 'रसीद संख्या' : 'Receipt No'}</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {record.bills.map((b) => (
                                      <tr key={b.id} className="hover:bg-slate-50">
                                        <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                                          {formatBillingMonth(b.billingMonth, isHi)}
                                        </td>
                                        <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                                          {formatINR(b.rentAmount)}
                                        </td>
                                        <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                                          {formatINR(b.gstAmount)}
                                        </td>
                                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                                          {formatINR(b.totalAmountDue)}
                                        </td>
                                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                                          {formatINR(b.amountPaid)}
                                        </td>
                                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                                          {formatINR(b.balanceDue)}
                                        </td>
                                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                          {getBillStatusBadge(b.status, b.balanceDue)}
                                        </td>
                                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                          {b.receiptNumber ? (
                                            <div className="inline-flex items-center justify-center gap-2">
                                              <span className="font-mono text-[11px] font-bold text-indigo-700">
                                                {b.receiptNumber}
                                              </span>
                                              <button
                                                type="button"
                                                onClick={() => openOfficialReceipt(record, b)}
                                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold transition cursor-pointer"
                                                title={isHi ? 'रसीद डाउनलोड करें' : 'Download Receipt'}
                                              >
                                                <Download className="w-3 h-3" />
                                                <span>{isHi ? 'डाउनलोड' : 'Download'}</span>
                                              </button>
                                            </div>
                                          ) : (
                                            <span className="font-mono text-[11px] font-bold text-slate-400">—</span>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </>
                          )}
                        </>
                      )}

                      {/* Tab 2: Ledger Entries */}
                      {innerTab === 'LEDGER' && (
                        <>
                          {record.ledgerEntries.length === 0 ? (
                            <div className="bg-white rounded-xl border border-slate-200 p-5 text-center text-xs font-semibold text-slate-500">
                              {isHi
                                ? 'चयनित अवधि में कोई खाता बही प्रविष्टि नहीं मिली।'
                                : 'No ledger entries found in this period.'}
                            </div>
                          ) : (
                            <>
                              {/* Mobile Cards (<md) */}
                              <div className="md:hidden space-y-2">
                                {record.ledgerEntries.map((l) => (
                                  <div
                                    key={l.id}
                                    className="bg-white rounded-xl border border-slate-200 p-3 text-xs space-y-1.5"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-bold text-slate-800">
                                        {getLedgerEntryTypeLabel(l.entryType)}
                                      </span>
                                      <span className="text-[11px] text-slate-500">
                                        {formatDate(l.createdAt)}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-600 break-words">
                                      {l.description}
                                      {l.transactionReference && (
                                        <span className="ml-1 font-mono text-[10px] text-slate-500">
                                          ({l.transactionReference})
                                        </span>
                                      )}
                                    </p>
                                    <div className="flex flex-wrap justify-between gap-2 text-[11px] pt-1 border-t border-slate-100">
                                      <span className="font-mono text-amber-700 font-semibold">
                                        {isHi ? 'डेबिट:' : 'Debit:'} {l.debit > 0 ? formatINR(l.debit) : '—'}
                                      </span>
                                      <span className="font-mono text-emerald-700 font-semibold">
                                        {isHi ? 'क्रेडिट:' : 'Credit:'} {l.credit > 0 ? formatINR(l.credit) : '—'}
                                      </span>
                                      <span className="font-mono font-bold text-slate-900">
                                        {isHi ? 'शेष:' : 'Bal:'} {formatINR(l.runningBalance)}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>

                              {/* Desktop Table (>=md) */}
                              <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-x-auto">
                                <table className="w-full text-xs text-left border-collapse">
                                  <thead>
                                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                                      <th className="py-2.5 px-3">{isHi ? 'तिथि' : 'Date'}</th>
                                      <th className="py-2.5 px-3">{isHi ? 'प्रकार' : 'Type'}</th>
                                      <th className="py-2.5 px-3">{isHi ? 'विवरण' : 'Description'}</th>
                                      <th className="py-2.5 px-3 text-right">{isHi ? 'डेबिट (मांग)' : 'Debit'}</th>
                                      <th className="py-2.5 px-3 text-right">{isHi ? 'क्रेडिट (जमा)' : 'Credit'}</th>
                                      <th className="py-2.5 px-3 text-right">{isHi ? 'शेष बकाया' : 'Balance'}</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {record.ledgerEntries.map((l) => (
                                      <tr key={l.id} className="hover:bg-slate-50">
                                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                                          {formatDate(l.createdAt)}
                                        </td>
                                        <td className="py-2.5 px-3 text-[11px] font-bold text-slate-700 whitespace-nowrap">
                                          {getLedgerEntryTypeLabel(l.entryType)}
                                        </td>
                                        <td className="py-2.5 px-3 text-slate-800 break-words">
                                          {l.description}
                                          {l.transactionReference && (
                                            <span className="ml-1.5 font-mono text-[10px] text-slate-500">
                                              ({l.transactionReference})
                                            </span>
                                          )}
                                        </td>
                                        <td className="py-2.5 px-3 text-right font-mono text-amber-700 font-semibold">
                                          {l.debit > 0 ? formatINR(l.debit) : '—'}
                                        </td>
                                        <td className="py-2.5 px-3 text-right font-mono text-emerald-700 font-semibold">
                                          {l.credit > 0 ? formatINR(l.credit) : '—'}
                                        </td>
                                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                                          {formatINR(l.runningBalance)}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </>
                          )}
                        </>
                      )}

                      {/* Tab 3: Rent Revisions */}
                      {innerTab === 'REVISIONS' && (
                        <>
                          {record.rentRevisions.length === 0 ? (
                            <div className="bg-white rounded-xl border border-slate-200 p-5 text-center text-xs font-semibold text-slate-500">
                              {isHi
                                ? 'इस आवंटन अवधि के दौरान किराये में कोई संशोधन नहीं किया गया।'
                                : 'No rent revisions recorded during this allotment.'}
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {record.rentRevisions.map((rev) => (
                                <div
                                  key={rev.id}
                                  className="bg-white rounded-xl border border-slate-200 p-3.5 text-xs flex flex-wrap items-center justify-between gap-2"
                                >
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="line-through text-slate-500 font-mono">
                                        {formatINR(rev.previousRent)}
                                      </span>
                                      <span className="text-slate-400">➔</span>
                                      <span className="font-extrabold text-emerald-700 font-mono">
                                        {formatINR(rev.newRent)}
                                      </span>
                                    </div>
                                    <p className="text-slate-600 mt-1">{rev.reason}</p>
                                  </div>
                                  <span className="text-[11px] font-semibold text-slate-500">
                                    {isHi ? 'प्रभावी:' : 'Effective:'} {formatDate(rev.effectiveDate)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Official Ledger Preview & PDF Download Modal */}
      {ledgerModalData && (
        <div
          className="fixed inset-0 z-[80] flex items-start justify-center bg-slate-950/80 backdrop-blur-sm p-2 sm:p-6 overflow-y-auto"
          onClick={() => setLedgerModalData(null)}
        >
          <div
            className="w-full max-w-4xl my-auto min-w-0"
            onClick={(e) => e.stopPropagation()}
          >
            <OfficialRentLedgerDocument
              data={ledgerModalData}
              onClose={() => setLedgerModalData(null)}
            />
          </div>
        </div>
      )}

      {/* Official Statutory Receipt Preview & PDF Download Modal */}
      {receiptModalData && (
        <div
          className="fixed inset-0 z-[80] flex items-start justify-center bg-slate-950/80 backdrop-blur-sm p-2 sm:p-6 overflow-y-auto"
          onClick={() => setReceiptModalData(null)}
        >
          <div
            className="w-full max-w-4xl my-auto min-w-0"
            onClick={(e) => e.stopPropagation()}
          >
            <OfficialStatutoryReceipt
              data={receiptModalData}
              onClose={() => setReceiptModalData(null)}
            />
          </div>
        </div>
      )}
    </AdminLayout>
  );
};

export default ShopAllotmentHistoryPage;

