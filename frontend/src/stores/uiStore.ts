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

interface UIState {
  theme: 'dark' | 'light';
  privacyBlur: boolean;
  pinLocked: boolean;
  sidebarCollapsed: boolean;
  activeQuickAction: QuickActionType;
  quickActionMenuOpen: boolean;
  fabMode: FabMode;
  fabLayout: FabLayout;
  fabActions: QuickActionKey[];
  toggleTheme: () => void;
  togglePrivacyBlur: () => void;
  setPinLocked: (locked: boolean) => void;
  toggleSidebar: () => void;
  setQuickActionMenuOpen: (open: boolean) => void;
  openQuickAction: (action: QuickActionType) => void;
  setFabMode: (mode: FabMode) => void;
  setFabLayout: (layout: FabLayout) => void;
  toggleFabAction: (action: QuickActionKey) => void;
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

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      theme: 'dark',
      privacyBlur: false,
      pinLocked: false,
      sidebarCollapsed: false,
      activeQuickAction: null,
      quickActionMenuOpen: false,
      fabMode: 'contextual',
      fabLayout: 'auto',
      fabActions: ['transaction', 'receipt', 'idea', 'note'],
      toggleTheme: () =>
        set((state) => {
          const next = state.theme === 'dark' ? 'light' : 'dark';
          applyThemeToDom(next);
          return { theme: next };
        }),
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
            return state; // Keep at least 1 action
          }
          const next = exists
            ? state.fabActions.filter((a) => a !== action)
            : [...state.fabActions, action];
          return { fabActions: next };
        }),
    }),
    {
      name: 'assisthantu-ui',
      partialize: (state) => ({
        theme: state.theme,
        privacyBlur: state.privacyBlur,
        sidebarCollapsed: state.sidebarCollapsed,
        fabMode: state.fabMode,
        fabLayout: state.fabLayout,
        fabActions: state.fabActions,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) applyThemeToDom(state.theme);
      },
    },
  ),
);
