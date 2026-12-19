import { useMemo, useState, type FormEvent } from 'react';
import { Calculator, Dices, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import { CurrencyInput, SelectField } from '@/components/FormControls';
import { ConfirmModal, Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import {
  useContributeGoal,
  useCreateSavingGoal,
  useDeleteSavingGoal,
  useSavingGoals,
  useSmartPlan,
  useUpdateSavingGoal,
  type SavingGoal,
} from '@/features/money/hooks/useMoneyAdvanced';
import { useWallets } from '@/features/money/hooks/useMoneyCore';
import { formatDateID, formatIDR } from '@/lib/formatters';

type SavingCadence = 'daily' | 'weekly' | 'monthly' | 'custom' | 'random';

interface GoalPlanMeta {
  cadence: SavingCadence;
  customUnit?: 'day' | 'week' | 'month';
  customAmount?: number;
}

const PLAN_STORAGE_KEY = 'assisthantu_goal_plans_v1';

function loadGoalPlans(): Record<number, GoalPlanMeta> {
  try {
    const raw = localStorage.getItem(PLAN_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<number, GoalPlanMeta>) : {};
  } catch {
    return {};
  }
}

function saveGoalPlans(next: Record<number, GoalPlanMeta>) {
  try {
    localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function defaultSixMonthsLater(): string {
  const d = new Date();
  d.setMonth(d.getMonth() + 6);
  return d.toISOString().slice(0, 10);
}

function computeRequiredPerCadence(
  remaining: number,
  deadlineIso: string,
  cadence: SavingCadence,
  customMeta?: GoalPlanMeta,
): { amount: number; unitLabel: string } {
  if (remaining <= 0) return { amount: 0, unitLabel: '' };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(`${deadlineIso}T00:00:00`);
  const diffDays = Math.max(1, Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)));

  if (cadence === 'daily') {
    return { amount: Math.ceil(remaining / diffDays), unitLabel: 'hari' };
  }
  if (cadence === 'weekly') {
    const weeks = Math.max(1, Math.ceil(diffDays / 7));
    return { amount: Math.ceil(remaining / weeks), unitLabel: 'minggu' };
  }
  if (cadence === 'custom' && customMeta?.customAmount && customMeta.customAmount > 0) {
    const unitMap = { day: 'hari', week: 'minggu', month: 'bulan' } as const;
    return {
      amount: customMeta.customAmount,
      unitLabel: unitMap[customMeta.customUnit ?? 'month'],
    };
  }
  const months = Math.max(1, Math.ceil(diffDays / 30));
  return { amount: Math.ceil(remaining / months), unitLabel: 'bulan' };
}

function pickComfortableRandomDeposit(remaining: number): number {
  if (remaining <= 10_000) return Math.max(1_000, Math.round(remaining));
  const candidates = [
    10_000, 15_000, 20_000, 25_000, 35_000, 50_000, 75_000, 100_000, 150_000, 200_000, 250_000,
    500_000,
  ].filter((v) => v <= remaining);
  const pool =
    candidates.length > 3
      ? candidates.slice(0, Math.min(candidates.length, 8))
      : candidates.length > 0
        ? candidates
        : [Math.round(remaining)];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function GoalsPlannerTab() {
  const { data: goals, isLoading, isError, refetch } = useSavingGoals();
  const { data: walletsData } = useWallets();
  const createGoal = useCreateSavingGoal();
  const updateGoal = useUpdateSavingGoal();
  const deleteGoal = useDeleteSavingGoal();
  const contribute = useContributeGoal();
  const smartPlan = useSmartPlan();

  const [planMap, setPlanMap] = useState<Record<number, GoalPlanMeta>>(() => loadGoalPlans());

  const [open, setOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingGoal | null>(null);
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [cadence, setCadence] = useState<SavingCadence>('monthly');
  const [customUnit, setCustomUnit] = useState<'day' | 'week' | 'month'>('week');
  const [customAmount, setCustomAmount] = useState('');
  const [deadline, setDeadline] = useState(() => defaultSixMonthsLater());

  const [contribGoal, setContribGoal] = useState<SavingGoal | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribWalletId, setContribWalletId] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<SavingGoal | null>(null);

  const remainingInForm = Math.max(0, (Number(targetAmount) || 0) - (Number(currentAmount) || 0));

  // Auto-calculate estimated deadline when user picks 'custom' nominal saving
  const computedCustomDeadline = useMemo(() => {
    if (cadence !== 'custom' || remainingInForm <= 0 || Number(customAmount) <= 0) return null;
    const periods = Math.max(1, Math.ceil(remainingInForm / Number(customAmount)));
    const daysPerUnit = customUnit === 'day' ? 1 : customUnit === 'week' ? 7 : 30;
    const d = new Date();
    d.setDate(d.getDate() + periods * daysPerUnit);
    return {
      periods,
      isoDate: d.toISOString().slice(0, 10),
    };
  }, [cadence, remainingInForm, customAmount, customUnit]);

  if (isLoading) return <CardSkeleton />;
  if (isError || !goals) return <ErrorState onRetry={() => void refetch()} />;

  const wallets = walletsData?.items ?? [];

  const openCreateModal = () => {
    setEditingGoal(null);
    setName('');
    setTargetAmount('');
    setCurrentAmount('0');
    setCadence('monthly');
    setCustomUnit('week');
    setCustomAmount('');
    setDeadline(defaultSixMonthsLater());
    smartPlan.reset();
    setOpen(true);
  };

  const openEditModal = (goal: SavingGoal) => {
    const savedMeta = planMap[goal.id];
    setEditingGoal(goal);
    setName(goal.name);
    setTargetAmount(String(Math.round(Number(goal.target_amount))));
    setCurrentAmount(String(Math.round(Number(goal.current_amount))));
    setDeadline(goal.deadline);
    setCadence(savedMeta?.cadence ?? 'monthly');
    setCustomUnit(savedMeta?.customUnit ?? 'week');
    setCustomAmount(savedMeta?.customAmount ? String(savedMeta.customAmount) : '');
    smartPlan.reset();
    setOpen(true);
  };

  const effectiveDeadline =
    cadence === 'custom' && computedCustomDeadline
      ? computedCustomDeadline.isoDate
      : deadline || defaultSixMonthsLater();

  const handleAnalyze = () => {
    if (!targetAmount || !effectiveDeadline) return;
    void smartPlan.mutateAsync({
      target_amount: Number(targetAmount),
      current_amount: Number(currentAmount) || 0,
      deadline: effectiveDeadline,
    });
  };

  const handleSaveGoal = async (e: FormEvent) => {
    e.preventDefault();
    if (Number(targetAmount) <= 0) return;

    const meta: GoalPlanMeta = {
      cadence,
      customUnit: cadence === 'custom' ? customUnit : undefined,
      customAmount: cadence === 'custom' ? Number(customAmount) || undefined : undefined,
    };

    if (editingGoal) {
      const updated = await updateGoal.mutateAsync({
        id: editingGoal.id,
        name: name.trim(),
        target_amount: Number(targetAmount),
        current_amount: Number(currentAmount) || 0,
        deadline: effectiveDeadline,
      });
      const nextPlans = { ...planMap, [updated.id]: meta };
      setPlanMap(nextPlans);
      saveGoalPlans(nextPlans);
    } else {
      const created = await createGoal.mutateAsync({
        name: name.trim(),
        target_amount: Number(targetAmount),
        current_amount: Number(currentAmount) || 0,
        deadline: effectiveDeadline,
      });
      const nextPlans = { ...planMap, [created.id]: meta };
      setPlanMap(nextPlans);
      saveGoalPlans(nextPlans);
    }

    smartPlan.reset();
    setOpen(false);
  };

  const handleContribute = async (e: FormEvent) => {
    e.preventDefault();
    if (!contribGoal || Number(contribAmount) <= 0) return;
    await contribute.mutateAsync({
      id: contribGoal.id,
      amount: Number(contribAmount),
      wallet_id: contribWalletId ? Number(contribWalletId) : undefined,
    });
    setContribGoal(null);
    setContribAmount('');
  };

  const CADENCE_OPTIONS: Array<{ id: SavingCadence; label: string; sub: string }> = [
    { id: 'daily', label: 'Per Hari', sub: 'Cicil ringan tiap hari' },
    { id: 'weekly', label: 'Per Minggu', sub: 'Setor rutin mingguan' },
    { id: 'monthly', label: 'Per Bulan', sub: 'Ikut gajian bulanan' },
    { id: 'custom', label: 'Nominal Sendiri', sub: 'Hitung kapan tercapai' },
    { id: 'random', label: 'Random / Bebas', sub: 'Fleksibel suka-suka' },
  ];

  const liveFormPlan = computeRequiredPerCadence(remainingInForm, effectiveDeadline, cadence, {
    cadence,
    customUnit,
    customAmount: Number(customAmount) || 0,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
          Pilih target &amp; gaya menabung: harian, mingguan, bulanan, nominal bebas, atau acak.
        </p>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-sm font-medium text-white transition-colors"
        >
          <Plus className="h-4 w-4" />
          Buat Target Baru
        </button>
      </div>

      {goals.length === 0 ? (
        <EmptyState
          icon={<Target className="h-6 w-6" />}
          title="Belum ada Target Tabungan"
          description="Tentukan target dan pilih cara menabung yang paling nyaman (harian, mingguan, bulanan, atau random)."
          actionLabel="+ Buat Target Pertama"
          onAction={openCreateModal}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {goals.map((g) => {
            const meta = planMap[g.id] ?? { cadence: 'monthly' as SavingCadence };
            const rem = Math.max(0, Number(g.target_amount) - Number(g.current_amount));
            const req = computeRequiredPerCadence(rem, g.deadline, meta.cadence, meta);

            return (
              <div
                key={g.id}
                className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold truncate">{g.name}</p>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          g.status === 'achieved'
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                            : 'bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                        }`}
                      >
                        {g.status === 'achieved' ? 'TERCAPAI' : `${g.progress_percent}%`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                      {meta.cadence === 'random'
                        ? `Mode Fleksibel / Random • Target s/d ${formatDateID(g.deadline)}`
                        : `Target selesai: ${formatDateID(g.deadline)}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(g)}
                      aria-label="Edit target tabungan"
                      className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#2563EB] dark:hover:text-[#60A5FA] hover:bg-indigo-500/10 transition-colors"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(g)}
                      aria-label="Hapus target tabungan"
                      className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      g.status === 'achieved' ? 'bg-emerald-500' : 'bg-[#2563EB]'
                    }`}
                    style={{ width: `${Math.min(100, g.progress_percent)}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-slate-500 dark:text-zinc-400">
                    <PrivacyBlur>{formatIDR(g.current_amount)}</PrivacyBlur> /{' '}
                    <PrivacyBlur>{formatIDR(g.target_amount)}</PrivacyBlur>
                  </span>
                  {rem > 0 && (
                    <span className="font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                      Kurang <PrivacyBlur>{formatIDR(rem)}</PrivacyBlur>
                    </span>
                  )}
                </div>

                {g.status !== 'achieved' && rem > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                    {meta.cadence === 'random' ? (
                      <span className="text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                        Nabung santai nominal bebas / acak
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold tabular-nums text-[#2563EB] dark:text-[#60A5FA]">
                        Rencana: <PrivacyBlur>{formatIDR(req.amount)}</PrivacyBlur> / {req.unitLabel}
                      </span>
                    )}

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const picked = pickComfortableRandomDeposit(rem);
                          setContribGoal(g);
                          setContribAmount(String(picked));
                          setContribWalletId(wallets[0] ? String(wallets[0].id) : '');
                        }}
                        title="Pilihkan nominal acak"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] hover:border-[#2563EB] px-2.5 py-1 text-xs font-medium transition-colors"
                      >
                        <Dices className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                        Acak
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setContribGoal(g);
                          setContribAmount(
                            meta.cadence !== 'random' && req.amount > 0
                              ? String(Math.min(Math.round(rem), req.amount))
                              : '',
                          );
                          setContribWalletId(wallets[0] ? String(wallets[0].id) : '');
                        }}
                        className="rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1 text-xs font-semibold text-white transition-colors"
                      >
                        + Setor
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editingGoal ? 'Edit Target & Rencana Tabungan' : 'Buat Target & Rencana Tabungan'}
        maxWidthClass="md:max-w-xl"
      >
        <form onSubmit={(e) => void handleSaveGoal(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Apa Target Tabunganmu?
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Dana Darurat, Liburan Jepang, Beli Laptop..."
              className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
                Target Dana (Rupiah)
              </label>
              <CurrencyInput
                required
                value={targetAmount}
                onValueChange={setTargetAmount}
                placeholder="10.000.000"
                quickAmounts={[1_000_000, 5_000_000, 10_000_000]}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
                Tabungan Saat Ini (Opsional)
              </label>
              <CurrencyInput
                allowZero
                value={currentAmount}
                onValueChange={setCurrentAmount}
                placeholder="0"
              />
            </div>
          </div>

          {/* Interactive Cadence Question */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold">
              Mau Menabung dengan Cara Apa?
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CADENCE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCadence(opt.id)}
                  className={`rounded-xl border p-2.5 text-left transition-colors ${
                    cadence === opt.id
                      ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                      : 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] hover:border-[#D4D4D0] dark:hover:border-[#404040]'
                  }`}
                >
                  <p className="text-xs font-bold">{opt.label}</p>
                  <p className="text-[10px] text-[#5C5C57] dark:text-[#9B9B97] mt-0.5">{opt.sub}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Dynamic Inputs Based on Chosen Cadence */}
          {cadence === 'custom' ? (
            <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                    Sanggup Nabung Berapa?
                  </label>
                  <CurrencyInput
                    required
                    value={customAmount}
                    onValueChange={setCustomAmount}
                    placeholder="50.000"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                    Setiap Periode
                  </label>
                  <SelectField
                    value={customUnit}
                    onChange={(e) => setCustomUnit(e.target.value as 'day' | 'week' | 'month')}
                  >
                    <option value="day">Per Hari</option>
                    <option value="week">Per Minggu</option>
                    <option value="month">Per Bulan</option>
                  </SelectField>
                </div>
              </div>
              {computedCustomDeadline && (
                <p className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] tabular-nums">
                  Estimasi tercapai dalam <strong>{computedCustomDeadline.periods}x setoran</strong>{' '}
                  ({formatDateID(computedCustomDeadline.isoDate)}).
                </p>
              )}
            </div>
          ) : cadence === 'random' ? (
            <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3.5 space-y-2.5">
              <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                Mode fleksibel: kamu bebas setor kapan saja atau gunakan tombol{' '}
                <strong>Acak 🎲</strong> di kartu target untuk memilih nominal kejutan.
              </p>
              <div>
                <label className="block text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                  Target Perkiraan Selesai (Bisa diubah kapan saja)
                </label>
                <input
                  type="date"
                  required
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-3 py-1.5 text-sm"
                />
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3.5 space-y-2.5">
              <div>
                <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                  Kapan Target Ini Ingin Tercapai?
                </label>
                <input
                  type="date"
                  required
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-3 py-2 text-sm"
                />
              </div>
              {remainingInForm > 0 && liveFormPlan.amount > 0 && (
                <div className="flex items-center justify-between pt-1 text-xs">
                  <span className="text-[#5C5C57] dark:text-[#9B9B97]">
                    Rekomendasi setoran {cadence === 'daily' ? 'harian' : cadence === 'weekly' ? 'mingguan' : 'bulanan'}:
                  </span>
                  <span className="text-sm font-bold tabular-nums text-[#2563EB] dark:text-[#60A5FA]">
                    {formatIDR(liveFormPlan.amount)} / {liveFormPlan.unitLabel}
                  </span>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={!targetAmount || !effectiveDeadline || smartPlan.isPending}
            className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#2563EB]/40 dark:border-[#60A5FA]/40 bg-[#2563EB]/10 py-2 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] disabled:opacity-50"
          >
            <Calculator className="h-4 w-4" aria-hidden="true" />
            {smartPlan.isPending ? 'Menganalisis...' : 'Uji Kelayakan dengan Arus Kas Saya'}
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
                  {smartPlan.data.feasibility === 'feasible'
                    ? 'REALISTIS'
                    : smartPlan.data.feasibility === 'tight'
                      ? 'KETAT'
                      : 'PERLU PENYESUAIAN'}
                </span>
              </p>
              <p>{smartPlan.data.summary}</p>
              <p className="tabular-nums text-slate-500 dark:text-zinc-400">
                Kebutuhan/bln: {formatIDR(smartPlan.data.required_monthly)} • Surplus rata-rata:{' '}
                {formatIDR(smartPlan.data.estimated_monthly_surplus)}
              </p>
              {smartPlan.data.suggested_deadline && (
                <p className="text-[#2563EB] dark:text-[#60A5FA]">
                  Saran ideal: {formatIDR(smartPlan.data.recommended_monthly_saving)}/bln (selesai{' '}
                  {formatDateID(smartPlan.data.suggested_deadline)})
                </p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={createGoal.isPending || updateGoal.isPending}
            className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {createGoal.isPending || updateGoal.isPending
              ? 'Menyimpan...'
              : editingGoal
                ? 'Simpan Perubahan Target'
                : 'Simpan Target Tabungan'}
          </button>
        </form>
      </Modal>

      <Modal
        open={contribGoal !== null}
        onClose={() => setContribGoal(null)}
        title={contribGoal ? `Setor ke ${contribGoal.name}` : 'Setor Tabungan'}
      >
        <form onSubmit={(e) => void handleContribute(e)} className="space-y-4">
          {contribGoal && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                Sisa target:{' '}
                <strong>
                  {formatIDR(
                    Math.max(0, Number(contribGoal.target_amount) - Number(contribGoal.current_amount)),
                  )}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  const rem = Math.max(
                    0,
                    Number(contribGoal.target_amount) - Number(contribGoal.current_amount),
                  );
                  setContribAmount(String(pickComfortableRandomDeposit(rem)));
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
              >
                <Dices className="h-3.5 w-3.5" />
                Acak Nominal
              </button>
            </div>
          )}

          <CurrencyInput
            size="lg"
            required
            value={contribAmount}
            onValueChange={setContribAmount}
            quickAmounts={[20_000, 50_000, 100_000, 500_000]}
          />

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Sumber Dana
            </label>
            <SelectField
              value={contribWalletId}
              onChange={(e) => setContribWalletId(e.target.value)}
            >
              <option value="">Hanya catat progres (tanpa potong dompet)</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  Potong dari {w.name} ({formatIDR(w.balance)})
                </option>
              ))}
            </SelectField>
          </div>

          <button
            type="submit"
            disabled={contribute.isPending}
            className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {contribute.isPending ? 'Menyetor...' : 'Setor Sekarang'}
          </button>
        </form>
      </Modal>

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Target Tabungan"
        message={
          deleteTarget
            ? `Yakin ingin menghapus target tabungan "${deleteTarget.name}"?`
            : ''
        }
        loading={deleteGoal.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteGoal.mutateAsync(deleteTarget.id);
          const next = { ...planMap };
          delete next[deleteTarget.id];
          setPlanMap(next);
          saveGoalPlans(next);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
