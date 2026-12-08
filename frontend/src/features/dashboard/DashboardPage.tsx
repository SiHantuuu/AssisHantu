import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Camera, FileText, Heart, Lightbulb, Receipt, TrendingUp } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '@/api/client';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, ErrorState } from '@/components/StateViews';
import { formatDateID, formatIDR, formatUSD } from '@/lib/formatters';
import { useUIStore } from '@/stores/uiStore';

interface DashboardSummary {
  net_worth: string;
  liquid_balance: string;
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

export function DashboardPage() {
  const navigate = useNavigate();
  const openQuickAction = useUIStore((s) => s.openQuickAction);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<DashboardSummary>('/dashboard/summary'),
  });

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (isError || !data) {
    return <ErrorState onRetry={() => void refetch()} />;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-sm text-slate-500 dark:text-zinc-400">
          Ringkasan kekayaan, agenda, dan produktivitas harian
        </p>
      </div>

      {/* Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Net Worth Card */}
        <div className="relative overflow-hidden md:col-span-2 rounded-3xl border border-slate-200/80 dark:border-zinc-800 bg-gradient-to-br from-white via-white to-indigo-50/40 dark:from-zinc-900 dark:via-zinc-900 dark:to-indigo-950/30 p-5 sm:p-6 space-y-4 shadow-xs">
          <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-indigo-500/10 blur-2xl" />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Total Net Worth
              </p>
              <p className="mt-1 text-3xl sm:text-4xl font-bold tracking-tight tabular-nums">
                <PrivacyBlur>{formatIDR(data.net_worth)}</PrivacyBlur>
              </p>
            </div>
            <div className="rounded-xl bg-indigo-500/10 ring-1 ring-indigo-500/20 px-3 py-1.5 text-xs font-semibold tabular-nums text-indigo-500">
              Savings Rate: <PrivacyBlur>{data.savings_rate_percent}%</PrivacyBlur>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-zinc-800 text-xs">
            <div>
              <p className="text-slate-500 dark:text-zinc-400">Saldo Likuid</p>
              <p className="mt-0.5 font-semibold tabular-nums">
                <PrivacyBlur>{formatIDR(data.liquid_balance)}</PrivacyBlur>
              </p>
            </div>
            <div>
              <p className="text-slate-500 dark:text-zinc-400">Aset Tetap</p>
              <p className="mt-0.5 font-semibold tabular-nums">
                <PrivacyBlur>{formatIDR(data.fixed_investment_total)}</PrivacyBlur>
              </p>
            </div>
            <div>
              <p className="text-slate-500 dark:text-zinc-400">Portofolio Saham</p>
              <p className="mt-0.5 font-semibold tabular-nums">
                <PrivacyBlur>{formatIDR(data.stock_portfolio_idr)}</PrivacyBlur>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-emerald-500/10 p-3">
              <p className="text-emerald-600 dark:text-emerald-400">Pemasukan Bulan Ini</p>
              <p className="mt-0.5 font-bold tabular-nums text-emerald-500">
                <PrivacyBlur>+{formatIDR(data.monthly_income)}</PrivacyBlur>
              </p>
            </div>
            <div className="rounded-xl bg-rose-500/10 p-3">
              <p className="text-rose-600 dark:text-rose-400">Pengeluaran Bulan Ini</p>
              <p className="mt-0.5 font-bold tabular-nums text-rose-500">
                <PrivacyBlur>-{formatIDR(data.monthly_expense)}</PrivacyBlur>
              </p>
            </div>
          </div>
        </div>

        {/* Partner Cycle Status */}
        <Link
          to="/calendar"
          className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-col justify-between hover:border-rose-500/50 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Status Siklus
            </span>
            <Heart className="h-4 w-4 text-rose-500" />
          </div>
          <p className="my-4 text-lg font-bold">
            <PrivacyBlur>{data.period_status}</PrivacyBlur>
          </p>
          <span className="text-xs text-indigo-500 font-medium">Buka Period Calendar →</span>
        </Link>

        {/* Quick Actions */}
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
          <h2 className="text-sm font-semibold">Quick Action</h2>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                openQuickAction('transaction');
                navigate('/money');
              }}
              className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 p-2.5 text-xs font-medium hover:border-indigo-500/50 cursor-pointer"
            >
              <Receipt className="h-4 w-4 text-emerald-500" />
              Transaksi
            </button>
            <button
              type="button"
              onClick={() => {
                openQuickAction('receipt');
                navigate('/money');
              }}
              className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 p-2.5 text-xs font-medium hover:border-indigo-500/50 cursor-pointer"
            >
              <Camera className="h-4 w-4 text-indigo-500" />
              Scan Struk
            </button>
            <button
              type="button"
              onClick={() => {
                openQuickAction('idea');
                navigate('/workspace');
              }}
              className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 p-2.5 text-xs font-medium hover:border-indigo-500/50 cursor-pointer"
            >
              <Lightbulb className="h-4 w-4 text-amber-500" />
              Tambah Ide
            </button>
            <button
              type="button"
              onClick={() => {
                openQuickAction('note');
                navigate('/workspace');
              }}
              className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 p-2.5 text-xs font-medium hover:border-indigo-500/50 cursor-pointer"
            >
              <FileText className="h-4 w-4 text-sky-500" />
              Tulis Note
            </button>
          </div>
        </div>

        {/* Upcoming Events */}
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Agenda Terdekat</h2>
            <CalendarDays className="h-4 w-4 text-indigo-500" />
          </div>
          {data.upcoming_events.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400">Tidak ada agenda mendatang.</p>
          ) : (
            <div className="space-y-2.5">
              {data.upcoming_events.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between text-xs">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{ev.title}</p>
                    <p className="text-slate-500 dark:text-zinc-400">
                      {formatDateID(ev.start_time)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-indigo-500/10 px-2 py-0.5 font-semibold tabular-nums text-indigo-500">
                    {ev.days_left === 0 ? 'Hari Ini' : `H-${ev.days_left}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Mini Stock Watchlist */}
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Watchlist Saham</h2>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </div>
          {data.mini_watchlist.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400">Watchlist masih kosong.</p>
          ) : (
            <div className="space-y-2">
              {data.mini_watchlist.map((s) => {
                const pct = Number(s.change_percent);
                return (
                  <div key={s.symbol} className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{s.symbol}</span>
                    <div className="text-right tabular-nums">
                      <span className="font-medium mr-2">
                        {s.current_price
                          ? s.currency === 'USD'
                            ? formatUSD(s.current_price)
                            : formatIDR(s.current_price)
                          : '-'}
                      </span>
                      <span className={pct >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                        {pct >= 0 ? '+' : ''}
                        {pct.toFixed(2)}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
