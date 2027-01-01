import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useT } from '@/lib/i18n';
import {
  createChart,
  ColorType,
  CrosshairMode,
  type AreaData,
  type CandlestickData,
  type HistogramData,
  type IChartApi,
  type ISeriesApi,
  type Time,
} from 'lightweight-charts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  DollarSign,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '@/api/client';
import { CurrencyInput, ToggleSwitch } from '@/components/FormControls';
import { ConfirmModal, Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import { StockTradesDividendsPanel } from '@/features/stocks/components/StockTradesDividendsPanel';
import { formatIDR, formatUSD } from '@/lib/formatters';
import { useUIStore } from '@/stores/uiStore';

interface WatchlistItem {
  id: number;
  symbol: string;
  display_name: string | null;
  owned_shares: string;
  avg_buy_price: string;
  target_buy_price: string | null;
  target_sell_price: string | null;
  alert_enabled: boolean;
  current_price: string | null;
  change_percent: string | null;
  currency: string | null;
  market_value_idr: string;
  unrealized_pl_idr: string;
  unrealized_pl_percent: number;
}

interface WatchlistSummary {
  items: WatchlistItem[];
  total_portfolio_idr: string;
  usd_idr_rate: string;
}

interface IdxEmitenItem {
  symbol: string;
  code: string;
  company_name: string;
  sector: string;
  board: string;
  is_syariah: boolean;
  is_lq45: boolean;
  in_watchlist: boolean;
  current_price: string | null;
  previous_close: string | null;
  change_amount: string | null;
  change_percent: string | null;
  currency: string | null;
  price_updated_at: string | null;
}

interface IdxEmitenListResponse {
  items: IdxEmitenItem[];
  total: number;
  page: number;
  limit: number;
}

interface IdxSectorItem {
  sector: string;
  count: number;
}

interface BatchQuoteMap {
  [symbol: string]: {
    current_price: string | null;
    previous_close: string | null;
    change_amount: string | null;
    change_percent: string | null;
    currency: string;
  };
}

interface HistoryPoint {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

type RangeKey = '1D' | '1W' | '1M' | '3M' | '1Y';
type ChartType = 'line' | 'candle' | 'bar';
type StatusFilter = 'all' | 'syariah' | 'non_syariah' | 'lq45' | 'healthy' | 'utama' | 'fca';

interface InspectedPoint extends HistoryPoint {
  prevClose: number;
  baseClose: number;
}

function StockChart({
  symbol,
  onLatestSummary,
  onScrubPoint,
}: {
  symbol: string;
  onLatestSummary?: (price: number, pct: number) => void;
  onScrubPoint?: (info: { price: number; pct: number; timeLabel: string } | null) => void;
}) {
  const [range, setRange] = useState<RangeKey>('1M');
  const [chartType, setChartType] = useState<ChartType>('line');
  const [inspected, setInspected] = useState<InspectedPoint | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubCoord, setScrubCoord] = useState<{ x: number; y: number; height: number } | null>(
    null,
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Area' | 'Candlestick' | 'Histogram'> | null>(null);
  const isPointerDownRef = useRef(false);

  const { data, isLoading } = useQuery({
    queryKey: ['stock-history', symbol, range],
    queryFn: () =>
      apiFetch<HistoryPoint[]>(`/stocks/${encodeURIComponent(symbol)}/history?range=${range}`),
  });

  const formatPointTime = (raw: string) => {
    if (/^\d+$/.test(raw)) {
      return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(Number(raw) * 1000));
    }
    const parsed = new Date(`${raw}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(parsed);
    }
    return raw;
  };

  useEffect(() => {
    setScrubCoord(null);
    setIsScrubbing(false);
    onScrubPoint?.(null);
    if (data && data.length > 0) {
      const first = data[0];
      const last = data[data.length - 1];
      const prev = data.length >= 2 ? data[data.length - 2].close : last.open;
      const base = first.close > 0 ? first.close : prev;
      setInspected({ ...last, prevClose: prev, baseClose: base });
      if (onLatestSummary) {
        const pct = base > 0 ? ((last.close - base) / base) * 100 : 0;
        onLatestSummary(last.close, pct);
      }
    } else {
      setInspected(null);
    }
  }, [data, symbol, range]);

  const isPeriodPositive =
    data && data.length >= 2 ? data[data.length - 1].close >= data[0].close : true;
  const lineHex = isPeriodPositive ? '#10b981' : '#f43f5e';

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !data || data.length === 0) return;

    const chartHeight = window.innerWidth >= 1024 ? 220 : 155;
    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#9ca3af',
        fontSize: 10,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: 'rgba(148,163,184,0.10)' },
      },
      // Disable panning/zooming so finger press-and-slide scrubs like Google Finance
      handleScroll: false,
      handleScale: false,
      kineticScroll: { touch: false, mouse: false },
      crosshair: {
        mode: CrosshairMode.Hidden,
        vertLine: { visible: false, labelVisible: false },
        horzLine: { visible: false, labelVisible: false },
      },
      rightPriceScale: {
        borderVisible: false,
      },
      timeScale: {
        borderVisible: false,
        fixLeftEdge: true,
        fixRightEdge: true,
      },
      width: el.clientWidth,
      height: chartHeight,
    });

    const toTime = (raw: string): Time => (/^\d+$/.test(raw) ? Number(raw) : raw) as Time;

    let activeSeries: ISeriesApi<'Area' | 'Candlestick' | 'Histogram'>;
    if (chartType === 'line') {
      const series = chart.addAreaSeries({
        lineColor: lineHex,
        topColor: isPeriodPositive ? 'rgba(16, 185, 129, 0.28)' : 'rgba(244, 63, 94, 0.28)',
        bottomColor: isPeriodPositive ? 'rgba(16, 185, 129, 0.01)' : 'rgba(244, 63, 94, 0.01)',
        lineWidth: 2,
        crosshairMarkerVisible: false,
      });
      const areaData: AreaData<Time>[] = data.map((p) => ({
        time: toTime(p.time),
        value: p.close,
      }));
      series.setData(areaData);
      activeSeries = series;
    } else if (chartType === 'bar') {
      const series = chart.addHistogramSeries({
        priceFormat: { type: 'price', precision: 2, minMove: 0.01 },
      });
      const barData: HistogramData<Time>[] = data.map((p, idx) => {
        const prev = idx > 0 ? data[idx - 1].close : p.open;
        return {
          time: toTime(p.time),
          value: p.close,
          color: p.close >= prev ? 'rgba(16, 185, 129, 0.85)' : 'rgba(244, 63, 94, 0.85)',
        };
      });
      series.setData(barData);
      activeSeries = series;
    } else {
      const series = chart.addCandlestickSeries({
        upColor: '#10b981',
        downColor: '#f43f5e',
        borderVisible: false,
        wickUpColor: '#10b981',
        wickDownColor: '#f43f5e',
      });
      const formatted: CandlestickData<Time>[] = data.map((p) => ({
        time: toTime(p.time),
        open: p.open,
        high: p.high,
        low: p.low,
        close: p.close,
      }));
      series.setData(formatted);
      activeSeries = series;
    }

    chartRef.current = chart;
    seriesRef.current = activeSeries;
    chart.timeScale().fitContent();

    const handleResize = () => {
      if (containerRef.current) {
        chart.applyOptions({
          width: containerRef.current.clientWidth,
          height: window.innerWidth >= 1024 ? 220 : 155,
        });
        chart.timeScale().fitContent();
      }
    };
    window.addEventListener('resize', handleResize);
    return () => {
      chartRef.current = null;
      seriesRef.current = null;
      window.removeEventListener('resize', handleResize);
      chart.remove();
    };
  }, [data, chartType, isPeriodPositive, lineHex]);

  const scrubAtClientX = (clientX: number) => {
    const el = containerRef.current;
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!el || !chart || !series || !data || data.length === 0) return;

    const rect = el.getBoundingClientRect();
    const localX = Math.max(0, Math.min(rect.width - 1, clientX - rect.left));
    const logical = chart.timeScale().coordinateToLogical(localX);
    const fallbackRatio = rect.width > 0 ? localX / rect.width : 0;
    const rawIdx =
      logical !== null ? Math.round(Number(logical)) : Math.round(fallbackRatio * (data.length - 1));
    const idx = Math.max(0, Math.min(data.length - 1, rawIdx));

    const pt = data[idx];
    const prev = idx > 0 ? data[idx - 1].close : pt.open;
    const base = data[0].close > 0 ? data[0].close : prev;
    const toTime = (raw: string): Time => (/^\d+$/.test(raw) ? Number(raw) : raw) as Time;

    const snappedX = chart.timeScale().timeToCoordinate(toTime(pt.time)) ?? localX;
    const snappedY = series.priceToCoordinate(pt.close) ?? rect.height / 2;

    setInspected({ ...pt, prevClose: prev, baseClose: base });
    setIsScrubbing(true);
    setScrubCoord({
      x: Number(snappedX),
      y: Number(snappedY),
      height: rect.height,
    });

    const pct = base > 0 ? ((pt.close - base) / base) * 100 : 0;
    onScrubPoint?.({
      price: pt.close,
      pct,
      timeLabel: formatPointTime(pt.time),
    });
  };

  const endScrub = () => {
    isPointerDownRef.current = false;
    setIsScrubbing(false);
    setScrubCoord(null);
    onScrubPoint?.(null);
    if (data && data.length > 0) {
      const first = data[0];
      const last = data[data.length - 1];
      const prev = data.length >= 2 ? data[data.length - 2].close : last.open;
      setInspected({
        ...last,
        prevClose: prev,
        baseClose: first.close > 0 ? first.close : prev,
      });
    }
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    isPointerDownRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture errors
    }
    scrubAtClientX(e.clientX);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    // On touch, scrub while pressed & sliding; on desktop mouse, scrub effortlessly on hover OR drag
    if (e.pointerType === 'touch' && !isPointerDownRef.current) return;
    scrubAtClientX(e.clientX);
  };

  const formatVal = (val: number) =>
    val.toLocaleString('id-ID', { maximumFractionDigits: 2 });

  const pctDiff =
    inspected && inspected.baseClose > 0
      ? ((inspected.close - inspected.baseClose) / inspected.baseClose) * 100
      : 0;

  return (
    <div className="space-y-2 select-none">
      {isLoading ? (
        <div className="h-[155px] lg:h-[220px] animate-pulse rounded-xl bg-slate-100 dark:bg-zinc-800" />
      ) : !data || data.length === 0 ? (
        <div className="h-[155px] lg:h-[220px] flex items-center justify-center text-xs text-slate-500">
          Data grafik tidak tersedia saat ini.
        </div>
      ) : (
        <div
          className="relative w-full touch-none cursor-crosshair"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endScrub}
          onPointerCancel={endScrub}
          onPointerLeave={() => {
            if (!isPointerDownRef.current) endScrub();
          }}
        >
          <div ref={containerRef} className="w-full pointer-events-none" />

          {isScrubbing && scrubCoord && inspected && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {/* Google Finance style floating timestamp pill */}
              <div
                className="absolute top-0 -translate-x-1/2 rounded-md bg-[#1F1F1F] dark:bg-[#ECECEC] text-[#FFFFFF] dark:text-[#191919] px-2 py-0.5 text-[11px] font-semibold tabular-nums whitespace-nowrap shadow-sm"
                style={{
                  left: `${Math.max(46, Math.min((containerRef.current?.clientWidth ?? 300) - 46, scrubCoord.x))}px`,
                }}
              >
                {formatPointTime(inspected.time)}
              </div>

              {/* Vertical scrub guide line */}
              <div
                className="absolute top-5 bottom-4 w-[1.5px] bg-slate-400/80 dark:bg-zinc-400/80"
                style={{ left: `${scrubCoord.x}px` }}
              />

              {/* Active price dot */}
              <div
                className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white dark:border-zinc-900 shadow-md"
                style={{
                  left: `${scrubCoord.x}px`,
                  top: `${scrubCoord.y}px`,
                  backgroundColor: lineHex,
                }}
              />
            </div>
          )}
        </div>
      )}

      {inspected && (
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-lg bg-slate-50 dark:bg-zinc-950/70 px-2.5 py-1 text-[11px] sm:text-[11px] tabular-nums text-slate-500 dark:text-zinc-400">
          <span className="font-semibold text-slate-700 dark:text-zinc-200">
            {isScrubbing ? formatPointTime(inspected.time) : 'Tekan & geser grafik untuk cek titik harga'}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <span>
              O:<strong className="text-slate-800 dark:text-zinc-200 ml-0.5">{formatVal(inspected.open)}</strong>
            </span>
            <span>
              H:<strong className="text-emerald-700 dark:text-emerald-400 ml-0.5">{formatVal(inspected.high)}</strong>
            </span>
            <span>
              L:<strong className="text-rose-600 dark:text-rose-400 ml-0.5">{formatVal(inspected.low)}</strong>
            </span>
            <span>
              C:<strong className="text-slate-900 dark:text-white ml-0.5">{formatVal(inspected.close)}</strong>
            </span>
            <span className={`font-semibold ${pctDiff >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              ({pctDiff >= 0 ? '+' : ''}
              {pctDiff.toFixed(2)}%)
            </span>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1">
          {(['1D', '1W', '1M', '3M', '1Y'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                range === r
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="flex gap-0.5 rounded-lg bg-slate-100 dark:bg-zinc-800 p-0.5">
          {(
            [
              { id: 'line', label: 'Garis' },
              { id: 'candle', label: 'Candle' },
              { id: 'bar', label: 'Batang' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setChartType(t.id)}
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                chartType === t.id
                  ? 'bg-white dark:bg-zinc-900 text-[#2563EB] dark:text-[#60A5FA] shadow-xs'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function IdxDirectoryTab({
  activeSymbol,
  onSelectSymbol,
  onQuickAddWatchlist,
  addingSymbol,
}: {
  activeSymbol: string;
  onSelectSymbol: (symbol: string, title: string, price?: string | null, pct?: string | null) => void;
  onQuickAddWatchlist: (item: IdxEmitenItem) => Promise<void>;
  addingSymbol: string | null;
}) {
  const qc = useQueryClient();
  const [searchInput, setSearchInput] = useState('');
  const [appliedQ, setAppliedQ] = useState('');
  const [sector, setSector] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const [liveQuotes, setLiveQuotes] = useState<BatchQuoteMap>({});
  const [loadingQuotes, setLoadingQuotes] = useState(false);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setAppliedQ(searchInput.trim());
    setPage(1);
  };

  const handleResetSearch = () => {
    setSearchInput('');
    setAppliedQ('');
    setPage(1);
  };

  const { data: sectors } = useQuery({
    queryKey: ['idx-sectors'],
    queryFn: () => apiFetch<IdxSectorItem[]>('/stocks/idx/sectors'),
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['idx-directory', appliedQ, sector, statusFilter, page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '30',
      });
      if (appliedQ) params.set('q', appliedQ);
      if (sector !== 'all') params.set('sector', sector);
      if (statusFilter === 'syariah') params.set('syariah', 'true');
      if (statusFilter === 'non_syariah') params.set('syariah', 'false');
      if (statusFilter === 'lq45') params.set('lq45', 'true');
      if (statusFilter === 'healthy') params.set('board', 'healthy');
      if (statusFilter === 'utama') params.set('board', 'Utama');
      if (statusFilter === 'fca') params.set('board', 'Pemantauan Khusus');
      return apiFetch<IdxEmitenListResponse>(`/stocks/idx?${params.toString()}`);
    },
  });

  const syncMutation = useMutation({
    mutationFn: () => apiFetch<{ synced_count: number; source: string }>('/stocks/idx/sync', { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['idx-directory'] });
      void qc.invalidateQueries({ queryKey: ['idx-sectors'] });
    },
  });

  const handleFetchPageQuotes = async () => {
    if (!data || data.items.length === 0 || loadingQuotes) return;
    const symbols = data.items.map((i) => i.symbol);
    setLoadingQuotes(true);
    try {
      const res = await apiFetch<BatchQuoteMap>('/stocks/idx/quote-batch', {
        method: 'POST',
        body: JSON.stringify({ symbols }),
      });
      setLiveQuotes((prev) => ({ ...prev, ...res }));
    } catch {
      // ignore transient network errors
    } finally {
      setLoadingQuotes(false);
    }
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  const statusChips: Array<{ id: StatusFilter; label: string }> = [
    { id: 'all', label: 'Semua' },
    { id: 'syariah', label: 'Syariah' },
    { id: 'non_syariah', label: 'Non-Syariah' },
    { id: 'lq45', label: 'LQ45' },
    { id: 'healthy', label: 'Sehat' },
    { id: 'utama', label: 'Utama' },
    { id: 'fca', label: 'FCA' },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5 flex-1 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari kode (BBCA, BBRI) atau nama..."
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-9 pr-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>
          <button
            type="submit"
            className="min-h-[40px] shrink-0 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-2 text-xs font-semibold text-white transition-colors"
          >
            Cari
          </button>
          {(appliedQ || searchInput) && (
            <button
              type="button"
              onClick={handleResetSearch}
              className="min-h-[40px] shrink-0 rounded-xl border border-slate-200 dark:border-zinc-700 px-2.5 py-2 text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]"
            >
              Reset
            </button>
          )}
        </form>
        <button
          type="button"
          disabled={syncMutation.isPending}
          onClick={() => void syncMutation.mutateAsync()}
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-medium cursor-pointer shrink-0"
          title="Perbarui Daftar Emiten IDX"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
          Sync
        </button>
      </div>

      {syncMutation.data && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400">
          Sinkron {syncMutation.data.synced_count} emiten IDX ({syncMutation.data.source}).
        </div>
      )}

      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {statusChips.map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => {
              setStatusFilter(chip.id);
              setPage(1);
            }}
            className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
              statusFilter === chip.id
                ? chip.id === 'fca'
                  ? 'bg-rose-500 text-white'
                  : chip.id === 'syariah'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                : 'border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400'
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {sectors && sectors.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => {
              setSector('all');
              setPage(1);
            }}
            className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
              sector === 'all'
                ? 'bg-slate-800 dark:bg-zinc-200 text-white dark:text-zinc-900'
                : 'border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400'
            }`}
          >
            Semua Sektor
          </button>
          {sectors.map((s) => (
            <button
              key={s.sector}
              type="button"
              onClick={() => {
                setSector(s.sector);
                setPage(1);
              }}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                sector === s.sector
                  ? 'bg-slate-800 dark:bg-zinc-200 text-white dark:text-zinc-900'
                  : 'border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400'
              }`}
            >
              {s.sector} ({s.count})
            </button>
          ))}
        </div>
      )}

      {data && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
          <span>
            <strong className="text-slate-800 dark:text-zinc-200">{data.items.length}</strong> /{' '}
            <strong className="text-slate-800 dark:text-zinc-200">{data.total}</strong> emiten
          </span>
          <button
            type="button"
            disabled={loadingQuotes || data.items.length === 0}
            onClick={() => void handleFetchPageQuotes()}
            className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${loadingQuotes ? 'animate-spin' : ''}`} />
            {loadingQuotes ? 'Memuat...' : 'Cek Harga Live'}
          </button>
        </div>
      )}

      {isLoading ? (
        <CardSkeleton />
      ) : isError || !data ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-6 w-6" />}
          title="Emiten tidak ditemukan"
          description="Coba ubah kata kunci pencarian, filter Syariah/FCA, atau sektor."
        />
      ) : (
        <>
          <div className="space-y-2">
            {data.items.map((item) => {
              const q = liveQuotes[item.symbol];
              const price = q?.current_price ?? item.current_price;
              const pctRaw = q?.change_percent ?? item.change_percent;
              const pct = pctRaw !== null && pctRaw !== undefined ? Number(pctRaw) : null;
              const isUp = (pct ?? 0) >= 0;
              const isSelected = activeSymbol === item.symbol;
              const isFCA = item.board === 'Pemantauan Khusus';

              return (
                <div
                  key={item.symbol}
                  className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2.5 transition-colors ${
                    isSelected
                      ? 'border-[#2563EB] dark:border-[#60A5FA] bg-[#2563EB]/5 dark:bg-[#60A5FA]/10'
                      : 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] hover:border-[#D4D4D0] dark:hover:border-[#404040]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onSelectSymbol(
                        item.symbol,
                        `${item.code} - ${item.company_name}`,
                        price,
                        pctRaw,
                      )
                    }
                    className="flex-1 flex items-center justify-between gap-2.5 min-w-0 text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-semibold text-sm">{item.code}</span>
                        {item.is_syariah && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-700/10 dark:bg-emerald-400/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
                            Syariah
                          </span>
                        )}
                        {item.is_lq45 && (
                          <span className="rounded border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-1.5 py-0.5 text-[11px] font-semibold text-[#5C5C57] dark:text-[#9B9B97]">
                            LQ45
                          </span>
                        )}
                        {isFCA && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-rose-600/10 dark:bg-rose-400/15 px-1.5 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                            <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                            FCA
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] truncate mt-0.5">
                        {item.company_name}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-semibold text-xs sm:text-sm tabular-nums">
                        {price ? formatIDR(price) : '-'}
                      </p>
                      <p
                        className={`text-[11px] font-semibold tabular-nums ${
                          pct === null
                            ? 'text-[#5C5C57] dark:text-[#9B9B97]'
                            : isUp
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {pct === null ? 'lihat grafik' : `${isUp ? '+' : ''}${pct.toFixed(2)}%`}
                      </p>
                    </div>
                  </button>

                  {item.in_watchlist ? (
                    <span
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-700/10 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-400 shrink-0"
                      title="Sudah di Whitelist atau Watchlist"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={addingSymbol === item.symbol}
                      onClick={() => void onQuickAddWatchlist(item)}
                      aria-label={`Tambah ${item.code} ke Whitelist`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#2563EB]/10 disabled:opacity-50 shrink-0"
                      title="Tambah ke Whitelist"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

              <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
              Hal {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function StocksPage() {
  const { t } = useT();
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<'watchlist' | 'whitelist' | 'idx'>('watchlist');
  const [addingSymbol, setAddingSymbol] = useState<string | null>(null);
  const [chartSymbol, setChartSymbol] = useState<string>('^JKSE');
  const [chartTitle, setChartTitle] = useState<string>('IHSG (Indeks Harga Saham Gabungan)');
  const [activePrice, setActivePrice] = useState<string | null>(null);
  const [activePct, setActivePct] = useState<string | null>(null);
  const [scrubInfo, setScrubInfo] = useState<{
    price: number;
    pct: number;
    timeLabel: string;
  } | null>(null);
  const [chartCollapsed, setChartCollapsed] = useState(false);
  const [pinChart, setPinChart] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<WatchlistItem | null>(null);

  const [editItem, setEditItem] = useState<WatchlistItem | null>(null);
  const [editLots, setEditLots] = useState('0');
  const [editAvgBuy, setEditAvgBuy] = useState('0');
  const [editTargetBuy, setEditTargetBuy] = useState('');
  const [editTargetSell, setEditTargetSell] = useState('');
  const [editAlert, setEditAlert] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['stocks-watchlist'],
    queryFn: () => apiFetch<WatchlistSummary>('/stocks/watchlist'),
  });

  const { data: marketOverview } = useQuery({
    queryKey: ['stocks-market-overview'],
    queryFn: () => apiFetch<BatchQuoteMap>('/stocks/market-overview'),
  });

  // Auto-compact chart when scrolling down on mobile unless user pinned it
  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 130);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const addMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<WatchlistItem>('/stocks/watchlist', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['stocks-watchlist'] });
      void qc.invalidateQueries({ queryKey: ['idx-directory'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Record<string, unknown> }) =>
      apiFetch<WatchlistItem>(`/stocks/watchlist/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['stocks-watchlist'] });
      void qc.invalidateQueries({ queryKey: ['idx-directory'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/stocks/watchlist/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['stocks-watchlist'] });
      void qc.invalidateQueries({ queryKey: ['idx-directory'] });
    },
  });

  const refreshMutation = useMutation({
    mutationFn: () => apiFetch<{ refreshed: number }>('/stocks/refresh', { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['stocks-watchlist'] });
      void qc.invalidateQueries({ queryKey: ['stocks-market-overview'] });
    },
  });

  const [addOpen, setAddOpen] = useState(false);
  const activeQuickAction = useUIStore((s) => s.activeQuickAction);
  const openQuickAction = useUIStore((s) => s.openQuickAction);

  useEffect(() => {
    if (activeQuickAction === 'stock_add') {
      setAddOpen(true);
      openQuickAction(null);
    }
  }, [activeQuickAction, openQuickAction]);

  const [symbol, setSymbol] = useState('');
  const [lotsOrShares, setLotsOrShares] = useState('0');
  const [avgBuy, setAvgBuy] = useState('0');
  const [targetBuy, setTargetBuy] = useState('');
  const [targetSell, setTargetSell] = useState('');
  const [alertEnabled, setAlertEnabled] = useState(false);

  const isIDX = symbol.trim().toUpperCase().endsWith('.JK');

  const selectInlineChart = (
    sym: string,
    title: string,
    price?: string | null,
    pct?: string | null,
  ) => {
    setChartSymbol(sym);
    setChartTitle(title);
    setActivePrice(price ?? null);
    setActivePct(pct ?? null);
    setScrubInfo(null);
    setChartCollapsed(false);
  };

  useEffect(() => {
    const symParam = searchParams.get('symbol');
    if (!symParam || !data) return;
    const found = data.items.find((i) => i.symbol.toUpperCase() === symParam.toUpperCase());
    if (found) {
      selectInlineChart(
        found.symbol,
        `${found.symbol}${found.display_name ? ` - ${found.display_name}` : ''}`,
        found.current_price,
        found.change_percent,
      );
    } else {
      selectInlineChart(symParam.toUpperCase(), symParam.toUpperCase());
    }
  }, [searchParams, data]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const rawQty = Number(lotsOrShares) || 0;
    const ownedShares = isIDX ? rawQty * 100 : rawQty;
    await addMutation.mutateAsync({
      symbol: symbol.trim().toUpperCase(),
      owned_shares: ownedShares,
      avg_buy_price: Number(avgBuy) || 0,
      target_buy_price: targetBuy ? Number(targetBuy) : null,
      target_sell_price: targetSell ? Number(targetSell) : null,
      alert_enabled: alertEnabled,
    });
    setSymbol('');
    setLotsOrShares('0');
    setAvgBuy('0');
    setTargetBuy('');
    setTargetSell('');
    setAddOpen(false);
  };

  const handleQuickAddIdx = async (item: IdxEmitenItem) => {
    setAddingSymbol(item.symbol);
    try {
      await addMutation.mutateAsync({
        symbol: item.symbol,
        display_name: item.company_name,
        owned_shares: 0,
        avg_buy_price: 0,
        alert_enabled: false,
      });
    } finally {
      setAddingSymbol(null);
    }
  };

  if (isLoading) return <CardSkeleton />;
  if (isError || !data) return <ErrorState onRetry={() => void refetch()} />;

  const ihsg = marketOverview?.['^JKSE'];
  const usdidr = marketOverview?.['USDIDR=X'];
  const ihsgPct = ihsg?.change_percent ? Number(ihsg.change_percent) : null;
  const usdPct = usdidr?.change_percent ? Number(usdidr.change_percent) : null;

  const ownedItems = data.items.filter((i) => Number(i.owned_shares) > 0);
  const whitelistItems = data.items.filter((i) => Number(i.owned_shares) === 0);

  const openEditModal = (item: WatchlistItem) => {
    const isId = item.symbol.endsWith('.JK');
    const qty = Number(item.owned_shares);
    setEditItem(item);
    setEditLots(String(isId ? qty / 100 : qty));
    setEditAvgBuy(String(Number(item.avg_buy_price)));
    setEditTargetBuy(item.target_buy_price ? String(Number(item.target_buy_price)) : '');
    setEditTargetSell(item.target_sell_price ? String(Number(item.target_sell_price)) : '');
    setEditAlert(item.alert_enabled);
  };

  const handleEditSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    const isId = editItem.symbol.endsWith('.JK');
    const rawQty = Number(editLots) || 0;
    await updateMutation.mutateAsync({
      id: editItem.id,
      payload: {
        owned_shares: isId ? rawQty * 100 : rawQty,
        avg_buy_price: Number(editAvgBuy) || 0,
        target_buy_price: editTargetBuy ? Number(editTargetBuy) : null,
        target_sell_price: editTargetSell ? Number(editTargetSell) : null,
        alert_enabled: editAlert,
      },
    });
    setEditItem(null);
  };

  const isMobileCompact = isScrolled && !pinChart && chartCollapsed;
  const rawDisplayPrice =
    activePrice ??
    (chartSymbol === '^JKSE'
      ? ihsg?.current_price
      : chartSymbol === 'USDIDR=X'
        ? usdidr?.current_price ?? data.usd_idr_rate
        : null);
  const displayPrice = scrubInfo ? String(scrubInfo.price) : rawDisplayPrice;
  const displayPctRaw =
    activePct ??
    (chartSymbol === '^JKSE'
      ? ihsg?.change_percent
      : chartSymbol === 'USDIDR=X'
        ? usdidr?.change_percent
        : null);
  const displayPct = scrubInfo
    ? scrubInfo.pct
    : displayPctRaw !== null && displayPctRaw !== undefined
      ? Number(displayPctRaw)
      : null;

  return (
    <div className="space-y-4 pb-24">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{t('stocks.title')}</h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            {t('stocks.subtitle')}
          </p>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            disabled={refreshMutation.isPending}
            onClick={() => void refreshMutation.mutateAsync()}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-zinc-700 px-2.5 py-2 text-xs font-medium cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshMutation.isPending ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{t('stocks.refresh')}</span>
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('stocks.addSymbol')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() =>
            selectInlineChart(
              '^JKSE',
              'IHSG (Indeks Harga Saham Gabungan)',
              ihsg?.current_price,
              ihsg?.change_percent,
            )
          }
          className={`text-left rounded-2xl border p-3 flex items-center justify-between gap-2 transition-all cursor-pointer ${
            chartSymbol === '^JKSE'
              ? 'border-indigo-500 bg-indigo-500/10'
              : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-indigo-500/40'
          }`}
        >
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 flex items-center gap-1">
              <TrendingUp className="h-3 w-3 text-[#2563EB] dark:text-[#60A5FA]" />
              IHSG
            </p>
            <p className="text-sm sm:text-base font-semibold tabular-nums truncate">
              {ihsg?.current_price
                ? Number(ihsg.current_price).toLocaleString('id-ID', { maximumFractionDigits: 2 })
                : '-'}
            </p>
          </div>
          {ihsgPct !== null && (
            <span
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums shrink-0 ${
                ihsgPct >= 0
                  ? 'bg-emerald-700/10 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-400'
                  : 'bg-rose-600/10 dark:bg-rose-400/15 text-rose-600 dark:text-rose-400'
              }`}
            >
              {ihsgPct >= 0 ? '+' : ''}
              {ihsgPct.toFixed(2)}%
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() =>
            selectInlineChart(
              'USDIDR=X',
              'Kurs Dolar AS / Rupiah (USD/IDR)',
              usdidr?.current_price ?? data.usd_idr_rate,
              usdidr?.change_percent,
            )
          }
          className={`text-left rounded-xl border p-3 flex items-center justify-between gap-2 transition-colors ${
            chartSymbol === 'USDIDR=X'
              ? 'border-[#2563EB] dark:border-[#60A5FA] bg-[#2563EB]/5 dark:bg-[#60A5FA]/10'
              : 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] hover:border-[#D4D4D0] dark:hover:border-[#404040]'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] flex items-center gap-1">
              <DollarSign className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              USD / IDR
            </p>
            <p className="text-sm sm:text-base font-semibold tabular-nums truncate">
              {usdidr?.current_price
                ? formatIDR(usdidr.current_price)
                : formatIDR(data.usd_idr_rate)}
            </p>
          </div>
          {usdPct !== null && (
            <span
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums shrink-0 ${
                usdPct >= 0
                  ? 'bg-emerald-700/10 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-400'
                  : 'bg-rose-600/10 dark:bg-rose-400/15 text-rose-600 dark:text-rose-400'
              }`}
            >
              {usdPct >= 0 ? '+' : ''}
              {usdPct.toFixed(2)}%
            </span>
          )}
        </button>
      </div>

      <div className="lg:grid lg:grid-cols-12 lg:gap-5 space-y-3 lg:space-y-0 items-start">
        <div className="lg:col-span-5 lg:order-2 sticky top-16 lg:top-20 z-20">
          <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-3.5 sm:p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs sm:text-sm font-bold truncate">{chartTitle}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                  {displayPrice && (
                    <span className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                      {chartSymbol === '^JKSE'
                        ? Number(displayPrice).toLocaleString('id-ID', { maximumFractionDigits: 2 })
                        : chartSymbol.endsWith('.JK') || chartSymbol === 'USDIDR=X'
                          ? formatIDR(displayPrice)
                          : formatUSD(displayPrice)}
                    </span>
                  )}
                  {displayPct !== null && (
                    <span
                      className={`font-semibold ${
                        displayPct >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {displayPct >= 0 ? '+' : ''}
                      {displayPct.toFixed(2)}%
                    </span>
                  )}
                  {scrubInfo && (
                    <span className="text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                      • {scrubInfo.timeLabel}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {chartSymbol !== '^JKSE' && (
                  <button
                    type="button"
                    onClick={() =>
                      selectInlineChart(
                        '^JKSE',
                        'IHSG (Indeks Harga Saham Gabungan)',
                        ihsg?.current_price,
                        ihsg?.change_percent,
                      )
                    }
                    className="rounded-lg border border-slate-200 dark:border-zinc-700 px-2 py-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 cursor-pointer"
                  >
                    IHSG
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPinChart((p) => !p)}
                  className={`lg:hidden rounded-lg border p-1.5 cursor-pointer ${
                    pinChart
                      ? 'border-indigo-500 bg-indigo-500/15 text-[#2563EB] dark:text-[#60A5FA]'
                      : 'border-slate-200 dark:border-zinc-700 text-[#5C5C57] dark:text-[#9B9B97]'
                  }`}
                  title={pinChart ? 'Lepas kunci grafik' : 'Kunci grafik tetap terbuka'}
                >
                  {pinChart ? <Pin className="h-3.5 w-3.5" /> : <PinOff className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setChartCollapsed((c) => !c)}
                  className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 dark:border-zinc-700 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  {chartCollapsed ? (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      Grafik
                    </>
                  ) : (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      Tutup
                    </>
                  )}
                </button>
              </div>
            </div>

            {!isMobileCompact && !chartCollapsed && (
              <StockChart
                symbol={chartSymbol}
                onLatestSummary={(price, pct) => {
                  setActivePrice(String(price));
                  setActivePct(pct.toFixed(2));
                }}
                onScrubPoint={setScrubInfo}
              />
            )}
          </div>
        </div>

        <div className="lg:col-span-7 lg:order-1 space-y-3">
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1">
            <button
              type="button"
              onClick={() => setTab('watchlist')}
              className={`rounded-xl py-2 px-2 text-[11px] sm:text-xs font-semibold truncate cursor-pointer transition-colors ${
                tab === 'watchlist'
                  ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                  : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              Portofolio ({ownedItems.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('whitelist')}
              className={`rounded-xl py-2 px-2 text-[11px] sm:text-xs font-semibold truncate cursor-pointer transition-colors ${
                tab === 'whitelist'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              Whitelist ({whitelistItems.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('idx')}
              className={`rounded-xl py-2 px-2 text-[11px] sm:text-xs font-semibold truncate cursor-pointer transition-colors ${
                tab === 'idx'
                  ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                  : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              IDX (951)
            </button>
          </div>

          {tab === 'idx' ? (
            <IdxDirectoryTab
              activeSymbol={chartSymbol}
              onSelectSymbol={selectInlineChart}
              onQuickAddWatchlist={handleQuickAddIdx}
              addingSymbol={addingSymbol}
            />
          ) : tab === 'whitelist' ? (
            whitelistItems.length === 0 ? (
              <EmptyState
                icon={<TrendingUp className="h-6 w-6" />}
                title="Whitelist masih kosong"
                description="Buka tab 'IDX (951)' lalu tekan '+' untuk mengumpulkan saham incaran Anda."
                actionLabel="Jelajahi Emiten IDX"
                onAction={() => setTab('idx')}
              />
            ) : (
              <div className="space-y-2">
                {whitelistItems.map((item) => {
                  const pct = Number(item.change_percent ?? 0);
                  const isUp = pct >= 0;
                  const isUsd = item.currency === 'USD';
                  const isSelected = chartSymbol === item.symbol;

                  return (
                    <div
                      key={item.id}
                      className={`rounded-xl border px-3 py-2.5 space-y-2 transition-colors ${
                        isSelected
                          ? 'border-[#2563EB] dark:border-[#60A5FA] bg-[#2563EB]/5 dark:bg-[#60A5FA]/10'
                          : 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] hover:border-[#D4D4D0] dark:hover:border-[#404040]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            selectInlineChart(
                              item.symbol,
                              `${item.symbol}${item.display_name ? ` - ${item.display_name}` : ''}`,
                              item.current_price,
                              item.change_percent,
                            )
                          }
                          className="flex-1 flex items-center justify-between gap-2 min-w-0 text-left"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-sm">{item.symbol}</span>
                              <span className="rounded bg-emerald-700/10 dark:bg-emerald-400/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                Whitelist
                              </span>
                              {item.alert_enabled && (
                                <Bell className="h-3 w-3 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                              )}
                            </div>
                            <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] truncate">
                              {item.display_name}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-semibold text-xs sm:text-sm tabular-nums">
                              {item.current_price
                                ? isUsd
                                  ? formatUSD(item.current_price)
                                  : formatIDR(item.current_price)
                                : '-'}
                            </p>
                            <p
                              className={`text-[11px] font-semibold tabular-nums ${
                                isUp
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {isUp ? '+' : ''}
                              {pct.toFixed(2)}%
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          aria-label={`Hapus ${item.symbol} dari Whitelist`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-black/5 dark:hover:bg-white/5 shrink-0"
                          title="Hapus dari Whitelist"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between pt-1.5 border-t border-[#E9E9E7] dark:border-[#2F2F2F] text-xs">
                        <span className="text-[#5C5C57] dark:text-[#9B9B97]">
                          {item.target_buy_price
                            ? `Target: ${formatIDR(item.target_buy_price)}`
                            : 'Pantauan'}
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="min-h-[36px] rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-2.5 py-1 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#2563EB]/10"
                        >
                          + Catat Beli / Lot
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <>
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    Nilai Portofolio (IDR)
                  </p>
                  <p className="mt-0.5 text-2xl font-bold tabular-nums">
                    <PrivacyBlur>{formatIDR(data.total_portfolio_idr)}</PrivacyBlur>
                  </p>
                </div>
              </div>

              {ownedItems.length === 0 ? (
                <EmptyState
                  icon={<TrendingUp className="h-6 w-6" />}
                  title="Belum ada kepemilikan saham"
                  description="Catat saham yang Anda miliki atau pindahkan saham incaran dari tab Whitelist."
                  actionLabel="Buka Whitelist"
                  onAction={() => setTab('whitelist')}
                />
              ) : (
                <div className="space-y-2">
                  {ownedItems.map((item) => {
                    const pct = Number(item.change_percent ?? 0);
                    const isUp = pct >= 0;
                    const isUsd = item.currency === 'USD';
                    const pl = Number(item.unrealized_pl_idr);
                    const isSelected = chartSymbol === item.symbol;

                    return (
                      <div
                        key={item.id}
                        className={`rounded-xl border px-3.5 py-3 space-y-2 transition-colors ${
                          isSelected
                            ? 'border-[#2563EB] dark:border-[#60A5FA] bg-[#2563EB]/5 dark:bg-[#60A5FA]/10'
                            : 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] hover:border-[#D4D4D0] dark:hover:border-[#404040]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              selectInlineChart(
                                item.symbol,
                                `${item.symbol}${item.display_name ? ` - ${item.display_name}` : ''}`,
                                item.current_price,
                                item.change_percent,
                              )
                            }
                            className="flex-1 flex items-center justify-between gap-2 min-w-0 text-left"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-sm">{item.symbol}</span>
                                {item.alert_enabled && (
                                  <Bell className="h-3 w-3 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                                )}
                              </div>
                              <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] truncate">
                                {item.display_name}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-semibold text-xs sm:text-sm tabular-nums">
                                {item.current_price
                                  ? isUsd
                                    ? formatUSD(item.current_price)
                                    : formatIDR(item.current_price)
                                  : '-'}
                              </p>
                              <p
                                className={`text-[11px] font-semibold tabular-nums ${
                                  isUp
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {isUp ? '+' : ''}
                                {pct.toFixed(2)}%
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            aria-label={`Hapus ${item.symbol} dari Watchlist`}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-black/5 dark:hover:bg-white/5 shrink-0"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="pt-1.5 border-t border-[#E9E9E7] dark:border-[#2F2F2F] flex items-center justify-between text-xs">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="min-h-[36px] text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#2563EB] dark:hover:text-[#60A5FA] tabular-nums"
                          >
                            {item.symbol.endsWith('.JK')
                              ? `${Number(item.owned_shares) / 100} lot`
                              : `${item.owned_shares} lbr`}{' '}
                            - Edit
                          </button>
                          <span
                            className={`font-semibold tabular-nums ${
                              pl >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            <PrivacyBlur>
                              {pl >= 0 ? '+' : ''}
                              {formatIDR(pl)} ({item.unrealized_pl_percent}%)
                            </PrivacyBlur>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <StockTradesDividendsPanel />

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Tambah Emiten Saham">
        <form onSubmit={(e) => void handleAdd(e)} className="space-y-4">
          <input
            type="text"
            required
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            placeholder="Simbol (BBCA.JK, AAPL, NVDA)"
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm uppercase focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">
                {isIDX ? 'Jumlah Lot (x100 lbr)' : 'Jumlah Lembar'}
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={lotsOrShares}
                onChange={(e) => setLotsOrShares(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Harga Beli Rata-rata</label>
              {isIDX ? (
                <CurrencyInput allowZero value={avgBuy} onValueChange={setAvgBuy} />
              ) : (
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={avgBuy}
                  onChange={(e) => setAvgBuy(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                />
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {isIDX ? (
              <CurrencyInput
                value={targetBuy}
                onValueChange={setTargetBuy}
                placeholder="Target Beli"
              />
            ) : (
              <input
                type="number"
                step="any"
                value={targetBuy}
                onChange={(e) => setTargetBuy(e.target.value)}
                placeholder="Target Beli (Alert)"
                className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
            )}
            {isIDX ? (
              <CurrencyInput
                value={targetSell}
                onValueChange={setTargetSell}
                placeholder="Target Jual"
              />
            ) : (
              <input
                type="number"
                step="any"
                value={targetSell}
                onChange={(e) => setTargetSell(e.target.value)}
                placeholder="Target Jual (Alert)"
                className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
            )}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
            <ToggleSwitch
              checked={alertEnabled}
              onChange={setAlertEnabled}
              label="Aktifkan Price Alert Web Push"
            />
          </div>
          <button
            type="submit"
            disabled={addMutation.isPending}
            className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            {addMutation.isPending ? 'Menambahkan...' : 'Simpan ke Watchlist'}
          </button>
        </form>
      </Modal>

      <Modal
        open={editItem !== null}
        onClose={() => setEditItem(null)}
        title={editItem ? `Atur ${editItem.symbol}` : ''}
      >
        {editItem && (
          <form onSubmit={(e) => void handleEditSave(e)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  {editItem.symbol.endsWith('.JK') ? 'Jumlah Lot (x100 lbr)' : 'Jumlah Lembar'}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={editLots}
                  onChange={(e) => setEditLots(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Harga Beli Rata-rata</label>
                {editItem.symbol.endsWith('.JK') ? (
                  <CurrencyInput allowZero value={editAvgBuy} onValueChange={setEditAvgBuy} />
                ) : (
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editAvgBuy}
                    onChange={(e) => setEditAvgBuy(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                  />
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {editItem.symbol.endsWith('.JK') ? (
                <CurrencyInput
                  value={editTargetBuy}
                  onValueChange={setEditTargetBuy}
                  placeholder="Target Beli"
                />
              ) : (
                <input
                  type="number"
                  step="any"
                  value={editTargetBuy}
                  onChange={(e) => setEditTargetBuy(e.target.value)}
                  placeholder="Target Beli (Alert)"
                  className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                />
              )}
              {editItem.symbol.endsWith('.JK') ? (
                <CurrencyInput
                  value={editTargetSell}
                  onValueChange={setEditTargetSell}
                  placeholder="Target Jual"
                />
              ) : (
                <input
                  type="number"
                  step="any"
                  value={editTargetSell}
                  onChange={(e) => setEditTargetSell(e.target.value)}
                  placeholder="Target Jual (Alert)"
                  className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                />
              )}
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
              <ToggleSwitch
                checked={editAlert}
                onChange={setEditAlert}
                label="Aktifkan Price Alert Web Push"
              />
            </div>
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              {updateMutation.isPending ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </form>
        )}
      </Modal>

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Emiten"
        message={
          deleteTarget
            ? `Hapus ${deleteTarget.symbol} dari daftar pantauan / portofolio?`
            : ''
        }
        loading={deleteMutation.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteMutation.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
