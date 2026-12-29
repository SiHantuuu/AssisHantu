export interface ParsedQuickTx {
  type: 'income' | 'expense';
  amount: string;
  note: string;
  date: string;
  walletId: string | null;
  categoryId: string | null;
}

const INCOME_KEYWORDS = /\b(gaji|bonus|thr|dividen|freelance|komisi|masuk|terima|jual|refund|cashback|piutang)\b/i;

function parseShorthandAmount(raw: string): number | null {
  const clean = raw.toLowerCase().replace(/\s+/g, '').replace(/^rp\.?/, '');
  const jtMatch = clean.match(/^(\d+(?:[.,]\d+)?)\s*(?:jt|juta)$/);
  if (jtMatch) {
    return Math.round(Number(jtMatch[1].replace(',', '.')) * 1_000_000);
  }
  const rbMatch = clean.match(/^(\d+(?:[.,]\d+)?)\s*(?:rb|ribu|k)$/);
  if (rbMatch) {
    return Math.round(Number(rbMatch[1].replace(',', '.')) * 1_000);
  }
  const plain = clean.replace(/[.,]/g, '');
  if (/^\d{3,12}$/.test(plain)) {
    return Number(plain);
  }
  return null;
}

export function parseQuickTransactionText(
  input: string,
  wallets: Array<{ id: number; name: string }>,
  categories: Array<{ id: number; name: string; type: 'income' | 'expense' }>,
): ParsedQuickTx | null {
  const raw = input.trim();
  if (!raw) return null;

  const tokens = raw.split(/\s+/);
  let foundAmount: number | null = null;
  let amountIdx = -1;
  for (let i = 0; i < tokens.length; i++) {
    const val = parseShorthandAmount(tokens[i]);
    if (val !== null && val > 0) {
      foundAmount = val;
      amountIdx = i;
      break;
    }
  }
  if (!foundAmount) return null;

  const isIncome = INCOME_KEYWORDS.test(raw);
  const type: 'income' | 'expense' = isIncome ? 'income' : 'expense';

  const today = new Date();
  let dateStr = today.toISOString().slice(0, 10);
  let consumedDateIdx = -1;
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].toLowerCase() === 'kemarin') {
      const y = new Date(today);
      y.setDate(today.getDate() - 1);
      dateStr = y.toISOString().slice(0, 10);
      consumedDateIdx = i;
      break;
    }
  }

  let matchedWalletId: string | null = null;
  let consumedWalletIdx = -1;
  for (let i = 0; i < tokens.length; i++) {
    if (i === amountIdx) continue;
    const tok = tokens[i].toLowerCase();
    const w = wallets.find(
      (item) =>
        item.name.toLowerCase() === tok ||
        (tok.length >= 3 && item.name.toLowerCase().includes(tok)),
    );
    if (w) {
      matchedWalletId = String(w.id);
      consumedWalletIdx = i;
      break;
    }
  }

  const lowerRaw = raw.toLowerCase();
  let matchedCatId: string | null = null;
  const typedCats = categories.filter((c) => c.type === type);
  for (const cat of typedCats) {
    const words = cat.name
      .toLowerCase()
      .split(/[\s&/]+/)
      .filter((w) => w.length >= 3);
    if (words.some((w) => lowerRaw.includes(w))) {
      matchedCatId = String(cat.id);
      break;
    }
  }
  if (!matchedCatId && type === 'expense') {
    const foodHint = /\b(kopi|makan|nasi|mie|bakso|ayam|teh|snack|lunch|dinner|sarapan|resto|cafe|jajan)\b/i;
    const transHint = /\b(bensin|ojol|gojek|grab|parkir|tol|kereta|mrt|bus|transport)\b/i;
    const billHint = /\b(listrik|air|wifi|internet|pulsa|kuota|token|tagihan|kos|sewa)\b/i;
    const pick = (kw: string) =>
      typedCats.find((c) => c.name.toLowerCase().includes(kw))?.id ?? null;
    if (foodHint.test(lowerRaw)) matchedCatId = pick('makan') ? String(pick('makan')) : null;
    else if (transHint.test(lowerRaw)) matchedCatId = pick('transport') ? String(pick('transport')) : null;
    else if (billHint.test(lowerRaw)) matchedCatId = pick('tagihan') ? String(pick('tagihan')) : null;
  }

  const noteParts = tokens.filter(
    (_, idx) => idx !== amountIdx && idx !== consumedWalletIdx && idx !== consumedDateIdx,
  );
  const note = noteParts.join(' ').trim() || raw;

  return {
    type,
    amount: String(foundAmount),
    note: note.charAt(0).toUpperCase() + note.slice(1),
    date: dateStr,
    walletId: matchedWalletId,
    categoryId: matchedCatId,
  };
}
