import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, TrendingUp } from 'lucide-react';
import { apiFetch } from '@/api/client';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import { useReportsOverview } from '@/features/money/hooks/useMoneyCore';
import { formatCompactIDR, formatIDR } from '@/lib/formatters';
import { useUIStore } from '@/stores/uiStore';

interface NetWorthHistoryPoint {
  date: string;
  liquid_balance: string;
  fixed_investment_total: string;
  stock_portfolio_idr: string;
  net_worth: string;
}

interface NetWorthHistoryResponse {
  range: '3m' | '1y' | 'all';
  items: NetWorthHistoryPoint[];
}

interface FinanceInsightItem {
  tone: 'warning' | 'positive' | 'accent' | 'neutral';
  title: string;
  detail: string;
}

interface FinanceInsightsResponse {
  month_year: string;
  this_week_expense: string;
  avg_weekly_expense: string;
  week_change_percent: number;
  budget_remaining: string;
  days_left: number;
  safe_daily_spend: string;
  monthly_subscriptions: string;
  insights: FinanceInsightItem[];
}

export function ReportsTab() {
  const { data, isLoading, isError, refetch } = useReportsOverview(6);
  const [nwRange, setNwRange] = useState<'3m' | '1y' | 'all'>('3m');
  const { data: nwData } = useQuery({
    queryKey: ['net-worth-history', nwRange],
    queryFn: () => apiFetch<NetWorthHistoryResponse>(`/reports/net-worth-history?range=${nwRange}`),
  });
  const { data: insightsData } = useQuery({
    queryKey: ['finance-insights'],
    queryFn: () => apiFetch<FinanceInsightsResponse>('/reports/insights'),
  });

  const privacyBlur = useUIStore((s) => s.privacyBlur);
  const theme = useUIStore((s) => s.theme);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (isError || !data) {
    return <ErrorState onRetry={() => void refetch()} />;
  }

  const pieData = data.expense_by_category.map((item) => ({
    name: item.category_name,
    value: Number(item.total),
    color: item.color,
  }));

  const barData = data.monthly_cashflow.map((item) => ({
    month: item.month_year,
    Pemasukan: Number(item.income),
    Pengeluaran: Number(item.expense),
    savingsRate: item.savings_rate_percent,
  }));

  const nwLineData = (nwData?.items ?? []).map((pt) => ({
    date: pt.date.slice(5),
    fullDate: pt.date,
    'Net Worth': Number(pt.net_worth),
    Likuid: Number(pt.liquid_balance),
    Obligasi: Number(pt.fixed_investment_total),
    Saham: Number(pt.stock_portfolio_idr),
  }));

  const latestNw = nwLineData.length > 0 ? nwLineData[nwLineData.length - 1]['Net Worth'] : 0;
  const firstNw = nwLineData.length > 0 ? nwLineData[0]['Net Worth'] : 0;
  const nwDelta = latestNw - firstNw;

  const tooltipStyle = {
    backgroundColor: theme === 'dark' ? '#252525' : '#FFFFFF',
    borderColor: theme === 'dark' ? '#404040' : '#E9E9E7',
    borderRadius: '12px',
    color: theme === 'dark' ? '#ECECEC' : '#1F1F1F',
    fontSize: '12px',
  };

  return (
    <div className="space-y-5">
      {/* Automatic Smart Insights */}
      {insightsData && insightsData.insights.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {insightsData.insights.map((ins, idx) => {
            const toneCls =
              ins.tone === 'warning'
                ? 'border-amber-700/30 bg-amber-50 dark:bg-amber-950/25'
                : ins.tone === 'positive'
                  ? 'border-emerald-700/30 bg-emerald-50 dark:bg-emerald-950/25'
                  : ins.tone === 'accent'
                    ? 'border-[#2563EB]/30 bg-[#2563EB]/5'
                    : 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020]';
            return (
              <div key={idx} className={`rounded-xl border p-3.5 space-y-1 ${toneCls}`}>
                <p className="text-xs font-semibold text-[#1F1F1F] dark:text-[#ECECEC]">
                  <PrivacyBlur>{ins.title}</PrivacyBlur>
                </p>
                <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                  <PrivacyBlur>{ins.detail}</PrivacyBlur>
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Historical Net Worth Trend Card */}
      <div className="rounded-2xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
              <h3 className="text-base font-semibold">Tren Kekayaan Bersih (Net Worth)</h3>
            </div>
            <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] mt-0.5 tabular-nums">
              <PrivacyBlur>
                Saat ini {formatIDR(latestNw)}
                {nwLineData.length >= 2 && (
                  <>
                    {' '}
                    ({nwDelta >= 0 ? '+' : ''}
                    {formatIDR(nwDelta)} dalam periode ini)
                  </>
                )}
              </PrivacyBlur>
            </p>
          </div>

          <div className="flex gap-1.5">
            {(
              [
                { id: '3m', label: '3 Bln' },
                { id: '1y', label: '1 Thn' },
                { id: 'all', label: 'Semua' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={nwRange === opt.id}
                onClick={() => setNwRange(opt.id)}
                className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  nwRange === opt.id
                    ? 'bg-[#2563EB] text-white'
                    : 'border border-[#E9E9E7] dark:border-[#2F2F2F] text-[#5C5C57] dark:text-[#9B9B97]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={nwLineData} margin={{ left: 4, right: 8, top: 8, bottom: 0 }}>
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis
                width={64}
                tick={{ fontSize: 11 }}
                tickFormatter={(val: number) => (privacyBlur ? '•••' : formatCompactIDR(val))}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(v: number) => (privacyBlur ? 'Rp••••••' : formatIDR(v))}
              />
              <Line
                type="monotone"
                dataKey="Net Worth"
                stroke="#2563EB"
                strokeWidth={2.5}
                dot={{ r: nwLineData.length <= 14 ? 3 : 0 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
          Snapshot dicatat otomatis setiap hari pukul 23:55 WIB (Saldo Likuid + Nilai Obligasi/Tetap + Saham).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <div>
            <h3 className="text-base font-semibold">Pengeluaran per Kategori</h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400">Bulan {data.month_year}</p>
          </div>

          {pieData.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="h-6 w-6" />}
              title="Belum ada pengeluaran"
              description="Grafik kategori akan muncul setelah Anda mencatat pengeluaran bulan ini."
            />
          ) : (
            <div className="space-y-4">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={55}
                      outerRadius={88}
                      paddingAngle={2}
                    >
                      {pieData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v: number) => (privacyBlur ? 'Rp••••••' : formatIDR(v))}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2">
                {pieData.map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span>{item.name}</span>
                    </div>
                    <span className="font-semibold tabular-nums">
                      <PrivacyBlur>{formatIDR(item.value)}</PrivacyBlur>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <div>
            <h3 className="text-base font-semibold">Arus Kas 6 Bulan Terakhir</h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Perbandingan Pemasukan vs Pengeluaran (Rupiah)
            </p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ left: 4, right: 8, top: 8, bottom: 0 }}>
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis
                  width={64}
                  tick={{ fontSize: 11 }}
                  tickFormatter={(val: number) => (privacyBlur ? '•••' : formatCompactIDR(val))}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: number) => (privacyBlur ? 'Rp••••••' : formatIDR(v))}
                />
                <Bar dataKey="Pemasukan" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Pengeluaran" fill="#f43f5e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
