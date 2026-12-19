import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Kanban, LayoutList, Lightbulb, Pin, Plus, Search, Trash2 } from 'lucide-react';
import { apiFetch } from '@/api/client';
import { Modal } from '@/components/Modal';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import { CareerTrackerTab } from '@/features/workspace/components/CareerTrackerTab';
import { JobListingsTab } from '@/features/workspace/components/JobListingsTab';
import { useUIStore } from '@/stores/uiStore';

interface NoteItem {
  id: number;
  title: string;
  content: string;
  tags: string[];
  is_pinned: boolean;
  is_archived: boolean;
  updated_at: string;
}

type IdeaStatus = 'backlog' | 'exploring' | 'in_progress' | 'executed' | 'archived';
type IdeaPriority = 'low' | 'medium' | 'high';

interface IdeaItem {
  id: number;
  title: string;
  description: string;
  status: IdeaStatus;
  priority: IdeaPriority;
  tags: string[];
  reference_url: string | null;
}

const IDEA_STATUSES: Array<{ id: IdeaStatus; label: string }> = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'exploring', label: 'Exploring' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'executed', label: 'Executed' },
  { id: 'archived', label: 'Archived' },
];

function NotesTab() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');

  const { data: notes, isLoading, isError, refetch } = useQuery({
    queryKey: ['notes', search],
    queryFn: () => apiFetch<NoteItem[]>(`/notes?q=${encodeURIComponent(search)}`),
  });

  const createNote = useMutation({
    mutationFn: (payload: { title: string; content: string }) =>
      apiFetch<NoteItem>('/notes', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: ['notes'] });
      setSelectedId(created.id);
      setDraftTitle(created.title);
      setDraftContent(created.content);
    },
  });

  const updateNote = useMutation({
    mutationFn: ({ id, ...body }: { id: number; title?: string; content?: string; is_pinned?: boolean }) =>
      apiFetch<NoteItem>(`/notes/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => {
      setSaveState('saved');
      void qc.invalidateQueries({ queryKey: ['notes'] });
    },
  });

  const deleteNote = useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/notes/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setSelectedId(null);
      void qc.invalidateQueries({ queryKey: ['notes'] });
    },
  });

  const activeQuickAction = useUIStore((s) => s.activeQuickAction);
  const openQuickAction = useUIStore((s) => s.openQuickAction);

  useEffect(() => {
    if (activeQuickAction === 'note') {
      void createNote.mutateAsync({ title: 'Catatan Baru', content: '' });
      openQuickAction(null);
    }
  }, [activeQuickAction, openQuickAction, createNote]);

  // Debounced auto-save
  useEffect(() => {
    if (selectedId === null) return;
    const current = (notes ?? []).find((n) => n.id === selectedId);
    if (!current) return;
    if (current.title === draftTitle && current.content === draftContent) return;

    setSaveState('saving');
    const timer = setTimeout(() => {
      void updateNote.mutateAsync({
        id: selectedId,
        title: draftTitle || 'Tanpa Judul',
        content: draftContent,
      });
    }, 1000);
    return () => clearTimeout(timer);
  }, [draftTitle, draftContent, selectedId, notes, updateNote]);

  if (isLoading) return <CardSkeleton />;
  if (isError || !notes) return <ErrorState onRetry={() => void refetch()} />;

  const selectedNote = notes.find((n) => n.id === selectedId) ?? null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="space-y-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#5C5C57] dark:text-[#9B9B97]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari catatan..."
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-9 pr-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>
          <button
            type="button"
            onClick={() => void createNote.mutateAsync({ title: 'Catatan Baru', content: '' })}
            className="rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-2 text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {notes.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="Belum ada catatan"
            description="Buat catatan Markdown cepat dengan auto-save."
            actionLabel="+ Catatan Baru"
            onAction={() => void createNote.mutateAsync({ title: 'Catatan Baru', content: '' })}
          />
        ) : (
          <div className="space-y-2">
            {notes.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  setSelectedId(n.id);
                  setDraftTitle(n.title);
                  setDraftContent(n.content);
                  setSaveState('idle');
                }}
                className={`w-full text-left rounded-xl border p-3.5 transition-colors ${
                  selectedId === n.id
                    ? 'border-[#2563EB] dark:border-[#60A5FA] bg-[#2563EB]/5'
                    : 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] hover:border-[#D4D4D0] dark:hover:border-[#404040]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-sm truncate">{n.title}</p>
                  {n.is_pinned && (
                    <Pin className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400 shrink-0" aria-hidden="true" />
                  )}
                </div>
                <p className="mt-1 text-xs text-[#5C5C57] dark:text-[#9B9B97] line-clamp-2">
                  {n.content || 'Kosong...'}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="md:col-span-2">
        {selectedNote ? (
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                className="flex-1 bg-transparent text-lg font-bold focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                  {saveState === 'saving' ? 'Menyimpan...' : saveState === 'saved' ? 'Tersimpan' : ''}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void updateNote.mutateAsync({
                      id: selectedNote.id,
                      is_pinned: !selectedNote.is_pinned,
                    })
                  }
                  className={`rounded-lg p-1.5 cursor-pointer ${
                    selectedNote.is_pinned ? 'text-amber-500 bg-amber-500/10' : 'text-[#5C5C57] dark:text-[#9B9B97]'
                  }`}
                >
                  <Pin className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void deleteNote.mutateAsync(selectedNote.id)}
                  className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-500 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            <textarea
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              rows={14}
              placeholder="Tulis Markdown atau checklist (- [ ] item)..."
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 p-3.5 text-sm font-mono focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-zinc-800 p-12 text-center text-sm text-slate-500 dark:text-zinc-400">
            Pilih catatan di sebelah kiri atau buat catatan baru.
          </div>
        )}
      </div>
    </div>
  );
}

