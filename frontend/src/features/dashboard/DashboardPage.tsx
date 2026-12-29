import { useQuery } from '@tanstack/react-query';
import {
  CalendarDays,
  Camera,
  FileText,
  Heart,
  Lightbulb,
  Receipt,
  TrendingUp,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '@/api/client';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { PwaInstallBanner } from '@/components/PwaInstallGuide';
import { CardSkeleton, ErrorState } from '@/components/StateViews';
import { formatDateID, formatIDR, formatUSD } from '@/lib/formatters';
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

export function DashboardPage() {
  const navigate = useNavigate();
  const openQuickAction = useUIStore((s) => s.openQuickAction);
  const flags = useUIStore((s) => s.featureFlags);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<DashboardSummary>('/dashboard/summary'),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <CardSkeleton label="Memuat ringkasan kekayaan..." />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7">
            <CardSkeleton label="Memuat agenda dan aksi cepat..." />
          </div>
          <div className="lg:col-span-5">
            <CardSkeleton label="Memuat watchlist saham..." />
          </div>
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return <ErrorState onRetry={() => void refetch()} />;
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Ringkasan</h1>
        <p className="text-sm text-[#5C5C57] dark:text-[#9B9B97]">
          Posisi kekayaan, arus kas bulan ini, agenda, dan daftar pantau harian
        </p>
      </header>

      <PwaInstallBanner />

      {(flags.money || flags.stocks) && (
        <section
          aria-label="Ringkasan kekayaan bersih"
          className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                Total Kekayaan Bersih
              </p>
              <p className="mt-1 text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums">
                <PrivacyBlur>{formatIDR(data.net_worth)}</PrivacyBlur>
              </p>
            </div>
            {flags.money && (
              <Link
                to="/money?tab=reports"
                className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] hover:border-[#2563EB]/40 px-3 py-1.5 text-xs font-medium tabular-nums transition-colors"
              >
                Rasio Tabungan:{' '}
                <span className="font-semibold">
                  <PrivacyBlur>{data.savings_rate_percent}%</PrivacyBlur>
                </span>
              </Link>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-[#E9E9E7] dark:border-[#2F2F2F] text-sm">
            {flags.money && (
              <Link
                to="/money"
                className="rounded-lg p-2 -m-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors"
              >
                <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">Saldo Likuid</p>
                <p className="mt-0.5 font-semibold tabular-nums">
                  <PrivacyBlur>{formatIDR(data.liquid_balance)}</PrivacyBlur>
                </p>
              </Link>
            )}
            {flags.money && flags.money_investments && (
              <Link
                to="/money?tab=investments"
                className="rounded-lg p-2 -m-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors"
              >
                <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">Aset Tetap (Obligasi)</p>
                <p className="mt-0.5 font-semibold tabular-nums">
                  <PrivacyBlur>{formatIDR(data.fixed_investment_total)}</PrivacyBlur>
                </p>
                {Number(data.fixed_investment_return ?? 0) > 0 && (
                  <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                    <PrivacyBlur>+{formatIDR(data.fixed_investment_return!)}</PrivacyBlur>
                  </p>
                )}
              </Link>
            )}
            {flags.stocks && (
              <Link
                to="/stocks"
                className="rounded-lg p-2 -m-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors"
              >
                <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">Portofolio Saham</p>
                <p className="mt-0.5 font-semibold tabular-nums">
                  <PrivacyBlur>{formatIDR(data.stock_portfolio_idr)}</PrivacyBlur>
                </p>
              </Link>
            )}
          </div>

          {flags.money && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[#E9E9E7] dark:border-[#2F2F2F]">
              <Link
                to="/money?tab=transactions"
                className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] hover:border-emerald-500/40 px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors"
              >
                <span className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                  Pemasukan Bulan Ini
                </span>
                <span className="text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  <PrivacyBlur>+{formatIDR(data.monthly_income)}</PrivacyBlur>
                </span>
              </Link>
              <Link
                to="/money?tab=transactions"
                className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] hover:border-rose-500/40 px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors"
              >
                <span className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                  Pengeluaran Bulan Ini
                </span>
                <span className="text-sm font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                  <PrivacyBlur>-{formatIDR(data.monthly_expense)}</PrivacyBlur>
                </span>
              </Link>
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-5">
          {(flags.money || flags.workspace) && (
            <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-5 space-y-3">
              <h2 className="text-sm font-semibold">Aksi Cepat</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {flags.money && (
                  <button
                    type="button"
                    onClick={() => {
                      openQuickAction('transaction');
                      navigate('/money');
                    }}
                    className="min-h-[44px] flex items-center justify-center sm:justify-start gap-2 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2.5 text-xs font-medium hover:border-[#D4D4D0] dark:hover:border-[#404040] transition-colors"
                  >
                    <Receipt className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
                    <span>Transaksi</span>
                  </button>
                )}
                {flags.money && (
                  <button
                    type="button"
                    onClick={() => {
                      openQuickAction('receipt');
                      navigate('/money');
                    }}
                    className="min-h-[44px] flex items-center justify-center sm:justify-start gap-2 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2.5 text-xs font-medium hover:border-[#D4D4D0] dark:hover:border-[#404040] transition-colors"
                  >
                    <Camera className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
                    <span>Scan Struk</span>
                  </button>
                )}
                {flags.workspace && flags.idea_vault && (
                  <button
                    type="button"
                    onClick={() => {
                      openQuickAction('idea');
                      navigate('/workspace?tab=ideas');
                    }}
                    className="min-h-[44px] flex items-center justify-center sm:justify-start gap-2 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2.5 text-xs font-medium hover:border-[#D4D4D0] dark:hover:border-[#404040] transition-colors"
                  >
                    <Lightbulb className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
                    <span>Tambah Ide</span>
                  </button>
                )}
                {flags.workspace && (
                  <button
                    type="button"
                    onClick={() => {
                      openQuickAction('note');
                      navigate('/workspace');
                    }}
                    className="min-h-[44px] flex items-center justify-center sm:justify-start gap-2 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2.5 text-xs font-medium hover:border-[#D4D4D0] dark:hover:border-[#404040] transition-colors"
                  >
                    <FileText className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
                    <span>Tulis Note</span>
                  </button>
                )}
              </div>
            </section>
          )}

          {flags.calendar && (
            <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
                  <h2 className="text-sm font-semibold">Agenda Terdekat</h2>
                </div>
                <Link
                  to="/calendar"
                  className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                >
                  Lihat kalender
                </Link>
              </div>
              {data.upcoming_events.length === 0 ? (
                <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                  Belum ada agenda mendatang. Tambahkan jadwal di halaman Calendar.
                </p>
              ) : (
                <div className="divide-y divide-[#E9E9E7] dark:divide-[#2F2F2F]">
                  {data.upcoming_events.map((ev) => (
                    <Link
                      key={ev.id}
                      to={`/calendar?date=${ev.start_time.slice(0, 10)}`}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-medium truncate">{ev.title}</p>
                        <p className="text-[#5C5C57] dark:text-[#9B9B97]">
                          {formatDateID(ev.start_time)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-md border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-2 py-0.5 font-semibold tabular-nums">
                        {ev.days_left === 0 ? 'Hari Ini' : `H-${ev.days_left}`}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        <div className="lg:col-span-5 space-y-5">
          {flags.stocks && (
            <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
                  <h2 className="text-sm font-semibold">Watchlist Saham</h2>
                </div>
                <Link
                  to="/stocks"
                  className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                >
                  Lihat saham
                </Link>
              </div>
              {data.mini_watchlist.length === 0 ? (
                <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                  Watchlist masih kosong. Tambahkan emiten dari halaman Stocks.
                </p>
              ) : (
                <div className="divide-y divide-[#E9E9E7] dark:divide-[#2F2F2F]">
                  {data.mini_watchlist.map((s) => {
                    const pct = Number(s.change_percent);
                    return (
                      <Link
                        key={s.symbol}
                        to={`/stocks?symbol=${encodeURIComponent(s.symbol)}`}
                        className="py-2 first:pt-0 last:pb-0 flex items-center justify-between text-xs hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition-colors"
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
                                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                : 'text-rose-600 dark:text-rose-400 font-medium'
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
          )}

          {flags.calendar && flags.period_tracker && (
            <Link
              to="/calendar"
              className="block rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-5 hover:border-[#D4D4D0] dark:hover:border-[#404040] transition-colors space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                  Status Siklus
                </span>
                <Heart className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              </div>
              <p className="text-base font-semibold">
                <PrivacyBlur>{data.period_status}</PrivacyBlur>
              </p>
              <span className="inline-block text-xs font-medium text-[#2563EB] dark:text-[#60A5FA]">
                Buka kalender siklus
              </span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
