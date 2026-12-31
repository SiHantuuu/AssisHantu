import { ArrowDown, ArrowUp, RotateCcw } from 'lucide-react';
import {
  CUSTOM_NAV_CATALOG,
  DEFAULT_CUSTOM_NAV_IDS,
  resolveCustomNavItems,
} from '@/lib/customNav';
import { useUIStore, type CustomNavItemId } from '@/stores/uiStore';

export function BottomNavCustomizer() {
  const customMobileNav = useUIStore((s) => s.customMobileNav);
  const setCustomMobileNav = useUIStore((s) => s.setCustomMobileNav);

  const activeIds: CustomNavItemId[] = customMobileNav ?? DEFAULT_CUSTOM_NAV_IDS;
  const previewItems = resolveCustomNavItems(activeIds);

  const toggleItem = (id: CustomNavItemId) => {
    const exists = activeIds.includes(id);
    if (exists) {
      if (activeIds.length <= 2) return;
      setCustomMobileNav(activeIds.filter((x) => x !== id));
    } else {
      if (activeIds.length >= 5) return;
      setCustomMobileNav([...activeIds, id]);
    }
  };

  const moveItem = (id: CustomNavItemId, dir: -1 | 1) => {
    const idx = activeIds.indexOf(id);
    if (idx < 0) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= activeIds.length) return;
    const next = [...activeIds];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    setCustomMobileNav(next);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold">
            Menu Bawah HP ({activeIds.length}/5 dipilih, minimal 2)
          </p>
          <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
            {customMobileNav
              ? 'Menggunakan susunan kustom milikmu sendiri.'
              : 'Sedang mengikuti bawaan Template Fokus.'}
          </p>
        </div>
        {customMobileNav && (
          <button
            type="button"
            onClick={() => setCustomMobileNav(null)}
            className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-2.5 py-1 text-[11px] font-semibold hover:border-[#2563EB]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset ke Template
          </button>
        )}
      </div>

      {/* Live Preview Bar */}
      <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-2.5 space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C5C57] dark:text-[#9B9B97] px-1">
          Pratinjau Navigasi Bawah
        </p>
        <div
          className="grid rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] py-1.5"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, previewItems.length)}, minmax(0, 1fr))` }}
        >
          {previewItems.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                className={`flex flex-col items-center justify-center py-1 text-[11px] ${
                  idx === 0
                    ? 'text-[#2563EB] dark:text-[#60A5FA] font-semibold'
                    : 'text-[#5C5C57] dark:text-[#9B9B97] font-medium'
                }`}
              >
                <Icon className="h-4 w-4 mb-0.5" aria-hidden="true" />
                <span className="truncate max-w-full px-1">{item.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Checklist + Reorder */}
      <div className="space-y-2">
        {CUSTOM_NAV_CATALOG.map((item) => {
          const Icon = item.icon;
          const pos = activeIds.indexOf(item.id);
          const selected = pos >= 0;
          const disableAdd = !selected && activeIds.length >= 5;
          const disableRemove = selected && activeIds.length <= 2;

          return (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2"
            >
              <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selected}
                  disabled={disableAdd || disableRemove}
                  onChange={() => toggleItem(item.id)}
                  className="h-4 w-4 rounded border-[#D4D4D0] shrink-0"
                />
                <Icon className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{item.label}</p>
                  <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] truncate">
                    {item.description}
                  </p>
                </div>
              </label>

              {selected && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={pos === 0}
                    onClick={() => moveItem(item.id, -1)}
                    aria-label={`Geser ${item.label} ke kiri`}
                    className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] disabled:opacity-35"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={pos === activeIds.length - 1}
                    onClick={() => moveItem(item.id, 1)}
                    aria-label={`Geser ${item.label} ke kanan`}
                    className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] disabled:opacity-35"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
