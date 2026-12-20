import { useState, type ChangeEvent, type FormEvent } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Briefcase,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '@/api/client';
import { useAuthStore } from '@/stores/authStore';
import { SelectField, ToggleSwitch } from '@/components/FormControls';
import { ConfirmModal, Modal } from '@/components/Modal';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import { formatDateID, formatIDR } from '@/lib/formatters';
import { safeExternalHref } from '@/lib/urlSafety';

type ApplicationStage =
  | 'wishlist'
  | 'applied'
  | 'screening'
  | 'test'
  | 'interview'
  | 'offering'
  | 'accepted'
  | 'rejected'
  | 'ghosted';

type WorkMode = 'onsite' | 'hybrid' | 'remote';

interface JobApplication {
  id: number;
  company_name: string;
  role_title: string;
  application_stage: ApplicationStage;
  has_reached_out: boolean;
  reach_out_date: string | null;
  reach_out_channel: string | null;
  hr_contact: string | null;
  work_mode: WorkMode | null;
  location: string | null;
  salary_min: string | null;
  salary_max: string | null;
  source: string | null;
  job_url: string | null;
  applied_date: string | null;
  deadline_date: string | null;
  next_interview_at: string | null;
  notes: string;
  screenshot_url: string | null;
  days_since_created: number;
  days_since_updated: number;
}

interface CareerListResponse {
  items: JobApplication[];
  summary: {
    total: number;
    reached_out: number;
    not_reached_out: number;
    needs_followup_7d: number;
    interview: number;
  };
}

interface CareerScanResult {
  company_name: string;
  role_title: string;
  work_mode: WorkMode | null;
  location: string;
  salary_min: string | null;
  salary_max: string | null;
  source: string;
  hr_contact: string;
  deadline_date: string;
  notes: string;
  screenshot_url: string;
  ocr_status: 'success' | 'failed';
  message: string | null;
}

interface CareerExcelImportResult {
  imported_count: number;
  updated_count: number;
  skipped_count: number;
  sheets_processed: string[];
}

const STAGES: Array<{ id: ApplicationStage; label: string }> = [
  { id: 'wishlist', label: 'Belum Apply' },
  { id: 'applied', label: 'Sudah Apply' },
  { id: 'screening', label: 'Screening' },
  { id: 'test', label: 'Psikotes / Test' },
  { id: 'interview', label: 'Interview' },
  { id: 'offering', label: 'Offering' },
  { id: 'accepted', label: 'Diterima' },
  { id: 'rejected', label: 'Ditolak' },
  { id: 'ghosted', label: 'Ghosted' },
];

type QuickFilter = 'all' | 'not_ro' | 'ro' | 'followup';

