import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Eye, Plus, Receipt, Trash2, Users } from 'lucide-react';
import { CurrencyInput, SelectField } from '@/components/FormControls';
import { ConfirmModal, Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import type { SplitBillPrefillData } from '@/features/money/components/ReceiptScanModal';
import {
  useCreateDebt,
  useCreateSplitBill,
  useDebts,
  useDeleteDebt,
  useDeleteSplitBill,
  usePayDebt,
  useSplitBills,
  type DebtItem,
  type SplitBill,
} from '@/features/money/hooks/useMoneyAdvanced';
import { useWallets } from '@/features/money/hooks/useMoneyCore';
import { formatDateID, formatIDR } from '@/lib/formatters';

interface SplitDebtsTabProps {
  prefillData?: SplitBillPrefillData | null;
  onConsumePrefill?: () => void;
}

export function SplitDebtsTab({ prefillData, onConsumePrefill }: SplitDebtsTabProps) {
  const {
    data: bills,
    isLoading: billsLoading,
    isError: billsErr,
    refetch: refetchBills,
  } = useSplitBills();
  const { data: debts, isLoading: debtsLoading } = useDebts();
  const { data: walletsData } = useWallets();
  const createSplit = useCreateSplitBill();
  const deleteSplit = useDeleteSplitBill();
  const createDebt = useCreateDebt();
  const payDebt = usePayDebt();
  const deleteDebt = useDeleteDebt();

  const [splitOpen, setSplitOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [billDate, setBillDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [taxFee, setTaxFee] = useState('0');
  const [paidWalletId, setPaidWalletId] = useState('');
  const [items, setItems] = useState([{ item_name: '', price: '', assigned_to: 'Me' }]);
  const [viewingBill, setViewingBill] = useState<SplitBill | null>(null);
  const [deleteBillTarget, setDeleteBillTarget] = useState<SplitBill | null>(null);

  const [debtOpen, setDebtOpen] = useState(false);
  const [debtType, setDebtType] = useState<'receivable' | 'payable'>('receivable');
  const [personName, setPersonName] = useState('');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtDueDate, setDebtDueDate] = useState('');
  const [debtNote, setDebtNote] = useState('');
  const [deleteDebtTarget, setDeleteDebtTarget] = useState<DebtItem | null>(null);

  const [payTarget, setPayTarget] = useState<{ id: number; person: string; remaining: number } | null>(
    null,
  );
  const [payAmount, setPayAmount] = useState('');
  const [payWalletId, setPayWalletId] = useState('');

  useEffect(() => {
    if (!prefillData) return;
    setTitle(prefillData.title);
    setBillDate(prefillData.billDate || new Date().toISOString().slice(0, 10));
    setTaxFee(prefillData.taxFee || '0');
    setItems(
      prefillData.items.length > 0
        ? prefillData.items
        : [{ item_name: '', price: '', assigned_to: 'Me' }],
    );
    setSplitOpen(true);
    onConsumePrefill?.();
  }, [prefillData, onConsumePrefill]);

  const wallets = walletsData?.items ?? [];

  const handleCreateSplit = async (e: FormEvent) => {
    e.preventDefault();
    const validItems = items
      .filter((i) => i.item_name.trim() && Number(i.price) >= 0 && i.assigned_to.trim())
      .map((i) => ({
        item_name: i.item_name.trim(),
        price: Number(i.price),
        assigned_to: i.assigned_to.trim(),
      }));
    if (!validItems.length) return;

    await createSplit.mutateAsync({
      title,
      bill_date: billDate || null,
      tax_and_fee: Number(taxFee) || 0,
      paid_by_wallet_id: paidWalletId ? Number(paidWalletId) : null,
      items: validItems,
    });
    setTitle('');
    setTaxFee('0');
    setItems([{ item_name: '', price: '', assigned_to: 'Me' }]);
    setSplitOpen(false);
  };

  const handleCreateDebt = async (e: FormEvent) => {
    e.preventDefault();
    if (Number(debtAmount) <= 0) return;
    await createDebt.mutateAsync({
      type: debtType,
      person_name: personName.trim(),
      amount: Number(debtAmount),
      due_date: debtDueDate || null,
      note: debtNote.trim() || null,
    });
    setPersonName('');
    setDebtAmount('');
    setDebtDueDate('');
    setDebtNote('');
    setDebtOpen(false);
  };

  const handlePayDebt = async (e: FormEvent) => {
    e.preventDefault();
    if (!payTarget || !payWalletId || Number(payAmount) <= 0) return;
    await payDebt.mutateAsync({
      id: payTarget.id,
      amount: Number(payAmount),
      wallet_id: Number(payWalletId),
    });
    setPayTarget(null);
    setPayAmount('');
  };

  if (billsLoading || debtsLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (billsErr) {
    return <ErrorState onRetry={() => void refetchBills()} />;
  }

  const splitPreviewSubtotal = items.reduce((acc, i) => acc + (Number(i.price) || 0), 0);
  const splitPreviewTotal = splitPreviewSubtotal + (Number(taxFee) || 0);

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Utang &amp; Piutang</h2>
          <button
            type="button"
            onClick={() => setDebtOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Catat Manual
          </button>
        </div>

        {(debts ?? []).length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="Tidak ada utang atau piutang"
            description="Catatan utang/piutang otomatis dibuat dari Split Bill atau dapat dicatat manual."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(debts ?? []).map((d) => {
              const remaining = Math.max(0, Number(d.amount) - Number(d.paid_amount));
              const statusLabel =
                d.status === 'paid' ? 'LUNAS' : d.status === 'partial' ? 'DICICIL' : 'BELUM LUNAS';
              return (
                <div
                  key={d.id}
                  className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          d.type === 'receivable'
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                            : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {d.type === 'receivable' ? 'Piutang' : 'Utang'}
                      </span>
                      <span className="font-semibold text-sm truncate">{d.person_name}</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      {d.note ? `${d.note} • ` : ''}
                      Status: <strong>{statusLabel}</strong>
                    </p>
                    {d.due_date && (
                      <Link
                        to={`/calendar?date=${d.due_date}`}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                      >
                        <CalendarDays className="h-3 w-3" />
                        Jatuh tempo: {formatDateID(d.due_date)}
                      </Link>
                    )}
                  </div>

                  <div className="text-right space-y-1.5 shrink-0">
                    <p className="text-sm font-bold tabular-nums">
                      <PrivacyBlur>{formatIDR(d.status === 'paid' ? d.amount : remaining)}</PrivacyBlur>
                    </p>
                    <div className="flex items-center justify-end gap-1.5">
                      {d.status !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayTarget({
                              id: d.id,
                              person: d.person_name,
                              remaining: Math.round(remaining),
                            });
                            setPayAmount(String(Math.round(remaining)));
                            setPayWalletId(wallets[0] ? String(wallets[0].id) : '');
                          }}
                          className="rounded-lg bg-[#2563EB]/10 px-2.5 py-1 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#2563EB]/20 transition-colors"
                        >
                          Lunasi
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteDebtTarget(d)}
                        aria-label="Hapus catatan utang/piutang"
                        className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Riwayat Split Bill</h2>
          <button
            type="button"
            onClick={() => setSplitOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Buat Split Bill
          </button>
        </div>

        {(bills ?? []).length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-6 w-6" />}
            title="Belum ada Split Bill"
            description="Bagi tagihan makan atau belanja bersama secara proporsional termasuk pajak & layanan."
            actionLabel="+ Buat Split Bill"
            onAction={() => setSplitOpen(true)}
          />
        ) : (
          <div className="space-y-3">
            {(bills ?? []).map((sb) => (
              <div
                key={sb.id}
                className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => setViewingBill(sb)}
                  className="flex-1 text-left min-w-0"
                >
                  <p className="font-semibold text-sm truncate">{sb.title}</p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {formatDateID(sb.bill_date)} • {sb.items.length} item • Ketuk untuk rincian
                  </p>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold text-sm tabular-nums">
                    <PrivacyBlur>{formatIDR(sb.total_amount)}</PrivacyBlur>
                  </span>
                  <button
                    type="button"
                    onClick={() => setViewingBill(sb)}
                    aria-label="Lihat rincian split bill"
                    className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition-colors"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteBillTarget(sb)}
                    aria-label="Hapus split bill"
                    className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={splitOpen} onClose={() => setSplitOpen(false)} title="Buat Split Bill" maxWidthClass="md:max-w-xl">
        <form onSubmit={(e) => void handleCreateSplit(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 dark:text-zinc-400 mb-1">Judul</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Makan Malam Bersama..."
                className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-zinc-400 mb-1">Tanggal</label>
              <input
                type="date"
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 dark:text-zinc-400 mb-1">
                Pajak &amp; Layanan (Rupiah)
              </label>
              <CurrencyInput allowZero value={taxFee} onValueChange={setTaxFee} />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-zinc-400 mb-1">
                Dibayar dari Dompet (Opsional)
              </label>
              <SelectField
                value={paidWalletId}
                onChange={(e) => setPaidWalletId(e.target.value)}
              >
                <option value="">Tidak potong dompet</option>
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </SelectField>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Daftar Barang ({items.length} baris)</span>
              <button
                type="button"
                onClick={() =>
                  setItems((prev) => [...prev, { item_name: '', price: '', assigned_to: 'Me' }])
                }
                className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
              >
                + Tambah Barang
              </button>
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-2.5 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      placeholder="Nama menu / barang"
                      value={item.item_name}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, item_name: e.target.value } : x)),
                        )
                      }
                      className="flex-1 min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-2.5 py-1.5 text-xs"
                    />
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Hapus item"
                        className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <CurrencyInput
                      size="sm"
                      required
                      value={item.price}
                      onValueChange={(val) =>
                        setItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, price: val } : x)),
                        )
                      }
                    />
                    <input
                      type="text"
                      required
                      placeholder="Untuk (Me / Nama Teman)"
                      value={item.assigned_to}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, assigned_to: e.target.value } : x,
                          ),
                        )
                      }
                      className="min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold tabular-nums">
            <span>Total Tagihan Split Bill</span>
            <span className="text-sm font-bold text-[#2563EB] dark:text-[#60A5FA]">
              {formatIDR(splitPreviewTotal)}
            </span>
          </div>

          <button
            type="submit"
            disabled={createSplit.isPending}
            className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {createSplit.isPending ? 'Menyimpan...' : 'Simpan Split Bill'}
          </button>
        </form>
      </Modal>

      {/* Split Bill Detail Viewer */}
      <Modal
        open={viewingBill !== null}
        onClose={() => setViewingBill(null)}
        title={viewingBill ? viewingBill.title : 'Rincian Split Bill'}
      >
        {viewingBill && (
          <div className="space-y-3 text-xs">
            <p className="text-[#5C5C57] dark:text-[#9B9B97]">
              Tanggal: {formatDateID(viewingBill.bill_date)}
            </p>
            <div className="divide-y divide-[#E9E9E7] dark:divide-[#2F2F2F] rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3.5">
              {viewingBill.items.map((it) => (
                <div key={it.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#1F1F1F] dark:text-[#ECECEC]">
                      {it.item_name}
                    </p>
                    <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                      Untuk: {it.assigned_to}
                    </p>
                  </div>
                  <span className="font-semibold tabular-nums">{formatIDR(it.price)}</span>
                </div>
              ))}
            </div>
            <div className="space-y-1 pt-1 tabular-nums">
              <div className="flex justify-between text-[#5C5C57] dark:text-[#9B9B97]">
                <span>Pajak &amp; Layanan</span>
                <span>{formatIDR(viewingBill.tax_and_fee)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold pt-1 border-t border-[#E9E9E7] dark:border-[#2F2F2F]">
                <span>Total</span>
                <span>{formatIDR(viewingBill.total_amount)}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={debtOpen} onClose={() => setDebtOpen(false)} title="Catat Utang / Piutang">
        <form onSubmit={(e) => void handleCreateDebt(e)} className="space-y-4">
          <SelectField
            value={debtType}
            onChange={(e) => setDebtType(e.target.value as 'receivable' | 'payable')}
          >
            <option value="receivable">Piutang (Orang berutang ke saya)</option>
            <option value="payable">Utang (Saya berutang ke orang)</option>
          </SelectField>
          <div>
            <label className="block text-xs text-slate-500 dark:text-zinc-400 mb-1">Nama Orang</label>
            <input
              type="text"
              required
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder="Nama teman / pihak..."
              className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 dark:text-zinc-400 mb-1">
              Nominal (Rupiah)
            </label>
            <CurrencyInput
              size="lg"
              required
              value={debtAmount}
              onValueChange={setDebtAmount}
              quickAmounts={[50_000, 100_000, 250_000, 500_000]}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 dark:text-zinc-400 mb-1">
                Jatuh Tempo (Tampil di Kalender)
              </label>
              <input
                type="date"
                value={debtDueDate}
                onChange={(e) => setDebtDueDate(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-zinc-400 mb-1">
                Catatan (Opsional)
              </label>
              <input
                type="text"
                value={debtNote}
                onChange={(e) => setDebtNote(e.target.value)}
                placeholder="Keterangan singkat..."
                className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={createDebt.isPending}
            className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {createDebt.isPending ? 'Menyimpan...' : 'Simpan Catatan'}
          </button>
        </form>
      </Modal>

      <Modal
        open={payTarget !== null}
        onClose={() => setPayTarget(null)}
        title={payTarget ? `Pelunasan — ${payTarget.person}` : 'Catat Pelunasan'}
      >
        <form onSubmit={(e) => void handlePayDebt(e)} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-500 dark:text-zinc-400 mb-1">
              Nominal Pelunasan (Maks. {formatIDR(payTarget?.remaining ?? 0)})
            </label>
            <CurrencyInput
              size="lg"
              required
              value={payAmount}
              onValueChange={setPayAmount}
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 dark:text-zinc-400 mb-1">
              Masuk / Potong Dompet
            </label>
            <SelectField
              required
              value={payWalletId}
              onChange={(e) => setPayWalletId(e.target.value)}
            >
              <option value="">Pilih Dompet</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({formatIDR(w.balance)})
                </option>
              ))}
            </SelectField>
          </div>
          <button
            type="submit"
            disabled={payDebt.isPending}
            className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {payDebt.isPending ? 'Memproses...' : 'Konfirmasi Pelunasan'}
          </button>
        </form>
      </Modal>

      <ConfirmModal
        open={deleteBillTarget !== null}
        onClose={() => setDeleteBillTarget(null)}
        title="Hapus Split Bill"
        message={
          deleteBillTarget
            ? `Hapus Split Bill "${deleteBillTarget.title}" beserta catatan piutang dan transaksi dompet terkait?`
            : ''
        }
        loading={deleteSplit.isPending}
        onConfirm={async () => {
          if (!deleteBillTarget) return;
          await deleteSplit.mutateAsync(deleteBillTarget.id);
          setDeleteBillTarget(null);
        }}
      />

      <ConfirmModal
        open={deleteDebtTarget !== null}
        onClose={() => setDeleteDebtTarget(null)}
        title="Hapus Catatan Utang / Piutang"
        message={
          deleteDebtTarget
            ? `Hapus catatan ${deleteDebtTarget.type === 'payable' ? 'utang' : 'piutang'} "${deleteDebtTarget.person_name}"?`
            : ''
        }
        loading={deleteDebt.isPending}
        onConfirm={async () => {
          if (!deleteDebtTarget) return;
          await deleteDebt.mutateAsync(deleteDebtTarget.id);
          setDeleteDebtTarget(null);
        }}
      />
    </div>
  );
}
