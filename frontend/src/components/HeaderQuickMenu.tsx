import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Compass,
  Eye,
  EyeOff,
  Globe,
  LayoutGrid,
  Moon,
  Settings,
  Sun,
  Wrench,
} from 'lucide-react';
import { useT } from '@/lib/i18n';
import { useUIStore } from '@/stores/uiStore';

export function HeaderQuickMenu() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const theme = useUIStore((s) => s.theme);
  const language = useUIStore((s) => s.language);
  const setLanguage = useUIStore((s) => s.setLanguage);
  const privacyBlur = useUIStore((s) => s.privacyBlur);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const togglePrivacyBlur = useUIStore((s) => s.togglePrivacyBlur);
  const startTour = useUIStore((s) => s.startTour);
  const { t } = useT();

  useEffect(() => {
    const onTourToggle = (e: Event) => {
      const detail = (e as CustomEvent<{ open: boolean }>).detail;
      if (detail && typeof detail.open === 'boolean') {
        setOpen(detail.open);
      }
    };
    window.addEventListener('assisthantu:tour-quick-menu', onTourToggle);
    return () => window.removeEventListener('assisthantu:tour-quick-menu', onTourToggle);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        data-tour="tour-header-menu"
        onClick={() => setOpen((v) => !v)}
        aria-label={t('nav.quickMenu')}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`inline-flex h-11 w-11 items-center justify-center rounded-lg transition-colors ${
          open
            ? 'bg-black/[0.08] dark:bg-white/[0.12] text-[#2563EB] dark:text-[#60A5FA]'
            : 'text-[#5C5C57] dark:text-[#9B9B97] hover:bg-black/5 dark:hover:bg-white/10 active:bg-black/10 dark:active:bg-white/15'
        }`}
      >
        <LayoutGrid className="h-[18px] w-[18px]" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          data-tour="tour-quick-menu-panel"
          className="absolute right-0 mt-2 w-56 rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] shadow-lg p-1.5 z-50 space-y-0.5"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => togglePrivacyBlur()}
            className="w-full min-h-[42px] flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#1F1F1F] dark:text-[#ECECEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
          >
            <span className="flex items-center gap-2.5">
              {privacyBlur ? (
                <EyeOff className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
              )}
              {privacyBlur ? t('nav.privacyShow') : t('nav.privacyHide')}
            </span>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                privacyBlur
                  ? 'bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA]'
                  : 'bg-[#F7F7F5] dark:bg-[#191919] text-[#5C5C57] dark:text-[#9B9B97]'
              }`}
            >
              {privacyBlur ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => toggleTheme()}
            className="w-full min-h-[42px] flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#1F1F1F] dark:text-[#ECECEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
          >
            <span className="flex items-center gap-2.5">
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-500" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-[#5C5C57]" aria-hidden="true" />
              )}
              {theme === 'dark' ? t('nav.lightMode') : t('nav.darkMode')}
            </span>
            <span className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
              {theme === 'dark' ? 'Dark' : 'Light'}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => setLanguage(language === 'id' ? 'en' : 'id')}
            className="w-full min-h-[42px] flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#1F1F1F] dark:text-[#ECECEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
          >
            <span className="flex items-center gap-2.5">
              <Globe className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
              {t('lang.label')}
            </span>
            <span className="rounded-md bg-[#F7F7F5] dark:bg-[#191919] px-1.5 py-0.5 text-[11px] font-semibold uppercase text-[#5C5C57] dark:text-[#9B9B97]">
              {language}
            </span>
          </button>

          <div className="my-1 border-t border-[#E9E9E7] dark:border-[#2F2F2F]" />

          <Link
            to="/features"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="w-full min-h-[42px] flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#1F1F1F] dark:text-[#ECECEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
          >
            <Compass className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
            {t('nav.features')}
          </Link>

          <Link
            to="/tools"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="w-full min-h-[42px] flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#1F1F1F] dark:text-[#ECECEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
          >
            <Wrench className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
            {t('nav.tools')}
          </Link>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              startTour();
            }}
            className="w-full min-h-[42px] flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#1F1F1F] dark:text-[#ECECEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
          >
            <Compass className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            {t('nav.guide')}
          </button>

          <div className="my-1 border-t border-[#E9E9E7] dark:border-[#2F2F2F]" />

          <Link
            to="/settings"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="w-full min-h-[42px] flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-[#1F1F1F] dark:text-[#ECECEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
          >
            <Settings className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
            {t('nav.settings')}
          </Link>
        </div>
      )}
    </div>
  );
}
