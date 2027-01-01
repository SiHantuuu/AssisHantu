import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Compass, X } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { useUIStore, type AppTemplateId } from '@/stores/uiStore';

interface TourStepDef {
  selector: string;
  title: string;
  description: string;
  openQuickMenu?: boolean;
}

const TEMPLATE_NAV_SUMMARY: Record<AppTemplateId, { title: string; description: string }> = {
  finance_focus: {
    title: 'Menu Utama: Fokus Keuangan',
    description:
      'Semua fitur keuangan ada di sini: Dompet & Saldo, Riwayat Transaksi, Budget Bulanan, Rencana (Goals, Langganan, Utang, Obligasi), serta Laporan & Grafik Net Worth.',
  },
  wealth_investor: {
    title: 'Menu Utama: Investor & Kekayaan',
    description:
      'Pantau ringkasan Net Worth di Home, kelola arus kas & obligasi di Money, serta pantau saham IDX, transaksi beli/jual, dan dividen di Stocks.',
  },
  productivity_career: {
    title: 'Menu Utama: Produktivitas & Karier',
    description:
      'Lihat agenda harian di Home, atur jadwal & tugas di Calendar, dan kelola catatan pintar, Idea Vault, daftar loker, serta lamaran kerja di Workspace.',
  },
  daily_life: {
    title: 'Menu Utama: Kehidupan Sehari-hari',
    description:
      'Ringkasan harian di Home, catat pengeluaran & budget di Money, agenda + pelacak siklus di Calendar, dan catatan belanja otomatis di Workspace.',
  },
  all_in_one: {
    title: 'Menu Navigasi Utama',
    description:
      'Berpindah cepat antara Home (ringkasan), Money (keuangan), Stocks (saham), Calendar (jadwal & siklus), dan Aktivitas (To-Do, catatan & karier). Urutan menu bawah bisa diatur sendiri di Settings.',
  },
};

function getTemplateTourSteps(templateId: AppTemplateId): TourStepDef[] {
  const navCopy = TEMPLATE_NAV_SUMMARY[templateId] ?? TEMPLATE_NAV_SUMMARY.all_in_one;
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;

  return [
    {
      selector: '[data-tour="tour-bottom-nav"]',
      title: navCopy.title,
      description: navCopy.description,
    },
    {
      selector: '[data-tour="tour-fab"]',
      title: 'Tombol Aksi Cepat (+)',
      description:
        'Catat transaksi, scan struk, atau tambah catatan dari halaman mana saja dengan satu ketukan.',
    },
    {
      selector: '[data-tour="tour-header-search"]',
      title: 'Pencarian Global',
      description:
        'Cari transaksi, catatan, saham, atau lompat ke fitur apa pun secara instan.',
    },
    isMobile
      ? {
          selector: '[data-tour="tour-quick-menu-panel"]',
          title: 'Menu Cepat (Kanan Atas)',
          description:
            'Kumpulan kontrol cepat: Samarkan Angka, Tema Dark/Light, halaman Fitur (termasuk For Relationship), Tools, dan Settings untuk mengatur menu bawah.',
          openQuickMenu: true,
        }
      : {
          selector: '[data-tour="tour-header-menu"]',
          title: 'Pengaturan & Kustomisasi',
          description:
            'Buka Settings untuk mengganti template fokus, mengatur menu bawah HP, notifikasi, serta ekspor/impor data.',
        },
  ];
}

function findVisibleTarget(selector: string): HTMLElement | null {
  const els = document.querySelectorAll<HTMLElement>(selector);
  for (const el of els) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return el;
    }
  }
  return null;
}

function setQuickMenuOpen(open: boolean) {
  window.dispatchEvent(new CustomEvent('assisthantu:tour-quick-menu', { detail: { open } }));
}

