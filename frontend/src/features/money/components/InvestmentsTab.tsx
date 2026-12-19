import { useState, type FormEvent } from 'react';
import { Landmark, Plus, Trash2 } from 'lucide-react';
import { Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import {
  useCreateFixedInvestment,
  useDeleteFixedInvestment,
  useFixedInvestments,
} from '@/features/money/hooks/useMoneyAdvanced';
import { formatDateID, formatIDR } from '@/lib/formatters';

export function InvestmentsTab() {
  const { data, isLoading, isError, refetch } = useFixedInvestments();
  const createInv = useCreateFixedInvestment();
  const deleteInv = useDeleteFixedInvestment();

  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [assetType, setAssetType] = useState<'bond' | 'deposit' | 'gold' | 'mutual_fund'>('bond');
  const [principal, setPrincipal] = useState('');
  const [yieldPct, setYieldPct] = useState('6.0');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));

  if (isLoading) return <CardSkeleton />;
  if (isError || !data) return <ErrorState onRetry={() => void refetch()} />;

  const totalPrincipal = data.reduce((acc, i) => acc + Number(i.principal_amount), 0);
  const totalMonthly = data.reduce((acc, i) => acc + Number(i.estimated_monthly_return), 0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await createInv.mutateAsync({
      name,
      asset_type: assetType,
      principal_amount: Number(principal),
      annual_yield_percent: Number(yieldPct) || 0,
      start_date: startDate,
    });
    setName('');
    setPrincipal('');
    setOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-6">
          <div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">Total Modal Aset Tetap</p>
            <p className="text-xl font-bold tabular-nums">
              <PrivacyBlur>{formatIDR(totalPrincipal)}</PrivacyBlur>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">Estimasi Return / Bulan</p>
            <p className="text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              <PrivacyBlur>+{formatIDR(totalMonthly)}</PrivacyBlur>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-sm font-medium text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Tambah Aset
        </button>
      </div>

      {data.length === 0 ? (
        <EmptyState
          icon={<Landmark className="h-6 w-6" />}
          title="Belum ada aset pendapatan tetap"
          description="Catat SBN, obligasi, deposito, emas, atau reksadana Anda di sini."
          actionLabel="+ Tambah Aset"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.map((inv) => (
            <div
              key={inv.id}
              className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex items-center justify-between"
            >
              <div>
                <p className="font-semibold text-sm">{inv.name}</p>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  {inv.asset_type.toUpperCase()} • {inv.annual_yield_percent}%/thn • Mulai{' '}
                  {formatDateID(inv.start_date)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="font-bold text-sm tabular-nums">
                    <PrivacyBlur>{formatIDR(inv.principal_amount)}</PrivacyBlur>
                  </p>
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                    <PrivacyBlur>+{formatIDR(inv.estimated_monthly_return)}/bln</PrivacyBlur>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteInv.mutateAsync(inv.id)}
                  className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Tambah Aset Pendapatan Tetap">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="SBR013, Deposito BCA, Antam..."
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={assetType}
              onChange={(e) =>
                setAssetType(e.target.value as 'bond' | 'deposit' | 'gold' | 'mutual_fund')
              }
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            >
              <option value="bond">Obligasi / SBN</option>
              <option value="deposit">Deposito</option>
              <option value="gold">Emas</option>
              <option value="mutual_fund">Reksadana</option>
            </select>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              inputMode="numeric"
              min="1"
              required
              value={principal}
              onChange={(e) => setPrincipal(e.target.value)}
              placeholder="Modal (IDR)"
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
            <input
              type="number"
              step="0.01"
              min="0"
              value={yieldPct}
              onChange={(e) => setYieldPct(e.target.value)}
              placeholder="Return % / thn"
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            Simpan Aset
          </button>
        </form>
      </Modal>
    </div>
  );
}
