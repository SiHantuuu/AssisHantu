import { useState, type FormEvent } from 'react';
import { Plus, Receipt, Trash2, Users } from 'lucide-react';
import { Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import { useWallets } from '@/features/money/hooks/useMoneyCore';
import {
  useCreateDebt,
  useCreateSplitBill,
  useDebts,
  useDeleteSplitBill,
  usePayDebt,
  useSplitBills,
} from '@/features/money/hooks/useMoneyAdvanced';
import { formatDateID, formatIDR } from '@/lib/formatters';

export function SplitDebtsTab() {
  const { data: bills, isLoading: billsLoading, isError: billsErr, refetch: refetchBills } = useSplitBills();
  const { data: debts, isLoading: debtsLoading } = useDebts();
  const { data: walletsData } = useWallets();
  const createSplit = useCreateSplitBill();
  const deleteSplit = useDeleteSplitBill();
  const createDebt = useCreateDebt();
  const payDebt = usePayDebt();

  const [splitOpen, setSplitOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [taxFee, setTaxFee] = useState('0');
  const [paidWalletId, setPaidWalletId] = useState('');
  const [items, setItems] = useState([{ item_name: '', price: '', assigned_to: 'Me' }]);

  const [debtOpen, setDebtOpen] = useState(false);
  const [debtType, setDebtType] = useState<'receivable' | 'payable'>('receivable');
  const [personName, setPersonName] = useState('');
  const [debtAmount, setDebtAmount] = useState('');

  const [payTarget, setPayTarget] = useState<{ id: number; remaining: number } | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payWalletId, setPayWalletId] = useState('');

  const wallets = walletsData?.items ?? [];

  const handleCreateSplit = async (e: FormEvent) => {
    e.preventDefault();
    const validItems = items
      .filter((i) => i.item_name.trim() && Number(i.price) >= 0 && i.assigned_to.trim())
      .map((i) => ({ item_name: i.item_name, price: Number(i.price), assigned_to: i.assigned_to }));
    if (!validItems.length) return;

    await createSplit.mutateAsync({
      title,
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
    await createDebt.mutateAsync({
      type: debtType,
      person_name: personName,
      amount: Number(debtAmount),
    });
    setPersonName('');
    setDebtAmount('');
    setDebtOpen(false);
  };

  const handlePayDebt = async (e: FormEvent) => {
    e.preventDefault();
    if (!payTarget || !payWalletId) return;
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

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Utang & Piutang</h2>
          <button
            type="button"
            onClick={() => setDebtOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium cursor-pointer"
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
              return (
                <div
                  key={d.id}
                  className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          d.type === 'receivable'
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                            : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {d.type === 'receivable' ? 'Piutang' : 'Utang'}
                      </span>
                      <span className="font-semibold text-sm">{d.person_name}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                      {d.note || '-'} • Status: <strong className="uppercase">{d.status}</strong>
                    </p>
                  </div>

                  <div className="text-right space-y-1">
                    <p className="text-sm font-bold tabular-nums">
                      <PrivacyBlur>{formatIDR(remaining)}</PrivacyBlur>
                    </p>
                    {d.status !== 'paid' && (
                      <button
                        type="button"
                        onClick={() => {
                          setPayTarget({ id: d.id, remaining });
                          setPayAmount(String(remaining));
                          setPayWalletId(wallets[0] ? String(wallets[0].id) : '');
                        }}
                        className="rounded-lg bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-500 hover:bg-indigo-500/20 cursor-pointer"
                      >
                        Lunasi
                      </button>
                    )}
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Buat Split Bill
          </button>
        </div>

        {(bills ?? []).length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-6 w-6" />}
            title="Belum ada Split Bill"
            description="Bagi tagihan makan atau belanja bersama secara proporsional termasuk pajak & fee."
            actionLabel="+ Buat Split Bill"
            onAction={() => setSplitOpen(true)}
          />
        ) : (
          <div className="space-y-3">
            {(bills ?? []).map((sb) => (
              <div
                key={sb.id}
                className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex items-center justify-between"
              >
                <div>
                  <p className="font-semibold text-sm">{sb.title}</p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {formatDateID(sb.bill_date)} • {sb.items.length} item
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-sm tabular-nums">
                    <PrivacyBlur>{formatIDR(sb.total_amount)}</PrivacyBlur>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('Hapus split bill beserta piutang terkait?')) {
                        void deleteSplit.mutateAsync(sb.id);
                      }
                    }}
                    className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={splitOpen} onClose={() => setSplitOpen(false)} title="Buat Split Bill">
        <form onSubmit={(e) => void handleCreateSplit(e)} className="space-y-4">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Judul (mis. Makan Malam Kemang)"
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Pajak & Layanan</label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={taxFee}
                onChange={(e) => setTaxFee(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Dibayar dari (Opsional)</label>
              <select
                value={paidWalletId}
                onChange={(e) => setPaidWalletId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              >
                <option value="">Tidak catat transaksi</option>
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Daftar Item</span>
              <button
                type="button"
                onClick={() =>
                  setItems((prev) => [...prev, { item_name: '', price: '', assigned_to: 'Me' }])
                }
                className="text-xs font-medium text-indigo-500 cursor-pointer"
              >
                + Tambah Item
              </button>
            </div>
            {items.map((item, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 p-2.5 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Nama item (mis. Steak)"
                    value={item.item_name}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, item_name: e.target.value } : x)),
                      )
                    }
                    className="flex-1 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-2 text-xs focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                  />
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Hapus item"
                      className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    inputMode="numeric"
                    required
                    placeholder="Harga (IDR)"
                    value={item.price}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, price: e.target.value } : x)),
                      )
                    }
                    className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-2 text-xs tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Untuk (Me / Budi)"
                    value={item.assigned_to}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, assigned_to: e.target.value } : x)),
                      )
                    }
                    className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-2 text-xs focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                  />
                </div>
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={createSplit.isPending}
            className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            {createSplit.isPending ? 'Menyimpan...' : 'Simpan Split Bill'}
          </button>
        </form>
      </Modal>

      <Modal open={debtOpen} onClose={() => setDebtOpen(false)} title="Catat Utang / Piutang">
        <form onSubmit={(e) => void handleCreateDebt(e)} className="space-y-4">
          <select
            value={debtType}
            onChange={(e) => setDebtType(e.target.value as 'receivable' | 'payable')}
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          >
            <option value="receivable">Piutang (Orang berutang ke saya)</option>
            <option value="payable">Utang (Saya berutang ke orang)</option>
          </select>
          <input
            type="text"
            required
            value={personName}
            onChange={(e) => setPersonName(e.target.value)}
            placeholder="Nama orang"
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          <input
            type="number"
            inputMode="numeric"
            min="1"
            required
            value={debtAmount}
            onChange={(e) => setDebtAmount(e.target.value)}
            placeholder="Nominal (IDR)"
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            Simpan
          </button>
        </form>
      </Modal>

      <Modal open={payTarget !== null} onClose={() => setPayTarget(null)} title="Catat Pelunasan">
        <form onSubmit={(e) => void handlePayDebt(e)} className="space-y-4">
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max={payTarget?.remaining}
            required
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          <select
            required
            value={payWalletId}
            onChange={(e) => setPayWalletId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          >
            <option value="">Pilih Dompet</option>
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            Konfirmasi Pelunasan
          </button>
        </form>
      </Modal>
    </div>
  );
}
