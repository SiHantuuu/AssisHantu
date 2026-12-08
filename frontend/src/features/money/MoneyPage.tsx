import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  Camera,
  Check,
  ChevronDown,
  Landmark,
  PieChart,
  Receipt,
  Repeat,
  Target,
  Users,
  Wallet,
} from 'lucide-react';
import { Modal } from '@/components/Modal';
import { MoneyOverviewTab, type MoneySubTab } from '@/features/money/components/MoneyOverviewTab';
import { TransactionsTab } from '@/features/money/components/TransactionsTab';
import { BudgetsTab } from '@/features/money/components/BudgetsTab';
import { ReportsTab } from '@/features/money/components/ReportsTab';
import { SplitDebtsTab } from '@/features/money/components/SplitDebtsTab';
import { SubscriptionsTab } from '@/features/money/components/SubscriptionsTab';
import { GoalsPlannerTab } from '@/features/money/components/GoalsPlannerTab';
import { InvestmentsTab } from '@/features/money/components/InvestmentsTab';
import { TransactionModal } from '@/features/money/components/TransactionModal';
import { ReceiptScanModal } from '@/features/money/components/ReceiptScanModal';
import { useUIStore } from '@/stores/uiStore';

const TABS: Array<{ id: MoneySubTab; label: string; desc: string; icon: typeof Wallet }> = [
  { id: 'overview', label: 'Overview & Dompet', desc: 'Ringkasan saldo & per dompet', icon: Wallet },
  { id: 'transactions', label: 'Riwayat Transaksi', desc: 'Semua pemasukan & pengeluaran', icon: Receipt },
  { id: 'budgets', label: 'Budget Bulanan', desc: 'Batas anggaran per kategori', icon: PieChart },
  { id: 'split', label: 'Split & Utang', desc: 'Bagi tagihan & piutang', icon: Users },
  { id: 'subscriptions', label: 'Langganan', desc: 'Tagihan rutin & pengingat H-2', icon: Repeat },
  { id: 'goals', label: 'Goals & Planner', desc: 'Target tabungan & analisis', icon: Target },
  { id: 'investments', label: 'Investasi Tetap', desc: 'SBN, deposito, emas', icon: Landmark },
  { id: 'reports', label: 'Laporan & Grafik', desc: 'Cashflow & savings rate', icon: BarChart3 },
];

const VALID_TABS = new Set<string>(TABS.map((t) => t.id));

