import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addMonths,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  format,
  getDay,
  isSameDay,
  startOfMonth,
  subMonths,
} from 'date-fns';
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Pencil,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '@/api/client';
import { ToggleSwitch } from '@/components/FormControls';
import { ConfirmModal, Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { useT } from '@/lib/i18n';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import { CalendarTasksPanel } from '@/features/calendar/components/CalendarTasksPanel';
import { PeriodDailyLogPanel } from '@/features/calendar/components/PeriodDailyLogPanel';
import { formatDateID, formatDateTimeID } from '@/lib/formatters';
import { useUIStore } from '@/stores/uiStore';

type EventSource =
  | 'yahoo'
  | 'manual'
  | 'holiday'
  | 'observance'
  | 'subscription'
  | 'debt'
  | 'goal';

interface CalendarEvent {
  id: number;
  external_uid?: string | null;
  source: EventSource;
  title: string;
  description: string | null;
  start_time: string;
  is_all_day: boolean;
}

interface PeriodCycle {
  id: number;
  start_date: string;
  end_date: string | null;
}

interface PeriodPrediction {
  has_data: boolean;
  avg_cycle_length: number;
  avg_period_length: number;
  next_period_start: string | null;
  next_period_end: string | null;
  ovulation_date: string | null;
  fertile_window_start: string | null;
  fertile_window_end: string | null;
  pms_window_start: string | null;
  pms_window_end: string | null;
  current_phase: string;
  status_label: string;
}

interface PeriodTrackerData {
  cycles: PeriodCycle[];
  prediction: PeriodPrediction;
}

function moneyRouteForSource(source: EventSource): string | null {
  if (source === 'subscription') return '/money?tab=subscriptions';
  if (source === 'debt') return '/money?tab=split';
  if (source === 'goal') return '/money?tab=goals';
  return null;
}

export function CalendarPage() {
  const { t } = useT();
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const [cursorMonth, setCursorMonth] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const flags = useUIStore((s) => s.featureFlags);
  const periodEnabled = flags.period_tracker;
  const [showFinancial, setShowFinancial] = useState(() => flags.money);
  const autoSeededYearsRef = useRef<Set<number>>(new Set());

  // Deep-link support from Money (e.g. /calendar?date=2027-01-15)
  useEffect(() => {
    const dateParam = searchParams.get('date');
    if (!dateParam || !/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) return;
    const parsed = new Date(`${dateParam}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      setCursorMonth(parsed);
      setSelectedDate(parsed);
    }
  }, [searchParams]);

  const {
    data: events,
    isLoading: evLoading,
    isError: evError,
    refetch: refetchEvents,
  } = useQuery({
    queryKey: ['calendar-events', showFinancial],
    queryFn: () =>
      apiFetch<CalendarEvent[]>(`/calendar/events?include_financial=${showFinancial}`),
  });

  const {
    data: periodData,
    isLoading: pLoading,
    isError: pError,
    refetch: refetchPeriod,
  } = useQuery({
    queryKey: ['period-cycles'],
    queryFn: () => apiFetch<PeriodTrackerData>('/period/cycles'),
  });

  const createEv = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<CalendarEvent>('/calendar/events', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['calendar-events'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const deleteEv = useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/calendar/events/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['calendar-events'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const seedHolidays = useMutation({
    mutationFn: ({ year, force = false }: { year: number; force?: boolean }) =>
      apiFetch<{ year: number; inserted_or_updated: number; status: string }>(
        `/calendar/seed-holidays?year=${year}&force=${force}`,
        { method: 'POST' },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['calendar-events'] }),
  });

  const createCycle = useMutation({
    mutationFn: (payload: { start_date: string; end_date: string | null }) =>
      apiFetch<PeriodCycle>('/period/cycles', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['period-cycles'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const updateCycle = useMutation({
    mutationFn: ({
      id,
      start_date,
      end_date,
    }: {
      id: number;
      start_date: string;
      end_date: string | null;
    }) =>
      apiFetch<PeriodCycle>(`/period/cycles/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ start_date, end_date }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['period-cycles'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const deleteCycle = useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/period/cycles/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['period-cycles'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const viewedYear = cursorMonth.getFullYear();

  // Auto-seed Indonesian holidays for the currently viewed year (e.g. 2026, 2027, 2028) when empty!
  useEffect(() => {
    if (!events || seedHolidays.isPending) return;
    if (autoSeededYearsRef.current.has(viewedYear)) return;
    const hasHolidayForYear = events.some(
      (ev) => ev.source === 'holiday' && new Date(ev.start_time).getFullYear() === viewedYear,
    );
    if (!hasHolidayForYear && viewedYear >= 2024 && viewedYear <= 2035) {
      autoSeededYearsRef.current.add(viewedYear);
      void seedHolidays.mutateAsync({ year: viewedYear, force: true });
    }
  }, [events, viewedYear, seedHolidays]);

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [isAllDay, setIsAllDay] = useState(false);
  const [startTime, setStartTime] = useState('');
  const [description, setDescription] = useState('');
  const [deleteEventTarget, setDeleteEventTarget] = useState<CalendarEvent | null>(null);

  const [periodModalMode, setPeriodModalMode] = useState<'start' | 'end' | 'edit'>('start');
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [editingCycle, setEditingCycle] = useState<PeriodCycle | null>(null);
  const [startDate, setStartDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState('');
  const [cycleError, setCycleError] = useState('');
  const [deleteCycleTarget, setDeleteCycleTarget] = useState<PeriodCycle | null>(null);

  const activeQuickAction = useUIStore((s) => s.activeQuickAction);
  const openQuickAction = useUIStore((s) => s.openQuickAction);

  useEffect(() => {
    if (activeQuickAction === 'event_add') {
      setStartTime(`${format(selectedDate, 'yyyy-MM-dd')}T09:00`);
      setEventModalOpen(true);
      openQuickAction(null);
    } else if (activeQuickAction === 'period_add') {
      setEditingCycle(null);
      setStartDate(format(selectedDate, 'yyyy-MM-dd'));
      setEndDate('');
      setCycleError('');
      setPeriodModalOpen(true);
      openQuickAction(null);
    }
  }, [activeQuickAction, openQuickAction, selectedDate]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    if (!events) return map;
    for (const ev of events) {
      const key = format(new Date(ev.start_time), 'yyyy-MM-dd');
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    return map;
  }, [events]);

  if (evLoading || pLoading) return <CardSkeleton />;
  if (evError || pError || !events || !periodData) {
    return (
      <ErrorState
        onRetry={() => {
          void refetchEvents();
          void refetchPeriod();
        }}
      />
    );
  }

  const { cycles, prediction } = periodData;
  const openCycle = cycles.find((c) => !c.end_date) ?? null;

  const today = new Date();
  const todayIso = format(today, 'yyyy-MM-dd');
  const monthStart = startOfMonth(cursorMonth);
  const days = eachDayOfInterval({
    start: monthStart,
    end: endOfMonth(cursorMonth),
  });
  const leadingEmpty = getDay(monthStart);

  const selectedKey = format(selectedDate, 'yyyy-MM-dd');
  const selectedEvents = eventsByDate.get(selectedKey) ?? [];
  const monthPrefix = format(cursorMonth, 'yyyy-MM');
  const monthEvents = events.filter(
    (ev) => format(new Date(ev.start_time), 'yyyy-MM') === monthPrefix,
  );

  const monthLabel = new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(cursorMonth);

  const selectedLabel = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(selectedDate);

  const getPeriodPhaseForIso = (
    iso: string,
  ): {
    label: string | null;
    cellCls: string;
  } => {
    if (!periodEnabled) return { label: null, cellCls: '' };
    for (const c of cycles) {
      const s = c.start_date;
      const e = c.end_date ?? (todayIso >= s ? todayIso : s);
      if (iso >= s && iso <= e) {
        return {
          label: 'Haid Aktual',
          cellCls: 'bg-rose-500/20 border border-rose-500/60',
        };
      }
    }
    if (prediction.has_data) {
      if (prediction.ovulation_date && iso === prediction.ovulation_date) {
        return {
          label: 'Hari Ovulasi',
          cellCls: 'bg-teal-500/20 ring-1 ring-teal-400/80',
        };
      }
      if (
        prediction.fertile_window_start &&
        prediction.fertile_window_end &&
        iso >= prediction.fertile_window_start &&
        iso <= prediction.fertile_window_end
      ) {
        return {
          label: 'Masa Subur',
          cellCls: 'bg-teal-500/15',
        };
      }
      if (
        prediction.pms_window_start &&
        prediction.pms_window_end &&
        iso >= prediction.pms_window_start &&
        iso <= prediction.pms_window_end
      ) {
        return {
          label: 'Fase PMS',
          cellCls: 'bg-amber-500/15',
        };
      }
      if (
        prediction.next_period_start &&
        prediction.next_period_end &&
        iso >= prediction.next_period_start &&
        iso <= prediction.next_period_end
      ) {
        return {
          label: 'Prediksi Haid',
          cellCls: 'border border-dashed border-rose-500/70 bg-rose-500/10',
        };
      }
    }
    return { label: null, cellCls: '' };
  };

  const selectedPeriodInfo = getPeriodPhaseForIso(selectedKey);

  const openEventModalForSelected = () => {
    setIsAllDay(false);
    setStartTime(`${selectedKey}T09:00`);
    setEventModalOpen(true);
  };

  const openNewPeriodModal = () => {
    setPeriodModalMode('start');
    setEditingCycle(null);
    setStartDate(selectedKey);
    setEndDate('');
    setCycleError('');
    setPeriodModalOpen(true);
  };

  const openFinishOrEditCycle = (cycle: PeriodCycle, finishOnly = false) => {
    setPeriodModalMode(finishOnly ? 'end' : 'edit');
    setEditingCycle(cycle);
    setStartDate(cycle.start_date);
    setEndDate(
      cycle.end_date
        ? cycle.end_date
        : finishOnly
          ? todayIso >= cycle.start_date
            ? todayIso
            : cycle.start_date
          : '',
    );
    setCycleError('');
    setPeriodModalOpen(true);
  };

  const jumpToToday = () => {
    const now = new Date();
    setCursorMonth(now);
    setSelectedDate(now);
  };

  const handleCreateEvent = async (e: FormEvent) => {
    e.preventDefault();
    const isoStart = isAllDay
      ? new Date(`${startTime.slice(0, 10)}T00:00:00`).toISOString()
      : new Date(startTime).toISOString();
    await createEv.mutateAsync({
      title: title.trim(),
      start_time: isoStart,
      is_all_day: isAllDay,
      description: description.trim() || null,
    });
    setTitle('');
    setStartTime('');
    setDescription('');
    setEventModalOpen(false);
  };

  const handleSaveCycle = async (e: FormEvent) => {
    e.preventDefault();
    setCycleError('');
    if (endDate && endDate < startDate) {
      setCycleError('Tanggal selesai haid tidak boleh sebelum tanggal mulai.');
      return;
    }
    try {
      if (editingCycle) {
        await updateCycle.mutateAsync({
          id: editingCycle.id,
          start_date: startDate,
          end_date: endDate || null,
        });
      } else {
        await createCycle.mutateAsync({
          start_date: startDate,
          end_date: endDate || null,
        });
      }
      setPeriodModalOpen(false);
    } catch (err) {
      setCycleError(err instanceof Error ? err.message : 'Gagal menyimpan siklus');
    }
  };

  const dotColor = (source: EventSource) => {
    if (source === 'holiday') return 'bg-rose-500';
    if (source === 'observance') return 'bg-amber-500';
    if (source === 'subscription' || source === 'debt' || source === 'goal') return 'bg-emerald-500';
    return 'bg-[#2563EB]';
  };

  const sourceBadge = (source: EventSource) => {
    if (source === 'holiday')
      return { label: 'Libur Nasional', cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-400' };
    if (source === 'observance')
      return { label: 'Peringatan', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-400' };
    if (source === 'subscription')
      return {
        label: 'Langganan',
        cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
      };
    if (source === 'debt')
      return {
        label: 'Utang / Piutang',
        cls: 'bg-orange-500/15 text-orange-700 dark:text-orange-400',
      };
    if (source === 'goal')
      return {
        label: 'Target Tabungan',
        cls: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-400',
      };
    return { label: 'Acara', cls: 'bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA]' };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('calendar.title')}</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            {t('calendar.subtitle')} ({viewedYear})
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {flags.money && (
            <button
              type="button"
              onClick={() => setShowFinancial((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                showFinancial
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-zinc-700 text-[#5C5C57] dark:text-[#9B9B97]'
              }`}
            >
              <Wallet className="h-3.5 w-3.5" />
              {t('calendar.moneyBills')}
            </button>
          )}
          <button
            type="button"
            disabled={seedHolidays.isPending}
            onClick={() => void seedHolidays.mutateAsync({ year: viewedYear, force: true })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#202020] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] px-3 py-2 text-xs font-semibold transition-colors"
          >
            <CalendarDays className="h-4 w-4 text-rose-500" />
            {seedHolidays.isPending ? t('common.loading') : `${t('calendar.loadHolidays')} ${viewedYear}`}
          </button>
          <button
            type="button"
            onClick={openEventModalForSelected}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-2 text-xs font-semibold text-white transition-colors"
          >
            <Plus className="h-4 w-4" />
            {t('calendar.addEvent')}
          </button>
          {periodEnabled && (
            <button
              type="button"
              onClick={() =>
                openCycle ? openFinishOrEditCycle(openCycle, true) : openNewPeriodModal()
              }
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-white transition-colors ${
                openCycle ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {openCycle ? <Check className="h-4 w-4" /> : <Heart className="h-4 w-4" />}
              {openCycle ? 'Berhenti Haid' : 'Mulai Haid'}
            </button>
          )}
        </div>
      </div>

      {seedHolidays.data && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-emerald-700 dark:text-emerald-400">
          Hari libur nasional &amp; peringatan tahun {seedHolidays.data.year} telah dimuat ({seedHolidays.data.inserted_or_updated} entri diperbarui).
        </div>
      )}

      {/* Simple Period Status Banner */}
      {periodEnabled && (
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/15 text-rose-500 shrink-0">
              <Heart className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-semibold">
                <PrivacyBlur>
                  {openCycle
                    ? `Sedang Haid (mulai ${formatDateID(openCycle.start_date)})`
                    : prediction.status_label}
                </PrivacyBlur>
              </p>
              {prediction.has_data && prediction.next_period_start && !openCycle && (
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  <PrivacyBlur>
                    Estimasi berikutnya: {formatDateID(prediction.next_period_start)} (rata-rata siklus{' '}
                    {prediction.avg_cycle_length} hari)
                  </PrivacyBlur>
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {openCycle ? (
              <button
                type="button"
                onClick={() => openFinishOrEditCycle(openCycle, true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
              >
                <Check className="h-3.5 w-3.5" />
                Berhenti Haid
              </button>
            ) : (
              <button
                type="button"
                onClick={openNewPeriodModal}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                Mulai Haid
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Calendar Grid */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setCursorMonth((m) => subMonths(m, 1))}
            className="rounded-xl p-2 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2">
            <span className="text-sm sm:text-base font-bold capitalize">{monthLabel}</span>
            <button
              type="button"
              onClick={jumpToToday}
              className="rounded-lg border border-slate-200 dark:border-zinc-700 px-2 py-0.5 text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#2563EB]/10 transition-colors"
            >
              Hari Ini
            </button>
          </div>
          <button
            type="button"
            onClick={() => setCursorMonth((m) => addMonths(m, 1))}
            className="rounded-xl p-2 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wide">
          {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((dayName, idx) => (
            <div
              key={dayName}
              className={`py-1 ${idx === 0 ? 'text-rose-500' : 'text-[#5C5C57] dark:text-[#9B9B97]'}`}
            >
              {dayName}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {Array.from({ length: leadingEmpty }).map((_, idx) => (
            <div key={`empty-${idx}`} className="h-11 sm:h-12" />
          ))}
          {days.map((d) => {
            const key = format(d, 'yyyy-MM-dd');
            const dayEvents = eventsByDate.get(key) ?? [];
            const periodInfo = getPeriodPhaseForIso(key);
            const isSelected = isSameDay(d, selectedDate);
            const isToday = isSameDay(d, today);
            const isSunday = getDay(d) === 0;
            const hasHoliday = dayEvents.some((ev) => ev.source === 'holiday');

            const uniqueSources = Array.from(new Set(dayEvents.map((e) => e.source))).slice(0, 4);

            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedDate(d)}
                className={`relative h-11 sm:h-12 flex flex-col items-center justify-center rounded-xl transition-all ${
                  isSelected
                    ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-sm'
                    : periodInfo.cellCls
                      ? `${periodInfo.cellCls} ${isToday ? 'ring-2 ring-[#2563EB]' : ''}`
                      : isToday
                        ? 'border-2 border-[#2563EB] bg-[#2563EB]/10 font-bold text-[#2563EB] dark:text-[#60A5FA]'
                        : 'hover:bg-slate-100 dark:hover:bg-zinc-800/80'
                }`}
              >
                <span
                  className={`text-xs sm:text-sm tabular-nums leading-none ${
                    isSelected
                      ? 'font-bold text-white'
                      : hasHoliday || isSunday
                        ? 'font-semibold text-rose-500'
                        : 'text-slate-700 dark:text-zinc-200'
                  }`}
                >
                  {format(d, 'd')}
                </span>
                <div className="mt-1 flex items-center justify-center gap-0.5 h-1.5">
                  {uniqueSources.map((src) => (
                    <span
                      key={src}
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected ? 'bg-white' : dotColor(src)
                      }`}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 pt-2 border-t border-slate-100 dark:border-zinc-800 text-[11px] text-slate-500 dark:text-zinc-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-500" /> Libur Nasional
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Langganan / Tagihan Money
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#2563EB]" /> Acara
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500" /> Peringatan
          </span>
          {periodEnabled && (
            <>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-rose-500/25 border border-rose-500/60" /> Haid / Prediksi
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-teal-500/25" /> Subur / Ovulasi
              </span>
            </>
          )}
        </div>
      </div>

      {/* Selected Date Details */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Detail Tanggal Dipilih
            </p>
            <h3 className="text-sm sm:text-base font-bold capitalize">{selectedLabel}</h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={openEventModalForSelected}
              className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB]/10 px-2.5 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#2563EB]/20 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Acara
            </button>
            {periodEnabled && (
              <button
                type="button"
                onClick={() =>
                  openCycle ? openFinishOrEditCycle(openCycle, true) : openNewPeriodModal()
                }
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  openCycle
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20'
                    : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20'
                }`}
              >
                {openCycle ? <Check className="h-3.5 w-3.5" /> : <Heart className="h-3.5 w-3.5" />}
                {openCycle ? 'Berhenti Haid' : 'Mulai Haid di Sini'}
              </button>
            )}
          </div>
        </div>

        {selectedPeriodInfo.label && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-2">
            <Heart className="h-3.5 w-3.5 shrink-0" />
            <PrivacyBlur>Status Siklus: {selectedPeriodInfo.label}</PrivacyBlur>
          </div>
        )}

        {selectedEvents.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-zinc-400 py-1">
            Tidak ada acara, libur, atau tagihan pada tanggal ini.
          </p>
        ) : (
          <div className="space-y-2.5">
            {selectedEvents.map((ev) => {
              const badge = sourceBadge(ev.source);
              const moneyHref = moneyRouteForSource(ev.source);
              return (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 p-3 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{ev.title}</span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] uppercase font-semibold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    {ev.description && (
                      <p className="text-xs text-slate-600 dark:text-zinc-300">{ev.description}</p>
                    )}
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {ev.is_all_day ? 'Sepanjang hari' : formatDateTimeID(ev.start_time)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {moneyHref && (
                      <Link
                        to={moneyHref}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 transition-colors"
                      >
                        Buka Money
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                    {ev.source === 'manual' && (
                      <button
                        type="button"
                        onClick={() => setDeleteEventTarget(ev)}
                        className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                        aria-label="Hapus acara"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Month Agenda */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
          Agenda &amp; Tagihan Bulan Ini ({monthEvents.length})
        </h3>
        {monthEvents.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="h-6 w-6" />}
            title="Belum ada agenda di bulan ini"
            description={`Ketuk 'Muat Libur ${viewedYear}' atau pilih tanggal di kalender untuk menambah acara.`}
            actionLabel="+ Tambah Acara"
            onAction={openEventModalForSelected}
          />
        ) : (
          <div className="space-y-2">
            {monthEvents.map((ev) => {
              const evDate = new Date(ev.start_time);
              const diffDays = differenceInCalendarDays(evDate, today);
              const badge = sourceBadge(ev.source);
              const moneyHref = moneyRouteForSource(ev.source);
              return (
                <div
                  key={ev.id}
                  className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 flex items-center justify-between gap-3 hover:border-[#2563EB]/40 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedDate(evDate)}
                    className="flex-1 text-left min-w-0"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{ev.title}</span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] uppercase font-semibold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                      {formatDateID(ev.start_time)}
                    </p>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    {moneyHref && (
                      <Link
                        to={moneyHref}
                        className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20"
                      >
                        Money →
                      </Link>
                    )}
                    <span className="rounded-lg bg-[#2563EB]/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-[#2563EB] dark:text-[#60A5FA]">
                      {diffDays === 0
                        ? 'Hari Ini'
                        : diffDays > 0
                          ? `H-${diffDays}`
                          : `${Math.abs(diffDays)}h lalu`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Simplified Period History */}
      {periodEnabled && cycles.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Riwayat Siklus Haid ({cycles.length})
          </h3>
          <div className="space-y-2">
            {cycles.map((c) => {
              const durationDays = c.end_date
                ? differenceInCalendarDays(
                    new Date(`${c.end_date}T00:00:00`),
                    new Date(`${c.start_date}T00:00:00`),
                  ) + 1
                : null;
              return (
                <div
                  key={c.id}
                  className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold">
                      <PrivacyBlur>
                        {formatDateID(c.start_date)}
                        {c.end_date ? ` – ${formatDateID(c.end_date)}` : ' – Masih berlangsung'}
                      </PrivacyBlur>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      {durationDays !== null ? `Durasi ${durationDays} hari` : 'Belum ditandai selesai'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!c.end_date && (
                      <button
                        type="button"
                        onClick={() => openFinishOrEditCycle(c, true)}
                        className="rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 transition-colors"
                      >
                        Berhenti Haid
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openFinishOrEditCycle(c, false)}
                      aria-label="Ubah tanggal siklus"
                      className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#2563EB] dark:hover:text-[#60A5FA] hover:bg-indigo-500/10 transition-colors"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteCycleTarget(c)}
                      aria-label="Hapus catatan siklus"
                      className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <CalendarTasksPanel />

      {periodEnabled && <PeriodDailyLogPanel />}

      {/* Create Event Modal */}
      <Modal
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        title="Tambah Tanggal Penting"
      >
        <form onSubmit={(e) => void handleCreateEvent(e)} className="space-y-4">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ulang tahun, Anniversary, Deadline..."
            className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3.5 py-2 text-sm"
          />
          <ToggleSwitch
            checked={isAllDay}
            onChange={(checked) => {
              setIsAllDay(checked);
              if (checked && startTime.includes('T')) {
                setStartTime(startTime.slice(0, 10));
              } else if (!checked && !startTime.includes('T')) {
                setStartTime(`${startTime || selectedKey}T09:00`);
              }
            }}
            label="Sepanjang Hari"
          />
          <input
            type={isAllDay ? 'date' : 'datetime-local'}
            required
            value={isAllDay ? startTime.slice(0, 10) : startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3.5 py-2 text-sm"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Catatan singkat (opsional)..."
            rows={2}
            className="w-full rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3.5 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={createEv.isPending}
            className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {createEv.isPending ? 'Menyimpan...' : 'Simpan Acara'}
          </button>
        </form>
      </Modal>

      {/* Simplified Period Modal: Start-only on Mulai Haid, End-only on Berhenti Haid */}
      <Modal
        open={periodModalOpen}
        onClose={() => setPeriodModalOpen(false)}
        title={
          periodModalMode === 'start'
            ? 'Mulai Haid'
            : periodModalMode === 'end'
              ? 'Berhenti Haid'
              : 'Ubah Tanggal Haid'
        }
        maxWidthClass="md:max-w-md"
      >
        <form onSubmit={(e) => void handleSaveCycle(e)} className="space-y-4">
          {periodModalMode !== 'end' && (
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
                Tanggal Mulai Haid
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
              />
            </div>
          )}

          {periodModalMode === 'start' && (
            <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
              Setelah dimulai, tombol akan otomatis berubah menjadi{' '}
              <strong>Berhenti Haid</strong> sampai Anda menandainya selesai.
            </p>
          )}

          {periodModalMode !== 'start' && (
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
                Tanggal Berhenti Haid
              </label>
              <input
                type="date"
                required={periodModalMode === 'end'}
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
              />
              {periodModalMode === 'end' && editingCycle && (
                <p className="mt-1.5 text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                  Siklus dimulai pada <strong>{formatDateID(editingCycle.start_date)}</strong>.
                </p>
              )}
            </div>
          )}

          {cycleError && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{cycleError}</p>
          )}

          <button
            type="submit"
            disabled={createCycle.isPending || updateCycle.isPending}
            className={`w-full min-h-[44px] rounded-xl py-2.5 text-sm font-semibold text-white transition-colors ${
              periodModalMode === 'end'
                ? 'bg-emerald-700 hover:bg-emerald-800'
                : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            {createCycle.isPending || updateCycle.isPending
              ? 'Menyimpan...'
              : periodModalMode === 'start'
                ? 'Mulai Haid Sekarang'
                : periodModalMode === 'end'
                  ? 'Konfirmasi Berhenti Haid'
                  : 'Simpan Perubahan'}
          </button>
        </form>
      </Modal>

      <ConfirmModal
        open={deleteEventTarget !== null}
        onClose={() => setDeleteEventTarget(null)}
        title="Hapus Acara"
        message={
          deleteEventTarget ? `Hapus acara "${deleteEventTarget.title}" dari kalender?` : ''
        }
        loading={deleteEv.isPending}
        onConfirm={async () => {
          if (!deleteEventTarget) return;
          await deleteEv.mutateAsync(deleteEventTarget.id);
          setDeleteEventTarget(null);
        }}
      />

      <ConfirmModal
        open={deleteCycleTarget !== null}
        onClose={() => setDeleteCycleTarget(null)}
        title="Hapus Catatan Siklus"
        message={
          deleteCycleTarget
            ? `Hapus catatan siklus tanggal ${formatDateID(deleteCycleTarget.start_date)}?`
            : ''
        }
        loading={deleteCycle.isPending}
        onConfirm={async () => {
          if (!deleteCycleTarget) return;
          await deleteCycle.mutateAsync(deleteCycleTarget.id);
          setDeleteCycleTarget(null);
        }}
      />
    </div>
  );
}
