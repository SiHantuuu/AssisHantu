import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CreditCard, Pencil, Plus, Repeat, Trash2 } from 'lucide-react';
import { CurrencyInput, SelectField, ToggleSwitch } from '@/components/FormControls';
import { ConfirmModal, Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import {
  useCreateSubscription,
  useDeleteSubscription,
  usePaySubscription,
  useSubscriptions,
  useUpdateSubscription,
  type SubscriptionItem,
} from '@/features/money/hooks/useMoneyAdvanced';
import { useWallets } from '@/features/money/hooks/useMoneyCore';
import { formatDateID, formatIDR } from '@/lib/formatters';

const CYCLE_LABEL: Record<SubscriptionItem['billing_cycle'], string> = {
  weekly: 'Mingguan',
  monthly: 'Bulanan',
  yearly: 'Tahunan',
};

export function SubscriptionsTab() {
  const { data, isLoading, isError, refetch } = useSubscriptions();
  const { data: walletsData } = useWallets();
  const createSub = useCreateSubscription();
  const updateSub = useUpdateSubscription();
  const paySub = usePaySubscription();
  const deleteSub = useDeleteSubscription();

  const [open, setOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<SubscriptionItem | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [cycle, setCycle] = useState<'weekly' | 'monthly' | 'yearly'>('monthly');
  const [nextDate, setNextDate] = useState(new Date().toISOString().slice(0, 10));
  const [walletId, setWalletId] = useState('');
  const [reminderDays, setReminderDays] = useState('5');
  const [autoRecord, setAutoRecord] = useState(true);

  const [payTarget, setPayTarget] = useState<SubscriptionItem | null>(null);
  const [payWalletId, setPayWalletId] = useState('');
  const [payAmount, setPayAmount] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<SubscriptionItem | null>(null);

  if (isLoading) return <CardSkeleton />;
  if (isError || !data) return <ErrorState onRetry={() => void refetch()} />;

  const wallets = walletsData?.items ?? [];

  const openCreateModal = () => {
    setEditingSub(null);
    setName('');
    setAmount('');
    setCycle('monthly');
    setNextDate(new Date().toISOString().slice(0, 10));
    setWalletId(wallets[0] ? String(wallets[0].id) : '');
    setReminderDays('5');
    setAutoRecord(true);
    setOpen(true);
  };

  const openEditModal = (sub: SubscriptionItem) => {
    setEditingSub(sub);
    setName(sub.name);
    setAmount(String(Math.round(Number(sub.amount))));
    setCycle(sub.billing_cycle);
    setNextDate(sub.next_billing_date);
    setWalletId(sub.wallet_id ? String(sub.wallet_id) : '');
    setReminderDays(String(sub.reminder_days_before ?? 5));
    setAutoRecord(sub.auto_record_expense);
    setOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (Number(amount) <= 0) return;
    const payload = {
      name: name.trim(),
      amount: Number(amount),
      billing_cycle: cycle,
      next_billing_date: nextDate,
      wallet_id: walletId ? Number(walletId) : null,
      reminder_days_before: Math.max(0, Math.min(30, Number(reminderDays) || 5)),
      auto_record_expense: autoRecord,
    };
    if (editingSub) {
      await updateSub.mutateAsync({ id: editingSub.id, ...payload });
    } else {
      await createSub.mutateAsync(payload);
    }
    setOpen(false);
  };

  const handlePayNow = async (e: FormEvent) => {
    e.preventDefault();
    if (!payTarget || !payWalletId || Number(payAmount) <= 0) return;
    await paySub.mutateAsync({
      id: payTarget.id,
      wallet_id: Number(payWalletId),
      amount: Number(payAmount),
      advance_billing_date: true,
    });
    setPayTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-6">
          <div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">Estimasi / Bulan</p>
            <p className="text-xl font-bold tabular-nums">
              <PrivacyBlur>{formatIDR(data.monthly_equivalent_total)}</PrivacyBlur>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">Estimasi / Tahun</p>
            <p className="text-xl font-bold tabular-nums">
              <PrivacyBlur>{formatIDR(data.yearly_equivalent_total)}</PrivacyBlur>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-sm font-medium text-white transition-colors"
        >
          <Plus className="h-4 w-4" />
          Langganan
        </button>
      </div>

      {data.items.length === 0 ? (
        <EmptyState
          icon={<Repeat className="h-6 w-6" />}
          title="Belum ada langganan"
          description="Catat langganan rutin (Spotify, iCloud, Netflix) agar terintegrasi otomatis ke Kalender & pengingat."
          actionLabel="+ Tambah Langganan"
          onAction={openCreateModal}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.items.map((sub) => {
            const linkedWallet = wallets.find((w) => w.id === sub.wallet_id);
            return (
            <div
              key={sub.id}
              className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="font-semibold text-sm truncate">{sub.name}</p>
                    <span className="rounded-md bg-[#F7F7F5] dark:bg-[#202020] border border-[#E9E9E7] dark:border-[#2F2F2F] px-2 py-0.5 text-[10px] font-semibold text-[#5C5C57] dark:text-[#9B9B97]">
                      {CYCLE_LABEL[sub.billing_cycle] ?? sub.billing_cycle}
                    </span>
                    <span className="rounded-md bg-[#2563EB]/10 px-2 py-0.5 text-[10px] font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                      Pengingat H-{sub.reminder_days_before ?? 5}
                    </span>
                  </div>
                  <Link
                    to={`/calendar?date=${sub.next_billing_date}`}
                    className="mt-1 inline-flex items-center gap-1 text-xs text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                  >
                    <CalendarDays className="h-3.5 w-3.5" />
                    Tagih berikutnya: {formatDateID(sub.next_billing_date)} →
                  </Link>
                  {linkedWallet && (
                    <p className="mt-0.5 text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                      Sumber saldo: <span className="font-medium text-[#1F1F1F] dark:text-[#ECECEC]">{linkedWallet.name}</span>
                    </p>
                  )}
                </div>

                <span className="font-bold text-sm tabular-nums shrink-0">
                  <PrivacyBlur>{formatIDR(sub.amount)}</PrivacyBlur>
                </span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setPayTarget(sub);
                    setPayAmount(String(Math.round(Number(sub.amount))));
                    setPayWalletId(
                      sub.wallet_id
                        ? String(sub.wallet_id)
                        : wallets[0]
                          ? String(wallets[0].id)
                          : '',
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB]/10 hover:bg-[#2563EB]/20 px-2.5 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] transition-colors"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  Bayar Sekarang
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(sub)}
                    aria-label="Edit langganan"
                    className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#2563EB] dark:hover:text-[#60A5FA] hover:bg-indigo-500/10 transition-colors"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(sub)}
                    aria-label="Hapus langganan"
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

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editingSub ? 'Edit Langganan' : 'Tambah Langganan'}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Nama Layanan
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Spotify, iCloud+, Netflix..."
              className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
                Nominal (Rupiah)
              </label>
              <CurrencyInput
                required
                value={amount}
                onValueChange={setAmount}
                placeholder="55.000"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
                Siklus Tagihan
              </label>
              <SelectField
                value={cycle}
                onChange={(e) => setCycle(e.target.value as 'weekly' | 'monthly' | 'yearly')}
              >
                <option value="weekly">Mingguan</option>
                <option value="monthly">Bulanan</option>
                <option value="yearly">Tahunan</option>
              </SelectField>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
                Tanggal Tagih Berikutnya
              </label>
              <input
                type="date"
                required
                value={nextDate}
                onChange={(e) => setNextDate(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
                Dompet Sumber (mis. GoPay/BCA)
              </label>
              <SelectField value={walletId} onChange={(e) => setWalletId(e.target.value)}>
                <option value="">Dompet (Opsional)</option>
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </SelectField>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Pengingat Isi Saldo Sebelum Jatuh Tempo
            </label>
            <SelectField value={reminderDays} onChange={(e) => setReminderDays(e.target.value)}>
              {[1, 2, 3, 5, 7, 10, 14].map((d) => (
                <option key={d} value={d}>
                  H-{d} ({d} hari sebelumnya)
                </option>
              ))}
            </SelectField>
            <p className="mt-1 text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
              Jika dompet sumber dipilih, notifikasi otomatis mengecek kecukupan saldo Anda.
            </p>
          </div>

          {walletId && (
            <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3.5 py-2">
              <ToggleSwitch
                checked={autoRecord}
                onChange={setAutoRecord}
                label="Potong dompet otomatis saat jatuh tempo"
                description="Juga otomatis muncul di jadwal Kalender"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={createSub.isPending || updateSub.isPending}
            className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {createSub.isPending || updateSub.isPending ? 'Menyimpan...' : 'Simpan Langganan'}
          </button>
        </form>
      </Modal>

      <Modal
        open={payTarget !== null}
        onClose={() => setPayTarget(null)}
        title={payTarget ? `Bayar Langganan: ${payTarget.name}` : 'Bayar Langganan'}
      >
        <form onSubmit={(e) => void handlePayNow(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Nominal Pembayaran (Rupiah)
            </label>
            <CurrencyInput size="lg" required value={payAmount} onValueChange={setPayAmount} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Bayar dari Dompet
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
          <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
            Pembayaran ini akan tercatat ke pengeluaran dompet dan otomatis memajukan tanggal tagihan
            ke periode berikutnya.
          </p>
          <button
            type="submit"
            disabled={paySub.isPending}
            className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {paySub.isPending ? 'Memproses...' : 'Bayar & Majukan Siklus'}
          </button>
        </form>
      </Modal>

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Langganan"
        message={
          deleteTarget
            ? `Hapus langganan "${deleteTarget.name}"? Jadwal tagihan di Kalender juga akan dihapus.`
            : ''
        }
        loading={deleteSub.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteSub.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
