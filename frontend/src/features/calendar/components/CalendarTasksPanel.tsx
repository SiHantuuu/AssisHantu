import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckSquare, Plus, Square, Trash2 } from 'lucide-react';
import { apiFetch } from '@/api/client';
import { ConfirmModal } from '@/components/Modal';
import { formatDateID } from '@/lib/formatters';

interface CalendarTask {
  id: number;
  title: string;
  due_date: string | null;
  priority: 'low' | 'medium' | 'high';
  is_done: boolean;
}

export function CalendarTasksPanel() {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CalendarTask | null>(null);

  const { data: tasks = [] } = useQuery({
    queryKey: ['calendar-tasks'],
    queryFn: () => apiFetch<CalendarTask[]>('/calendar/tasks'),
  });

  const createTask = useMutation({
    mutationFn: (payload: { title: string; due_date: string | null }) =>
      apiFetch<CalendarTask>('/calendar/tasks', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['calendar-tasks'] });
      setTitle('');
      setDueDate('');
    },
  });

  const toggleTask = useMutation({
    mutationFn: ({ id, is_done }: { id: number; is_done: boolean }) =>
      apiFetch<CalendarTask>(`/calendar/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_done }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['calendar-tasks'] }),
  });

  const deleteTask = useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/calendar/tasks/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['calendar-tasks'] }),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    createTask.mutate({ title: title.trim(), due_date: dueDate || null });
  };

  return (
    <section className="rounded-2xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 space-y-3">
      <h2 className="text-sm font-semibold">Tugas / To-Do Harian</h2>

      <form onSubmit={handleSubmit} className="flex flex-wrap gap-2">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Tambah tugas baru..."
          className="flex-1 min-w-[180px] min-h-[40px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-1.5 text-sm"
        />
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="min-h-[40px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-1.5 text-xs"
        />
        <button
          type="submit"
          disabled={createTask.isPending}
          className="min-h-[40px] inline-flex items-center gap-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Tambah
        </button>
      </form>

      {tasks.length === 0 ? (
        <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">Belum ada tugas terdaftar.</p>
      ) : (
        <div className="space-y-1.5">
          {tasks.map((task) => (
            <div
              key={task.id}
              className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2 flex items-center justify-between gap-2"
            >
              <button
                type="button"
                onClick={() => toggleTask.mutate({ id: task.id, is_done: !task.is_done })}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
              >
                {task.is_done ? (
                  <CheckSquare className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                ) : (
                  <Square className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97] shrink-0" />
                )}
                <div className="min-w-0">
                  <p className={`text-xs font-medium truncate ${task.is_done ? 'line-through opacity-60' : ''}`}>
                    {task.title}
                  </p>
                  {task.due_date && (
                    <p className="text-[10px] text-[#5C5C57] dark:text-[#9B9B97]">
                      Tenggat: {formatDateID(task.due_date)}
                    </p>
                  )}
                </div>
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(task)}
                aria-label={`Hapus tugas ${task.title}`}
                className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Tugas"
        message={deleteTarget ? `Hapus tugas "${deleteTarget.title}"?` : ''}
        loading={deleteTask.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteTask.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </section>
  );
}
