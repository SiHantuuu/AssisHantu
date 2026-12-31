import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  LayoutList,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '@/api/client';
import { SelectField } from '@/components/FormControls';
import { ConfirmModal } from '@/components/Modal';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import { formatDateID } from '@/lib/formatters';

type DifficultyKind = 'high' | 'medium' | 'low';
type QuadrantKind = 'do_now' | 'schedule' | 'quick_win' | 'later';

interface TodoItem {
  id: number;
  title: string;
  note: string;
  difficulty: DifficultyKind;
  due_date: string | null;
  quadrant: QuadrantKind;
  quadrant_manual: boolean;
  is_recurring: boolean;
  todo_date: string;
  completed: boolean;
}

interface DaySummary {
  date: string;
  label: string;
  completed_count: number;
}

interface TodoListResponse {
  date: string;
  completed_count: number;
  total_count: number;
  streak_days: number;
  last_7_days: DaySummary[];
  items: TodoItem[];
}

const QUADRANTS: Array<{
  id: QuadrantKind;
  label: string;
  shortDesc: string;
  badgeClass: string;
  borderClass: string;
}> = [
  {
    id: 'do_now',
    label: 'Kerjakan Sekarang',
    shortDesc: 'Penting & mendesak',
    badgeClass: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
    borderClass: 'border-rose-500/25',
  },
  {
    id: 'schedule',
    label: 'Jadwalkan',
    shortDesc: 'Penting, tempo cukup',
    badgeClass: 'bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA] border-[#2563EB]/20',
    borderClass: 'border-[#2563EB]/25',
  },
  {
    id: 'quick_win',
    label: 'Selesaikan Cepat',
    shortDesc: 'Ringan & mendesak',
    badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
    borderClass: 'border-amber-500/25',
  },
  {
    id: 'later',
    label: 'Nanti / Opsional',
    shortDesc: 'Ringan & fleksibel',
    badgeClass: 'bg-[#F7F7F5] dark:bg-[#191919] text-[#5C5C57] dark:text-[#9B9B97] border-[#E9E9E7] dark:border-[#2F2F2F]',
    borderClass: 'border-[#E9E9E7] dark:border-[#2F2F2F]',
  },
];

const QUADRANT_MAP = Object.fromEntries(QUADRANTS.map((q) => [q.id, q])) as Record<
  QuadrantKind,
  (typeof QUADRANTS)[number]
>;

