export interface DigitalReceiptItem {
  name: string;
  qty: number;
  price: number;
}

export interface DigitalReceiptData {
  merchant: string;
  date: string;
  items: DigitalReceiptItem[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paymentMethod?: string;
}

const RECEIPT_MARKER = '\n<!--STRUK_DIGITAL:';
const RECEIPT_END = '-->';

export function encodeDigitalReceiptNote(summaryText: string, receipt: DigitalReceiptData): string {
  const cleanSummary = summaryText.trim() || receipt.merchant || 'Struk Belanja';
  const payload = JSON.stringify({
    merchant: receipt.merchant,
    date: receipt.date,
    items: receipt.items.map((it) => ({
      name: it.name,
      qty: Math.max(1, Number(it.qty) || 1),
      price: Math.max(0, Number(it.price) || 0),
    })),
    subtotal: Math.max(0, Number(receipt.subtotal) || 0),
    tax: Math.max(0, Number(receipt.tax) || 0),
    discount: Math.max(0, Number(receipt.discount) || 0),
    total: Math.max(0, Number(receipt.total) || 0),
    paymentMethod: receipt.paymentMethod || undefined,
  });
  return `${cleanSummary}${RECEIPT_MARKER}${payload}${RECEIPT_END}`;
}

export function parseDigitalReceiptNote(rawNote: string | null | undefined): {
  displayNote: string;
  receipt: DigitalReceiptData | null;
} {
  if (!rawNote) return { displayNote: '', receipt: null };
  const idx = rawNote.indexOf(RECEIPT_MARKER);
  if (idx === -1) {
    return { displayNote: rawNote, receipt: null };
  }
  const displayNote = rawNote.slice(0, idx).trim();
  const jsonStart = idx + RECEIPT_MARKER.length;
  const endIdx = rawNote.indexOf(RECEIPT_END, jsonStart);
  const rawJson = endIdx !== -1 ? rawNote.slice(jsonStart, endIdx) : rawNote.slice(jsonStart);
  try {
    const parsed = JSON.parse(rawJson) as Partial<DigitalReceiptData>;
    if (!parsed || !Array.isArray(parsed.items)) {
      return { displayNote, receipt: null };
    }
    return {
      displayNote,
      receipt: {
        merchant: String(parsed.merchant ?? displayNote),
        date: String(parsed.date ?? ''),
        items: parsed.items.map((it) => ({
          name: String(it.name ?? ''),
          qty: Math.max(1, Number(it.qty) || 1),
          price: Math.max(0, Number(it.price) || 0),
        })),
        subtotal: Number(parsed.subtotal) || 0,
        tax: Number(parsed.tax) || 0,
        discount: Number(parsed.discount) || 0,
        total: Number(parsed.total) || 0,
        paymentMethod: parsed.paymentMethod ? String(parsed.paymentMethod) : undefined,
      },
    };
  } catch {
    return { displayNote, receipt: null };
  }
}
