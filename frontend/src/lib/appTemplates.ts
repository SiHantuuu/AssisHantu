import {
  BarChart3,
  Briefcase,
  CalendarDays,
  FileText,
  FolderKanban,
  Heart,
  Home,
  Landmark,
  Layers,
  Lightbulb,
  PieChart,
  Receipt,
  Repeat,
  ShieldCheck,
  CalendarCheck,
  Target,
  TrendingUp,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import {
  DEFAULT_FEATURE_FLAGS,
  type AppTemplateId,
  type FeatureFlagKey,
  type FeatureFlags,
  type QuickActionKey,
} from '@/stores/uiStore';

export interface TemplateNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  matchPath: string;
  matchTabs?: string[];
  requiresFlag?: FeatureFlagKey;
}

export interface TemplateNavGroup {
  label: string;
  items: TemplateNavItem[];
}

export interface AppTemplateConfig {
  id: AppTemplateId;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  brandBadge: string | null;
  icon: LucideIcon;
  defaultRoute: string;
  featureFlags: FeatureFlags;
  recommendedFabActions: QuickActionKey[];
  navPreview: string[];
  sidebarGroups: TemplateNavGroup[];
  mobileNavItems: TemplateNavItem[];
}

export const APP_TEMPLATES: AppTemplateConfig[] = [
  {
    id: 'finance_focus',
    name: 'Fokus Keuangan',
    shortName: 'Keuangan',
    tagline: 'Berubah total jadi aplikasi pengelola keuangan lengkap',
    description:
      'BottomNav & Sidebar langsung dipecah ke Dompet, Transaksi, Budget, Rencana (Goals, Langganan, Split & Utang, Investasi), dan Laporan.',
    brandBadge: 'Finance',
    icon: Wallet,
    defaultRoute: '/money?tab=overview',
    featureFlags: {
      money: true,
      stocks: false,
      calendar: false,
      workspace: false,
      period_tracker: false,
      career_tracker: false,
      idea_vault: false,
      money_investments: true,
      money_split_debts: true,
      money_goals: true,
      money_subscriptions: true,
    },
    recommendedFabActions: ['transaction', 'receipt'],
    navPreview: ['Dompet', 'Transaksi', 'Budget', 'Rencana', 'Laporan'],
    sidebarGroups: [
      {
        label: 'Keuangan Utama',
        items: [
          {
            to: '/money?tab=overview',
            label: 'Dompet & Saldo',
            icon: Wallet,
            matchPath: '/money',
            matchTabs: ['overview', ''],
            requiresFlag: 'money',
          },
          {
            to: '/money?tab=transactions',
            label: 'Riwayat Transaksi',
            icon: Receipt,
            matchPath: '/money',
            matchTabs: ['transactions'],
            requiresFlag: 'money',
          },
          {
            to: '/money?tab=budgets',
            label: 'Budget Bulanan',
            icon: PieChart,
            matchPath: '/money',
            matchTabs: ['budgets'],
            requiresFlag: 'money',
          },
          {
            to: '/money?tab=reports',
            label: 'Laporan & Grafik',
            icon: BarChart3,
            matchPath: '/money',
            matchTabs: ['reports'],
            requiresFlag: 'money',
          },
        ],
      },
      {
        label: 'Perencanaan & Tagihan',
        items: [
          {
            to: '/money?tab=subscriptions',
            label: 'Langganan',
            icon: Repeat,
            matchPath: '/money',
            matchTabs: ['subscriptions'],
            requiresFlag: 'money_subscriptions',
          },
          {
            to: '/money?tab=goals',
            label: 'Goals & Planner',
            icon: Target,
            matchPath: '/money',
            matchTabs: ['goals'],
            requiresFlag: 'money_goals',
          },
          {
            to: '/money?tab=split',
            label: 'Split & Utang',
            icon: Users,
            matchPath: '/money',
            matchTabs: ['split'],
            requiresFlag: 'money_split_debts',
          },
          {
            to: '/money?tab=investments',
            label: 'Investasi Tetap',
            icon: Landmark,
            matchPath: '/money',
            matchTabs: ['investments'],
            requiresFlag: 'money_investments',
          },
        ],
      },
    ],
    mobileNavItems: [
      {
        to: '/money?tab=overview',
        label: 'Dompet',
        icon: Wallet,
        matchPath: '/money',
        matchTabs: ['overview', ''],
        requiresFlag: 'money',
      },
      {
        to: '/money?tab=transactions',
        label: 'Transaksi',
        icon: Receipt,
        matchPath: '/money',
        matchTabs: ['transactions'],
        requiresFlag: 'money',
      },
      {
        to: '/money?tab=budgets',
        label: 'Budget',
        icon: PieChart,
        matchPath: '/money',
        matchTabs: ['budgets'],
        requiresFlag: 'money',
      },
      {
        to: '/money?tab=goals',
        label: 'Rencana',
        icon: Target,
        matchPath: '/money',
        matchTabs: ['goals', 'subscriptions', 'split', 'investments'],
        requiresFlag: 'money',
      },
      {
        to: '/money?tab=reports',
        label: 'Laporan',
        icon: BarChart3,
        matchPath: '/money',
        matchTabs: ['reports'],
        requiresFlag: 'money',
      },
    ],
  },
  {
    id: 'wealth_investor',
    name: 'Keuangan & Saham',
    shortName: 'Wealth',
    tagline: 'Fokus atur arus kas, aset tetap, dan watchlist saham IDX',
    description:
      'Menggabungkan manajemen dompet, transaksi, laporan arus kas, dan pemantauan grafik saham IDX tanpa distraksi modul lain.',
    brandBadge: 'Wealth',
    icon: TrendingUp,
    defaultRoute: '/',
    featureFlags: {
      money: true,
      stocks: true,
      calendar: false,
      workspace: false,
      period_tracker: false,
      career_tracker: false,
      idea_vault: false,
      money_investments: true,
      money_split_debts: true,
      money_goals: true,
      money_subscriptions: true,
    },
    recommendedFabActions: ['transaction', 'receipt'],
    navPreview: ['Ringkasan', 'Dompet', 'Transaksi', 'Saham', 'Laporan'],
    sidebarGroups: [
      {
        label: 'Ringkasan',
        items: [{ to: '/', label: 'Ringkasan Aset', icon: Home, matchPath: '/' }],
      },
      {
        label: 'Keuangan',
        items: [
          {
            to: '/money?tab=overview',
            label: 'Dompet & Saldo',
            icon: Wallet,
            matchPath: '/money',
            matchTabs: ['overview', ''],
            requiresFlag: 'money',
          },
          {
            to: '/money?tab=transactions',
            label: 'Transaksi',
            icon: Receipt,
            matchPath: '/money',
            matchTabs: ['transactions'],
            requiresFlag: 'money',
          },
          {
            to: '/money?tab=budgets',
            label: 'Budget & Langganan',
            icon: PieChart,
            matchPath: '/money',
            matchTabs: ['budgets', 'subscriptions', 'split'],
            requiresFlag: 'money',
          },
          {
            to: '/money?tab=goals',
            label: 'Goals & Investasi',
            icon: Target,
            matchPath: '/money',
            matchTabs: ['goals', 'investments'],
            requiresFlag: 'money',
          },
          {
            to: '/money?tab=reports',
            label: 'Laporan',
            icon: BarChart3,
            matchPath: '/money',
            matchTabs: ['reports'],
            requiresFlag: 'money',
          },
        ],
      },
      {
        label: 'Pasar Modal',
        items: [
          {
            to: '/stocks',
            label: 'Stocks & IDX',
            icon: TrendingUp,
            matchPath: '/stocks',
            requiresFlag: 'stocks',
          },
        ],
      },
    ],
    mobileNavItems: [
      { to: '/', label: 'Ringkasan', icon: Home, matchPath: '/' },
      {
        to: '/money?tab=overview',
        label: 'Dompet',
        icon: Wallet,
        matchPath: '/money',
        matchTabs: ['overview', '', 'budgets', 'subscriptions', 'goals', 'split', 'investments'],
        requiresFlag: 'money',
      },
      {
        to: '/money?tab=transactions',
        label: 'Transaksi',
        icon: Receipt,
        matchPath: '/money',
        matchTabs: ['transactions'],
        requiresFlag: 'money',
      },
      {
        to: '/stocks',
        label: 'Saham',
        icon: TrendingUp,
        matchPath: '/stocks',
        requiresFlag: 'stocks',
      },
      {
        to: '/money?tab=reports',
        label: 'Laporan',
        icon: BarChart3,
        matchPath: '/money',
        matchTabs: ['reports'],
        requiresFlag: 'money',
      },
    ],
  },
  {
    id: 'productivity_career',
    name: 'Produktivitas & Karier',
    shortName: 'Workspace',
    tagline: 'Fokus catatan tabel pintar, ide, lamaran kerja, dan kalender',
    description:
      'Menyembunyikan modul keuangan & saham agar fokus pada Notes, Idea Vault, Career Tracker, List Loker, dan Kalender.',
    brandBadge: 'Workspace',
    icon: Briefcase,
    defaultRoute: '/',
    featureFlags: {
      money: false,
      stocks: false,
      calendar: true,
      workspace: true,
      period_tracker: false,
      career_tracker: true,
      idea_vault: true,
      money_investments: false,
      money_split_debts: false,
      money_goals: false,
      money_subscriptions: false,
    },
    recommendedFabActions: ['note', 'idea'],
    navPreview: ['Home', 'Notes', 'Ide', 'Karier', 'Kalender'],
    sidebarGroups: [
      {
        label: 'Ringkasan',
        items: [{ to: '/', label: 'Home', icon: Home, matchPath: '/' }],
      },
      {
        label: 'Aktivitas',
        items: [
          {
            to: '/workspace?tab=notes',
            label: 'Notes Pintar',
            icon: FileText,
            matchPath: '/workspace',
            matchTabs: ['notes', ''],
            requiresFlag: 'workspace',
          },
          {
            to: '/workspace?tab=ideas',
            label: 'Idea Vault',
            icon: Lightbulb,
            matchPath: '/workspace',
            matchTabs: ['ideas'],
            requiresFlag: 'idea_vault',
          },
          {
            to: '/workspace?tab=career',
            label: 'Career Tracker',
            icon: Briefcase,
            matchPath: '/workspace',
            matchTabs: ['career'],
            requiresFlag: 'career_tracker',
          },
          {
            to: '/workspace?tab=listings',
            label: 'List Loker',
            icon: FolderKanban,
            matchPath: '/workspace',
            matchTabs: ['listings'],
            requiresFlag: 'career_tracker',
          },
        ],
      },
      {
        label: 'Jadwal',
        items: [
          {
            to: '/calendar',
            label: 'Calendar',
            icon: CalendarDays,
            matchPath: '/calendar',
            requiresFlag: 'calendar',
          },
        ],
      },
    ],
    mobileNavItems: [
      { to: '/', label: 'Home', icon: Home, matchPath: '/' },
      {
        to: '/workspace?tab=notes',
        label: 'Notes',
        icon: FileText,
        matchPath: '/workspace',
        matchTabs: ['notes', ''],
        requiresFlag: 'workspace',
      },
      {
        to: '/workspace?tab=ideas',
        label: 'Ide',
        icon: Lightbulb,
        matchPath: '/workspace',
        matchTabs: ['ideas'],
        requiresFlag: 'idea_vault',
      },
      {
        to: '/workspace?tab=career',
        label: 'Karier',
        icon: Briefcase,
        matchPath: '/workspace',
        matchTabs: ['career', 'listings'],
        requiresFlag: 'career_tracker',
      },
      {
        to: '/calendar',
        label: 'Kalender',
        icon: CalendarDays,
        matchPath: '/calendar',
        requiresFlag: 'calendar',
      },
    ],
  },
  {
    id: 'daily_life',
    name: 'Harian & Personal',
    shortName: 'Harian',
    tagline: 'Ringkas untuk keseharian: Keuangan, Kalender & Siklus, plus Notes',
    description:
      'Menu bersih berisi pencatatan uang harian, langganan, target tabungan, kalender libur & siklus haid, serta catatan cepat.',
    brandBadge: 'Daily',
    icon: CalendarCheck,
    defaultRoute: '/',
    featureFlags: {
      money: true,
      stocks: false,
      calendar: true,
      workspace: true,
      period_tracker: true,
      career_tracker: false,
      idea_vault: false,
      money_investments: false,
      money_split_debts: false,
      money_goals: true,
      money_subscriptions: true,
    },
    recommendedFabActions: ['transaction', 'note'],
    navPreview: ['Home', 'Keuangan', 'Kalender', 'Notes'],
    sidebarGroups: [
      {
        label: 'Ringkasan',
        items: [{ to: '/', label: 'Home', icon: Home, matchPath: '/' }],
      },
      {
        label: 'Keseharian',
        items: [
          {
            to: '/money?tab=overview',
            label: 'Dompet & Budget',
            icon: Wallet,
            matchPath: '/money',
            matchTabs: ['overview', '', 'budgets', 'subscriptions', 'goals', 'reports'],
            requiresFlag: 'money',
          },
          {
            to: '/money?tab=transactions',
            label: 'Transaksi Harian',
            icon: Receipt,
            matchPath: '/money',
            matchTabs: ['transactions'],
            requiresFlag: 'money',
          },
          {
            to: '/calendar',
            label: 'Kalender & Siklus',
            icon: CalendarDays,
            matchPath: '/calendar',
            requiresFlag: 'calendar',
          },
          {
            to: '/workspace?tab=notes',
            label: 'Notes Pintar',
            icon: FileText,
            matchPath: '/workspace',
            matchTabs: ['notes', ''],
            requiresFlag: 'workspace',
          },
        ],
      },
    ],
    mobileNavItems: [
      { to: '/', label: 'Home', icon: Home, matchPath: '/' },
      {
        to: '/money?tab=overview',
        label: 'Keuangan',
        icon: Wallet,
        matchPath: '/money',
        requiresFlag: 'money',
      },
      {
        to: '/calendar',
        label: 'Kalender',
        icon: CalendarDays,
        matchPath: '/calendar',
        requiresFlag: 'calendar',
      },
      {
        to: '/workspace?tab=notes',
        label: 'Notes',
        icon: FileText,
        matchPath: '/workspace',
        requiresFlag: 'workspace',
      },
    ],
  },
  {
    id: 'all_in_one',
    name: 'All-in-One (Lengkap)',
    shortName: 'Lengkap',
    tagline: 'Seluruh modul AssistHantu aktif dalam satu aplikasi',
    description:
      'Semua fitur tersedia: Money & Wealth, Stocks & IDX, Calendar & Siklus Haid, Notes Pintar, Idea Vault, serta Career Tracker.',
    brandBadge: null,
    icon: Layers,
    defaultRoute: '/',
    featureFlags: { ...DEFAULT_FEATURE_FLAGS },
    recommendedFabActions: ['transaction', 'receipt', 'idea', 'note'],
    navPreview: ['Home', 'Money', 'Stocks', 'Calendar', 'Workspace'],
    sidebarGroups: [
      {
        label: 'Ringkasan',
        items: [{ to: '/', label: 'Home', icon: Home, matchPath: '/' }],
      },
      {
        label: 'Keuangan',
        items: [
          { to: '/money', label: 'Money', icon: Wallet, matchPath: '/money', requiresFlag: 'money' },
          {
            to: '/stocks',
            label: 'Stocks',
            icon: TrendingUp,
            matchPath: '/stocks',
            requiresFlag: 'stocks',
          },
        ],
      },
      {
        label: 'Produktivitas',
        items: [
          {
            to: '/calendar',
            label: 'Calendar',
            icon: CalendarDays,
            matchPath: '/calendar',
            requiresFlag: 'calendar',
          },
          {
            to: '/workspace',
            label: 'Aktivitas',
            icon: FolderKanban,
            matchPath: '/workspace',
            requiresFlag: 'workspace',
          },
        ],
      },
    ],
    mobileNavItems: [
      { to: '/', label: 'Home', icon: Home, matchPath: '/' },
      { to: '/money', label: 'Money', icon: Wallet, matchPath: '/money', requiresFlag: 'money' },
      {
        to: '/stocks',
        label: 'Stocks',
        icon: TrendingUp,
        matchPath: '/stocks',
        requiresFlag: 'stocks',
      },
      {
        to: '/calendar',
        label: 'Calendar',
        icon: CalendarDays,
        matchPath: '/calendar',
        requiresFlag: 'calendar',
      },
      {
        to: '/workspace',
        label: 'Aktivitas',
        icon: FolderKanban,
        matchPath: '/workspace',
        requiresFlag: 'workspace',
      },
    ],
  },
];

