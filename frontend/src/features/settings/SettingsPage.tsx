import { useState, type FormEvent } from 'react';
import { Bell, Lock, LogOut, Moon, SlidersHorizontal, Sun } from 'lucide-react';
import { apiFetch } from '@/api/client';
import { signOutFirebase } from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';
import {
  useUIStore,
  type FabLayout,
  type FabMode,
  type QuickActionKey,
} from '@/stores/uiStore';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function SettingsPage() {
  const username = useAuthStore((s) => s.username);
  const email = useAuthStore((s) => s.email);
  const displayName = useAuthStore((s) => s.displayName);
  const photoUrl = useAuthStore((s) => s.photoUrl);
  const isGoogleUser = useAuthStore((s) => s.isGoogleUser);
  const hasPin = useAuthStore((s) => s.hasPin);
  const setHasPin = useAuthStore((s) => s.setHasPin);
  const logout = useAuthStore((s) => s.logout);

  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const setPinLocked = useUIStore((s) => s.setPinLocked);
  const fabMode = useUIStore((s) => s.fabMode);
  const setFabMode = useUIStore((s) => s.setFabMode);
  const fabLayout = useUIStore((s) => s.fabLayout);
  const setFabLayout = useUIStore((s) => s.setFabLayout);
  const fabActions = useUIStore((s) => s.fabActions);
  const toggleFabAction = useUIStore((s) => s.toggleFabAction);

  const [pin, setPin] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [pinMsg, setPinMsg] = useState('');
  const [pinErr, setPinErr] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  const [pushStatus, setPushStatus] = useState('');

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  const handleSavePin = async (e: FormEvent, remove = false) => {
    e.preventDefault();
    setSavingPin(true);
    setPinMsg('');
    setPinErr('');
    try {
      const res = await apiFetch<{ has_pin: boolean }>('/auth/pin', {
        method: 'POST',
        body: JSON.stringify({
          pin: remove ? null : pin,
          current_password: isGoogleUser ? null : currentPassword,
        }),
      });
      setHasPin(res.has_pin);
      setPin('');
      setCurrentPassword('');
      setPinMsg(res.has_pin ? 'PIN keamanan berhasil disimpan.' : 'PIN keamanan dinonaktifkan.');
    } catch (err) {
      setPinErr(err instanceof Error ? err.message : 'Gagal memperbarui PIN');
    } finally {
      setSavingPin(false);
    }
  };

  const handleEnablePush = async () => {
    setPushStatus('');
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setPushStatus('Browser ini tidak mendukung Web Push.');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setPushStatus('Izin notifikasi ditolak.');
        return;
      }
      const { public_key } = await apiFetch<{ public_key: string }>('/push/vapid-key');
      if (!public_key) {
        setPushStatus('VAPID_PUBLIC_KEY belum dikonfigurasi di server.');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const keyBytes = urlBase64ToUint8Array(public_key);
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes.buffer as ArrayBuffer,
      });
      const json = sub.toJSON();
      await apiFetch('/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
          device_label: navigator.userAgent.slice(0, 60),
        }),
      });
      setPushStatus('Perangkat berhasil didaftarkan untuk Web Push!');
    } catch (err) {
      setPushStatus(err instanceof Error ? err.message : 'Gagal mendaftarkan Web Push');
    }
  };

  const handleTestPush = async () => {
    const res = await apiFetch<{ sent: number }>('/push/test', { method: 'POST' });
    setPushStatus(`Notifikasi uji dikirim ke ${res.sent} perangkat.`);
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-center gap-3">
        {photoUrl && (
          <img
            src={photoUrl}
            alt={displayName || username || 'Avatar'}
            className="h-11 w-11 rounded-full object-cover border border-slate-200 dark:border-zinc-700"
          />
        )}
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Akun aktif:{' '}
            <span className="font-medium text-slate-900 dark:text-zinc-100">
              {displayName || username}
            </span>
            {email ? ` (${email})` : ''}
          </p>
        </div>
      </div>

      {/* Appearance */}
      <section className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
        <h2 className="text-base font-semibold">Tampilan</h2>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Tema Aplikasi</p>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Mode gelap sebagai standar untuk kenyamanan mata
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-700 px-3.5 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
          </button>
        </div>
      </section>

      {/* Custom Floating Button (Aksi Cepat) */}
      <section className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-indigo-500" />
          <h2 className="text-base font-semibold">Custom Floating Button (Mobile)</h2>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
            Kemunculan Tombol Melayang (+)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                { id: 'contextual', label: 'Kontekstual Tiap Menu' },
                { id: 'home_only', label: 'Hanya di Home' },
                { id: 'hidden', label: 'Sembunyikan' },
              ] as Array<{ id: FabMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFabMode(opt.id)}
                className={`rounded-xl px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                  fabMode === opt.id
                    ? 'bg-indigo-600 dark:bg-indigo-500 text-white'
                    : 'border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-slate-600 dark:text-zinc-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {fabMode === 'contextual' && (
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            Tiap halaman otomatis menyesuaikan: <strong>Money</strong> (Transaksi, Struk, Split),{' '}
            <strong>Stocks</strong> (Tambah Emiten), <strong>Calendar</strong> (Acara &amp; Siklus),{' '}
            <strong>Workspace</strong> (Note &amp; Ide), dan <strong>Home</strong> memakai aksi pilihan di bawah.
          </p>
        )}

        {fabMode !== 'hidden' && (
          <>
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                Aksi Cepat Pilihan (1 aksi = 1-tap langsung)
              </p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'transaction', label: 'Catat Transaksi' },
                    { id: 'receipt', label: 'Scan Struk OCR' },
                    { id: 'split', label: 'Split Bill' },
                    { id: 'idea', label: 'Tambah Ide' },
                    { id: 'note', label: 'Tulis Note' },
                  ] as Array<{ id: QuickActionKey; label: string }>
                ).map((act) => {
                  const active = fabActions.includes(act.id);
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => toggleFabAction(act.id)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/40'
                          : 'border border-slate-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-400'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {act.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {fabActions.length === 2 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                  Gaya Saat 2 Aksi Dipilih
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'auto', label: '2 Tombol Cepat' },
                      { id: 'sheet', label: '1 Tombol (Pop-up)' },
                    ] as Array<{ id: FabLayout; label: string }>
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setFabLayout(g.id)}
                      className={`rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer ${
                        fabLayout === g.id || (g.id === 'auto' && fabLayout === 'dual')
                          ? 'bg-indigo-600 dark:bg-indigo-500 text-white'
                          : 'border border-slate-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-400'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* PIN Security */}
      <section className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-indigo-500" />
            <h2 className="text-base font-semibold">Kunci PIN Opsional</h2>
          </div>
          {hasPin && (
            <button
              type="button"
              onClick={() => setPinLocked(true)}
              className="rounded-xl bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-500 hover:bg-indigo-500/20 cursor-pointer"
            >
              Kunci Sekarang
            </button>
          )}
        </div>

        <form onSubmit={(e) => void handleSavePin(e, false)} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{4,6}"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="PIN baru (4–6 digit)"
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
            />
            {!isGoogleUser && (
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Konfirmasi password akun"
                className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
              />
            )}
          </div>

          {pinMsg && <p className="text-xs text-emerald-500">{pinMsg}</p>}
          {pinErr && <p className="text-xs text-rose-500">{pinErr}</p>}

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={savingPin || pin.length < 4}
              className="rounded-xl bg-indigo-600 dark:bg-indigo-500 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 cursor-pointer"
            >
              {hasPin ? 'Ubah PIN' : 'Aktifkan PIN'}
            </button>
            {hasPin && (
              <button
                type="button"
                disabled={savingPin || (!isGoogleUser && !currentPassword)}
                onClick={(e) => void handleSavePin(e, true)}
                className="rounded-xl border border-rose-500/30 px-4 py-2 text-sm font-medium text-rose-500 disabled:opacity-40 cursor-pointer"
              >
                Nonaktifkan PIN
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Web Push */}
      <section className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-indigo-500" />
          <h2 className="text-base font-semibold">Notifikasi Web Push (iPhone & Desktop)</h2>
        </div>

        {isIOS && !isStandalone ? (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-500">
            Di iPhone, ketuk ikon <strong>Share → Add to Home Screen</strong> terlebih dahulu lalu
            buka aplikasi dari Home Screen untuk mengaktifkan Web Push.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleEnablePush()}
              className="rounded-xl bg-indigo-600 dark:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Aktifkan Notifikasi Push
            </button>
            <button
              type="button"
              onClick={() => void handleTestPush()}
              className="rounded-xl border border-slate-200 dark:border-zinc-700 px-4 py-2 text-xs font-medium cursor-pointer"
            >
              Kirim Uji Notifikasi
            </button>
          </div>
        )}
        {pushStatus && <p className="text-xs text-slate-500 dark:text-zinc-400">{pushStatus}</p>}
      </section>

      <button
        type="button"
        onClick={() => {
          void signOutFirebase().catch(() => undefined);
          logout();
        }}
        className="inline-flex items-center gap-2 rounded-xl border border-rose-500/30 px-4 py-2.5 text-sm font-medium text-rose-500 hover:bg-rose-500/10 cursor-pointer"
      >
        <LogOut className="h-4 w-4" />
        Keluar dari Akun
      </button>
    </div>
  );
}
