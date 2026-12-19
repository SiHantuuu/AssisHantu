import { useEffect, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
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
import { apiFetch } from '@/api/client';
import {
  useUIStore,
  type FeatureFlags,
  type QuickActionKey,
} from '@/stores/uiStore';
import { QUICK_ACTION_META, QuickActionSheet } from '@/components/QuickActionSheet';
import { PinLockModal } from '@/components/PinLockModal';

type NavModuleKey = 'home' | 'money' | 'stocks' | 'calendar' | 'workspace';

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ to: string; label: string; icon: typeof Home; moduleKey: NavModuleKey }>;
}> = [
  {
    label: 'Ringkasan',
    items: [{ to: '/', label: 'Home', icon: Home, moduleKey: 'home' }],
  },
  {
    label: 'Keuangan',
    items: [
      { to: '/money', label: 'Money', icon: Wallet, moduleKey: 'money' },
      { to: '/stocks', label: 'Stocks', icon: TrendingUp, moduleKey: 'stocks' },
    ],
  },
  {
    label: 'Produktivitas',
    items: [
      { to: '/calendar', label: 'Calendar', icon: CalendarDays, moduleKey: 'calendar' },
      { to: '/workspace', label: 'Workspace', icon: FolderKanban, moduleKey: 'workspace' },
    ],
  },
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
  const featureFlags = useUIStore((s) => s.featureFlags);
  const setFeatureFlags = useUIStore((s) => s.setFeatureFlags);

  // Sync user's custom feature flags from backend settings across devices
  const { data: serverSettings } = useQuery({
    queryKey: ['app-settings'],
    queryFn: () =>
      apiFetch<{ feature_flags?: Partial<FeatureFlags> }>('/settings'),
    staleTime: 60_000,
  });

  useEffect(() => {
    if (serverSettings?.feature_flags) {
      setFeatureFlags(serverSettings.feature_flags);
    }
  }, [serverSettings, setFeatureFlags]);

  const isModuleEnabled = (key: NavModuleKey) => {
    if (key === 'home') return true;
    return featureFlags[key];
  };

  const visibleNavGroups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((item) => isModuleEnabled(item.moduleKey)),
  })).filter((g) => g.items.length > 0);

  const visibleMobileNavItems = visibleNavGroups.flatMap((g) => g.items);

  const isQuickActionAllowed = (key: QuickActionKey): boolean => {
    if (key === 'transaction' || key === 'receipt') return featureFlags.money;
    if (key === 'split') return featureFlags.money && featureFlags.money_split_debts;
    if (key === 'stock_add') return featureFlags.stocks;
    if (key === 'event_add') return featureFlags.calendar;
    if (key === 'period_add') return featureFlags.calendar && featureFlags.period_tracker;
    if (key === 'idea') return featureFlags.workspace && featureFlags.idea_vault;
    if (key === 'note') return featureFlags.workspace;
    return true;
  };

  const allowedFabActions = fabActions.filter(isQuickActionAllowed);

  const getEffectiveMobileActions = (): QuickActionKey[] => {
    if (fabMode === 'hidden') return [];
    if (fabMode === 'home_only') {
      return location.pathname === '/' ? allowedFabActions : [];
    }
    if (location.pathname.startsWith('/money')) {
      return (['transaction', 'receipt', 'split'] as QuickActionKey[]).filter(isQuickActionAllowed);
    }
    if (location.pathname.startsWith('/stocks')) {
      return (['stock_add'] as QuickActionKey[]).filter(isQuickActionAllowed);
    }
    if (location.pathname.startsWith('/calendar')) {
      return (['event_add', 'period_add'] as QuickActionKey[]).filter(isQuickActionAllowed);
    }
    if (location.pathname.startsWith('/workspace')) {
      return (['note', 'idea'] as QuickActionKey[]).filter(isQuickActionAllowed);
    }
    if (location.pathname.startsWith('/settings')) return [];
    return allowedFabActions;
  };

  const mobileActions = getEffectiveMobileActions();

  const triggerAction = (key: QuickActionKey) => {
    const meta = QUICK_ACTION_META[key];
    openQuickAction(key);
    navigate(meta.route);
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#FFFFFF] text-[#1F1F1F] dark:bg-[#191919] dark:text-[#ECECEC] flex">
      <aside
        aria-label="Navigasi utama"
        className={`hidden md:flex flex-col justify-between border-r border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] transition-[width] duration-200 sticky top-0 h-screen shrink-0 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-60'
        }`}
      >
        <div className="p-3 space-y-5 overflow-y-auto">
          <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between px-1.5'}`}>
            {!sidebarCollapsed && (
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src="/pwa-192x192.png?v=3"
                  alt=""
                  width={24}
                  height={24}
                  className="h-6 w-6 rounded-md object-cover shrink-0"
                />
                <span className="text-sm font-semibold tracking-tight truncate">AssistHantu</span>
              </div>
            )}
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
              aria-expanded={!sidebarCollapsed}
              title={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#5C5C57] dark:text-[#9B9B97] hover:bg-black/5 dark:hover:bg-white/10 active:bg-black/10 dark:active:bg-white/15 transition-colors"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setQuickActionMenuOpen(true)}
            aria-label="Aksi Cepat"
            title="Aksi Cepat"
            className="w-full h-10 flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF] px-3 text-sm font-medium text-white transition-colors"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!sidebarCollapsed && <span>Aksi Cepat</span>}
          </button>

          <nav className="space-y-4">
            {visibleNavGroups.map((group) => (
              <div key={group.label} className="space-y-1">
                {!sidebarCollapsed && (
                  <p className="px-2.5 text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                    {group.label}
                  </p>
                )}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      aria-label={item.label}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        `relative flex items-center ${
                          sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5'
                        } h-10 rounded-lg text-sm transition-colors ${
                          isActive
                            ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[#1F1F1F] dark:text-[#ECECEC] font-semibold'
                            : 'text-[#5C5C57] dark:text-[#9B9B97] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC]'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#2563EB] dark:bg-[#60A5FA]"
                            />
                          )}
                          <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                          {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        <div className="p-3 border-t border-[#E9E9E7] dark:border-[#2F2F2F] space-y-1">
          <button
            type="button"
            onClick={togglePrivacyBlur}
            aria-label={privacyBlur ? 'Nonaktifkan samarkan angka' : 'Samarkan angka sensitif'}
            aria-pressed={privacyBlur}
            title={privacyBlur ? 'Privasi Aktif' : 'Samarkan Angka'}
            className={`w-full h-10 flex items-center ${
              sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5'
            } rounded-lg text-sm text-[#5C5C57] dark:text-[#9B9B97] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC] transition-colors`}
          >
            {privacyBlur ? (
              <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {!sidebarCollapsed && (
              <span className="truncate">{privacyBlur ? 'Privasi Aktif' : 'Samarkan Angka'}</span>
            )}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Ubah ke Light Mode' : 'Ubah ke Dark Mode'}
            title={theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
            className={`w-full h-10 flex items-center ${
              sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5'
            } rounded-lg text-sm text-[#5C5C57] dark:text-[#9B9B97] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC] transition-colors`}
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {!sidebarCollapsed && (
              <span className="truncate">{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
            )}
          </button>

          <NavLink
            to="/settings"
            aria-label="Settings"
            title={sidebarCollapsed ? 'Settings' : undefined}
            className={({ isActive }) =>
              `relative flex items-center ${
                sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5'
              } h-10 rounded-lg text-sm transition-colors ${
                isActive
                  ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[#1F1F1F] dark:text-[#ECECEC] font-semibold'
                  : 'text-[#5C5C57] dark:text-[#9B9B97] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#2563EB] dark:bg-[#60A5FA]"
                  />
                )}
                <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!sidebarCollapsed && <span className="truncate">Settings</span>}
              </>
            )}
          </NavLink>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden pt-safe px-4 pb-2.5 border-b border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#191919] sticky top-0 z-30 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/pwa-192x192.png?v=3"
              alt=""
              width={24}
              height={24}
              className="h-6 w-6 rounded-md object-cover shrink-0"
            />
            <span className="text-sm font-semibold tracking-tight truncate">AssistHantu</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={togglePrivacyBlur}
              aria-label={privacyBlur ? 'Nonaktifkan samarkan angka' : 'Samarkan angka sensitif'}
              aria-pressed={privacyBlur}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[#5C5C57] dark:text-[#9B9B97] hover:bg-black/5 dark:hover:bg-white/10 active:bg-black/10 dark:active:bg-white/15"
            >
              {privacyBlur ? (
                <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
              ) : (
                <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Ubah ke Light Mode' : 'Ubah ke Dark Mode'}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[#5C5C57] dark:text-[#9B9B97] hover:bg-black/5 dark:hover:bg-white/10 active:bg-black/10 dark:active:bg-white/15"
            >
              {theme === 'dark' ? (
                <Sun className="h-[18px] w-[18px]" aria-hidden="true" />
              ) : (
                <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
              )}
            </button>
            <NavLink
              to="/settings"
              aria-label="Settings"
              className={({ isActive }) =>
                `inline-flex h-11 w-11 items-center justify-center rounded-lg transition-colors ${
                  isActive
                    ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[#2563EB] dark:text-[#60A5FA]'
                    : 'text-[#5C5C57] dark:text-[#9B9B97] hover:bg-black/5 dark:hover:bg-white/10'
                }`
              }
            >
              <Settings className="h-[18px] w-[18px]" aria-hidden="true" />
            </NavLink>
          </div>
        </header>

        <main className="flex-1 min-w-0 max-w-5xl w-full mx-auto overflow-x-clip px-4 py-5 md:px-10 md:py-8 pb-[calc(7.5rem_+_max(0.75rem,env(safe-area-inset-bottom)))] md:pb-10">
          {children}
        </main>
      </div>

      {mobileActions.length === 1 &&
        (() => {
          const meta = QUICK_ACTION_META[mobileActions[0]];
          const Icon = meta.icon;
          return (
            <button
              type="button"
              onClick={() => triggerAction(meta.id)}
              aria-label={meta.label}
              className="md:hidden fixed right-4 bottom-[calc(4.375rem_+_max(0.75rem,env(safe-area-inset-bottom)))] z-40 h-12 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF] text-white shadow-md flex items-center gap-2 text-xs font-semibold transition-colors"
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{meta.shortLabel}</span>
            </button>
          );
        })()}

      {mobileActions.length === 2 && fabLayout !== 'sheet' && (
        <div className="md:hidden fixed right-4 bottom-[calc(4.375rem_+_max(0.75rem,env(safe-area-inset-bottom)))] z-40 flex items-center gap-2">
          {mobileActions.map((key) => {
            const meta = QUICK_ACTION_META[key];
            const Icon = meta.icon;
            return (
              <button
                key={key}
                type="button"
                onClick={() => triggerAction(key)}
                aria-label={meta.label}
                className="h-12 px-3.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF] text-white shadow-md flex items-center gap-1.5 text-xs font-semibold transition-colors"
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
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
          aria-label="Aksi Cepat"
          className="md:hidden fixed right-4 bottom-[calc(4.375rem_+_max(0.75rem,env(safe-area-inset-bottom)))] z-40 h-12 w-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF] text-white shadow-md flex items-center justify-center transition-colors"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
        </button>
      )}

      <nav
        aria-label="Navigasi bawah"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#191919] pb-safe px-2"
      >
        <div
          className="grid"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, visibleMobileNavItems.length)}, minmax(0, 1fr))`,
          }}
        >
          {visibleMobileNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `relative flex flex-col items-center justify-center min-h-[48px] py-1.5 text-[11px] transition-colors ${
                    isActive
                      ? 'text-[#2563EB] dark:text-[#60A5FA] font-semibold'
                      : 'text-[#5C5C57] dark:text-[#9B9B97] font-medium'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[#2563EB] dark:bg-[#60A5FA]"
                      />
                    )}
                    <Icon className="h-5 w-5 mb-0.5" aria-hidden="true" />
                    <span>{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>

      <QuickActionSheet
        actions={mobileActions.length > 0 ? mobileActions : allowedFabActions}
      />
      <PinLockModal />
    </div>
  );
}
