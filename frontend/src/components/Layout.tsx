import { useEffect, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Globe,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { apiFetch } from '@/api/client';
import { GlobalSearchModal } from '@/components/GlobalSearchModal';
import { HeaderQuickMenu } from '@/components/HeaderQuickMenu';
import { OfflineBanner } from '@/components/OfflineBanner';
import { OnboardingTour } from '@/components/OnboardingTour';
import { PinLockModal } from '@/components/PinLockModal';
import { ProfileOnboardingModal } from '@/components/ProfileOnboardingModal';
import { QUICK_ACTION_META, QuickActionSheet } from '@/components/QuickActionSheet';
import { TemplateOnboardingModal } from '@/components/TemplateOnboardingModal';
import { WhatsNewModal } from '@/components/WhatsNewModal';
import { hasUnseenUpdate } from '@/lib/changelog';
import { resolveCustomNavItems } from '@/lib/customNav';
import { localizeNavLabel, useT } from '@/lib/i18n';
import {
  getAppTemplateConfig,
  isTemplateNavItemActive,
  type TemplateNavItem,
} from '@/lib/appTemplates';
import {
  useUIStore,
  type AppTemplateId,
  type FeatureFlags,
  type QuickActionKey,
  type UserProfile,
} from '@/stores/uiStore';

interface LayoutSettingsResponse {
  feature_flags?: Partial<FeatureFlags>;
  app_template?: {
    id?: AppTemplateId;
    onboarded?: boolean;
  };
  user_profile?: Partial<UserProfile>;
}

export function Layout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();

  const theme = useUIStore((s) => s.theme);
  const language = useUIStore((s) => s.language);
  const setLanguage = useUIStore((s) => s.setLanguage);
  const { t } = useT();
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const privacyBlur = useUIStore((s) => s.privacyBlur);
  const togglePrivacyBlur = useUIStore((s) => s.togglePrivacyBlur);
  const pinLocked = useUIStore((s) => s.pinLocked);
  const sidebarCollapsed = useUIStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);
  const setQuickActionMenuOpen = useUIStore((s) => s.setQuickActionMenuOpen);
  const openQuickAction = useUIStore((s) => s.openQuickAction);
  const fabMode = useUIStore((s) => s.fabMode);
  const fabLayout = useUIStore((s) => s.fabLayout);
  const fabActions = useUIStore((s) => s.fabActions);
  const featureFlags = useUIStore((s) => s.featureFlags);
  const setFeatureFlags = useUIStore((s) => s.setFeatureFlags);
  const appTemplate = useUIStore((s) => s.appTemplate);
  const setAppTemplate = useUIStore((s) => s.setAppTemplate);
  const templateOnboarded = useUIStore((s) => s.templateOnboarded);
  const templateModalOpen = useUIStore((s) => s.templateModalOpen);
  const setTemplateModalOpen = useUIStore((s) => s.setTemplateModalOpen);
  const customMobileNav = useUIStore((s) => s.customMobileNav);
  const tourCompleted = useUIStore((s) => s.tourCompleted);
  const tourActive = useUIStore((s) => s.tourActive);
  const startTour = useUIStore((s) => s.startTour);
  const setUserProfile = useUIStore((s) => s.setUserProfile);
  const profileModalOpen = useUIStore((s) => s.profileModalOpen);
  const setProfileModalOpen = useUIStore((s) => s.setProfileModalOpen);

  const [autoPromptedThisSession, setAutoPromptedThisSession] = useState(false);
  const [profilePromptedThisSession, setProfilePromptedThisSession] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(() => hasUnseenUpdate());

  useEffect(() => {
    const onOpenWhatsNew = () => setWhatsNewOpen(true);
    window.addEventListener('assisthantu:open-whats-new', onOpenWhatsNew);
    return () => window.removeEventListener('assisthantu:open-whats-new', onOpenWhatsNew);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Sync user's custom feature flags & active app template across devices
  const { data: serverSettings } = useQuery({
    queryKey: ['app-settings'],
    queryFn: () => apiFetch<LayoutSettingsResponse>('/settings'),
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!serverSettings) return;
    if (serverSettings.feature_flags) {
      setFeatureFlags(serverSettings.feature_flags);
    }
    if (serverSettings.app_template?.id) {
      setAppTemplate(serverSettings.app_template.id, Boolean(serverSettings.app_template.onboarded));
    }
    if (serverSettings.user_profile) {
      setUserProfile({
        nickname: serverSettings.user_profile.nickname ?? '',
        bio: serverSettings.user_profile.bio ?? '',
        onboarded: Boolean(serverSettings.user_profile.onboarded),
      });
    }
    if (
      serverSettings.user_profile &&
      !serverSettings.user_profile.onboarded &&
      !profilePromptedThisSession &&
      !pinLocked
    ) {
      setProfilePromptedThisSession(true);
      setProfileModalOpen(true);
    } else if (
      serverSettings.app_template &&
      !serverSettings.app_template.onboarded &&
      !autoPromptedThisSession &&
      !pinLocked &&
      !profileModalOpen
    ) {
      setAutoPromptedThisSession(true);
      setTemplateModalOpen(true);
    }
  }, [
    serverSettings,
    autoPromptedThisSession,
    profilePromptedThisSession,
    pinLocked,
    profileModalOpen,
    setFeatureFlags,
    setAppTemplate,
    setTemplateModalOpen,
    setUserProfile,
    setProfileModalOpen,
  ]);

  useEffect(() => {
    if (
      tourCompleted ||
      !templateOnboarded ||
      templateModalOpen ||
      profileModalOpen ||
      searchOpen ||
      pinLocked
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      startTour();
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    tourCompleted,
    templateOnboarded,
    templateModalOpen,
    profileModalOpen,
    searchOpen,
    pinLocked,
    startTour,
  ]);

  const templateConfig = getAppTemplateConfig(appTemplate);

  const isNavItemVisible = (item: TemplateNavItem): boolean => {
    if (!item.requiresFlag) return true;
    return featureFlags[item.requiresFlag];
  };

  const visibleNavGroups = templateConfig.sidebarGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(isNavItemVisible),
    }))
    .filter((group) => group.items.length > 0);

  const baseMobileNavItems = customMobileNav
    ? resolveCustomNavItems(customMobileNav)
    : templateConfig.mobileNavItems;
  const visibleMobileNavItems = baseMobileNavItems.filter(isNavItemVisible);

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
          <div
            className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between px-1.5'}`}
          >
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
                {templateConfig.brandBadge && (
                  <span className="rounded-md bg-[#2563EB]/10 px-1.5 py-0.5 text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] shrink-0">
                    {templateConfig.brandBadge}
                  </span>
                )}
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
            data-tour="tour-fab"
            onClick={() => setQuickActionMenuOpen(true)}
            aria-label="Aksi Cepat"
            title="Aksi Cepat"
            className="w-full h-10 flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF] px-3 text-sm font-medium text-white transition-colors"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!sidebarCollapsed && <span>{t('nav.quickAction')}</span>}
          </button>

          <button
            type="button"
            data-tour="tour-header-search"
            onClick={() => setSearchOpen(true)}
            aria-label={t('nav.globalSearch')}
            title={`${t('common.search')} (Ctrl+K)`}
            className={`w-full h-9 flex items-center ${
              sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-2.5'
            } rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#191919] text-xs text-[#5C5C57] dark:text-[#9B9B97] hover:border-[#2563EB]/40 transition-colors`}
          >
            <span className="inline-flex items-center gap-2">
              <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {!sidebarCollapsed && <span>{t('common.search')}...</span>}
            </span>
            {!sidebarCollapsed && (
              <kbd className="rounded border border-[#E9E9E7] dark:border-[#2F2F2F] px-1.5 py-0.5 text-[11px]">
                Ctrl K
              </kbd>
            )}
          </button>

          <nav data-tour="tour-bottom-nav" className="space-y-4">
            {visibleNavGroups.map((group) => (
              <div key={group.label} className="space-y-1">
                {!sidebarCollapsed && (
                  <p className="px-2.5 text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                    {localizeNavLabel(group.label, language)}
                  </p>
                )}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const itemLabel = localizeNavLabel(item.label, language);
                  const isActive = isTemplateNavItemActive(item, location.pathname, location.search);
                  return (
                    <Link
                      key={`${item.to}-${item.label}`}
                      to={item.to}
                      data-tour={`tour-nav-${item.to}`}
                      aria-label={itemLabel}
                      aria-current={isActive ? 'page' : undefined}
                      title={sidebarCollapsed ? itemLabel : undefined}
                      className={`relative flex items-center ${
                        sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5'
                      } h-10 rounded-lg text-sm transition-colors ${
                        isActive
                          ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[#1F1F1F] dark:text-[#ECECEC] font-semibold'
                          : 'text-[#5C5C57] dark:text-[#9B9B97] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC]'
                      }`}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#2563EB] dark:bg-[#60A5FA]"
                        />
                      )}
                      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                      {!sidebarCollapsed && <span className="truncate">{itemLabel}</span>}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        <div className="p-3 border-t border-[#E9E9E7] dark:border-[#2F2F2F] space-y-1">
          <button
            type="button"
            onClick={() => setLanguage(language === 'id' ? 'en' : 'id')}
            aria-label={language === 'id' ? 'Ganti ke English' : 'Switch to Bahasa Indonesia'}
            title={sidebarCollapsed ? (language === 'id' ? 'Bahasa: ID' : 'Language: EN') : undefined}
            className={`w-full h-10 flex items-center ${
              sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5'
            } rounded-lg text-sm text-[#5C5C57] dark:text-[#9B9B97] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC] transition-colors`}
          >
            <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!sidebarCollapsed && (
              <span className="truncate">{language === 'id' ? 'Bahasa: ID' : 'Language: EN'}</span>
            )}
          </button>

          <button
            type="button"
            onClick={togglePrivacyBlur}
            aria-label={privacyBlur ? t('nav.privacyShow') : t('nav.privacyHide')}
            aria-pressed={privacyBlur}
            title={privacyBlur ? t('nav.privacyShow') : t('nav.privacyHide')}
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
              <span className="truncate">
                {privacyBlur ? t('nav.privacyShow') : t('nav.privacyHide')}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? t('nav.lightMode') : t('nav.darkMode')}
            title={theme === 'dark' ? t('nav.lightMode') : t('nav.darkMode')}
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
              <span className="truncate">
                {theme === 'dark' ? t('nav.lightMode') : t('nav.darkMode')}
              </span>
            )}
          </button>

          <NavLink
            to="/settings"
            data-tour="tour-header-menu"
            aria-label={t('nav.settings')}
            title={sidebarCollapsed ? t('nav.settings') : undefined}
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
                {!sidebarCollapsed && <span className="truncate">{t('nav.settings')}</span>}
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
            {templateConfig.brandBadge && (
              <span className="rounded-md bg-[#2563EB]/10 px-1.5 py-0.5 text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] shrink-0">
                {templateConfig.brandBadge}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-tour="tour-header-search"
              onClick={() => setSearchOpen(true)}
              aria-label="Pencarian global"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[#5C5C57] dark:text-[#9B9B97] hover:bg-black/5 dark:hover:bg-white/10 active:bg-black/10 dark:active:bg-white/15"
            >
              <Search className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
            <HeaderQuickMenu />
          </div>
        </header>

        <main className="flex-1 min-w-0 max-w-5xl w-full mx-auto overflow-x-clip px-4 py-5 md:px-10 md:py-8 pb-[calc(7.5rem_+_max(0.75rem,env(safe-area-inset-bottom)))] md:pb-10">
          <OfflineBanner />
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
              data-tour="tour-fab"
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
          data-tour="tour-fab"
          onClick={() => setQuickActionMenuOpen(true)}
          aria-label="Aksi Cepat"
          className="md:hidden fixed right-4 bottom-[calc(4.375rem_+_max(0.75rem,env(safe-area-inset-bottom)))] z-40 h-12 w-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF] text-white shadow-md flex items-center justify-center transition-colors"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
        </button>
      )}

      {visibleMobileNavItems.length > 0 && (
        <nav
          aria-label="Navigasi bawah"
          data-tour="tour-bottom-nav"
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
              const isActive = isTemplateNavItemActive(item, location.pathname, location.search);
              return (
                <Link
                  key={`${item.to}-${item.label}`}
                  to={item.to}
                  data-tour={`tour-nav-${item.to}`}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex flex-col items-center justify-center min-h-[48px] py-1.5 text-[11px] transition-colors ${
                    isActive
                      ? 'text-[#2563EB] dark:text-[#60A5FA] font-semibold'
                      : 'text-[#5C5C57] dark:text-[#9B9B97] font-medium'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[#2563EB] dark:bg-[#60A5FA]"
                    />
                  )}
                  <Icon className="h-5 w-5 mb-0.5" aria-hidden="true" />
                  <span className="truncate max-w-full px-0.5">
                    {localizeNavLabel(item.label, language)}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      <QuickActionSheet
        actions={mobileActions.length > 0 ? mobileActions : allowedFabActions}
      />
      <PinLockModal />
      <TemplateOnboardingModal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
      />
      <ProfileOnboardingModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />
      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      {/* Keep navigation tour and onboarding ahead of Update Baru so nothing covers the tour */}
      <WhatsNewModal
        open={
          whatsNewOpen &&
          !pinLocked &&
          !tourActive &&
          !profileModalOpen &&
          !templateModalOpen &&
          !searchOpen &&
          tourCompleted
        }
        onClose={() => setWhatsNewOpen(false)}
      />
      <OnboardingTour />
    </div>
  );
}
