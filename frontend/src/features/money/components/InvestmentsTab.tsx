import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Landmark, Pencil, Plus, RefreshCw, Trash2, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiFetch } from '@/api/client';
import { CurrencyInput } from '@/components/FormControls';
import { ConfirmModal, Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import {
  useCreateFixedInvestment,
  useDeleteFixedInvestment,
  useFixedInvestments,
  useUpdateFixedInvestment,
  type FixedInvestment,
} from '@/features/money/hooks/useMoneyAdvanced';
import { formatDateID, formatIDR } from '@/lib/formatters';
import { useUIStore } from '@/stores/uiStore';

interface WealthSummary {
  net_worth: string;
  liquid_balance: string;
  fixed_investment_total: string;
  stock_portfolio_idr: string;
}

interface MetalPricesResponse {
  gold_idr_per_gram: number | null;
  silver_idr_per_gram: number | null;
  gold_usd_per_oz?: number | null;
  silver_usd_per_oz?: number | null;
  usd_idr: number;
  source: string;
  updated_at: string;
}

const ASSET_LABELS: Record<FixedInvestment['asset_type'], string> = {
  bond: 'Obligasi / SBN',
  deposit: 'Deposito',
  gold: 'Emas / Perak',
  mutual_fund: 'Reksadana',
};

type FormAssetType = 'bond' | 'deposit' | 'gold' | 'silver' | 'mutual_fund';

interface MetalMeta {
  kind: 'emas' | 'perak';
  grams: number;
  pricePerGram: number;
  cleanNotes: string;
}

const METAL_TAG_RE = /\[LOGAM:(emas|perak)\|gram=([\d.]+)\|harga=([\d.]+)\]\s*/i;

function parseMetalMeta(notes: string | null): MetalMeta | null {
  if (!notes) return null;
  const m = notes.match(METAL_TAG_RE);
  if (!m) return null;
  return {
    kind: m[1].toLowerCase() === 'perak' ? 'perak' : 'emas',
    grams: Number(m[2]) || 0,
    pricePerGram: Number(m[3]) || 0,
    cleanNotes: notes.replace(METAL_TAG_RE, '').trim(),
  };
}

function encodeMetalMeta(
  kind: 'emas' | 'perak',
  grams: number,
  pricePerGram: number,
  cleanNotes: string,
): string {
  const tag = `[LOGAM:${kind}|gram=${grams}|harga=${Math.round(pricePerGram)}]`;
  return cleanNotes.trim() ? `${tag} ${cleanNotes.trim()}` : tag;
}

const DEFAULT_TAX_BY_TYPE: Record<FormAssetType, string> = {
  bond: '10',
  deposit: '20',
  gold: '0',
  silver: '0',
  mutual_fund: '0',
};

export function InvestmentsTab() {
  const { data, isLoading, isError, refetch } = useFixedInvestments();
  const { data: wealth } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<WealthSummary>('/dashboard/summary'),
  });
  const {
    data: metalPrices,
    isFetching: metalLoading,
    refetch: refetchMetalPrices,
  } = useQuery({
    queryKey: ['metal-prices'],
    queryFn: () => apiFetch<MetalPricesResponse>('/fixed-investments/metal-prices'),
    staleTime: 10 * 60_000,
  });
  const flags = useUIStore((s) => s.featureFlags);
  const createInv = useCreateFixedInvestment();
  const updateInv = useUpdateFixedInvestment();
  const deleteInv = useDeleteFixedInvestment();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<FixedInvestment | null>(null);
  const [name, setName] = useState('');
  const [assetType, setAssetType] = useState<FormAssetType>('bond');
  const [principal, setPrincipal] = useState('');
  const [metalGrams, setMetalGrams] = useState('');
  const [metalPricePerGram, setMetalPricePerGram] = useState('');
  const [yieldPct, setYieldPct] = useState('6.0');
  const [taxFeePct, setTaxFeePct] = useState('10');
  const [adminFeeMonthly, setAdminFeeMonthly] = useState('0');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [maturityDate, setMaturityDate] = useState('');
  const [notes, setNotes] = useState('');

  const [topUpTarget, setTopUpTarget] = useState<FixedInvestment | null>(null);
  const [topUpAmount, setTopUpAmount] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<FixedInvestment | null>(null);

  if (isLoading) return <CardSkeleton />;
  if (isError || !data) return <ErrorState onRetry={() => void refetch()} />;

  const getLiveMetalStats = (inv: FixedInvestment) => {
    const meta = parseMetalMeta(inv.notes);
    if (!meta || meta.grams <= 0) return null;
    const livePerGram =
      meta.kind === 'perak'
        ? metalPrices?.silver_idr_per_gram ?? null
        : metalPrices?.gold_idr_per_gram ?? null;
    const costBasis = Number(inv.principal_amount);
    if (!livePerGram || livePerGram <= 0) {
      return {
        meta,
        livePerGram: null,
        liveValue: costBasis,
        pl: 0,
        plPct: 0,
      };
    }
    const liveValue = Math.round(meta.grams * livePerGram);
    const pl = liveValue - costBasis;
    const plPct = costBasis > 0 ? (pl / costBasis) * 100 : 0;
    return { meta, livePerGram, liveValue, pl, plPct };
  };

  const totalPrincipal = data.reduce((acc, i) => acc + Number(i.principal_amount), 0);
  const totalCurrentValue = data.reduce((acc, i) => {
    const live = getLiveMetalStats(i);
    return acc + (live ? live.liveValue : Number(i.current_value));
  }, 0);
  const totalAccrued = data.reduce((acc, i) => {
    const live = getLiveMetalStats(i);
    return acc + (live ? live.pl : Number(i.accrued_net_return));
  }, 0);
  const totalNetMonthly = data.reduce((acc, i) => acc + Number(i.estimated_monthly_return), 0);
  const totalGrossMonthly = data.reduce((acc, i) => acc + Number(i.gross_monthly_return), 0);
  const totalFeeMonthly = data.reduce((acc, i) => acc + Number(i.monthly_fee_deduction), 0);
  const totalGoldGrams = data.reduce((acc, i) => {
    const meta = parseMetalMeta(i.notes);
    return meta?.kind === 'emas' ? acc + meta.grams : acc;
  }, 0);
  const totalSilverGrams = data.reduce((acc, i) => {
    const meta = parseMetalMeta(i.notes);
    return meta?.kind === 'perak' ? acc + meta.grams : acc;
  }, 0);

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setAssetType('bond');
    setPrincipal('');
    setMetalGrams('');
    setMetalPricePerGram('');
    setYieldPct('6.0');
    setTaxFeePct('10');
    setAdminFeeMonthly('0');
    setStartDate(new Date().toISOString().slice(0, 10));
    setMaturityDate('');
    setNotes('');
    setOpen(true);
  };

  const openEditModal = (inv: FixedInvestment) => {
    const meta = parseMetalMeta(inv.notes);
    setEditing(inv);
    setName(inv.name);
    setAssetType(meta?.kind === 'perak' ? 'silver' : inv.asset_type);
    setPrincipal(String(Math.round(Number(inv.principal_amount))));
    setMetalGrams(meta ? String(meta.grams) : '');
    setMetalPricePerGram(meta ? String(Math.round(meta.pricePerGram)) : '');
    setYieldPct(String(Number(inv.annual_yield_percent)));
    setTaxFeePct(String(Number(inv.tax_fee_percent ?? 0)));
    setAdminFeeMonthly(String(Math.round(Number(inv.admin_fee_monthly ?? 0))));
    setStartDate(inv.start_date);
    setMaturityDate(inv.maturity_date ?? '');
    setNotes(meta ? meta.cleanNotes : (inv.notes ?? ''));
    setOpen(true);
  };

  const handleAssetTypeChange = (nextType: FormAssetType) => {
    setAssetType(nextType);
    if (!editing) {
      setTaxFeePct(DEFAULT_TAX_BY_TYPE[nextType]);
      if (nextType === 'gold' || nextType === 'silver') {
        setYieldPct('0');
        setAdminFeeMonthly('0');
        setMaturityDate('');
      } else if (nextType === 'mutual_fund') {
        if (yieldPct === '0' || !yieldPct) setYieldPct('5.0');
        setAdminFeeMonthly('0');
        setMaturityDate('');
      } else if (yieldPct === '0' || !yieldPct) {
        setYieldPct('6.0');
      }
    }
  };

  const isPreciousMetal = assetType === 'gold' || assetType === 'silver';
  const isMutualFund = assetType === 'mutual_fund';
  const numGrams = Math.max(0, Number(metalGrams) || 0);
  const numPricePerGram = Math.max(0, Number(metalPricePerGram) || 0);
  const activeLivePerGram =
    assetType === 'gold'
      ? (metalPrices?.gold_idr_per_gram ?? 0)
      : assetType === 'silver'
        ? (metalPrices?.silver_idr_per_gram ?? 0)
        : 0;

  const handleMetalFieldChange = (nextGrams: string, nextPrice: string) => {
    setMetalGrams(nextGrams);
    setMetalPricePerGram(nextPrice);
    const g = Number(nextGrams) || 0;
    const p = Number(nextPrice) || 0;
    if (g > 0 && p > 0) {
      setPrincipal(String(Math.round(g * p)));
    }
  };

  // Live net yield preview inside form
  const numPrincipal = Number(principal) || 0;
  const numYield = isPreciousMetal ? 0 : Number(yieldPct) || 0;
  const numTaxPct = isPreciousMetal ? 0 : Math.min(100, Math.max(0, Number(taxFeePct) || 0));
  const numAdminMonthly = isPreciousMetal || isMutualFund ? 0 : Math.max(0, Number(adminFeeMonthly) || 0);
  const previewGrossAnnual = numPrincipal * (numYield / 100);
  const previewGrossMonthly = previewGrossAnnual / 12;
  const previewTaxAnnual = previewGrossAnnual * (numTaxPct / 100);
  const previewNetAnnual = Math.max(0, previewGrossAnnual - previewTaxAnnual - numAdminMonthly * 12);
  const previewNetMonthly = previewNetAnnual / 12;
  const previewFeeMonthly = Math.max(0, previewGrossMonthly - previewNetMonthly);
  const previewNetYieldPct = numPrincipal > 0 ? (previewNetAnnual / numPrincipal) * 100 : 0;

  // Live metal P/L preview inside form
  const previewMetalLiveValue = numGrams > 0 && activeLivePerGram > 0 ? numGrams * activeLivePerGram : 0;
  const previewMetalPl = previewMetalLiveValue > 0 && numPrincipal > 0 ? previewMetalLiveValue - numPrincipal : 0;
  const previewMetalPlPct = numPrincipal > 0 ? (previewMetalPl / numPrincipal) * 100 : 0;

  const NAME_PLACEHOLDERS: Record<FormAssetType, string> = {
    bond: 'Contoh: SBR013, FR0096, ORI026...',
    deposit: 'Contoh: Deposito BCA, Deposito SeaBank...',
    gold: 'Contoh: Emas Antam 5gr, Tabungan Emas Pegadaian...',
    silver: 'Contoh: Perak Antam 100gr, Koin Perak...',
    mutual_fund: 'Contoh: Sucorinvest Money Market, RDPU Bibit...',
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (numPrincipal <= 0) return;
    const metalDefaultName = `${assetType === 'silver' ? 'Perak' : 'Emas'}${
      numGrams > 0 ? ` ${numGrams.toLocaleString('id-ID', { maximumFractionDigits: 3 })} gr` : ''
    }`;
    const finalName = isPreciousMetal ? metalDefaultName : name.trim();
    if (!finalName) return;
    const finalNotes =
      isPreciousMetal && numGrams > 0
        ? encodeMetalMeta(
            assetType === 'silver' ? 'perak' : 'emas',
            numGrams,
            numPricePerGram > 0 ? numPricePerGram : numPrincipal / numGrams,
            notes,
          )
        : notes.trim() || null;
    const payload = {
      name: finalName,
      asset_type: (assetType === 'silver' ? 'gold' : assetType) as FixedInvestment['asset_type'],
      principal_amount: numPrincipal,
      annual_yield_percent: numYield,
      tax_fee_percent: numTaxPct,
      admin_fee_monthly: numAdminMonthly,
      start_date: startDate,
      maturity_date: isPreciousMetal || isMutualFund ? null : maturityDate || null,
      notes: finalNotes,
    };
    if (editing) {
      await updateInv.mutateAsync({ id: editing.id, ...payload });
    } else {
      await createInv.mutateAsync(payload);
    }
    setOpen(false);
  };

  const handleTopUp = async (e: FormEvent) => {
    e.preventDefault();
    if (!topUpTarget) return;
    const addAmt = Number(topUpAmount) || 0;
    if (addAmt <= 0) return;
    const nextPrincipal = Number(topUpTarget.principal_amount) + addAmt;
    await updateInv.mutateAsync({
      id: topUpTarget.id,
      principal_amount: nextPrincipal,
    });
    setTopUpTarget(null);
    setTopUpAmount('');
  };

  return (
    <div className="space-y-4">
      {/* Main Fixed Investment & Accrued Value Summary */}
      <div className="rounded-2xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
              Total Nilai Portofolio Investasi (Modal + Return / Pasar Live)
            </p>
            <p className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight tabular-nums">
              <PrivacyBlur>{formatIDR(totalCurrentValue)}</PrivacyBlur>
            </p>
            <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
              <PrivacyBlur>
                Dana bertambah: +{formatIDR(totalAccrued)} dari modal {formatIDR(totalPrincipal)}
              </PrivacyBlur>
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-sm font-semibold text-white transition-colors"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Aset
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-[#E9E9E7] dark:border-[#2F2F2F]">
          <div className="rounded-xl bg-[#F7F7F5] dark:bg-[#191919] p-3">
            <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Return Bruto / Bulan</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums">
              <PrivacyBlur>{formatIDR(totalGrossMonthly)}</PrivacyBlur>
            </p>
          </div>
          <div className="rounded-xl bg-[#F7F7F5] dark:bg-[#191919] p-3">
            <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
              Potongan Pajak / Admin / Bln
            </p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-rose-600 dark:text-rose-400">
              <PrivacyBlur>-{formatIDR(totalFeeMonthly)}</PrivacyBlur>
            </p>
          </div>
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-700/20 dark:border-emerald-400/20 p-3">
            <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              Return Bersih / Bulan
            </p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              <PrivacyBlur>+{formatIDR(totalNetMonthly)}</PrivacyBlur>
            </p>
          </div>
        </div>
      </div>

      {/* Combined Total Wealth Card (Cash + Obligasi/Aset Tetap + Saham) */}
      {wealth && (
        <div className="rounded-2xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
              <p className="text-xs font-semibold text-[#1F1F1F] dark:text-[#ECECEC]">
                Total Kekayaan Keseluruhan
              </p>
            </div>
            <p className="text-base font-bold tabular-nums text-[#1F1F1F] dark:text-[#ECECEC]">
              <PrivacyBlur>{formatIDR(wealth.net_worth)}</PrivacyBlur>
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <Link
              to="/money?tab=overview"
              className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] px-3 py-2 flex items-center justify-between hover:border-[#2563EB]/40 transition-colors"
            >
              <span className="text-[#5C5C57] dark:text-[#9B9B97]">Saldo Likuid</span>
              <span className="font-semibold tabular-nums">
                <PrivacyBlur>{formatIDR(wealth.liquid_balance)}</PrivacyBlur>
              </span>
            </Link>
            <div className="rounded-lg border border-[#2563EB]/30 dark:border-[#60A5FA]/30 bg-[#FFFFFF] dark:bg-[#202020] px-3 py-2 flex items-center justify-between">
              <span className="text-[#2563EB] dark:text-[#60A5FA] font-medium">
                Obligasi &amp; Tetap
              </span>
              <span className="font-semibold tabular-nums">
                <PrivacyBlur>{formatIDR(wealth.fixed_investment_total)}</PrivacyBlur>
              </span>
            </div>
            {flags.stocks && (
              <Link
                to="/stocks"
                className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] px-3 py-2 flex items-center justify-between hover:border-[#2563EB]/40 transition-colors"
              >
                <span className="text-[#5C5C57] dark:text-[#9B9B97]">Portofolio Saham</span>
                <span className="font-semibold tabular-nums">
                  <PrivacyBlur>{formatIDR(wealth.stock_portfolio_idr)}</PrivacyBlur>
                </span>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Live World Gold & Silver Spot Price Strip */}
      <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {metalPrices?.gold_idr_per_gram ? (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
              Emas Dunia: {formatIDR(metalPrices.gold_idr_per_gram)}/gr
              {metalPrices.gold_usd_per_oz ? (
                <span className="font-normal opacity-80">
                  (${metalPrices.gold_usd_per_oz.toLocaleString('en-US', { maximumFractionDigits: 0 })}/oz)
                </span>
              ) : null}
              {totalGoldGrams > 0
                ? ` • ${totalGoldGrams.toLocaleString('id-ID', { maximumFractionDigits: 3 })} gr`
                : ''}
            </span>
          ) : null}
          {metalPrices?.silver_idr_per_gram ? (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-400/30 bg-slate-500/10 px-2.5 py-1 font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
              Perak Dunia: {formatIDR(metalPrices.silver_idr_per_gram)}/gr
              {metalPrices.silver_usd_per_oz ? (
                <span className="font-normal opacity-80">
                  (${metalPrices.silver_usd_per_oz.toLocaleString('en-US', { maximumFractionDigits: 2 })}/oz)
                </span>
              ) : null}
              {totalSilverGrams > 0
                ? ` • ${totalSilverGrams.toLocaleString('id-ID', { maximumFractionDigits: 3 })} gr`
                : ''}
            </span>
          ) : null}
          {!metalPrices?.gold_idr_per_gram && !metalPrices?.silver_idr_per_gram && (
            <span className="text-[#5C5C57] dark:text-[#9B9B97]">
              {metalLoading ? 'Memuat harga emas & perak dunia...' : 'Harga emas & perak dunia belum tersedia'}
            </span>
          )}
          {metalPrices?.usd_idr ? (
            <span className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] tabular-nums">
              Kurs $1 = {formatIDR(metalPrices.usd_idr)}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          disabled={metalLoading}
          onClick={() => void refetchMetalPrices()}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] px-2.5 py-1 text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97] hover:border-[#2563EB]"
        >
          <RefreshCw className={`h-3 w-3 ${metalLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Perbarui Harga
        </button>
      </div>

      {data.length === 0 ? (
        <EmptyState
          icon={<Landmark className="h-6 w-6" />}
          title="Belum ada aset pendapatan tetap"
          description="Catat SBN, obligasi, deposito, emas, atau reksadana lengkap dengan potongan pajak/admin agar nilai bersihnya akurat."
          actionLabel="+ Tambah Aset"
          onAction={openCreateModal}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.map((inv) => {
            const taxPct = Number(inv.tax_fee_percent ?? 0);
            const adminMo = Number(inv.admin_fee_monthly ?? 0);
            const liveMetal = getLiveMetalStats(inv);
            const metal = liveMetal?.meta ?? null;
            const badgeText = metal
              ? `${metal.kind === 'perak' ? 'Perak' : 'Emas'} · ${metal.grams.toLocaleString('id-ID', { maximumFractionDigits: 3 })} gr`
              : (ASSET_LABELS[inv.asset_type] ?? inv.asset_type.toUpperCase());
            const displayCurrentVal = liveMetal ? liveMetal.liveValue : Number(inv.current_value);
            const displayDelta = liveMetal ? liveMetal.pl : Number(inv.accrued_net_return);
            const displayDeltaPositive = displayDelta >= 0;
            return (
              <div
                key={inv.id}
                className="rounded-2xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-semibold text-sm truncate">{inv.name}</p>
                      <span className="rounded-md bg-[#F7F7F5] dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#2F2F2F] px-2 py-0.5 text-[11px] font-semibold text-[#5C5C57] dark:text-[#9B9B97]">
                        {badgeText}
                      </span>
                    </div>
                    {metal ? (
                      <p className="mt-1 text-xs text-[#5C5C57] dark:text-[#9B9B97] tabular-nums">
                        Beli {metal.pricePerGram > 0 ? `${formatIDR(metal.pricePerGram)}/gr` : '-'}
                        {liveMetal?.livePerGram ? (
                          <>
                            {' '}
                            • Live <strong>{formatIDR(liveMetal.livePerGram)}/gr</strong>
                          </>
                        ) : null}
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                        Bruto {Number(inv.annual_yield_percent).toFixed(2)}%
                        {taxPct > 0 || adminMo > 0 ? (
                          <>
                            {' '}
                            • Potong{' '}
                            {taxPct > 0 ? `${taxPct}%` : ''}
                            {taxPct > 0 && adminMo > 0 ? ' + ' : ''}
                            {adminMo > 0 ? `${formatIDR(adminMo)}/bln` : ''}
                          </>
                        ) : null}{' '}
                        • <strong className="text-emerald-700 dark:text-emerald-400">Net {Number(inv.net_yield_percent).toFixed(2)}%/thn</strong>
                      </p>
                    )}
                    <p className="mt-0.5 text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                      {metal ? 'Beli' : 'Mulai'} {formatDateID(inv.start_date)} ({inv.days_held} hari)
                      {inv.maturity_date ? ` • Jatuh tempo ${formatDateID(inv.maturity_date)}` : ''}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                      {liveMetal?.livePerGram ? 'Nilai Pasar Live' : 'Nilai Saat Ini'}
                    </p>
                    <p className="font-bold text-sm tabular-nums">
                      <PrivacyBlur>{formatIDR(displayCurrentVal)}</PrivacyBlur>
                    </p>
                    <p
                      className={`text-[11px] font-semibold tabular-nums ${
                        displayDeltaPositive
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      <PrivacyBlur>
                        {displayDeltaPositive ? '+' : ''}
                        {formatIDR(displayDelta)}
                        {liveMetal?.livePerGram
                          ? ` (${displayDeltaPositive ? '+' : ''}${liveMetal.plPct.toFixed(1)}%)`
                          : ''}
                      </PrivacyBlur>
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2 text-xs">
                  <div>
                    <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                      {metal ? 'Total Modal Beli' : 'Modal Pokok'}
                    </p>
                    <p className="font-semibold tabular-nums">
                      <PrivacyBlur>{formatIDR(inv.principal_amount)}</PrivacyBlur>
                    </p>
                  </div>
                  <div className="text-right">
                    {metal ? (
                      <>
                        <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                          Berat Dimiliki
                        </p>
                        <p className="font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                          <PrivacyBlur>
                            {metal.grams.toLocaleString('id-ID', { maximumFractionDigits: 3 })} gr
                          </PrivacyBlur>
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                          Return Bersih / Bln
                        </p>
                        <p className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                          <PrivacyBlur>+{formatIDR(inv.estimated_monthly_return)}</PrivacyBlur>
                        </p>
                      </>
                    )}
                  </div>
                </div>

                {inv.maturity_value && (
                  <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] tabular-nums">
                    Proyeksi saat jatuh tempo:{' '}
                    <strong className="text-[#1F1F1F] dark:text-[#ECECEC]">
                      <PrivacyBlur>{formatIDR(inv.maturity_value)}</PrivacyBlur>
                    </strong>
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E9E9E7] dark:border-[#2F2F2F]">
                  <button
                    type="button"
                    onClick={() => {
                      setTopUpTarget(inv);
                      setTopUpAmount('');
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-[#2563EB]/10 hover:bg-[#2563EB]/20 px-2.5 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Tambah Dana
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(inv)}
                      aria-label={`Edit aset ${inv.name}`}
                      className="rounded-lg p-2 text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#2563EB] dark:hover:text-[#60A5FA] hover:bg-[#2563EB]/10 transition-colors"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(inv)}
                      aria-label={`Hapus aset ${inv.name}`}
                      className="rounded-lg p-2 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit Investasi' : 'Tambah Investasi'}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {/* 1. Asset type selector first so form fields adapt immediately */}
          <div>
            <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1.5">
              Jenis Investasi
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {(
                [
                  { id: 'gold', label: 'Emas' },
                  { id: 'silver', label: 'Perak' },
                  { id: 'bond', label: 'Obligasi' },
                  { id: 'deposit', label: 'Deposito' },
                  { id: 'mutual_fund', label: 'Reksadana' },
                ] as { id: FormAssetType; label: string }[]
              ).map((opt) => {
                const active = assetType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleAssetTypeChange(opt.id)}
                    className={`min-h-[38px] rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors border ${
                      active
                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                        : 'bg-[#F7F7F5] dark:bg-[#191919] text-[#5C5C57] dark:text-[#9B9B97] border-[#E9E9E7] dark:border-[#2F2F2F] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Instrument Name (hidden for Gold/Silver, auto-named from metal + grams) */}
          {!isPreciousMetal && (
            <div>
              <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                Nama Instrumen
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={NAME_PLACEHOLDERS[assetType]}
                className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3.5 py-2 text-sm"
              />
            </div>
          )}

          {/* 3A. Precious Metal Form (Emas / Perak) */}
          {isPreciousMetal ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.05] p-3">
                <div>
                  <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                    Berat ({assetType === 'silver' ? 'Perak' : 'Emas'} dalam Gram)
                  </label>
                  <input
                    type="number"
                    required
                    step="0.001"
                    min="0.001"
                    value={metalGrams}
                    onChange={(e) => handleMetalFieldChange(e.target.value, metalPricePerGram)}
                    placeholder={assetType === 'silver' ? 'Contoh: 100' : 'Contoh: 5.5'}
                    className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                      Harga Beli / Gram (Rp)
                    </label>
                    {activeLivePerGram > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          handleMetalFieldChange(metalGrams, String(Math.round(activeLivePerGram)))
                        }
                        className="text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                      >
                        Pakai harga live
                      </button>
                    )}
                  </div>
                  <CurrencyInput
                    allowZero
                    value={metalPricePerGram}
                    onValueChange={(val) => handleMetalFieldChange(metalGrams, val)}
                    placeholder={assetType === 'silver' ? '18.000' : '1.550.000'}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                    Total Modal Beli (Rupiah)
                  </label>
                  <CurrencyInput
                    required
                    value={principal}
                    onValueChange={setPrincipal}
                    placeholder="Otomatis dari berat x harga"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                    Tanggal Beli
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Live Metal P/L Preview */}
              {activeLivePerGram > 0 && (
                <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[#5C5C57] dark:text-[#9B9B97]">
                      Harga Spot Live ({assetType === 'silver' ? 'Perak' : 'Emas'})
                    </span>
                    <span className="tabular-nums font-medium">{formatIDR(activeLivePerGram)}/gr</span>
                  </div>
                  {previewMetalLiveValue > 0 && (
                    <>
                      <div className="flex justify-between">
                        <span className="text-[#5C5C57] dark:text-[#9B9B97]">Nilai Pasar Live</span>
                        <span className="tabular-nums font-semibold">
                          {formatIDR(previewMetalLiveValue)}
                        </span>
                      </div>
                      {numPrincipal > 0 && (
                        <div className="flex justify-between pt-1.5 border-t border-[#E9E9E7] dark:border-[#2F2F2F] font-semibold">
                          <span className="text-[#5C5C57] dark:text-[#9B9B97]">
                            Estimasi Untung / Rugi
                          </span>
                          <span
                            className={`tabular-nums ${
                              previewMetalPl >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {previewMetalPl >= 0 ? '+' : ''}
                            {formatIDR(previewMetalPl)} ({previewMetalPl >= 0 ? '+' : ''}
                            {previewMetalPlPct.toFixed(1)}%)
                          </span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </>
          ) : isMutualFund ? (
            /* 3B. Mutual Fund Form (Reksadana) */
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                    Modal Investasi (Rupiah)
                  </label>
                  <CurrencyInput
                    required
                    value={principal}
                    onValueChange={setPrincipal}
                    placeholder="5.000.000"
                    quickAmounts={[1_000_000, 5_000_000, 10_000_000]}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                    Tanggal Beli / Mulai
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                    Estimasi Return (%/thn)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={yieldPct}
                    onChange={(e) => setYieldPct(e.target.value)}
                    placeholder="5.0"
                    className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                    Biaya / Potongan (%, Opsional)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={taxFeePct}
                    onChange={(e) => setTaxFeePct(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 text-xs space-y-1">
                <div className="flex justify-between font-semibold">
                  <span className="text-emerald-700 dark:text-emerald-400">
                    Estimasi Return Bersih ({previewNetYieldPct.toFixed(2)}%/thn)
                  </span>
                  <span className="tabular-nums text-emerald-700 dark:text-emerald-400">
                    +{formatIDR(previewNetMonthly)}/bln
                  </span>
                </div>
              </div>
            </>
          ) : (
            /* 3C. Bond & Deposit Form (Obligasi / Deposito) */
            <>
              <div>
                <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                  Modal Pokok (Rupiah)
                </label>
                <CurrencyInput
                  required
                  value={principal}
                  onValueChange={setPrincipal}
                  placeholder="5.000.000"
                  quickAmounts={[1_000_000, 5_000_000, 10_000_000]}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                    {assetType === 'deposit' ? 'Bunga Bruto (%/thn)' : 'Kupon Bruto (%/thn)'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={yieldPct}
                    onChange={(e) => setYieldPct(e.target.value)}
                    placeholder="6.0"
                    className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                    Pajak / Potongan (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={taxFeePct}
                    onChange={(e) => setTaxFeePct(e.target.value)}
                    placeholder={assetType === 'deposit' ? '20' : '10'}
                    className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                    Admin Tetap (Rp/bln)
                  </label>
                  <CurrencyInput
                    allowZero
                    value={adminFeeMonthly}
                    onValueChange={setAdminFeeMonthly}
                    placeholder="0"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                    Tanggal Mulai
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                    Jatuh Tempo (Opsional)
                  </label>
                  <input
                    type="date"
                    value={maturityDate}
                    onChange={(e) => setMaturityDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Live Net Calculation Preview */}
              <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#5C5C57] dark:text-[#9B9B97]">Return Bruto / Bulan</span>
                  <span className="tabular-nums">{formatIDR(previewGrossMonthly)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5C5C57] dark:text-[#9B9B97]">
                    Potongan Pajak &amp; Admin / Bulan
                  </span>
                  <span className="tabular-nums text-rose-600 dark:text-rose-400">
                    -{formatIDR(previewFeeMonthly)}
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-[#E9E9E7] dark:border-[#2F2F2F] font-semibold">
                  <span className="text-emerald-700 dark:text-emerald-400">
                    Return Bersih ({previewNetYieldPct.toFixed(2)}%/thn)
                  </span>
                  <span className="tabular-nums text-emerald-700 dark:text-emerald-400">
                    +{formatIDR(previewNetMonthly)}/bln
                  </span>
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={createInv.isPending || updateInv.isPending}
            className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {createInv.isPending || updateInv.isPending ? 'Menyimpan...' : 'Simpan Aset'}
          </button>
        </form>
      </Modal>

      {/* Top-Up Modal */}
      <Modal
        open={topUpTarget !== null}
        onClose={() => setTopUpTarget(null)}
        title={topUpTarget ? `Tambah Dana: ${topUpTarget.name}` : 'Tambah Dana'}
      >
        <form onSubmit={(e) => void handleTopUp(e)} className="space-y-4">
          {topUpTarget && (
            <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
              Modal saat ini:{' '}
              <strong className="text-[#1F1F1F] dark:text-[#ECECEC] tabular-nums">
                {formatIDR(topUpTarget.principal_amount)}
              </strong>
            </p>
          )}
          <div>
            <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
              Nominal Tambahan (Rupiah)
            </label>
            <CurrencyInput
              size="lg"
              required
              value={topUpAmount}
              onValueChange={setTopUpAmount}
              placeholder="1.000.000"
              quickAmounts={[500_000, 1_000_000, 5_000_000]}
            />
          </div>
          <button
            type="submit"
            disabled={updateInv.isPending}
            className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {updateInv.isPending ? 'Menyimpan...' : 'Tambahkan ke Modal'}
          </button>
        </form>
      </Modal>

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Aset Investasi"
        message={
          deleteTarget ? `Hapus aset "${deleteTarget.name}" dari daftar portofolio tetap?` : ''
        }
        loading={deleteInv.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteInv.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