const RELATIONSHIP_NAV_GROUP: TemplateNavGroup = {
  label: 'Pribadi',
  items: [
    {
      to: '/relationship',
      label: 'For Relationship',
      icon: Heart,
      matchPath: '/relationship',
    },
  ],
};

const LOCAL_TOOLS_NAV_GROUP: TemplateNavGroup = {
  label: 'Tools',
  items: [
    {
      to: '/tools',
      label: 'Semua Tools',
      icon: Wrench,
      matchPath: '/tools',
    },
    {
      to: '/watermark-ktp',
      label: 'Watermark KTP',
      icon: ShieldCheck,
      matchPath: '/watermark-ktp',
    },
  ],
};

export function getAppTemplateConfig(id: AppTemplateId): AppTemplateConfig {
  const base = APP_TEMPLATES.find((t) => t.id === id) ?? APP_TEMPLATES[APP_TEMPLATES.length - 1];
  return {
    ...base,
    sidebarGroups: [...base.sidebarGroups, RELATIONSHIP_NAV_GROUP, LOCAL_TOOLS_NAV_GROUP],
  };
}

export function isTemplateNavItemActive(
  item: TemplateNavItem,
  pathname: string,
  search: string,
): boolean {
  if (item.matchPath === '/') {
    return pathname === '/';
  }
  if (!pathname.startsWith(item.matchPath)) {
    return false;
  }
  if (!item.matchTabs || item.matchTabs.length === 0) {
    return true;
  }
  const params = new URLSearchParams(search);
  const currentTab = params.get('tab') ?? '';
  return item.matchTabs.includes(currentTab);
}
