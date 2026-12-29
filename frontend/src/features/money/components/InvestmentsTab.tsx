import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Landmark, Pencil, Plus, Trash2, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiFetch } from '@/api/client';
import { CurrencyInput, SelectField } from '@/components/FormControls';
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

const ASSET_LABELS: Record<FixedInvestment['asset_type'], string> = {
  bond: 'Obligasi / SBN',
  deposit: 'Deposito',
  gold: 'Emas',
  mutual_fund: 'Reksadana',
};

const DEFAULT_TAX_BY_TYPE: Record<FixedInvestment['asset_type'], string> = {
  bond: '10',
  deposit: '20',
  gold: '0',
  mutual_fund: '0',
};

export function InvestmentsTab() {
  const { data, isLoading, isError, refetch } = useFixedInvestments();
  const { data: wealth } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<WealthSummary>('/dashboard/summary'),
  });
  const flags = useUIStore((s) => s.featureFlags);
  const createInv = useCreateFixedInvestment();
  const updateInv = useUpdateFixedInvestment();
  const deleteInv = useDeleteFixedInvestment();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<FixedInvestment | null>(null);
  const [name, setName] = useState('');
  const [assetType, setAssetType] = useState<'bond' | 'deposit' | 'gold' | 'mutual_fund'>('bond');
  const [principal, setPrincipal] = useState('');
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

  const totalPrincipal = data.reduce((acc, i) => acc + Number(i.principal_amount), 0);
  const totalAccrued = data.reduce((acc, i) => acc + Number(i.accrued_net_return), 0);
  const totalCurrentValue = data.reduce((acc, i) => acc + Number(i.current_value), 0);
  const totalNetMonthly = data.reduce((acc, i) => acc + Number(i.estimated_monthly_return), 0);
  const totalGrossMonthly = data.reduce((acc, i) => acc + Number(i.gross_monthly_return), 0);
  const totalFeeMonthly = data.reduce((acc, i) => acc + Number(i.monthly_fee_deduction), 0);

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setAssetType('bond');
    setPrincipal('');
    setYieldPct('6.0');
    setTaxFeePct('10');
    setAdminFeeMonthly('0');
    setStartDate(new Date().toISOString().slice(0, 10));
    setMaturityDate('');
    setNotes('');
    setOpen(true);
  };

  const openEditModal = (inv: FixedInvestment) => {
    setEditing(inv);
    setName(inv.name);
    setAssetType(inv.asset_type);
    setPrincipal(String(Math.round(Number(inv.principal_amount))));
    setYieldPct(String(Number(inv.annual_yield_percent)));
    setTaxFeePct(String(Number(inv.tax_fee_percent ?? 0)));
    setAdminFeeMonthly(String(Math.round(Number(inv.admin_fee_monthly ?? 0))));
    setStartDate(inv.start_date);
    setMaturityDate(inv.maturity_date ?? '');
    setNotes(inv.notes ?? '');
    setOpen(true);
  };

  const handleAssetTypeChange = (nextType: 'bond' | 'deposit' | 'gold' | 'mutual_fund') => {
    setAssetType(nextType);
    if (!editing) {
      setTaxFeePct(DEFAULT_TAX_BY_TYPE[nextType]);
    }
  };

  // Live net yield preview inside form
  const numPrincipal = Number(principal) || 0;
  const numYield = Number(yieldPct) || 0;
  const numTaxPct = Math.min(100, Math.max(0, Number(taxFeePct) || 0));
  const numAdminMonthly = Math.max(0, Number(adminFeeMonthly) || 0);
  const previewGrossAnnual = numPrincipal * (numYield / 100);
  const previewGrossMonthly = previewGrossAnnual / 12;
  const previewTaxAnnual = previewGrossAnnual * (numTaxPct / 100);
  const previewNetAnnual = Math.max(0, previewGrossAnnual - previewTaxAnnual - numAdminMonthly * 12);
  const previewNetMonthly = previewNetAnnual / 12;
  const previewFeeMonthly = Math.max(0, previewGrossMonthly - previewNetMonthly);
  const previewNetYieldPct = numPrincipal > 0 ? (previewNetAnnual / numPrincipal) * 100 : 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (numPrincipal <= 0) return;
    const payload = {
      name: name.trim(),
      asset_type: assetType,
      principal_amount: numPrincipal,
      annual_yield_percent: numYield,
      tax_fee_percent: numTaxPct,
      admin_fee_monthly: numAdminMonthly,
      start_date: startDate,
      maturity_date: maturityDate || null,
      notes: notes.trim() || null,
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
              Total Nilai Obligasi &amp; Aset Tetap (Modal + Return Bersih)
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
            return (
              <div
                key={inv.id}
                className="rounded-2xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-semibold text-sm truncate">{inv.name}</p>
                      <span className="rounded-md bg-[#F7F7F5] dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#2F2F2F] px-2 py-0.5 text-[10px] font-semibold text-[#5C5C57] dark:text-[#9B9B97]">
                        {ASSET_LABELS[inv.asset_type] ?? inv.asset_type.toUpperCase()}
                      </span>
                    </div>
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
                    <p className="mt-0.5 text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                      Mulai {formatDateID(inv.start_date)} ({inv.days_held} hari)
                      {inv.maturity_date ? ` • Jatuh tempo ${formatDateID(inv.maturity_date)}` : ''}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Nilai Saat Ini</p>
                    <p className="font-bold text-sm tabular-nums">
                      <PrivacyBlur>{formatIDR(inv.current_value)}</PrivacyBlur>
                    </p>
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      <PrivacyBlur>+{formatIDR(inv.accrued_net_return)}</PrivacyBlur>
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2 text-xs">
                  <div>
                    <p className="text-[10px] text-[#5C5C57] dark:text-[#9B9B97]">Modal Pokok</p>
                    <p className="font-semibold tabular-nums">
                      <PrivacyBlur>{formatIDR(inv.principal_amount)}</PrivacyBlur>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-[#5C5C57] dark:text-[#9B9B97]">
                      Return Bersih / Bln
                    </p>
                    <p className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      <PrivacyBlur>+{formatIDR(inv.estimated_monthly_return)}</PrivacyBlur>
                    </p>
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
        title={editing ? 'Edit Aset Pendapatan Tetap' : 'Tambah Aset Pendapatan Tetap'}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
              Nama Instrumen
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="SBR013, FR0096, Deposito BCA, Emas Antam..."
              className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                Jenis Aset
              </label>
              <SelectField
                value={assetType}
                onChange={(e) =>
                  handleAssetTypeChange(
                    e.target.value as 'bond' | 'deposit' | 'gold' | 'mutual_fund',
                  )
                }
              >
                <option value="bond">Obligasi / SBN (default pajak 10%)</option>
                <option value="deposit">Deposito (default pajak 20%)</option>
                <option value="gold">Emas</option>
                <option value="mutual_fund">Reksadana</option>
              </SelectField>
            </div>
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
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                Kupon / Yield Bruto (%/thn)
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
                Potongan Pajak/Admin (%)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={taxFeePct}
                onChange={(e) => setTaxFeePct(e.target.value)}
                placeholder="10"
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
