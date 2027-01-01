import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type QuickActionType =
  | 'transaction'
  | 'receipt'
  | 'split'
  | 'stock_add'
  | 'event_add'
  | 'period_add'
  | 'idea'
  | 'note'
  | null;
export type QuickActionKey = Exclude<QuickActionType, null>;
export type FabMode = 'contextual' | 'home_only' | 'hidden';
export type FabLayout = 'auto' | 'dual' | 'sheet';

export type AppLanguage = 'id' | 'en';

export type AppTemplateId =
  | 'all_in_one'
  | 'finance_focus'
  | 'wealth_investor'
  | 'productivity_career'
  | 'daily_life';

export type CustomNavItemId =
  | 'home'
  | 'money'
  | 'stocks'
  | 'calendar'
  | 'workspace'
  | 'tools'
  | 'relationship'
  | 'settings';

export interface UserProfile {
  nickname: string;
  bio: string;
  onboarded: boolean;
}

export interface FeatureFlags {
  money: boolean;
  stocks: boolean;
  calendar: boolean;
  workspace: boolean;
  period_tracker: boolean;
  career_tracker: boolean;
  idea_vault: boolean;
  money_investments: boolean;
  money_split_debts: boolean;
  money_goals: boolean;
  money_subscriptions: boolean;
}

export type FeatureFlagKey = keyof FeatureFlags;

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  money: true,
  stocks: true,
  calendar: true,
  workspace: true,
  period_tracker: true,
  career_tracker: true,
  idea_vault: true,
  money_investments: true,
  money_split_debts: true,
  money_goals: true,
  money_subscriptions: true,
};

interface UIState {
  theme: 'dark' | 'light';
  language: AppLanguage;
  privacyBlur: boolean;
  pinLocked: boolean;
  sidebarCollapsed: boolean;
  activeQuickAction: QuickActionType;
  quickActionMenuOpen: boolean;
  fabMode: FabMode;
  fabLayout: FabLayout;
  fabActions: QuickActionKey[];
  featureFlags: FeatureFlags;
  appTemplate: AppTemplateId;
  templateOnboarded: boolean;
  templateModalOpen: boolean;
  customMobileNav: CustomNavItemId[] | null;
  tourCompleted: boolean;
  tourActive: boolean;
  userProfile: UserProfile;
  profileModalOpen: boolean;
  toggleTheme: () => void;
  setLanguage: (language: AppLanguage) => void;
  togglePrivacyBlur: () => void;
  setPinLocked: (locked: boolean) => void;
  toggleSidebar: () => void;
  setQuickActionMenuOpen: (open: boolean) => void;
  openQuickAction: (action: QuickActionType) => void;
  setFabMode: (mode: FabMode) => void;
  setFabLayout: (layout: FabLayout) => void;
  toggleFabAction: (action: QuickActionKey) => void;
  setFabActions: (actions: QuickActionKey[]) => void;
  setFeatureFlag: (key: FeatureFlagKey, enabled: boolean) => void;
  setFeatureFlags: (flags: Partial<FeatureFlags>) => void;
  setAppTemplate: (template: AppTemplateId, onboarded?: boolean) => void;
  setTemplateModalOpen: (open: boolean) => void;
  setCustomMobileNav: (items: CustomNavItemId[] | null) => void;
  setTourCompleted: (completed: boolean) => void;
  startTour: () => void;
  stopTour: (markCompleted?: boolean) => void;
  setUserProfile: (profile: Partial<UserProfile>) => void;
  setProfileModalOpen: (open: boolean) => void;
}

