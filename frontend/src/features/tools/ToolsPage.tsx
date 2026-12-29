import { Link } from 'react-router-dom';
import { ArrowRight, Download, Heart, ShieldCheck, Wrench } from 'lucide-react';

const TOOLS = [
  {
    to: '/relationship',
    title: 'For Relationship (Love)',
    description:
      'Catatan Do & Don\'t, hal penting tentang dia, tanggal spesial, ide kencan, budget nikah, dan kalkulator kehamilan.',
    icon: Heart,
    badge: 'Pribadi',
  },
  {
    to: '/watermark-ktp',
    title: 'Watermark KTP (Lokal)',
    description:
      'Tambahkan watermark tanggal & keperluan pada foto KTP langsung di perangkat Anda tanpa mengunggah ke server.',
    icon: ShieldCheck,
    badge: 'Lokal & Privat',
  },
  {
    to: '/settings',
    title: 'Ekspor, Impor CSV & Backup',
    description:
      'Unduh transaksi ke CSV, simpan backup JSON penuh, atau impor mutasi bank/e-wallet dengan pemetaan kolom.',
    icon: Download,
    badge: 'Data',
  },
];

export function ToolsPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020]">
          <Wrench className="h-5 w-5 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tools</h1>
          <p className="text-sm text-[#5C5C57] dark:text-[#9B9B97]">
            Kumpulan alat bantu lokal dan utilitas cepat di desktop maupun HP.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          return (
            <Link
              key={tool.to}
              to={tool.to}
              className="group rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 flex flex-col justify-between gap-3 hover:border-[#2563EB]/50 dark:hover:border-[#60A5FA]/50 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]">
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  </span>
                  <span className="rounded-md border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-2 py-0.5 text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                    {tool.badge}
                  </span>
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#1F1F1F] dark:text-[#ECECEC]">
                    {tool.title}
                  </h2>
                  <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] mt-1 leading-relaxed">
                    {tool.description}
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                Buka Alat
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
