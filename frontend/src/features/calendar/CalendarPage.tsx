import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  getDay,
  isSameDay,
  startOfMonth,
  subMonths,
} from 'date-fns';
import { CalendarDays, ChevronLeft, ChevronRight, Heart, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '@/api/client';
import { Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import { formatDateID, formatDateTimeID } from '@/lib/formatters';
import { useUIStore } from '@/stores/uiStore';

interface CalendarEvent {
  id: number;
  source: 'yahoo' | 'manual' | 'holiday' | 'observance';
  title: string;
  description: string | null;
  start_time: string;
  is_all_day: boolean;
}

interface PeriodCycle {
  id: number;
  start_date: string;
  end_date: string | null;
  flow_intensity: string | null;
  symptoms: string[];
  mood: string | null;
  notes: string | null;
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

export function CalendarPage() {
  const qc = useQueryClient();
  const [cursorMonth, setCursorMonth] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => new Date());

  const {
    data: events,
    isLoading: evLoading,
    isError: evError,
    refetch: refetchEvents,
  } = useQuery({
    queryKey: ['calendar-events'],
    queryFn: () => apiFetch<CalendarEvent[]>('/calendar/events'),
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
      apiFetch<CalendarEvent>('/calendar/events', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['calendar-events'] }),
  });

  const deleteEv = useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/calendar/events/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['calendar-events'] }),
  });

  const seedHolidays = useMutation({
    mutationFn: () =>
      apiFetch<{ year: number; inserted_or_updated: number; status: string }>(
        '/calendar/seed-holidays',
        { method: 'POST' },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['calendar-events'] }),
  });

  const createCycle = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<PeriodCycle>('/period/cycles', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['period-cycles'] }),
  });

  const deleteCycle = useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/period/cycles/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['period-cycles'] }),
  });

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('');
  const [description, setDescription] = useState('');

  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [startDate, setStartDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState('');
  const [flow, setFlow] = useState<'light' | 'medium' | 'heavy'>('medium');
  const [mood, setMood] = useState('');

  const activeQuickAction = useUIStore((s) => s.activeQuickAction);
  const openQuickAction = useUIStore((s) => s.openQuickAction);

  useEffect(() => {
    if (activeQuickAction === 'event_add') {
      setStartTime(`${format(selectedDate, 'yyyy-MM-dd')}T09:00`);
      setEventModalOpen(true);
      openQuickAction(null);
    } else if (activeQuickAction === 'period_add') {
      setStartDate(format(selectedDate, 'yyyy-MM-dd'));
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
  const today = new Date();
  const monthStart = startOfMonth(cursorMonth);
  const days = eachDayOfInterval({
    start: monthStart,
    end: endOfMonth(cursorMonth),
  });
  const leadingEmpty = getDay(monthStart);

  const selectedKey = format(selectedDate, 'yyyy-MM-dd');
  const selectedEvents = eventsByDate.get(selectedKey) ?? [];
  const monthPrefix = format(cursorMonth, 'yyyy-MM');
  const monthEvents = events.filter((ev) => format(new Date(ev.start_time), 'yyyy-MM') === monthPrefix);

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

  const getPeriodPhaseForIso = (iso: string): {
    label: string | null;
    cellCls: string;
  } => {
    for (const c of cycles) {
      const s = c.start_date;
      const e = c.end_date ?? c.start_date;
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
    setStartTime(`${selectedKey}T09:00`);
    setEventModalOpen(true);
  };

  const openPeriodModalForSelected = () => {
    setStartDate(selectedKey);
    setPeriodModalOpen(true);
  };

  const jumpToToday = () => {
    const now = new Date();
    setCursorMonth(now);
    setSelectedDate(now);
  };

  const handleCreateEvent = async (e: FormEvent) => {
    e.preventDefault();
    await createEv.mutateAsync({
      title,
      start_time: new Date(startTime).toISOString(),
      description: description || null,
    });
    setTitle('');
    setStartTime('');
    setDescription('');
    setEventModalOpen(false);
  };

  const handleCreateCycle = async (e: FormEvent) => {
    e.preventDefault();
    await createCycle.mutateAsync({
      start_date: startDate,
      end_date: endDate || null,
      flow_intensity: flow,
      mood: mood || null,
    });
    setEndDate('');
    setMood('');
    setPeriodModalOpen(false);
  };

  const dotColor = (source: CalendarEvent['source']) => {
    if (source === 'holiday') return 'bg-rose-500';
    if (source === 'observance') return 'bg-amber-500';
    return 'bg-indigo-500';
  };

  const sourceBadge = (source: CalendarEvent['source']) => {
    if (source === 'holiday') return { label: 'Libur Nasional', cls: 'bg-rose-500/15 text-rose-500' };
    if (source === 'observance') return { label: 'Peringatan', cls: 'bg-amber-500/15 text-amber-500' };
    return { label: 'Acara', cls: 'bg-indigo-500/15 text-indigo-500' };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Calendar</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Agenda, libur nasional, peringatan, dan pelacak siklus dalam satu kalender
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={seedHolidays.isPending}
            onClick={() => void seedHolidays.mutateAsync()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-3 py-2 text-xs font-medium cursor-pointer"
          >
            <CalendarDays className="h-4 w-4" />
            {seedHolidays.isPending ? 'Memuat...' : 'Muat Libur & Peringatan'}
          </button>
          <button
            type="button"
            onClick={openEventModalForSelected}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 dark:bg-indigo-500 px-3 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Acara
          </button>
          <button
            type="button"
            onClick={openPeriodModalForSelected}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-3 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Heart className="h-4 w-4" />
            Siklus
          </button>
        </div>
      </div>

      {seedHolidays.data && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-emerald-600 dark:text-emerald-400">
          {seedHolidays.data.status === 'already_cached'
            ? `Hari libur & peringatan tahun ${seedHolidays.data.year} sudah tersimpan di database.`
            : `Berhasil menyimpan ${seedHolidays.data.inserted_or_updated} hari libur & peringatan tahun ${seedHolidays.data.year} ke database.`}
        </div>
      )}

      {/* Period Status Summary Strip */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/15 text-rose-500">
            <Heart className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold">
              <PrivacyBlur>{prediction.status_label}</PrivacyBlur>
            </p>
            {prediction.has_data && prediction.next_period_start && (
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                <PrivacyBlur>
                  Estimasi berikutnya: {formatDateID(prediction.next_period_start)} (siklus{' '}
                  {prediction.avg_cycle_length}h)
                </PrivacyBlur>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Unified Mobile-style Calendar Grid */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setCursorMonth((m) => subMonths(m, 1))}
            className="rounded-xl p-2 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2">
            <span className="text-sm sm:text-base font-bold capitalize">{monthLabel}</span>
            <button
              type="button"
              onClick={jumpToToday}
              className="rounded-lg border border-slate-200 dark:border-zinc-700 px-2 py-0.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 cursor-pointer"
            >
              Hari Ini
            </button>
          </div>
          <button
            type="button"
            onClick={() => setCursorMonth((m) => addMonths(m, 1))}
            className="rounded-xl p-2 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wide">
          {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((dayName, idx) => (
            <div
              key={dayName}
              className={`py-1 ${idx === 0 ? 'text-rose-500' : 'text-slate-400 dark:text-zinc-500'}`}
            >
              {dayName}
            </div>
          ))}
        </div>

        {/* Days Grid */}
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

            const uniqueSources = Array.from(new Set(dayEvents.map((e) => e.source))).slice(0, 3);

            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedDate(d)}
                className={`h-11 sm:h-12 flex flex-col items-center justify-center rounded-xl transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-600 dark:bg-indigo-500 text-white shadow-sm'
                    : periodInfo.cellCls
                      ? periodInfo.cellCls
                      : isToday
                        ? 'border border-indigo-500/70 bg-indigo-500/10 font-bold text-indigo-600 dark:text-indigo-400'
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

        {/* Combined Legend */}
        <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 pt-2 border-t border-slate-100 dark:border-zinc-800 text-[11px] text-slate-500 dark:text-zinc-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-500" /> Libur Nasional
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500" /> Peringatan
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-indigo-500" /> Acara
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-rose-500/25 border border-rose-500/60" /> Haid / Prediksi
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-teal-500/25" /> Subur / Ovulasi
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-500/25" /> PMS
          </span>
        </div>
      </div>

      {/* Selected Date Detail Card */}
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
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/10 px-2.5 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Acara
            </button>
            <button
              type="button"
              onClick={openPeriodModalForSelected}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/20 cursor-pointer"
            >
              <Heart className="h-3.5 w-3.5" />
              Siklus
            </button>
          </div>
        </div>

        {selectedPeriodInfo.label && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-xs text-rose-500 flex items-center gap-2">
            <Heart className="h-3.5 w-3.5 shrink-0" />
            <PrivacyBlur>Status Siklus: {selectedPeriodInfo.label}</PrivacyBlur>
          </div>
        )}

        {selectedEvents.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-zinc-400 py-1">
            Tidak ada acara atau hari peringatan pada tanggal ini.
          </p>
        ) : (
          <div className="space-y-2.5">
            {selectedEvents.map((ev) => {
              const badge = sourceBadge(ev.source);
              return (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 p-3 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{ev.title}</span>
                      <span className={`rounded-md px-2 py-0.5 text-[10px] uppercase font-medium ${badge.cls}`}>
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
                  {ev.source === 'manual' && (
                    <button
                      type="button"
                      onClick={() => void deleteEv.mutateAsync(ev.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                      aria-label="Hapus acara"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Monthly Agenda List */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
          Agenda Bulan Ini ({monthEvents.length})
        </h3>
        {monthEvents.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="h-6 w-6" />}
            title="Belum ada agenda di bulan ini"
            description="Ketuk 'Muat Libur & Peringatan' atau pilih tanggal di kalender untuk menambah acara."
            actionLabel="+ Tambah Acara"
            onAction={openEventModalForSelected}
          />
        ) : (
          <div className="space-y-2">
            {monthEvents.map((ev) => {
              const evDate = new Date(ev.start_time);
              const diffDays = Math.ceil((evDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
              const badge = sourceBadge(ev.source);
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedDate(evDate)}
                  className="w-full text-left rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 flex items-center justify-between gap-3 hover:border-indigo-500/40 transition-colors cursor-pointer"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{ev.title}</span>
                      <span className={`rounded-md px-2 py-0.5 text-[10px] uppercase font-medium ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                      {formatDateID(ev.start_time)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-indigo-500/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-indigo-500">
                    {isSameDay(evDate, today)
                      ? 'Hari Ini'
                      : diffDays > 0
                        ? `H-${diffDays}`
                        : `${Math.abs(diffDays)}h lalu`}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Period History */}
      {cycles.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Riwayat Siklus ({cycles.length})
          </h3>
          <div className="space-y-2">
            {cycles.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 flex items-center justify-between"
              >
                <div>
                  <p className="text-sm font-semibold">
                    <PrivacyBlur>
                      {formatDateID(c.start_date)}
                      {c.end_date ? ` – ${formatDateID(c.end_date)}` : ''}
                    </PrivacyBlur>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Aliran: {c.flow_intensity ?? '-'} {c.mood ? `• Mood: ${c.mood}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteCycle.mutateAsync(c.id)}
                  className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Tambah Acara */}
      <Modal open={eventModalOpen} onClose={() => setEventModalOpen(false)} title="Tambah Tanggal Penting">
        <form onSubmit={(e) => void handleCreateEvent(e)} className="space-y-4">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ulang tahun, Anniversary, Deadline..."
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm outline-none"
          />
          <input
            type="datetime-local"
            required
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm outline-none"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Catatan opsional..."
            rows={2}
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm outline-none"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-indigo-600 dark:bg-indigo-500 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            Simpan Acara
          </button>
        </form>
      </Modal>

      {/* Modal Catat Siklus */}
      <Modal open={periodModalOpen} onClose={() => setPeriodModalOpen(false)} title="Catat Siklus">
        <form onSubmit={(e) => void handleCreateCycle(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Tanggal Mulai</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Tanggal Selesai (Opsional)</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm outline-none"
              />
            </div>
          </div>
          <select
            value={flow}
            onChange={(e) => setFlow(e.target.value as 'light' | 'medium' | 'heavy')}
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2.5 text-sm outline-none"
          >
            <option value="light">Aliran Ringan (Light)</option>
            <option value="medium">Aliran Sedang (Medium)</option>
            <option value="heavy">Aliran Deras (Heavy)</option>
          </select>
          <input
            type="text"
            value={mood}
            onChange={(e) => setMood(e.target.value)}
            placeholder="Mood / gejala (opsional)"
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm outline-none"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-rose-500 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            Simpan Catatan
          </button>
        </form>
      </Modal>
    </div>
  );
}