export function MoneyPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') ?? 'overview';
  const walletParam = searchParams.get('wallet');
  const initialWalletId = walletParam ? Number(walletParam) : undefined;

  const activeTab: MoneySubTab = VALID_TABS.has(tabParam)
    ? (tabParam as MoneySubTab)
    : 'overview';

  const setActiveTab = (tab: MoneySubTab, walletId?: number) => {
    if (tab === 'overview') {
      setSearchParams({});
    } else if (walletId) {
      setSearchParams({ tab, wallet: String(walletId) });
    } else {
      setSearchParams({ tab });
    }
  };

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [menuSheetOpen, setMenuSheetOpen] = useState(false);
  const [txDefaults, setTxDefaults] = useState<{
    note: string;
    amount: string;
    receiptUrl: string | null;
  }>({ note: '', amount: '', receiptUrl: null });

  const activeQuickAction = useUIStore((s) => s.activeQuickAction);
  const openQuickAction = useUIStore((s) => s.openQuickAction);

  useEffect(() => {
    if (activeQuickAction === 'transaction') {
      setTxModalOpen(true);
      openQuickAction(null);
    } else if (activeQuickAction === 'receipt') {
      setScanModalOpen(true);
      openQuickAction(null);
    } else if (activeQuickAction === 'split') {
      setActiveTab('split');
      openQuickAction(null);
    }
  }, [activeQuickAction, openQuickAction]);

  const currentTabLabel = TABS.find((t) => t.id === activeTab)?.label ?? 'Money & Wealth';

  return (
    <div className="space-y-5">
      {/* Desktop Header */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Money & Wealth</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Kelola dompet, transaksi, split bill, langganan, target tabungan, dan investasi
          </p>
        </div>
        <button
          type="button"
          onClick={() => setScanModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-zinc-800 active:scale-95 transition-all cursor-pointer"
        >
          <Camera className="h-4 w-4 text-indigo-500" />
          Scan Struk
        </button>
      </div>

      {/* Desktop Sub-Nav (all visible, 1-click) */}
      <div className="hidden md:flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all duration-200 active:scale-95 cursor-pointer ${
              activeTab === t.id
                ? 'bg-indigo-600 dark:bg-indigo-500 text-white shadow-sm'
                : 'border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Mobile Header: Hub vs Drill-Down Sub-Header */}
      <div className="md:hidden">
        {activeTab === 'overview' ? (
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Money & Wealth</h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Ringkasan saldo, arus kas & dompet
            </p>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1 text-xs font-semibold text-indigo-500 active:scale-95 transition-transform cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Kembali</span>
            </button>
            <span className="text-sm font-bold truncate">{currentTabLabel}</span>
            <button
              type="button"
              onClick={() => setMenuSheetOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 text-[11px] font-semibold active:scale-95 transition-transform cursor-pointer"
            >
              <span>Menu</span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>
          </div>
        )}
      </div>

      <div key={activeTab} className="animate-ios-view">
        {activeTab === 'overview' && (
          <MoneyOverviewTab
            onOpenNewTx={() => setTxModalOpen(true)}
            onOpenScan={() => setScanModalOpen(true)}
            onOpenMenu={() => setMenuSheetOpen(true)}
            onNavigateTab={setActiveTab}
          />
        )}
        {activeTab === 'transactions' && (
          <TransactionsTab
            onOpenNewTx={() => setTxModalOpen(true)}
            initialWalletId={initialWalletId}
          />
        )}
        {activeTab === 'budgets' && <BudgetsTab />}
        {activeTab === 'split' && <SplitDebtsTab />}
        {activeTab === 'subscriptions' && <SubscriptionsTab />}
        {activeTab === 'goals' && <GoalsPlannerTab />}
        {activeTab === 'investments' && <InvestmentsTab />}
        {activeTab === 'reports' && <ReportsTab />}
      </div>

      {/* Smooth Bottom Sheet Menu Switcher */}
      <Modal
        open={menuSheetOpen}
        onClose={() => setMenuSheetOpen(false)}
        title="Menu Keuangan"
      >
        <div className="grid grid-cols-1 gap-2">
          {TABS.map((t) => {
            const isSelected = activeTab === t.id;
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTab(t.id);
                  setMenuSheetOpen(false);
                }}
                className={`flex items-center justify-between rounded-2xl px-3.5 py-3 text-left transition-all active:scale-[0.98] cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                    : 'border border-slate-200 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-950/60 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`rounded-xl p-2 shrink-0 ${
                      isSelected
                        ? 'bg-indigo-500 text-white'
                        : 'bg-slate-200/70 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{t.label}</p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                      {t.desc}
                    </p>
                  </div>
                </div>
                {isSelected && <Check className="h-4 w-4 text-indigo-500 shrink-0" />}
              </button>
            );
          })}
        </div>
      </Modal>

      <TransactionModal
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setTxDefaults({ note: '', amount: '', receiptUrl: null });
        }}
        defaultNote={txDefaults.note}
        defaultAmount={txDefaults.amount}
        defaultReceiptUrl={txDefaults.receiptUrl}
      />

      <ReceiptScanModal
        open={scanModalOpen}
        onClose={() => setScanModalOpen(false)}
        onProceedToTransaction={(data) => {
          setTxDefaults({ note: data.note, amount: data.amount, receiptUrl: data.receiptUrl });
          setTxModalOpen(true);
        }}
      />
    </div>
  );
}
