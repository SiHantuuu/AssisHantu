import {
  BarChart3,
  Camera,
  Landmark,
  PieChart,
  Receipt,
  Repeat,
  Target,
  Users,
} from 'lucide-react';
import type { MoneySubTab } from '@/features/money/components/MoneyOverviewTab';
import { useT } from '@/lib/i18n';
import { useUIStore } from '@/stores/uiStore';

interface MoneyFeatureGridProps {
  onNavigateTab: (tab: MoneySubTab) => void;
  onOpenScan: () => void;
  badges?: {
    subscriptions?: number;
    goals?: number;
    debts?: number;
    investments?: number;
  };
}

interface GridAction {
  id: string;
  label: string;
  icon: typeof Receipt;
  colorClass: string;
  badge?: number;
  onClick: () => void;
  visible: boolean;
}

export function MoneyFeatureGrid({
  onNavigateTab,
  onOpenScan,
  badges,
}: MoneyFeatureGridProps) {
  const flags = useUIStore((s) => s.featureFlags);
  const { t } = useT();

  const items: GridAction[] = [
    {
      id: 'transactions',
      label: t('money.grid.history'),
      icon: Receipt,
      colorClass: 'bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]',
      onClick: () => onNavigateTab('transactions'),
      visible: true,
    },
    {
      id: 'budgets',
      label: t('money.grid.budget'),
      icon: PieChart,
      colorClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
      onClick: () => onNavigateTab('budgets'),
      visible: true,
    },
    {
      id: 'goals',
      label: t('money.grid.goals'),
      icon: Target,
      colorClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
      badge: badges?.goals,
      onClick: () => onNavigateTab('goals'),
      visible: flags.money_goals,
    },
    {
      id: 'reports',
      label: t('money.grid.reports'),
      icon: BarChart3,
      colorClass: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
      onClick: () => onNavigateTab('reports'),
      visible: true,
    },
    {
      id: 'subscriptions',
      label: t('money.grid.subscriptions'),
      icon: Repeat,
      colorClass: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
      badge: badges?.subscriptions,
      onClick: () => onNavigateTab('subscriptions'),
      visible: flags.money_subscriptions,
    },
    {
      id: 'split',
      label: t('money.grid.split'),
      icon: Users,
      colorClass: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
      badge: badges?.debts,
      onClick: () => onNavigateTab('split'),
      visible: flags.money_split_debts,
    },
    {
      id: 'investments',
      label: t('money.grid.investments'),
      icon: Landmark,
      colorClass: 'bg-teal-500/10 text-teal-700 dark:text-teal-400',
      badge: badges?.investments,
      onClick: () => onNavigateTab('investments'),
      visible: flags.money_investments,
    },
    {
      id: 'scan',
      label: 'Scan Struk',
      icon: Camera,
      colorClass: 'bg-slate-500/10 text-[#1F1F1F] dark:text-[#ECECEC]',
      onClick: onOpenScan,
      visible: true,
    },
  ];

  const visibleItems = items.filter((item) => item.visible);

  return (
    <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-3.5 sm:p-4 space-y-2.5">
      <div className="flex items-center justify-between px-0.5">
        <p className="text-xs font-semibold text-[#5C5C57] dark:text-[#9B9B97]">
          Semua Fitur Keuangan
        </p>
        <span className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
          {visibleItems.length} menu
        </span>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className="relative flex flex-col items-center justify-center gap-1.5 rounded-xl py-2.5 px-1 hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] active:scale-95 transition-all min-h-[72px]"
            >
              <span
                className={`relative inline-flex h-10 w-10 items-center justify-center rounded-xl ${item.colorClass}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#2563EB] text-white text-[11px] font-bold flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
              </span>
              <span className="text-[11px] font-medium text-[#1F1F1F] dark:text-[#ECECEC] truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
