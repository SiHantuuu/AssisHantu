import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRightCircle,
  Bookmark,
  Briefcase,
  Calendar,
  ExternalLink,
  Inbox,
  MapPin,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '@/api/client';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import { formatDateID, formatIDR } from '@/lib/formatters';

export type JobListingStatus = 'new' | 'saved' | 'applied' | 'dismissed';

function normalizeJobUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '#';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function extractDepartment(notes: string): string | null {
  if (!notes) return null;
  const match = notes.match(
    /(?:Penempatan(?:\s+di)?|Divisi|Bagian|Department)\s*[:\-]?\s*([^\n.,;]+)/i
  );
  if (!match?.[1]) return null;
  const value = match[1].trim();
  return value.length > 0 && value.length <= 50 ? value : null;
}

const SECTION_LABEL_REGEX =
  /\s+(?=(?:Kualifikasi|Deskripsi|Penempatan|Cara melamar|Persyaratan|Tanggung Jawab|Benefit|Fasilitas|Lokasi|Catatan)\s*:)/gi;

function renderTextWithLinks(text: string) {
  const urlRegex = /(https?:\/\/[^\s,)]+|(?:[a-zA-Z0-9-]+\.)+(?:com|id|co\.id|org|net|io|dev|app)(?:\/[^\s,)]*)?)/gi;
  const parts = text.split(urlRegex);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (urlRegex.test(part)) {
      urlRegex.lastIndex = 0;
      return (
        <a
          key={idx}
          href={normalizeJobUrl(part)}
          target="_blank"
          rel="noreferrer"
          className="text-indigo-600 dark:text-indigo-400 underline hover:opacity-80 break-all"
        >
          {part}
        </a>
      );
    }
    urlRegex.lastIndex = 0;
    return <span key={idx}>{part}</span>;
  });
}

function FormattedNotes({ notes }: { notes: string }) {
  const normalized = notes.replace(SECTION_LABEL_REGEX, '\n');
  const lines = normalized
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div className="space-y-1.5 text-xs text-slate-600 dark:text-zinc-300 bg-slate-50 dark:bg-zinc-950/60 rounded-xl p-3 border border-slate-100 dark:border-zinc-800">
      {lines.map((line, index) => {
        const labelMatch = line.match(/^([A-Za-zÀ-ÿ0-9\s/]+):\s*(.*)$/);
        if (labelMatch) {
          const [, label, rest] = labelMatch;
          return (
            <div key={index} className="leading-relaxed">
              <span className="font-semibold text-slate-800 dark:text-zinc-100">{label}:</span>
              {rest ? <> {renderTextWithLinks(rest)}</> : null}
            </div>
          );
        }

        if (/^[•\-*]\s*/.test(line)) {
          const content = line.replace(/^[•\-*]\s*/, '');
          return (
            <div key={index} className="flex items-start gap-1.5 pl-1 leading-relaxed">
              <span className="text-indigo-500 mt-0.5">•</span>
              <span>{renderTextWithLinks(content)}</span>
            </div>
          );
        }

        return (
          <p key={index} className="leading-relaxed">
            {renderTextWithLinks(line)}
          </p>
        );
      })}
    </div>
  );
}

interface JobListing {
  id: number;
  company_name: string;
  role_title: string;
  status: JobListingStatus;
  work_mode: 'onsite' | 'hybrid' | 'remote' | null;
  location: string | null;
  source: string | null;
  job_url: string | null;
  salary_min: string | null;
  salary_max: string | null;
  deadline_date: string | null;
  notes: string;
  application_id: number | null;
  created_at: string;
}

interface JobListingListResponse {
  items: JobListing[];
  summary: {
    total: number;
    new: number;
    saved: number;
    applied: number;
    dismissed: number;
  };
}

const STATUS_BADGE: Record<JobListingStatus, { label: string; cls: string }> = {
  new: { label: 'Baru', cls: 'bg-indigo-500/15 text-indigo-500' },
  saved: { label: 'Disimpan', cls: 'bg-amber-500/15 text-amber-500' },
  applied: { label: 'Sudah Dilamar', cls: 'bg-emerald-500/15 text-emerald-500' },
  dismissed: { label: 'Diabaikan', cls: 'bg-slate-500/15 text-slate-400' },
};

