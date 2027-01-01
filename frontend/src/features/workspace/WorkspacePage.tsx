import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calculator,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  FileText,
  Kanban,
  LayoutList,
  Lightbulb,
  List,
  ListOrdered,
  Pencil,
  Pin,
  Plus,
  Search,
  Square,
  Table as TableIcon,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '@/api/client';
import { SelectField } from '@/components/FormControls';
import { ConfirmModal, Modal } from '@/components/Modal';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import { useT } from '@/lib/i18n';
import { CareerTrackerTab } from '@/features/workspace/components/CareerTrackerTab';
import { JobListingsTab } from '@/features/workspace/components/JobListingsTab';
import { TodoTab } from '@/features/workspace/components/TodoTab';
import {
  computeNoteAutoSum,
  evaluateInlineMath,
  evaluateTableCellValue,
  parseNoteSegments,
  removeTableFromContent,
  replaceTableInContent,
  serializeMarkdownTable,
  type MarkdownTableBlock,
} from '@/features/workspace/smartNoteBlocks';
import { formatIDR } from '@/lib/formatters';
import { useUIStore } from '@/stores/uiStore';

interface NoteItem {
  id: number;
  title: string;
  content: string;
  tags: string[];
  is_pinned: boolean;
  is_archived: boolean;
  updated_at: string;
}

type IdeaStatus = 'backlog' | 'exploring' | 'in_progress' | 'executed' | 'archived';
type IdeaPriority = 'low' | 'medium' | 'high';

interface IdeaItem {
  id: number;
  title: string;
  description: string;
  status: IdeaStatus;
  priority: IdeaPriority;
  tags: string[];
  reference_url: string | null;
}

const IDEA_STATUSES: Array<{ id: IdeaStatus; label: string }> = [
  { id: 'backlog', label: 'Ide Baru' },
  { id: 'exploring', label: 'Sedang Diriset' },
  { id: 'in_progress', label: 'Dikerjakan' },
  { id: 'executed', label: 'Selesai' },
  { id: 'archived', label: 'Arsip' },
];

