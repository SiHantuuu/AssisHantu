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
  Plus,
  Receipt,
  Repeat,
  Target,
  Users,
  Wallet,
} from 'lucide-react';
import { Modal } from '@/components/Modal';
import { BudgetsTab } from '@/features/money/components/BudgetsTab';
import { GoalsPlannerTab } from '@/features/money/components/GoalsPlannerTab';
import { InvestmentsTab } from '@/features/money/components/InvestmentsTab';
import { MoneyOverviewTab, type MoneySubTab } from '@/features/money/components/MoneyOverviewTab';
import {
  ReceiptScanModal,
  type SplitBillPrefillData,
} from '@/features/money/components/ReceiptScanModal';
import { ReportsTab } from '@/features/money/components/ReportsTab';
import { SplitDebtsTab } from '@/features/money/components/SplitDebtsTab';
import { SubscriptionsTab } from '@/features/money/components/SubscriptionsTab';
import { TransactionModal } from '@/features/money/components/TransactionModal';
import { TransactionsTab } from '@/features/money/components/TransactionsTab';
import type { DigitalReceiptData } from '@/features/money/digitalReceipt';
import { useUIStore } from '@/stores/uiStore';

const TABS: Array<{ id: MoneySubTab; label: string; desc: string; icon: typeof Wallet }> = [
  { id: 'overview', label: 'Overview & Dompet', desc: 'Ringkasan saldo & per dompet', icon: Wallet },
  { id: 'transactions', label: 'Riwayat Transaksi', desc: 'Semua pemasukan & pengeluaran', icon: Receipt },
  { id: 'budgets', label: 'Budget Bulanan', desc: 'Batas anggaran per kategori', icon: PieChart },
  { id: 'split', label: 'Split & Utang', desc: 'Bagi tagihan & piutang', icon: Users },
  { id: 'subscriptions', label: 'Langganan', desc: 'Tagihan rutin & sinkron Kalender', icon: Repeat },
  { id: 'goals', label: 'Goals & Planner', desc: 'Target harian/mingguan/bulanan/acak', icon: Target },
  { id: 'investments', label: 'Investasi Tetap', desc: 'SBN, deposito, emas', icon: Landmark },
  { id: 'reports', label: 'Laporan & Grafik', desc: 'Cashflow & savings rate', icon: BarChart3 },
];

const VALID_TABS = new Set<string>(TABS.map((t) => t.id));

