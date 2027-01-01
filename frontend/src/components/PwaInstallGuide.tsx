import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  Info,
  X,
} from 'lucide-react';
import { Modal } from '@/components/Modal';
import { useT } from '@/lib/i18n';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    globalDeferredPrompt = e as BeforeInstallPromptEvent;
    promptListeners.forEach((fn) => fn());
  });
  window.addEventListener('appinstalled', () => {
    globalDeferredPrompt = null;
    promptListeners.forEach((fn) => fn());
  });
}

export function usePwaInstallState() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    globalDeferredPrompt,
  );
  const [isStandalone, setIsStandalone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  });

  const isIOS =
    typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);

  useEffect(() => {
    const sync = () => setDeferredPrompt(globalDeferredPrompt);
    promptListeners.add(sync);

    const mq = window.matchMedia('(display-mode: standalone)');
    const onModeChange = () => {
      setIsStandalone(
        mq.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
      );
    };
    mq.addEventListener?.('change', onModeChange);

    return () => {
      promptListeners.delete(sync);
      mq.removeEventListener?.('change', onModeChange);
    };
  }, []);

  const triggerNativeInstall = async (): Promise<boolean> => {
    if (!globalDeferredPrompt) return false;
    await globalDeferredPrompt.prompt();
    const choice = await globalDeferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      globalDeferredPrompt = null;
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isIOS,
    isStandalone,
    canPromptInstall: deferredPrompt !== null,
    triggerNativeInstall,
  };
}

export function PwaTutorialContent() {
  const { isIOS, isStandalone, canPromptInstall, triggerNativeInstall } = usePwaInstallState();
  const [platformTab, setPlatformTab] = useState<'ios' | 'android'>(() =>
    isIOS ? 'ios' : 'android',
  );

  return (
    <div className="space-y-4">
      {isStandalone ? (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-semibold text-emerald-800 dark:text-emerald-300">
              AssistHantu Sudah Berjalan sebagai Aplikasi (PWA)!
            </p>
            <p className="text-emerald-700/90 dark:text-emerald-300/80">
              Anda sudah membukanya dari Layar Utama. Anda tetap bisa melihat panduan di bawah
              jika ingin memasangnya di perangkat lain.
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3.5 text-xs space-y-1">
          <p className="font-semibold flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
            Kenapa dipasang jadi PWA?
          </p>
          <p className="text-[#5C5C57] dark:text-[#9B9B97] leading-relaxed">
            Tampil <strong>layar penuh</strong> tanpa bar alamat browser seperti aplikasi asli,
            ikon muncul langsung di menu HP, lebih cepat dibuka, dan mendukung{' '}
            <strong>notifikasi pengingat</strong>.
          </p>
        </div>
      )}

      {canPromptInstall && !isStandalone && (
        <button
          type="button"
          onClick={() => void triggerNativeInstall()}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors"
        >
          <Download className="h-4 w-4" />
          Instal Aplikasi Otomatis Sekarang (1-Klik)
        </button>
      )}

      {/* Switcher Android vs iPhone */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F7F7F5] dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#2F2F2F] p-1">
        <button
          type="button"
          onClick={() => setPlatformTab('android')}
          className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
            platformTab === 'android'
              ? 'bg-[#2563EB] text-white shadow-xs'
              : 'text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC]'
          }`}
        >
          HP Android (Chrome)
        </button>
        <button
          type="button"
          onClick={() => setPlatformTab('ios')}
          className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
            platformTab === 'ios'
              ? 'bg-[#2563EB] text-white shadow-xs'
              : 'text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC]'
          }`}
        >
          iPhone / iPad (Safari)
        </button>
      </div>

      {platformTab === 'android' ? (
        <div className="space-y-2.5">
          <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.07] px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            <strong>Tips Android:</strong> Buka link AssistHantu lewat{' '}
            <strong>Google Chrome</strong> (jangan lewat browser di dalam WhatsApp/Instagram).
          </div>

          <div className="space-y-2">
            <div className="flex items-start gap-3 rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] p-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-xs font-bold text-white">
                1
              </span>
              <div className="text-xs space-y-1">
                <p className="font-semibold">Ketuk Menu Titik Tiga di Pojok Kanan Atas</p>
                <p className="text-[#5C5C57] dark:text-[#9B9B97] leading-relaxed">
                  Di Google Chrome Android, lihat pojok kanan atas sebelah alamat web lalu ketuk
                  ikon{' '}
                  <span className="inline-flex items-center rounded bg-[#F7F7F5] dark:bg-[#191919] border border-[#D4D4D0] dark:border-[#404040] px-1 py-0.5 align-middle">
                    <MoreVertical className="h-3 w-3" />
                  </span>{' '}
                  <strong>(Titik Tiga)</strong>.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] p-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-xs font-bold text-white">
                2
              </span>
              <div className="text-xs space-y-1">
                <p className="font-semibold">
                  Pilih &ldquo;Instal aplikasi&rdquo; / &ldquo;Tambahkan ke layar utama&rdquo;
                </p>
                <p className="text-[#5C5C57] dark:text-[#9B9B97] leading-relaxed">
                  Cari menu bertuliskan{' '}
                  <span className="inline-flex items-center gap-1 rounded bg-[#F7F7F5] dark:bg-[#191919] border border-[#D4D4D0] dark:border-[#404040] px-1.5 py-0.5 font-medium text-[#1F1F1F] dark:text-[#ECECEC]">
                    <Download className="h-3 w-3 text-[#2563EB]" /> Instal aplikasi
                  </span>{' '}
                  (atau <em>Install app</em> / <em>Add to Home screen</em>).
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] p-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-xs font-bold text-white">
                3
              </span>
              <div className="text-xs space-y-1">
                <p className="font-semibold">Konfirmasi &ldquo;Instal&rdquo; &amp; Buka dari Menu HP</p>
                <p className="text-[#5C5C57] dark:text-[#9B9B97] leading-relaxed">
                  Ketuk tombol <strong>Instal</strong> pada pop-up yang muncul. Tunggu 3–5 detik,
                  dan aplikasi <strong>AssistHantu</strong> akan muncul di layar utama &amp; daftar
                  aplikasi HP Anda seperti aplikasi Play Store!
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.07] px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            <strong>Penting untuk iPhone:</strong> Apple mewajibkan pemasangan PWA dilakukan dari
            browser <strong>Safari</strong> bawaan iPhone.
          </div>

          <div className="space-y-2">
            <div className="flex items-start gap-3 rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] p-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-xs font-bold text-white">
                1
              </span>
              <div className="text-xs space-y-1">
                <p className="font-semibold">Ketuk Tombol Share (Bagikan) di Safari</p>
                <p className="text-[#5C5C57] dark:text-[#9B9B97] leading-relaxed">
                  Buka AssistHantu di <strong>Safari</strong>, lalu ketuk ikon{' '}
                  <span className="inline-flex items-center gap-1 rounded bg-[#F7F7F5] dark:bg-[#191919] border border-[#D4D4D0] dark:border-[#404040] px-1.5 py-0.5 font-medium text-[#1F1F1F] dark:text-[#ECECEC]">
                    <Share className="h-3 w-3 text-[#2563EB]" /> Share
                  </span>{' '}
                  (kotak dengan panah ke atas) di bagian tengah bawah layar Safari.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] p-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-xs font-bold text-white">
                2
              </span>
              <div className="text-xs space-y-1">
                <p className="font-semibold">
                  Pilih &ldquo;Tambah ke Layar Utama&rdquo; (Add to Home Screen)
                </p>
                <p className="text-[#5C5C57] dark:text-[#9B9B97] leading-relaxed">
                  Geser daftar menu ke atas/bawah sampai menemukan menu{' '}
                  <span className="inline-flex items-center gap-1 rounded bg-[#F7F7F5] dark:bg-[#191919] border border-[#D4D4D0] dark:border-[#404040] px-1.5 py-0.5 font-medium text-[#1F1F1F] dark:text-[#ECECEC]">
                    <PlusSquare className="h-3 w-3 text-[#2563EB]" /> Tambah ke Layar Utama
                  </span>{' '}
                  (atau <em>Add to Home Screen</em>), lalu ketuk.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] p-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-xs font-bold text-white">
                3
              </span>
              <div className="text-xs space-y-1">
                <p className="font-semibold">Ketuk &ldquo;Tambah&rdquo; (Add) &amp; Buka dari Home Screen</p>
                <p className="text-[#5C5C57] dark:text-[#9B9B97] leading-relaxed">
                  Ketuk <strong>Tambah</strong> di pojok kanan atas. Ikon{' '}
                  <strong>AssistHantu</strong> kini muncul di <em>Home Screen</em> iPhone Anda,
                  buka dari ikon tersebut agar tampilan layar penuh dan notifikasi iPhone bisa
                  diaktifkan.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function PwaInstallModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cara Pasang Aplikasi (Android & iPhone)"
      maxWidthClass="md:max-w-lg"
    >
      <PwaTutorialContent />
    </Modal>
  );
}