function IdeasTab() {
  const qc = useQueryClient();
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [priorityFilter, setPriorityFilter] = useState<string>('');
  const [open, setOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<IdeaPriority>('medium');
  const [tagsRaw, setTagsRaw] = useState('');

  const { data: ideas, isLoading, isError, refetch } = useQuery({
    queryKey: ['ideas', priorityFilter],
    queryFn: () =>
      apiFetch<IdeaItem[]>(priorityFilter ? `/ideas?priority=${priorityFilter}` : '/ideas'),
  });

  const createIdea = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<IdeaItem>('/ideas', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ideas'] }),
  });

  const updateIdea = useMutation({
    mutationFn: ({ id, ...body }: { id: number; status?: IdeaStatus }) =>
      apiFetch<IdeaItem>(`/ideas/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ideas'] }),
  });

  const deleteIdea = useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/ideas/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ideas'] }),
  });

  const activeQuickAction = useUIStore((s) => s.activeQuickAction);
  const openQuickAction = useUIStore((s) => s.openQuickAction);

  useEffect(() => {
    if (activeQuickAction === 'idea') {
      setOpen(true);
      openQuickAction(null);
    }
  }, [activeQuickAction, openQuickAction]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    await createIdea.mutateAsync({
      title,
      description,
      priority,
      tags: tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
    setTitle('');
    setDescription('');
    setTagsRaw('');
    setOpen(false);
  };

  if (isLoading) return <CardSkeleton />;
  if (isError || !ideas) return <ErrorState onRetry={() => void refetch()} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          >
            <option value="">Semua Prioritas</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <div className="flex rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`rounded-lg p-1.5 cursor-pointer ${
                viewMode === 'kanban' ? 'bg-indigo-500 text-white' : 'text-[#5C5C57] dark:text-[#9B9B97]'
              }`}
            >
              <Kanban className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`rounded-lg p-1.5 cursor-pointer ${
                viewMode === 'list' ? 'bg-indigo-500 text-white' : 'text-[#5C5C57] dark:text-[#9B9B97]'
              }`}
            >
              <LayoutList className="h-4 w-4" />
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Tambah Ide
        </button>
      </div>

      {ideas.length === 0 ? (
        <EmptyState
          icon={<Lightbulb className="h-6 w-6" />}
          title="Idea Vault masih kosong"
          description="Simpan ide proyek, bisnis, riset, atau konten Anda di sini."
          actionLabel="+ Tambah Ide"
          onAction={() => setOpen(true)}
        />
      ) : viewMode === 'kanban' ? (
        <div className="flex gap-4 overflow-x-auto pb-2">
          {IDEA_STATUSES.map((col) => {
            const colIdeas = ideas.filter((i) => i.status === col.id);
            return (
              <div
                key={col.id}
                className="min-w-[260px] flex-1 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-100/60 dark:bg-zinc-900/50 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    {col.label}
                  </span>
                  <span className="text-xs font-semibold text-[#5C5C57] dark:text-[#9B9B97]">{colIdeas.length}</span>
                </div>
                {colIdeas.map((idea) => (
                  <div
                    key={idea.id}
                    className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold">{idea.title}</p>
                      <button
                        type="button"
                        onClick={() => void deleteIdea.mutateAsync(idea.id)}
                        className="text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {idea.description && (
                      <p className="text-xs text-slate-500 dark:text-zinc-400 line-clamp-2">
                        {idea.description}
                      </p>
                    )}
                    <div className="flex items-center justify-between pt-1">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          idea.priority === 'high'
                            ? 'bg-rose-500/10 text-rose-500'
                            : idea.priority === 'medium'
                            ? 'bg-amber-500/10 text-amber-500'
                            : 'bg-slate-500/10 text-[#5C5C57] dark:text-[#9B9B97]'
                        }`}
                      >
                        {idea.priority}
                      </span>
                      <select
                        value={idea.status}
                        onChange={(e) =>
                          void updateIdea.mutateAsync({
                            id: idea.id,
                            status: e.target.value as IdeaStatus,
                          })
                        }
                        className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-transparent px-1.5 py-0.5 text-[11px] focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                      >
                        {IDEA_STATUSES.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          {ideas.map((idea) => (
            <div
              key={idea.id}
              className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex items-center justify-between gap-3"
            >
              <div>
                <p className="font-semibold text-sm">{idea.title}</p>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Prioritas: {idea.priority} • Status: {idea.status}
                </p>
              </div>
              <select
                value={idea.status}
                onChange={(e) =>
                  void updateIdea.mutateAsync({
                    id: idea.id,
                    status: e.target.value as IdeaStatus,
                  })
                }
                className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              >
                {IDEA_STATUSES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Tambah Ide Baru">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Judul ide"
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Deskripsi Markdown..."
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as IdeaPriority)}
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
            <input
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="Tags (pisah koma)"
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            Simpan Ide
          </button>
        </form>
      </Modal>
    </div>
  );
}

export function WorkspacePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeQuickAction = useUIStore((s) => s.activeQuickAction);
  const [tab, setTab] = useState<'notes' | 'ideas' | 'career' | 'listings'>(
    tabParam === 'career'
      ? 'career'
      : tabParam === 'listings'
        ? 'listings'
        : tabParam === 'ideas'
          ? 'ideas'
          : 'notes',
  );

  useEffect(() => {
    if (
      tabParam === 'career' ||
      tabParam === 'listings' ||
      tabParam === 'ideas' ||
      tabParam === 'notes'
    ) {
      setTab(tabParam);
    }
  }, [tabParam]);

  useEffect(() => {
    if (activeQuickAction === 'idea') setTab('ideas');
    if (activeQuickAction === 'note') setTab('notes');
  }, [activeQuickAction]);

  const switchTab = (next: 'notes' | 'ideas' | 'career' | 'listings') => {
    setTab(next);
    setSearchParams(next === 'notes' ? {} : { tab: next });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Workspace</h1>
        <p className="text-sm text-slate-500 dark:text-zinc-400">
          Catatan Markdown, Bank Ide Kanban &amp; Career Tracker
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => switchTab('notes')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
            tab === 'notes'
              ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
              : 'border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400'
          }`}
        >
          Notes
        </button>
        <button
          type="button"
          onClick={() => switchTab('ideas')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
            tab === 'ideas'
              ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
              : 'border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400'
          }`}
        >
          Idea Vault
        </button>
        <button
          type="button"
          onClick={() => switchTab('career')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
            tab === 'career'
              ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
              : 'border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400'
          }`}
        >
          Career Tracker
        </button>
        <button
          type="button"
          onClick={() => switchTab('listings')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
            tab === 'listings'
              ? 'bg-emerald-600 text-white'
              : 'border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400'
          }`}
        >
          List Loker
        </button>
      </div>

      {tab === 'notes' ? (
        <NotesTab />
      ) : tab === 'ideas' ? (
        <IdeasTab />
      ) : tab === 'listings' ? (
        <JobListingsTab onMovedToTracker={() => switchTab('career')} />
      ) : (
        <CareerTrackerTab />
      )}
    </div>
  );
}
