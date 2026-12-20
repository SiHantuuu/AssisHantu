import { useState, type FormEvent } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRightCircle,
  Bookmark,
  Briefcase,
  Calendar,
  ExternalLink,
  Inbox,
  MapPin,
  RotateCcw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '@/api/client';
import { ConfirmModal } from '@/components/Modal';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import { formatDateID, formatIDR } from '@/lib/formatters';
import { safeExternalHref } from '@/lib/urlSafety';

export type JobListingStatus = 'new' | 'saved' | 'applied' | 'dismissed';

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
      const safeUrl = safeExternalHref(part);
      if (!safeUrl) return <span key={idx}>{part}</span>;
      return (
        <a
          key={idx}
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#2563EB] dark:text-[#60A5FA] underline hover:opacity-80 break-all"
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
    <div className="space-y-1.5 text-xs text-[#5C5C57] dark:text-[#9B9B97] bg-[#F7F7F5] dark:bg-[#191919] rounded-lg p-3 border border-[#E9E9E7] dark:border-[#2F2F2F]">
      {lines.map((line, index) => {
        const labelMatch = line.match(/^([A-Za-zÀ-ÿ0-9\s/]+):\s*(.*)$/);
        if (labelMatch) {
          const [, label, rest] = labelMatch;
          return (
            <div key={index} className="leading-relaxed">
              <span className="font-semibold text-[#1F1F1F] dark:text-[#ECECEC]">{label}:</span>
              {rest ? <> {renderTextWithLinks(rest)}</> : null}
            </div>
          );
        }

        if (/^[•\-*]\s*/.test(line)) {
          const content = line.replace(/^[•\-*]\s*/, '');
          return (
            <div key={index} className="flex items-start gap-1.5 pl-1 leading-relaxed">
              <span className="text-[#2563EB] dark:text-[#60A5FA] mt-0.5">•</span>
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
  new: { label: 'Baru', cls: 'bg-[#2563EB]/10 dark:bg-[#60A5FA]/15 text-[#2563EB] dark:text-[#60A5FA]' },
  saved: { label: 'Disimpan', cls: 'bg-amber-700/10 dark:bg-amber-400/15 text-amber-700 dark:text-amber-400' },
  applied: { label: 'Sudah Dilamar', cls: 'bg-emerald-700/10 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-400' },
  dismissed: { label: 'Diabaikan', cls: 'bg-[#F7F7F5] dark:bg-[#191919] text-[#5C5C57] dark:text-[#9B9B97]' },
};

export function JobListingsTab({ onMovedToTracker }: { onMovedToTracker?: () => void }) {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<'all' | JobListingStatus>('all');
  const [dateFilter, setDateFilter] = useState<'all' | '1d' | '7d' | '30d'>('all');
  const [sourceInput, setSourceInput] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSource, setAppliedSource] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<JobListing | null>(null);

  const queryParams = new URLSearchParams();
  if (statusFilter !== 'all') queryParams.set('status', statusFilter);
  if (appliedSource.trim()) queryParams.set('source', appliedSource.trim());
  if (appliedSearch.trim()) queryParams.set('q', appliedSearch.trim());

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ['job-listings', statusFilter, appliedSource, appliedSearch],
    queryFn: () => apiFetch<JobListingListResponse>(`/career/job-listings?${queryParams.toString()}`),
    placeholderData: keepPreviousData,
  });

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
    setAppliedSource(sourceInput.trim());
  };

  const handleResetSearch = () => {
    setSearchInput('');
    setSourceInput('');
    setAppliedSearch('');
    setAppliedSource('');
  };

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

  const summary = data?.summary ?? { total: 0, new: 0, saved: 0, applied: 0, dismissed: 0 };
  const rawItems = data?.items ?? [];
  const items = rawItems.filter((item) => {
    if (dateFilter === 'all') return true;
    const createdMs = new Date(item.created_at).getTime();
    if (Number.isNaN(createdMs)) return true;
    const days = dateFilter === '1d' ? 1 : dateFilter === '7d' ? 7 : 30;
    return Date.now() - createdMs <= days * 24 * 60 * 60 * 1000;
  });

  return (
    <div className="space-y-4">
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
            aria-pressed={statusFilter === pill.id}
            onClick={() => setStatusFilter(pill.id)}
            className={`min-h-[40px] md:min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              statusFilter === pill.id
                ? 'bg-[#2563EB] text-white'
                : 'border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] text-[#5C5C57] dark:text-[#9B9B97] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mr-1">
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
            aria-pressed={dateFilter === pill.id}
            onClick={() => setDateFilter(pill.id)}
            className={`min-h-[38px] md:min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              dateFilter === pill.id
                ? 'bg-[#1F1F1F] dark:bg-[#ECECEC] text-white dark:text-[#191919]'
                : 'border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] text-[#5C5C57] dark:text-[#9B9B97]'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSearchSubmit} className="space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]"
            />
            <input
              type="text"
              aria-label="Cari perusahaan, posisi, atau catatan"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari perusahaan, posisi, atau catatan..."
              className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] pl-9 pr-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              aria-label="Filter sumber loker"
              value={sourceInput}
              onChange={(e) => setSourceInput(e.target.value)}
              placeholder="Filter sumber (Telegram, Gmail, LinkedIn...)"
              className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
            <button
              type="submit"
              className="min-h-[42px] shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              Cari
            </button>
            {(appliedSearch || appliedSource || searchInput || sourceInput) && (
              <button
                type="button"
                onClick={handleResetSearch}
                className="min-h-[42px] shrink-0 rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-3 py-2 text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </form>

      {isLoading && !data ? (
        <CardSkeleton />
      ) : isError && !data ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Inbox className="h-6 w-6" />}
          title={
            statusFilter === 'dismissed'
              ? 'Belum ada loker yang diabaikan'
              : appliedSearch || appliedSource
                ? 'Tidak ada loker yang cocok'
                : 'List Loker masih kosong'
          }
          description={
            statusFilter === 'dismissed'
              ? 'Lowongan yang Anda abaikan akan muncul di tab ini dan bisa dipulihkan atau dihapus.'
              : appliedSearch || appliedSource
                ? 'Coba ubah kata kunci pencarian atau filter status di atas.'
                : 'Lowongan yang dikirim otomatis dari n8n (Telegram, Gmail, LinkedIn) akan masuk ke sini untuk Anda pilih sebelum dilamar.'
          }
        />
      ) : (
        <div className={`space-y-3 transition-opacity ${isFetching ? 'opacity-70' : 'opacity-100'}`}>
          {items.map((item) => {
            const badge = STATUS_BADGE[item.status] ?? STATUS_BADGE.new;
            const department = extractDepartment(item.notes);
            return (
              <div
                key={item.id}
                className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="font-semibold text-sm sm:text-base">{item.role_title}</h3>
                      <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                      {item.source && (
                        <span className="rounded-md border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-2 py-0.5 text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                          {item.source}
                        </span>
                      )}
                      {department && (
                        <span className="rounded-md border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-2 py-0.5 text-[11px] font-medium text-[#1F1F1F] dark:text-[#ECECEC]">
                          {department}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-2 py-0.5 text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                        <Calendar className="h-3 w-3" aria-hidden="true" />
                        {formatDateID(item.created_at)}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mt-1 flex flex-wrap items-center gap-1.5">
                      <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="text-[#1F1F1F] dark:text-[#ECECEC]">{item.company_name}</span>
                      {item.work_mode && <span>• {item.work_mode}</span>}
                      {item.location && (
                        <span className="inline-flex items-center gap-0.5">
                          • <MapPin className="h-3 w-3" aria-hidden="true" /> {item.location}
                        </span>
                      )}
                    </p>
                  </div>

                  {safeExternalHref(item.job_url) && (
                    <a
                      href={safeExternalHref(item.job_url)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-3 py-1.5 text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
                    >
                      Buka Link
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>

                {(item.salary_min || item.salary_max || item.deadline_date) && (
                  <div className="flex flex-wrap gap-3 text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                    {(item.salary_min || item.salary_max) && (
                      <span>
                        Gaji: {item.salary_min ? formatIDR(item.salary_min) : '?'} -{' '}
                        {item.salary_max ? formatIDR(item.salary_max) : '?'}
                      </span>
                    )}
                    {item.deadline_date && (
                      <span>Deadline: {formatDateID(item.deadline_date)}</span>
                    )}
                  </div>
                )}

                {item.notes && <FormattedNotes notes={item.notes} />}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E9E9E7] dark:border-[#2F2F2F]">
                  <div className="flex flex-wrap gap-2">
                    {item.status !== 'applied' ? (
                      <button
                        type="button"
                        disabled={moveToTracker.isPending}
                        onClick={() => void moveToTracker.mutateAsync(item.id)}
                        className="min-h-[40px] md:min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
                      >
                        <ArrowRightCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Pindahkan ke Tracker Lamaran
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onMovedToTracker?.()}
                        className="min-h-[40px] md:min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                      >
                        <ArrowRightCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Lihat di Career Tracker
                      </button>
                    )}
                    {item.status !== 'saved' && item.status !== 'applied' && (
                      <button
                        type="button"
                        onClick={() => void updateStatus.mutateAsync({ id: item.id, status: 'saved' })}
                        className="min-h-[40px] md:min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-3 py-1.5 text-xs font-medium text-[#1F1F1F] dark:text-[#ECECEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
                      >
                        <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                        Simpan
                      </button>
                    )}
                    {item.status === 'dismissed' && (
                      <button
                        type="button"
                        disabled={updateStatus.isPending}
                        onClick={() => void updateStatus.mutateAsync({ id: item.id, status: 'new' })}
                        className="min-h-[40px] md:min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-3 py-1.5 text-xs font-medium text-[#1F1F1F] dark:text-[#ECECEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Pulihkan
                      </button>
                    )}
                    {item.status !== 'dismissed' && item.status !== 'applied' && (
                      <button
                        type="button"
                        disabled={updateStatus.isPending}
                        onClick={() => void updateStatus.mutateAsync({ id: item.id, status: 'dismissed' })}
                        className="min-h-[40px] md:min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] px-3 py-1.5 text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC]"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Abaikan
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={deleteListing.isPending}
                    onClick={() => setDeleteTarget(item)}
                    aria-label={`Hapus loker ${item.role_title}`}
                    className="min-h-[40px] md:min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-rose-600/30 dark:border-rose-400/30 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 disabled:opacity-50 transition-colors"
                    title="Hapus langsung"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Hapus
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Loker"
        message={
          deleteTarget
            ? `Hapus loker "${deleteTarget.role_title}" di ${deleteTarget.company_name} secara permanen?`
            : ''
        }
        loading={deleteListing.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteListing.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
