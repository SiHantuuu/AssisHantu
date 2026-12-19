import { useState, type FormEvent } from 'react';
import { Check, Copy, Pencil, PieChart as PieIcon, Plus, Trash2 } from 'lucide-react';
import { CurrencyInput, SelectField } from '@/components/FormControls';
import { ConfirmModal, Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import {
  useBudgets,
  useCategories,
  useCreateCategory,
  useDeleteBudget,
  useUpsertBudget,
} from '@/features/money/hooks/useMoneyCore';
import type { BudgetStatus } from '@/features/money/types';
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
  const createCategory = useCreateCategory();

  const [open, setOpen] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [limitAmount, setLimitAmount] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [copying, setCopying] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BudgetStatus | null>(null);

  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const openNewModal = () => {
    setIsEditing(false);
    setCategoryId('');
    setLimitAmount('');
    setShowNewCat(false);
    setOpen(true);
  };

  const openEditModal = (catId: number, currentLimit: string) => {
    setIsEditing(true);
    setCategoryId(String(catId));
    setLimitAmount(String(Math.round(Number(currentLimit))));
    setShowNewCat(false);
    setOpen(true);
  };

  const handleAddCustomCategory = async () => {
    if (!newCatName.trim()) return;
    const created = await createCategory.mutateAsync({
      name: newCatName.trim(),
      type: 'expense',
      color: '#2563EB',
    });
    setCategoryId(String(created.id));
    setNewCatName('');
    setShowNewCat(false);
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
          {prevBudgets && prevBudgets.length > 0 && (
            <button
              type="button"
              disabled={copying}
              onClick={() => void handleCopyPrevMonth()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <Copy className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
              {copying ? 'Menyalin...' : 'Salin Bulan Lalu'}
            </button>
          )}
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-sm font-medium text-white active:scale-95 transition-all"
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
                  ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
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
                      className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#2563EB] dark:hover:text-[#60A5FA] hover:bg-indigo-500/10 transition-colors"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(b)}
                      aria-label="Hapus budget"
                      className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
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
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                Kategori Pengeluaran
              </label>
              {!isEditing && (
                <button
                  type="button"
                  onClick={() => setShowNewCat((v) => !v)}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                >
                  <Plus className="h-3 w-3" />
                  Kategori Baru
                </button>
              )}
            </div>
            <SelectField
              required
              disabled={isEditing}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Pilih Kategori</option>
              {(expenseCategories ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectField>
          </div>

          {showNewCat && !isEditing && (
            <div className="flex items-center gap-2 rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.05] p-2.5">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Nama kategori pengeluaran baru..."
                className="flex-1 min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={!newCatName.trim() || createCategory.isPending}
                onClick={() => void handleAddCustomCategory()}
                className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                Tambah
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Batas Anggaran (Rupiah)
            </label>
            <CurrencyInput
              size="lg"
              required
              value={limitAmount}
              onValueChange={setLimitAmount}
              placeholder="1.500.000"
              quickAmounts={[250_000, 500_000, 1_000_000, 2_500_000]}
            />
          </div>

          <button
            type="submit"
            disabled={upsertBudget.isPending}
            className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {upsertBudget.isPending ? 'Menyimpan...' : 'Simpan Budget'}
          </button>
        </form>
      </Modal>

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Budget"
        message={
          deleteTarget
            ? `Hapus batas budget untuk kategori "${deleteTarget.category_name}" pada bulan ${month}?`
            : ''
        }
        loading={deleteBudget.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteBudget.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
