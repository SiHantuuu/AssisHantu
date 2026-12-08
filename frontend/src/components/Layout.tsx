import type { ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FolderKanban,
  Home,
  Moon,
  Plus,
  Settings,
  Sun,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useUIStore, type QuickActionKey } from '@/stores/uiStore';
import { QUICK_ACTION_META, QuickActionSheet } from '@/components/QuickActionSheet';
import { PinLockModal } from '@/components/PinLockModal';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/money', label: 'Money', icon: Wallet },
  { to: '/stocks', label: 'Stocks', icon: TrendingUp },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/workspace', label: 'Workspace', icon: FolderKanban },
];

export function Layout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();

  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const privacyBlur = useUIStore((s) => s.privacyBlur);
  const togglePrivacyBlur = useUIStore((s) => s.togglePrivacyBlur);
  const sidebarCollapsed = useUIStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);
  const setQuickActionMenuOpen = useUIStore((s) => s.setQuickActionMenuOpen);
  const openQuickAction = useUIStore((s) => s.openQuickAction);
  const fabMode = useUIStore((s) => s.fabMode);
  const fabLayout = useUIStore((s) => s.fabLayout);
  const fabActions = useUIStore((s) => s.fabActions);

  const getEffectiveMobileActions = (): QuickActionKey[] => {
    if (fabMode === 'hidden') return [];
    if (fabMode === 'home_only') {
      return location.pathname === '/' ? fabActions : [];
    }
    // contextual: each page has its own tailored quick actions
    if (location.pathname.startsWith('/money')) return ['transaction', 'receipt', 'split'];
    if (location.pathname.startsWith('/stocks')) return ['stock_add'];
    if (location.pathname.startsWith('/calendar')) return ['event_add', 'period_add'];
    if (location.pathname.startsWith('/workspace')) return ['note', 'idea'];
    if (location.pathname.startsWith('/settings')) return [];
    return fabActions;
  };

  const mobileActions = getEffectiveMobileActions();

  const triggerAction = (key: QuickActionKey) => {
    const meta = QUICK_ACTION_META[key];
    openQuickAction(key);
    navigate(meta.route);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-zinc-950 dark:text-zinc-100 flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col justify-between border-r border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 transition-all duration-200 sticky top-0 h-screen ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="p-4 space-y-6">
          <div className="flex items-center justify-between">
            {!sidebarCollapsed && (
              <span className="text-lg font-bold tracking-tight">AssistHantu</span>
            )}
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Toggle sidebar"
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
            >
              {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setQuickActionMenuOpen(true)}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 dark:bg-indigo-500 py-2.5 px-3 text-sm font-medium text-white hover:bg-indigo-500 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {!sidebarCollapsed && <span>Quick Action</span>}
          </button>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                        : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
                    }`
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  {!sidebarCollapsed && <span>{item.label}</span>}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-zinc-800 space-y-1">
          <button
            type="button"
            onClick={togglePrivacyBlur}
            className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            {privacyBlur ? <EyeOff className="h-4 w-4 shrink-0" /> : <Eye className="h-4 w-4 shrink-0" />}
            {!sidebarCollapsed && <span>{privacyBlur ? 'Privasi Aktif' : 'Samarkan Angka'}</span>}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 shrink-0" /> : <Moon className="h-4 w-4 shrink-0" />}
            {!sidebarCollapsed && <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>}
          </button>

          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${
                isActive
                  ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-medium'
                  : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`
            }
          >
            <Settings className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && <span>Settings</span>}
          </NavLink>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Top Bar */}
        <header className="md:hidden pt-safe px-4 pb-3 border-b border-slate-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md sticky top-0 z-30 flex items-center justify-between">
          <span className="text-base font-bold tracking-tight">AssistHantu</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={togglePrivacyBlur}
              aria-label="Toggle privacy blur"
              className="rounded-xl p-2 text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
            >
              {privacyBlur ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="rounded-xl p-2 text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <NavLink
              to="/settings"
              aria-label="Settings"
              className="rounded-xl p-2 text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
            >
              <Settings className="h-4 w-4" />
            </NavLink>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 md:px-8 md:py-6 pb-28 md:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Custom Floating Action Button(s) */}
      {mobileActions.length === 1 && (
        (() => {
          const meta = QUICK_ACTION_META[mobileActions[0]];
          const Icon = meta.icon;
          return (
            <button
              type="button"
              onClick={() => triggerAction(meta.id)}
              aria-label={meta.label}
              className="md:hidden fixed right-4 bottom-20 z-40 h-13 px-4 rounded-2xl bg-indigo-600 dark:bg-indigo-500 text-white shadow-lg shadow-indigo-500/30 flex items-center gap-2 text-xs font-semibold active:scale-95 transition-transform"
            >
              <Icon className="h-5 w-5" />
              <span>{meta.shortLabel}</span>
            </button>
          );
        })()
      )}

      {mobileActions.length === 2 && fabLayout !== 'sheet' && (
        <div className="md:hidden fixed right-4 bottom-20 z-40 flex items-center gap-2">
          {mobileActions.map((key) => {
            const meta = QUICK_ACTION_META[key];
            const Icon = meta.icon;
            return (
              <button
                key={key}
                type="button"
                onClick={() => triggerAction(key)}
                aria-label={meta.label}
                className="h-12 px-3.5 rounded-2xl bg-indigo-600 dark:bg-indigo-500 text-white shadow-lg shadow-indigo-500/25 flex items-center gap-1.5 text-xs font-semibold active:scale-95 transition-transform"
              >
                <Icon className="h-4 w-4" />
                <span>{meta.shortLabel}</span>
              </button>
            );
          })}
        </div>
      )}

      {(mobileActions.length >= 3 || (mobileActions.length === 2 && fabLayout === 'sheet')) && (
        <button
          type="button"
          onClick={() => setQuickActionMenuOpen(true)}
          aria-label="Quick Action"
          className="md:hidden fixed right-4 bottom-20 z-40 h-13 w-13 rounded-2xl bg-indigo-600 dark:bg-indigo-500 text-white shadow-lg shadow-indigo-500/30 flex items-center justify-center active:scale-95 transition-transform"
        >
          <Plus className="h-6 w-6" />
        </button>
      )}

      {/* Mobile Fixed Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md pb-safe px-2">
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center py-2 text-[11px] font-medium transition-colors ${
                    isActive
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-500 dark:text-zinc-400'
                  }`
                }
              >
                <Icon className="h-5 w-5 mb-0.5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      <QuickActionSheet actions={mobileActions.length > 0 ? mobileActions : fabActions} />
      <PinLockModal />
    </div>
  );
}
