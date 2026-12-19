import { useState, type FormEvent } from 'react';
import { Plus, Repeat, Trash2 } from 'lucide-react';
import { Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import { useWallets } from '@/features/money/hooks/useMoneyCore';
import {
  useCreateSubscription,
  useDeleteSubscription,
  useSubscriptions,
} from '@/features/money/hooks/useMoneyAdvanced';
import { formatDateID, formatIDR } from '@/lib/formatters';

export function SubscriptionsTab() {
  const { data, isLoading, isError, refetch } = useSubscriptions();
  const { data: walletsData } = useWallets();
  const createSub = useCreateSubscription();
  const deleteSub = useDeleteSubscription();

  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [cycle, setCycle] = useState<'weekly' | 'monthly' | 'yearly'>('monthly');
  const [nextDate, setNextDate] = useState(new Date().toISOString().slice(0, 10));
  const [walletId, setWalletId] = useState('');

  if (isLoading) return <CardSkeleton />;
  if (isError || !data) return <ErrorState onRetry={() => void refetch()} />;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await createSub.mutateAsync({
      name,
      amount: Number(amount),
      billing_cycle: cycle,
      next_billing_date: nextDate,
      wallet_id: walletId ? Number(walletId) : null,
    });
    setName('');
    setAmount('');
    setOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-6">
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
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-sm font-medium text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Langganan
        </button>
      </div>

      {data.items.length === 0 ? (
        <EmptyState
          icon={<Repeat className="h-6 w-6" />}
          title="Belum ada langganan"
          description="Catat langganan rutin (Spotify, iCloud, AI tools) untuk pengingat H-2 otomatis."
          actionLabel="+ Tambah Langganan"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.items.map((sub) => (
            <div
              key={sub.id}
              className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex items-center justify-between"
            >
              <div>
                <p className="font-semibold text-sm">{sub.name}</p>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  {sub.billing_cycle} • Tagih berikutnya: {formatDateID(sub.next_billing_date)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm tabular-nums">
                  <PrivacyBlur>{formatIDR(sub.amount)}</PrivacyBlur>
                </span>
                <button
                  type="button"
                  onClick={() => void deleteSub.mutateAsync(sub.id)}
                  className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-500 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Tambah Langganan">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama layanan (Spotify, iCloud+...)"
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              inputMode="numeric"
              min="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Nominal (IDR)"
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
            <select
              value={cycle}
              onChange={(e) => setCycle(e.target.value as 'weekly' | 'monthly' | 'yearly')}
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            >
              <option value="weekly">Mingguan</option>
              <option value="monthly">Bulanan</option>
              <option value="yearly">Tahunan</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="date"
              required
              value={nextDate}
              onChange={(e) => setNextDate(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
            <select
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            >
              <option value="">Dompet (Opsional)</option>
              {(walletsData?.items ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            Simpan Langganan
          </button>
        </form>
      </Modal>
    </div>
  );
}
