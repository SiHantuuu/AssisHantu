import { useState, type ChangeEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import { apiFetch } from '@/api/client';
import { SelectField } from '@/components/FormControls';

interface WalletOption {
  id: number;
  name: string;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseAmount(raw: string): { value: number; negative: boolean } {
  const cleaned = raw.replace(/[Rp\s]/gi, '');
  const negative = cleaned.startsWith('-') || (cleaned.startsWith('(') && cleaned.endsWith(')'));
  const normalized = cleaned
    .replace(/[^\d.,]/g, '')
    .replace(/\.(?=\d{3}(?:[.,]|$))/g, '')
    .replace(',', '.');
  const num = Number.parseFloat(normalized);
  return { value: Number.isFinite(num) ? Math.abs(num) : 0, negative };
}

export function CsvImportPanel() {
  const qc = useQueryClient();
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [walletId, setWalletId] = useState<string>('');
  const [dateCol, setDateCol] = useState<string>('0');
  const [amountCol, setAmountCol] = useState<string>('1');
  const [noteCol, setNoteCol] = useState<string>('2');
  const [typeCol, setTypeCol] = useState<string>('');
  const [defaultType, setDefaultType] = useState<'expense' | 'income'>('expense');
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data: walletsData } = useQuery({
    queryKey: ['wallets'],
    queryFn: () => apiFetch<{ items: WalletOption[] }>('/wallets'),
  });
  const wallets = walletsData?.items ?? [];

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    setStatusMsg('');
    setErrorMsg('');
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '').replace(/^\uFEFF/, '');
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);
      if (lines.length < 2) {
        setErrorMsg('File CSV minimal berisi 1 baris header dan 1 baris data.');
        return;
      }
      const hdr = parseCsvLine(lines[0]);
      const dataRows = lines.slice(1, 501).map(parseCsvLine);
      setHeaders(hdr);
      setRows(dataRows);

      const lower = hdr.map((h) => h.toLowerCase());
      const guessDate = lower.findIndex((h) => h.includes('tgl') || h.includes('tanggal') || h.includes('date'));
      const guessAmt = lower.findIndex((h) => h.includes('nominal') || h.includes('jumlah') || h.includes('amount'));
      const guessNote = lower.findIndex((h) => h.includes('catatan') || h.includes('ket') || h.includes('note') || h.includes('desc'));
      const guessType = lower.findIndex((h) => h.includes('tipe') || h.includes('type'));
      if (guessDate >= 0) setDateCol(String(guessDate));
      if (guessAmt >= 0) setAmountCol(String(guessAmt));
      if (guessNote >= 0) setNoteCol(String(guessNote));
      if (guessType >= 0) setTypeCol(String(guessType));
      if (!walletId && wallets[0]) setWalletId(String(wallets[0].id));
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleImport = async () => {
    setErrorMsg('');
    setStatusMsg('');
    const targetWallet = Number(walletId);
    if (!targetWallet) {
      setErrorMsg('Pilih dompet tujuan terlebih dahulu.');
      return;
    }
    const dIdx = Number(dateCol);
    const aIdx = Number(amountCol);
    const nIdx = noteCol === '' ? -1 : Number(noteCol);
    const tIdx = typeCol === '' ? -1 : Number(typeCol);

    const payloadRows = rows
      .map((r) => {
        const parsed = parseAmount(r[aIdx] ?? '');
        if (parsed.value <= 0) return null;
        let txType: 'income' | 'expense' = defaultType;
        if (tIdx >= 0) {
          const tv = (r[tIdx] ?? '').toLowerCase();
          if (tv.includes('in') || tv.includes('kredit') || tv.includes('masuk') || tv.includes('cr')) {
            txType = 'income';
          } else if (tv.includes('out') || tv.includes('debet') || tv.includes('keluar') || tv.includes('db') || tv.includes('exp')) {
            txType = 'expense';
          }
        } else if (parsed.negative) {
          txType = 'expense';
        }
        return {
          transaction_date: r[dIdx] ?? undefined,
          type: txType,
          amount: parsed.value,
          note: nIdx >= 0 ? (r[nIdx] ?? '').slice(0, 500) : 'Impor CSV',
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (payloadRows.length === 0) {
      setErrorMsg('Tidak ada baris dengan nominal valid yang ditemukan.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ imported_count: number }>('/import/transactions', {
        method: 'POST',
        body: JSON.stringify({ wallet_id: targetWallet, rows: payloadRows }),
      });
      setStatusMsg(`Berhasil mengimpor ${res.imported_count} transaksi.`);
      setHeaders([]);
      setRows([]);
      void qc.invalidateQueries({ queryKey: ['transactions'] });
      void qc.invalidateQueries({ queryKey: ['wallets'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengimpor CSV.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pt-3 border-t border-[#E9E9E7] dark:border-[#2F2F2F] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold">Impor Mutasi CSV (Bank / E-Wallet)</p>
          <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
            Unggah file CSV lalu petakan kolom tanggal, nominal, tipe, dan catatan (maks. 500 baris).
          </p>
        </div>
        <label className="min-h-[40px] cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2 text-xs font-semibold hover:border-[#2563EB] transition-colors">
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          Pilih File CSV
          <input type="file" accept=".csv,text/csv" onChange={handleFile} className="hidden" />
        </label>
      </div>

      {headers.length > 0 && (
        <div className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 space-y-3">
          <p className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
            Terdeteksi {rows.length} baris data. Cocokkan kolom berikut:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <label className="space-y-1 text-[11px] font-medium">
              <span>Dompet Tujuan</span>
              <SelectField value={walletId} onChange={(e) => setWalletId(e.target.value)}>
                <option value="">Pilih dompet...</option>
                {wallets.map((w) => (
                  <option key={w.id} value={String(w.id)}>
                    {w.name}
                  </option>
                ))}
              </SelectField>
            </label>
            <label className="space-y-1 text-[11px] font-medium">
              <span>Kolom Tanggal</span>
              <SelectField value={dateCol} onChange={(e) => setDateCol(e.target.value)}>
                {headers.map((h, i) => (
                  <option key={i} value={String(i)}>
                    {h || `Kolom ${i + 1}`}
                  </option>
                ))}
              </SelectField>
            </label>
            <label className="space-y-1 text-[11px] font-medium">
              <span>Kolom Nominal</span>
              <SelectField value={amountCol} onChange={(e) => setAmountCol(e.target.value)}>
                {headers.map((h, i) => (
                  <option key={i} value={String(i)}>
                    {h || `Kolom ${i + 1}`}
                  </option>
                ))}
              </SelectField>
            </label>
            <label className="space-y-1 text-[11px] font-medium">
              <span>Kolom Catatan (opsional)</span>
              <SelectField value={noteCol} onChange={(e) => setNoteCol(e.target.value)}>
                <option value="">Tidak ada</option>
                {headers.map((h, i) => (
                  <option key={i} value={String(i)}>
                    {h || `Kolom ${i + 1}`}
                  </option>
                ))}
              </SelectField>
            </label>
            <label className="space-y-1 text-[11px] font-medium">
              <span>Kolom Tipe (opsional)</span>
              <SelectField value={typeCol} onChange={(e) => setTypeCol(e.target.value)}>
                <option value="">Gunakan default</option>
                {headers.map((h, i) => (
                  <option key={i} value={String(i)}>
                    {h || `Kolom ${i + 1}`}
                  </option>
                ))}
              </SelectField>
            </label>
            <label className="space-y-1 text-[11px] font-medium">
              <span>Tipe Default</span>
              <SelectField
                value={defaultType}
                onChange={(e) => setDefaultType(e.target.value as 'expense' | 'income')}
              >
                <option value="expense">Pengeluaran</option>
                <option value="income">Pemasukan</option>
              </SelectField>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleImport()}
              className="min-h-[40px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Mengimpor...' : `Impor ${rows.length} Baris`}
            </button>
            <button
              type="button"
              onClick={() => {
                setHeaders([]);
                setRows([]);
              }}
              className="min-h-[40px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-3 py-2 text-xs font-medium"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {statusMsg && (
        <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
          {statusMsg}
        </p>
      )}
      {errorMsg && (
        <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
