import { useState, type ChangeEvent } from 'react';
import { Camera } from 'lucide-react';
import { Modal } from '@/components/Modal';
import { useScanReceipt, type ReceiptScanResult } from '@/features/money/hooks/useMoneyAdvanced';

interface ReceiptScanModalProps {
  open: boolean;
  onClose: () => void;
  onProceedToTransaction: (data: { note: string; amount: string; receiptUrl: string }) => void;
}

export function ReceiptScanModal({
  open,
  onClose,
  onProceedToTransaction,
}: ReceiptScanModalProps) {
  const scan = useScanReceipt();
  const [result, setResult] = useState<ReceiptScanResult | null>(null);
  const [merchant, setMerchant] = useState('');
  const [total, setTotal] = useState('');

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await scan.mutateAsync(file);
    setResult(res);
    setMerchant(res.merchant || '');
    setTotal(Number(res.total) > 0 ? String(res.total) : '');
  };

  return (
    <Modal open={open} onClose={onClose} title="Scan Struk OCR">
      <div className="space-y-4">
        <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 dark:border-zinc-700 p-6 text-center cursor-pointer hover:border-indigo-500">
          <Camera className="h-8 w-8 text-indigo-500 mb-2" />
          <span className="text-sm font-medium">
            {scan.isPending ? 'Membaca struk...' : 'Pilih atau Foto Struk'}
          </span>
          <span className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            JPEG, PNG, atau WebP (maks. 10 MB)
          </span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void handleFileChange(e)}
          />
        </label>

        {result && (
          <div className="space-y-3">
            {result.ocr_status === 'failed' && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-500">
                {result.message || 'OCR gagal membaca struk, silakan isi manual.'}
              </div>
            )}

            <input
              type="text"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              placeholder="Nama Toko / Merchant"
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
            <input
              type="number"
              inputMode="numeric"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
              placeholder="Total Belanja (IDR)"
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />

            <button
              type="button"
              onClick={() => {
                onProceedToTransaction({
                  note: merchant,
                  amount: total,
                  receiptUrl: result.receipt_image_url,
                });
                setResult(null);
                onClose();
              }}
              className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              Lanjut ke Form Transaksi
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
