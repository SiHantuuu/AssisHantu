import { useState, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Camera,
  ChevronRight,
  Landmark,
  LayoutGrid,
  PieChart,
  Plus,
  Smartphone,
  Trash2,
  Wallet as WalletIcon,
} from 'lucide-react';
import { Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import {
  useBudgets,
  useCreateWallet,
  useDeleteWallet,
  useTransactions,
  useWallets,
} from '@/features/money/hooks/useMoneyCore';
import { currentMonthYear, formatDateID, formatIDR } from '@/lib/formatters';

export type MoneySubTab =
  | 'overview'
  | 'transactions'
  | 'budgets'
  | 'split'
  | 'subscriptions'
  | 'goals'
  | 'investments'
  | 'reports';

interface MoneyOverviewTabProps {
  onOpenNewTx: () => void;
  onOpenScan: () => void;
  onOpenMenu: () => void;
  onNavigateTab: (tab: MoneySubTab, walletId?: number) => void;
}

export function MoneyOverviewTab({
  onOpenNewTx,
  onOpenScan,
  onOpenMenu,
  onNavigateTab,
}: MoneyOverviewTabProps) {
  const [period, setPeriod] = useState<'monthly' | 'daily'>('monthly');
  const { data, isLoading, isError, refetch } = useWallets(period);
  const { data: budgets } = useBudgets(currentMonthYear());
  const { data: recentTx } = useTransactions({});
  const createWallet = useCreateWallet();
  const deleteWallet = useDeleteWallet();

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<'bank' | 'ewallet' | 'cash'>('bank');
  const [initialBalance, setInitialBalance] = useState('0');
  const [errMsg, setErrMsg] = useState('');

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (isError || !data) {
    return <ErrorState onRetry={() => void refetch()} />;
  }

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    try {
      await createWallet.mutateAsync({
        name,
        type,
        initial_balance: Number(initialBalance) || 0,
      });
      setName('');
      setInitialBalance('0');
      setAddOpen(false);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Gagal membuat dompet');
    }
  };

  const iconForType = (t: string) => {
    if (t === 'bank') return <Landmark className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />;
    if (t === 'ewallet') return <Smartphone className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />;
    return <WalletIcon className="h-4 w-4 text-amber-500" />;
  };

  const walletNameMap = new Map(data.items.map((w) => [w.id, w.name]));
  const latestFive = (recentTx?.items ?? []).slice(0, 5);

  // Compact monthly budget summary
  const budgetList = budgets ?? [];
  const totalBudgetLimit = budgetList.reduce((acc, b) => acc + Number(b.limit_amount), 0);
  const totalBudgetSpent = budgetList.reduce((acc, b) => acc + Number(b.spent_amount), 0);
  const budgetPct =
    totalBudgetLimit > 0 ? Math.round((totalBudgetSpent / totalBudgetLimit) * 100) : 0;
  const budgetRemaining = totalBudgetLimit - totalBudgetSpent;
  const budgetStatus =
    budgetPct > 100 ? 'overbudget' : budgetPct >= 80 ? 'warning' : 'safe';

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
              Total Saldo Likuid
            </p>
            <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">
              <PrivacyBlur>{formatIDR(data.total_balance)}</PrivacyBlur>
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenMenu}
            className="md:hidden inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] active:scale-95 transition-all cursor-pointer shrink-0"
          >
            <LayoutGrid className="h-4 w-4" />
            <span>Menu</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
            Ringkasan Arus Kas
          </span>
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-zinc-950 p-0.5 border border-slate-200 dark:border-zinc-800">
            {(['monthly', 'daily'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                  period === p
                    ? 'bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-500 dark:text-zinc-400'
                }`}
              >
                {p === 'monthly' ? 'Bulanan' : 'Harian'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigateTab('transactions')}
            className="rounded-xl bg-emerald-500/10 p-3 text-left active:scale-[0.98] transition-transform cursor-pointer"
          >
            <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              {period === 'monthly' ? 'Pemasukan Bulan Ini' : 'Pemasukan Hari Ini'}
            </p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400 truncate">
              <PrivacyBlur>+{formatIDR(data.total_monthly_income)}</PrivacyBlur>
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('transactions')}
            className="rounded-xl bg-rose-500/10 p-3 text-left active:scale-[0.98] transition-transform cursor-pointer"
          >
            <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
              {period === 'monthly' ? 'Pengeluaran Bulan Ini' : 'Pengeluaran Hari Ini'}
            </p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-rose-600 dark:text-rose-400 truncate">
              <PrivacyBlur>-{formatIDR(data.total_monthly_expense)}</PrivacyBlur>
            </p>
          </button>
        </div>

          <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onOpenNewTx}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Transaksi</span>
          </button>
          <button
            type="button"
            onClick={onOpenScan}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800/60 px-3 py-2.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-zinc-800 active:scale-95 transition-all cursor-pointer"
          >
            <Camera className="h-4 w-4 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
            <span>Scan Struk</span>
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 px-3 py-2.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-zinc-800 active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Dompet</span>
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onNavigateTab('budgets')}
        className="w-full text-left rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5 hover:border-indigo-500/40 active:scale-[0.99] transition-all cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PieChart className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />
            <span className="text-xs font-semibold">Budget Bulan Ini</span>
          </div>
          {budgetList.length > 0 ? (
            <span
              className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                budgetStatus === 'overbudget'
                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  : budgetStatus === 'warning'
                  ? 'bg-amber-500/10 text-amber-500'
                  : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {budgetRemaining >= 0 ? 'Sisa ' : 'Lewat '}
              <PrivacyBlur>{formatIDR(Math.abs(budgetRemaining))}</PrivacyBlur>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] dark:text-[#60A5FA]">
              Atur Budget <ChevronRight className="h-3.5 w-3.5" />
            </span>
          )}
        </div>

        {budgetList.length > 0 && (
          <>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  budgetStatus === 'overbudget'
                    ? 'bg-rose-500'
                    : budgetStatus === 'warning'
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, budgetPct)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
              <span>
                {budgetList.length} kategori • Terpakai{' '}
                <PrivacyBlur>{formatIDR(totalBudgetSpent)}</PrivacyBlur>
              </span>
              <span>
                Batas <PrivacyBlur>{formatIDR(totalBudgetLimit)}</PrivacyBlur> ({budgetPct}%)
              </span>
            </div>
          </>
        )}
      </button>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-700 dark:text-zinc-300">Dompet Saya</h2>
          <span className="text-[11px] text-slate-500 dark:text-zinc-400">
            {period === 'monthly' ? 'Arus kas bulan ini' : 'Arus kas hari ini'} • Ketuk untuk detail
          </span>
        </div>
        {data.items.length === 0 ? (
          <EmptyState
            icon={<WalletIcon className="h-6 w-6" />}
            title="Belum ada dompet"
            description="Tambahkan rekening bank, e-wallet, atau tunai pertama Anda."
            actionLabel="+ Tambah Dompet Pertama"
            onAction={() => setAddOpen(true)}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.items.map((w) => (
              <div
                key={w.id}
                className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 space-y-3 hover:border-[#D4D4D0] dark:hover:border-[#404040] transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('transactions', w.id)}
                    className="flex-1 flex items-center gap-2.5 min-w-0 text-left"
                  >
                    <div className="rounded-lg bg-[#F7F7F5] dark:bg-[#191919] p-2 shrink-0">
                      {iconForType(w.type)}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate">{w.name}</p>
                      <p className="text-[11px] uppercase text-[#5C5C57] dark:text-[#9B9B97]">
                        {w.type}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`Hapus dompet ${w.name}?`)) {
                        void deleteWallet.mutateAsync(w.id).catch((err: unknown) => {
                          alert(err instanceof Error ? err.message : 'Gagal menghapus');
                        });
                      }
                    }}
                    aria-label={`Hapus dompet ${w.name}`}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-black/5 dark:hover:bg-white/5 shrink-0"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <p className="text-xl font-bold tabular-nums truncate">
                  <PrivacyBlur>{formatIDR(w.balance)}</PrivacyBlur>
                </p>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-zinc-800 text-[11px] tabular-nums">
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                    +<PrivacyBlur>{formatIDR(w.monthly_income)}</PrivacyBlur>
                  </span>
                  <span className="text-rose-600 dark:text-rose-400 font-medium">
                    -<PrivacyBlur>{formatIDR(w.monthly_expense)}</PrivacyBlur>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {latestFive.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700 dark:text-zinc-300">
              Transaksi Terakhir
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('transactions')}
              className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
            >
              Lihat Semua →
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-zinc-800 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            {latestFive.map((tx) => {
              const isIncome = tx.type === 'income';
              const isTransfer = tx.type === 'transfer';
              const wName = walletNameMap.get(tx.wallet_id) ?? 'Dompet';
              return (
                <div key={tx.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`rounded-xl p-2 ${
                        isIncome
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                          : isTransfer
                          ? 'bg-indigo-500/10 text-[#2563EB] dark:text-[#60A5FA]'
                          : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isIncome ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : isTransfer ? (
                        <ArrowLeftRight className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{tx.note || tx.type}</p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                        {wName} • {formatDateID(tx.transaction_date)}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold tabular-nums shrink-0 ${
                      isIncome
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : isTransfer
                        ? 'text-slate-700 dark:text-zinc-200'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    <PrivacyBlur>
                      {isIncome ? '+' : isTransfer ? '' : '-'}
                      {formatIDR(tx.amount)}
                    </PrivacyBlur>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Tambah Dompet">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Nama Dompet
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="BCA, GoPay, Tunai..."
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA] focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Tipe
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as 'bank' | 'ewallet' | 'cash')}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA] focus:border-indigo-500"
            >
              <option value="bank">Bank</option>
              <option value="ewallet">E-Wallet</option>
              <option value="cash">Tunai (Cash)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Saldo Awal (IDR)
            </label>
            <input
              type="number"
              inputMode="numeric"
              min="0"
              value={initialBalance}
              onChange={(e) => setInitialBalance(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA] focus:border-indigo-500"
            />
          </div>

          {errMsg && <p className="text-xs text-rose-600 dark:text-rose-400">{errMsg}</p>}

          <button
            type="submit"
            disabled={createWallet.isPending}
            className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            {createWallet.isPending ? 'Menyimpan...' : 'Simpan Dompet'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
