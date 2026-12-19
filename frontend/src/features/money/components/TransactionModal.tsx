import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  MapPin,
  PieChart,
  Plus,
  Receipt,
  Repeat,
  Target,
  Trash2,
  Users,
} from 'lucide-react';
import { CurrencyInput, SelectField, ToggleSwitch } from '@/components/FormControls';
import { Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { parseDigitalReceiptNote, type DigitalReceiptData } from '@/features/money/digitalReceipt';
import {
  useContributeGoal,
  useCreateDebt,
  useCreateSubscription,
  useDebts,
  usePayDebt,
  usePaySubscription,
  useSavingGoals,
  useSubscriptions,
} from '@/features/money/hooks/useMoneyAdvanced';
import {
  useBudgets,
  useCategories,
  useCreateCategory,
  useCreateTransaction,
  useDeleteCategory,
  useUpsertBudget,
  useWallets,
} from '@/features/money/hooks/useMoneyCore';
import { currentMonthYear, formatDateID, formatIDR } from '@/lib/formatters';

type IntegratedFlowMode =
  | 'expense'
  | 'income'
  | 'transfer'
  | 'debt'
  | 'subscription'
  | 'goal';

const CATEGORY_COLORS = [
  '#2563EB',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
];

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  defaultNote?: string;
  defaultAmount?: string;
  defaultDate?: string;
  defaultCategoryHint?: string | null;
  defaultReceiptUrl?: string | null;
  defaultDigitalReceipt?: DigitalReceiptData | null;
}