function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftDateISO(iso: string, deltaDays: number): string {
  const dt = new Date(`${iso}T00:00:00`);
  dt.setDate(dt.getDate() + deltaDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function previewQuadrant(
  difficulty: DifficultyKind,
  dueDate: string,
  refDate: string,
): QuadrantKind {
  let isUrgent = false;
  if (dueDate) {
    const due = new Date(`${dueDate}T00:00:00`).getTime();
    const ref = new Date(`${refDate}T00:00:00`).getTime();
    const diffDays = Math.round((due - ref) / (24 * 60 * 60 * 1000));
    isUrgent = diffDays <= 2;
  }
  if (difficulty === 'high') return isUrgent ? 'do_now' : 'schedule';
  if (difficulty === 'medium') return isUrgent ? 'quick_win' : 'schedule';
  return isUrgent ? 'quick_win' : 'later';
}

export function TodoTab() {
  const qc = useQueryClient();
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [viewMode, setViewMode] = useState<'list' | 'matrix'>('list');

  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyKind>('medium');
  const [dueDate, setDueDate] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [manualQuadrant, setManualQuadrant] = useState<QuadrantKind | 'auto'>('auto');
  const [deleteTarget, setDeleteTarget] = useState<TodoItem | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['daily-todos', selectedDate],
    queryFn: () => apiFetch<TodoListResponse>(`/todos?date=${selectedDate}`),
  });

  const createTodo = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<TodoItem>('/todos', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['daily-todos'] });
      setTitle('');
      setNote('');
      setDueDate('');
      setManualQuadrant('auto');
    },
  });

  const toggleTodo = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/todos/${id}/toggle?date=${selectedDate}`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['daily-todos'] }),
  });

  const updateTodo = useMutation({
    mutationFn: ({ id, ...body }: { id: number } & Record<string, unknown>) =>
      apiFetch(`/todos/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['daily-todos'] }),
  });

  const deleteTodo = useMutation({
    mutationFn: (id: number) => apiFetch(`/todos/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['daily-todos'] }),
  });

  const autoQuad = useMemo(
    () => previewQuadrant(difficulty, dueDate, selectedDate),
    [difficulty, dueDate, selectedDate],
  );
  const effectiveQuad: QuadrantKind = manualQuadrant === 'auto' ? autoQuad : manualQuadrant;

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    createTodo.mutate({
      title: title.trim(),
      note: note.trim(),
      difficulty,
      due_date: dueDate || null,
      quadrant: manualQuadrant === 'auto' ? null : manualQuadrant,
      is_recurring: isRecurring,
      todo_date: selectedDate,
    });
  };

  if (isLoading) return <CardSkeleton />;
  if (isError || !data) return <ErrorState onRetry={() => void refetch()} />;

  const pct =
    data.total_count > 0 ? Math.round((data.completed_count / data.total_count) * 100) : 0;
  const allDone = data.total_count > 0 && data.completed_count === data.total_count;
  const isToday = selectedDate === todayISO();

  const renderItemRow = (item: TodoItem) => {
    const qMeta = QUADRANT_MAP[item.quadrant] ?? QUADRANT_MAP.schedule;
    return (
      <div
        key={item.id}
        className={`rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-3 space-y-2 transition-opacity ${
          item.completed ? 'opacity-65' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <button
            type="button"
            onClick={() => toggleTodo.mutate(item.id)}
            className="flex items-start gap-2.5 text-left min-w-0 flex-1"
          >
            <span
              className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                item.completed
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'border-[#D4D4D0] dark:border-[#404040]'
              }`}
            >
              {item.completed && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
            </span>
            <div className="min-w-0">
              <p
                className={`text-sm font-medium break-words ${
                  item.completed ? 'line-through text-[#5C5C57] dark:text-[#9B9B97]' : ''
                }`}
              >
                {item.title}
              </p>
              {item.note && (
                <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] mt-0.5 break-words">
                  {item.note}
                </p>
              )}
            </div>
          </button>

          <button
            type="button"
            aria-label={`Hapus tugas ${item.title}`}
            onClick={() => setDeleteTarget(item)}
            className="p-1.5 rounded-lg text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pl-7">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {item.is_recurring && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-1.5 py-0.5 text-[#5C5C57] dark:text-[#9B9B97]">
                <Repeat className="h-3 w-3" aria-hidden="true" />
                Harian
              </span>
            )}
            {item.due_date && (
              <span className="rounded-md border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-1.5 py-0.5 text-[#5C5C57] dark:text-[#9B9B97]">
                Deadline {formatDateID(item.due_date)}
              </span>
            )}
            <span className="rounded-md border border-[#E9E9E7] dark:border-[#2F2F2F] px-1.5 py-0.5 text-[#5C5C57] dark:text-[#9B9B97]">
              {item.difficulty === 'high'
                ? 'Tinggi'
                : item.difficulty === 'low'
                  ? 'Ringan'
                  : 'Sedang'}
            </span>
          </div>

          <SelectField
            fieldSize="sm"
            wrapperClassName="w-auto min-w-[118px]"
            aria-label={`Ubah prioritas ${item.title}`}
            value={item.quadrant}
            onChange={(e) =>
              updateTodo.mutate({
                id: item.id,
                quadrant: e.target.value as QuadrantKind,
                quadrant_manual: true,
              })
            }
            className={`min-h-[28px] rounded-md px-2 py-0.5 text-[11px] font-semibold ${qMeta.badgeClass}`}
          >
            {QUADRANTS.map((q) => (
              <option key={q.id} value={q.id}>
                {q.label}
              </option>
            ))}
          </SelectField>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Progress Card */}
      <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
              Progres {isToday ? 'Hari Ini' : formatDateID(selectedDate)}
            </p>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-bold tabular-nums">
                {data.completed_count} / {data.total_count}
              </span>
              <span className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                Selesai ({pct}%)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDateISO(d, -1))}
              aria-label="Hari sebelumnya"
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(todayISO())}
              className="min-h-[36px] rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] px-2.5 text-xs font-semibold hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDateISO(d, 1))}
              aria-label="Hari berikutnya"
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="h-2.5 w-full rounded-full bg-[#F7F7F5] dark:bg-[#191919] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              allDone ? 'bg-emerald-600' : 'bg-[#2563EB]'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>

        {allDone && (
          <div className="rounded-lg border border-emerald-700/20 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            Semua tugas hari ini selesai.
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1.5">
            {data.last_7_days.map((d) => {
              const hasDone = d.completed_count > 0;
              const isSelected = d.date === selectedDate;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => setSelectedDate(d.date)}
                  title={`${d.label}: ${d.completed_count} selesai`}
                  className={`flex flex-col items-center gap-1 rounded-lg px-2 py-1 text-[11px] transition-colors ${
                    isSelected
                      ? 'bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA] font-semibold'
                      : 'text-[#5C5C57] dark:text-[#9B9B97]'
                  }`}
                >
                  <span>{d.label}</span>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      hasDone ? 'bg-emerald-600' : 'bg-[#D4D4D0] dark:bg-[#404040]'
                    }`}
                  />
                </button>
              );
            })}
          </div>
          {data.streak_days > 0 && (
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Konsisten {data.streak_days} hari berturut-turut
            </span>
          )}
        </div>
      </section>

      {/* Add To-Do Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 space-y-3"
      >
        <div className="flex gap-2">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tulis tugas hari ini..."
            className="flex-1 min-w-0 min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          <button
            type="submit"
            disabled={createTodo.isPending || !title.trim()}
            className="min-h-[42px] shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <SelectField
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as DifficultyKind)}
            aria-label="Tingkat kesulitan atau kepentingan"
          >
            <option value="high">Tingkat: Tinggi / Penting</option>
            <option value="medium">Tingkat: Sedang</option>
            <option value="low">Tingkat: Ringan</option>
          </SelectField>

          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            aria-label="Deadline opsional"
            className="min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-xs"
          />

          <SelectField
            value={manualQuadrant}
            onChange={(e) => setManualQuadrant(e.target.value as QuadrantKind | 'auto')}
            aria-label="Kuadran prioritas"
          >
            <option value="auto">Otomatis: {QUADRANT_MAP[autoQuad].label}</option>
            {QUADRANTS.map((q) => (
              <option key={q.id} value={q.id}>
                Manual: {q.label}
              </option>
            ))}
          </SelectField>

          <label className="min-h-[42px] flex items-center gap-2 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={isRecurring}
              onChange={(e) => setIsRecurring(e.target.checked)}
              className="h-4 w-4 rounded border-[#D4D4D0]"
            />
            Rutin Harian
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Catatan singkat (opsional)..."
            className="flex-1 min-w-[180px] min-h-[36px] rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-1.5 text-xs"
          />
          <span
            className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${QUADRANT_MAP[effectiveQuad].badgeClass}`}
          >
            Prioritas: {QUADRANT_MAP[effectiveQuad].label}
          </span>
        </div>
      </form>

      {/* View Switcher */}
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[#5C5C57] dark:text-[#9B9B97]">
          Daftar Tugas ({data.total_count})
        </p>
        <div className="flex rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-label="Tampilan Daftar"
            className={`rounded-lg px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1 transition-colors ${
              viewMode === 'list'
                ? 'bg-[#2563EB] text-white'
                : 'text-[#5C5C57] dark:text-[#9B9B97]'
            }`}
          >
            <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
            Daftar
          </button>
          <button
            type="button"
            onClick={() => setViewMode('matrix')}
            aria-label="Tampilan Matriks 4 Kuadran"
            className={`rounded-lg px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1 transition-colors ${
              viewMode === 'matrix'
                ? 'bg-[#2563EB] text-white'
                : 'text-[#5C5C57] dark:text-[#9B9B97]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            Matriks 2x2
          </button>
        </div>
      </div>

      {/* Items */}
      {data.items.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-6 w-6" />}
          title="Belum ada tugas hari ini"
          description="Tambahkan tugas di atas. Sistem otomatis menempatkannya ke 4 kuadran prioritas, dan kamu bisa mengoreksinya kapan saja."
        />
      ) : viewMode === 'list' ? (
        <div className="space-y-2">{data.items.map(renderItemRow)}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {QUADRANTS.map((q) => {
            const qItems = data.items.filter((i) => i.quadrant === q.id);
            return (
              <div
                key={q.id}
                className={`rounded-xl border ${q.borderClass} bg-[#F7F7F5]/70 dark:bg-[#191919] p-3 space-y-2.5`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold">{q.label}</p>
                    <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">{q.shortDesc}</p>
                  </div>
                  <span className="rounded-md border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] px-2 py-0.5 text-[11px] font-semibold tabular-nums">
                    {qItems.length}
                  </span>
                </div>
                {qItems.length === 0 ? (
                  <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] py-2">
                    Belum ada tugas di kuadran ini.
                  </p>
                ) : (
                  <div className="space-y-2">{qItems.map(renderItemRow)}</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Tugas"
        message={deleteTarget ? `Yakin ingin menghapus tugas "${deleteTarget.title}"?` : ''}
        loading={deleteTodo.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteTodo.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
