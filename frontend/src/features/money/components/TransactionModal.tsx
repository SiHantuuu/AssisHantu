import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  MapPin,
  PieChart,
  Plus,
  Receipt,
  Trash2,
} from 'lucide-react';
import { CurrencyInput, SelectField, ToggleSwitch } from '@/components/FormControls';
import { ConfirmModal, Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { parseDigitalReceiptNote, type DigitalReceiptData } from '@/features/money/digitalReceipt';
import { parseQuickTransactionText } from '@/lib/quickTxParser';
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

type MainTxType = 'expense' | 'income' | 'transfer';
type ExpensePurpose = 'regular' | 'subscription' | 'debt' | 'goal';
type IncomePurpose = 'regular' | 'receivable';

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
  const [mainType, setMainType] = useState<MainTxType>('expense');
  const [expensePurpose, setExpensePurpose] = useState<ExpensePurpose>('regular');
  const [incomePurpose, setIncomePurpose] = useState<IncomePurpose>('regular');

  const categoryType = mainType === 'income' ? 'income' : 'expense';
  const { data: categories } = useCategories(mainType === 'transfer' ? undefined : categoryType);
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
  const [confirmDeleteCatOpen, setConfirmDeleteCatOpen] = useState(false);

  // Inline budget setup while recording regular expense
  const [setBudgetInline, setSetBudgetInline] = useState(false);
  const [inlineBudgetLimit, setInlineBudgetLimit] = useState('');

  // Income -> optional auto-allocate to Saving Goal
  const [allocateToGoalId, setAllocateToGoalId] = useState('');
  const [allocateGoalAmount, setAllocateGoalAmount] = useState('');

  // Linked targets
  const [selectedDebtId, setSelectedDebtId] = useState('');
  const [createNewDebtInline, setCreateNewDebtInline] = useState(false);
  const [newDebtPerson, setNewDebtPerson] = useState('');
  const [newDebtDueDate, setNewDebtDueDate] = useState('');

  const [selectedSubId, setSelectedSubId] = useState('');
  const [createNewSubInline, setCreateNewSubInline] = useState(false);
  const [newSubName, setNewSubName] = useState('');
  const [newSubCycle, setNewSubCycle] = useState<'weekly' | 'monthly' | 'yearly'>('monthly');

  const [selectedGoalId, setSelectedGoalId] = useState('');
  const [quickText, setQuickText] = useState('');
  const [quickFeedback, setQuickFeedback] = useState('');
  const [error, setError] = useState('');

  const wallets = walletsData?.items ?? [];
  const activePayables = useMemo(
    () => (debts ?? []).filter((d) => d.status !== 'paid' && d.type === 'payable'),
    [debts],
  );
  const activeReceivables = useMemo(
    () => (debts ?? []).filter((d) => d.status !== 'paid' && d.type === 'receivable'),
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
    setMainType('expense');
    setExpensePurpose('regular');
    setIncomePurpose('regular');
    setAmount(defaultAmount || '');
    setNote(defaultNote || '');
    setTxDate(defaultDate || new Date().toISOString().slice(0, 10));
    setAdminFee('0');
    setSetBudgetInline(false);
    setInlineBudgetLimit('');
    setShowNewCat(false);
    setAllocateToGoalId('');
    setAllocateGoalAmount('');
    setCreateNewDebtInline(false);
    setCreateNewSubInline(false);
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
    if (mainType !== 'expense' || expensePurpose !== 'regular' || !categoryId) return null;
    return (budgets ?? []).find((b) => String(b.category_id) === categoryId) ?? null;
  }, [mainType, expensePurpose, categoryId, budgets]);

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

  const applyQuickText = () => {
    setQuickFeedback('');
    const parsed = parseQuickTransactionText(quickText, wallets, categories ?? []);
    if (!parsed) {
      setQuickFeedback('Contoh: "kopi 25rb gopay" atau "gaji 8jt bca kemarin"');
      return;
    }
    setMainType(parsed.type);
    if (parsed.type === 'expense') setExpensePurpose('regular');
    else setIncomePurpose('regular');
    setAmount(parsed.amount);
    setNote(parsed.note);
    setTxDate(parsed.date);
    if (parsed.walletId) setWalletId(parsed.walletId);
    if (parsed.categoryId) setCategoryId(parsed.categoryId);
    setQuickFeedback(
      `Terisi: ${parsed.type === 'income' ? 'Pemasukan' : 'Pengeluaran'} ${formatIDR(parsed.amount)} (${parsed.note})`,
    );
    setQuickText('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      setError('Nominal Rupiah harus lebih dari 0');
      return;
    }
    if (!walletId) {
      setError('Pilih dompet terlebih dahulu');
      return;
    }

    try {
      const isoTxDate = txDate
        ? new Date(`${txDate}T${new Date().toTimeString().slice(0, 8)}`).toISOString()
        : undefined;

      // 1. EXPENSE FLOW
      if (mainType === 'expense') {
        if (expensePurpose === 'subscription') {
          if (createNewSubInline || activeSubs.length === 0) {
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
            await paySub.mutateAsync({
              id: createdSub.id,
              wallet_id: Number(walletId),
              amount: numAmount,
              note: note || `Bayar Langganan: ${createdSub.name}`,
              advance_billing_date: true,
            });
          } else {
            if (!selectedSubId) {
              setError('Pilih langganan yang ingin dibayar');
              return;
            }
            await paySub.mutateAsync({
              id: Number(selectedSubId),
              wallet_id: Number(walletId),
              amount: numAmount,
              note: note || undefined,
              advance_billing_date: true,
            });
          }
        } else if (expensePurpose === 'debt') {
          if (createNewDebtInline || activePayables.length === 0) {
            if (!newDebtPerson.trim()) {
              setError('Masukkan nama penerima / pihak piutang');
              return;
            }
            // Pengeluaran untuk meminjamkan dana -> catat piutang + potong dompet
            await createDebt.mutateAsync({
              type: 'receivable',
              person_name: newDebtPerson.trim(),
              amount: numAmount,
              due_date: newDebtDueDate || null,
              note: note || null,
            });
            await createTx.mutateAsync({
              type: 'expense',
              amount: numAmount,
              wallet_id: Number(walletId),
              transaction_date: isoTxDate,
              note: note || `Pinjamkan Dana (Piutang): ${newDebtPerson.trim()}`,
            });
          } else {
            if (!selectedDebtId) {
              setError('Pilih utang yang ingin dibayar');
              return;
            }
            await payDebt.mutateAsync({
              id: Number(selectedDebtId),
              amount: numAmount,
              wallet_id: Number(walletId),
              note: note || undefined,
            });
          }
        } else if (expensePurpose === 'goal') {
          if (!selectedGoalId) {
            setError('Pilih target tabungan terlebih dahulu');
            return;
          }
          await contributeGoal.mutateAsync({
            id: Number(selectedGoalId),
            amount: numAmount,
            wallet_id: Number(walletId),
          });
        } else {
          // Regular expense + optional inline budget
          if (setBudgetInline && categoryId && Number(inlineBudgetLimit) > 0) {
            const budgetMonth = txDate ? txDate.slice(0, 7) : currentMonth;
            await upsertBudget.mutateAsync({
              category_id: Number(categoryId),
              month_year: budgetMonth,
              limit_amount: Number(inlineBudgetLimit),
            });
          }
          await createTx.mutateAsync({
            type: 'expense',
            amount: numAmount,
            admin_fee: Number(adminFee) || 0,
            wallet_id: Number(walletId),
            category_id: categoryId ? Number(categoryId) : null,
            transaction_date: isoTxDate,
            note: note || null,
            location_name: locationName || null,
            latitude: coords?.lat ?? null,
            longitude: coords?.lng ?? null,
            receipt_image_url: defaultReceiptUrl,
          });
        }
      }
      // 2. INCOME FLOW
      else if (mainType === 'income') {
        if (incomePurpose === 'receivable') {
          if (!selectedDebtId) {
            setError('Pilih piutang yang dibayarkan');
            return;
          }
          await payDebt.mutateAsync({
            id: Number(selectedDebtId),
            amount: numAmount,
            wallet_id: Number(walletId),
            note: note || undefined,
          });
        } else {
          await createTx.mutateAsync({
            type: 'income',
            amount: numAmount,
            admin_fee: 0,
            wallet_id: Number(walletId),
            category_id: categoryId ? Number(categoryId) : null,
            is_recurring_salary: isSalary,
            transaction_date: isoTxDate,
            note: note || null,
            location_name: locationName || null,
            latitude: coords?.lat ?? null,
            longitude: coords?.lng ?? null,
            receipt_image_url: defaultReceiptUrl,
          });

          if (allocateToGoalId && Number(allocateGoalAmount) > 0) {
            await contributeGoal.mutateAsync({
              id: Number(allocateToGoalId),
              amount: Number(allocateGoalAmount),
              wallet_id: Number(walletId),
            });
          }
        }
      }
      // 3. TRANSFER FLOW
      else {
        if (!targetWalletId || targetWalletId === walletId) {
          setError('Pilih dompet tujuan yang berbeda');
          return;
        }
        await createTx.mutateAsync({
          type: 'transfer',
          amount: numAmount,
          admin_fee: Number(adminFee) || 0,
          wallet_id: Number(walletId),
          target_wallet_id: Number(targetWalletId),
          transaction_date: isoTxDate,
          note: note || null,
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

  const projectedBudgetSpent = selectedBudget
    ? Number(selectedBudget.spent_amount) + (Number(amount) || 0) + (Number(adminFee) || 0)
    : 0;
  const projectedBudgetRemaining = selectedBudget
    ? Number(selectedBudget.limit_amount) - projectedBudgetSpent
    : 0;

  const isRegularExpense = mainType === 'expense' && expensePurpose === 'regular';
  const isRegularIncome = mainType === 'income' && incomePurpose === 'regular';

  return (
    <>
    <Modal open={open} onClose={onClose} title="Catat Transaksi" maxWidthClass="md:max-w-lg">
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {/* Quick Natural Language Input Bar */}
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={quickText}
              onChange={(e) => setQuickText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyQuickText();
                }
              }}
              placeholder='Ketik cepat: "kopi 25rb gopay"'
              className="w-full min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-1.5 text-xs focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
            <button
              type="button"
              onClick={applyQuickText}
              className="min-h-[38px] shrink-0 rounded-lg border border-[#2563EB]/40 dark:border-[#60A5FA]/40 bg-[#2563EB]/10 px-3 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#2563EB]/20 transition-colors"
            >
              Isi
            </button>
          </div>
          {quickFeedback && (
            <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">{quickFeedback}</p>
          )}
        </div>

        {/* Clean 3-Tab Main Switcher */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F7F7F5] dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#2F2F2F] p-1">
          {(
            [
              { id: 'expense', label: 'Pengeluaran' },
              { id: 'income', label: 'Pemasukan' },
              { id: 'transfer', label: 'Transfer' },
            ] as Array<{ id: MainTxType; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setMainType(t.id);
                setCategoryId('');
                setError('');
              }}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                mainType === t.id
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Sub-purpose inside Pengeluaran */}
        {mainType === 'expense' && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">
              Arah Pengeluaran
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'regular', label: 'Biasa / Budget' },
                  { id: 'subscription', label: 'Langganan' },
                  { id: 'debt', label: 'Bayar Utang' },
                  { id: 'goal', label: 'Setor Goal' },
                ] as Array<{ id: ExpensePurpose; label: string }>
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setExpensePurpose(p.id);
                    setError('');
                    if (p.id === 'subscription') {
                      if (activeSubs.length > 0 && !selectedSubId) {
                        const first = activeSubs[0];
                        setSelectedSubId(String(first.id));
                        setAmount(String(Math.round(Number(first.amount))));
                        if (first.wallet_id) setWalletId(String(first.wallet_id));
                      }
                      setCreateNewSubInline(activeSubs.length === 0);
                    }
                    if (p.id === 'debt') {
                      if (activePayables.length > 0) {
                        const first = activePayables[0];
                        setSelectedDebtId(String(first.id));
                        setAmount(
                          String(
                            Math.max(0, Math.round(Number(first.amount) - Number(first.paid_amount))),
                          ),
                        );
                        setCreateNewDebtInline(false);
                      } else {
                        setCreateNewDebtInline(true);
                      }
                    }
                    if (p.id === 'goal' && activeGoals.length > 0 && !selectedGoalId) {
                      setSelectedGoalId(String(activeGoals[0].id));
                    }
                  }}
                  className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    expensePurpose === p.id
                      ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                      : 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] text-[#5C5C57] dark:text-[#9B9B97]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Sub-purpose inside Pemasukan */}
        {mainType === 'income' && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">
              Jenis Pemasukan
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'regular', label: 'Pemasukan Biasa' },
                  { id: 'receivable', label: `Terima Piutang (${activeReceivables.length})` },
                ] as Array<{ id: IncomePurpose; label: string }>
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setIncomePurpose(p.id);
                    setError('');
                    if (p.id === 'receivable' && activeReceivables.length > 0) {
                      const first = activeReceivables[0];
                      setSelectedDebtId(String(first.id));
                      setAmount(
                        String(
                          Math.max(0, Math.round(Number(first.amount) - Number(first.paid_amount))),
                        ),
                      );
                    }
                  }}
                  className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    incomePurpose === p.id
                      ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                      : 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] text-[#5C5C57] dark:text-[#9B9B97]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Linked Target Panel: Subscription */}
        {mainType === 'expense' && expensePurpose === 'subscription' && (
          <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Pilih Layanan Langganan</span>
              {activeSubs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCreateNewSubInline((v) => !v)}
                  className="text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                >
                  {createNewSubInline ? 'Pilih dari Daftar' : '+ Langganan Baru'}
                </button>
              )}
            </div>
            {!createNewSubInline && activeSubs.length > 0 ? (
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
                    {s.name} ({formatIDR(s.amount)}, tagih {formatDateID(s.next_billing_date)})
                  </option>
                ))}
              </SelectField>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Nama (Spotify, Netflix...)"
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  className="min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-3 py-2 text-sm"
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
            )}
          </div>
        )}

        {/* Linked Target Panel: Expense -> Pay Debt / Lend */}
        {mainType === 'expense' && expensePurpose === 'debt' && (
          <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">
                {createNewDebtInline ? 'Pinjamkan Dana (Catat Piutang)' : 'Bayar Utang Aktif'}
              </span>
              {activePayables.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCreateNewDebtInline((v) => !v)}
                  className="text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                >
                  {createNewDebtInline ? 'Bayar Utang Terdaftar' : '+ Pinjamkan ke Teman'}
                </button>
              )}
            </div>
            {!createNewDebtInline && activePayables.length > 0 ? (
              <SelectField
                value={selectedDebtId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedDebtId(id);
                  const found = activePayables.find((d) => String(d.id) === id);
                  if (found) {
                    setAmount(
                      String(
                        Math.max(0, Math.round(Number(found.amount) - Number(found.paid_amount))),
                      ),
                    );
                  }
                }}
              >
                <option value="">Pilih Utang...</option>
                {activePayables.map((d) => {
                  const rem = Math.max(0, Number(d.amount) - Number(d.paid_amount));
                  return (
                    <option key={d.id} value={d.id}>
                      {d.person_name} (Sisa {formatIDR(rem)})
                    </option>
                  );
                })}
              </SelectField>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Nama teman penerima..."
                  value={newDebtPerson}
                  onChange={(e) => setNewDebtPerson(e.target.value)}
                  className="min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-3 py-2 text-sm"
                />
                <input
                  type="date"
                  value={newDebtDueDate}
                  onChange={(e) => setNewDebtDueDate(e.target.value)}
                  aria-label="Jatuh tempo"
                  className="min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-3 py-2 text-sm"
                />
              </div>
            )}
          </div>
        )}

        {/* Linked Target Panel: Expense -> Saving Goal */}
        {mainType === 'expense' && expensePurpose === 'goal' && (
          <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 space-y-2">
            <label className="block text-xs font-semibold">Setor ke Target Tabungan (Goal)</label>
            {activeGoals.length === 0 ? (
              <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                Belum ada target tabungan aktif. Buat target di tab Goals &amp; Planner.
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
                        {g.name} ({g.progress_percent}%, kurang {formatIDR(rem)})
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

        {/* Linked Target Panel: Income -> Receivable */}
        {mainType === 'income' && incomePurpose === 'receivable' && (
          <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 space-y-2">
            <label className="block text-xs font-semibold">Pilih Piutang yang Dibayarkan</label>
            {activeReceivables.length === 0 ? (
              <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                Tidak ada piutang aktif saat ini.
              </p>
            ) : (
              <SelectField
                value={selectedDebtId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedDebtId(id);
                  const found = activeReceivables.find((d) => String(d.id) === id);
                  if (found) {
                    setAmount(
                      String(
                        Math.max(0, Math.round(Number(found.amount) - Number(found.paid_amount))),
                      ),
                    );
                  }
                }}
              >
                <option value="">Pilih Piutang...</option>
                {activeReceivables.map((d) => {
                  const rem = Math.max(0, Number(d.amount) - Number(d.paid_amount));
                  return (
                    <option key={d.id} value={d.id}>
                      {d.person_name} (Sisa {formatIDR(rem)})
                    </option>
                  );
                })}
              </SelectField>
            )}
          </div>
        )}

        {/* Attached Digital Receipt Preview */}
        {parsedReceipt.receipt && (
          <div className="rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.05] p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">
              <span className="inline-flex items-center gap-1.5">
                <Receipt className="h-3.5 w-3.5" />
                Struk Digital: {parsedReceipt.receipt.merchant}
              </span>
              <span>{parsedReceipt.receipt.items.length} item</span>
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
              {mainType === 'transfer' ? 'Dari Dompet' : 'Dompet'}
            </label>
            <SelectField required value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              <option value="">Pilih Dompet</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({formatIDR(w.balance)})
                </option>
              ))}
            </SelectField>
          </div>

          {mainType === 'transfer' ? (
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
          ) : isRegularExpense || isRegularIncome ? (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                  Kategori
                </label>
                <div className="flex items-center gap-2">
                  {categoryId && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCatOpen(true)}
                      aria-label="Hapus kategori terpilih"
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
        {showNewCat && (isRegularExpense || isRegularIncome) && (
          <div className="rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.05] p-3 space-y-2.5">
            <p className="text-xs font-semibold">
              Tambah Kategori {mainType === 'income' ? 'Pemasukan' : 'Pengeluaran'} Baru
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Nama kategori baru..."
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

        {/* Live Budget Card for Regular Expense */}
        {isRegularExpense && categoryId && (
          <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 space-y-2">
            {selectedBudget ? (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <PieChart className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                    Budget {selectedBudget.category_name}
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
                  label="Sekalian pasang batas Budget kategori ini"
                />
                {setBudgetInline && (
                  <CurrencyInput
                    size="sm"
                    value={inlineBudgetLimit}
                    onValueChange={setInlineBudgetLimit}
                    placeholder="Batas bulanan (mis. 1.500.000)"
                  />
                )}
              </div>
            )}
          </div>
        )}

        {/* Date & Admin Fee row */}
        {(isRegularExpense || isRegularIncome || mainType === 'transfer') && (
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

            {mainType !== 'income' ? (
              <div>
                <label className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                  Biaya Admin (Opsional)
                </label>
                <CurrencyInput allowZero value={adminFee} onValueChange={setAdminFee} />
              </div>
            ) : (
              <div className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-1 flex items-center">
                <ToggleSwitch checked={isSalary} onChange={setIsSalary} label="Gaji Rutin" />
              </div>
            )}
          </div>
        )}

        {/* Optional Auto-Allocate Income to Goal */}
        {isRegularIncome && activeGoals.length > 0 && (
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

        {/* Note */}
        {!(mainType === 'expense' && expensePurpose === 'goal') && (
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

        {(isRegularExpense || isRegularIncome) && (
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
            : mainType === 'expense' && expensePurpose === 'subscription'
              ? 'Bayar Langganan'
              : mainType === 'expense' && expensePurpose === 'goal'
                ? 'Setor ke Target Goal'
                : mainType === 'expense' && expensePurpose === 'debt'
                  ? createNewDebtInline
                    ? 'Simpan Piutang & Potong Dompet'
                    : 'Bayar Utang'
                  : mainType === 'income' && incomePurpose === 'receivable'
                    ? 'Terima Pelunasan Piutang'
                    : 'Simpan Transaksi'}
        </button>
      </form>
    </Modal>

    <ConfirmModal
      open={confirmDeleteCatOpen}
      onClose={() => setConfirmDeleteCatOpen(false)}
      title="Hapus Kategori"
      message={(() => {
        const found = (categories ?? []).find((c) => String(c.id) === categoryId);
        return found
          ? `Yakin ingin menghapus kategori "${found.name}"?`
          : 'Yakin ingin menghapus kategori terpilih?';
      })()}
      loading={deleteCategory.isPending}
      onConfirm={async () => {
        await handleDeleteSelectedCategory();
        setConfirmDeleteCatOpen(false);
      }}
    />
    </>
  );
}
