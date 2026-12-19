export interface ParsedAmountLine {
  label: string;
  value: number;
  checked?: boolean;
}

export interface AutoSumSummary {
  total: number;
  checkedTotal: number;
  uncheckedTotal: number;
  hasChecklist: boolean;
  entries: ParsedAmountLine[];
}

export interface MarkdownTableBlock {
  startLine: number;
  endLine: number;
  headers: string[];
  rows: string[][];
}

export type NoteSegment =
  | { kind: 'table'; tableIndex: number; block: MarkdownTableBlock }
  | { kind: 'text'; startLine: number; endLine: number; lines: string[] };

/**
 * Parse a single Indonesian number/currency token like:
 * "25000", "25.000", "Rp 1.500.000", "25rb", "25k", "1,5jt", "2.5jt"
 */
export function parseSmartNumberToken(raw: string): number | null {
  let s = raw.trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/^rp\.?\s*/i, '').trim();
  if (!s) return null;

  let multiplier = 1;
  if (/(juta|jt)\b/.test(s)) {
    multiplier = 1_000_000;
    s = s.replace(/(juta|jt)\b/g, '').trim();
  } else if (/(ribu|rb|k)\b/.test(s)) {
    multiplier = 1_000;
    s = s.replace(/(ribu|rb|k)\b/g, '').trim();
  }

  const sign = s.startsWith('-') ? -1 : 1;
  s = s.replace(/^[+-]\s*/, '');

  if (multiplier > 1) {
    // e.g. "1,5" or "1.5" -> 1.5 * multiplier
    const normalized = s.replace(',', '.');
    const val = Number(normalized);
    return Number.isFinite(val) ? Math.round(sign * val * multiplier) : null;
  }

  // Strip trailing ",00"
  s = s.replace(/,00$/, '');

  // Indonesian thousand separator pattern: "1.500.000" or "25.000"
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    const val = Number(s.replace(/\./g, ''));
    return Number.isFinite(val) ? sign * val : null;
  }
  // English thousand separator pattern: "1,500,000"
  if (/^\d{1,3}(,\d{3})+$/.test(s)) {
    const val = Number(s.replace(/,/g, ''));
    return Number.isFinite(val) ? sign * val : null;
  }
  // Plain integer / decimal
  const normalized = s.replace(',', '.');
  if (/^\d+(\.\d+)?$/.test(normalized)) {
    const val = Number(normalized);
    return Number.isFinite(val) ? sign * val : null;
  }
  return null;
}

/**
 * Safely evaluate a simple arithmetic expression (+, -, *, /) supporting Indonesian tokens
 * e.g. "25.000 + 15rb * 2 - 5000" -> 50000
 */
