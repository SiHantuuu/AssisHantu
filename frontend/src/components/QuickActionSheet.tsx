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
    color: string;
    route: string;
  }
> = {
  transaction: {
    id: 'transaction',
    label: 'Catat Transaksi',
    shortLabel: 'Transaksi',
    desc: 'Pemasukan, pengeluaran, atau transfer',
    icon: Receipt,
    color: 'text-emerald-500 bg-emerald-500/10',
    route: '/money',
  },
  receipt: {
    id: 'receipt',
    label: 'Scan Struk OCR',
    shortLabel: 'Scan Struk',
    desc: 'Foto struk belanja -> transaksi / split bill',
    icon: Camera,
    color: 'text-indigo-500 bg-indigo-500/10',
    route: '/money',
  },
  split: {
    id: 'split',
    label: 'Split Bill',
    shortLabel: 'Split Bill',
    desc: 'Bagi tagihan & catat piutang teman',
    icon: Users,
    color: 'text-violet-500 bg-violet-500/10',
    route: '/money?tab=split',
  },
  stock_add: {
    id: 'stock_add',
    label: 'Tambah Emiten',
    shortLabel: 'Emiten',
    desc: 'Tambah saham ke watchlist & alert',
    icon: TrendingUp,
    color: 'text-emerald-500 bg-emerald-500/10',
    route: '/stocks',
  },
  event_add: {
    id: 'event_add',
    label: 'Tambah Acara',
    shortLabel: 'Acara',
    desc: 'Catat tanggal penting baru',
    icon: CalendarPlus,
    color: 'text-indigo-500 bg-indigo-500/10',
    route: '/calendar',
  },
  period_add: {
    id: 'period_add',
    label: 'Catat Siklus',
    shortLabel: 'Siklus',
    desc: 'Catat tanggal haid & gejala',
    icon: Heart,
    color: 'text-rose-500 bg-rose-500/10',
    route: '/calendar',
  },
  idea: {
    id: 'idea',
    label: 'Tambah Ide',
    shortLabel: 'Ide',
    desc: 'Simpan ide baru ke Idea Vault',
    icon: Lightbulb,
    color: 'text-amber-500 bg-amber-500/10',
    route: '/workspace',
  },
  note: {
    id: 'note',
    label: 'Tulis Note',
    shortLabel: 'Note',
    desc: 'Buat catatan Markdown cepat',
    icon: FileText,
    color: 'text-sky-500 bg-sky-500/10',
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
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {keys.map((key) => {
          const item = QUICK_ACTION_META[key];
          if (!item) return null;
          const Icon = item.icon;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                openQuickAction(item.id);
                navigate(item.route);
              }}
              className="flex items-start gap-3 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 p-4 text-left hover:border-indigo-500/50 active:scale-[0.98] transition-all cursor-pointer"
            >
              <div className={`rounded-xl p-2.5 ${item.color}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold">{item.label}</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">{item.desc}</p>
              </div>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
