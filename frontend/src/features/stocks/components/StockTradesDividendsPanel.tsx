import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, DollarSign, Plus, TrendingUp } from 'lucide-react';
import { apiFetch } from '@/api/client';
import { CurrencyInput, SelectField } from '@/components/FormControls';
import { Modal } from '@/components/Modal';
import { PrivacyBlur } from '@/components/PrivacyBlur';
import { useWallets } from '@/features/money/hooks/useMoneyCore';
import { formatDateID, formatIDR } from '@/lib/formatters';

interface StockTradeItem {
  id: number;
  symbol: string;
  side: 'buy' | 'sell';
  shares: string;
  price: string;
  fee: string;
  realized_pl_idr: string;
  trade_date: string;
  note: string | null;
}

interface StockDividendItem {
  id: number;
  symbol: string;
  amount_idr: string;
  ex_date: string | null;
  pay_date: string;
  wallet_id: number | null;
  note: string | null;
}

export function StockTradesDividendsPanel() {
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [tradeModalOpen, setTradeModalOpen] = useState(false);
  const [divModalOpen, setDivModalOpen] = useState(false);

  const [symbol, setSymbol] = useState('BBCA.JK');
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [shares, setShares] = useState('100');
  const [price, setPrice] = useState('');
  const [fee, setFee] = useState('0');
  const [tradeDate, setTradeDate] = useState(new Date().toISOString().slice(0, 10));

  const [divSymbol, setDivSymbol] = useState('BBCA.JK');
  const [divAmount, setDivAmount] = useState('');
  const [divPayDate, setDivPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [divWalletId, setDivWalletId] = useState('');

  const { data: tradesData } = useQuery({
    queryKey: ['stock-trades'],
    queryFn: () =>
      apiFetch<{ total_realized_pl_idr: string; items: StockTradeItem[] }>('/stocks/trades'),
  });
  const { data: divData } = useQuery({
    queryKey: ['stock-dividends'],
    queryFn: () =>
      apiFetch<{ total_dividend_idr: string; items: StockDividendItem[] }>('/stocks/dividends'),
  });
  const { data: walletsData } = useWallets();
  const wallets = walletsData?.items ?? [];

  const createTrade = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch('/stocks/trades', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['stock-trades'] });
      void qc.invalidateQueries({ queryKey: ['stocks-watchlist'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      setTradeModalOpen(false);
      setPrice('');
    },
  });

  const createDiv = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch('/stocks/dividends', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['stock-dividends'] });
      void qc.invalidateQueries({ queryKey: ['wallets'] });
      void qc.invalidateQueries({ queryKey: ['transactions'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      setDivModalOpen(false);
      setDivAmount('');
    },
  });

  const handleTradeSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!symbol.trim() || Number(shares) <= 0) return;
    createTrade.mutate({
      symbol: symbol.trim().toUpperCase(),
      side,
      shares: Number(shares),
      price: Number(price) || 0,
      fee: Number(fee) || 0,
      trade_date: tradeDate,
    });
  };

  const handleDivSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!divSymbol.trim() || Number(divAmount) <= 0) return;
    createDiv.mutate({
      symbol: divSymbol.trim().toUpperCase(),
      amount_idr: Number(divAmount),
      pay_date: divPayDate,
      wallet_id: divWalletId ? Number(divWalletId) : null,
    });
  };

  const realizedTotal = Number(tradesData?.total_realized_pl_idr ?? 0);
  const divTotal = Number(divData?.total_dividend_idr ?? 0);

  return (
    <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] overflow-hidden">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full min-h-[50px] px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#F7F7F5] dark:hover:bg-[#262626] transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <TrendingUp className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
          <span className="text-sm font-semibold">Riwayat Beli/Jual &amp; Dividen</span>
        </div>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97] transition-transform ${
            expanded ? 'rotate-180' : ''
          }`}
        />
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-3 border-t border-[#E9E9E7] dark:border-[#2F2F2F] space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-lg bg-[#F7F7F5] dark:bg-[#191919] p-3">
              <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Total Realized P/L</p>
              <p
                className={`text-base font-bold tabular-nums ${
                  realizedTotal >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                <PrivacyBlur>
                  {realizedTotal >= 0 ? '+' : ''}
                  {formatIDR(realizedTotal)}
                </PrivacyBlur>
              </p>
            </div>
            <div className="rounded-lg bg-[#F7F7F5] dark:bg-[#191919] p-3">
              <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">Total Dividen Diterima</p>
              <p className="text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                <PrivacyBlur>+{formatIDR(divTotal)}</PrivacyBlur>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTradeModalOpen(true)}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Catat Beli / Jual
            </button>
            <button
              type="button"
              onClick={() => setDivModalOpen(true)}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <DollarSign className="h-3.5 w-3.5" aria-hidden="true" />
              Catat Dividen
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="space-y-1.5">
              <p className="font-semibold text-[#5C5C57] dark:text-[#9B9B97]">Transaksi Terakhir</p>
              {(tradesData?.items ?? []).length === 0 ? (
                <p className="text-[#5C5C57] dark:text-[#9B9B97]">Belum ada riwayat beli/jual.</p>
              ) : (
                (tradesData?.items ?? []).slice(0, 5).map((t) => (
                  <div
                    key={t.id}
                    className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] px-3 py-2 flex items-center justify-between"
                  >
                    <div>
                      <span className="font-semibold">{t.symbol}</span>{' '}
                      <span className={t.side === 'buy' ? 'text-[#2563EB]' : 'text-amber-700 dark:text-amber-400'}>
                        ({t.side === 'buy' ? 'BELI' : 'JUAL'} {Number(t.shares)} lbr)
                      </span>
                      <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                        {formatDateID(t.trade_date)} @ {formatIDR(t.price)}
                      </p>
                    </div>
                    {t.side === 'sell' && (
                      <span className="font-semibold tabular-nums">
                        <PrivacyBlur>{formatIDR(t.realized_pl_idr)}</PrivacyBlur>
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
            <div className="space-y-1.5">
              <p className="font-semibold text-[#5C5C57] dark:text-[#9B9B97]">Dividen Terakhir</p>
              {(divData?.items ?? []).length === 0 ? (
                <p className="text-[#5C5C57] dark:text-[#9B9B97]">Belum ada dividen tercatat.</p>
              ) : (
                (divData?.items ?? []).slice(0, 5).map((d) => (
                  <div
                    key={d.id}
                    className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] px-3 py-2 flex items-center justify-between"
                  >
                    <div>
                      <span className="font-semibold">{d.symbol}</span>
                      <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                        Bayar {formatDateID(d.pay_date)}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      <PrivacyBlur>+{formatIDR(d.amount_idr)}</PrivacyBlur>
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <Modal open={tradeModalOpen} onClose={() => setTradeModalOpen(false)} title="Catat Transaksi Saham">
        <form onSubmit={handleTradeSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {(['buy', 'sell'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSide(s)}
                className={`min-h-[40px] rounded-lg text-xs font-semibold ${
                  side === s ? 'bg-[#2563EB] text-white' : 'border border-[#D4D4D0] dark:border-[#404040]'
                }`}
              >
                {s === 'buy' ? 'Beli' : 'Jual'}
              </button>
            ))}
          </div>
          <input
            type="text"
            required
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            placeholder="BBCA.JK"
            className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              required
              min="1"
              value={shares}
              onChange={(e) => setShares(e.target.value)}
              placeholder="Jumlah lembar (1 lot = 100)"
              className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm tabular-nums"
            />
            <CurrencyInput required value={price} onValueChange={setPrice} placeholder="Harga / lembar" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <CurrencyInput allowZero value={fee} onValueChange={setFee} placeholder="Fee broker" />
            <input
              type="date"
              required
              value={tradeDate}
              onChange={(e) => setTradeDate(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={createTrade.isPending}
            className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {createTrade.isPending ? 'Menyimpan...' : 'Simpan Transaksi Saham'}
          </button>
        </form>
      </Modal>

      <Modal open={divModalOpen} onClose={() => setDivModalOpen(false)} title="Catat Dividen Saham">
        <form onSubmit={handleDivSubmit} className="space-y-3">
          <input
            type="text"
            required
            value={divSymbol}
            onChange={(e) => setDivSymbol(e.target.value.toUpperCase())}
            placeholder="BBCA.JK"
            className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
          />
          <CurrencyInput required value={divAmount} onValueChange={setDivAmount} placeholder="Nominal dividen bersih" />
          <input
            type="date"
            required
            value={divPayDate}
            onChange={(e) => setDivPayDate(e.target.value)}
            className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
          />
          <SelectField value={divWalletId} onChange={(e) => setDivWalletId(e.target.value)}>
            <option value="">Jangan catat ke dompet</option>
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>
                Masuk ke {w.name}
              </option>
            ))}
          </SelectField>
          <button
            type="submit"
            disabled={createDiv.isPending}
            className="w-full min-h-[44px] rounded-xl bg-emerald-700 hover:bg-emerald-800 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {createDiv.isPending ? 'Menyimpan...' : 'Simpan Dividen'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