export function TransactionModal({
  open,
  onClose,
  defaultNote = '',
  defaultAmount = '',
  defaultDate = '',
  defaultCategoryHint = null,
  defaultReceiptUrl = null,
  defaultDigitalReceipt = null,
}: TransactionModalProps) {
  const { data: walletsData } = useWallets();
  const [flow, setFlow] = useState<IntegratedFlowMode>('expense');

  const categoryType = flow === 'income' ? 'income' : 'expense';
  const { data: categories } = useCategories(
    flow === 'expense' || flow === 'income' ? categoryType : undefined,
  );
  const currentMonth = currentMonthYear();
  const { data: budgets } = useBudgets(currentMonth);
  const { data: debts } = useDebts();
  const { data: subsData } = useSubscriptions();
  const { data: goals } = useSavingGoals();

  const createTx = useCreateTransaction();
  const createCategory = useCreateCategory();
  const deleteCategory = useDeleteCategory();
  const upsertBudget = useUpsertBudget();
  const payDebt = usePayDebt();
  const createDebt = useCreateDebt();
  const paySub = usePaySubscription();
  const createSub = useCreateSubscription();
  const contributeGoal = useContributeGoal();

  const [amount, setAmount] = useState('');
  const [adminFee, setAdminFee] = useState('0');
  const [walletId, setWalletId] = useState<string>('');
  const [targetWalletId, setTargetWalletId] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [txDate, setTxDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [isSalary, setIsSalary] = useState(false);
  const [note, setNote] = useState('');
  const [locationName, setLocationName] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Inline custom category creator
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState(CATEGORY_COLORS[0]);

  // Inline budget setup while recording expense
  const [setBudgetInline, setSetBudgetInline] = useState(false);
  const [inlineBudgetLimit, setInlineBudgetLimit] = useState('');

  // Income -> optional auto-allocate to Saving Goal
  const [allocateToGoalId, setAllocateToGoalId] = useState('');
  const [allocateGoalAmount, setAllocateGoalAmount] = useState('');

  // Debt sub-flow
  const [debtAction, setDebtAction] = useState<'pay_existing' | 'create_new'>('pay_existing');
  const [selectedDebtId, setSelectedDebtId] = useState('');
  const [newDebtType, setNewDebtType] = useState<'payable' | 'receivable'>('payable');
  const [newDebtPerson, setNewDebtPerson] = useState('');
  const [newDebtDueDate, setNewDebtDueDate] = useState('');
  const [recordWalletForNewDebt, setRecordWalletForNewDebt] = useState(true);

  // Subscription sub-flow
  const [subAction, setSubAction] = useState<'pay_existing' | 'create_new'>('pay_existing');
  const [selectedSubId, setSelectedSubId] = useState('');
  const [newSubName, setNewSubName] = useState('');
  const [newSubCycle, setNewSubCycle] = useState<'weekly' | 'monthly' | 'yearly'>('monthly');
  const [payNewSubNow, setPayNewSubNow] = useState(true);

  // Goal sub-flow
  const [selectedGoalId, setSelectedGoalId] = useState('');

  const [error, setError] = useState('');

  const wallets = walletsData?.items ?? [];
  const activeDebts = useMemo(
    () => (debts ?? []).filter((d) => d.status !== 'paid'),
    [debts],
  );
  const activeSubs = useMemo(
    () => (subsData?.items ?? []).filter((s) => s.is_active),
    [subsData],
  );
  const activeGoals = useMemo(
    () => (goals ?? []).filter((g) => g.status !== 'achieved'),
    [goals],
  );

  useEffect(() => {
    if (!open) return;
    setError('');
    setFlow('expense');
    setAmount(defaultAmount || '');
    setNote(defaultNote || '');
    setTxDate(defaultDate || new Date().toISOString().slice(0, 10));
    setAdminFee('0');
    setSetBudgetInline(false);
    setInlineBudgetLimit('');
    setShowNewCat(false);
    setAllocateToGoalId('');
    setAllocateGoalAmount('');
    if (wallets.length > 0 && !walletId) {
      setWalletId(String(wallets[0].id));
    }
  }, [open, defaultAmount, defaultNote, defaultDate]);

  useEffect(() => {
    if (open && wallets.length > 0 && !walletId) {
      setWalletId(String(wallets[0].id));
    }
  }, [open, wallets, walletId]);

  useEffect(() => {
    if (!open || !defaultCategoryHint || !categories?.length) return;
    const hintLower = defaultCategoryHint.toLowerCase();
    const matched = categories.find(
      (c) =>
        c.name.toLowerCase() === hintLower ||
        c.name.toLowerCase().includes(hintLower) ||
        hintLower.includes(c.name.toLowerCase()),
    );
    if (matched) {
      setCategoryId(String(matched.id));
    }
  }, [open, defaultCategoryHint, categories]);

  const parsedReceipt = useMemo(() => {
    if (defaultDigitalReceipt) {
      return {
        displayNote: parseDigitalReceiptNote(note).displayNote,
        receipt: defaultDigitalReceipt,
      };
    }
    return parseDigitalReceiptNote(note);
  }, [defaultDigitalReceipt, note]);

  const selectedBudget = useMemo(() => {
    if (flow !== 'expense' || !categoryId) return null;
    return (budgets ?? []).find((b) => String(b.category_id) === categoryId) ?? null;
  }, [flow, categoryId, budgets]);

  const handleCreateCustomCategory = async () => {
    if (!newCatName.trim()) return;
    setError('');
    try {
      const created = await createCategory.mutateAsync({
        name: newCatName.trim(),
        type: categoryType,
        color: newCatColor,
      });
      setCategoryId(String(created.id));
      setNewCatName('');
      setShowNewCat(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah kategori');
    }
  };

  const handleDeleteSelectedCategory = async () => {
    if (!categoryId) return;
    try {
      await deleteCategory.mutateAsync(Number(categoryId));
      setCategoryId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus kategori');
    }
  };

  const handleCaptureLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        if (!locationName) {
          setLocationName(`${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`);
        }
      },
      () => {
        setError('Gagal mengambil lokasi GPS');
      },
    );
  };

  const isSubmitting =
    createTx.isPending ||
    payDebt.isPending ||
    createDebt.isPending ||
    paySub.isPending ||
    createSub.isPending ||
    contributeGoal.isPending ||
    upsertBudget.isPending;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      setError('Nominal Rupiah harus lebih dari 0');
      return;
    }
    if (!walletId && !(flow === 'debt' && debtAction === 'create_new' && !recordWalletForNewDebt)) {
      setError('Pilih dompet terlebih dahulu');
      return;
    }

    try {
      const isoTxDate = txDate
        ? new Date(`${txDate}T${new Date().toTimeString().slice(0, 8)}`).toISOString()
        : undefined;

      if (flow === 'expense' || flow === 'income' || flow === 'transfer') {
        if (flow === 'transfer' && (!targetWalletId || targetWalletId === walletId)) {
          setError('Pilih dompet tujuan yang berbeda');
          return;
        }

        if (
          flow === 'expense' &&
          setBudgetInline &&
          categoryId &&
          Number(inlineBudgetLimit) > 0
        ) {
          const budgetMonth = txDate ? txDate.slice(0, 7) : currentMonth;
          await upsertBudget.mutateAsync({
            category_id: Number(categoryId),
            month_year: budgetMonth,
            limit_amount: Number(inlineBudgetLimit),
          });
        }

        await createTx.mutateAsync({
          type: flow,
          amount: numAmount,
          admin_fee: flow === 'income' ? 0 : Number(adminFee) || 0,
          wallet_id: Number(walletId),
          target_wallet_id: flow === 'transfer' ? Number(targetWalletId) : null,
          category_id: flow !== 'transfer' && categoryId ? Number(categoryId) : null,
          is_recurring_salary: flow === 'income' ? isSalary : false,
          transaction_date: isoTxDate,
          note: note || null,
          location_name: locationName || null,
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
          receipt_image_url: defaultReceiptUrl,
        });

        if (
          flow === 'income' &&
          allocateToGoalId &&
          Number(allocateGoalAmount) > 0
        ) {
          await contributeGoal.mutateAsync({
            id: Number(allocateToGoalId),
            amount: Number(allocateGoalAmount),
            wallet_id: Number(walletId),
          });
        }
      } else if (flow === 'debt') {
        if (debtAction === 'pay_existing') {
          if (!selectedDebtId) {
            setError('Pilih catatan utang/piutang yang ingin dibayar');
            return;
          }
          await payDebt.mutateAsync({
            id: Number(selectedDebtId),
            amount: numAmount,
            wallet_id: Number(walletId),
            note: note || undefined,
          });
        } else {
          if (!newDebtPerson.trim()) {
            setError('Masukkan nama orang terlebih dahulu');
            return;
          }
          await createDebt.mutateAsync({
            type: newDebtType,
            person_name: newDebtPerson.trim(),
            amount: numAmount,
            due_date: newDebtDueDate || null,
            note: note || null,
          });
          if (recordWalletForNewDebt && walletId) {
            // Pinjam uang (payable) -> uang masuk ke dompet; Meminjamkan uang (receivable) -> uang keluar dari dompet
            await createTx.mutateAsync({
              type: newDebtType === 'payable' ? 'income' : 'expense',
              amount: numAmount,
              wallet_id: Number(walletId),
              transaction_date: isoTxDate,
              note:
                note ||
                (newDebtType === 'payable'
                  ? `Terima Pinjaman (Utang): ${newDebtPerson.trim()}`
                  : `Pinjamkan Dana (Piutang): ${newDebtPerson.trim()}`),
            });
          }
        }
      } else if (flow === 'subscription') {
        if (subAction === 'pay_existing') {
          if (!selectedSubId) {
            setError('Pilih layanan langganan yang ingin dibayar');
            return;
          }
          await paySub.mutateAsync({
            id: Number(selectedSubId),
            wallet_id: Number(walletId),
            amount: numAmount,
            note: note || undefined,
            advance_billing_date: true,
          });
        } else {
          if (!newSubName.trim()) {
            setError('Masukkan nama layanan langganan');
            return;
          }
          const createdSub = await createSub.mutateAsync({
            name: newSubName.trim(),
            amount: numAmount,
            billing_cycle: newSubCycle,
            next_billing_date: txDate || new Date().toISOString().slice(0, 10),
            wallet_id: Number(walletId),
          });
          if (payNewSubNow) {
            await paySub.mutateAsync({
              id: createdSub.id,
              wallet_id: Number(walletId),
              amount: numAmount,
              note: note || `Bayar Langganan: ${createdSub.name}`,
              advance_billing_date: true,
            });
          }
        }
      } else if (flow === 'goal') {
        if (!selectedGoalId) {
          setError('Pilih target tabungan terlebih dahulu');
          return;
        }
        await contributeGoal.mutateAsync({
          id: Number(selectedGoalId),
          amount: numAmount,
          wallet_id: Number(walletId),
        });
      }

      setAmount('');
      setAdminFee('0');
      setNote('');
      setLocationName('');
      setCoords(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi');
    }
  };

  const FLOW_TABS: Array<{ id: IntegratedFlowMode; label: string; icon?: typeof Receipt }> = [
    { id: 'expense', label: 'Pengeluaran' },
    { id: 'income', label: 'Pemasukan' },
    { id: 'debt', label: 'Utang / Piutang', icon: Users },
    { id: 'subscription', label: 'Bayar Langganan', icon: Repeat },
    { id: 'goal', label: 'Setor Goal', icon: Target },
    { id: 'transfer', label: 'Transfer' },
  ];

  const projectedBudgetSpent = selectedBudget
    ? Number(selectedBudget.spent_amount) + (Number(amount) || 0) + (Number(adminFee) || 0)
    : 0;
  const projectedBudgetRemaining = selectedBudget
    ? Number(selectedBudget.limit_amount) - projectedBudgetSpent
    : 0;

  return (
    <Modal open={open} onClose={onClose} title="Catat Transaksi Terintegrasi" maxWidthClass="md:max-w-xl">
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label className="block text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1.5">
            Pilih Jenis Transaksi / Alokasi
          </label>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F7F7F5] dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#2F2F2F] p-1.5">
            {FLOW_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setFlow(t.id);
                  setError('');
                  if (t.id === 'debt' && activeDebts.length === 0) {
                    setDebtAction('create_new');
                  } else if (t.id === 'debt' && activeDebts.length > 0 && !selectedDebtId) {
                    const first = activeDebts[0];
                    setSelectedDebtId(String(first.id));
                    setAmount(String(Math.max(0, Math.round(Number(first.amount) - Number(first.paid_amount)))));
                  }
                  if (t.id === 'subscription') {
                    if (activeSubs.length === 0) {
                      setSubAction('create_new');
                    } else if (!selectedSubId) {
                      const firstSub = activeSubs[0];
                      setSelectedSubId(String(firstSub.id));
                      setAmount(String(Math.round(Number(firstSub.amount))));
                      if (firstSub.wallet_id) setWalletId(String(firstSub.wallet_id));
                    }
                  }
                  if (t.id === 'goal' && activeGoals.length > 0 && !selectedGoalId) {
                    setSelectedGoalId(String(activeGoals[0].id));
                  }
                }}
                className={`min-h-[36px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                  flow === t.id
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Special Target Picker for Debt */}
        {flow === 'debt' && (
          <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 space-y-3">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setDebtAction('pay_existing')}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  debtAction === 'pay_existing'
                    ? 'bg-[#FFFFFF] dark:bg-[#252525] text-[#2563EB] dark:text-[#60A5FA] shadow-xs'
                    : 'text-[#5C5C57] dark:text-[#9B9B97]'
                }`}
              >
                Bayar / Lunasi ({activeDebts.length})
              </button>
              <button
                type="button"
                onClick={() => setDebtAction('create_new')}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  debtAction === 'create_new'
                    ? 'bg-[#FFFFFF] dark:bg-[#252525] text-[#2563EB] dark:text-[#60A5FA] shadow-xs'
                    : 'text-[#5C5C57] dark:text-[#9B9B97]'
                }`}
              >
                + Utang/Piutang Baru
              </button>
            </div>

            {debtAction === 'pay_existing' ? (
              activeDebts.length === 0 ? (
                <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                  Belum ada utang/piutang aktif. Pilih &ldquo;+ Utang/Piutang Baru&rdquo; di atas.
                </p>
              ) : (
                <SelectField
                  value={selectedDebtId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedDebtId(id);
                    const found = activeDebts.find((d) => String(d.id) === id);
                    if (found) {
                      const rem = Math.max(0, Math.round(Number(found.amount) - Number(found.paid_amount)));
                      setAmount(String(rem));
                    }
                  }}
                >
                  <option value="">Pilih Utang / Piutang...</option>
                  {activeDebts.map((d) => {
                    const rem = Math.max(0, Number(d.amount) - Number(d.paid_amount));
                    return (
                      <option key={d.id} value={d.id}>
                        {d.type === 'payable' ? '[Utang]' : '[Piutang]'} {d.person_name} — Sisa {formatIDR(rem)}
                      </option>
                    );
                  })}
                </SelectField>
              )
            ) : (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <SelectField
                    value={newDebtType}
                    onChange={(e) => setNewDebtType(e.target.value as 'payable' | 'receivable')}
                  >
                    <option value="payable">Utang Saya</option>
                    <option value="receivable">Piutang Teman</option>
                  </SelectField>
                  <input
                    type="text"
                    placeholder="Nama orang..."
                    value={newDebtPerson}
                    onChange={(e) => setNewDebtPerson(e.target.value)}
                    className="min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                  <div>
                    <label className="block text-[11px] text-[#5C5C57] dark:text-[#9B9B97] mb-0.5">
                      Jatuh Tempo ( tampil di Kalender )
                    </label>
                    <input
                      type="date"
                      value={newDebtDueDate}
                      onChange={(e) => setNewDebtDueDate(e.target.value)}
                      className="w-full min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="pt-3">
                    <ToggleSwitch
                      checked={recordWalletForNewDebt}
                      onChange={setRecordWalletForNewDebt}
                      label="Sesuaikan saldo dompet"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Special Target Picker for Subscription */}
        {flow === 'subscription' && (
          <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 space-y-3">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setSubAction('pay_existing')}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  subAction === 'pay_existing'
                    ? 'bg-[#FFFFFF] dark:bg-[#252525] text-[#2563EB] dark:text-[#60A5FA] shadow-xs'
                    : 'text-[#5C5C57] dark:text-[#9B9B97]'
                }`}
              >
                Bayar Langganan ({activeSubs.length})
              </button>
              <button
                type="button"
                onClick={() => setSubAction('create_new')}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  subAction === 'create_new'
                    ? 'bg-[#FFFFFF] dark:bg-[#252525] text-[#2563EB] dark:text-[#60A5FA] shadow-xs'
                    : 'text-[#5C5C57] dark:text-[#9B9B97]'
                }`}
              >
                + Langganan Baru
              </button>
            </div>

            {subAction === 'pay_existing' ? (
              activeSubs.length === 0 ? (
                <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                  Belum ada langganan terdaftar. Buat langsung lewat tombol &ldquo;+ Langganan Baru&rdquo;.
                </p>
              ) : (
                <SelectField
                  value={selectedSubId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedSubId(id);
                    const sub = activeSubs.find((s) => String(s.id) === id);
                    if (sub) {
                      setAmount(String(Math.round(Number(sub.amount))));
                      if (sub.wallet_id) setWalletId(String(sub.wallet_id));
                    }
                  }}
                >
                  <option value="">Pilih Langganan...</option>
                  {activeSubs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {formatIDR(s.amount)} (Tagih: {formatDateID(s.next_billing_date)})
                    </option>
                  ))}
                </SelectField>
              )
            ) : (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Nama (Spotify, Netflix...)"
                    value={newSubName}
                    onChange={(e) => setNewSubName(e.target.value)}
                    className="min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
                  />
                  <SelectField
                    value={newSubCycle}
                    onChange={(e) => setNewSubCycle(e.target.value as 'weekly' | 'monthly' | 'yearly')}
                  >
                    <option value="weekly">Mingguan</option>
                    <option value="monthly">Bulanan</option>
                    <option value="yearly">Tahunan</option>
                  </SelectField>
                </div>
                <ToggleSwitch
                  checked={payNewSubNow}
                  onChange={setPayNewSubNow}
                  label="Sekalian bayar tagihan pertama hari ini"
                />
              </div>
            )}
          </div>
        )}

        {/* Special Target Picker for Saving Goal */}
        {flow === 'goal' && (
          <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 space-y-2">
            <label className="block text-xs font-semibold">Pilih Target Tabungan (Goal Planner)</label>
            {activeGoals.length === 0 ? (
              <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                Belum ada target tabungan aktif. Buat target baru di tab Goals &amp; Planner.
              </p>
            ) : (
              <>
                <SelectField
                  value={selectedGoalId}
                  onChange={(e) => setSelectedGoalId(e.target.value)}
                >
                  <option value="">Pilih Goal...</option>
                  {activeGoals.map((g) => {
                    const rem = Math.max(0, Number(g.target_amount) - Number(g.current_amount));
                    return (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.progress_percent}% • Kurang {formatIDR(rem)})
                      </option>
                    );
                  })}
                </SelectField>
                {selectedGoalId && (() => {
                  const g = activeGoals.find((item) => String(item.id) === selectedGoalId);
                  if (!g) return null;
                  return (
                    <div className="pt-1 space-y-1">
                      <div className="h-2 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#2563EB]"
                          style={{ width: `${Math.min(100, g.progress_percent)}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] tabular-nums">
                        Terkumpul <PrivacyBlur>{formatIDR(g.current_amount)}</PrivacyBlur> dari{' '}
                        <PrivacyBlur>{formatIDR(g.target_amount)}</PrivacyBlur>
                      </p>
                    </div>
                  );
                })()}
              </>
            )}
          </div>
        )}

        {/* Attached Digital Receipt Preview */}
        {parsedReceipt.receipt && (
          <div className="rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.05] p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">
              <span className="inline-flex items-center gap-1.5">
                <Receipt className="h-3.5 w-3.5" />
                Struk Digital Terlampir: {parsedReceipt.receipt.merchant}
              </span>
              <span>{parsedReceipt.receipt.items.length} baris barang</span>
            </div>
            <div className="max-h-24 overflow-y-auto text-[11px] text-[#5C5C57] dark:text-[#9B9B97] space-y-0.5">
              {parsedReceipt.receipt.items.map((it, idx) => (
                <div key={idx} className="flex justify-between tabular-nums">
                  <span className="truncate pr-2">
                    {it.qty}x {it.name}
                  </span>
                  <span>{formatIDR(it.price)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Nominal Rupiah Input */}
        <div>
          <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
            Nominal (Rupiah)
          </label>
          <CurrencyInput
            size="lg"
            required
            value={amount}
            onValueChange={setAmount}
            placeholder="50.000"
            quickAmounts={[10_000, 25_000, 50_000, 100_000, 500_000]}
          />
        </div>

        {/* Wallet & Category / Target Wallet / Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
              {flow === 'transfer' ? 'Dari Dompet' : 'Dompet'}
            </label>
            <SelectField
              required={!(flow === 'debt' && debtAction === 'create_new' && !recordWalletForNewDebt)}
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
            >
              <option value="">Pilih Dompet</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({formatIDR(w.balance)})
                </option>
              ))}
            </SelectField>
          </div>

          {flow === 'transfer' ? (
            <div>
              <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                Ke Dompet
              </label>
              <SelectField
                required
                value={targetWalletId}
                onChange={(e) => setTargetWalletId(e.target.value)}
              >
                <option value="">Pilih Tujuan</option>
                {wallets
                  .filter((w) => String(w.id) !== walletId)
                  .map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
              </SelectField>
            </div>
          ) : flow === 'expense' || flow === 'income' ? (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                  Kategori
                </label>
                <div className="flex items-center gap-2">
                  {categoryId && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteSelectedCategory()}
                      title="Hapus kategori terpilih"
                      className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowNewCat((v) => !v)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                  >
                    <Plus className="h-3 w-3" />
                    Kategori Baru
                  </button>
                </div>
              </div>
              <SelectField value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Pilih Kategori</option>
                {(categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectField>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                Tanggal
              </label>
              <input
                type="date"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
              />
            </div>
          )}
        </div>

        {/* Inline Custom Category Creator */}
        {showNewCat && (flow === 'expense' || flow === 'income') && (
          <div className="rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.05] p-3 space-y-2.5">
            <p className="text-xs font-semibold">
              Tambah Kategori {flow === 'income' ? 'Pemasukan' : 'Pengeluaran'} Baru
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Nama kategori (mis. Skincare, Hobi, Freelance...)"
                className="flex-1 min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={!newCatName.trim() || createCategory.isPending}
                onClick={() => void handleCreateCustomCategory()}
                className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                Tambah
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] mr-1">Warna:</span>
              {CATEGORY_COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setNewCatColor(col)}
                  aria-label={`Pilih warna ${col}`}
                  className={`h-5 w-5 rounded-full transition-transform ${
                    newCatColor === col ? 'ring-2 ring-offset-2 ring-[#2563EB] scale-110' : ''
                  }`}
                  style={{ backgroundColor: col }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Integrated Live Budget Card for Expense */}
        {flow === 'expense' && categoryId && (
          <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 space-y-2">
            {selectedBudget ? (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <PieChart className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                    Budget {selectedBudget.category_name} ({currentMonth})
                  </span>
                  <span
                    className={`font-semibold tabular-nums ${
                      projectedBudgetRemaining < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {projectedBudgetRemaining >= 0
                      ? `Sisa ${formatIDR(projectedBudgetRemaining)}`
                      : `Lewat ${formatIDR(Math.abs(projectedBudgetRemaining))}`}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      projectedBudgetRemaining < 0
                        ? 'bg-rose-500'
                        : projectedBudgetSpent / Number(selectedBudget.limit_amount) >= 0.8
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((projectedBudgetSpent / Number(selectedBudget.limit_amount)) * 100),
                      )}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] tabular-nums">
                  Terpakai {formatIDR(projectedBudgetSpent)} dari batas {formatIDR(selectedBudget.limit_amount)}
                </p>
              </>
            ) : (
              <div className="space-y-2">
                <ToggleSwitch
                  checked={setBudgetInline}
                  onChange={setSetBudgetInline}
                  label="Sekalian atur batas Budget kategori ini"
                  description="Langsung aktif di Budget Bulanan tanpa pindah tab"
                />
                {setBudgetInline && (
                  <CurrencyInput
                    size="sm"
                    value={inlineBudgetLimit}
                    onValueChange={setInlineBudgetLimit}
                    placeholder="Batas budget bulanan (mis. 1.500.000)"
                  />
                )}
              </div>
            )}
          </div>
        )}

        {/* Date & Admin Fee row for standard flows */}
        {(flow === 'expense' || flow === 'income' || flow === 'transfer') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                Tanggal Transaksi
              </label>
              <input
                type="date"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
              />
            </div>

            {flow !== 'income' ? (
              <div>
                <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                  Biaya Admin (Opsional)
                </label>
                <CurrencyInput allowZero value={adminFee} onValueChange={setAdminFee} />
              </div>
            ) : (
              <div className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-1 flex items-center">
                <ToggleSwitch
                  checked={isSalary}
                  onChange={setIsSalary}
                  label="Gaji Rutin"
                />
              </div>
            )}
          </div>
        )}

        {/* Optional Auto-Allocate Income to Goal */}
        {flow === 'income' && activeGoals.length > 0 && (
          <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 space-y-2">
            <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
              Sisihkan Sebagian ke Goal Tabungan? (Opsional)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <SelectField
                value={allocateToGoalId}
                onChange={(e) => setAllocateToGoalId(e.target.value)}
              >
                <option value="">Tidak disisihkan</option>
                {activeGoals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.progress_percent}%)
                  </option>
                ))}
              </SelectField>
              {allocateToGoalId && (
                <CurrencyInput
                  size="md"
                  value={allocateGoalAmount}
                  onValueChange={setAllocateGoalAmount}
                  placeholder="Nominal tabungan"
                />
              )}
            </div>
          </div>
        )}

        {/* Note & Location */}
        {flow !== 'goal' && (
          <div>
            <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
              Catatan
            </label>
            <input
              type="text"
              value={parsedReceipt.receipt ? parsedReceipt.displayNote : note}
              onChange={(e) => {
                if (parsedReceipt.receipt) {
                  const markerIdx = note.indexOf('\n<!--STRUK_DIGITAL:');
                  const suffix = markerIdx !== -1 ? note.slice(markerIdx) : '';
                  setNote(`${e.target.value}${suffix}`);
                } else {
                  setNote(e.target.value);
                }
              }}
              placeholder="Kopi, makan siang, cicilan, dll..."
              className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>
        )}

        {(flow === 'expense' || flow === 'income') && (
          <div className="flex gap-2">
            <input
              type="text"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              placeholder="Lokasi (opsional)"
              className="flex-1 min-h-[40px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
            <button
              type="button"
              onClick={handleCaptureLocation}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-3 py-2 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/5"
            >
              <MapPin className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />
              GPS
            </button>
          </div>
        )}

        {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white disabled:opacity-50 transition-colors"
        >
          {isSubmitting
            ? 'Menyimpan...'
            : flow === 'debt'
              ? debtAction === 'pay_existing'
                ? 'Konfirmasi Pembayaran Utang/Piutang'
                : 'Simpan Utang/Piutang'
              : flow === 'subscription'
                ? 'Bayar Langganan Sekarang'
                : flow === 'goal'
                  ? 'Setor ke Target Tabungan'
                  : 'Simpan Transaksi'}
        </button>
      </form>
    </Modal>
  );
}
