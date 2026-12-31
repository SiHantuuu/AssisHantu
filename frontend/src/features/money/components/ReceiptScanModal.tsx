import { useState, type ChangeEvent } from 'react';
import { Camera, FileSpreadsheet, ImagePlus, Loader2, Plus, Receipt, Trash2, Users } from 'lucide-react';
import { CurrencyInput } from '@/components/FormControls';
import { Modal } from '@/components/Modal';
import {
  encodeDigitalReceiptNote,
  type DigitalReceiptData,
  type DigitalReceiptItem,
} from '@/features/money/digitalReceipt';
import { useScanReceipt, type ReceiptScanResult } from '@/features/money/hooks/useMoneyAdvanced';
import { formatIDR } from '@/lib/formatters';

export interface ScannedReceiptTransfer {
  note: string;
  amount: string;
  date?: string;
  categoryHint?: string | null;
  receiptUrl: string | null;
  digitalReceipt: DigitalReceiptData;
}

export interface SplitBillPrefillData {
  title: string;
  billDate: string;
  taxFee: string;
  items: Array<{ item_name: string; price: string; assigned_to: string }>;
}

interface EditableItem {
  id: string;
  name: string;
  qty: string;
  price: string;
}

interface ReceiptScanModalProps {
  open: boolean;
  onClose: () => void;
  onProceedToTransaction: (data: ScannedReceiptTransfer) => void;
  onProceedToSplitBill?: (data: SplitBillPrefillData) => void;
}