function applyThemeToDom(theme: 'dark' | 'light') {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

function applyLanguageToDom(language: AppLanguage) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = language === 'en' ? 'en' : 'id';
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      theme: 'dark',
      language: 'id',
      privacyBlur: false,
      pinLocked: false,
      sidebarCollapsed: false,
      activeQuickAction: null,
      quickActionMenuOpen: false,
      fabMode: 'contextual',
      fabLayout: 'auto',
      fabActions: ['transaction', 'receipt', 'idea', 'note'],
      featureFlags: { ...DEFAULT_FEATURE_FLAGS },
      appTemplate: 'all_in_one',
      templateOnboarded: false,
      templateModalOpen: false,
      customMobileNav: null,
      tourCompleted: false,
      tourActive: false,
      userProfile: { nickname: '', bio: '', onboarded: false },
      profileModalOpen: false,
      toggleTheme: () =>
        set((state) => {
          const next = state.theme === 'dark' ? 'light' : 'dark';
          applyThemeToDom(next);
          return { theme: next };
        }),
      setLanguage: (language) => {
        applyLanguageToDom(language);
        set({ language });
      },
      togglePrivacyBlur: () => set((state) => ({ privacyBlur: !state.privacyBlur })),
      setPinLocked: (pinLocked) => set({ pinLocked }),
      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      setQuickActionMenuOpen: (quickActionMenuOpen) => set({ quickActionMenuOpen }),
      openQuickAction: (activeQuickAction) =>
        set({ activeQuickAction, quickActionMenuOpen: false }),
      setFabMode: (fabMode) => set({ fabMode }),
      setFabLayout: (fabLayout) => set({ fabLayout }),
      toggleFabAction: (action) =>
        set((state) => {
          const exists = state.fabActions.includes(action);
          if (exists && state.fabActions.length <= 1) {
            return state;
          }
          const next = exists
            ? state.fabActions.filter((a) => a !== action)
            : [...state.fabActions, action];
          return { fabActions: next };
        }),
      setFabActions: (fabActions) => set({ fabActions }),
      setFeatureFlag: (key, enabled) =>
        set((state) => ({
          featureFlags: { ...state.featureFlags, [key]: enabled },
        })),
      setFeatureFlags: (flags) =>
        set((state) => ({
          featureFlags: { ...DEFAULT_FEATURE_FLAGS, ...state.featureFlags, ...flags },
        })),
      setAppTemplate: (appTemplate, onboarded) =>
        set((state) => ({
          appTemplate,
          templateOnboarded: onboarded !== undefined ? onboarded : state.templateOnboarded,
        })),
      setTemplateModalOpen: (templateModalOpen) => set({ templateModalOpen }),
      setCustomMobileNav: (customMobileNav) => set({ customMobileNav }),
      setTourCompleted: (tourCompleted) => set({ tourCompleted }),
      startTour: () => set({ tourActive: true }),
      stopTour: (markCompleted = true) =>
        set((state) => ({
          tourActive: false,
          tourCompleted: markCompleted ? true : state.tourCompleted,
        })),
      setUserProfile: (profile) =>
        set((state) => ({
          userProfile: { ...state.userProfile, ...profile },
        })),
      setProfileModalOpen: (profileModalOpen) => set({ profileModalOpen }),
    }),
    {
      name: 'assisthantu-ui',
      partialize: (state) => ({
        theme: state.theme,
        language: state.language,
        privacyBlur: state.privacyBlur,
        sidebarCollapsed: state.sidebarCollapsed,
        fabMode: state.fabMode,
        fabLayout: state.fabLayout,
        fabActions: state.fabActions,
        featureFlags: state.featureFlags,
        appTemplate: state.appTemplate,
        templateOnboarded: state.templateOnboarded,
        customMobileNav: state.customMobileNav,
        tourCompleted: state.tourCompleted,
        userProfile: state.userProfile,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyThemeToDom(state.theme);
          applyLanguageToDom(state.language ?? 'id');
          state.featureFlags = { ...DEFAULT_FEATURE_FLAGS, ...(state.featureFlags ?? {}) };
          if (!state.appTemplate) {
            state.appTemplate = 'all_in_one';
          }
          if (!state.language) {
            state.language = 'id';
          }
        }
      },
    },
  ),
);
