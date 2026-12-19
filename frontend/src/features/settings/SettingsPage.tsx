import { useState, type FormEvent } from 'react';
import {
  Bell,
  Check,
  Lock,
  LogOut,
  Moon,
  Plus,
  SlidersHorizontal,
  Smartphone,
  Sun,
} from 'lucide-react';
import { apiFetch } from '@/api/client';
import { PwaTutorialContent } from '@/components/PwaInstallGuide';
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
            width={44}
            height={44}
            className="h-11 w-11 rounded-full object-cover border border-[#E9E9E7] dark:border-[#2F2F2F]"
          />
        )}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="text-sm text-[#5C5C57] dark:text-[#9B9B97]">
            Akun aktif:{' '}
            <span className="font-medium text-[#1F1F1F] dark:text-[#ECECEC]">
              {displayName || username}
            </span>
            {email ? ` (${email})` : ''}
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-5 space-y-4">
        <h2 className="text-sm font-semibold">Tampilan</h2>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium">Tema Aplikasi</p>
            <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
              Pilih tema terang atau gelap sesuai kenyamanan mata
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="min-h-[44px] md:min-h-[38px] inline-flex items-center gap-2 rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-3.5 py-2 text-sm font-medium hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] transition-colors"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
            {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Tombol Aksi Cepat Mobile</h2>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
            Kemunculan Tombol Melayang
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
                aria-pressed={fabMode === opt.id}
                onClick={() => setFabMode(opt.id)}
                className={`min-h-[44px] md:min-h-[38px] rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  fabMode === opt.id
                    ? 'bg-[#2563EB] text-white'
                    : 'border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {fabMode === 'contextual' && (
          <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] leading-relaxed">
            Tiap halaman otomatis menyesuaikan: <strong>Money</strong> (Transaksi, Struk, Split),{' '}
            <strong>Stocks</strong> (Tambah Emiten), <strong>Calendar</strong> (Acara dan Siklus),{' '}
            <strong>Workspace</strong> (Note dan Ide), dan <strong>Home</strong> memakai aksi pilihan di bawah.
          </p>
        )}

        {fabMode !== 'hidden' && (
          <>
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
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
                      aria-pressed={active}
                      onClick={() => toggleFabAction(act.id)}
                      className={`min-h-[44px] md:min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA] border border-[#2563EB]/40 dark:border-[#60A5FA]/40'
                          : 'border border-[#E9E9E7] dark:border-[#2F2F2F] text-[#5C5C57] dark:text-[#9B9B97]'
                      }`}
                    >
                      {active ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{act.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {fabActions.length === 2 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                  Gaya Saat 2 Aksi Dipilih
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'auto', label: '2 Tombol Cepat' },
                      { id: 'sheet', label: '1 Tombol (Pop-up)' },
                    ] as Array<{ id: FabLayout; label: string }>
                  ).map((g) => {
                    const isSelected = fabLayout === g.id || (g.id === 'auto' && fabLayout === 'dual');
                    return (
                      <button
                        key={g.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setFabLayout(g.id)}
                        className={`min-h-[44px] md:min-h-[38px] rounded-lg px-3 py-2 text-xs font-semibold ${
                          isSelected
                            ? 'bg-[#2563EB] text-white'
                            : 'border border-[#E9E9E7] dark:border-[#2F2F2F] text-[#5C5C57] dark:text-[#9B9B97]'
                        }`}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Kunci PIN Opsional</h2>
          </div>
          {hasPin && (
            <button
              type="button"
              onClick={() => setPinLocked(true)}
              className="min-h-[44px] md:min-h-[34px] rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] px-3 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
            >
              Kunci Sekarang
            </button>
          )}
        </div>

        <form onSubmit={(e) => void handleSavePin(e, false)} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="settings-pin"
                className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1"
              >
                PIN Baru (4-6 digit)
              </label>
              <input
                id="settings-pin"
                type="password"
                inputMode="numeric"
                pattern="\d{4,6}"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                placeholder="Contoh: 123456"
                className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
            </div>
            {!isGoogleUser && (
              <div>
                <label
                  htmlFor="settings-password"
                  className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1"
                >
                  Password Akun Saat Ini
                </label>
                <input
                  id="settings-password"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Konfirmasi password akun"
                  className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                />
              </div>
            )}
          </div>

          {pinMsg && (
            <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {pinMsg}
            </p>
          )}
          {pinErr && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {pinErr}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={savingPin || pin.length < 4}
              className="min-h-[44px] md:min-h-[38px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white disabled:opacity-40 transition-colors"
            >
              {hasPin ? 'Ubah PIN' : 'Aktifkan PIN'}
            </button>
            {hasPin && (
              <button
                type="button"
                disabled={savingPin || (!isGoogleUser && !currentPassword)}
                onClick={(e) => void handleSavePin(e, true)}
                className="min-h-[44px] md:min-h-[38px] rounded-lg border border-rose-600/40 dark:border-rose-400/40 px-4 py-2 text-sm font-medium text-rose-600 dark:text-rose-400 disabled:opacity-40"
              >
                Nonaktifkan PIN
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
          <h2 className="text-sm font-semibold">
            Panduan Pasang Aplikasi PWA (Android &amp; iPhone)
          </h2>
        </div>
        <PwaTutorialContent />
      </section>

      <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Notifikasi Web Push (Android, iPhone &amp; Desktop)</h2>
        </div>

        {isIOS && !isStandalone ? (
          <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-700/30 dark:border-amber-400/30 p-3 text-xs text-amber-800 dark:text-amber-300">
            Di iPhone, ketuk ikon <strong>Share</strong> lalu pilih{' '}
            <strong>Add to Home Screen</strong> terlebih dahulu, kemudian buka aplikasi dari Home Screen untuk mengaktifkan Web Push.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleEnablePush()}
              className="min-h-[44px] md:min-h-[38px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition-colors"
            >
              Aktifkan Notifikasi Push
            </button>
            <button
              type="button"
              onClick={() => void handleTestPush()}
              className="min-h-[44px] md:min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-4 py-2 text-xs font-medium hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
            >
              Kirim Uji Notifikasi
            </button>
          </div>
        )}
        {pushStatus && (
          <p role="status" className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
            {pushStatus}
          </p>
        )}
      </section>

      <button
        type="button"
        onClick={() => {
          void signOutFirebase().catch(() => undefined);
          logout();
        }}
        className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-rose-600/40 dark:border-rose-400/40 px-4 py-2 text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Keluar dari Akun
      </button>
    </div>
  );
}
