import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Play, Plus, Repeat, Trash2 } from 'lucide-react';
import { apiFetch } from '@/api/client';
import { CurrencyInput, SelectField } from '@/components/FormControls';
import { ConfirmModal, Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { useCategories, useWallets } from '@/features/money/hooks/useMoneyCore';
import { formatDateID, formatIDR } from '@/lib/formatters';

interface RecurringTxItem {
  id: number;
  type: 'income' | 'expense';
  amount: string;
  wallet_id: number;
  category_id: number | null;
  note: string;
  frequency: 'daily' | 'weekly' | 'monthly';
  next_run_date: string;
  execution_mode: 'auto' | 'confirm';
  is_active: boolean;
}

const FREQ_LABELS: Record<RecurringTxItem['frequency'], string> = {
  daily: 'Harian',
  weekly: 'Mingguan',
  monthly: 'Bulanan',
};

export function RecurringTransactionsPanel() {
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RecurringTxItem | null>(null);

  const [type, setType] = useState<'income' | 'expense'>('expense');
  const [amount, setAmount] = useState('');
  const [walletId, setWalletId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [note, setNote] = useState('');
  const [frequency, setFrequency] = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const [nextRunDate, setNextRunDate] = useState(new Date().toISOString().slice(0, 10));
  const [mode, setMode] = useState<'auto' | 'confirm'>('auto');

  const { data: items = [] } = useQuery({
    queryKey: ['recurring-transactions'],
    queryFn: () => apiFetch<RecurringTxItem[]>('/recurring-transactions'),
  });
  const { data: walletsData } = useWallets();
  const { data: categories = [] } = useCategories(type);

  const wallets = walletsData?.items ?? [];

  const createRec = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<RecurringTxItem>('/recurring-transactions', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['recurring-transactions'] });
      setModalOpen(false);
      setAmount('');
      setNote('');
    },
  });

  const runNow = useMutation({
    mutationFn: (id: number) =>
      apiFetch<RecurringTxItem>(`/recurring-transactions/${id}/run-now`, { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['recurring-transactions'] });
      void qc.invalidateQueries({ queryKey: ['transactions'] });
      void qc.invalidateQueries({ queryKey: ['wallets'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const deleteRec = useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/recurring-transactions/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['recurring-transactions'] }),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!walletId || !note.trim() || Number(amount) <= 0) return;
    createRec.mutate({
      type,
      amount: Number(amount),
      wallet_id: Number(walletId),
      category_id: categoryId ? Number(categoryId) : null,
      note: note.trim(),
      frequency,
      next_run_date: nextRunDate,
      execution_mode: mode,
    });
  };

  return (
    <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] overflow-hidden">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full min-h-[48px] px-4 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#F7F7F5] dark:hover:bg-[#262626] transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Repeat className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold">Transaksi Berulang Otomatis</span>
          <span className="rounded-md bg-[#F7F7F5] dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#2F2F2F] px-1.5 py-0.5 text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">
            {items.length} aktif
          </span>
        </div>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97] transition-transform ${
            expanded ? 'rotate-180' : ''
          }`}
        />
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-3 border-t border-[#E9E9E7] dark:border-[#2F2F2F] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
              Gaji, kos, atau pengeluaran rutin dicatat otomatis pukul 07:05 WIB.
            </p>
            <button
              type="button"
              onClick={() => {
                setWalletId(wallets[0] ? String(wallets[0].id) : '');
                setModalOpen(true);
              }}
              className="min-h-[36px] shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white transition-colors"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Tambah
            </button>
          </div>

          {items.length === 0 ? (
            <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] py-2">
              Belum ada jadwal transaksi berulang.
            </p>
          ) : (
            <div className="space-y-2">
              {items.map((item) => {
                const wName = wallets.find((w) => w.id === item.wallet_id)?.name ?? 'Dompet';
                return (
                  <div
                    key={item.id}
                    className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{item.note}</p>
                      <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                        {FREQ_LABELS[item.frequency]} • {wName} • Berikutnya{' '}
                        {formatDateID(item.next_run_date)} ({item.execution_mode === 'auto' ? 'Otomatis' : 'Konfirmasi'})
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-xs font-bold tabular-nums mr-1 ${
                          item.type === 'income'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        <PrivacyBlur>
                          {item.type === 'income' ? '+' : '-'}
                          {formatIDR(item.amount)}
                        </PrivacyBlur>
                      </span>
                      <button
                        type="button"
                        disabled={runNow.isPending}
                        onClick={() => runNow.mutate(item.id)}
                        aria-label={`Jalankan sekarang ${item.note}`}
                        title="Catat sekarang"
                        className="rounded-lg p-1.5 text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#2563EB]/10"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        aria-label={`Hapus rutin ${item.note}`}
                        className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Tambah Transaksi Berulang">
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            {(['expense', 'income'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setType(t);
                  setCategoryId('');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-semibold ${
                  type === t
                    ? 'bg-[#2563EB] text-white'
                    : 'border border-[#D4D4D0] dark:border-[#404040] text-[#5C5C57] dark:text-[#9B9B97]'
                }`}
              >
                {t === 'expense' ? 'Pengeluaran' : 'Pemasukan'}
              </button>
            ))}
          </div>
          <input
            type="text"
            required
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Contoh: Gaji Bulanan, Kos, Uang Jajan..."
            className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
          />
          <CurrencyInput required value={amount} onValueChange={setAmount} placeholder="1.500.000" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField required value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              <option value="">Pilih Dompet</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </SelectField>
            <SelectField value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Kategori (Opsional)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SelectField
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as 'daily' | 'weekly' | 'monthly')}
            >
              <option value="monthly">Bulanan</option>
              <option value="weekly">Mingguan</option>
              <option value="daily">Harian</option>
            </SelectField>
            <input
              type="date"
              required
              value={nextRunDate}
              onChange={(e) => setNextRunDate(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
            />
            <SelectField
              value={mode}
              onChange={(e) => setMode(e.target.value as 'auto' | 'confirm')}
            >
              <option value="auto">Catat Otomatis</option>
              <option value="confirm">Notif Konfirmasi</option>
            </SelectField>
          </div>
          <button
            type="submit"
            disabled={createRec.isPending}
            className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {createRec.isPending ? 'Menyimpan...' : 'Simpan Jadwal Rutin'}
          </button>
        </form>
      </Modal>

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Transaksi Berulang"
        message={deleteTarget ? `Hapus jadwal "${deleteTarget.note}"?` : ''}
        loading={deleteRec.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteRec.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
