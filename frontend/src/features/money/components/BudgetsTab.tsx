import { useState, type FormEvent } from 'react';
import { Copy, Pencil, PieChart as PieIcon, Plus, Trash2 } from 'lucide-react';
import { Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import {
  useBudgets,
  useCategories,
  useDeleteBudget,
  useUpsertBudget,
} from '@/features/money/hooks/useMoneyCore';
import { currentMonthYear, formatIDR } from '@/lib/formatters';

function getPreviousMonth(monthYear: string): string {
  const [y, m] = monthYear.split('-').map(Number);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

export function BudgetsTab() {
  const [month, setMonth] = useState(currentMonthYear());
  const prevMonth = getPreviousMonth(month);

  const { data, isLoading, isError, refetch } = useBudgets(month);
  const { data: prevBudgets } = useBudgets(prevMonth);
  const { data: expenseCategories } = useCategories('expense');
  const upsertBudget = useUpsertBudget();
  const deleteBudget = useDeleteBudget();

  const [open, setOpen] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [limitAmount, setLimitAmount] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [copying, setCopying] = useState(false);

  const openNewModal = () => {
    setIsEditing(false);
    setCategoryId('');
    setLimitAmount('');
    setOpen(true);
  };

  const openEditModal = (catId: number, currentLimit: string) => {
    setIsEditing(true);
    setCategoryId(String(catId));
    setLimitAmount(String(Number(currentLimit)));
    setOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!categoryId || Number(limitAmount) <= 0) return;
    await upsertBudget.mutateAsync({
      category_id: Number(categoryId),
      month_year: month,
      limit_amount: Number(limitAmount),
    });
    setOpen(false);
    setLimitAmount('');
  };

  const handleCopyPrevMonth = async () => {
    if (!prevBudgets || prevBudgets.length === 0) return;
    setCopying(true);
    try {
      for (const b of prevBudgets) {
        await upsertBudget.mutateAsync({
          category_id: b.category_id,
          month_year: month,
          limit_amount: Number(b.limit_amount),
        });
      }
    } finally {
      setCopying(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
        />
        <div className="flex items-center gap-2">
          {data && data.length === 0 && prevBudgets && prevBudgets.length > 0 && (
            <button
              type="button"
              disabled={copying}
              onClick={() => void handleCopyPrevMonth()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
              {copying ? 'Menyalin...' : 'Salin Bulan Lalu'}
            </button>
          )}
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-sm font-medium text-white active:scale-95 transition-transform cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Atur Budget
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : isError || !data ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : data.length === 0 ? (
        <EmptyState
          icon={<PieIcon className="h-6 w-6" />}
          title="Belum ada budget bulan ini"
          description="Tetapkan batas pengeluaran per kategori atau salin dari bulan sebelumnya."
          actionLabel="+ Atur Budget Pertama"
          onAction={openNewModal}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.map((b) => {
            const barColor =
              b.status === 'overbudget'
                ? 'bg-rose-500'
                : b.status === 'warning'
                ? 'bg-amber-500'
                : 'bg-emerald-500';
            const badgeClass =
              b.status === 'overbudget'
                ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                : b.status === 'warning'
                ? 'bg-amber-500/10 text-amber-500'
                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400';

            return (
              <div
                key={b.id}
                className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold truncate">{b.category_name}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`rounded-lg px-2 py-0.5 text-xs font-semibold tabular-nums ${badgeClass}`}
                    >
                      {b.percent}%
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditModal(b.category_id, b.limit_amount)}
                      aria-label="Ubah budget"
                      className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#2563EB] dark:text-[#60A5FA] hover:bg-indigo-500/10 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Hapus budget ${b.category_name}?`)) {
                          void deleteBudget.mutateAsync(b.id);
                        }
                      }}
                      aria-label="Hapus budget"
                      className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barColor}`}
                    style={{ width: `${Math.min(100, b.percent)}%` }}
                  />
                </div>

                <div className="flex justify-between text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                  <span>
                    Terpakai: <PrivacyBlur>{formatIDR(b.spent_amount)}</PrivacyBlur>
                  </span>
                  <span>
                    Batas: <PrivacyBlur>{formatIDR(b.limit_amount)}</PrivacyBlur>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={isEditing ? 'Ubah Batas Budget' : 'Atur Budget Kategori'}
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Kategori Pengeluaran
            </label>
            <select
              required
              disabled={isEditing}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA] disabled:opacity-60"
            >
              <option value="">Pilih Kategori</option>
              {(expenseCategories ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Batas Anggaran (IDR)
            </label>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              required
              value={limitAmount}
              onChange={(e) => setLimitAmount(e.target.value)}
              placeholder="1500000"
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>
          <button
            type="submit"
            disabled={upsertBudget.isPending}
            className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            {upsertBudget.isPending ? 'Menyimpan...' : 'Simpan Budget'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
