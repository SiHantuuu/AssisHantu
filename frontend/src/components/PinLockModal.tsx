import { useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { apiFetch } from '@/api/client';
import { useAuthStore } from '@/stores/authStore';
import { useUIStore } from '@/stores/uiStore';

export function PinLockModal() {
  const pinLocked = useUIStore((s) => s.pinLocked);
  const setPinLocked = useUIStore((s) => s.setPinLocked);
  const hasPin = useAuthStore((s) => s.hasPin);
  const logout = useAuthStore((s) => s.logout);

  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!pinLocked || !hasPin) return null;

  const handleDigit = (digit: string) => {
    if (pin.length >= 6 || loading) return;
    setError('');
    setPin((prev) => prev + digit);
  };

  const handleBackspace = () => {
    if (loading) return;
    setError('');
    setPin((prev) => prev.slice(0, -1));
  };

  const handleSubmit = async () => {
    if (pin.length < 4) {
      setError('Masukkan minimal 4 digit PIN');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await apiFetch<{ valid: boolean }>('/auth/verify-pin', {
        method: 'POST',
        body: JSON.stringify({ pin }),
      });
      setPin('');
      setPinLocked(false);
    } catch {
      setError('PIN salah, coba lagi');
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-50 dark:bg-zinc-950 p-6">
      <div className="w-full max-w-xs text-center space-y-6">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-500">
          <Lock className="h-7 w-7" />
        </div>
        <div>
          <h2 className="text-xl font-semibold">Aplikasi Terkunci</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
            Masukkan PIN keamanan Anda
          </p>
        </div>

        <div className="flex justify-center gap-3 py-2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className={`h-3.5 w-3.5 rounded-full border transition-all ${
                i < pin.length
                  ? 'border-indigo-500 bg-indigo-500 scale-110'
                  : 'border-slate-300 dark:border-zinc-700'
              }`}
            />
          ))}
        </div>

        {error && <p className="text-sm text-rose-500">{error}</p>}

        <div className="grid grid-cols-3 gap-3">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="h-14 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xl font-semibold tabular-nums hover:bg-slate-100 dark:hover:bg-zinc-800 active:scale-95 transition-all cursor-pointer"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              void apiFetch('/auth/logout', { method: 'POST' })
                .catch(() => undefined)
                .finally(() => logout());
            }}
            className="h-14 rounded-2xl text-xs font-medium text-slate-500 dark:text-zinc-400 hover:text-rose-500 cursor-pointer"
          >
            Keluar
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-14 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xl font-semibold tabular-nums hover:bg-slate-100 dark:hover:bg-zinc-800 active:scale-95 transition-all cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Hapus digit"
            className="h-14 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-zinc-800 active:scale-95 transition-all cursor-pointer"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          disabled={loading || pin.length < 4}
          onClick={() => void handleSubmit()}
          className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-3 text-sm font-semibold text-white disabled:opacity-40 transition-colors cursor-pointer"
        >
          {loading ? 'Memverifikasi...' : 'Buka Kunci'}
        </button>
      </div>
    </div>
  );
}