export function MoneyPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const flags = useUIStore((s) => s.featureFlags);
  const tabParam = searchParams.get('tab') ?? 'overview';
  const actionParam = searchParams.get('action');
  const walletParam = searchParams.get('wallet');
  const initialWalletId = walletParam ? Number(walletParam) : undefined;

  const visibleTabs = TABS.filter((t) => {
    if (t.id === 'split') return flags.money_split_debts;
    if (t.id === 'subscriptions') return flags.money_subscriptions;
    if (t.id === 'goals') return flags.money_goals;
    if (t.id === 'investments') return flags.money_investments;
    return true;
  });
  const visibleTabIds = new Set<string>(visibleTabs.map((t) => t.id));

  const activeTab: MoneySubTab =
    VALID_TABS.has(tabParam) && visibleTabIds.has(tabParam)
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
  const [splitPrefill, setSplitPrefill] = useState<SplitBillPrefillData | null>(null);
  const [txDefaults, setTxDefaults] = useState<{
    note: string;
    amount: string;
    date: string;
    categoryHint: string | null;
    receiptUrl: string | null;
    digitalReceipt: DigitalReceiptData | null;
  }>({
    note: '',
    amount: '',
    date: '',
    categoryHint: null,
    receiptUrl: null,
    digitalReceipt: null,
  });

  const activeQuickAction = useUIStore((s) => s.activeQuickAction);
  const openQuickAction = useUIStore((s) => s.openQuickAction);

  useEffect(() => {
    if (actionParam === 'transaction') {
      setTxModalOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    } else if (actionParam === 'receipt') {
      setScanModalOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    }
  }, [actionParam, searchParams, setSearchParams]);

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
      <div className="hidden md:flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Money &amp; Wealth</h1>
          <p className="text-sm text-[#5C5C57] dark:text-[#9B9B97]">
            Kelola dompet, transaksi terintegrasi, struk digital, langganan, dan target tabungan
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setScanModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#202020] px-3.5 py-2 text-xs font-semibold hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] transition-colors"
          >
            <Camera className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
            Import / Scan Struk
          </button>
          <button
            type="button"
            onClick={() => setTxModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Transaksi
          </button>
        </div>
      </div>

      <div className="hidden md:flex flex-wrap gap-1.5">
        {visibleTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === t.id
                ? 'bg-[#2563EB] text-white'
                : 'border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] text-[#5C5C57] dark:text-[#9B9B97] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="md:hidden">
        {activeTab === 'overview' ? (
          <div>
            <p className="text-2xl font-semibold tracking-tight" role="heading" aria-level={1}>
              Money &amp; Wealth
            </p>
            <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
              Ringkasan saldo, arus kas, dan dompet
            </p>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] px-3 py-2">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Kembali</span>
            </button>
            <span className="text-sm font-bold truncate">{currentTabLabel}</span>
            <button
              type="button"
              onClick={() => setMenuSheetOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 text-[11px] font-semibold active:scale-95 transition-transform"
            >
              <span>Menu</span>
              <ChevronDown className="h-3.5 w-3.5 text-[#5C5C57] dark:text-[#9B9B97]" />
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
        {activeTab === 'split' && (
          <SplitDebtsTab
            prefillData={splitPrefill}
            onConsumePrefill={() => setSplitPrefill(null)}
          />
        )}
        {activeTab === 'subscriptions' && <SubscriptionsTab />}
        {activeTab === 'goals' && <GoalsPlannerTab />}
        {activeTab === 'investments' && <InvestmentsTab />}
        {activeTab === 'reports' && <ReportsTab />}
      </div>

      <Modal
        open={menuSheetOpen}
        onClose={() => setMenuSheetOpen(false)}
        title="Menu Keuangan"
      >
        <div className="grid grid-cols-1 gap-2">
          {visibleTabs.map((t) => {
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
                className={`flex items-center justify-between rounded-2xl px-3.5 py-3 text-left transition-all active:scale-[0.98] ${
                  isSelected
                    ? 'bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                    : 'border border-slate-200 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-950/60 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`rounded-xl p-2 shrink-0 ${
                      isSelected
                        ? 'bg-[#2563EB] text-white'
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
                {isSelected && <Check className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />}
              </button>
            );
          })}
        </div>
      </Modal>

      <TransactionModal
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setTxDefaults({
            note: '',
            amount: '',
            date: '',
            categoryHint: null,
            receiptUrl: null,
            digitalReceipt: null,
          });
        }}
        defaultNote={txDefaults.note}
        defaultAmount={txDefaults.amount}
        defaultDate={txDefaults.date}
        defaultCategoryHint={txDefaults.categoryHint}
        defaultReceiptUrl={txDefaults.receiptUrl}
        defaultDigitalReceipt={txDefaults.digitalReceipt}
      />

      <ReceiptScanModal
        open={scanModalOpen}
        onClose={() => setScanModalOpen(false)}
        onProceedToTransaction={(data) => {
          setTxDefaults({
            note: data.note,
            amount: data.amount,
            date: data.date || '',
            categoryHint: data.categoryHint ?? null,
            receiptUrl: data.receiptUrl,
            digitalReceipt: data.digitalReceipt,
          });
          setTxModalOpen(true);
        }}
        onProceedToSplitBill={(splitData) => {
          setSplitPrefill(splitData);
          setActiveTab('split');
        }}
      />
    </div>
  );
}
