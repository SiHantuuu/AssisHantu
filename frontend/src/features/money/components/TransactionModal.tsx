import { useEffect, useState, type FormEvent } from 'react';
import { MapPin } from 'lucide-react';
import { SelectField, ToggleSwitch } from '@/components/FormControls';
import { Modal } from '@/components/Modal';
import { useCategories, useCreateTransaction, useWallets } from '@/features/money/hooks/useMoneyCore';

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  defaultNote?: string;
  defaultAmount?: string;
  defaultReceiptUrl?: string | null;
}

export function TransactionModal({
  open,
  onClose,
  defaultNote = '',
  defaultAmount = '',
  defaultReceiptUrl = null,
}: TransactionModalProps) {
  const { data: walletsData } = useWallets();
  const [type, setType] = useState<'expense' | 'income' | 'transfer'>('expense');
  const { data: categories } = useCategories(type === 'transfer' ? undefined : type);
  const createTx = useCreateTransaction();

  const [amount, setAmount] = useState(defaultAmount);
  const [adminFee, setAdminFee] = useState('0');
  const [walletId, setWalletId] = useState<string>('');
  const [targetWalletId, setTargetWalletId] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [isSalary, setIsSalary] = useState(false);
  const [note, setNote] = useState(defaultNote);
  const [locationName, setLocationName] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      if (defaultAmount) setAmount(defaultAmount);
      if (defaultNote) setNote(defaultNote);
      if (walletsData?.items.length && !walletId) {
        setWalletId(String(walletsData.items[0].id));
      }
    }
  }, [open, defaultAmount, defaultNote, walletsData, walletId]);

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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      setError('Nominal harus lebih dari 0');
      return;
    }
    if (!walletId) {
      setError('Pilih dompet terlebih dahulu');
      return;
    }
    if (type === 'transfer' && (!targetWalletId || targetWalletId === walletId)) {
      setError('Pilih dompet tujuan yang berbeda');
      return;
    }

    try {
      await createTx.mutateAsync({
        type,
        amount: numAmount,
        admin_fee: Number(adminFee) || 0,
        wallet_id: Number(walletId),
        target_wallet_id: type === 'transfer' ? Number(targetWalletId) : null,
        category_id: type !== 'transfer' && categoryId ? Number(categoryId) : null,
        is_recurring_salary: type === 'income' ? isSalary : false,
        note: note || null,
        location_name: locationName || null,
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        receipt_image_url: defaultReceiptUrl,
      });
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

  const wallets = walletsData?.items ?? [];

  return (
    <Modal open={open} onClose={onClose} title="Catat Transaksi">
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-100 dark:bg-zinc-950 p-1">
          {(['expense', 'income', 'transfer'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setType(t);
                setCategoryId('');
              }}
              className={`rounded-lg py-2 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                type === t
                  ? 'bg-white dark:bg-zinc-800 shadow-xs text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              {t === 'expense' ? 'Pengeluaran' : t === 'income' ? 'Pemasukan' : 'Transfer'}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
            Nominal (IDR)
          </label>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            step="any"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="50000"
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-base font-semibold tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
              {type === 'transfer' ? 'Dari Dompet' : 'Dompet'}
            </label>
            <SelectField
              required
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
            >
              <option value="">Pilih Dompet</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </SelectField>
          </div>

          {type === 'transfer' ? (
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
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
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
                Kategori
              </label>
              <SelectField
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">Tanpa Kategori</option>
                {(categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectField>
            </div>
          )}
        </div>

        {(type === 'expense' || type === 'transfer') && (
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Biaya Admin (Opsional)
            </label>
            <input
              type="number"
              inputMode="numeric"
              min="0"
              value={adminFee}
              onChange={(e) => setAdminFee(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>
        )}

        {type === 'income' && (
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
            <ToggleSwitch
              checked={isSalary}
              onChange={setIsSalary}
              label="Tandai sebagai Gaji Rutin"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
            Catatan
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Kopi, makan siang, dll..."
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={locationName}
            onChange={(e) => setLocationName(e.target.value)}
            placeholder="Lokasi (opsional)"
            className="flex-1 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          <button
            type="button"
            onClick={handleCaptureLocation}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-800 px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <MapPin className="h-4 w-4 text-indigo-500" />
            GPS
          </button>
        </div>

        {error && <p className="text-xs text-rose-500">{error}</p>}

        <button
          type="submit"
          disabled={createTx.isPending}
          className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white disabled:opacity-50 hover:bg-indigo-500 cursor-pointer"
        >
          {createTx.isPending ? 'Menyimpan...' : 'Simpan Transaksi'}
        </button>
      </form>
    </Modal>
  );
}
