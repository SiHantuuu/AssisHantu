import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Bell,
  Calendar,
  Check,
  ChevronDown,
  Download,
  FolderKanban,
  LayoutGrid,
  Lock,
  LogOut,
  Moon,
  Plus,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '@/api/client';
import { SelectField, ToggleSwitch } from '@/components/FormControls';
import { PwaTutorialContent } from '@/components/PwaInstallGuide';
import { CsvImportPanel } from '@/features/settings/CsvImportPanel';
import { APP_TEMPLATES, getAppTemplateConfig } from '@/lib/appTemplates';
import { APP_VERSION } from '@/lib/changelog';
import { signOutFirebase } from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';
import {
  DEFAULT_FEATURE_FLAGS,
  useUIStore,
  type AppTemplateId,
  type FabLayout,
  type FabMode,
  type FeatureFlagKey,
  type FeatureFlags,
  type QuickActionKey,
} from '@/stores/uiStore';

interface NotificationPrefs {
  daily_finance_enabled: boolean;
  daily_finance_time: string;
  monthly_recap_enabled: boolean;
  monthly_recap_day: number;
  subscription_reminder_enabled: boolean;
  subscription_reminder_days: number;
  stock_watch_enabled: boolean;
  stock_move_threshold_pct: number;
  stock_daily_digest_enabled: boolean;
  stock_daily_digest_time: string;
  career_job_listing_enabled: boolean;
  career_email_update_enabled: boolean;
  career_exclude_telegram_photo: boolean;
}

interface AppSettingsResponse {
  feature_flags?: Partial<FeatureFlags>;
  notification_prefs?: Partial<NotificationPrefs>;
  app_template?: {
    id?: AppTemplateId;
    onboarded?: boolean;
  };
}

type PushTestScenario = 'general' | 'daily_finance' | 'subscription' | 'stock' | 'career';
type SectionKey = 'template' | 'features' | 'notifications' | 'appearance' | 'fab' | 'security' | 'pwa';

const ALL_SECTIONS: SectionKey[] = [
  'template',
  'features',
  'notifications',
  'appearance',
  'fab',
  'security',
  'pwa',
];

const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  daily_finance_enabled: true,
  daily_finance_time: '20:00',
  monthly_recap_enabled: true,
  monthly_recap_day: 1,
  subscription_reminder_enabled: true,
  subscription_reminder_days: 5,
  stock_watch_enabled: true,
  stock_move_threshold_pct: 2.0,
  stock_daily_digest_enabled: true,
  stock_daily_digest_time: '16:15',
  career_job_listing_enabled: true,
  career_email_update_enabled: true,
  career_exclude_telegram_photo: true,
};

interface FeatureGroupConfig {
  key: FeatureFlagKey;
  title: string;
  description: string;
  icon: ReactNode;
  subFeatures: Array<{
    key: FeatureFlagKey;
    label: string;
    description: string;
  }>;
}

const FEATURE_GROUPS: FeatureGroupConfig[] = [
  {
    key: 'money',
    title: 'Money & Wealth',
    description: 'Dompet, transaksi harian, scan struk AI, budget bulanan, dan laporan arus kas',
    icon: <Wallet className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />,
    subFeatures: [
      {
        key: 'money_subscriptions',
        label: 'Langganan & Pengingat Tagihan',
        description: 'Daftar langganan rutin lengkap dengan pengingat saldo dompet H-5',
      },
      {
        key: 'money_split_debts',
        label: 'Split Bill & Utang/Piutang',
        description: 'Patungan tagihan teman serta pencatatan utang dan piutang',
      },
      {
        key: 'money_goals',
        label: 'Goals & Saving Planner',
        description: 'Target tabungan dengan rencana harian, mingguan, bulanan, atau bebas',
      },
      {
        key: 'money_investments',
        label: 'Investasi Pendapatan Tetap',
        description: 'Catat deposito, obligasi, emas, atau reksa dana di Money & Ringkasan',
      },
    ],
  },
  {
    key: 'stocks',
    title: 'Stocks & IDX',
    description: 'Watchlist saham, portofolio, grafik geser interaktif, dan direktori emiten IDX',
    icon: <TrendingUp className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />,
    subFeatures: [],
  },
  {
    key: 'calendar',
    title: 'Calendar & Siklus',
    description: 'Agenda harian, hari libur nasional, dan integrasi jadwal tagihan',
    icon: <Calendar className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />,
    subFeatures: [
      {
        key: 'period_tracker',
        label: 'Pelacak Siklus Haid',
        description: 'Tombol mulai/berhenti haid, prediksi siklus, dan pengingat di Calendar & Home',
      },
    ],
  },
  {
    key: 'workspace',
    title: 'Workspace & Produktivitas',
    description: 'Catatan pintar dengan tabel visual dan penjumlahan otomatis',
    icon: <FolderKanban className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />,
    subFeatures: [
      {
        key: 'idea_vault',
        label: 'Idea Vault',
        description: 'Bank ide dan catatan inspirasi cepat di dalam Workspace',
      },
      {
        key: 'career_tracker',
        label: 'Career Tracker & List Loker',
        description: 'Pelacak lamaran kerja, jadwal wawancara, dan daftar lowongan',
      },
    ],
  },
];

interface CollapsibleSectionProps {
  id: string;
  icon: ReactNode;
  title: string;
  summary: string;
  badge?: string;
  badgeTone?: 'neutral' | 'positive' | 'accent';
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
}