export function JobListingsTab({ onMovedToTracker }: { onMovedToTracker?: () => void }) {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<'all' | JobListingStatus>('all');
  const [dateFilter, setDateFilter] = useState<'all' | '1d' | '7d' | '30d'>('all');
  const [sourceFilter, setSourceFilter] = useState('');
  const [search, setSearch] = useState('');

  const queryParams = new URLSearchParams();
  if (statusFilter !== 'all') queryParams.set('status', statusFilter);
  if (sourceFilter.trim()) queryParams.set('source', sourceFilter.trim());
  if (search.trim()) queryParams.set('q', search.trim());

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['job-listings', statusFilter, sourceFilter, search],
    queryFn: () => apiFetch<JobListingListResponse>(`/career/job-listings?${queryParams.toString()}`),
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: JobListingStatus }) =>
      apiFetch<JobListing>(`/career/job-listings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['job-listings'] }),
  });

  const moveToTracker = useMutation({
    mutationFn: (id: number) =>
      apiFetch<unknown>(`/career/job-listings/${id}/move-to-tracker`, { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['job-listings'] });
      void qc.invalidateQueries({ queryKey: ['career-apps'] });
      onMovedToTracker?.();
    },
  });

  const deleteListing = useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/career/job-listings/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['job-listings'] }),
  });

  if (isLoading) return <CardSkeleton />;
  if (isError || !data) return <ErrorState onRetry={() => void refetch()} />;

  const { items: rawItems, summary } = data;
  const items = rawItems.filter((item) => {
    if (dateFilter === 'all') return true;
    const createdMs = new Date(item.created_at).getTime();
    if (Number.isNaN(createdMs)) return true;
    const days = dateFilter === '1d' ? 1 : dateFilter === '7d' ? 7 : 30;
    return Date.now() - createdMs <= days * 24 * 60 * 60 * 1000;
  });

  return (
    <div className="space-y-4">
      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'all', label: `Semua (${summary.total})` },
            { id: 'new', label: `Baru (${summary.new})` },
            { id: 'saved', label: `Disimpan (${summary.saved})` },
            { id: 'applied', label: `Dilamar (${summary.applied})` },
            { id: 'dismissed', label: `Diabaikan (${summary.dismissed})` },
          ] as const
        ).map((pill) => (
          <button
            key={pill.id}
            type="button"
            onClick={() => setStatusFilter(pill.id)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              statusFilter === pill.id
                ? 'bg-indigo-600 dark:bg-indigo-500 text-white'
                : 'border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Date Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 mr-1">
          Diterima:
        </span>
        {(
          [
            { id: 'all', label: 'Semua' },
            { id: '1d', label: '1 Hari' },
            { id: '7d', label: '7 Hari' },
            { id: '30d', label: '30 Hari' },
          ] as const
        ).map((pill) => (
          <button
            key={pill.id}
            type="button"
            onClick={() => setDateFilter(pill.id)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
              dateFilter === pill.id
                ? 'bg-slate-800 dark:bg-zinc-200 text-white dark:text-zinc-900'
                : 'border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Search & Source Filter */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari perusahaan, posisi, atau catatan..."
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-9 pr-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        <input
          type="text"
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          placeholder="Filter sumber (Telegram, Gmail, LinkedIn...)"
          className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
        />
      </div>

      {/* List */}
      {items.length === 0 ? (
        <EmptyState
          icon={<Inbox className="h-6 w-6" />}
          title="List Loker masih kosong"
          description="Lowongan yang dikirim otomatis dari n8n (Telegram, Gmail, LinkedIn) akan masuk ke sini untuk Anda pilih sebelum dilamar."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const badge = STATUS_BADGE[item.status] ?? STATUS_BADGE.new;
            const department = extractDepartment(item.notes);
            return (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-sm sm:text-base">{item.role_title}</h3>
                      <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${badge.cls}`}>
                        {badge.label}
                      </span>
                      {item.source && (
                        <span className="rounded-md bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 text-[10px] text-slate-500 dark:text-zinc-400">
                          {item.source}
                        </span>
                      )}
                      {department && (
                        <span className="rounded-md bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium text-indigo-600 dark:text-indigo-400">
                          {department}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 text-[10px] text-slate-500 dark:text-zinc-400">
                        <Calendar className="h-3 w-3" />
                        {formatDateID(item.created_at)}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-700 dark:text-zinc-300 mt-0.5 flex items-center gap-1.5">
                      <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                      {item.company_name}
                      {item.work_mode && (
                        <span className="text-slate-400">• {item.work_mode}</span>
                      )}
                      {item.location && (
                        <span className="inline-flex items-center gap-0.5 text-slate-400">
                          • <MapPin className="h-3 w-3" /> {item.location}
                        </span>
                      )}
                    </p>
                  </div>

                  {item.job_url && (
                    <a
                      href={normalizeJobUrl(item.job_url)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10"
                    >
                      Buka Link
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                {(item.salary_min || item.salary_max || item.deadline_date) && (
                  <div className="flex flex-wrap gap-3 text-xs text-slate-500 dark:text-zinc-400">
                    {(item.salary_min || item.salary_max) && (
                      <span>
                        Gaji: {item.salary_min ? formatIDR(item.salary_min) : '?'} –{' '}
                        {item.salary_max ? formatIDR(item.salary_max) : '?'}
                      </span>
                    )}
                    {item.deadline_date && (
                      <span>Deadline: {formatDateID(item.deadline_date)}</span>
                    )}
                  </div>
                )}

                {item.notes && <FormattedNotes notes={item.notes} />}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-zinc-800">
                  <div className="flex flex-wrap gap-1.5">
                    {item.status !== 'applied' && (
                      <button
                        type="button"
                        disabled={moveToTracker.isPending}
                        onClick={() => void moveToTracker.mutateAsync(item.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 dark:bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                      >
                        <ArrowRightCircle className="h-3.5 w-3.5" />
                        Pindahkan ke Tracker Lamaran
                      </button>
                    )}
                    {item.status !== 'saved' && item.status !== 'applied' && (
                      <button
                        type="button"
                        onClick={() => void updateStatus.mutateAsync({ id: item.id, status: 'saved' })}
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 cursor-pointer"
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                        Simpan
                      </button>
                    )}
                    {item.status !== 'dismissed' && item.status !== 'applied' && (
                      <button
                        type="button"
                        onClick={() => void updateStatus.mutateAsync({ id: item.id, status: 'dismissed' })}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Abaikan
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void deleteListing.mutateAsync(item.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                    title="Hapus"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
