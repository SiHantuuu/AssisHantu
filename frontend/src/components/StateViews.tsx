import type { ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-lg bg-[#E9E9E7] dark:bg-[#2F2F2F] ${className}`}
    />
  );
}

export function CardSkeleton({ label = 'Memuat data...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-5 space-y-3"
    >
      <span className="sr-only">{label}</span>
      <Skeleton className="h-3.5 w-28" />
      <Skeleton className="h-7 w-44" />
      <Skeleton className="h-3 w-36" />
    </div>
  );
}

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="rounded-xl border border-dashed border-[#D4D4D0] dark:border-[#404040] bg-[#F7F7F5] dark:bg-[#202020] p-8 text-center flex flex-col items-center justify-center">
      <div
        aria-hidden="true"
        className="mb-3 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] p-2.5 text-[#5C5C57] dark:text-[#9B9B97]"
      >
        {icon}
      </div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#5C5C57] dark:text-[#9B9B97]">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 min-h-[44px] md:min-h-[38px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF] px-4 py-2 text-sm font-medium text-white transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

interface ErrorStateProps {
  message?: string;
  onRetry?: () => void;
}

export function ErrorState({
  message = 'Gagal memuat data. Periksa koneksi server lalu coba lagi.',
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-600/30 dark:border-rose-400/30 bg-rose-50 dark:bg-rose-950/20 p-6 text-center flex flex-col items-center"
    >
      <AlertTriangle className="h-6 w-6 text-rose-600 dark:text-rose-400 mb-2" aria-hidden="true" />
      <p className="text-sm font-medium text-rose-700 dark:text-rose-300">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 min-h-[44px] md:min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-rose-600/40 dark:border-rose-400/40 px-3.5 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-600/10 transition-colors"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Coba Lagi
        </button>
      )}
    </div>
  );
}
