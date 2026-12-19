import { useState, type FormEvent } from 'react';
import { Calculator, Plus, Target } from 'lucide-react';
import { Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import { useWallets } from '@/features/money/hooks/useMoneyCore';
import {
  useContributeGoal,
  useCreateSavingGoal,
  useSavingGoals,
  useSmartPlan,
} from '@/features/money/hooks/useMoneyAdvanced';
import { formatDateID, formatIDR } from '@/lib/formatters';

export function GoalsPlannerTab() {
  const { data: goals, isLoading, isError, refetch } = useSavingGoals();
  const { data: walletsData } = useWallets();
  const createGoal = useCreateSavingGoal();
  const contribute = useContributeGoal();
  const smartPlan = useSmartPlan();

  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [deadline, setDeadline] = useState('');

  const [contribGoalId, setContribGoalId] = useState<number | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribWalletId, setContribWalletId] = useState('');

  if (isLoading) return <CardSkeleton />;
  if (isError || !goals) return <ErrorState onRetry={() => void refetch()} />;

  const handleAnalyze = () => {
    if (!targetAmount || !deadline) return;
    void smartPlan.mutateAsync({
      target_amount: Number(targetAmount),
      current_amount: Number(currentAmount) || 0,
      deadline,
    });
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    await createGoal.mutateAsync({
      name,
      target_amount: Number(targetAmount),
      current_amount: Number(currentAmount) || 0,
      deadline,
    });
    setName('');
    setTargetAmount('');
    setCurrentAmount('0');
    setDeadline('');
    smartPlan.reset();
    setOpen(false);
  };

  const handleContribute = async (e: FormEvent) => {
    e.preventDefault();
    if (!contribGoalId) return;
    await contribute.mutateAsync({
      id: contribGoalId,
      amount: Number(contribAmount),
      wallet_id: contribWalletId ? Number(contribWalletId) : undefined,
    });
    setContribGoalId(null);
    setContribAmount('');
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-sm font-medium text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Target Tabungan
        </button>
      </div>

      {goals.length === 0 ? (
        <EmptyState
          icon={<Target className="h-6 w-6" />}
          title="Belum ada Saving Goal"
          description="Buat target tabungan dan uji kelayakannya dengan Smart Saving Planner."
          actionLabel="+ Buat Saving Goal"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {goals.map((g) => (
            <div
              key={g.id}
              className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-semibold">{g.name}</p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Deadline: {formatDateID(g.deadline)} • {g.status}
                  </p>
                </div>
                <span className="text-xs font-bold tabular-nums text-indigo-500">
                  {g.progress_percent}%
                </span>
              </div>

              <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-indigo-500 transition-all"
                  style={{ width: `${Math.min(100, g.progress_percent)}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="tabular-nums text-slate-500 dark:text-zinc-400">
                  <PrivacyBlur>{formatIDR(g.current_amount)}</PrivacyBlur> /{' '}
                  <PrivacyBlur>{formatIDR(g.target_amount)}</PrivacyBlur>
                </span>
                {g.status !== 'achieved' && (
                  <button
                    type="button"
                    onClick={() => setContribGoalId(g.id)}
                    className="rounded-lg bg-indigo-500/10 px-2.5 py-1 font-medium text-indigo-500 hover:bg-indigo-500/20 cursor-pointer"
                  >
                    + Setor
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Saving Goal & Smart Planner">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama target (Dana Darurat, Liburan...)"
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              inputMode="numeric"
              min="1"
              required
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              placeholder="Target (IDR)"
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
            <input
              type="date"
              required
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={!targetAmount || !deadline || smartPlan.isPending}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#2563EB]/40 dark:border-[#60A5FA]/40 bg-[#2563EB]/10 py-2 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]"
          >
            <Calculator className="h-4 w-4" aria-hidden="true" />
            {smartPlan.isPending ? 'Menganalisis...' : 'Analisis Kelayakan (Smart Planner)'}
          </button>

          {smartPlan.data && (
            <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3.5 text-xs space-y-1.5">
              <p className="font-semibold">
                Status:{' '}
                <span
                  className={
                    smartPlan.data.feasibility === 'feasible'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : smartPlan.data.feasibility === 'tight'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }
                >
                  {smartPlan.data.feasibility.toUpperCase()}
                </span>
              </p>
              <p>{smartPlan.data.summary}</p>
              <p className="tabular-nums text-slate-500 dark:text-zinc-400">
                Kebutuhan/bln: {formatIDR(smartPlan.data.required_monthly)} • Surplus rata-rata:{' '}
                {formatIDR(smartPlan.data.estimated_monthly_surplus)}
              </p>
              {smartPlan.data.suggested_deadline && (
                <p className="text-indigo-500">
                  Saran: {formatIDR(smartPlan.data.recommended_monthly_saving)}/bln (estimasi selesai{' '}
                  {formatDateID(smartPlan.data.suggested_deadline)})
                </p>
              )}
            </div>
          )}

          <button
            type="submit"
            className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            Simpan Saving Goal
          </button>
        </form>
      </Modal>

      <Modal open={contribGoalId !== null} onClose={() => setContribGoalId(null)} title="Setor Tabungan">
        <form onSubmit={(e) => void handleContribute(e)} className="space-y-4">
          <input
            type="number"
            inputMode="numeric"
            min="1"
            required
            value={contribAmount}
            onChange={(e) => setContribAmount(e.target.value)}
            placeholder="Nominal setoran (IDR)"
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          <select
            value={contribWalletId}
            onChange={(e) => setContribWalletId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          >
            <option value="">Hanya catat progres (tanpa potong dompet)</option>
            {(walletsData?.items ?? []).map((w) => (
              <option key={w.id} value={w.id}>
                Potong dari {w.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            Setor Sekarang
          </button>
        </form>
      </Modal>
    </div>
  );
}
