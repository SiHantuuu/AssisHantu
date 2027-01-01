import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Briefcase,
  CalendarDays,
  FileText,
  Inbox,
  Lightbulb,
  Receipt,
  Search,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '@/api/client';
import { Modal } from '@/components/Modal';
import { useT } from '@/lib/i18n';

interface SearchResultItem {
  type: 'transaction' | 'note' | 'idea' | 'career' | 'job_listing' | 'event' | 'stock';
  id: number;
  title: string;
  subtitle: string;
  url: string;
}

interface GlobalSearchResponse {
  query: string;
  items: SearchResultItem[];
}

const TYPE_META: Record<
  SearchResultItem['type'],
  { label: string; icon: typeof Search }
> = {
  transaction: { label: 'Transaksi', icon: Receipt },
  note: { label: 'Note', icon: FileText },
  idea: { label: 'Ide', icon: Lightbulb },
  career: { label: 'Lamaran', icon: Briefcase },
  job_listing: { label: 'Loker', icon: Inbox },
  event: { label: 'Acara', icon: CalendarDays },
  stock: { label: 'Saham', icon: TrendingUp },
};

const QUICK_COMMANDS = [
  { label: 'Catat Transaksi Baru', url: '/money?action=transaction' },
  { label: 'Scan Struk Digital', url: '/money?action=receipt' },
  { label: 'Buka Budget Bulanan', url: '/money?tab=budgets' },
  { label: 'Buka Obligasi & Aset Tetap', url: '/money?tab=investments' },
  { label: 'Buka Notes Pintar', url: '/workspace?tab=notes' },
  { label: 'Semua Fitur', url: '/features' },
  { label: 'For Relationship (Love)', url: '/relationship' },
  { label: 'Tools (Alat Lokal)', url: '/tools' },
  { label: 'Watermark KTP (Lokal)', url: '/watermark-ktp' },
  { label: 'Buka Pengaturan & Template', url: '/settings' },
];

export function GlobalSearchModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { t } = useT();
  const [input, setInput] = useState('');
  const [submittedQ, setSubmittedQ] = useState('');

  useEffect(() => {
    if (!open) {
      setInput('');
      setSubmittedQ('');
    }
  }, [open]);

  const { data, isFetching } = useQuery({
    queryKey: ['global-search', submittedQ],
    queryFn: () =>
      apiFetch<GlobalSearchResponse>(`/search?q=${encodeURIComponent(submittedQ)}&limit=5`),
    enabled: open && submittedQ.length > 0,
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmittedQ(input.trim());
  };

  const go = (url: string) => {
    onClose();
    navigate(url);
  };

  return (
    <Modal open={open} onClose={onClose} title={t('nav.globalSearch')} maxWidthClass="md:max-w-lg">
      <div className="space-y-4">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search
              aria-hidden="true"
              className="pointer-events-none h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#5C5C57] dark:text-[#9B9B97]"
            />
            <input
              type="text"
              autoFocus
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('search.placeholder')}
              className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] pl-9 pr-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>
          <button
            type="submit"
            className="min-h-[42px] shrink-0 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
          >
            {t('common.search')}
          </button>
        </form>

        {!submittedQ ? (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C5C57] dark:text-[#9B9B97]">
              Pintasan Cepat
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {QUICK_COMMANDS.map((cmd) => (
                <button
                  key={cmd.url}
                  type="button"
                  onClick={() => go(cmd.url)}
                  className="min-h-[40px] rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] hover:border-[#2563EB]/40 px-3 py-2 text-left text-xs font-medium text-[#1F1F1F] dark:text-[#ECECEC] transition-colors"
                >
                  {cmd.label}
                </button>
              ))}
            </div>
          </div>
        ) : isFetching ? (
          <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] py-4 text-center">
            Mencari "{submittedQ}"...
          </p>
        ) : (data?.items ?? []).length === 0 ? (
          <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] py-4 text-center">
            Tidak ditemukan hasil untuk "{submittedQ}".
          </p>
        ) : (
          <div className="space-y-1.5 max-h-80 overflow-y-auto">
            {(data?.items ?? []).map((item) => {
              const meta = TYPE_META[item.type] ?? TYPE_META.note;
              const Icon = meta.icon;
              return (
                <button
                  key={`${item.type}-${item.id}`}
                  type="button"
                  onClick={() => go(item.url)}
                  className="w-full min-h-[48px] flex items-center gap-3 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] hover:border-[#2563EB]/40 px-3 py-2 text-left transition-colors"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFFFFF] dark:bg-[#202020] border border-[#E9E9E7] dark:border-[#2F2F2F]">
                    <Icon className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{item.title}</p>
                    <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] truncate">
                      {item.subtitle}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] px-2 py-0.5 text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                    {meta.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
