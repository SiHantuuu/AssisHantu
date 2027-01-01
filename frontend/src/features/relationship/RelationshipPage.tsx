import { useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Baby,
  CalendarHeart,
  Check,
  Heart,
  Plus,
  Shuffle,
  ListChecks,
  Star,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '@/api/client';
import { CurrencyInput, SelectField } from '@/components/FormControls';
import { ConfirmModal } from '@/components/Modal';
import { EmptyState } from '@/components/StateViews';
import { formatDateID, formatIDR } from '@/lib/formatters';
import { useT } from '@/lib/i18n';
import { SharedSpacesPanel } from '@/features/settings/SharedSpacesPanel';

type RelationshipTab = 'pacaran' | 'kencan' | 'menikah' | 'hamil' | 'berbagi';
type NoteKind = 'do' | 'dont' | 'love_map' | 'agreement' | 'reflection' | 'wishlist';

interface RelNote {
  id: number;
  kind: NoteKind;
  label: string;
  content: string;
  category: string;
  is_starred: boolean;
}

interface RelDate {
  id: number;
  title: string;
  event_date: string;
  recurrence: 'yearly' | 'monthly' | 'none';
  remind_days_before: number;
  note: string;
}

interface DateIdea {
  id: number;
  title: string;
  est_cost: string;
  done_at: string | null;
  rating: number | null;
  note: string;
}

interface WeddingBudgetItem {
  id: number;
  category: string;
  item_name: string;
  estimate: string;
  actual: string;
  paid: string;
  payer: string;
  due_date: string | null;
  status: 'Belum' | 'Survei' | 'DP' | 'Lunas';
  note: string;
}

interface WeddingBudgetResponse {
  total_estimate: string;
  total_actual: string;
  total_paid: string;
  remaining: string;
  items: WeddingBudgetItem[];
}

interface WeddingTask {
  id: number;
  title: string;
  phase: string;
  due_date: string | null;
  done_at: string | null;
}

export function RelationshipPage() {
  const { t } = useT();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState<RelationshipTab>(
    initialTab === 'kencan' ||
      initialTab === 'menikah' ||
      initialTab === 'hamil' ||
      initialTab === 'berbagi'
      ? initialTab
      : 'pacaran',
  );

  const changeTab = (next: RelationshipTab) => {
    setTab(next);
    setSearchParams({ tab: next }, { replace: true });
  };

  // Pacaran form states
  const [noteKind, setNoteKind] = useState<'do' | 'dont'>('do');
  const [noteContent, setNoteContent] = useState('');
  const [noteCategory, setNoteCategory] = useState('');

  const [loveLabel, setLoveLabel] = useState('');
  const [loveValue, setLoveValue] = useState('');

  const [dateTitle, setDateTitle] = useState('');
  const [dateVal, setDateVal] = useState('');
  const [dateRec, setDateRec] = useState<'yearly' | 'monthly' | 'none'>('yearly');

  // Date ideas state
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaCost, setIdeaCost] = useState('');
  const [pickedIdea, setPickedIdea] = useState<DateIdea | null>(null);

  // Wedding budget state
  const [wbCategory, setWbCategory] = useState('');
  const [wbName, setWbName] = useState('');
  const [wbEstimate, setWbEstimate] = useState('');
  const [wbPaid, setWbPaid] = useState('');
  const [wbPayer, setWbPayer] = useState('Berdua');
  const [wbStatus, setWbStatus] = useState<'Belum' | 'Survei' | 'DP' | 'Lunas'>('Belum');

  // Wedding task state
  const [wtTitle, setWtTitle] = useState('');
  const [wtPhase, setWtPhase] = useState('6 Bulan');

  // Pregnancy calculator state (client-side helper)
  const [lmpDate, setLmpDate] = useState('');

  // Unified confirm delete modal
  const [deleteTarget, setDeleteTarget] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Queries
  const { data: notes = [] } = useQuery({
    queryKey: ['relationship-notes'],
    queryFn: () => apiFetch<RelNote[]>('/relationship/notes'),
  });
  const { data: dates = [] } = useQuery({
    queryKey: ['relationship-dates'],
    queryFn: () => apiFetch<RelDate[]>('/relationship/dates'),
  });
  const { data: ideas = [] } = useQuery({
    queryKey: ['relationship-date-ideas'],
    queryFn: () => apiFetch<DateIdea[]>('/relationship/date-ideas'),
  });
  const { data: weddingBudget } = useQuery({
    queryKey: ['relationship-wedding-budget'],
    queryFn: () => apiFetch<WeddingBudgetResponse>('/relationship/wedding/budget'),
  });
  const { data: weddingTasks = [] } = useQuery({
    queryKey: ['relationship-wedding-tasks'],
    queryFn: () => apiFetch<WeddingTask[]>('/relationship/wedding/tasks'),
  });

  // Mutations
  const createNote = useMutation({
    mutationFn: (payload: {
      kind: NoteKind;
      label?: string;
      content: string;
      category?: string;
    }) =>
      apiFetch<RelNote>('/relationship/notes', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['relationship-notes'] }),
  });

  const toggleStar = useMutation({
    mutationFn: (n: RelNote) =>
      apiFetch<RelNote>(`/relationship/notes/${n.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_starred: !n.is_starred }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['relationship-notes'] }),
  });

  const createDate = useMutation({
    mutationFn: (payload: { title: string; event_date: string; recurrence: string }) =>
      apiFetch<RelDate>('/relationship/dates', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['relationship-dates'] });
      setDateTitle('');
      setDateVal('');
    },
  });

  const createIdea = useMutation({
    mutationFn: (payload: { title: string; est_cost: number }) =>
      apiFetch<DateIdea>('/relationship/date-ideas', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['relationship-date-ideas'] });
      setIdeaTitle('');
      setIdeaCost('');
    },
  });

  const toggleIdeaDone = useMutation({
    mutationFn: (idea: DateIdea) =>
      apiFetch<DateIdea>(`/relationship/date-ideas/${idea.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ done: !idea.done_at }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['relationship-date-ideas'] }),
  });

  const createWb = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch('/relationship/wedding/budget', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['relationship-wedding-budget'] });
      setWbCategory('');
      setWbName('');
      setWbEstimate('');
      setWbPaid('');
    },
  });

  const seedWb = useMutation({
    mutationFn: () =>
      apiFetch('/relationship/wedding/budget/seed-defaults', { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['relationship-wedding-budget'] }),
  });

  const createWt = useMutation({
    mutationFn: (payload: { title: string; phase: string }) =>
      apiFetch('/relationship/wedding/tasks', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['relationship-wedding-tasks'] });
      setWtTitle('');
    },
  });

  const seedWt = useMutation({
    mutationFn: () =>
      apiFetch('/relationship/wedding/tasks/seed-defaults', { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['relationship-wedding-tasks'] }),
  });

  const toggleWt = useMutation({
    mutationFn: (t: WeddingTask) =>
      apiFetch(`/relationship/wedding/tasks/${t.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ done: !t.done_at }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['relationship-wedding-tasks'] }),
  });

  const doNotes = useMemo(() => notes.filter((n) => n.kind === 'do'), [notes]);
  const dontNotes = useMemo(() => notes.filter((n) => n.kind === 'dont'), [notes]);
  const loveMapNotes = useMemo(() => notes.filter((n) => n.kind === 'love_map'), [notes]);

  const pregnancyInfo = useMemo(() => {
    if (!lmpDate) return null;
    const start = new Date(`${lmpDate}T00:00:00`);
    if (Number.isNaN(start.getTime())) return null;
    const due = new Date(start.getTime() + 280 * 24 * 60 * 60 * 1000);
    const diffDays = Math.floor((Date.now() - start.getTime()) / (24 * 60 * 60 * 1000));
    const weeks = Math.max(0, Math.floor(diffDays / 7));
    const remDays = Math.max(0, diffDays % 7);
    const trimester = weeks < 13 ? 1 : weeks < 27 ? 2 : 3;
    return {
      dueDate: due.toISOString().slice(0, 10),
      weeks,
      remDays,
      trimester,
    };
  }, [lmpDate]);

  const handleAddDoDont = async (e: FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    await createNote.mutateAsync({
      kind: noteKind,
      content: noteContent.trim(),
      category: noteCategory.trim(),
    });
    setNoteContent('');
    setNoteCategory('');
  };

  const handleAddLoveMap = async (e: FormEvent) => {
    e.preventDefault();
    if (!loveLabel.trim() || !loveValue.trim()) return;
    await createNote.mutateAsync({
      kind: 'love_map',
      label: loveLabel.trim(),
      content: loveValue.trim(),
    });
    setLoveLabel('');
    setLoveValue('');
  };

  const handlePickRandomIdea = async () => {
    try {
      const picked = await apiFetch<DateIdea>('/relationship/date-ideas/random', {
        method: 'POST',
      });
      setPickedIdea(picked);
    } catch {
      setPickedIdea(null);
    }
  };

  const tabs: Array<{ id: RelationshipTab; label: string }> = [
    { id: 'pacaran', label: t('rel.tab.dating') },
    { id: 'kencan', label: t('rel.tab.ideas') },
    { id: 'menikah', label: t('rel.tab.wedding') },
    { id: 'hamil', label: t('rel.tab.pregnancy') },
    { id: 'berbagi', label: t('rel.tab.share') },
  ];

  const budgetItems = weddingBudget?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
            <Heart className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t('rel.title')}</h1>
            <p className="text-sm text-[#5C5C57] dark:text-[#9B9B97]">
              {t('rel.subtitle')}
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => changeTab(t.id)}
            className={`min-h-[40px] flex-1 sm:flex-none rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors ${
              tab === t.id
                ? 'bg-[#2563EB] text-white'
                : 'text-[#5C5C57] dark:text-[#9B9B97] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB: PACARAN */}
      {tab === 'pacaran' && (
        <div className="space-y-5">
          {/* Do & Don't */}
          <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Catatan Do &amp; Don&apos;t</h2>
              <span className="text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                Pribadi
              </span>
            </div>

            <form onSubmit={(e) => void handleAddDoDont(e)} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-2">
                <SelectField
                  value={noteKind}
                  onChange={(e) => setNoteKind(e.target.value as 'do' | 'dont')}
                >
                  <option value="do">Do (Suka)</option>
                  <option value="dont">Don&apos;t</option>
                </SelectField>
              </div>
              <input
                type="text"
                required
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Misal: Dikabari kalau pulang telat..."
                className="sm:col-span-6 min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
              <input
                type="text"
                value={noteCategory}
                onChange={(e) => setNoteCategory(e.target.value)}
                placeholder="Kategori (opsional)"
                className="sm:col-span-2 min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
              <button
                type="submit"
                disabled={createNote.isPending}
                className="sm:col-span-2 min-h-[42px] inline-flex items-center justify-center gap-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-2 text-xs font-semibold text-white transition-colors"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Tambah
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Do Column */}
              <div className="rounded-lg border border-emerald-700/20 bg-emerald-50/40 dark:bg-emerald-950/15 p-3 space-y-2">
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  Do (Dia Suka) • {doNotes.length}
                </p>
                {doNotes.length === 0 ? (
                  <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">Belum ada catatan.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {doNotes.map((n) => (
                      <li
                        key={n.id}
                        className="flex items-start justify-between gap-2 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium break-words">{n.content}</p>
                          {n.category && (
                            <span className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                              {n.category}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void toggleStar.mutateAsync(n)}
                            aria-label="Sematkan item penting"
                            className={`p-1 rounded ${
                              n.is_starred ? 'text-amber-500' : 'text-[#9B9B97]'
                            }`}
                          >
                            <Star className="h-3.5 w-3.5" fill={n.is_starred ? 'currentColor' : 'none'} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                title: 'Hapus Catatan',
                                message: `Hapus "${n.content}"?`,
                                onConfirm: async () => {
                                  await apiFetch(`/relationship/notes/${n.id}`, { method: 'DELETE' });
                                  void qc.invalidateQueries({ queryKey: ['relationship-notes'] });
                                },
                              })
                            }
                            aria-label="Hapus catatan"
                            className="p-1 rounded text-[#9B9B97] hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Don't Column */}
              <div className="rounded-lg border border-rose-600/20 bg-rose-50/40 dark:bg-rose-950/15 p-3 space-y-2">
                <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
                  Don&apos;t (Tidak Suka) • {dontNotes.length}
                </p>
                {dontNotes.length === 0 ? (
                  <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">Belum ada catatan.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {dontNotes.map((n) => (
                      <li
                        key={n.id}
                        className="flex items-start justify-between gap-2 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium break-words">{n.content}</p>
                          {n.category && (
                            <span className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                              {n.category}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void toggleStar.mutateAsync(n)}
                            aria-label="Sematkan item penting"
                            className={`p-1 rounded ${
                              n.is_starred ? 'text-amber-500' : 'text-[#9B9B97]'
                            }`}
                          >
                            <Star className="h-3.5 w-3.5" fill={n.is_starred ? 'currentColor' : 'none'} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                title: 'Hapus Catatan',
                                message: `Hapus "${n.content}"?`,
                                onConfirm: async () => {
                                  await apiFetch(`/relationship/notes/${n.id}`, { method: 'DELETE' });
                                  void qc.invalidateQueries({ queryKey: ['relationship-notes'] });
                                },
                              })
                            }
                            aria-label="Hapus catatan"
                            className="p-1 rounded text-[#9B9B97] hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>

          {/* Love Map */}
          <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 space-y-4">
            <h2 className="text-base font-semibold">Hal Penting tentang Dia</h2>
            <form onSubmit={(e) => void handleAddLoveMap(e)} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                required
                value={loveLabel}
                onChange={(e) => setLoveLabel(e.target.value)}
                placeholder="Label (Ukuran baju, Alergi...)"
                className="sm:col-span-4 min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={loveValue}
                onChange={(e) => setLoveValue(e.target.value)}
                placeholder="Isi..."
                className="sm:col-span-6 min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="sm:col-span-2 min-h-[42px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-2 text-xs font-semibold text-white"
              >
                Simpan
              </button>
            </form>

            {loveMapNotes.length === 0 ? (
              <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                Belum ada catatan. Simpan makanan favorit, ukuran sepatu, tanggal ulang tahun keluarga, atau love language.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {loveMapNotes.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[#5C5C57] dark:text-[#9B9B97]">
                        {n.label}
                      </p>
                      <p className="text-sm font-medium break-words">{n.content}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({
                          title: 'Hapus Info',
                          message: `Hapus "${n.label}: ${n.content}"?`,
                          onConfirm: async () => {
                            await apiFetch(`/relationship/notes/${n.id}`, { method: 'DELETE' });
                            void qc.invalidateQueries({ queryKey: ['relationship-notes'] });
                          },
                        })
                      }
                      aria-label="Hapus info"
                      className="p-1 text-[#9B9B97] hover:text-rose-600 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Special Dates */}
          <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2">
              <CalendarHeart className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              <h2 className="text-base font-semibold">Tanggal Spesial &amp; Anniversary</h2>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!dateTitle.trim() || !dateVal) return;
                void createDate.mutateAsync({
                  title: dateTitle.trim(),
                  event_date: dateVal,
                  recurrence: dateRec,
                });
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2"
            >
              <input
                type="text"
                required
                value={dateTitle}
                onChange={(e) => setDateTitle(e.target.value)}
                placeholder="Nama tanggal (Anniversary, Ultah...)"
                className="sm:col-span-5 min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
              />
              <input
                type="date"
                required
                value={dateVal}
                onChange={(e) => setDateVal(e.target.value)}
                className="sm:col-span-3 min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
              />
              <div className="sm:col-span-2">
                <SelectField
                  value={dateRec}
                  onChange={(e) => setDateRec(e.target.value as 'yearly' | 'monthly' | 'none')}
                >
                  <option value="yearly">Tahunan</option>
                  <option value="monthly">Bulanan</option>
                  <option value="none">Sekali</option>
                </SelectField>
              </div>
              <button
                type="submit"
                className="sm:col-span-2 min-h-[42px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-2 text-xs font-semibold text-white"
              >
                Tambah
              </button>
            </form>

            {dates.length > 0 && (
              <div className="space-y-2">
                {dates.map((d) => {
                  const daysPassed = Math.floor(
                    (Date.now() - new Date(`${d.event_date}T00:00:00`).getTime()) /
                      (24 * 60 * 60 * 1000),
                  );
                  return (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{d.title}</p>
                        <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                          {formatDateID(d.event_date)} •{' '}
                          {d.recurrence === 'yearly'
                            ? 'Tahunan'
                            : d.recurrence === 'monthly'
                              ? 'Bulanan'
                              : 'Sekali'}
                          {daysPassed >= 0 ? ` • Sudah ${daysPassed} hari` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            title: 'Hapus Tanggal Spesial',
                            message: `Hapus "${d.title}"?`,
                            onConfirm: async () => {
                              await apiFetch(`/relationship/dates/${d.id}`, { method: 'DELETE' });
                              void qc.invalidateQueries({ queryKey: ['relationship-dates'] });
                            },
                          })
                        }
                        aria-label="Hapus tanggal"
                        className="p-1.5 text-[#9B9B97] hover:text-rose-600 shrink-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB: IDE KENCAN */}
      {tab === 'kencan' && (
        <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Ide Kencan</h2>
            <button
              type="button"
              onClick={() => void handlePickRandomIdea()}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#2563EB]/30 bg-[#2563EB]/10 px-3 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]"
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              Acak Ide Kencan
            </button>
          </div>

          {pickedIdea && (
            <div className="rounded-lg border border-[#2563EB]/30 bg-[#2563EB]/5 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <ListChecks className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
                <span>
                  Pilihan acak: <strong>{pickedIdea.title}</strong> ({formatIDR(Number(pickedIdea.est_cost))})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPickedIdea(null)}
                className="text-[11px] font-medium text-[#5C5C57]"
              >
                Tutup
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!ideaTitle.trim()) return;
              void createIdea.mutateAsync({
                title: ideaTitle.trim(),
                est_cost: Number(ideaCost) || 0,
              });
            }}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2"
          >
            <input
              type="text"
              required
              value={ideaTitle}
              onChange={(e) => setIdeaTitle(e.target.value)}
              placeholder="Ide kencan (Piknik sore, Nonton bioskop...)"
              className="sm:col-span-6 min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
            />
            <div className="sm:col-span-4">
              <CurrencyInput value={ideaCost} onValueChange={setIdeaCost} placeholder="Estimasi biaya (Rp)" />
            </div>
            <button
              type="submit"
              className="sm:col-span-2 min-h-[42px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-2 text-xs font-semibold text-white"
            >
              Tambah
            </button>
          </form>

          {ideas.length === 0 ? (
            <EmptyState
              icon={<Heart className="h-6 w-6" />}
              title="Belum ada ide kencan"
              description="Tambahkan rencana kencan beserta estimasi biaya agar mudah dipilih saat bingung."
            />
          ) : (
            <div className="space-y-2">
              {ideas.map((idea) => (
                <div
                  key={idea.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => void toggleIdeaDone.mutateAsync(idea)}
                    className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                  >
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                        idea.done_at
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'border-[#D4D4D0] dark:border-[#404040]'
                      }`}
                    >
                      {idea.done_at && <Check className="h-3.5 w-3.5" />}
                    </span>
                    <div className="min-w-0">
                      <p className={`text-sm font-medium truncate ${idea.done_at ? 'line-through opacity-60' : ''}`}>
                        {idea.title}
                      </p>
                      <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] tabular-nums">
                        Estimasi {formatIDR(Number(idea.est_cost))}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteTarget({
                        title: 'Hapus Ide Kencan',
                        message: `Hapus "${idea.title}"?`,
                        onConfirm: async () => {
                          await apiFetch(`/relationship/date-ideas/${idea.id}`, { method: 'DELETE' });
                          void qc.invalidateQueries({ queryKey: ['relationship-date-ideas'] });
                        },
                      })
                    }
                    aria-label="Hapus ide kencan"
                    className="p-1.5 text-[#9B9B97] hover:text-rose-600 shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB: MENIKAH */}
      {tab === 'menikah' && (
        <div className="space-y-5">
          {/* Wedding Budget */}
          <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Budget Nikah</h2>
              {budgetItems.length === 0 && (
                <button
                  type="button"
                  onClick={() => void seedWb.mutateAsync()}
                  className="min-h-[36px] rounded-lg border border-[#2563EB]/30 bg-[#2563EB]/10 px-3 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]"
                >
                  Muat Pos Bawaan
                </button>
              )}
            </div>

            {weddingBudget && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3">
                  <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Total Estimasi</p>
                  <p className="text-sm sm:text-base font-bold tabular-nums mt-0.5">
                    {formatIDR(Number(weddingBudget.total_estimate))}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3">
                  <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Sudah Dibayar</p>
                  <p className="text-sm sm:text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {formatIDR(Number(weddingBudget.total_paid))}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3">
                  <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Sisa Kekurangan</p>
                  <p className="text-sm sm:text-base font-bold tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
                    {formatIDR(Number(weddingBudget.remaining))}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3">
                  <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Jumlah Pos</p>
                  <p className="text-sm sm:text-base font-bold tabular-nums mt-0.5">
                    {budgetItems.length}
                  </p>
                </div>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!wbCategory.trim()) return;
                void createWb.mutateAsync({
                  category: wbCategory.trim(),
                  item_name: wbName.trim(),
                  estimate: Number(wbEstimate) || 0,
                  paid: Number(wbPaid) || 0,
                  payer: wbPayer,
                  status: wbStatus,
                });
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2"
            >
              <input
                type="text"
                required
                value={wbCategory}
                onChange={(e) => setWbCategory(e.target.value)}
                placeholder="Pos (Gedung, Katering...)"
                className="sm:col-span-3 min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={wbName}
                onChange={(e) => setWbName(e.target.value)}
                placeholder="Keterangan"
                className="sm:col-span-2 min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
              />
              <div className="sm:col-span-2">
                <CurrencyInput value={wbEstimate} onValueChange={setWbEstimate} placeholder="Estimasi" />
              </div>
              <div className="sm:col-span-2">
                <CurrencyInput value={wbPaid} onValueChange={setWbPaid} placeholder="Dibayar" />
              </div>
              <div className="sm:col-span-1">
                <SelectField value={wbPayer} onChange={(e) => setWbPayer(e.target.value)}>
                  <option value="Berdua">Berdua</option>
                  <option value="Saya">Saya</option>
                  <option value="Pasangan">Pasangan</option>
                  <option value="Keluarga">Keluarga</option>
                </SelectField>
              </div>
              <div className="sm:col-span-1">
                <SelectField
                  value={wbStatus}
                  onChange={(e) => setWbStatus(e.target.value as 'Belum' | 'Survei' | 'DP' | 'Lunas')}
                >
                  <option value="Belum">Belum</option>
                  <option value="Survei">Survei</option>
                  <option value="DP">DP</option>
                  <option value="Lunas">Lunas</option>
                </SelectField>
              </div>
              <button
                type="submit"
                className="sm:col-span-1 min-h-[42px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-2 py-2 text-xs font-semibold text-white"
              >
                +
              </button>
            </form>

            {budgetItems.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F]">
                <table className="w-full min-w-[600px] text-xs">
                  <thead className="bg-[#F7F7F5] dark:bg-[#191919] text-[#5C5C57] dark:text-[#9B9B97]">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold">Pos</th>
                      <th className="px-3 py-2 text-right font-semibold">Estimasi</th>
                      <th className="px-3 py-2 text-right font-semibold">Dibayar</th>
                      <th className="px-3 py-2 text-left font-semibold">Penanggung</th>
                      <th className="px-3 py-2 text-left font-semibold">Status</th>
                      <th className="px-3 py-2 text-right font-semibold">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9E9E7] dark:divide-[#2F2F2F]">
                    {budgetItems.map((it) => (
                      <tr key={it.id}>
                        <td className="px-3 py-2">
                          <p className="font-semibold">{it.category}</p>
                          {it.item_name && (
                            <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                              {it.item_name}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatIDR(Number(it.estimate))}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatIDR(Number(it.paid))}
                        </td>
                        <td className="px-3 py-2">{it.payer}</td>
                        <td className="px-3 py-2">
                          <span className="rounded-md border border-[#E9E9E7] dark:border-[#2F2F2F] px-1.5 py-0.5 text-[11px]">
                            {it.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                title: 'Hapus Pos Anggaran',
                                message: `Hapus pos "${it.category}"?`,
                                onConfirm: async () => {
                                  await apiFetch(`/relationship/wedding/budget/${it.id}`, {
                                    method: 'DELETE',
                                  });
                                  void qc.invalidateQueries({
                                    queryKey: ['relationship-wedding-budget'],
                                  });
                                },
                              })
                            }
                            aria-label="Hapus pos"
                            className="p-1 text-[#9B9B97] hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Wedding Checklist */}
          <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Checklist &amp; Linimasa Nikah</h2>
              {weddingTasks.length === 0 && (
                <button
                  type="button"
                  onClick={() => void seedWt.mutateAsync()}
                  className="min-h-[36px] rounded-lg border border-[#2563EB]/30 bg-[#2563EB]/10 px-3 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]"
                >
                  Muat Checklist Bawaan
                </button>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!wtTitle.trim()) return;
                void createWt.mutateAsync({ title: wtTitle.trim(), phase: wtPhase });
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2"
            >
              <input
                type="text"
                required
                value={wtTitle}
                onChange={(e) => setWtTitle(e.target.value)}
                placeholder="Tambah tugas persiapan nikah..."
                className="sm:col-span-7 min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
              />
              <div className="sm:col-span-3">
                <SelectField value={wtPhase} onChange={(e) => setWtPhase(e.target.value)}>
                  <option value="12 Bulan">12 Bulan</option>
                  <option value="6 Bulan">6 Bulan</option>
                  <option value="3 Bulan">3 Bulan</option>
                  <option value="1 Bulan">1 Bulan</option>
                  <option value="1 Minggu">1 Minggu</option>
                </SelectField>
              </div>
              <button
                type="submit"
                className="sm:col-span-2 min-h-[42px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-2 text-xs font-semibold text-white"
              >
                Tambah
              </button>
            </form>

            {weddingTasks.length > 0 && (
              <div className="space-y-2">
                {weddingTasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => void toggleWt.mutateAsync(t)}
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                    >
                      <span
                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                          t.done_at
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'border-[#D4D4D0] dark:border-[#404040]'
                        }`}
                      >
                        {t.done_at && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <p className={`text-sm font-medium ${t.done_at ? 'line-through opacity-60' : ''}`}>
                          {t.title}
                        </p>
                        <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                          Tahap: {t.phase}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({
                          title: 'Hapus Checklist',
                          message: `Hapus "${t.title}"?`,
                          onConfirm: async () => {
                            await apiFetch(`/relationship/wedding/tasks/${t.id}`, {
                              method: 'DELETE',
                            });
                            void qc.invalidateQueries({ queryKey: ['relationship-wedding-tasks'] });
                          },
                        })
                      }
                      aria-label="Hapus checklist"
                      className="p-1.5 text-[#9B9B97] hover:text-rose-600 shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB: HAMIL */}
      {tab === 'hamil' && (
        <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Baby className="h-5 w-5 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
            <h2 className="text-base font-semibold">Kalkulator Kehamilan &amp; Program Hamil</h2>
          </div>

          <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] leading-relaxed">
            Masukkan Hari Pertama Haid Terakhir (HPHT) untuk memperkirakan usia kehamilan dan Hari Perkiraan Lahir (HPL).
            Perhitungan ini bersifat perkiraan dan bukan pengganti konsultasi dokter.
          </p>

          <div className="max-w-xs space-y-1">
            <label className="text-xs font-semibold">Tanggal HPHT</label>
            <input
              type="date"
              value={lmpDate}
              onChange={(e) => setLmpDate(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
            />
          </div>

          {pregnancyInfo && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3">
                <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Perkiraan Usia</p>
                <p className="text-base font-bold mt-0.5">
                  {pregnancyInfo.weeks} minggu {pregnancyInfo.remDays} hari
                </p>
              </div>
              <div className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3">
                <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Trimester</p>
                <p className="text-base font-bold mt-0.5">Trimester {pregnancyInfo.trimester}</p>
              </div>
              <div className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3">
                <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Perkiraan Lahir (HPL)</p>
                <p className="text-base font-bold mt-0.5">{formatDateID(pregnancyInfo.dueDate)}</p>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-[#E9E9E7] dark:border-[#2F2F2F]">
            <Link
              to="/calendar"
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#F7F7F5] dark:bg-[#191919] px-3.5 py-2 text-xs font-semibold hover:border-[#2563EB] transition-colors"
            >
              Buka Kalender &amp; Log Harian Siklus
            </Link>
          </div>
        </section>
      )}

      {/* TAB: BERBAGI (Shared Space Selective Sharing) */}
      {tab === 'berbagi' && (
        <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold">Ruang Bersama &amp; Pengaturan Berbagi</h2>
            <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] leading-relaxed">
              Semua data awalnya pribadi. Buat ruang bersama, undang pasangan lewat email terdaftar, lalu centang bagian mana saja yang ingin dibagikan (dan hapus banyak sekaligus bila perlu).
            </p>
          </div>
          <SharedSpacesPanel />
        </section>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={deleteTarget?.title ?? 'Hapus'}
        message={deleteTarget?.message ?? ''}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteTarget.onConfirm();
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
