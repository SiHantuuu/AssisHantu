import { useQuery } from '@tanstack/react-query';
import {
  Briefcase,
  CalendarDays,
  Camera,
  CheckCircle2,
  CheckSquare,
  FileText,
  Flame,
  Heart,
  Layers,
  Lightbulb,
  Pencil,
  Receipt,
  Repeat,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '@/api/client';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { PwaInstallBanner } from '@/components/PwaInstallGuide';
import { CardSkeleton, ErrorState } from '@/components/StateViews';
import { getAppTemplateConfig } from '@/lib/appTemplates';
import { formatDateID, formatIDR, formatUSD } from '@/lib/formatters';
import { useT } from '@/lib/i18n';
import { useUIStore } from '@/stores/uiStore';

interface DashboardSummary {
  net_worth: string;
  liquid_balance: string;
  fixed_investment_principal?: string;
  fixed_investment_return?: string;
  fixed_investment_total: string;
  stock_portfolio_idr: string;
  monthly_income: string;
  monthly_expense: string;
  savings_rate_percent: number;
  period_status: string;
  upcoming_events: Array<{
    id: number;
    title: string;
    start_time: string;
    days_left: number;
  }>;
  mini_watchlist: Array<{
    symbol: string;
    current_price: string | null;
    change_percent: string;
    currency: string | null;
  }>;
}

interface TodoMiniItem {
  id: number;
  title: string;
  quadrant: 'do_now' | 'schedule' | 'quick_win' | 'later';
  completed: boolean;
}

interface TodoMiniResponse {
  date: string;
  completed_count: number;
  total_count: number;
  streak_days: number;
  items: TodoMiniItem[];
}

interface GoalMini {
  id: number;
  name: string;
  target_amount: string;
  current_amount: string;
  deadline: string;
  status: 'active' | 'achieved' | 'paused';
  progress_percent: number;
}

interface SubscriptionMiniList {
  items: Array<{
    id: number;
    name: string;
    amount: string;
    billing_cycle: 'weekly' | 'monthly' | 'yearly';
    next_billing_date: string;
    is_active: boolean;
  }>;
  monthly_equivalent_total: string;
  yearly_equivalent_total: string;
}

interface CareerMiniList {
  items: Array<{
    id: number;
    company_name: string;
    role_title: string;
    application_stage: string;
  }>;
  summary: {
    total: number;
    reached_out: number;
    not_reached_out: number;
    needs_followup_7d: number;
    interview: number;
  };
}

interface MetalPricesMini {
  gold_idr_per_gram: number | null;
  silver_idr_per_gram: number | null;
}

const QUADRANT_BADGE: Record<TodoMiniItem['quadrant'], { label: string; cls: string }> = {
  do_now: {
    label: 'Sekarang',
    cls: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20',
  },
  schedule: {
    label: 'Jadwal',
    cls: 'text-[#2563EB] dark:text-[#60A5FA] bg-[#2563EB]/10 border-[#2563EB]/20',
  },
  quick_win: {
    label: 'Cepat',
    cls: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  later: {
    label: 'Nanti',
    cls: 'text-[#5C5C57] dark:text-[#9B9B97] bg-[#F7F7F5] dark:bg-[#191919] border-[#E9E9E7] dark:border-[#2F2F2F]',
  },
};

function todayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function DashboardPage() {
  const navigate = useNavigate();
  const openQuickAction = useUIStore((s) => s.openQuickAction);
  const flags = useUIStore((s) => s.featureFlags);
  const appTemplate = useUIStore((s) => s.appTemplate);
  const setTemplateModalOpen = useUIStore((s) => s.setTemplateModalOpen);
  const userProfile = useUIStore((s) => s.userProfile);
  const setProfileModalOpen = useUIStore((s) => s.setProfileModalOpen);
  const { t } = useT();

  const templateCfg = getAppTemplateConfig(appTemplate);
  const greetingName = userProfile.nickname.trim();
  const hour = new Date().getHours();
  const timeGreeting =
    hour < 11
      ? t('greeting.morning')
      : hour < 15
        ? t('greeting.afternoon')
        : hour < 19
          ? t('greeting.evening')
          : t('greeting.night');

  const today = todayISO();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<DashboardSummary>('/dashboard/summary'),
  });

  const { data: todos } = useQuery({
    queryKey: ['todos', today],
    queryFn: () => apiFetch<TodoMiniResponse>(`/todos?date=${today}`),
    enabled: flags.workspace,
    staleTime: 60_000,
  });

  const { data: goals } = useQuery({
    queryKey: ['saving-goals'],
    queryFn: () => apiFetch<GoalMini[]>('/saving-goals'),
    enabled: flags.money && flags.money_goals,
    staleTime: 2 * 60_000,
  });

  const { data: subscriptions } = useQuery({
    queryKey: ['subscriptions'],
    queryFn: () => apiFetch<SubscriptionMiniList>('/subscriptions'),
    enabled: flags.money && flags.money_subscriptions,
    staleTime: 2 * 60_000,
  });

  const { data: career } = useQuery({
    queryKey: ['career-applications', 'dashboard'],
    queryFn: () => apiFetch<CareerMiniList>('/career/applications?limit=4'),
    enabled: flags.workspace && flags.career_tracker,
    staleTime: 2 * 60_000,
  });

  const { data: metalPrices } = useQuery({
    queryKey: ['metal-prices'],
    queryFn: () => apiFetch<MetalPricesMini>('/fixed-investments/metal-prices'),
    enabled: flags.money && flags.money_investments,
    staleTime: 10 * 60_000,
  });

  if (isLoading) {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <CardSkeleton label="Memuat metrik..." />
          <CardSkeleton label="Memuat arus kas..." />
          <CardSkeleton label="Memuat aset..." />
          <CardSkeleton label="Memuat progres..." />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          <CardSkeleton label="Memuat widget..." />
          <CardSkeleton label="Memuat agenda..." />
          <CardSkeleton label="Memuat watchlist..." />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return <ErrorState onRetry={() => void refetch()} />;
  }

  const isProductivityMode = appTemplate === 'productivity_career';
  const isDailyMode = appTemplate === 'daily_life';
  const isWealthMode = appTemplate === 'wealth_investor';
  const isFinanceMode = appTemplate === 'finance_focus';

  const liquidNum = Math.max(0, Number(data.liquid_balance) || 0);
  const fixedNum = Math.max(0, Number(data.fixed_investment_total) || 0);
  const stockNum = Math.max(0, Number(data.stock_portfolio_idr) || 0);
  const totalAlloc = liquidNum + fixedNum + stockNum;
  const liquidPct = totalAlloc > 0 ? (liquidNum / totalAlloc) * 100 : 0;
  const fixedPct = totalAlloc > 0 ? (fixedNum / totalAlloc) * 100 : 0;
  const stockPct = totalAlloc > 0 ? (stockNum / totalAlloc) * 100 : 0;

  const incomeNum = Math.max(0, Number(data.monthly_income) || 0);
  const expenseNum = Math.max(0, Number(data.monthly_expense) || 0);
  const netCashflow = incomeNum - expenseNum;
  const cashflowRatio = incomeNum > 0 ? Math.min(100, Math.round((expenseNum / incomeNum) * 100)) : 0;

  const todoDone = todos?.completed_count ?? 0;
  const todoTotal = todos?.total_count ?? 0;
  const todoPct = todoTotal > 0 ? Math.round((todoDone / todoTotal) * 100) : 0;
  const pendingTodos = (todos?.items ?? [])
    .filter((t) => !t.completed)
    .sort((a, b) => {
      const rank = { do_now: 0, schedule: 1, quick_win: 2, later: 3 };
      return rank[a.quadrant] - rank[b.quadrant];
    })
    .slice(0, 4);

  const activeGoals = (goals ?? []).filter((g) => g.status === 'active').slice(0, 3);
  const upcomingSubs = (subscriptions?.items ?? [])
    .filter((s) => s.is_active)
    .sort((a, b) => a.next_billing_date.localeCompare(b.next_billing_date))
    .slice(0, 3);

  // Reusable dense widgets
  const TodoCard = flags.workspace && (
    <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-3.5 space-y-2.5 flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <CheckSquare className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
          <h2 className="text-xs font-semibold truncate">{t('home.todoToday')}</h2>
          <span className="text-[11px] font-semibold tabular-nums text-[#5C5C57] dark:text-[#9B9B97]">
            {todoDone}/{todoTotal}
          </span>
        </div>
        <Link
          to="/workspace?tab=todos"
          className="text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline shrink-0"
        >
          {t('common.open')}
        </Link>
      </div>
      {todoTotal > 0 && (
        <div className="h-1.5 w-full rounded-full bg-[#E9E9E7] dark:bg-[#2F2F2F] overflow-hidden">
          <div className="h-full rounded-full bg-[#2563EB]" style={{ width: `${todoPct}%` }} />
        </div>
      )}
      {pendingTodos.length === 0 ? (
        <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] flex items-center gap-1">
          {todoTotal > 0 ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              Semua tugas selesai.
            </>
          ) : (
            'Belum ada tugas hari ini.'
          )}
        </p>
      ) : (
        <div className="divide-y divide-[#E9E9E7] dark:divide-[#2F2F2F]">
          {pendingTodos.map((item) => {
            const q = QUADRANT_BADGE[item.quadrant];
            return (
              <Link
                key={item.id}
                to="/workspace?tab=todos"
                className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                <span className="truncate font-medium">{item.title}</span>
                <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] border font-medium ${q.cls}`}>
                  {t(`home.quadrant.${item.quadrant}`)}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );

  const CalendarCard = flags.calendar && (
    <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <CalendarDays className="h-3.5 w-3.5 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
          <h2 className="text-xs font-semibold">{t('home.agenda')}</h2>
        </div>
        <Link
          to="/calendar"
          className="text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline"
        >
          {t('nav.calendar')}
        </Link>
      </div>
      {data.upcoming_events.length === 0 ? (
        <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">{t('home.noAgenda')}</p>
      ) : (
        <div className="divide-y divide-[#E9E9E7] dark:divide-[#2F2F2F]">
          {data.upcoming_events.slice(0, 4).map((ev) => (
            <Link
              key={ev.id}
              to={`/calendar?date=${ev.start_time.slice(0, 10)}`}
              className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
            >
              <div className="min-w-0">
                <p className="font-medium truncate">{ev.title}</p>
                <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                  {formatDateID(ev.start_time)}
                </p>
              </div>
              <span className="shrink-0 rounded border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums">
                {ev.days_left === 0 ? 'Hari Ini' : `H-${ev.days_left}`}
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );

  const WatchlistCard = flags.stocks && (
    <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <TrendingUp className="h-3.5 w-3.5 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
          <h2 className="text-xs font-semibold">{t('home.watchlist')}</h2>
        </div>
        <Link
          to="/stocks"
          className="text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline"
        >
          {t('nav.stocks')}
        </Link>
      </div>
      {data.mini_watchlist.length === 0 ? (
        <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">{t('home.noWatchlist')}</p>
      ) : (
        <div className="divide-y divide-[#E9E9E7] dark:divide-[#2F2F2F]">
          {data.mini_watchlist.slice(0, 5).map((s) => {
            const pct = Number(s.change_percent);
            return (
              <Link
                key={s.symbol}
                to={`/stocks?symbol=${encodeURIComponent(s.symbol)}`}
                className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between text-xs hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                <span className="font-semibold">{s.symbol}</span>
                <div className="text-right tabular-nums">
                  <span className="font-medium mr-2 text-[#1F1F1F] dark:text-[#ECECEC]">
                    {s.current_price
                      ? s.currency === 'USD'
                        ? formatUSD(s.current_price)
                        : formatIDR(s.current_price)
                      : '-'}
                  </span>
                  <span
                    className={
                      pct >= 0
                        ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        : 'text-rose-600 dark:text-rose-400 font-semibold'
                    }
                  >
                    {pct >= 0 ? '+' : ''}
                    {pct.toFixed(2)}%
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );

  const GoalsCard = flags.money && flags.money_goals && (
    <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Target className="h-3.5 w-3.5 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
          <h2 className="text-xs font-semibold">{t('home.goals')}</h2>
        </div>
        <Link
          to="/money?tab=goals"
          className="text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline"
        >
          Goals
        </Link>
      </div>
      {activeGoals.length === 0 ? (
        <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">{t('home.noGoals')}</p>
      ) : (
        <div className="space-y-2.5">
          {activeGoals.map((g) => (
            <Link key={g.id} to="/money?tab=goals" className="block space-y-1 group">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium truncate group-hover:text-[#2563EB] dark:group-hover:text-[#60A5FA]">
                  {g.name}
                </span>
                <span className="tabular-nums font-semibold shrink-0">
                  {Math.min(100, Math.round(g.progress_percent))}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#E9E9E7] dark:bg-[#2F2F2F] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#2563EB]"
                  style={{ width: `${Math.min(100, Math.max(2, g.progress_percent))}%` }}
                />
              </div>
              <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] tabular-nums truncate">
                <PrivacyBlur>
                  {formatIDR(g.current_amount)} / {formatIDR(g.target_amount)}
                </PrivacyBlur>
              </p>
            </Link>
          ))}
        </div>
      )}
    </section>
  );

  const SubscriptionsCard = flags.money && flags.money_subscriptions && (
    <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Repeat className="h-3.5 w-3.5 text-[#5C5C57] dark:text-[#9B9B97] shrink-0" aria-hidden="true" />
          <h2 className="text-xs font-semibold truncate">{t('home.subscriptions')}</h2>
          {subscriptions && (
            <span className="text-[11px] font-semibold tabular-nums text-[#5C5C57] dark:text-[#9B9B97]">
              <PrivacyBlur>{formatIDR(subscriptions.monthly_equivalent_total)}/mo</PrivacyBlur>
            </span>
          )}
        </div>
        <Link
          to="/money?tab=subscriptions"
          className="text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline shrink-0"
        >
          {t('common.manage')}
        </Link>
      </div>
      {upcomingSubs.length === 0 ? (
        <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">{t('home.noSubs')}</p>
      ) : (
        <div className="divide-y divide-[#E9E9E7] dark:divide-[#2F2F2F]">
          {upcomingSubs.map((s) => (
            <Link
              key={s.id}
              to="/money?tab=subscriptions"
              className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
            >
              <div className="min-w-0">
                <p className="font-medium truncate">{s.name}</p>
                <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                  {formatDateID(s.next_billing_date)}
                </p>
              </div>
              <span className="font-semibold tabular-nums shrink-0">
                <PrivacyBlur>{formatIDR(s.amount)}</PrivacyBlur>
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );

  const CareerCard = flags.workspace && flags.career_tracker && career && (
    <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Briefcase className="h-3.5 w-3.5 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
          <h2 className="text-xs font-semibold">{t('home.career')}</h2>
        </div>
        <Link
          to="/workspace?tab=career"
          className="text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline"
        >
          {t('common.all')}
        </Link>
      </div>
      <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
        <div className="rounded-lg bg-[#F7F7F5] dark:bg-[#191919] py-1.5">
          <p className="font-semibold tabular-nums">{career.summary.total}</p>
          <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Total</p>
        </div>
        <div className="rounded-lg bg-[#F7F7F5] dark:bg-[#191919] py-1.5">
          <p className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {career.summary.interview}
          </p>
          <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Interview</p>
        </div>
        <div className="rounded-lg bg-[#F7F7F5] dark:bg-[#191919] py-1.5">
          <p className="font-semibold tabular-nums text-amber-700 dark:text-amber-400">
            {career.summary.needs_followup_7d}
          </p>
          <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Follow-Up</p>
        </div>
      </div>
      {career.items.length > 0 && (
        <div className="divide-y divide-[#E9E9E7] dark:divide-[#2F2F2F]">
          {career.items.slice(0, 3).map((app) => (
            <Link
              key={app.id}
              to="/workspace?tab=career"
              className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
            >
              <div className="min-w-0">
                <p className="font-medium truncate">{app.company_name}</p>
                <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] truncate">
                  {app.role_title}
                </p>
              </div>
              <span className="shrink-0 rounded border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-1.5 py-0.5 text-[11px] font-medium capitalize">
                {app.application_stage}
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-3">
      {/* Compact Header */}
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight truncate">
            {greetingName ? `${timeGreeting}, ${greetingName}` : t('greeting.default')}
          </h1>
          <button
            type="button"
            onClick={() => setTemplateModalOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] px-2 py-0.5 text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97] hover:border-[#2563EB] hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition-colors"
            title="Ganti template tampilan"
          >
            <Layers className="h-3 w-3" aria-hidden="true" />
            {templateCfg.shortName}
          </button>
          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            aria-label="Edit profil"
            title="Edit profil"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] text-[#5C5C57] dark:text-[#9B9B97] hover:border-[#2563EB] hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition-colors"
          >
            <Pencil className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>

        {/* Live metal spot tickers right in header bar on desktop */}
        {flags.money &&
          flags.money_investments &&
          (metalPrices?.gold_idr_per_gram || metalPrices?.silver_idr_per_gram) && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
              {metalPrices.gold_idr_per_gram && (
                <Link
                  to="/money?tab=investments"
                  className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 font-semibold text-amber-700 dark:text-amber-400 hover:border-amber-500/60"
                >
                  Emas {formatIDR(metalPrices.gold_idr_per_gram)}/gr
                </Link>
              )}
              {metalPrices.silver_idr_per_gram && (
                <Link
                  to="/money?tab=investments"
                  className="rounded-md border border-slate-400/30 bg-slate-500/10 px-2 py-1 font-semibold text-slate-700 dark:text-slate-300 hover:border-slate-400/60"
                >
                  Perak {formatIDR(metalPrices.silver_idr_per_gram)}/gr
                </Link>
              )}
            </div>
          )}
      </header>

      <PwaInstallBanner />

      {/* Row 1: Dense 4-Card KPI Strip */}
      {isProductivityMode ? (
        <section
          aria-label="Ringkasan produktivitas"
          className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
        >
          <Link
            to="/workspace?tab=todos"
            className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] p-3.5 space-y-1.5 hover:border-[#2563EB]/40"
          >
            <p className="text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">To-Do Hari Ini</p>
            <p className="text-xl font-bold tabular-nums">
              {todoDone} / {todoTotal}
            </p>
            <div className="h-1.5 rounded-full bg-[#E9E9E7] dark:bg-[#2F2F2F] overflow-hidden">
              <div className="h-full rounded-full bg-[#2563EB]" style={{ width: `${todoPct}%` }} />
            </div>
          </Link>
          <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] p-3.5 space-y-1">
            <p className="text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">Streak</p>
            <p className="text-xl font-bold tabular-nums flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
              <Flame className="h-4 w-4" aria-hidden="true" />
              {todos?.streak_days ?? 0} hari
            </p>
          </div>
          <Link
            to="/workspace?tab=career"
            className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] p-3.5 space-y-1 hover:border-[#2563EB]/40"
          >
            <p className="text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">Lamaran Aktif</p>
            <p className="text-xl font-bold tabular-nums">{career?.summary.total ?? 0}</p>
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
              {career?.summary.interview ?? 0} tahap interview
            </p>
          </Link>
          <Link
            to="/workspace?tab=career"
            className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] p-3.5 space-y-1 hover:border-[#2563EB]/40"
          >
            <p className="text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">Perlu Follow-Up</p>
            <p className="text-xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
              {career?.summary.needs_followup_7d ?? 0}
            </p>
            <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Lebih dari 7 hari</p>
          </Link>
        </section>
      ) : (
        <section
          aria-label="Ringkasan kekayaan dan arus kas"
          className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
        >
          {/* KPI 1: Net Worth */}
          <Link
            to="/money"
            className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] p-3.5 space-y-1.5 hover:border-[#2563EB]/40 transition-colors"
          >
            <div className="flex items-center justify-between gap-1 text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
              <span className="truncate font-medium">{t('home.netWorth')}</span>
              <span className="tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                <PrivacyBlur>{data.savings_rate_percent}%</PrivacyBlur>
              </span>
            </div>
            <p className="text-lg sm:text-xl font-bold tracking-tight tabular-nums truncate">
              <PrivacyBlur>{formatIDR(data.net_worth)}</PrivacyBlur>
            </p>
            {totalAlloc > 0 && (
              <div className="flex h-1.5 w-full rounded-full overflow-hidden bg-[#E9E9E7] dark:bg-[#2F2F2F]">
                <div className="bg-[#2563EB]" style={{ width: `${liquidPct}%` }} title="Saldo Likuid" />
                <div className="bg-amber-500" style={{ width: `${fixedPct}%` }} title="Investasi & Logam" />
                <div className="bg-emerald-500" style={{ width: `${stockPct}%` }} title="Saham" />
              </div>
            )}
          </Link>

          {/* KPI 2: Cashflow */}
          <Link
            to="/money?tab=transactions"
            className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] p-3.5 space-y-1.5 hover:border-[#2563EB]/40 transition-colors"
          >
            <div className="flex items-center justify-between gap-1 text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
              <span className="truncate font-medium">{t('home.cashflowMonth')}</span>
              <span className="tabular-nums shrink-0">{cashflowRatio}%</span>
            </div>
            <p
              className={`text-lg sm:text-xl font-bold tracking-tight tabular-nums truncate ${
                netCashflow >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              <PrivacyBlur>
                {netCashflow >= 0 ? '+' : ''}
                {formatIDR(netCashflow)}
              </PrivacyBlur>
            </p>
            <div className="flex items-center justify-between gap-1 text-[11px] tabular-nums">
              <span className="text-emerald-700 dark:text-emerald-400 truncate">
                <PrivacyBlur>+{formatIDR(data.monthly_income)}</PrivacyBlur>
              </span>
              <span className="text-rose-600 dark:text-rose-400 truncate">
                <PrivacyBlur>-{formatIDR(data.monthly_expense)}</PrivacyBlur>
              </span>
            </div>
          </Link>

          {/* KPI 3: Liquid & Investments */}
          <Link
            to={flags.money_investments ? '/money?tab=investments' : '/money'}
            className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] p-3.5 space-y-1.5 hover:border-[#2563EB]/40 transition-colors"
          >
            <div className="flex items-center justify-between gap-1 text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
              <span className="truncate font-medium">{t('home.liquidBalance')}</span>
              <Wallet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </div>
            <p className="text-lg sm:text-xl font-bold tracking-tight tabular-nums truncate">
              <PrivacyBlur>{formatIDR(data.liquid_balance)}</PrivacyBlur>
            </p>
            <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] tabular-nums truncate">
              Investasi:{' '}
              <strong className="text-[#1F1F1F] dark:text-[#ECECEC]">
                <PrivacyBlur>{formatIDR(data.fixed_investment_total)}</PrivacyBlur>
              </strong>
            </p>
          </Link>

          {/* KPI 4: Stocks or To-Do depending on template/flags */}
          {flags.stocks && !isFinanceMode && !isDailyMode ? (
            <Link
              to="/stocks"
              className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] p-3.5 space-y-1.5 hover:border-[#2563EB]/40 transition-colors"
            >
              <div className="flex items-center justify-between gap-1 text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                <span className="truncate font-medium">{t('home.stockPortfolio')}</span>
                <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </div>
              <p className="text-lg sm:text-xl font-bold tracking-tight tabular-nums truncate">
                <PrivacyBlur>{formatIDR(data.stock_portfolio_idr)}</PrivacyBlur>
              </p>
              <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] tabular-nums">
                {data.mini_watchlist.length} emiten dipantau
              </p>
            </Link>
          ) : flags.workspace ? (
            <Link
              to="/workspace?tab=todos"
              className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] p-3.5 space-y-1.5 hover:border-[#2563EB]/40 transition-colors"
            >
              <div className="flex items-center justify-between gap-1 text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                <span className="truncate font-medium">To-Do Hari Ini</span>
                {(todos?.streak_days ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-amber-700 dark:text-amber-400 font-semibold tabular-nums">
                    <Flame className="h-3 w-3" aria-hidden="true" />
                    {todos!.streak_days}
                  </span>
                )}
              </div>
              <p className="text-lg sm:text-xl font-bold tracking-tight tabular-nums">
                {todoDone} / {todoTotal}
              </p>
              <div className="h-1.5 rounded-full bg-[#E9E9E7] dark:bg-[#2F2F2F] overflow-hidden">
                <div className="h-full rounded-full bg-[#2563EB]" style={{ width: `${todoPct}%` }} />
              </div>
            </Link>
          ) : (
            <Link
              to="/money?tab=reports"
              className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] p-3.5 space-y-1.5 hover:border-[#2563EB]/40 transition-colors"
            >
              <p className="text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                Rasio Tabungan
              </p>
              <p className="text-lg sm:text-xl font-bold tracking-tight tabular-nums">
                <PrivacyBlur>{data.savings_rate_percent}%</PrivacyBlur>
              </p>
              <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Bulan berjalan</p>
            </Link>
          )}
        </section>
      )}

      {/* Row 2: Single-Row Scrollable Quick Actions Bar */}
      <nav
        aria-label="Aksi cepat"
        className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1"
      >
        {flags.money && (
          <button
            type="button"
            onClick={() => {
              openQuickAction('transaction');
              navigate('/money');
            }}
            className="shrink-0 min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] hover:border-[#2563EB] px-2.5 py-1.5 text-xs font-medium transition-colors"
          >
            <Receipt className="h-3.5 w-3.5 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
            Transaksi
          </button>
        )}
        {flags.money && (
          <button
            type="button"
            onClick={() => {
              openQuickAction('receipt');
              navigate('/money');
            }}
            className="shrink-0 min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] hover:border-[#2563EB] px-2.5 py-1.5 text-xs font-medium transition-colors"
          >
            <Camera className="h-3.5 w-3.5 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
            Scan Struk
          </button>
        )}
        {flags.workspace && (
          <Link
            to="/workspace?tab=todos"
            className="shrink-0 min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] hover:border-[#2563EB] px-2.5 py-1.5 text-xs font-medium transition-colors"
          >
            <CheckSquare className="h-3.5 w-3.5 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
            To-Do
          </Link>
        )}
        {flags.workspace && (
          <button
            type="button"
            onClick={() => {
              openQuickAction('note');
              navigate('/workspace?tab=notes');
            }}
            className="shrink-0 min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] hover:border-[#2563EB] px-2.5 py-1.5 text-xs font-medium transition-colors"
          >
            <FileText className="h-3.5 w-3.5 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
            Note
          </button>
        )}
        {flags.workspace && flags.idea_vault && (
          <button
            type="button"
            onClick={() => {
              openQuickAction('idea');
              navigate('/workspace?tab=ideas');
            }}
            className="shrink-0 min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] hover:border-[#2563EB] px-2.5 py-1.5 text-xs font-medium transition-colors"
          >
            <Lightbulb className="h-3.5 w-3.5 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
            Ide
          </button>
        )}
        {flags.calendar && (
          <button
            type="button"
            onClick={() => {
              openQuickAction('event_add');
              navigate('/calendar');
            }}
            className="shrink-0 min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] hover:border-[#2563EB] px-2.5 py-1.5 text-xs font-medium transition-colors"
          >
            <CalendarDays className="h-3.5 w-3.5 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
            Agenda
          </button>
        )}
        {flags.stocks && (
          <button
            type="button"
            onClick={() => {
              openQuickAction('stock_add');
              navigate('/stocks');
            }}
            className="shrink-0 min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] hover:border-[#2563EB] px-2.5 py-1.5 text-xs font-medium transition-colors"
          >
            <TrendingUp className="h-3.5 w-3.5 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
            Saham
          </button>
        )}
        {(appTemplate === 'all_in_one' || isDailyMode) && (
          <Link
            to="/relationship"
            className="shrink-0 min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] hover:border-rose-500/40 px-2.5 py-1.5 text-xs font-medium transition-colors"
          >
            <Heart className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            Relationship
          </Link>
        )}
      </nav>

      {/* Row 3: Dense 3-Column Bento Grid (template-ordered) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {isProductivityMode ? (
          <>
            {TodoCard}
            {CareerCard}
            {CalendarCard}
          </>
        ) : isWealthMode ? (
          <>
            {WatchlistCard}
            {GoalsCard}
            {SubscriptionsCard}
          </>
        ) : isFinanceMode ? (
          <>
            {GoalsCard}
            {SubscriptionsCard}
          </>
        ) : isDailyMode ? (
          <>
            {TodoCard}
            {CalendarCard}
            {GoalsCard}
            {SubscriptionsCard}
          </>
        ) : (
          /* all_in_one: all key modules visible in one dense view */
          <>
            {TodoCard}
            {WatchlistCard}
            {CalendarCard}
            {GoalsCard}
            {SubscriptionsCard}
            {CareerCard}
          </>
        )}
      </div>

      {/* Row 4: Compact Bottom Strip (Allocation legend + Period Status) */}
      {((!isProductivityMode && totalAlloc > 0) || (flags.calendar && flags.period_tracker)) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {!isProductivityMode && totalAlloc > 0 && (
            <div className="md:col-span-2 rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
              <span className="font-semibold text-[#1F1F1F] dark:text-[#ECECEC]">{t('home.allocation')}</span>
              <div className="flex flex-wrap items-center gap-3 text-[#5C5C57] dark:text-[#9B9B97]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#2563EB]" aria-hidden="true" />
                  {t('home.alloc.liquid')} {liquidPct.toFixed(0)}%
                </span>
                {flags.money_investments && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
                    {t('home.alloc.invest')} {fixedPct.toFixed(0)}%
                  </span>
                )}
                {flags.stocks && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
                    {t('home.alloc.stocks')} {stockPct.toFixed(0)}%
                  </span>
                )}
              </div>
            </div>
          )}

          {flags.calendar && flags.period_tracker && (
            <Link
              to="/calendar"
              className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] px-3.5 py-2.5 flex items-center justify-between gap-2 hover:border-rose-500/40 transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                <Heart className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                Siklus
              </span>
              <span className="text-xs font-semibold truncate">
                <PrivacyBlur>{data.period_status}</PrivacyBlur>
              </span>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