export function CareerTrackerTab() {
  const qc = useQueryClient();
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [stageFilter, setStageFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<JobApplication | null>(null);

  const qs = new URLSearchParams();
  if (appliedSearch.trim()) qs.set('q', appliedSearch.trim());
  if (stageFilter) qs.set('stage', stageFilter);
  if (quickFilter === 'ro') qs.set('has_reached_out', 'true');
  if (quickFilter === 'not_ro') qs.set('has_reached_out', 'false');
  if (quickFilter === 'followup') qs.set('needs_followup', 'true');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['career-apps', appliedSearch, quickFilter, stageFilter],
    queryFn: () => apiFetch<CareerListResponse>(`/career/applications?${qs.toString()}`),
    placeholderData: keepPreviousData,
  });

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  const handleResetSearch = () => {
    setSearchInput('');
    setAppliedSearch('');
  };

  const createApp = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<JobApplication>('/career/applications', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['career-apps'] }),
  });

  const updateApp = useMutation({
    mutationFn: ({ id, ...body }: { id: number } & Record<string, unknown>) =>
      apiFetch<JobApplication>(`/career/applications/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['career-apps'] }),
  });

  const touchApp = useMutation({
    mutationFn: (id: number) =>
      apiFetch<JobApplication>(`/career/applications/${id}/touch`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['career-apps'] }),
  });

  const deleteApp = useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/career/applications/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['career-apps'] }),
  });

  const scanScreenshot = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return apiFetch<CareerScanResult>('/career/scan-screenshot', {
        method: 'POST',
        body: form,
      });
    },
  });

  const importExcel = useMutation({
    mutationFn: ({ file, onlySelected }: { file: File; onlySelected: boolean }) => {
      const form = new FormData();
      form.append('file', file);
      return apiFetch<CareerExcelImportResult>(
        `/career/import-excel?only_selected=${onlySelected}`,
        {
          method: 'POST',
          body: form,
        },
      );
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['career-apps'] }),
  });

  // Form Modal State
  const [formOpen, setFormOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [companyName, setCompanyName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [stage, setStage] = useState<ApplicationStage>('wishlist');
  const [hasReachedOut, setHasReachedOut] = useState(false);
  const [reachOutChannel, setReachOutChannel] = useState('');
  const [hrContact, setHrContact] = useState('');
  const [workMode, setWorkMode] = useState<string>('');
  const [location, setLocation] = useState('');
  const [source, setSource] = useState('');
  const [jobUrl, setJobUrl] = useState('');
  const [deadlineDate, setDeadlineDate] = useState('');
  const [notes, setNotes] = useState('');
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [ocrBanner, setOcrBanner] = useState<string | null>(null);

  // Scan SS & Import Excel Modal State
  const [scanOpen, setScanOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [onlySelected, setOnlySelected] = useState(true);
  const [importResult, setImportResult] = useState<CareerExcelImportResult | null>(null);

  const resetForm = () => {
    setEditId(null);
    setCompanyName('');
    setRoleTitle('');
    setStage('wishlist');
    setHasReachedOut(false);
    setReachOutChannel('');
    setHrContact('');
    setWorkMode('');
    setLocation('');
    setSource('');
    setJobUrl('');
    setDeadlineDate('');
    setNotes('');
    setScreenshotUrl(null);
    setOcrBanner(null);
  };

  const openCreateModal = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditModal = (app: JobApplication) => {
    setEditId(app.id);
    setCompanyName(app.company_name);
    setRoleTitle(app.role_title);
    setStage(app.application_stage);
    setHasReachedOut(app.has_reached_out);
    setReachOutChannel(app.reach_out_channel ?? '');
    setHrContact(app.hr_contact ?? '');
    setWorkMode(app.work_mode ?? '');
    setLocation(app.location ?? '');
    setSource(app.source ?? '');
    setJobUrl(app.job_url ?? '');
    setDeadlineDate(app.deadline_date ?? '');
    setNotes(app.notes ?? '');
    setScreenshotUrl(app.screenshot_url);
    setOcrBanner(null);
    setFormOpen(true);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await scanScreenshot.mutateAsync(file);
    resetForm();
    setCompanyName(res.company_name || '');
    setRoleTitle(res.role_title || '');
    setWorkMode(res.work_mode || '');
    setLocation(res.location || '');
    setSource(res.source || '');
    setHrContact(res.hr_contact || '');
    setDeadlineDate(res.deadline_date || '');
    setNotes(res.notes || '');
    setScreenshotUrl(res.screenshot_url);
    if (res.ocr_status === 'failed') {
      setOcrBanner(res.message || 'OCR gagal membaca screenshot, silakan isi manual.');
    }
    setScanOpen(false);
    setFormOpen(true);
  };

  const handleExcelChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await importExcel.mutateAsync({ file, onlySelected });
    setImportResult(res);
  };

  const handleDownloadTemplate = async () => {
    const token = useAuthStore.getState().token;
    const res = await fetch('/api/v1/career/template-excel', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template_import_loker.xlsx';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const payload = {
      company_name: companyName.trim(),
      role_title: roleTitle.trim(),
      application_stage: stage,
      has_reached_out: hasReachedOut,
      reach_out_channel: reachOutChannel || null,
      hr_contact: hrContact || null,
      work_mode: workMode || null,
      location: location || null,
      source: source || null,
      job_url: jobUrl || null,
      deadline_date: deadlineDate || null,
      notes,
      screenshot_url: screenshotUrl,
    };
    if (editId !== null) {
      await updateApp.mutateAsync({ id: editId, ...payload });
    } else {
      await createApp.mutateAsync(payload);
    }
    setFormOpen(false);
    resetForm();
  };

  const items = data?.items ?? [];
  const summary = data?.summary ?? {
    total: 0,
    reached_out: 0,
    not_reached_out: 0,
    needs_followup_7d: 0,
    interview: 0,
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 min-w-[220px]">
          <div className="relative flex-1 min-w-0">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#5C5C57] dark:text-[#9B9B97]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari perusahaan, posisi, atau HR..."
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-9 pr-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>
          <button
            type="submit"
            className="min-h-[40px] shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-2 text-xs font-semibold text-white transition-colors"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            Cari
          </button>
          {(appliedSearch || searchInput) && (
            <button
              type="button"
              onClick={handleResetSearch}
              className="min-h-[40px] shrink-0 rounded-xl border border-slate-200 dark:border-zinc-700 px-2.5 py-2 text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]"
            >
              Reset
            </button>
          )}
        </form>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setImportResult(null);
              setImportOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-zinc-800 active:scale-95 transition-all cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
            <span>Import Excel</span>
          </button>
          <button
            type="button"
            onClick={() => setScanOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-zinc-800 active:scale-95 transition-all cursor-pointer"
          >
            <Camera className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />
            <span>Scan SS</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Perusahaan</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setQuickFilter('all')}
          className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
            quickFilter === 'all'
              ? 'border-indigo-500 bg-indigo-500/5'
              : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
          }`}
        >
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">Total Pantauan</p>
          <p className="mt-1 text-xl font-bold tabular-nums">{summary.total}</p>
        </button>
        <button
          type="button"
          onClick={() => setQuickFilter('not_ro')}
          className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
            quickFilter === 'not_ro'
              ? 'border-amber-500 bg-amber-500/5'
              : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
          }`}
        >
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">Belum Di-RO</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-amber-500">
            {summary.not_reached_out}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setQuickFilter('ro')}
          className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
            quickFilter === 'ro'
              ? 'border-emerald-500 bg-emerald-500/5'
              : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
          }`}
        >
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">Sudah Di-RO</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-emerald-500">
            {summary.reached_out}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setQuickFilter('followup')}
          className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
            quickFilter === 'followup'
              ? 'border-rose-500 bg-rose-500/5'
              : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
          }`}
        >
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">Follow-Up (7h+)</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-rose-500">
            {summary.needs_followup_7d}
          </p>
        </button>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
          Menampilkan {items.length} lowongan
        </span>
        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
        >
          <option value="">Semua Tahap</option>
          {STAGES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {isLoading && !data ? (
        <CardSkeleton />
      ) : isError && !data ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="h-6 w-6" />}
          title={appliedSearch ? 'Lowongan tidak ditemukan' : 'Belum ada data lowongan'}
          description={
            appliedSearch
              ? 'Coba kata kunci lain untuk menemukan perusahaan atau posisi yang Anda cari.'
              : 'Catat perusahaan target, pantau status Reach Out (RO), atau scan screenshot loker.'
          }
          actionLabel={appliedSearch ? undefined : '+ Tambah Perusahaan'}
          onAction={appliedSearch ? undefined : openCreateModal}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {items.map((app) => {
            const agingClass =
              app.days_since_updated >= 14
                ? 'bg-rose-500/10 text-rose-500 border-rose-500/30'
                : app.days_since_updated >= 7
                ? 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border-transparent';

            return (
              <div
                key={app.id}
                className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="font-bold text-sm truncate">{app.company_name}</h3>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          app.has_reached_out
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-amber-500/15 text-amber-500'
                        }`}
                      >
                        {app.has_reached_out ? 'Sudah Di-RO' : 'Belum Di-RO'}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] truncate mt-0.5">
                      {app.role_title}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {safeExternalHref(app.job_url) && (
                      <a
                        href={safeExternalHref(app.job_url)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Buka link loker"
                        className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditModal(app)}
                      aria-label="Edit lowongan"
                      className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#2563EB] dark:hover:text-[#60A5FA] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(app)}
                      aria-label="Hapus lowongan"
                      className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-zinc-400">
                  {app.location && <span>{app.location}</span>}
                  {app.work_mode && <span className="uppercase">{app.work_mode}</span>}
                  {app.hr_contact && <span>HR: {app.hr_contact}</span>}
                  {app.deadline_date && <span>Deadline: {formatDateID(app.deadline_date)}</span>}
                  {(app.salary_min || app.salary_max) && (
                    <span className="tabular-nums">
                      {app.salary_min ? formatIDR(app.salary_min) : ''}
                      {app.salary_max ? `–${formatIDR(app.salary_max)}` : ''}
                    </span>
                  )}
                </div>

                  <div
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium tabular-nums ${agingClass}`}
                >
                  <Clock className="h-3 w-3 shrink-0" />
                  <span>
                    Dibuat {app.days_since_created}h lalu • Update {app.days_since_updated}h lalu
                    {app.days_since_updated >= 14
                      ? ' (2 Minggu+)'
                      : app.days_since_updated >= 7
                      ? ' (1 Minggu+)'
                      : ''}
                  </span>
                </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {!app.has_reached_out && (
                      <button
                        type="button"
                        onClick={() =>
                          void updateApp.mutateAsync({ id: app.id, has_reached_out: true })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-500 hover:bg-emerald-500/20 cursor-pointer"
                      >
                        <Send className="h-3 w-3" />
                        Ada Kabar / RO
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void touchApp.mutateAsync(app.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/10 px-2.5 py-1 text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-indigo-500/20 cursor-pointer"
                    >
                      {app.days_since_updated === 0 ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <RefreshCw className="h-3 w-3" />
                      )}
                      Follow-Up
                    </button>
                  </div>

                  <select
                    value={app.application_stage}
                    onChange={(e) =>
                      void updateApp.mutateAsync({
                        id: app.id,
                        application_stage: e.target.value,
                      })
                    }
                    className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-2 py-1 text-[11px] font-medium focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                  >
                    {STAGES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editId !== null ? 'Edit Lowongan' : 'Tambah Perusahaan / Loker'}
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-3.5">
          {ocrBanner && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-500">
              {ocrBanner}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Nama Perusahaan *"
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
            <input
              type="text"
              required
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              placeholder="Posisi / Role *"
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <SelectField
              value={stage}
              onChange={(e) => setStage(e.target.value as ApplicationStage)}
            >
              {STAGES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </SelectField>
            <SelectField
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value)}
            >
              <option value="">Mode Kerja</option>
              <option value="onsite">Onsite</option>
              <option value="hybrid">Hybrid</option>
              <option value="remote">Remote</option>
            </SelectField>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 p-3.5 space-y-3">
            <ToggleSwitch
              checked={hasReachedOut}
              onChange={setHasReachedOut}
              label="Sudah Di-RO / Ada Update"
              description="Tandai jika HR/perusahaan sudah menghubungi atau memberi kabar"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={hrContact}
                onChange={(e) => setHrContact(e.target.value)}
                placeholder="Nama / Email HR"
                className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
              <input
                type="text"
                value={reachOutChannel}
                onChange={(e) => setReachOutChannel(e.target.value)}
                placeholder="Via (Email, WA, LinkedIn...)"
                className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Lokasi (Jakarta, Bandung...)"
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
            <input
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="Sumber (LinkedIn, Glints...)"
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <input
              type="url"
              value={jobUrl}
              onChange={(e) => setJobUrl(e.target.value)}
              placeholder="Link Lowongan (opsional)"
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
            <div>
              <input
                type="date"
                value={deadlineDate}
                onChange={(e) => setDeadlineDate(e.target.value)}
                aria-label="Deadline"
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
            </div>
          </div>

          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan syarat / progres..."
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />

          <button
            type="submit"
            disabled={createApp.isPending || updateApp.isPending}
            className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            {createApp.isPending || updateApp.isPending ? 'Menyimpan...' : 'Simpan'}
          </button>
        </form>
      </Modal>

      <Modal open={scanOpen} onClose={() => setScanOpen(false)} title="Scan Screenshot Lowongan">
        <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 dark:border-zinc-700 p-8 text-center cursor-pointer hover:border-indigo-500">
          <Camera className="h-8 w-8 text-[#2563EB] dark:text-[#60A5FA] mb-2" />
          <span className="text-sm font-medium">
            {scanScreenshot.isPending ? 'Membaca screenshot...' : 'Pilih Screenshot Lowongan'}
          </span>
          <span className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            LinkedIn, IG, JobStreet, atau WhatsApp (JPEG/PNG/WebP)
          </span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handleFileChange(e)}
          />
        </label>
      </Modal>

      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Import & Sinkronkan Excel (.xlsx)">
        <div className="space-y-4">
          <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3.5">
            <ToggleSwitch
              checked={onlySelected}
              onChange={setOnlySelected}
              label="Hanya baris tercentang (kolom Pilih = 1)"
              description="Nonaktifkan jika ingin mengimpor seluruh baris lowongan"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
              Belum punya format Excel-nya?
            </span>
            <button
              type="button"
              onClick={() => void handleDownloadTemplate()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#2563EB]/40 dark:border-[#60A5FA]/40 bg-[#2563EB]/10 px-3 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#2563EB]/15"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Download Template (.xlsx)
            </button>
          </div>

          <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 dark:border-zinc-700 p-7 text-center cursor-pointer hover:border-emerald-500 transition-colors">
            <FileSpreadsheet className="h-8 w-8 text-emerald-500 mb-2" />
            <span className="text-sm font-medium">
              {importExcel.isPending ? 'Mengimpor & menyinkronkan...' : 'Pilih File Excel (.xlsx)'}
            </span>
            <span className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
              Otomatis menambah perusahaan baru &amp; memperbarui yang sudah ada
            </span>
            <input
              type="file"
              accept=".xlsx,.xlsm"
              className="hidden"
              onChange={(e) => void handleExcelChange(e)}
            />
          </label>

          {importResult && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs space-y-1">
              <p className="font-semibold text-emerald-500">Sinkronisasi Excel Selesai!</p>
              <p>
                Baru ditambahkan: <strong>{importResult.imported_count}</strong> • Diperbarui:{' '}
                <strong>{importResult.updated_count}</strong> • Dilewati:{' '}
                <strong>{importResult.skipped_count}</strong>
              </p>
              {importResult.sheets_processed.length > 0 && (
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Sheet: {importResult.sheets_processed.join(', ')}
                </p>
              )}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Lamaran"
        message={
          deleteTarget
            ? `Yakin ingin menghapus lamaran "${deleteTarget.role_title}" di ${deleteTarget.company_name}?`
            : ''
        }
        loading={deleteApp.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteApp.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
