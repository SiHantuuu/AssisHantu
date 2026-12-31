import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  FolderKanban,
  Heart,
  LayoutGrid,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useUIStore, type FeatureFlagKey } from '@/stores/uiStore';

interface FeatureEntry {
  to: string;
  title: string;
  description: string;
  icon: typeof Heart;
  flag?: FeatureFlagKey;
}

const FEATURES: FeatureEntry[] = [
  {
    to: '/relationship',
    title: 'For Relationship (Love)',
    description:
      'Catatan Do & Don\'t, hal penting tentang dia, tanggal spesial, ide kencan, rencana nikah, dan berbagi.',
    icon: Heart,
  },
  {
    to: '/money',
    title: 'Money & Wealth',
    description:
      'Dompet, transaksi cepat, scan struk, budget bulanan, langganan, goals, dan laporan Net Worth.',
    icon: Wallet,
    flag: 'money',
  },
  {
    to: '/stocks',
    title: 'Stocks & IDX',
    description:
      'Pantau saham, grafik interaktif, catatan transaksi beli/jual, dan dividen.',
    icon: TrendingUp,
    flag: 'stocks',
  },
  {
    to: '/calendar',
    title: 'Calendar & Siklus',
    description:
      'Jadwal acara, hari libur, tugas kalender, serta pelacak siklus & log harian.',
    icon: CalendarDays,
    flag: 'calendar',
  },
  {
    to: '/workspace',
    title: 'Aktivitas',
    description:
      'To-Do harian dengan matriks prioritas 4 kuadran, Notes tabel otomatis, Idea Vault, dan Karier.',
    icon: FolderKanban,
    flag: 'workspace',
  },
];

export function FeaturesPage() {
  const featureFlags = useUIStore((s) => s.featureFlags);
  const visibleFeatures = FEATURES.filter((f) => !f.flag || featureFlags[f.flag]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020]">
          <LayoutGrid className="h-5 w-5 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Fitur</h1>
          <p className="text-sm text-[#5C5C57] dark:text-[#9B9B97]">
            Akses semua modul dan fitur utama AssistHantu dari satu tempat.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {visibleFeatures.map((feat) => {
          const Icon = feat.icon;
          return (
            <Link
              key={feat.to}
              to={feat.to}
              className="group rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 flex flex-col justify-between gap-3 hover:border-[#2563EB]/50 dark:hover:border-[#60A5FA]/50 transition-colors"
            >
              <div className="space-y-2">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]">
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-[#1F1F1F] dark:text-[#ECECEC]">
                    {feat.title}
                  </h2>
                  <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] mt-1 leading-relaxed">
                    {feat.description}
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                Buka Fitur
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
