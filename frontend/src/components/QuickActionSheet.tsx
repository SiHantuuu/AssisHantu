import {
  CalendarPlus,
  Camera,
  FileText,
  Heart,
  Lightbulb,
  Receipt,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '@/components/Modal';
import { useUIStore, type QuickActionKey } from '@/stores/uiStore';

export const QUICK_ACTION_META: Record<
  QuickActionKey,
  {
    id: QuickActionKey;
    label: string;
    shortLabel: string;
    desc: string;
    icon: typeof Receipt;
    route: string;
  }
> = {
  transaction: {
    id: 'transaction',
    label: 'Catat Transaksi',
    shortLabel: 'Transaksi',
    desc: 'Pemasukan, pengeluaran, atau transfer',
    icon: Receipt,
    route: '/money',
  },
  receipt: {
    id: 'receipt',
    label: 'Scan Struk OCR',
    shortLabel: 'Scan Struk',
    desc: 'Foto struk belanja untuk transaksi atau split bill',
    icon: Camera,
    route: '/money',
  },
  split: {
    id: 'split',
    label: 'Split Bill',
    shortLabel: 'Split Bill',
    desc: 'Bagi tagihan dan catat piutang teman',
    icon: Users,
    route: '/money?tab=split',
  },
  stock_add: {
    id: 'stock_add',
    label: 'Tambah Emiten',
    shortLabel: 'Emiten',
    desc: 'Tambah saham ke watchlist dan alert',
    icon: TrendingUp,
    route: '/stocks',
  },
  event_add: {
    id: 'event_add',
    label: 'Tambah Acara',
    shortLabel: 'Acara',
    desc: 'Catat tanggal penting baru',
    icon: CalendarPlus,
    route: '/calendar',
  },
  period_add: {
    id: 'period_add',
    label: 'Catat Siklus',
    shortLabel: 'Siklus',
    desc: 'Catat tanggal haid dan gejala',
    icon: Heart,
    route: '/calendar',
  },
  idea: {
    id: 'idea',
    label: 'Tambah Ide',
    shortLabel: 'Ide',
    desc: 'Simpan ide baru ke Idea Vault',
    icon: Lightbulb,
    route: '/workspace?tab=ideas',
  },
  note: {
    id: 'note',
    label: 'Tulis Note',
    shortLabel: 'Note',
    desc: 'Buat catatan Markdown cepat',
    icon: FileText,
    route: '/workspace',
  },
};

export function QuickActionSheet({ actions }: { actions?: QuickActionKey[] }) {
  const open = useUIStore((s) => s.quickActionMenuOpen);
  const setOpen = useUIStore((s) => s.setQuickActionMenuOpen);
  const openQuickAction = useUIStore((s) => s.openQuickAction);
  const fabActions = useUIStore((s) => s.fabActions);
  const navigate = useNavigate();

  const keys = actions && actions.length > 0 ? actions : fabActions;

  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Aksi Cepat">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {keys.map((key) => {
          const item = QUICK_ACTION_META[key];
          if (!item) return null;
          const Icon = item.icon;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setOpen(false);
                openQuickAction(item.id);
                navigate(item.route);
              }}
              className="min-h-[56px] flex items-start gap-3 rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] p-3.5 text-left hover:border-[#D4D4D0] dark:hover:border-[#404040] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors"
            >
              <Icon className="h-4 w-4 mt-0.5 shrink-0 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium">{item.label}</p>
                <p className="mt-0.5 text-xs text-[#5C5C57] dark:text-[#9B9B97]">{item.desc}</p>
              </div>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