const BANNER_DISMISSED_KEY = 'assisthantu_pwa_banner_dismissed_v1';

export function PwaInstallBanner() {
  const { t } = useT();
  const { isStandalone, canPromptInstall, triggerNativeInstall } = usePwaInstallState();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(BANNER_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [guideOpen, setGuideOpen] = useState(false);

  if (isStandalone || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(BANNER_DISMISSED_KEY, '1');
    } catch {
      // ignore storage error
    }
  };

  return (
    <>
      <section className="relative rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.06] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1 pr-8 sm:pr-0">
          <div className="rounded-xl bg-[#2563EB] p-2 text-white shrink-0">
            <Smartphone className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs sm:text-sm font-semibold leading-snug">
              {t('pwa.bannerTitle')}
            </p>
            <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] leading-relaxed">
              {t('pwa.bannerDesc')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:shrink-0">
          {canPromptInstall && (
            <button
              type="button"
              onClick={() => void triggerNativeInstall()}
              className="flex-1 sm:flex-none min-h-[38px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white transition-colors"
            >
              {t('pwa.installNow')}
            </button>
          )}
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="flex-1 sm:flex-none min-h-[38px] rounded-lg border border-[#2563EB]/40 dark:border-[#60A5FA]/40 bg-[#FFFFFF] dark:bg-[#202020] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] px-3 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] transition-colors"
          >
            {t('pwa.viewGuide')}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={t('pwa.hideBanner')}
            title={t('pwa.hideBanner')}
            className="absolute top-2.5 right-2.5 sm:static inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#5C5C57] dark:text-[#9B9B97] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      <PwaInstallModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </>
  );
}