function CollapsibleSection({
  id,
  icon,
  title,
  summary,
  badge,
  badgeTone = 'neutral',
  isOpen,
  onToggle,
  children,
}: CollapsibleSectionProps) {
  const panelId = `settings-panel-${id}`;
  const headingId = `settings-heading-${id}`;
  const badgeClasses =
    badgeTone === 'positive'
      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-700/20 dark:border-emerald-400/20'
      : badgeTone === 'accent'
        ? 'bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA] border-[#2563EB]/20 dark:border-[#60A5FA]/20'
        : 'bg-[#F7F7F5] dark:bg-[#191919] text-[#5C5C57] dark:text-[#9B9B97] border-[#E9E9E7] dark:border-[#2F2F2F]';

  return (
    <section className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] overflow-hidden">
      <button
        id={headingId}
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={onToggle}
        className="w-full min-h-[60px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F7F7F5]/80 dark:hover:bg-[#262626] transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919]">
            {icon}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-[#1F1F1F] dark:text-[#ECECEC]">
                {title}
              </span>
              {badge && (
                <span
                  className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${badgeClasses}`}
                >
                  {badge}
                </span>
              )}
            </div>
            <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] truncate mt-0.5">{summary}</p>
          </div>
        </div>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-[#5C5C57] dark:text-[#9B9B97] transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          id={panelId}
          role="region"
          aria-labelledby={headingId}
          className="px-4 sm:px-5 pb-5 pt-4 border-t border-[#E9E9E7] dark:border-[#2F2F2F] space-y-4"
        >
          {children}
        </div>
      )}
    </section>
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function SettingsPage() {
  const qc = useQueryClient();
  const username = useAuthStore((s) => s.username);
  const email = useAuthStore((s) => s.email);
  const displayName = useAuthStore((s) => s.displayName);
  const photoUrl = useAuthStore((s) => s.photoUrl);
  const isGoogleUser = useAuthStore((s) => s.isGoogleUser);
  const hasPin = useAuthStore((s) => s.hasPin);
  const setHasPin = useAuthStore((s) => s.setHasPin);
  const logout = useAuthStore((s) => s.logout);

  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const setPinLocked = useUIStore((s) => s.setPinLocked);
  const fabMode = useUIStore((s) => s.fabMode);
  const setFabMode = useUIStore((s) => s.setFabMode);
  const fabLayout = useUIStore((s) => s.fabLayout);
  const setFabLayout = useUIStore((s) => s.setFabLayout);
  const fabActions = useUIStore((s) => s.fabActions);
  const toggleFabAction = useUIStore((s) => s.toggleFabAction);
  const setFabActions = useUIStore((s) => s.setFabActions);
  const featureFlags = useUIStore((s) => s.featureFlags);
  const setFeatureFlag = useUIStore((s) => s.setFeatureFlag);
  const setFeatureFlags = useUIStore((s) => s.setFeatureFlags);
  const appTemplate = useUIStore((s) => s.appTemplate);
  const setAppTemplate = useUIStore((s) => s.setAppTemplate);
  const setTemplateModalOpen = useUIStore((s) => s.setTemplateModalOpen);

  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    template: false,
    features: false,
    notifications: false,
    appearance: false,
    fab: false,
    security: false,
    pwa: false,
  });

  const [pin, setPin] = useState('');
  const [currentPin, setCurrentPin] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [pinMsg, setPinMsg] = useState('');
  const [pinErr, setPinErr] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  const [pushStatus, setPushStatus] = useState('');
  const [backupStatus, setBackupStatus] = useState('');
  const [downloadingBackup, setDownloadingBackup] = useState<'csv' | 'json' | null>(null);
  const [testingScenario, setTestingScenario] = useState<PushTestScenario | null>(null);
  const [templateSavedMsg, setTemplateSavedMsg] = useState('');
  const [featureSavedMsg, setFeatureSavedMsg] = useState('');
  const [notifSavedMsg, setNotifSavedMsg] = useState('');
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(DEFAULT_NOTIFICATION_PREFS);
  const [prefsHydrated, setPrefsHydrated] = useState(false);

  const { data: appSettings } = useQuery({
    queryKey: ['app-settings'],
    queryFn: () => apiFetch<AppSettingsResponse>('/settings'),
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!appSettings) return;
    if (appSettings.feature_flags) {
      setFeatureFlags(appSettings.feature_flags);
    }
    if (appSettings.app_template?.id) {
      setAppTemplate(appSettings.app_template.id, Boolean(appSettings.app_template.onboarded));
    }
    if (appSettings.notification_prefs && !prefsHydrated) {
      setNotifPrefs({
        ...DEFAULT_NOTIFICATION_PREFS,
        ...appSettings.notification_prefs,
      });
      setPrefsHydrated(true);
    }
  }, [appSettings, prefsHydrated, setFeatureFlags, setAppTemplate]);

  const applyTemplateMutation = useMutation({
    mutationFn: async (tplId: AppTemplateId) => {
      const cfg = getAppTemplateConfig(tplId);
      setAppTemplate(cfg.id, true);
      setFeatureFlags(cfg.featureFlags);
      setFabActions(cfg.recommendedFabActions);
      await apiFetch<AppSettingsResponse>('/settings', {
        method: 'PUT',
        body: JSON.stringify({
          app_template: { id: cfg.id, onboarded: true },
          feature_flags: cfg.featureFlags,
        }),
      });
      return cfg;
    },
    onSuccess: (cfg) => {
      setTemplateSavedMsg(
        `Template "${cfg.name}" aktif! Navigasi bawah, sidebar, dan fitur langsung menyesuaikan.`,
      );
      void qc.invalidateQueries({ queryKey: ['app-settings'] });
    },
    onError: (err) => {
      setTemplateSavedMsg(err instanceof Error ? err.message : 'Gagal menerapkan template.');
    },
  });

  const saveFeatureFlagsMutation = useMutation({
    mutationFn: (nextFlags: FeatureFlags) =>
      apiFetch<AppSettingsResponse>('/settings', {
        method: 'PUT',
        body: JSON.stringify({ feature_flags: nextFlags }),
      }),
    onSuccess: (res) => {
      if (res.feature_flags) {
        setFeatureFlags(res.feature_flags);
      }
      setFeatureSavedMsg('Perubahan fitur tersimpan dan disinkronkan.');
      void qc.invalidateQueries({ queryKey: ['app-settings'] });
    },
    onError: (err) => {
      setFeatureSavedMsg(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan fitur.');
    },
  });

  const saveNotifPrefsMutation = useMutation({
    mutationFn: (nextPrefs: NotificationPrefs) =>
      apiFetch<AppSettingsResponse>('/settings', {
        method: 'PUT',
        body: JSON.stringify({ notification_prefs: nextPrefs }),
      }),
    onSuccess: (res) => {
      if (res.notification_prefs) {
        setNotifPrefs({ ...DEFAULT_NOTIFICATION_PREFS, ...res.notification_prefs });
      }
      setNotifSavedMsg('Jadwal notifikasi pintar berhasil disimpan.');
      void qc.invalidateQueries({ queryKey: ['app-settings'] });
    },
    onError: (err) => {
      setNotifSavedMsg(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan notifikasi.');
    },
  });

  const toggleSection = (key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const anySectionOpen = ALL_SECTIONS.some((k) => openSections[k]);
  const handleToggleAllSections = () => {
    const nextState = !anySectionOpen;
    setOpenSections({
      template: nextState,
      features: nextState,
      notifications: nextState,
      appearance: nextState,
      fab: nextState,
      security: nextState,
      pwa: nextState,
    });
  };

  const handleToggleFeature = (key: FeatureFlagKey, enabled: boolean) => {
    setFeatureSavedMsg('');
    const nextFlags: FeatureFlags = { ...featureFlags, [key]: enabled };
    setFeatureFlag(key, enabled);
    saveFeatureFlagsMutation.mutate(nextFlags);
  };

  const handleResetFeatures = () => {
    setFeatureSavedMsg('');
    const allEnabled: FeatureFlags = { ...DEFAULT_FEATURE_FLAGS };
    setFeatureFlags(allEnabled);
    saveFeatureFlagsMutation.mutate(allEnabled);
  };

  const totalFeatureCount = Object.keys(DEFAULT_FEATURE_FLAGS).length;
  const activeFeatureCount = Object.values(featureFlags).filter(Boolean).length;
  const hasDisabledFeature = activeFeatureCount < totalFeatureCount;

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  const handleSavePin = async (e: FormEvent, remove = false) => {
    e.preventDefault();
    setSavingPin(true);
    setPinMsg('');
    setPinErr('');
    try {
      const res = await apiFetch<{ has_pin: boolean }>('/auth/pin', {
        method: 'POST',
        body: JSON.stringify({
          pin: remove ? null : pin,
          current_password: isGoogleUser ? null : currentPassword,
          current_pin: isGoogleUser && hasPin ? currentPin : null,
        }),
      });
      setHasPin(res.has_pin);
      setPin('');
      setCurrentPin('');
      setCurrentPassword('');
      setPinMsg(res.has_pin ? 'PIN keamanan berhasil disimpan.' : 'PIN keamanan dinonaktifkan.');
    } catch (err) {
      setPinErr(err instanceof Error ? err.message : 'Gagal memperbarui PIN');
    } finally {
      setSavingPin(false);
    }
  };

  const handleEnablePush = async () => {
    setPushStatus('');
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setPushStatus('Browser ini tidak mendukung Web Push.');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setPushStatus('Izin notifikasi ditolak.');
        return;
      }
      const { public_key } = await apiFetch<{ public_key: string }>('/push/vapid-key');
      if (!public_key) {
        setPushStatus('VAPID_PUBLIC_KEY belum dikonfigurasi di server.');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const keyBytes = urlBase64ToUint8Array(public_key);
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes.buffer as ArrayBuffer,
      });
      const json = sub.toJSON();
      await apiFetch('/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
          device_label: navigator.userAgent.slice(0, 60),
        }),
      });
      setPushStatus('Perangkat berhasil didaftarkan untuk Web Push!');
    } catch (err) {
      setPushStatus(err instanceof Error ? err.message : 'Gagal mendaftarkan Web Push');
    }
  };

  const handleTestPush = async (scenario: PushTestScenario, label: string) => {
    setTestingScenario(scenario);
    setPushStatus('');
    try {
      const res = await apiFetch<{ sent: number }>('/push/test', {
        method: 'POST',
        body: JSON.stringify({ scenario }),
      });
      setPushStatus(
        res.sent > 0
          ? `Notifikasi uji "${label}" dikirim ke ${res.sent} perangkat.`
          : 'Belum ada perangkat aktif. Ketuk "Aktifkan Notifikasi Push" terlebih dahulu.',
      );
    } catch (err) {
      setPushStatus(err instanceof Error ? err.message : 'Gagal mengirim notifikasi uji.');
    } finally {
      setTestingScenario(null);
    }
  };

  const handleDownloadExport = async (kind: 'csv' | 'json') => {
    setDownloadingBackup(kind);
    setBackupStatus('');
    try {
      const token = useAuthStore.getState().token;
      const url = kind === 'csv' ? '/api/v1/export/transactions' : '/api/v1/export/backup';
      const filename =
        kind === 'csv'
          ? `transaksi_assisthantu_${new Date().toISOString().slice(0, 10)}.csv`
          : `backup_assisthantu_${new Date().toISOString().slice(0, 10)}.json`;
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) throw new Error('Gagal mengunduh file ekspor.');
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      setBackupStatus(`Berhasil mengunduh ${filename}.`);
    } catch (err) {
      setBackupStatus(err instanceof Error ? err.message : 'Gagal mengunduh data.');
    } finally {
      setDownloadingBackup(null);
    }
  };

  const handleSaveNotifPrefs = (e: FormEvent) => {
    e.preventDefault();
    setNotifSavedMsg('');
    saveNotifPrefsMutation.mutate(notifPrefs);
  };

  const notifSummaryParts: string[] = [];
  if (notifPrefs.daily_finance_enabled) notifSummaryParts.push(`Harian ${notifPrefs.daily_finance_time}`);
  if (notifPrefs.subscription_reminder_enabled) {
    notifSummaryParts.push(`Langganan H-${notifPrefs.subscription_reminder_days}`);
  }
  if (notifPrefs.stock_watch_enabled || notifPrefs.stock_daily_digest_enabled) {
    notifSummaryParts.push('Saham');
  }
  if (notifPrefs.career_job_listing_enabled || notifPrefs.career_email_update_enabled) {
    notifSummaryParts.push('Loker');
  }
  const notifSummary =
    notifSummaryParts.length > 0
      ? notifSummaryParts.join(' · ')
      : 'Semua pengingat otomatis sedang nonaktif';

  const fabModeLabel =
    fabMode === 'contextual'
      ? 'Kontekstual tiap menu'
      : fabMode === 'home_only'
        ? 'Hanya di Home'
        : 'Disembunyikan';

  const activeTemplateCfg = getAppTemplateConfig(appTemplate);

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {photoUrl && (
            <img
              src={photoUrl}
              alt={displayName || username || 'Avatar'}
              width={44}
              height={44}
              className="h-11 w-11 rounded-full object-cover border border-[#E9E9E7] dark:border-[#2F2F2F] shrink-0"
            />
          )}
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
            <p className="text-sm text-[#5C5C57] dark:text-[#9B9B97] truncate">
              Akun aktif:{' '}
              <span className="font-medium text-[#1F1F1F] dark:text-[#ECECEC]">
                {displayName || username}
              </span>
              {email ? ` (${email})` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleAllSections}
          className="min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#202020] px-3 py-1.5 text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] transition-colors"
        >
          {anySectionOpen ? 'Tutup Semua' : 'Buka Semua'}
        </button>
      </div>

      {/* Group 1: Fitur & Notifikasi */}
      <div className="space-y-2.5">
        <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[#5C5C57] dark:text-[#9B9B97]">
          Fitur &amp; Notifikasi
        </h2>

        <CollapsibleSection
          id="template"
          icon={<Sparkles className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />}
          title="Template Fokus Aplikasi"
          badge={activeTemplateCfg.shortName}
          badgeTone="accent"
          summary={`Navigasi aktif: ${activeTemplateCfg.navPreview.join(' · ')}`}
          isOpen={openSections.template}
          onToggle={() => toggleSection('template')}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] leading-relaxed">
              Pilih template agar BottomNav, Sidebar, dan fitur otomatis berubah sesuai fokus Anda.
              Data lama tetap aman saat berganti template.
            </p>
            <button
              type="button"
              onClick={() => setTemplateModalOpen(true)}
              className="min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-3 py-1.5 text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] transition-colors"
            >
              Buka Pop-up Pilihan
            </button>
          </div>

          <div className="space-y-2.5">
            {APP_TEMPLATES.map((tpl) => {
              const Icon = tpl.icon;
              const isSelected = appTemplate === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  disabled={applyTemplateMutation.isPending}
                  aria-pressed={isSelected}
                  onClick={() => {
                    setTemplateSavedMsg('');
                    applyTemplateMutation.mutate(tpl.id);
                  }}
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors disabled:opacity-60 ${
                    isSelected
                      ? 'border-[#2563EB] dark:border-[#60A5FA] bg-[#2563EB]/[0.06] dark:bg-[#2563EB]/15'
                      : 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] hover:border-[#D4D4D0] dark:hover:border-[#404040]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                          isSelected
                            ? 'bg-[#2563EB] border-[#2563EB] text-white'
                            : 'bg-[#FFFFFF] dark:bg-[#202020] border-[#E9E9E7] dark:border-[#2F2F2F] text-[#2563EB] dark:text-[#60A5FA]'
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#1F1F1F] dark:text-[#ECECEC]">
                            {tpl.name}
                          </span>
                          {isSelected && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-700/20 dark:border-emerald-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                              <Check className="h-3 w-3" aria-hidden="true" />
                              Aktif
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] mt-0.5 leading-relaxed">
                          {tpl.description}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {tpl.navPreview.map((tabLabel) => (
                            <span
                              key={tabLabel}
                              className="inline-flex items-center rounded-md border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] px-2 py-0.5 text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]"
                            >
                              {tabLabel}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {templateSavedMsg && (
            <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {templateSavedMsg}
            </p>
          )}
        </CollapsibleSection>

        <CollapsibleSection
          id="features"
          icon={<LayoutGrid className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />}
          title="Kustomisasi Fitur Aktif"
          badge={`${activeFeatureCount}/${totalFeatureCount} aktif`}
          badgeTone={hasDisabledFeature ? 'accent' : 'positive'}
          summary="Atur modul & sub-fitur yang ingin ditampilkan per kategori"
          isOpen={openSections.features}
          onToggle={() => toggleSection('features')}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] leading-relaxed">
              Home &amp; Settings selalu aktif. Fitur yang dimatikan tidak menghapus data lama dan
              otomatis menghentikan notifikasinya.
            </p>
            {hasDisabledFeature && (
              <button
                type="button"
                onClick={handleResetFeatures}
                disabled={saveFeatureFlagsMutation.isPending}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-3 py-1.5 text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Aktifkan Semua
              </button>
            )}
          </div>

          <div className="space-y-3">
            {FEATURE_GROUPS.map((group) => {
              const parentEnabled = featureFlags[group.key];
              return (
                <div
                  key={group.key}
                  className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="mt-2.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FFFFFF] dark:bg-[#202020] border border-[#E9E9E7] dark:border-[#2F2F2F]">
                      {group.icon}
                    </span>
                    <div className="flex-1 min-w-0">
                      <ToggleSwitch
                        checked={parentEnabled}
                        onChange={(next) => handleToggleFeature(group.key, next)}
                        label={group.title}
                        description={group.description}
                      />
                    </div>
                  </div>

                  {group.subFeatures.length > 0 && parentEnabled && (
                    <div className="ml-3 pl-3.5 border-l-2 border-[#E9E9E7] dark:border-[#2F2F2F] divide-y divide-[#E9E9E7] dark:divide-[#2F2F2F]">
                      {group.subFeatures.map((sub) => (
                        <div key={sub.key} className="py-1.5 first:pt-0.5 last:pb-0.5">
                          <ToggleSwitch
                            checked={featureFlags[sub.key]}
                            onChange={(next) => handleToggleFeature(sub.key, next)}
                            label={sub.label}
                            description={sub.description}
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {group.subFeatures.length > 0 && !parentEnabled && (
                    <p className="ml-9 text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                      Modul ini sedang nonaktif ({group.subFeatures.length} sub-fitur ikut
                      disembunyikan).
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {featureSavedMsg && (
            <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {featureSavedMsg}
            </p>
          )}
        </CollapsibleSection>

        <CollapsibleSection
          id="notifications"
          icon={<Bell className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />}
          title="Notifikasi Pintar & Interaktif"
          summary={notifSummary}
          isOpen={openSections.notifications}
          onToggle={() => toggleSection('notifications')}
        >
          {isIOS && !isStandalone ? (
            <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-700/30 dark:border-amber-400/30 p-3 text-xs text-amber-800 dark:text-amber-300">
              Di iPhone, ketuk ikon <strong>Share</strong> lalu pilih{' '}
              <strong>Add to Home Screen</strong> terlebih dahulu, kemudian buka aplikasi dari Home
              Screen untuk mengaktifkan Web Push.
            </div>
          ) : (
            <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleEnablePush()}
                  className="min-h-[44px] md:min-h-[38px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition-colors"
                >
                  Aktifkan Notifikasi Push
                </button>
                <button
                  type="button"
                  disabled={testingScenario !== null}
                  onClick={() => void handleTestPush('general', 'Umum')}
                  className="min-h-[44px] md:min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#202020] px-3.5 py-2 text-xs font-medium hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] disabled:opacity-50"
                >
                  {testingScenario === 'general' ? 'Mengirim...' : 'Uji Koneksi Push'}
                </button>
              </div>
              <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                Notifikasi dilengkapi tombol aksi cepat langsung ke Catat Transaksi, Scan Struk,
                Langganan, atau Grafik Saham.
              </p>
            </div>
          )}

          <form onSubmit={handleSaveNotifPrefs} className="space-y-4">
            {/* Fitur Keuangan */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Wallet className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
                  <p className="text-xs font-semibold text-[#1F1F1F] dark:text-[#ECECEC]">
                    Notifikasi Keuangan (Money)
                  </p>
                </div>
                {!featureFlags.money && (
                  <span className="rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-700/30 dark:border-amber-400/30 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                    Modul Money nonaktif
                  </span>
                )}
              </div>

              <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] divide-y divide-[#E9E9E7] dark:divide-[#2F2F2F] px-3.5">
                <div className="py-3 space-y-3">
                  <ToggleSwitch
                    checked={notifPrefs.daily_finance_enabled}
                    onChange={(checked) =>
                      setNotifPrefs((prev) => ({ ...prev, daily_finance_enabled: checked }))
                    }
                    label="Pengingat Catat Harian"
                    description="Ingatkan isi pemasukan & pengeluaran harian dengan tombol Catat Transaksi & Scan Struk."
                  />
                  {notifPrefs.daily_finance_enabled && (
                    <div className="space-y-2 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="notif-daily-time"
                          className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]"
                        >
                          Jam Pengingat Harian (WIB)
                        </label>
                        <input
                          id="notif-daily-time"
                          type="time"
                          value={notifPrefs.daily_finance_time}
                          onChange={(e) =>
                            setNotifPrefs((prev) => ({
                              ...prev,
                              daily_finance_time: e.target.value,
                            }))
                          }
                          className="min-h-[40px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#202020] px-3 py-1.5 text-sm font-medium tabular-nums"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {['19:00', '20:00', '21:00', '22:00'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() =>
                              setNotifPrefs((prev) => ({ ...prev, daily_finance_time: preset }))
                            }
                            className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition-colors ${
                              notifPrefs.daily_finance_time === preset
                                ? 'bg-[#2563EB] text-white'
                                : 'border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#202020] text-[#5C5C57] dark:text-[#9B9B97]'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="py-3 space-y-3">
                  <ToggleSwitch
                    checked={notifPrefs.monthly_recap_enabled}
                    onChange={(checked) =>
                      setNotifPrefs((prev) => ({ ...prev, monthly_recap_enabled: checked }))
                    }
                    label="Rekap & Budget Bulanan"
                    description="Ringkasan arus kas bulan lalu dan pengingat susun budget bulanan (09:00 WIB)."
                  />
                  {notifPrefs.monthly_recap_enabled && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label
                        htmlFor="notif-monthly-day"
                        className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]"
                      >
                        Tanggal Pengingat Bulanan
                      </label>
                      <SelectField
                        id="notif-monthly-day"
                        wrapperClassName="w-44"
                        value={String(notifPrefs.monthly_recap_day)}
                        onChange={(e) =>
                          setNotifPrefs((prev) => ({
                            ...prev,
                            monthly_recap_day: Number(e.target.value),
                          }))
                        }
                      >
                        {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
                          <option key={day} value={day}>
                            Setiap Tanggal {day}
                          </option>
                        ))}
                      </SelectField>
                    </div>
                  )}
                </div>

                <div className="py-3 space-y-3">
                  <ToggleSwitch
                    checked={notifPrefs.subscription_reminder_enabled}
                    onChange={(checked) =>
                      setNotifPrefs((prev) => ({
                        ...prev,
                        subscription_reminder_enabled: checked,
                      }))
                    }
                    label="Tagihan Langganan & Cek Saldo Dompet"
                    description="Ingatkan sebelum jatuh tempo agar sempat isi saldo (mis. GoPay/BCA) dan hitung kekurangannya."
                  />
                  {notifPrefs.subscription_reminder_enabled && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label
                        htmlFor="notif-sub-days"
                        className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]"
                      >
                        Ingatkan Sebelum Jatuh Tempo
                      </label>
                      <SelectField
                        id="notif-sub-days"
                        wrapperClassName="w-48"
                        value={String(notifPrefs.subscription_reminder_days)}
                        onChange={(e) =>
                          setNotifPrefs((prev) => ({
                            ...prev,
                            subscription_reminder_days: Number(e.target.value),
                          }))
                        }
                      >
                        {[1, 2, 3, 5, 7, 10, 14].map((d) => (
                          <option key={d} value={d}>
                            H-{d} ({d} hari sebelum)
                          </option>
                        ))}
                      </SelectField>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Fitur Saham */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <TrendingUp className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
                  <p className="text-xs font-semibold text-[#1F1F1F] dark:text-[#ECECEC]">
                    Notifikasi Saham Watchlist (Stocks)
                  </p>
                </div>
                {!featureFlags.stocks && (
                  <span className="rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-700/30 dark:border-amber-400/30 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                    Modul Stocks nonaktif
                  </span>
                )}
              </div>

              <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] divide-y divide-[#E9E9E7] dark:divide-[#2F2F2F] px-3.5">
                <div className="py-3 space-y-3">
                  <ToggleSwitch
                    checked={notifPrefs.stock_watch_enabled}
                    onChange={(checked) =>
                      setNotifPrefs((prev) => ({ ...prev, stock_watch_enabled: checked }))
                    }
                    label="Alert Gerakan & Target Beli/Jual"
                    description="Notifikasi otomatis saat emiten watchlist menyentuh target atau bergerak tajam."
                  />
                  {notifPrefs.stock_watch_enabled && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label
                        htmlFor="notif-stock-pct"
                        className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]"
                      >
                        Batas Gerakan Harian
                      </label>
                      <SelectField
                        id="notif-stock-pct"
                        wrapperClassName="w-48"
                        value={String(notifPrefs.stock_move_threshold_pct)}
                        onChange={(e) =>
                          setNotifPrefs((prev) => ({
                            ...prev,
                            stock_move_threshold_pct: Number(e.target.value),
                          }))
                        }
                      >
                        <option value="1">Mulai +-1% per hari</option>
                        <option value="2">Mulai +-2% (Disarankan)</option>
                        <option value="3">Mulai +-3% per hari</option>
                        <option value="5">Mulai +-5% per hari</option>
                      </SelectField>
                    </div>
                  )}
                </div>

                <div className="py-3 space-y-3">
                  <ToggleSwitch
                    checked={notifPrefs.stock_daily_digest_enabled}
                    onChange={(checked) =>
                      setNotifPrefs((prev) => ({ ...prev, stock_daily_digest_enabled: checked }))
                    }
                    label="Ringkasan Penutupan Bursa"
                    description="Rangkuman saham watchlist paling aktif tiap Senin sampai Jumat dengan tombol langsung ke grafik."
                  />
                  {notifPrefs.stock_daily_digest_enabled && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label
                        htmlFor="notif-stock-time"
                        className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]"
                      >
                        Jam Ringkasan Bursa (WIB)
                      </label>
                      <input
                        id="notif-stock-time"
                        type="time"
                        value={notifPrefs.stock_daily_digest_time}
                        onChange={(e) =>
                          setNotifPrefs((prev) => ({
                            ...prev,
                            stock_daily_digest_time: e.target.value,
                          }))
                        }
                        className="min-h-[40px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#202020] px-3 py-1.5 text-sm font-medium tabular-nums"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Fitur Loker & Karier */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <FolderKanban className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
                  <p className="text-xs font-semibold text-[#1F1F1F] dark:text-[#ECECEC]">
                    Notifikasi Loker &amp; Email Lanjutan (Workspace)
                  </p>
                </div>
                {(!featureFlags.workspace || !featureFlags.career_tracker) && (
                  <span className="rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-700/30 dark:border-amber-400/30 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                    Career Tracker nonaktif
                  </span>
                )}
              </div>

              <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] divide-y divide-[#E9E9E7] dark:divide-[#2F2F2F] px-3.5">
                <div className="py-3">
                  <ToggleSwitch
                    checked={notifPrefs.career_job_listing_enabled}
                    onChange={(checked) =>
                      setNotifPrefs((prev) => ({ ...prev, career_job_listing_enabled: checked }))
                    }
                    label="Notif Loker Baru Masuk"
                    description="Kirim notifikasi saat ada lowongan baru masuk ke List Loker (mis. dari Gmail/LinkedIn/n8n)."
                  />
                </div>
                <div className="py-3">
                  <ToggleSwitch
                    checked={notifPrefs.career_email_update_enabled}
                    onChange={(checked) =>
                      setNotifPrefs((prev) => ({ ...prev, career_email_update_enabled: checked }))
                    }
                    label="Notif Email / Loker Lanjutan"
                    description="Kirim notifikasi saat status lamaran maju (Screening, Tes, Interview, Offering) atau ada jadwal interview baru."
                  />
                </div>
                <div className="py-3">
                  <ToggleSwitch
                    checked={notifPrefs.career_exclude_telegram_photo}
                    onChange={(checked) =>
                      setNotifPrefs((prev) => ({
                        ...prev,
                        career_exclude_telegram_photo: checked,
                      }))
                    }
                    label="Kecualikan Foto dari Telegram"
                    description="Lewati notifikasi jika sumber loker berasal dari foto/screenshot Telegram (Telegram Photo/Foto/Image/OCR)."
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                disabled={saveNotifPrefsMutation.isPending}
                className="min-h-[44px] md:min-h-[38px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
              >
                {saveNotifPrefsMutation.isPending ? 'Menyimpan...' : 'Simpan Jadwal Notifikasi'}
              </button>
              {notifSavedMsg && (
                <p
                  role="status"
                  className="text-xs font-medium text-emerald-700 dark:text-emerald-400"
                >
                  {notifSavedMsg}
                </p>
              )}
            </div>
          </form>

          {!(isIOS && !isStandalone) && (
            <div className="pt-3 border-t border-[#E9E9E7] dark:border-[#2F2F2F] space-y-2.5">
              <p className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                Uji Tampilan Notifikasi Interaktif di Perangkat Ini
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={testingScenario !== null}
                  onClick={() => void handleTestPush('daily_finance', 'Catat Harian')}
                  className="min-h-[44px] md:min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-3 py-2 text-xs font-medium hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] disabled:opacity-50 transition-colors"
                >
                  {testingScenario === 'daily_finance' ? 'Mengirim...' : 'Tes Harian Keuangan'}
                </button>
                <button
                  type="button"
                  disabled={testingScenario !== null}
                  onClick={() => void handleTestPush('subscription', 'Langganan H-5')}
                  className="min-h-[44px] md:min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-3 py-2 text-xs font-medium hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] disabled:opacity-50 transition-colors"
                >
                  {testingScenario === 'subscription' ? 'Mengirim...' : 'Tes Langganan H-5'}
                </button>
                <button
                  type="button"
                  disabled={testingScenario !== null}
                  onClick={() => void handleTestPush('stock', 'Saham Watchlist')}
                  className="min-h-[44px] md:min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-3 py-2 text-xs font-medium hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] disabled:opacity-50 transition-colors"
                >
                  {testingScenario === 'stock' ? 'Mengirim...' : 'Tes Saham Watchlist'}
                </button>
                <button
                  type="button"
                  disabled={testingScenario !== null}
                  onClick={() => void handleTestPush('career', 'Loker Baru')}
                  className="min-h-[44px] md:min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-3 py-2 text-xs font-medium hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] disabled:opacity-50 transition-colors"
                >
                  {testingScenario === 'career' ? 'Mengirim...' : 'Tes Notif Loker'}
                </button>
              </div>
            </div>
          )}

          {pushStatus && (
            <p role="status" className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
              {pushStatus}
            </p>
          )}
        </CollapsibleSection>
      </div>

      {/* Group 2: Tampilan & Navigasi */}
      <div className="space-y-2.5">
        <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[#5C5C57] dark:text-[#9B9B97]">
          Tampilan &amp; Navigasi
        </h2>

        <CollapsibleSection
          id="appearance"
          icon={
            theme === 'dark' ? (
              <Moon className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
            ) : (
              <Sun className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />
            )
          }
          title="Tampilan & Tema"
          badge={theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
          summary="Ubah mode terang atau gelap sesuai kenyamanan mata"
          isOpen={openSections.appearance}
          onToggle={() => toggleSection('appearance')}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Tema Aplikasi</p>
              <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                Pilih tema terang atau gelap sesuai kenyamanan mata
              </p>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="min-h-[44px] md:min-h-[38px] inline-flex items-center gap-2 rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-3.5 py-2 text-sm font-medium hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
              {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
            </button>
          </div>
        </CollapsibleSection>

        <CollapsibleSection
          id="fab"
          icon={
            <SlidersHorizontal
              className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]"
              aria-hidden="true"
            />
          }
          title="Tombol Aksi Cepat Mobile"
          badge={fabModeLabel}
          summary="Atur tombol melayang (+) dan pintasan favorit di layar HP"
          isOpen={openSections.fab}
          onToggle={() => toggleSection('fab')}
        >
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
              Kemunculan Tombol Melayang
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'contextual', label: 'Kontekstual Tiap Menu' },
                  { id: 'home_only', label: 'Hanya di Home' },
                  { id: 'hidden', label: 'Sembunyikan' },
                ] as Array<{ id: FabMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={fabMode === opt.id}
                  onClick={() => setFabMode(opt.id)}
                  className={`min-h-[44px] md:min-h-[38px] rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                    fabMode === opt.id
                      ? 'bg-[#2563EB] text-white'
                      : 'border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {fabMode === 'contextual' && (
            <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] leading-relaxed">
              Tiap halaman otomatis menyesuaikan: <strong>Money</strong> (Transaksi, Struk, Split),{' '}
              <strong>Stocks</strong> (Tambah Emiten), <strong>Calendar</strong> (Acara dan Siklus),{' '}
              <strong>Workspace</strong> (Note dan Ide), dan <strong>Home</strong> memakai aksi
              pilihan di bawah.
            </p>
          )}

          {fabMode !== 'hidden' && (
            <>
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                  Aksi Cepat Pilihan (1 aksi = 1-tap langsung)
                </p>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'transaction', label: 'Catat Transaksi' },
                      { id: 'receipt', label: 'Scan Struk OCR' },
                      { id: 'split', label: 'Split Bill' },
                      { id: 'idea', label: 'Tambah Ide' },
                      { id: 'note', label: 'Tulis Note' },
                    ] as Array<{ id: QuickActionKey; label: string }>
                  ).map((act) => {
                    const active = fabActions.includes(act.id);
                    return (
                      <button
                        key={act.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleFabAction(act.id)}
                        className={`min-h-[44px] md:min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA] border border-[#2563EB]/40 dark:border-[#60A5FA]/40'
                            : 'border border-[#E9E9E7] dark:border-[#2F2F2F] text-[#5C5C57] dark:text-[#9B9B97]'
                        }`}
                      >
                        {active ? (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{act.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {fabActions.length === 2 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                    Gaya Saat 2 Aksi Dipilih
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'auto', label: '2 Tombol Cepat' },
                        { id: 'sheet', label: '1 Tombol (Pop-up)' },
                      ] as Array<{ id: FabLayout; label: string }>
                    ).map((g) => {
                      const isSelected =
                        fabLayout === g.id || (g.id === 'auto' && fabLayout === 'dual');
                      return (
                        <button
                          key={g.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setFabLayout(g.id)}
                          className={`min-h-[44px] md:min-h-[38px] rounded-lg px-3 py-2 text-xs font-semibold ${
                            isSelected
                              ? 'bg-[#2563EB] text-white'
                              : 'border border-[#E9E9E7] dark:border-[#2F2F2F] text-[#5C5C57] dark:text-[#9B9B97]'
                          }`}
                        >
                          {g.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </CollapsibleSection>
      </div>

      {/* Group 3: Keamanan & Aplikasi */}
      <div className="space-y-2.5">
        <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[#5C5C57] dark:text-[#9B9B97]">
          Keamanan &amp; Aplikasi
        </h2>

        <CollapsibleSection
          id="security"
          icon={<Lock className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]" aria-hidden="true" />}
          title="Kunci PIN Keamanan"
          badge={hasPin ? 'PIN Aktif' : 'Belum aktif'}
          badgeTone={hasPin ? 'positive' : 'neutral'}
          summary="Lindungi data keuangan dengan kunci PIN 4 sampai 6 digit"
          isOpen={openSections.security}
          onToggle={() => toggleSection('security')}
        >
          {hasPin && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPinLocked(true)}
                className="min-h-[40px] rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] px-3 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A]"
              >
                Kunci Layar Sekarang
              </button>
            </div>
          )}

          <form onSubmit={(e) => void handleSavePin(e, false)} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="settings-pin"
                  className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1"
                >
                  PIN Baru (4-6 digit)
                </label>
                <input
                  id="settings-pin"
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4,6}"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="Contoh: 123456"
                  className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                />
              </div>
              {!isGoogleUser && (
                <div>
                  <label
                    htmlFor="settings-password"
                    className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1"
                  >
                    Password Akun Saat Ini
                  </label>
                  <input
                    id="settings-password"
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Konfirmasi password akun"
                    className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                  />
                </div>
              )}
              {isGoogleUser && hasPin && (
                <div>
                  <label
                    htmlFor="settings-current-pin"
                    className="block text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] mb-1"
                  >
                    PIN Saat Ini (Wajib untuk Ubah/Hapus)
                  </label>
                  <input
                    id="settings-current-pin"
                    type="password"
                    inputMode="numeric"
                    pattern="\d{4,6}"
                    maxLength={6}
                    required
                    value={currentPin}
                    onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Masukkan PIN lama"
                    className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                  />
                </div>
              )}
            </div>

            {pinMsg && (
              <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {pinMsg}
              </p>
            )}
            {pinErr && (
              <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {pinErr}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={
                  savingPin ||
                  pin.length < 4 ||
                  (isGoogleUser && hasPin && currentPin.length < 4)
                }
                className="min-h-[44px] md:min-h-[38px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white disabled:opacity-40 transition-colors"
              >
                {hasPin ? 'Ubah PIN' : 'Aktifkan PIN'}
              </button>
              {hasPin && (
                <button
                  type="button"
                  disabled={
                    savingPin ||
                    (!isGoogleUser && !currentPassword) ||
                    (isGoogleUser && currentPin.length < 4)
                  }
                  onClick={(e) => void handleSavePin(e, true)}
                  className="min-h-[44px] md:min-h-[38px] rounded-lg border border-rose-600/40 dark:border-rose-400/40 px-4 py-2 text-sm font-medium text-rose-600 dark:text-rose-400 disabled:opacity-40"
                >
                  Nonaktifkan PIN
                </button>
              )}
            </div>
          </form>
        </CollapsibleSection>

        <CollapsibleSection
          id="pwa"
          icon={
            <Smartphone className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
          }
          title="Pasang Aplikasi PWA (Android & iPhone)"
          badge={isStandalone ? 'Terpasang' : 'Panduan'}
          badgeTone={isStandalone ? 'positive' : 'neutral'}
          summary="Cara menambah AssistHantu ke Home Screen agar seperti aplikasi native"
          isOpen={openSections.pwa}
          onToggle={() => toggleSection('pwa')}
        >
          <PwaTutorialContent />
        </CollapsibleSection>

        <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Watermark KTP (Lokal)</h3>
          </div>
          <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
            Tambahkan teks verifikasi dan tanggal pada foto KTP. Diproses 100% di browser tanpa upload ke server.
          </p>
          <Link
            to="/watermark-ktp"
            className="min-h-[42px] inline-flex items-center gap-2 rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#F7F7F5] dark:bg-[#191919] px-3.5 py-2 text-xs font-semibold hover:border-[#2563EB] dark:hover:border-[#60A5FA] transition-colors"
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Buka Watermark KTP
          </Link>
        </div>

        <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Download className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Ekspor &amp; Backup Data</h3>
          </div>
          <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
            Unduh seluruh riwayat transaksi ke Excel/CSV atau simpan cadangan lengkap akun Anda dalam format JSON.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={downloadingBackup !== null}
              onClick={() => void handleDownloadExport('csv')}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#F7F7F5] dark:bg-[#191919] px-3.5 py-2 text-xs font-semibold hover:bg-[#E9E9E7]/60 dark:hover:bg-[#2A2A2A] disabled:opacity-50 transition-colors"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {downloadingBackup === 'csv' ? 'Menyiapkan...' : 'Ekspor Transaksi (CSV)'}
            </button>
            <button
              type="button"
              disabled={downloadingBackup !== null}
              onClick={() => void handleDownloadExport('json')}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {downloadingBackup === 'json' ? 'Menyiapkan...' : 'Unduh Semua Data (JSON)'}
            </button>
          </div>
          {backupStatus && (
            <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {backupStatus}
            </p>
          )}
          <CsvImportPanel />
        </div>

        <div className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Ruang Bersama (Shared Space)</h3>
          </div>
          <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
            Pengaturan berbagi &amp; hapus ruang bersama sekarang dipindahkan ke menu <strong>For Relationship</strong> agar kamu bisa mencentang bagian mana saja yang ingin dibagikan.
          </p>
          <Link
            to="/relationship?tab=berbagi"
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
          >
            Kelola Ruang Bersama di Love
          </Link>
        </div>
      </div>

      <div className="pt-2 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('assisthantu:open-whats-new'))}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] px-4 py-2 text-sm font-medium hover:border-[#2563EB] transition-colors"
        >
          <Sparkles className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
          Lihat Update Baru (v{APP_VERSION})
        </button>
        <button
          type="button"
          onClick={() => {
            void apiFetch('/auth/logout', { method: 'POST' })
              .catch(() => undefined)
              .finally(() => {
                void signOutFirebase().catch(() => undefined);
                logout();
              });
          }}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-rose-600/40 dark:border-rose-400/40 px-4 py-2 text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Keluar dari Akun
        </button>
      </div>
    </div>
  );
}
