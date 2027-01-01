const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

const idrPlainFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatIDR(value: number | string | null | undefined): string {
  const num = typeof value === 'string' ? Number(value) : (value ?? 0);
  if (Number.isNaN(num)) return idrFormatter.format(0);
  return idrFormatter.format(num);
}

export function formatCompactIDR(value: number | string | null | undefined): string {
  const num = typeof value === 'string' ? Number(value) : (value ?? 0);
  if (Number.isNaN(num) || num === 0) return 'Rp0';
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp${(abs / 1_000_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp${(abs / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp${(abs / 1_000).toLocaleString('id-ID', { maximumFractionDigits: 0 })}rb`;
  }
  return formatIDR(num);
}

export function sanitizeIDRInput(raw: string, allowZero = false): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const trimmed = digits.replace(/^0+/, '');
  if (!trimmed) return allowZero ? '0' : '';
  return trimmed;
}

export function formatIDRInputDisplay(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const str = String(value);
  // Handle decimal strings from backend like "150000.00"
  const integerPart = str.includes('.') ? str.split('.')[0] : str;
  const digits = integerPart.replace(/\D/g, '');
  if (!digits) return '';
  const num = Number(digits);
  if (Number.isNaN(num)) return '';
  return idrPlainFormatter.format(num);
}

export function formatUSD(value: number | string | null | undefined): string {
  const num = typeof value === 'string' ? Number(value) : (value ?? 0);
  if (Number.isNaN(num)) return usdFormatter.format(0);
  return usdFormatter.format(num);
}

export function formatDateID(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '-';
  const locale =
    typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en-US' : 'id-ID';
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatDateTimeID(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '-';
  const locale =
    typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en-US' : 'id-ID';
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function currentMonthYear(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}
