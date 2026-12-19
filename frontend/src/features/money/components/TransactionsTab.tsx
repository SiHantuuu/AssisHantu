import { useEffect, useState } from 'react';
import { ArrowLeftRight, ArrowDownLeft, ArrowUpRight, Plus, Receipt, Search, Trash2 } from 'lucide-react';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import {
  useCategories,
  useDeleteTransaction,
  useTransactions,
  useWallets,
} from '@/features/money/hooks/useMoneyCore';
import { currentMonthYear, formatDateTimeID, formatIDR } from '@/lib/formatters';

interface TransactionsTabProps {
  onOpenNewTx: () => void;
  initialWalletId?: number;
}

export function TransactionsTab({ onOpenNewTx, initialWalletId }: TransactionsTabProps) {
  const [month, setMonth] = useState(currentMonthYear());
  const [typeFilter, setTypeFilter] = useState('');
  const [walletFilter, setWalletFilter] = useState<string>(
    initialWalletId ? String(initialWalletId) : '',
  );
  const [search, setSearch] = useState('');

  useEffect(() => {
    setWalletFilter(initialWalletId ? String(initialWalletId) : '');
  }, [initialWalletId]);

  const { data, isLoading, isError, refetch } = useTransactions({
    month: month || undefined,
    type: typeFilter || undefined,
    wallet_id: walletFilter ? Number(walletFilter) : undefined,
    search: search || undefined,
  });
  const { data: walletsData } = useWallets();
  const { data: categories } = useCategories();
  const deleteTx = useDeleteTransaction();

  const walletMap = new Map((walletsData?.items ?? []).map((w) => [w.id, w.name]));
  const catMap = new Map((categories ?? []).map((c) => [c.id, c.name]));

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#5C5C57] dark:text-[#9B9B97]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari catatan / lokasi..."
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-9 pr-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>
          <button
            type="button"
            onClick={onOpenNewTx}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-sm font-medium text-white shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Catat
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 md:flex md:items-center">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-full md:w-auto rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-2 text-xs sm:text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          <select
            value={walletFilter}
            onChange={(e) => setWalletFilter(e.target.value)}
            className="w-full md:w-auto rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-2 text-xs sm:text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          >
            <option value="">Semua Dompet</option>
            {(walletsData?.items ?? []).map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full md:w-auto rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-2 text-xs sm:text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          >
            <option value="">Semua Tipe</option>
            <option value="expense">Pengeluaran</option>
            <option value="income">Pemasukan</option>
            <option value="transfer">Transfer</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : isError || !data ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-6 w-6" />}
          title="Belum ada transaksi"
          description="Catat pemasukan, pengeluaran, atau transfer pada bulan ini."
          actionLabel="+ Catat Transaksi"
          onAction={onOpenNewTx}
        />
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-zinc-800 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          {data.items.map((tx) => {
            const isIncome = tx.type === 'income';
            const isTransfer = tx.type === 'transfer';
            const walletLabel = isTransfer
              ? `${walletMap.get(tx.wallet_id) ?? '-'} → ${walletMap.get(tx.target_wallet_id ?? 0) ?? '-'}`
              : walletMap.get(tx.wallet_id) ?? '-';

            return (
              <div key={tx.id} className="flex items-center justify-between gap-3 p-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`rounded-xl p-2 ${
                      isIncome
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                        : isTransfer
                        ? 'bg-indigo-500/10 text-indigo-500'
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
                    <p className="text-sm font-medium truncate">
                      {tx.note || (tx.category_id ? catMap.get(tx.category_id) : null) || tx.type}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                      {walletLabel} • {formatDateTimeID(tx.transaction_date)}
                      {tx.location_name ? ` • ${tx.location_name}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-sm font-semibold tabular-nums ${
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
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('Hapus transaksi ini? Saldo dompet akan disesuaikan otomatis.')) {
                        void deleteTx.mutateAsync(tx.id);
                      }
                    }}
                    aria-label="Hapus transaksi"
                    className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
