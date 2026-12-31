import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  FileText,
  Plus,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react';
import { SelectField } from '@/components/FormControls';
import { ConfirmModal, Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import {
  parseDigitalReceiptNote,
  type DigitalReceiptData,
} from '@/features/money/digitalReceipt';
import { RecurringTransactionsPanel } from '@/features/money/components/RecurringTransactionsPanel';
import {
  useCategories,
  useDeleteTransaction,
  useTransactions,
  useWallets,
} from '@/features/money/hooks/useMoneyCore';
import type { Transaction } from '@/features/money/types';
import { currentMonthYear, formatDateID, formatDateTimeID, formatIDR } from '@/lib/formatters';
import { fetchPrivateUploadBlobUrl, toPrivateUploadApiUrl } from '@/lib/urlSafety';

interface TransactionsTabProps {
  onOpenNewTx: () => void;
  initialWalletId?: number;
}

export function TransactionsTab({ onOpenNewTx, initialWalletId }: TransactionsTabProps) {
  const [month, setMonth] = useState(currentMonthYear());
  const [typeFilter, setTypeFilter] = useState('');
  const [walletFilter, setWalletFilter] = useState<string>(
    initialWalletId ? String(initialWalletId) : '',
  );
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [viewingReceipt, setViewingReceipt] = useState<{
    tx: Transaction;
    receipt: DigitalReceiptData;
  } | null>(null);
  const [receiptPhotoUrl, setReceiptPhotoUrl] = useState<string | null>(null);
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');

  useEffect(() => {
    return () => {
      if (receiptPhotoUrl) {
        URL.revokeObjectURL(receiptPhotoUrl);
      }
    };
  }, [receiptPhotoUrl]);

  const closeReceiptModal = () => {
    setViewingReceipt(null);
    setPhotoError('');
    setLoadingPhoto(false);
    if (receiptPhotoUrl) {
      URL.revokeObjectURL(receiptPhotoUrl);
      setReceiptPhotoUrl(null);
    }
  };

  const handleLoadReceiptPhoto = async (rawUrl: string) => {
    setLoadingPhoto(true);
    setPhotoError('');
    try {
      const blobUrl = await fetchPrivateUploadBlobUrl(rawUrl);
      if (receiptPhotoUrl) {
        URL.revokeObjectURL(receiptPhotoUrl);
      }
      setReceiptPhotoUrl(blobUrl);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Gagal memuat foto struk');
    } finally {
      setLoadingPhoto(false);
    }
  };

  useEffect(() => {
    setWalletFilter(initialWalletId ? String(initialWalletId) : '');
  }, [initialWalletId]);

  const { data, isLoading, isError, refetch } = useTransactions({
    month: month || undefined,
    type: typeFilter || undefined,
    wallet_id: walletFilter ? Number(walletFilter) : undefined,
    search: appliedSearch || undefined,
  });

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  const handleResetSearch = () => {
    setSearchInput('');
    setAppliedSearch('');
  };
  const { data: walletsData } = useWallets();
  const { data: categories } = useCategories();
  const deleteTx = useDeleteTransaction();

  const walletMap = new Map((walletsData?.items ?? []).map((w) => [w.id, w.name]));
  const catMap = new Map((categories ?? []).map((c) => [c.id, c.name]));

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5 flex-1 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#5C5C57] dark:text-[#9B9B97]" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari catatan / toko / lokasi..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-9 pr-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
            </div>
            <button
              type="submit"
              className="min-h-[40px] shrink-0 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-2 text-xs font-semibold text-white transition-colors"
            >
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
          <button
            type="button"
            onClick={onOpenNewTx}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-sm font-medium text-white shrink-0 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Catat
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 md:flex md:items-center">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-full md:w-auto rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-2 text-xs sm:text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          <SelectField
            fieldSize="sm"
            wrapperClassName="w-full md:w-auto min-w-[140px]"
            aria-label="Filter dompet"
            value={walletFilter}
            onChange={(e) => setWalletFilter(e.target.value)}
            className="min-h-[38px] rounded-xl"
          >
            <option value="">Semua Dompet</option>
            {(walletsData?.items ?? []).map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            fieldSize="sm"
            wrapperClassName="w-full md:w-auto min-w-[132px]"
            aria-label="Filter tipe transaksi"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="min-h-[38px] rounded-xl"
          >
            <option value="">Semua Tipe</option>
            <option value="expense">Pengeluaran</option>
            <option value="income">Pemasukan</option>
            <option value="transfer">Transfer</option>
          </SelectField>
        </div>
      </div>

      <RecurringTransactionsPanel />

      {isLoading ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : isError || !data ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-6 w-6" />}
          title="Belum ada transaksi"
          description="Catat pemasukan, pengeluaran, atau transfer pada bulan ini."
          actionLabel="+ Catat Transaksi"
          onAction={onOpenNewTx}
        />
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-zinc-800 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          {data.items.map((tx) => {
            const isIncome = tx.type === 'income';
            const isTransfer = tx.type === 'transfer';
            const walletLabel = isTransfer
              ? `${walletMap.get(tx.wallet_id) ?? '-'} → ${walletMap.get(tx.target_wallet_id ?? 0) ?? '-'}`
              : walletMap.get(tx.wallet_id) ?? '-';
            const { displayNote, receipt } = parseDigitalReceiptNote(tx.note);
            const catName = tx.category_id ? catMap.get(tx.category_id) : null;

            return (
              <div key={tx.id} className="flex items-center justify-between gap-3 p-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`rounded-xl p-2 shrink-0 ${
                      isIncome
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                        : isTransfer
                          ? 'bg-indigo-500/10 text-[#2563EB] dark:text-[#60A5FA]'
                          : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {isIncome ? (
                      <ArrowDownLeft className="h-4 w-4" />
                    ) : isTransfer ? (
                      <ArrowLeftRight className="h-4 w-4" />
                    ) : (
                      <ArrowUpRight className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-medium truncate">
                        {displayNote || catName || tx.type}
                      </p>
                      {catName && displayNote && (
                        <span className="rounded-md bg-[#F7F7F5] dark:bg-[#202020] border border-[#E9E9E7] dark:border-[#2F2F2F] px-1.5 py-0.5 text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                          {catName}
                        </span>
                      )}
                      {receipt && (
                        <button
                          type="button"
                          onClick={() => setViewingReceipt({ tx, receipt })}
                          className="inline-flex items-center gap-1 rounded-md bg-[#2563EB]/10 hover:bg-[#2563EB]/20 px-2 py-0.5 text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] transition-colors"
                        >
                          <FileText className="h-3 w-3" />
                          Lihat Struk Digital ({receipt.items.length} item)
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                      {walletLabel} • {formatDateTimeID(tx.transaction_date)}
                      {Number(tx.admin_fee) > 0 ? ` • Admin ${formatIDR(tx.admin_fee)}` : ''}
                      {tx.location_name ? ` • ${tx.location_name}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-sm font-semibold tabular-nums ${
                      isIncome
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : isTransfer
                          ? 'text-slate-700 dark:text-zinc-200'
                          : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    <PrivacyBlur>
                      {isIncome ? '+' : isTransfer ? '' : '-'}
                      {formatIDR(tx.amount)}
                    </PrivacyBlur>
                  </span>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(tx)}
                    aria-label="Hapus transaksi"
                    className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Digital Receipt Viewer Modal */}
      <Modal
        open={viewingReceipt !== null}
        onClose={closeReceiptModal}
        title="Struk Digital"
        maxWidthClass="md:max-w-md"
      >
        {viewingReceipt && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-4 space-y-3 font-mono text-xs">
              <div className="text-center border-b border-dashed border-[#D4D4D0] dark:border-[#404040] pb-3">
                <p className="font-sans text-base font-bold">{viewingReceipt.receipt.merchant}</p>
                <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] mt-0.5">
                  {viewingReceipt.receipt.date
                    ? formatDateID(viewingReceipt.receipt.date)
                    : formatDateTimeID(viewingReceipt.tx.transaction_date)}
                </p>
              </div>

              <div className="space-y-2 border-b border-dashed border-[#D4D4D0] dark:border-[#404040] pb-3">
                {viewingReceipt.receipt.items.map((it, idx) => (
                  <div key={idx} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-sans font-medium text-[#1F1F1F] dark:text-[#ECECEC]">
                        {it.name}
                      </p>
                      {it.qty > 1 && (
                        <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                          {it.qty} x {formatIDR(Math.round(it.price / it.qty))}
                        </p>
                      )}
                    </div>
                    <span className="tabular-nums font-semibold shrink-0">
                      {formatIDR(it.price)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-1 tabular-nums">
                <div className="flex justify-between text-[#5C5C57] dark:text-[#9B9B97]">
                  <span>Subtotal</span>
                  <span>{formatIDR(viewingReceipt.receipt.subtotal)}</span>
                </div>
                {viewingReceipt.receipt.tax > 0 && (
                  <div className="flex justify-between text-[#5C5C57] dark:text-[#9B9B97]">
                    <span>Pajak &amp; Layanan</span>
                    <span>+{formatIDR(viewingReceipt.receipt.tax)}</span>
                  </div>
                )}
                {viewingReceipt.receipt.discount > 0 && (
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                    <span>Diskon</span>
                    <span>-{formatIDR(viewingReceipt.receipt.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-[#D4D4D0] dark:border-[#404040] font-sans text-sm font-bold">
                  <span>TOTAL</span>
                  <span>{formatIDR(viewingReceipt.receipt.total)}</span>
                </div>
              </div>
            </div>

            {viewingReceipt.tx.receipt_image_url &&
              toPrivateUploadApiUrl(viewingReceipt.tx.receipt_image_url) && (
                <div className="space-y-2">
                  {receiptPhotoUrl ? (
                    <img
                      src={receiptPhotoUrl}
                      alt="Foto struk asli"
                      className="w-full max-h-80 object-contain rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919]"
                    />
                  ) : (
                    <button
                      type="button"
                      disabled={loadingPhoto}
                      onClick={() =>
                        void handleLoadReceiptPhoto(viewingReceipt.tx.receipt_image_url!)
                      }
                      className="w-full min-h-[40px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-3 py-2 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] disabled:opacity-50 transition-colors"
                    >
                      {loadingPhoto ? 'Memuat Foto Struk...' : 'Lihat Foto Struk Asli'}
                    </button>
                  )}
                  {photoError && (
                    <p role="alert" className="text-center text-xs text-rose-600 dark:text-rose-400">
                      {photoError}
                    </p>
                  )}
                </div>
              )}
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Transaksi"
        message="Yakin ingin menghapus transaksi ini? Saldo dompet terkait akan disesuaikan kembali secara otomatis."
        loading={deleteTx.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteTx.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