function InteractiveTableEditor({
  block,
  tableNumber,
  onChangeTable,
  onRemoveTable,
}: {
  block: MarkdownTableBlock;
  tableNumber: number;
  onChangeTable: (headers: string[], rows: string[][]) => void;
  onRemoveTable: () => void;
}) {
  const colSums = useMemo(() => {
    return block.headers.map((header, colIdx) => {
      if (colIdx === 0 && !/\d/.test(header)) {
        const nums = block.rows
          .map((r) => evaluateTableCellValue(r[0] ?? ''))
          .filter((v): v is number => v !== null);
        if (nums.length === 0) return null;
      }
      let sum = 0;
      let count = 0;
      for (const row of block.rows) {
        const val = evaluateTableCellValue(row[colIdx] ?? '');
        if (val !== null) {
          sum += val;
          count += 1;
        }
      }
      return count > 0 ? sum : null;
    });
  }, [block.headers, block.rows]);

  const hasAnyNumericCol = colSums.some((s) => s !== null);

  return (
    <div className="w-full max-w-full rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5C5C57] dark:text-[#9B9B97]">
          <TableIcon className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
          Tabel #{tableNumber}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const emptyRow = Array.from({ length: block.headers.length }, () => '');
              onChangeTable(block.headers, [...block.rows, emptyRow]);
            }}
            className="min-h-[34px] rounded-md border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-2.5 py-1 text-[11px] font-semibold hover:border-[#2563EB]"
          >
            + Baris
          </button>
          <button
            type="button"
            onClick={() => {
              const nextHeaders = [...block.headers, `Kolom ${block.headers.length + 1}`];
              const nextRows = block.rows.map((r) => [...r, '']);
              onChangeTable(nextHeaders, nextRows);
            }}
            className="min-h-[34px] rounded-md border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-2.5 py-1 text-[11px] font-semibold hover:border-[#2563EB]"
          >
            + Kolom
          </button>
          {block.headers.length > 1 && (
            <button
              type="button"
              onClick={() => {
                const nextHeaders = block.headers.slice(0, -1);
                const nextRows = block.rows.map((r) => r.slice(0, -1));
                onChangeTable(nextHeaders, nextRows);
              }}
              className="min-h-[34px] rounded-md border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-2 py-1 text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600"
            >
              - Kolom
            </button>
          )}
          <button
            type="button"
            onClick={onRemoveTable}
            className="min-h-[34px] rounded-md px-2 py-1 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
          >
            Hapus
          </button>
        </div>
      </div>

      <div className="w-full max-w-full overflow-x-auto rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525]">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-[#F7F7F5] dark:bg-[#202020] border-b border-[#E9E9E7] dark:border-[#2F2F2F]">
              {block.headers.map((h, cIdx) => (
                <th key={cIdx} className="p-1.5 min-w-[96px]">
                  <input
                    type="text"
                    value={h}
                    aria-label={`Judul kolom ${cIdx + 1}`}
                    onChange={(e) => {
                      const nextHeaders = block.headers.map((item, idx) =>
                        idx === cIdx ? e.target.value : item,
                      );
                      onChangeTable(nextHeaders, block.rows);
                    }}
                    className="w-full min-h-[36px] rounded px-2 py-1 font-bold bg-transparent focus:bg-white dark:focus:bg-zinc-900 border border-transparent focus:border-[#2563EB]"
                  />
                </th>
              ))}
              <th className="w-9 p-1" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E9E9E7] dark:divide-[#2F2F2F]">
            {block.rows.map((row, rIdx) => (
              <tr key={rIdx}>
                {block.headers.map((_, cIdx) => {
                  const rawCell = row[cIdx] ?? '';
                  const formulaVal = rawCell.trim().startsWith('=')
                    ? evaluateTableCellValue(rawCell)
                    : null;
                  return (
                    <td key={cIdx} className="p-1.5">
                      <input
                        type="text"
                        value={rawCell}
                        placeholder="Isi..."
                        aria-label={`Baris ${rIdx + 1} kolom ${block.headers[cIdx] || cIdx + 1}`}
                        onChange={(e) => {
                          const nextRows = block.rows.map((r, ri) =>
                            ri === rIdx
                              ? r.map((cell, ci) => (ci === cIdx ? e.target.value : cell))
                              : r,
                          );
                          onChangeTable(block.headers, nextRows);
                        }}
                        className="w-full min-h-[36px] rounded px-2 py-1 bg-transparent focus:bg-[#F7F7F5] dark:focus:bg-[#191919] border border-transparent focus:border-[#2563EB] tabular-nums"
                      />
                      {formulaVal !== null && (
                        <span className="block px-2 text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] tabular-nums">
                          = {formulaVal.toLocaleString('id-ID')}
                        </span>
                      )}
                    </td>
                  );
                })}
                <td className="p-1 text-center">
                  {block.rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextRows = block.rows.filter((_, ri) => ri !== rIdx);
                        onChangeTable(block.headers, nextRows);
                      }}
                      aria-label="Hapus baris"
                      className="inline-flex h-8 w-8 items-center justify-center rounded text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          {hasAnyNumericCol && (
            <tfoot>
              <tr className="bg-[#2563EB]/[0.06] border-t border-[#E9E9E7] dark:border-[#2F2F2F] font-bold tabular-nums">
                {colSums.map((sum, cIdx) => (
                  <td key={cIdx} className="px-3.5 py-2.5 whitespace-nowrap">
                    {cIdx === 0 && sum === null ? (
                      <span className="text-[#2563EB] dark:text-[#60A5FA]">Σ Total Otomatis</span>
                    ) : sum !== null ? (
                      <span className="text-[#2563EB] dark:text-[#60A5FA]">
                        {sum >= 1000 ? formatIDR(sum) : sum.toLocaleString('id-ID')}
                      </span>
                    ) : (
                      ''
                    )}
                  </td>
                ))}
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

function NotesTab() {
  const qc = useQueryClient();
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [deleteTarget, setDeleteTarget] = useState<NoteItem | null>(null);
  const [showSumDetails, setShowSumDetails] = useState(false);
  const [rawMode, setRawMode] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const { data: notes, isLoading, isError, refetch } = useQuery({
    queryKey: ['notes', appliedSearch],
    queryFn: () => apiFetch<NoteItem[]>(`/notes?q=${encodeURIComponent(appliedSearch)}`),
    placeholderData: keepPreviousData,
  });

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  const handleResetSearch = () => {
    setSearchInput('');
    setAppliedSearch('');
  };

  const createNote = useMutation({
    mutationFn: (payload: { title: string; content: string }) =>
      apiFetch<NoteItem>('/notes', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: ['notes'] });
      setSelectedId(created.id);
      setDraftTitle(created.title);
      setDraftContent(created.content);
      setSaveState('idle');
    },
  });

  const updateNote = useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: number;
      title?: string;
      content?: string;
      is_pinned?: boolean;
    }) => apiFetch<NoteItem>(`/notes/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => {
      setSaveState('saved');
      void qc.invalidateQueries({ queryKey: ['notes'] });
    },
  });

  const deleteNote = useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/notes/${id}`, { method: 'DELETE' }),
    onSuccess: (_, deletedId) => {
      if (selectedId === deletedId) {
        setSelectedId(null);
      }
      void qc.invalidateQueries({ queryKey: ['notes'] });
    },
  });

  const activeQuickAction = useUIStore((s) => s.activeQuickAction);
  const openQuickAction = useUIStore((s) => s.openQuickAction);

  useEffect(() => {
    if (activeQuickAction === 'note') {
      openQuickAction(null);
      void createNote.mutateAsync({ title: 'Catatan Baru', content: '' });
    }
  }, [activeQuickAction, openQuickAction, createNote]);

  const updateNoteRef = useRef(updateNote.mutateAsync);
  updateNoteRef.current = updateNote.mutateAsync;

  // Debounced auto-save
  useEffect(() => {
    if (selectedId === null) return;
    const current = (notes ?? []).find((n) => n.id === selectedId);
    if (!current) return;
    if (current.title === draftTitle && current.content === draftContent) return;

    setSaveState('saving');
    const timer = setTimeout(() => {
      void updateNoteRef.current({
        id: selectedId,
        title: draftTitle.trim() || 'Tanpa Judul',
        content: draftContent,
      });
    }, 900);
    return () => clearTimeout(timer);
  }, [draftTitle, draftContent, selectedId, notes]);

  const parsedDoc = useMemo(() => parseNoteSegments(draftContent), [draftContent]);
  const autoSum = useMemo(() => computeNoteAutoSum(draftContent), [draftContent]);

  const updateTextSegment = (startLine: number, endLine: number, nextValue: string) => {
    const lines = draftContent.split('\n');
    const replacementLines = nextValue.split('\n');
    lines.splice(startLine, endLine - startLine + 1, ...replacementLines);
    setDraftContent(lines.join('\n'));
  };

  const checklistLines = useMemo(() => {
    const lines = draftContent.split('\n');
    const items: Array<{ lineIdx: number; checked: boolean; text: string }> = [];
    lines.forEach((ln, idx) => {
      const m = ln.match(/^\s*[-*]\s*\[([ xX])\]\s+(.*)$/);
      if (m) {
        items.push({
          lineIdx: idx,
          checked: m[1].toLowerCase() === 'x',
          text: m[2],
        });
      }
    });
    return items;
  }, [draftContent]);

  const toggleChecklistLine = (lineIdx: number) => {
    const lines = draftContent.split('\n');
    const target = lines[lineIdx];
    if (!target) return;
    if (/\[x\]/i.test(target)) {
      lines[lineIdx] = target.replace(/\[[xX]\]/, '[ ]');
    } else {
      lines[lineIdx] = target.replace(/\[\s\]/, '[x]');
    }
    setDraftContent(lines.join('\n'));
  };

  const appendOrInsertBlock = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setDraftContent((prev) => (prev ? `${prev}\n${snippet}` : snippet));
      return;
    }
    const start = el.selectionStart ?? draftContent.length;
    const end = el.selectionEnd ?? draftContent.length;
    const before = draftContent.slice(0, start);
    const after = draftContent.slice(end);
    const needsLeadingNewline = before.length > 0 && !before.endsWith('\n');
    const inserted = `${needsLeadingNewline ? '\n' : ''}${snippet}`;
    const next = `${before}${inserted}${after}`;
    setDraftContent(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = before.length + inserted.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleInsertTable = () => {
    const sampleTable = serializeMarkdownTable(
      ['Item / Keterangan', 'Qty', 'Nominal'],
      [
        ['Item 1', '1', '25.000'],
        ['Item 2', '1', '15.000'],
      ],
    );
    appendOrInsertBlock(`\n${sampleTable}\n`);
  };

  const handleInsertTotalLine = () => {
    const formatted =
      autoSum.total >= 1000 ? formatIDR(autoSum.total) : autoSum.total.toLocaleString('id-ID');
    appendOrInsertBlock(`Total: ${formatted}`);
  };

  // Smart Enter continuation for lists/checklists & inline "=" math evaluation!
  const applySmartKeyDown = (
    e: KeyboardEvent<HTMLTextAreaElement>,
    value: string,
    onChangeValue: (next: string) => void,
  ) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = `${value.slice(0, start)}  ${value.slice(end)}`;
      onChangeValue(next);
      requestAnimationFrame(() => {
        el.setSelectionRange(start + 2, start + 2);
      });
      return;
    }

    if (e.key !== 'Enter' || e.shiftKey) return;

    const el = e.currentTarget;
    const pos = el.selectionStart;
    if (pos !== el.selectionEnd) return;

    const before = value.slice(0, pos);
    const after = value.slice(pos);
    const lastNl = before.lastIndexOf('\n');
    const currentLine = before.slice(lastNl + 1);

    // 1. Check inline math ending with "=" e.g. "25.000 + 15.000 ="
    if (currentLine.trimEnd().endsWith('=')) {
      const cleanExpr = currentLine
        .trim()
        .replace(/^(?:[-*]\s*\[[ xX]\]\s*|[-*•]\s*|\d+[.)]\s*)/, '')
        .replace(/=$/, '')
        .trim();
      const computed = evaluateInlineMath(cleanExpr);
      if (computed !== null) {
        e.preventDefault();
        const formatted = computed.toLocaleString('id-ID');
        const nextBefore = `${before.trimEnd()} ${formatted}\n`;
        onChangeValue(`${nextBefore}${after}`);
        requestAnimationFrame(() => {
          el.setSelectionRange(nextBefore.length, nextBefore.length);
        });
        return;
      }
    }

    // 2. Auto-continue checklist "- [ ] "
    const checkMatch = currentLine.match(/^(\s*[-*]\s*)\[[ xX]\]\s*(.*)$/);
    if (checkMatch) {
      e.preventDefault();
      if (!checkMatch[2].trim()) {
        const nextBefore = `${before.slice(0, lastNl + 1)}`;
        onChangeValue(`${nextBefore}${after}`);
        requestAnimationFrame(() => {
          el.setSelectionRange(nextBefore.length, nextBefore.length);
        });
      } else {
        const prefix = `${checkMatch[1]}[ ] `;
        const nextBefore = `${before}\n${prefix}`;
        onChangeValue(`${nextBefore}${after}`);
        requestAnimationFrame(() => {
          el.setSelectionRange(nextBefore.length, nextBefore.length);
        });
      }
      return;
    }

    // 3. Auto-continue bullet list "- " or "* "
    const bulletMatch = currentLine.match(/^(\s*[-*•]\s+)(.*)$/);
    if (bulletMatch) {
      e.preventDefault();
      if (!bulletMatch[2].trim()) {
        const nextBefore = `${before.slice(0, lastNl + 1)}`;
        onChangeValue(`${nextBefore}${after}`);
        requestAnimationFrame(() => {
          el.setSelectionRange(nextBefore.length, nextBefore.length);
        });
      } else {
        const nextBefore = `${before}\n${bulletMatch[1]}`;
        onChangeValue(`${nextBefore}${after}`);
        requestAnimationFrame(() => {
          el.setSelectionRange(nextBefore.length, nextBefore.length);
        });
      }
      return;
    }

    // 4. Auto-continue numbered list "1. " -> "2. "
    const numMatch = currentLine.match(/^(\s*)(\d+)([.)]\s+)(.*)$/);
    if (numMatch) {
      e.preventDefault();
      if (!numMatch[4].trim()) {
        const nextBefore = `${before.slice(0, lastNl + 1)}`;
        onChangeValue(`${nextBefore}${after}`);
        requestAnimationFrame(() => {
          el.setSelectionRange(nextBefore.length, nextBefore.length);
        });
      } else {
        const nextNum = Number(numMatch[2]) + 1;
        const prefix = `${numMatch[1]}${nextNum}${numMatch[3]}`;
        const nextBefore = `${before}\n${prefix}`;
        onChangeValue(`${nextBefore}${after}`);
        requestAnimationFrame(() => {
          el.setSelectionRange(nextBefore.length, nextBefore.length);
        });
      }
    }
  };

  const noteList = notes ?? [];
  const selectedNote = noteList.find((n) => n.id === selectedId) ?? null;

  const noteTemplates = [
    {
      label: 'Notulen Rapat',
      title: 'Notulen Rapat',
      content:
        'Tanggal: \nPeserta: \n\nAgenda:\n- \n\nKeputusan:\n- \n\nTindak Lanjut:\n- [ ] \n',
    },
    {
      label: 'Jurnal Harian',
      title: 'Jurnal Harian',
      content:
        'Suasana hati: \n\nHal yang disyukuri:\n- \n\nFokus hari ini:\n- [ ] \n\nRefleksi singkat:\n',
    },
    {
      label: 'Rencana Belanja',
      title: 'Rencana Belanja',
      content:
        'Daftar belanja (angka otomatis dijumlahkan):\n\n| Barang | Qty | Harga |\n| --- | --- | --- |\n| Beras 5kg | 1 | 75000 |\n| Minyak goreng | 2 | 36000 |\n| Telur 1kg | 1 | 28000 |\n',
    },
  ];

  const wikilinks = useMemo(() => {
    const out = new Set<string>();
    const re = /\[\[([^\[\]]+)\]\]/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(draftContent)) !== null) {
      const target = m[1].trim();
      if (target) out.add(target);
    }
    return Array.from(out).map((label) => ({
      label,
      match: noteList.find((n) => n.title.trim().toLowerCase() === label.toLowerCase()) ?? null,
    }));
  }, [draftContent, noteList]);

  const backlinks = useMemo(() => {
    if (!selectedNote) return [];
    const needle = `[[${selectedNote.title.trim().toLowerCase()}]]`;
    if (!selectedNote.title.trim()) return [];
    return noteList.filter(
      (n) => n.id !== selectedNote.id && n.content.toLowerCase().includes(needle),
    );
  }, [selectedNote, noteList]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {/* Sidebar List (hidden on mobile when a note is open so editor appears immediately) */}
      <div className={`space-y-3 ${selectedNote ? 'hidden md:block' : 'block'}`}>
        <div className="flex gap-2">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5 flex-1 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#5C5C57] dark:text-[#9B9B97]" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari catatan..."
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
            onClick={() => void createNote.mutateAsync({ title: 'Catatan Baru', content: '' })}
            aria-label="Buat catatan baru"
            className="inline-flex items-center gap-1 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-2 text-xs font-semibold text-white transition-colors shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span className="md:hidden">Baru</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {noteTemplates.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() =>
                void createNote.mutateAsync({ title: tpl.title, content: tpl.content })
              }
              className="min-h-[32px] rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-2.5 py-1 text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97] hover:border-[#2563EB] hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition-colors"
            >
              + {tpl.label}
            </button>
          ))}
        </div>

        {isLoading && !notes ? (
          <CardSkeleton />
        ) : isError && !notes ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : noteList.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title={appliedSearch ? 'Catatan tidak ditemukan' : 'Belum ada catatan'}
            description={
              appliedSearch
                ? 'Coba kata kunci lain untuk menemukan catatan Anda.'
                : 'Buat catatan bebas dengan list, checklist, tabel interaktif, dan hitung otomatis.'
            }
            actionLabel={appliedSearch ? undefined : '+ Catatan Baru'}
            onAction={
              appliedSearch
                ? undefined
                : () => void createNote.mutateAsync({ title: 'Catatan Baru', content: '' })
            }
          />
        ) : (
          <div className="space-y-2">
            {noteList.map((n) => (
              <div
                key={n.id}
                className={`group relative flex items-start justify-between gap-2 rounded-xl border p-3.5 transition-colors ${
                  selectedId === n.id
                    ? 'border-[#2563EB] dark:border-[#60A5FA] bg-[#2563EB]/5'
                    : 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] hover:border-[#D4D4D0] dark:hover:border-[#404040]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(n.id);
                    setDraftTitle(n.title);
                    setDraftContent(n.content);
                    setSaveState('idle');
                  }}
                  className="flex-1 min-w-0 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    {n.is_pinned && (
                      <Pin
                        className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <p className="font-semibold text-sm truncate">{n.title}</p>
                  </div>
                  <p className="mt-1 text-xs text-[#5C5C57] dark:text-[#9B9B97] line-clamp-2">
                    {n.content ? n.content.replace(/\|/g, ' ').slice(0, 120) : 'Kosong...'}
                  </p>
                </button>

                {/* Quick Delete directly from list without opening */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteTarget(n);
                  }}
                  aria-label={`Hapus catatan ${n.title}`}
                  title="Hapus catatan"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 shrink-0 transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Editor Panel */}
      <div className={`md:col-span-2 ${selectedNote ? 'block' : 'hidden md:block'}`}>
        {selectedNote ? (
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 space-y-4">
            <div className="md:hidden">
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]"
              >
                <ArrowLeft className="h-4 w-4" />
                Kembali ke Daftar Catatan
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Judul Catatan..."
                className="flex-1 min-w-0 bg-transparent text-lg font-bold border-b border-transparent focus:border-[#2563EB] dark:focus:border-[#60A5FA] pb-1"
              />
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                  {saveState === 'saving'
                    ? 'Menyimpan...'
                    : saveState === 'saved'
                      ? 'Tersimpan'
                      : ''}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void updateNote.mutateAsync({
                      id: selectedNote.id,
                      is_pinned: !selectedNote.is_pinned,
                    })
                  }
                  aria-label="Sematkan catatan"
                  className={`rounded-lg p-1.5 transition-colors ${
                    selectedNote.is_pinned
                      ? 'text-amber-500 bg-amber-500/10'
                      : 'text-[#5C5C57] dark:text-[#9B9B97] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <Pin className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(selectedNote)}
                  aria-label="Hapus catatan"
                  className="rounded-lg p-1.5 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Formatting & Block Insert Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[#E9E9E7] dark:border-[#2F2F2F] py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => appendOrInsertBlock('- [ ] ')}
                  className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] hover:border-[#2563EB] px-2.5 py-1.5 text-xs font-medium transition-colors"
                >
                  <CheckSquare className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                  Checklist
                </button>
                <button
                  type="button"
                  onClick={() => appendOrInsertBlock('- ')}
                  className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] hover:border-[#2563EB] px-2.5 py-1.5 text-xs font-medium transition-colors"
                >
                  <List className="h-3.5 w-3.5 text-[#5C5C57] dark:text-[#9B9B97]" />
                  Bullet
                </button>
                <button
                  type="button"
                  onClick={() => appendOrInsertBlock('1. ')}
                  className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] hover:border-[#2563EB] px-2.5 py-1.5 text-xs font-medium transition-colors"
                >
                  <ListOrdered className="h-3.5 w-3.5 text-[#5C5C57] dark:text-[#9B9B97]" />
                  Nomor
                </button>
                <button
                  type="button"
                  onClick={handleInsertTable}
                  className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 transition-colors"
                >
                  <TableIcon className="h-3.5 w-3.5" />
                  + Tabel
                </button>
                {autoSum.entries.length > 0 && (
                  <button
                    type="button"
                    onClick={handleInsertTotalLine}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-[#2563EB]/30 bg-[#2563EB]/10 hover:bg-[#2563EB]/20 px-2.5 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] transition-colors"
                  >
                    <Calculator className="h-3.5 w-3.5" />
                    Tulis Total ({autoSum.total >= 1000 ? formatIDR(autoSum.total) : autoSum.total})
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setRawMode((v) => !v)}
                className="min-h-[32px] rounded-md px-2 py-1 text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC] hover:bg-black/5 dark:hover:bg-white/5"
              >
                {rawMode ? 'Mode Visual' : 'Teks Mentah'}
              </button>
            </div>

            {/* Direct Visual Block Editor (Tables render directly as visual tables; zero raw pipe syntax!) */}
            {rawMode ? (
              <textarea
                ref={textareaRef}
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
                onKeyDown={(e) => applySmartKeyDown(e, draftContent, setDraftContent)}
                rows={12}
                placeholder="Tulis teks bebas atau Markdown..."
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 p-3.5 text-sm leading-relaxed font-mono focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
            ) : (
              <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5]/60 dark:bg-[#191919] p-3.5 sm:p-4 space-y-2 min-h-[240px]">
                {parsedDoc.segments.length === 0 ? (
                  <textarea
                    ref={textareaRef}
                    value={draftContent}
                    onChange={(e) => setDraftContent(e.target.value)}
                    onKeyDown={(e) => applySmartKeyDown(e, draftContent, setDraftContent)}
                    rows={9}
                    placeholder={
                      'Tulis catatan atau daftar bebas di sini...\nContoh:\n- Kopi susu 25.000\n- Makan siang 35rb\nAtau tekan "+ Tabel" di atas untuk menyisipkan tabel.'
                    }
                    className="w-full bg-transparent border-0 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2563EB] dark:focus-visible:outline-[#60A5FA] focus-visible:outline-offset-2 p-0 text-sm leading-relaxed resize-none"
                  />
                ) : (
                  parsedDoc.segments.map((seg, segIdx) => {
                    if (seg.kind === 'table') {
                      return (
                        <InteractiveTableEditor
                          key={`tbl-${seg.tableIndex}`}
                          block={seg.block}
                          tableNumber={seg.tableIndex + 1}
                          onChangeTable={(nextHeaders, nextRows) => {
                            setDraftContent((prev) =>
                              replaceTableInContent(prev, seg.block, nextHeaders, nextRows),
                            );
                          }}
                          onRemoveTable={() => {
                            setDraftContent((prev) => removeTableFromContent(prev, seg.block));
                          }}
                        />
                      );
                    }
                    const textVal = seg.lines.join('\n');
                    const isEmpty = textVal.trim().length === 0;
                    const rowsCount =
                      parsedDoc.tables.length === 0
                        ? Math.max(9, Math.min(20, seg.lines.length + 1))
                        : isEmpty
                          ? segIdx === parsedDoc.segments.length - 1
                            ? 2
                            : 1
                          : Math.max(1, Math.min(18, seg.lines.length));
                    return (
                      <textarea
                        key={`txt-${segIdx}`}
                        ref={segIdx === parsedDoc.segments.length - 1 ? textareaRef : undefined}
                        value={textVal}
                        onChange={(e) =>
                          updateTextSegment(seg.startLine, seg.endLine, e.target.value)
                        }
                        onKeyDown={(e) =>
                          applySmartKeyDown(e, textVal, (next) =>
                            updateTextSegment(seg.startLine, seg.endLine, next),
                          )
                        }
                        rows={rowsCount}
                        placeholder={
                          segIdx === 0
                            ? 'Tulis catatan di sini...'
                            : 'Lanjutkan menulis di bawah tabel...'
                        }
                        className="w-full bg-transparent border-0 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2563EB] dark:focus-visible:outline-[#60A5FA] focus-visible:outline-offset-2 p-0 text-sm leading-relaxed resize-none"
                      />
                    );
                  })
                )}
              </div>
            )}

            {/* Interactive Checklists Quick Toggle */}
            {checklistLines.length > 0 && (
              <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 space-y-2">
                <p className="text-xs font-semibold">
                  Checklist Interaktif (
                  {checklistLines.filter((c) => c.checked).length}/{checklistLines.length} selesai)
                </p>
                <div className="space-y-1.5">
                  {checklistLines.map((item) => (
                    <button
                      key={item.lineIdx}
                      type="button"
                      onClick={() => toggleChecklistLine(item.lineIdx)}
                      className="w-full min-h-[38px] flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors"
                    >
                      {item.checked ? (
                        <CheckSquare className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
                      ) : (
                        <Square className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97] shrink-0" />
                      )}
                      <span
                        className={
                          item.checked
                            ? 'line-through text-[#5C5C57] dark:text-[#9B9B97]'
                            : 'font-medium'
                        }
                      >
                        {item.text}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(wikilinks.length > 0 || backlinks.length > 0) && (
              <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 space-y-2">
                {wikilinks.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[#5C5C57] dark:text-[#9B9B97]">
                      Tautan:
                    </span>
                    {wikilinks.map((wl) => (
                      <button
                        key={wl.label}
                        type="button"
                        onClick={() => {
                          if (wl.match) {
                            setSelectedId(wl.match.id);
                          } else {
                            void createNote.mutateAsync({ title: wl.label, content: '' });
                          }
                        }}
                        className={`min-h-[28px] rounded-md px-2 py-0.5 text-[11px] font-medium border transition-colors ${
                          wl.match
                            ? 'border-[#2563EB]/30 bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                            : 'border-dashed border-[#D4D4D0] dark:border-[#404040] text-[#5C5C57] dark:text-[#9B9B97]'
                        }`}
                      >
                        {wl.match ? `[[${wl.label}]]` : `+ Buat "${wl.label}"`}
                      </button>
                    ))}
                  </div>
                )}
                {backlinks.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[#5C5C57] dark:text-[#9B9B97]">
                      Disebut di:
                    </span>
                    {backlinks.map((bn) => (
                      <button
                        key={bn.id}
                        type="button"
                        onClick={() => setSelectedId(bn.id)}
                        className="min-h-[28px] rounded-md border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] px-2 py-0.5 text-[11px] font-medium hover:border-[#2563EB]"
                      >
                        {bn.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Automatic Summation Panel */}
            {autoSum.entries.length > 0 && (
              <div className="rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.06] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calculator className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />
                    <div>
                      <p className="text-xs font-bold text-[#2563EB] dark:text-[#60A5FA]">
                        Σ Penjumlahan Otomatis ({autoSum.entries.length} baris angka)
                      </p>
                      {autoSum.hasChecklist && (
                        <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] tabular-nums">
                          Dicentang: {formatIDR(autoSum.checkedTotal)} • Belum:{' '}
                          {formatIDR(autoSum.uncheckedTotal)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold tabular-nums text-[#1F1F1F] dark:text-[#ECECEC]">
                      {autoSum.total >= 1000
                        ? formatIDR(autoSum.total)
                        : autoSum.total.toLocaleString('id-ID')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowSumDetails((v) => !v)}
                      aria-label="Lihat rincian penjumlahan"
                      className="rounded-lg p-1 text-[#5C5C57] dark:text-[#9B9B97] hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      {showSumDetails ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {showSumDetails && (
                  <div className="border-t border-[#2563EB]/20 pt-2 space-y-1 text-xs tabular-nums">
                    {autoSum.entries.map((entry, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2">
                        <span className="truncate text-[#5C5C57] dark:text-[#9B9B97]">
                          {entry.label}
                        </span>
                        <span className="font-semibold">
                          {entry.value >= 1000
                            ? formatIDR(entry.value)
                            : entry.value.toLocaleString('id-ID')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-6 sm:p-8 space-y-5">
            <div className="space-y-1">
              <h2 className="text-base font-bold">Mulai Menulis di Notes</h2>
              <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] leading-relaxed">
                Pilih catatan di sebelah kiri atau mulai dari template. Tulis angka (misal{' '}
                <code>Kopi 25.000</code>) untuk dijumlahkan otomatis, buat tabel visual, atau
                hubungkan antar catatan dengan <code>[[Judul Catatan]]</code>.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {noteTemplates.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() =>
                    void createNote.mutateAsync({ title: tpl.title, content: tpl.content })
                  }
                  className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3.5 text-left hover:border-[#2563EB] transition-colors space-y-1"
                >
                  <p className="text-xs font-semibold text-[#1F1F1F] dark:text-[#ECECEC]">
                    + {tpl.label}
                  </p>
                  <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                    {tpl.label === 'Rencana Belanja'
                      ? 'Tabel barang & hitung total Rp otomatis'
                      : tpl.label === 'Notulen Rapat'
                        ? 'Agenda, keputusan & checklist tindak lanjut'
                        : 'Catatan syukur, fokus & refleksi harian'}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Catatan"
        message={
          deleteTarget
            ? `Yakin ingin menghapus catatan "${deleteTarget.title}"? Tindakan ini tidak dapat dibatalkan.`
            : ''
        }
        loading={deleteNote.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteNote.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}

function IdeasTab() {
  const qc = useQueryClient();
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('list');
  const [quickIdeaTitle, setQuickIdeaTitle] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<string>('');
  const [open, setOpen] = useState(false);
  const [editingIdea, setEditingIdea] = useState<IdeaItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<IdeaItem | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<IdeaPriority>('medium');
  const [status, setStatus] = useState<IdeaStatus>('backlog');
  const [tagsRaw, setTagsRaw] = useState('');

  const { data: ideas, isLoading, isError, refetch } = useQuery({
    queryKey: ['ideas', priorityFilter],
    queryFn: () =>
      apiFetch<IdeaItem[]>(priorityFilter ? `/ideas?priority=${priorityFilter}` : '/ideas'),
  });

  const createIdea = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<IdeaItem>('/ideas', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ideas'] }),
  });

  const updateIdea = useMutation({
    mutationFn: ({ id, ...body }: { id: number } & Record<string, unknown>) =>
      apiFetch<IdeaItem>(`/ideas/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ideas'] }),
  });

  const deleteIdea = useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/ideas/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ideas'] }),
  });

  const activeQuickAction = useUIStore((s) => s.activeQuickAction);
  const openQuickAction = useUIStore((s) => s.openQuickAction);

  const openCreateModal = () => {
    setEditingIdea(null);
    setTitle('');
    setDescription('');
    setPriority('medium');
    setStatus('backlog');
    setTagsRaw('');
    setOpen(true);
  };

  const openEditModal = (idea: IdeaItem) => {
    setEditingIdea(idea);
    setTitle(idea.title);
    setDescription(idea.description);
    setPriority(idea.priority);
    setStatus(idea.status);
    setTagsRaw(idea.tags.join(', '));
    setOpen(true);
  };

  useEffect(() => {
    if (activeQuickAction === 'idea') {
      openCreateModal();
      openQuickAction(null);
    }
  }, [activeQuickAction, openQuickAction]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const payload = {
      title: title.trim(),
      description,
      priority,
      status,
      tags: tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    };
    if (editingIdea) {
      await updateIdea.mutateAsync({ id: editingIdea.id, ...payload });
    } else {
      await createIdea.mutateAsync(payload);
    }
    setOpen(false);
  };

  if (isLoading) return <CardSkeleton />;
  if (isError || !ideas) return <ErrorState onRetry={() => void refetch()} />;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-3.5 sm:p-4 space-y-3">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold">Simpan Ide Cepat</p>
          <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
            Tampung ide bisnis, konten, atau proyek di sini, lalu pantau tahapnya dari Ide Baru sampai Selesai.
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const clean = quickIdeaTitle.trim();
            if (!clean) return;
            void createIdea
              .mutateAsync({
                title: clean,
                description: '',
                priority: 'medium',
                status: 'backlog',
                tags: [],
              })
              .then(() => setQuickIdeaTitle(''));
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={quickIdeaTitle}
            onChange={(e) => setQuickIdeaTitle(e.target.value)}
            placeholder="Tulis ide singkat lalu tekan Enter..."
            className="flex-1 min-w-0 min-h-[40px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          <button
            type="submit"
            disabled={createIdea.isPending || !quickIdeaTitle.trim()}
            className="min-h-[40px] shrink-0 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
          >
            Simpan
          </button>
        </form>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SelectField
            fieldSize="sm"
            wrapperClassName="w-40"
            aria-label="Filter prioritas ide"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-xl"
          >
            <option value="">Semua Prioritas</option>
            <option value="high">Prioritas Tinggi</option>
            <option value="medium">Prioritas Sedang</option>
            <option value="low">Prioritas Rendah</option>
          </SelectField>
          <div className="flex rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              aria-label="Tampilan Kanban"
              className={`rounded-lg p-1.5 transition-colors ${
                viewMode === 'kanban'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#5C5C57] dark:text-[#9B9B97]'
              }`}
            >
              <Kanban className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="Tampilan Daftar"
              className={`rounded-lg p-1.5 transition-colors ${
                viewMode === 'list'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#5C5C57] dark:text-[#9B9B97]'
              }`}
            >
              <LayoutList className="h-4 w-4" />
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
        >
          <Plus className="h-4 w-4" />
          Tambah Ide
        </button>
      </div>

      {ideas.length === 0 ? (
        <EmptyState
          icon={<Lightbulb className="h-6 w-6" />}
          title="Idea Vault masih kosong"
          description="Simpan ide proyek, bisnis, riset, atau konten Anda di sini."
          actionLabel="+ Tambah Ide"
          onAction={openCreateModal}
        />
      ) : viewMode === 'kanban' ? (
        <div className="w-full max-w-full flex gap-4 overflow-x-auto pb-2">
          {IDEA_STATUSES.map((col) => {
            const colIdeas = ideas.filter((i) => i.status === col.id);
            return (
              <div
                key={col.id}
                className="min-w-[260px] flex-1 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-100/60 dark:bg-zinc-900/50 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    {col.label}
                  </span>
                  <span className="text-xs font-semibold text-[#5C5C57] dark:text-[#9B9B97]">
                    {colIdeas.length}
                  </span>
                </div>
                {colIdeas.map((idea) => (
                  <div
                    key={idea.id}
                    className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(idea)}
                        className="flex-1 text-left text-sm font-semibold hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
                      >
                        {idea.title}
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(idea);
                          }}
                          aria-label={`Edit ide ${idea.title}`}
                          className="rounded p-1 text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(idea);
                          }}
                          aria-label={`Hapus ide ${idea.title}`}
                          className="rounded p-1 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {idea.description && (
                      <p className="text-xs text-slate-500 dark:text-zinc-400 line-clamp-2">
                        {idea.description}
                      </p>
                    )}
                    <div className="flex items-center justify-between pt-1">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold uppercase ${
                          idea.priority === 'high'
                            ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                            : idea.priority === 'medium'
                              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                              : 'bg-slate-500/10 text-[#5C5C57] dark:text-[#9B9B97]'
                        }`}
                      >
                        {idea.priority}
                      </span>
                      <SelectField
                        fieldSize="sm"
                        wrapperClassName="w-32"
                        aria-label={`Ubah status ide ${idea.title}`}
                        value={idea.status}
                        onChange={(e) =>
                          void updateIdea.mutateAsync({
                            id: idea.id,
                            status: e.target.value as IdeaStatus,
                          })
                        }
                        className="min-h-[28px] text-[11px]"
                      >
                        {IDEA_STATUSES.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </SelectField>
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          {ideas.map((idea) => (
            <div
              key={idea.id}
              className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex items-center justify-between gap-3"
            >
              <button
                type="button"
                onClick={() => openEditModal(idea)}
                className="flex-1 min-w-0 text-left"
              >
                <p className="font-semibold text-sm truncate hover:text-[#2563EB] dark:hover:text-[#60A5FA]">
                  {idea.title}
                </p>
                {idea.description && (
                  <p className="text-xs text-slate-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                    {idea.description}
                  </p>
                )}
                <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] mt-0.5">
                  Prioritas: <strong className="uppercase">{idea.priority}</strong>
                </p>
              </button>

              <div className="flex items-center gap-2 shrink-0">
                <SelectField
                  fieldSize="sm"
                  wrapperClassName="w-36"
                  aria-label={`Ubah status ide ${idea.title}`}
                  value={idea.status}
                  onChange={(e) =>
                    void updateIdea.mutateAsync({
                      id: idea.id,
                      status: e.target.value as IdeaStatus,
                    })
                  }
                  className="rounded-xl"
                >
                  {IDEA_STATUSES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </SelectField>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openEditModal(idea);
                  }}
                  aria-label={`Edit ide ${idea.title}`}
                  className="rounded-lg p-2 text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#2563EB] dark:hover:text-[#60A5FA] hover:bg-indigo-500/10 transition-colors"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteTarget(idea);
                  }}
                  aria-label={`Hapus ide ${idea.title}`}
                  className="rounded-lg p-2 text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editingIdea ? 'Detail & Edit Ide' : 'Tambah Ide Baru'}
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Judul ide"
            className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3.5 py-2 text-sm"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            placeholder="Deskripsi ide, langkah eksekusi, atau catatan..."
            className="w-full rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3.5 py-2 text-sm"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 dark:text-zinc-400 mb-1">
                Prioritas
              </label>
              <SelectField
                value={priority}
                onChange={(e) => setPriority(e.target.value as IdeaPriority)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </SelectField>
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-zinc-400 mb-1">
                Status
              </label>
              <SelectField
                value={status}
                onChange={(e) => setStatus(e.target.value as IdeaStatus)}
              >
                {IDEA_STATUSES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </SelectField>
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-500 dark:text-zinc-400 mb-1">
              Tags (pisahkan dengan koma)
            </label>
            <input
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="bisnis, konten, produk..."
              className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3.5 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={createIdea.isPending || updateIdea.isPending}
            className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {createIdea.isPending || updateIdea.isPending ? 'Menyimpan...' : 'Simpan Ide'}
          </button>
        </form>
      </Modal>

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Ide"
        message={
          deleteTarget
            ? `Yakin ingin menghapus ide "${deleteTarget.title}" dari Idea Vault?`
            : ''
        }
        loading={deleteIdea.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteIdea.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}

export function WorkspacePage() {
  const { t } = useT();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeQuickAction = useUIStore((s) => s.activeQuickAction);
  const flags = useUIStore((s) => s.featureFlags);
  const [tab, setTab] = useState<'todos' | 'notes' | 'ideas' | 'career'>(
    (tabParam === 'career' || tabParam === 'listings') && flags.career_tracker
      ? 'career'
      : tabParam === 'ideas' && flags.idea_vault
        ? 'ideas'
        : tabParam === 'notes'
          ? 'notes'
          : 'todos',
  );
  const [careerSubTab, setCareerSubTab] = useState<'tracker' | 'listings'>(
    tabParam === 'listings' ? 'listings' : 'tracker',
  );

  useEffect(() => {
    if (tabParam === 'listings' && flags.career_tracker) {
      setTab('career');
      setCareerSubTab('listings');
    } else if (tabParam === 'career' && flags.career_tracker) {
      setTab('career');
      setCareerSubTab('tracker');
    } else if (tabParam === 'ideas' && flags.idea_vault) {
      setTab('ideas');
    } else if (tabParam === 'notes') {
      setTab('notes');
    } else {
      setTab('todos');
    }
  }, [tabParam, flags.career_tracker, flags.idea_vault]);

  useEffect(() => {
    if (activeQuickAction === 'idea' && flags.idea_vault) {
      setTab('ideas');
      setSearchParams({ tab: 'ideas' });
    }
    if (activeQuickAction === 'note') {
      setTab('notes');
      setSearchParams({ tab: 'notes' });
    }
  }, [activeQuickAction, flags.idea_vault, setSearchParams]);

  const switchTab = (next: 'todos' | 'notes' | 'ideas' | 'career') => {
    setTab(next);
    if (next === 'todos') {
      setSearchParams({});
    } else if (next === 'career') {
      setSearchParams({ tab: careerSubTab === 'listings' ? 'listings' : 'career' });
    } else {
      setSearchParams({ tab: next });
    }
  };

  const switchCareerSub = (sub: 'tracker' | 'listings') => {
    setCareerSubTab(sub);
    setSearchParams({ tab: sub === 'listings' ? 'listings' : 'career' }, { replace: true });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('workspace.title')}</h1>
        <p className="text-sm text-slate-500 dark:text-zinc-400">
          {t('workspace.subtitleBase')}
          {flags.idea_vault ? `, ${t('workspace.tab.ideas')}` : ''}
          {flags.career_tracker ? ` & ${t('workspace.tab.career')}` : ''}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => switchTab('todos')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
            tab === 'todos'
              ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
              : 'border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-zinc-800'
          }`}
        >
          {t('workspace.tab.todos')}
        </button>
        <button
          type="button"
          onClick={() => switchTab('notes')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
            tab === 'notes'
              ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
              : 'border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-zinc-800'
          }`}
        >
          {t('workspace.tab.notes')}
        </button>
        {flags.idea_vault && (
          <button
            type="button"
            onClick={() => switchTab('ideas')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'ideas'
                ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                : 'border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-zinc-800'
            }`}
          >
            {t('workspace.tab.ideas')}
          </button>
        )}
        {flags.career_tracker && (
          <button
            type="button"
            onClick={() => switchTab('career')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'career'
                ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                : 'border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-zinc-800'
            }`}
          >
            {t('workspace.tab.career')}
          </button>
        )}
      </div>

      {tab === 'todos' ? (
        <TodoTab />
      ) : tab === 'notes' ? (
        <NotesTab />
      ) : tab === 'ideas' && flags.idea_vault ? (
        <IdeasTab />
      ) : tab === 'career' && flags.career_tracker ? (
        <div className="space-y-4">
          <div className="inline-flex rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-1">
            <button
              type="button"
              onClick={() => switchCareerSub('tracker')}
              className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                careerSubTab === 'tracker'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#5C5C57] dark:text-[#9B9B97] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]'
              }`}
            >
              Career Tracker
            </button>
            <button
              type="button"
              onClick={() => switchCareerSub('listings')}
              className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                careerSubTab === 'listings'
                  ? 'bg-emerald-700 text-white'
                  : 'text-[#5C5C57] dark:text-[#9B9B97] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]'
              }`}
            >
              List Loker
            </button>
          </div>

          {careerSubTab === 'listings' ? (
            <JobListingsTab onMovedToTracker={() => switchCareerSub('tracker')} />
          ) : (
            <CareerTrackerTab />
          )}
        </div>
      ) : (
        <TodoTab />
      )}
    </div>
  );
}