async function normalizeImageForUpload(file: File): Promise<File> {
  // Resize/re-encode large camera photos or unusual mobile MIME types into crisp JPEG
  if (typeof window === 'undefined' || !file.type.startsWith('image/')) {
    return file;
  }
  const needsConvert =
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size > 2.5 * 1024 * 1024;
  if (!needsConvert) return file;

  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.88),
    );
    if (!blob) return file;
    return new File([blob], 'receipt.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

export function ReceiptScanModal({
  open,
  onClose,
  onProceedToTransaction,
  onProceedToSplitBill,
}: ReceiptScanModalProps) {
  const scan = useScanReceipt();
  const [result, setResult] = useState<ReceiptScanResult | null>(null);
  const [manualMode, setManualMode] = useState(false);
  const [scanError, setScanError] = useState('');

  const [merchant, setMerchant] = useState('');
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().slice(0, 10));
  const [categoryHint, setCategoryHint] = useState<string>('');
  const [items, setItems] = useState<EditableItem[]>([]);
  const [taxFee, setTaxFee] = useState('0');
  const [discount, setDiscount] = useState('0');
  const [totalOverride, setTotalOverride] = useState('');
  const [autoTotal, setAutoTotal] = useState(true);

  const resetAll = () => {
    setResult(null);
    setManualMode(false);
    setScanError('');
    setMerchant('');
    setReceiptDate(new Date().toISOString().slice(0, 10));
    setCategoryHint('');
    setItems([]);
    setTaxFee('0');
    setDiscount('0');
    setTotalOverride('');
    setAutoTotal(true);
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    e.target.value = '';
    if (!rawFile) return;
    setScanError('');
    try {
      const file = await normalizeImageForUpload(rawFile);
      const res = await scan.mutateAsync(file);
      setResult(res);
      setManualMode(true);
      setMerchant(res.merchant || '');
      if (res.date && /^\d{4}-\d{2}-\d{2}$/.test(res.date)) {
        setReceiptDate(res.date);
      } else {
        setReceiptDate(new Date().toISOString().slice(0, 10));
      }
      setCategoryHint(res.category_hint || '');

      const mappedItems: EditableItem[] =
        res.items && res.items.length > 0
          ? res.items.map((it, idx) => ({
              id: `it-${idx}-${Date.now()}`,
              name: it.name,
              qty: String(Math.max(1, Number(it.qty) || 1)),
              price: String(Math.max(0, Math.round(Number(it.price) || 0))),
            }))
          : [
              {
                id: `it-0-${Date.now()}`,
                name: res.merchant ? `Belanja ${res.merchant}` : '',
                qty: '1',
                price: Number(res.total) > 0 ? String(Math.round(Number(res.total))) : '',
              },
            ];

      setItems(mappedItems);
      const parsedTax = Math.max(0, Math.round(Number(res.tax_and_fee) || 0));
      const parsedDisc = Math.max(0, Math.round(Number(res.discount) || 0));
      setTaxFee(String(parsedTax));
      setDiscount(String(parsedDisc));

      const calcSum =
        mappedItems.reduce((acc, it) => acc + (Number(it.price) || 0), 0) + parsedTax - parsedDisc;
      const scannedTotal = Math.max(0, Math.round(Number(res.total) || 0));
      if (scannedTotal > 0 && Math.abs(scannedTotal - calcSum) > 0) {
        setTotalOverride(String(scannedTotal));
        setAutoTotal(false);
      } else {
        setTotalOverride(String(Math.max(0, calcSum)));
        setAutoTotal(true);
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Gagal memproses gambar struk.');
    }
  };

  const startManualReceipt = () => {
    setManualMode(true);
    setResult(null);
    if (items.length === 0) {
      setItems([{ id: `it-${Date.now()}`, name: '', qty: '1', price: '' }]);
    }
  };

  const subtotal = items.reduce((acc, it) => acc + (Number(it.price) || 0), 0);
  const computedTotal = Math.max(0, subtotal + (Number(taxFee) || 0) - (Number(discount) || 0));
  const finalTotal = autoTotal ? computedTotal : Number(totalOverride) || computedTotal;

  const validDigitalItems: DigitalReceiptItem[] = items
    .filter((it) => it.name.trim() || Number(it.price) > 0)
    .map((it, idx) => ({
      name: it.name.trim() || `Barang ${idx + 1}`,
      qty: Math.max(1, Number(it.qty) || 1),
      price: Math.max(0, Number(it.price) || 0),
    }));

  const buildDigitalReceipt = (): DigitalReceiptData => ({
    merchant: merchant.trim() || 'Struk Belanja',
    date: receiptDate,
    items:
      validDigitalItems.length > 0
        ? validDigitalItems
        : [{ name: merchant.trim() || 'Total Struk', qty: 1, price: finalTotal }],
    subtotal: subtotal > 0 ? subtotal : finalTotal,
    tax: Number(taxFee) || 0,
    discount: Number(discount) || 0,
    total: finalTotal,
    paymentMethod: result?.payment_method || undefined,
  });

  const handleImportTransaction = () => {
    const dr = buildDigitalReceipt();
    const itemCount = dr.items.reduce((acc, it) => acc + it.qty, 0);
    const summaryTitle = `${dr.merchant} (${itemCount} barang)`;
    const encodedNote = encodeDigitalReceiptNote(summaryTitle, dr);
    onProceedToTransaction({
      note: encodedNote,
      amount: String(finalTotal),
      date: receiptDate,
      categoryHint: categoryHint || null,
      receiptUrl: result?.receipt_image_url ?? null,
      digitalReceipt: dr,
    });
    handleClose();
  };

  const handleImportSplitBill = () => {
    if (!onProceedToSplitBill) return;
    const dr = buildDigitalReceipt();
    const netAdjust = Math.max(0, (Number(taxFee) || 0) - (Number(discount) || 0));
    onProceedToSplitBill({
      title: dr.merchant,
      billDate: receiptDate,
      taxFee: String(netAdjust),
      items: dr.items.map((it) => ({
        item_name: it.qty > 1 ? `${it.name} (${it.qty}x)` : it.name,
        price: String(it.price),
        assigned_to: 'Me',
      })),
    });
    handleClose();
  };

  return (
    <Modal open={open} onClose={handleClose} title="Import & Scan Struk Digital" maxWidthClass="md:max-w-xl">
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="flex items-center justify-center gap-2.5 rounded-xl border-2 border-dashed border-[#D4D4D0] dark:border-[#404040] bg-[#F7F7F5] dark:bg-[#191919] px-4 py-4 text-center cursor-pointer hover:border-[#2563EB] dark:hover:border-[#60A5FA] transition-colors">
            <Camera className="h-5 w-5 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
            <div className="text-left">
              <p className="text-xs font-semibold">
                {scan.isPending ? 'AI sedang memahami struk...' : 'Foto Struk Kamera'}
              </p>
              <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Ambil foto langsung</p>
            </div>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              disabled={scan.isPending}
              className="hidden"
              onChange={(e) => void handleFileChange(e)}
            />
          </label>

          <label className="flex items-center justify-center gap-2.5 rounded-xl border-2 border-dashed border-[#D4D4D0] dark:border-[#404040] bg-[#F7F7F5] dark:bg-[#191919] px-4 py-4 text-center cursor-pointer hover:border-[#2563EB] dark:hover:border-[#60A5FA] transition-colors">
            <ImagePlus className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div className="text-left">
              <p className="text-xs font-semibold">
                {scan.isPending ? 'Memproses gambar...' : 'Upload Gambar Struk'}
              </p>
              <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Pilih dari galeri / file</p>
            </div>
            <input
              type="file"
              accept="image/*"
              disabled={scan.isPending}
              className="hidden"
              onChange={(e) => void handleFileChange(e)}
            />
          </label>
        </div>

        {!manualMode && !scan.isPending && (
          <button
            type="button"
            onClick={startManualReceipt}
            className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Atau Tulis Struk Digital Manual per Barang
          </button>
        )}

        {scan.isPending && (
          <div className="rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.06] p-4 flex items-center gap-3">
            <Loader2 className="h-5 w-5 text-[#2563EB] dark:text-[#60A5FA] animate-spin shrink-0" aria-hidden="true" />
            <div className="text-xs space-y-0.5">
              <p className="font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                AI sedang membaca &amp; menyusun daftar barang...
              </p>
              <p className="text-[#5C5C57] dark:text-[#9B9B97]">
                Mengekstrak nama toko, rincian tiap item, pajak, diskon, dan total belanja.
              </p>
            </div>
          </div>
        )}

        {scanError && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-600 dark:text-rose-400">
            {scanError}
          </div>
        )}

        {manualMode && (
          <div className="rounded-2xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-4 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-dashed border-[#D4D4D0] dark:border-[#404040] pb-3">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />
                <span className="text-xs font-bold uppercase tracking-wider">Struk Digital</span>
              </div>
              {result?.engine_used && (
                <span className="rounded-md bg-[#2563EB]/10 px-2 py-0.5 text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                  {result.engine_used}
                </span>
              )}
            </div>

            {result?.ocr_status === 'failed' && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-700 dark:text-amber-400">
                {result.message || 'OCR gagal membaca struk otomatis, silakan lengkapi rincian di bawah.'}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                  Nama Toko / Tempat
                </label>
                <input
                  type="text"
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  placeholder="Indomaret, Kopi Kenangan, dll."
                  className="w-full min-h-[40px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-3 py-2 text-sm font-medium focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                  Tanggal Struk
                </label>
                <input
                  type="date"
                  value={receiptDate}
                  onChange={(e) => setReceiptDate(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">
                  Daftar Barang ({items.length} baris)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setItems((prev) => [
                      ...prev,
                      { id: `it-${Date.now()}-${prev.length}`, name: '', qty: '1', price: '' },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Barang
                </button>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] p-2.5 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-[#5C5C57] dark:text-[#9B9B97] w-5">
                        #{idx + 1}
                      </span>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((row) =>
                              row.id === item.id ? { ...row, name: e.target.value } : row,
                            ),
                          )
                        }
                        placeholder="Nama barang / menu"
                        className="flex-1 min-h-[36px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#F7F7F5] dark:bg-[#191919] px-2.5 py-1.5 text-xs font-medium focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                      />
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) => prev.filter((row) => row.id !== item.id))
                          }
                          aria-label="Hapus barang"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 pl-7">
                      <div>
                        <label className="block text-[11px] text-[#5C5C57] dark:text-[#9B9B97] mb-0.5">
                          Qty
                        </label>
                        <input
                          type="number"
                          min="1"
                          inputMode="numeric"
                          value={item.qty}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((row) =>
                                row.id === item.id ? { ...row, qty: e.target.value } : row,
                              ),
                            )
                          }
                          className="w-full min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-2.5 py-1.5 text-xs font-semibold tabular-nums"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[11px] text-[#5C5C57] dark:text-[#9B9B97] mb-0.5">
                          Subtotal Barang
                        </label>
                        <CurrencyInput
                          size="sm"
                          allowZero
                          value={item.price}
                          onValueChange={(val) =>
                            setItems((prev) =>
                              prev.map((row) => (row.id === item.id ? { ...row, price: val } : row)),
                            )
                          }
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-dashed border-[#D4D4D0] dark:border-[#404040] pt-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#5C5C57] dark:text-[#9B9B97]">Subtotal Barang</span>
                <span className="font-semibold tabular-nums">{formatIDR(subtotal)}</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                    Pajak / Layanan (+)
                  </label>
                  <CurrencyInput size="sm" allowZero value={taxFee} onValueChange={setTaxFee} />
                </div>
                <div>
                  <label className="block text-[11px] text-[#5C5C57] dark:text-[#9B9B97] mb-1">
                    Diskon / Voucher (-)
                  </label>
                  <CurrencyInput size="sm" allowZero value={discount} onValueChange={setDiscount} />
                </div>
              </div>

              <div className="pt-1">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold">Total Akhir Struk</label>
                  {!autoTotal && computedTotal > 0 && computedTotal !== finalTotal && (
                    <button
                      type="button"
                      onClick={() => {
                        setAutoTotal(true);
                        setTotalOverride(String(computedTotal));
                      }}
                      className="text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                    >
                      Ikuti hasil hitung ({formatIDR(computedTotal)})
                    </button>
                  )}
                </div>
                <CurrencyInput
                  size="md"
                  value={String(finalTotal || '')}
                  onValueChange={(val) => {
                    setAutoTotal(false);
                    setTotalOverride(val);
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={finalTotal <= 0}
                onClick={handleImportTransaction}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
              >
                <Receipt className="h-4 w-4" />
                Simpan Struk ke Transaksi
              </button>
              {onProceedToSplitBill && (
                <button
                  type="button"
                  disabled={finalTotal <= 0}
                  onClick={handleImportSplitBill}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#2563EB]/40 dark:border-[#60A5FA]/40 bg-[#2563EB]/10 hover:bg-[#2563EB]/15 px-4 py-2.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] disabled:opacity-50 transition-colors"
                >
                  <Users className="h-4 w-4" />
                  Bagi ke Split Bill
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