export function evaluateInlineMath(expr: string): number | null {
  const cleaned = expr.trim().replace(/^=/, '').replace(/=$/, '').trim();
  if (!cleaned) return null;
  // Must contain at least one operator (+, -, *, x, /) or start with =
  if (!/[+*xX/-]/.test(cleaned)) {
    return parseSmartNumberToken(cleaned);
  }

  // Tokenize numbers (with optional rb/jt/k and dots) and operators (+ - * / x)
  const tokenRegex =
    /(?:rp\.?\s*)?\d+(?:[.,]\d+)*(?:\s*(?:jt|juta|rb|ribu|k))?|[+\-*/xX()]/gi;
  const rawTokens = cleaned.match(tokenRegex);
  if (!rawTokens || rawTokens.length === 0) return null;

  // Verify no stray characters exist outside recognized tokens & whitespace
  const reconstructed = rawTokens.join('');
  const strippedInput = cleaned.replace(/\s+/g, '');
  if (reconstructed.replace(/\s+/g, '').toLowerCase() !== strippedInput.toLowerCase()) {
    return null;
  }

  // Convert tokens into a safe RPN / recursive-descent arithmetic evaluator (NO eval!)
  type MathTok = { type: 'num'; val: number } | { type: 'op'; op: string };
  const tokens: MathTok[] = [];
  for (const rt of rawTokens) {
    if (/^[+\-*/xX()]$/.test(rt)) {
      const op = rt.toLowerCase() === 'x' ? '*' : rt;
      tokens.push({ type: 'op', op });
    } else {
      const num = parseSmartNumberToken(rt);
      if (num === null) return null;
      tokens.push({ type: 'num', val: num });
    }
  }

  let pos = 0;
  function parseExpr(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    while (pos < tokens.length) {
      const t = tokens[pos];
      if (t.type === 'op' && (t.op === '+' || t.op === '-')) {
        pos += 1;
        const right = parseTerm();
        if (right === null) return null;
        left = t.op === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parseFactor();
    if (left === null) return null;
    while (pos < tokens.length) {
      const t = tokens[pos];
      if (t.type === 'op' && (t.op === '*' || t.op === '/')) {
        pos += 1;
        const right = parseFactor();
        if (right === null) return null;
        if (t.op === '/' && right === 0) return null;
        left = t.op === '*' ? left * right : left / right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseFactor(): number | null {
    if (pos >= tokens.length) return null;
    const t = tokens[pos];
    if (t.type === 'op' && (t.op === '+' || t.op === '-')) {
      pos += 1;
      const inner = parseFactor();
      if (inner === null) return null;
      return t.op === '-' ? -inner : inner;
    }
    if (t.type === 'op' && t.op === '(') {
      pos += 1;
      const inner = parseExpr();
      if (inner === null) return null;
      const closing = tokens[pos];
      if (!closing || closing.type !== 'op' || closing.op !== ')') return null;
      pos += 1;
      return inner;
    }
    if (t.type === 'num') {
      pos += 1;
      return t.val;
    }
    return null;
  }

  const res = parseExpr();
  if (res === null || pos !== tokens.length || !Number.isFinite(res)) return null;
  return Math.round(res * 100) / 100;
}

export function evaluateTableCellValue(cellRaw: string): number | null {
  const trimmed = cellRaw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('=')) {
    return evaluateInlineMath(trimmed.slice(1));
  }
  return parseSmartNumberToken(trimmed);
}

function splitMarkdownRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((c) => c.trim());
}

function isTableDividerLine(line: string): boolean {
  const s = line.trim();
  if (!s.includes('|')) return false;
  const cells = splitMarkdownRow(s);
  return cells.length >= 1 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function parseNoteSegments(content: string): {
  segments: NoteSegment[];
  tables: MarkdownTableBlock[];
} {
  const lines = content.split('\n');
  const segments: NoteSegment[] = [];
  const tables: MarkdownTableBlock[] = [];

  let i = 0;
  let textStart = 0;
  let textAcc: string[] = [];

  const flushText = (endIdx: number) => {
    if (textAcc.length > 0) {
      segments.push({
        kind: 'text',
        startLine: textStart,
        endLine: endIdx,
        lines: textAcc,
      });
      textAcc = [];
    }
  };

  while (i < lines.length) {
    const line = lines[i];
    const nextLine = i + 1 < lines.length ? lines[i + 1] : '';
    if (line.includes('|') && isTableDividerLine(nextLine)) {
      flushText(i - 1);
      const headers = splitMarkdownRow(line);
      const colCount = Math.max(1, headers.length);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && lines[j].trim().includes('|')) {
        const rawCells = splitMarkdownRow(lines[j]);
        const normalized = Array.from({ length: colCount }, (_, idx) => rawCells[idx] ?? '');
        rows.push(normalized);
        j += 1;
      }
      const block: MarkdownTableBlock = {
        startLine: i,
        endLine: j - 1,
        headers,
        rows,
      };
      const tableIndex = tables.length;
      tables.push(block);
      segments.push({ kind: 'table', tableIndex, block });
      i = j;
      textStart = i;
      continue;
    }

    if (textAcc.length === 0) {
      textStart = i;
    }
    textAcc.push(line);
    i += 1;
  }

  flushText(lines.length - 1);
  return { segments, tables };
}

export function serializeMarkdownTable(headers: string[], rows: string[][]): string {
  const colCount = Math.max(1, headers.length);
  const safeHeaders = headers.map((h, i) => h.trim() || `Kolom ${i + 1}`);
  const headerLine = `| ${safeHeaders.join(' | ')} |`;
  const dividerLine = `| ${safeHeaders.map(() => '---').join(' | ')} |`;
  const rowLines = rows.map((r) => {
    const cells = Array.from({ length: colCount }, (_, idx) => (r[idx] ?? '').replace(/\|/g, '/'));
    return `| ${cells.join(' | ')} |`;
  });
  return [headerLine, dividerLine, ...rowLines].join('\n');
}

export function replaceTableInContent(
  content: string,
  block: MarkdownTableBlock,
  nextHeaders: string[],
  nextRows: string[][],
): string {
  const lines = content.split('\n');
  const tableMd = serializeMarkdownTable(nextHeaders, nextRows).split('\n');
  lines.splice(block.startLine, block.endLine - block.startLine + 1, ...tableMd);
  return lines.join('\n');
}

export function removeTableFromContent(content: string, block: MarkdownTableBlock): string {
  const lines = content.split('\n');
  lines.splice(block.startLine, block.endLine - block.startLine + 1);
  return lines.join('\n');
}

/**
 * Automatically extract & sum numeric values from lists, lines, and tables across the note.
 * Skips lines that are themselves summary lines ("Total: ...", "Jumlah: ...").
 */
export function computeNoteAutoSum(content: string): AutoSumSummary {
  if (!content.trim()) {
    return {
      total: 0,
      checkedTotal: 0,
      uncheckedTotal: 0,
      hasChecklist: false,
      entries: [],
    };
  }

  const { segments } = parseNoteSegments(content);
  const entries: ParsedAmountLine[] = [];
  let hasChecklist = false;

  for (const seg of segments) {
    if (seg.kind === 'table') {
      const { headers, rows } = seg.block;
      // Pick rightmost numeric column (usually Harga / Subtotal / Nominal)
      let targetCol = -1;
      for (let c = headers.length - 1; c >= 0; c -= 1) {
        const numericCount = rows.filter((r) => evaluateTableCellValue(r[c] ?? '') !== null).length;
        if (numericCount > 0 && !/^(no|qty|jumlah\s*barang|#)$/i.test(headers[c].trim())) {
          targetCol = c;
          break;
        }
      }
      if (targetCol !== -1) {
        for (const r of rows) {
          const val = evaluateTableCellValue(r[targetCol] ?? '');
          const labelCell = (r[0] ?? '').trim();
          if (val !== null && !/^(total|subtotal|jumlah)$/i.test(labelCell)) {
            entries.push({
              label: labelCell || headers[targetCol] || 'Baris Tabel',
              value: val,
            });
          }
        }
      }
      continue;
    }

    for (const rawLine of seg.lines) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      // Skip existing total summary lines so we never double-count!
      if (/^(?:[-*]\s*)?(?:total|grand\s*total|subtotal|jumlah\s*total|Σ)\s*[:=]/i.test(trimmed)) {
        continue;
      }

      let body = trimmed;
      let checked: boolean | undefined;

      const checkMatch = body.match(/^[-*]\s*\[([ xX])\]\s+(.*)$/);
      if (checkMatch) {
        hasChecklist = true;
        checked = checkMatch[1].toLowerCase() === 'x';
        body = checkMatch[2].trim();
      } else {
        body = body.replace(/^(?:[-*•]|\d+[.)])\s+/, '').trim();
      }

      // Case 1: line contains "expr = result" -> take result on right side
      const eqParts = body.split('=');
      if (eqParts.length === 2 && eqParts[1].trim()) {
        const rhsVal = parseSmartNumberToken(eqParts[1].trim());
        if (rhsVal !== null) {
          entries.push({
            label: eqParts[0].trim() || 'Hitung',
            value: rhsVal,
            checked,
          });
          continue;
        }
      }

      // Case 2: "Item name 2 x 15.000"
      const qtyMul = body.match(
        /^(.*?)\s+(\d{1,4})\s*[xX@*]\s*((?:rp\.?\s*)?\d[\d.,]*(?:\s*(?:rb|ribu|jt|juta|k))?)$/i,
      );
      if (qtyMul) {
        const qty = Number(qtyMul[2]);
        const unit = parseSmartNumberToken(qtyMul[3]);
        if (unit !== null && qty > 0) {
          entries.push({
            label: `${qtyMul[1].trim() || 'Item'} (${qty}x)`,
            value: qty * unit,
            checked,
          });
          continue;
        }
      }

      // Case 3: Trailing amount on a list/note line e.g. "Beli kopi: Rp 25.000" or "Makan siang 35rb"
      const trailing = body.match(
        /^(.*?)(?:[:\-–]\s*|\s+)([+-]?\s*(?:rp\.?\s*)?\d[\d.,]*(?:\s*(?:rb|ribu|jt|juta|k))?)$/i,
      );
      if (trailing) {
        const label = trailing[1].trim();
        const val = parseSmartNumberToken(trailing[2]);
        // Avoid matching dates/years like "Tahun 2026" unless prefixed by Rp / suffix / dots
        const rawTok = trailing[2].trim();
        const looksLikeBareYear = /^(19|20)\d{2}$/.test(rawTok) && /\b(tahun|thn)\b/i.test(label);
        if (val !== null && !looksLikeBareYear) {
          entries.push({
            label: label || 'Angka',
            value: val,
            checked,
          });
          continue;
        }
      }

      // Case 4: Standalone number or inline math line e.g. "25.000 + 15.000"
      const mathVal = evaluateInlineMath(body);
      if (mathVal !== null) {
        entries.push({
          label: body,
          value: mathVal,
          checked,
        });
      }
    }
  }

  let total = 0;
  let checkedTotal = 0;
  let uncheckedTotal = 0;
  for (const e of entries) {
    total += e.value;
    if (e.checked === true) checkedTotal += e.value;
    if (e.checked === false) uncheckedTotal += e.value;
  }

  return {
    total,
    checkedTotal,
    uncheckedTotal,
    hasChecklist,
    entries,
  };
}