export function OnboardingTour() {
  const tourActive = useUIStore((s) => s.tourActive);
  const stopTour = useUIStore((s) => s.stopTour);
  const appTemplate = useUIStore((s) => s.appTemplate);
  const { t } = useT();

  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);

  const activeSteps = useMemo(() => {
    if (!tourActive) return [];
    const rawSteps = getTemplateTourSteps(appTemplate);
    return rawSteps.filter((step) => {
      if (step.openQuickMenu) {
        return findVisibleTarget('[data-tour="tour-header-menu"]') !== null;
      }
      return findVisibleTarget(step.selector) !== null;
    });
  }, [tourActive, appTemplate]);

  useEffect(() => {
    if (!tourActive) {
      setStepIdx(0);
      setTargetRect(null);
      setQuickMenuOpen(false);
      return;
    }
    if (activeSteps.length === 0) {
      stopTour(true);
      return;
    }
    const clampedIdx = Math.min(stepIdx, activeSteps.length - 1);
    const current = activeSteps[clampedIdx];

    setQuickMenuOpen(Boolean(current.openQuickMenu));

    let cancelled = false;
    const measure = () => {
      if (cancelled) return;
      const el = findVisibleTarget(current.selector);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setTargetRect(r);
      }
    };

    const t1 = window.setTimeout(measure, current.openQuickMenu ? 80 : 30);
    const t2 = window.setTimeout(measure, 200);

    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelled = true;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [tourActive, stepIdx, activeSteps, stopTour]);

  if (!tourActive || activeSteps.length === 0 || !targetRect) {
    return null;
  }

  const currentStep = activeSteps[Math.min(stepIdx, activeSteps.length - 1)];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx >= activeSteps.length - 1;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  const placeAbove = targetRect.top > vh * 0.55;
  const cardWidth = Math.min(320, vw - 32);
  const idealLeft = targetRect.left + targetRect.width / 2 - cardWidth / 2;
  const clampedLeft = Math.max(16, Math.min(vw - cardWidth - 16, idealLeft));

  const pad = 6;
  const boxTop = Math.max(4, targetRect.top - pad);
  const boxLeft = Math.max(4, targetRect.left - pad);
  const boxWidth = targetRect.width + pad * 2;
  const boxHeight = targetRect.height + pad * 2;

  const handleClose = () => {
    setQuickMenuOpen(false);
    stopTour(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('tour.aria')}
      className="fixed inset-0 z-[90]"
    >
      <div
        className="fixed inset-0 bg-transparent"
        onClick={handleClose}
        aria-hidden="true"
      />

      <div
        aria-hidden="true"
        className="fixed pointer-events-none rounded-xl border-2 border-[#60A5FA] transition-all duration-200"
        style={{
          top: boxTop,
          left: boxLeft,
          width: boxWidth,
          height: boxHeight,
          boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.58)',
        }}
      />

      <div
        className="fixed rounded-2xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 shadow-xl space-y-3 transition-all duration-200"
        style={{
          width: cardWidth,
          left: clampedLeft,
          ...(placeAbove
            ? { bottom: Math.max(16, vh - boxTop + 12) }
            : { top: Math.min(vh - 190, boxTop + boxHeight + 12) }),
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-semibold text-[#5C5C57] dark:text-[#9B9B97]">
              {t('tour.stepLabel')} {stepIdx + 1} / {activeSteps.length}
            </span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={t('common.close')}
            className="rounded-md p-1 text-[#5C5C57] dark:text-[#9B9B97] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-1">
          <h3 className="text-sm font-bold text-[#1F1F1F] dark:text-[#ECECEC]">
            {currentStep.title}
          </h3>
          <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] leading-relaxed">
            {currentStep.description}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={handleClose}
            className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC] px-1 py-1"
          >
            {t('common.skip')}
          </button>
          <div className="flex items-center gap-1.5">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-2.5 py-1 text-xs font-medium"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                {t('common.back')}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  handleClose();
                } else {
                  setStepIdx((i) => i + 1);
                }
              }}
              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-1 text-xs font-semibold text-white transition-colors"
            >
              {isLast ? 'Selesai' : 'Lanjut'}
              {!isLast && <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
