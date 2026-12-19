import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import { useReportsOverview } from '@/features/money/hooks/useMoneyCore';
import { formatCompactIDR, formatIDR } from '@/lib/formatters';
import { useUIStore } from '@/stores/uiStore';

export function ReportsTab() {
  const { data, isLoading, isError, refetch } = useReportsOverview(6);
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

  const tooltipStyle = {
    backgroundColor: theme === 'dark' ? '#252525' : '#FFFFFF',
    borderColor: theme === 'dark' ? '#404040' : '#E9E9E7',
    borderRadius: '12px',
    color: theme === 'dark' ? '#ECECEC' : '#1F1F1F',
    fontSize: '12px',
  };

  return (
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
  );
}
