import {
  CalendarDays,
  FolderKanban,
  Heart,
  Home,
  Settings,
  TrendingUp,
  Wallet,
  Wrench,
} from 'lucide-react';
import type { TemplateNavItem } from '@/lib/appTemplates';
import type { CustomNavItemId } from '@/stores/uiStore';

export interface CustomNavCatalogEntry extends TemplateNavItem {
  id: CustomNavItemId;
  description: string;
}

export const CUSTOM_NAV_CATALOG: CustomNavCatalogEntry[] = [
  {
    id: 'home',
    to: '/',
    label: 'Home',
    icon: Home,
    matchPath: '/',
    description: 'Ringkasan kekayaan, arus kas, dan agenda harian',
  },
  {
    id: 'money',
    to: '/money',
    label: 'Money',
    icon: Wallet,
    matchPath: '/money',
    requiresFlag: 'money',
    description: 'Dompet, transaksi, budget, langganan, goals, dan laporan',
  },
  {
    id: 'stocks',
    to: '/stocks',
    label: 'Stocks',
    icon: TrendingUp,
    matchPath: '/stocks',
    requiresFlag: 'stocks',
    description: 'Pantau saham IDX, portofolio, transaksi, dan dividen',
  },
  {
    id: 'calendar',
    to: '/calendar',
    label: 'Calendar',
    icon: CalendarDays,
    matchPath: '/calendar',
    requiresFlag: 'calendar',
    description: 'Jadwal acara, tugas, hari libur, dan pelacak siklus',
  },
  {
    id: 'workspace',
    to: '/workspace',
    label: 'Aktivitas',
    icon: FolderKanban,
    matchPath: '/workspace',
    requiresFlag: 'workspace',
    description: 'To-Do harian 4 kuadran, catatan pintar, Idea Vault, dan karier',
  },
  {
    id: 'tools',
    to: '/tools',
    label: 'Tools',
    icon: Wrench,
    matchPath: '/tools',
    description: 'Kumpulan alat lokal termasuk Watermark KTP',
  },
  {
    id: 'relationship',
    to: '/relationship',
    label: 'Love',
    icon: Heart,
    matchPath: '/relationship',
    description: 'For Relationship: Do & Don\'t, budget nikah, berbagi',
  },
  {
    id: 'settings',
    to: '/settings',
    label: 'Settings',
    icon: Settings,
    matchPath: '/settings',
    description: 'Kustomisasi tampilan, notifikasi, backup, dan akun',
  },
];

export const DEFAULT_CUSTOM_NAV_IDS: CustomNavItemId[] = [
  'home',
  'money',
  'stocks',
  'calendar',
  'workspace',
];

export function resolveCustomNavItems(ids: CustomNavItemId[]): CustomNavCatalogEntry[] {
  const byId = new Map(CUSTOM_NAV_CATALOG.map((item) => [item.id, item]));
  return ids
    .map((id) => byId.get(id))
    .filter((item): item is CustomNavCatalogEntry => Boolean(item));
}
