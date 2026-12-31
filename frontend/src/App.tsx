import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { CardSkeleton } from '@/components/StateViews';
import { LoginPage } from '@/features/auth/LoginPage';
import { useAuthStore } from '@/stores/authStore';
import { useUIStore } from '@/stores/uiStore';

const CalendarPage = lazy(() =>
  import('@/features/calendar/CalendarPage').then((m) => ({ default: m.CalendarPage })),
);
const DashboardPage = lazy(() =>
  import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const MoneyPage = lazy(() =>
  import('@/features/money/MoneyPage').then((m) => ({ default: m.MoneyPage })),
);
const SettingsPage = lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const StocksPage = lazy(() =>
  import('@/features/stocks/StocksPage').then((m) => ({ default: m.StocksPage })),
);
const FeaturesPage = lazy(() =>
  import('@/features/features/FeaturesPage').then((m) => ({ default: m.FeaturesPage })),
);
const RelationshipPage = lazy(() =>
  import('@/features/relationship/RelationshipPage').then((m) => ({
    default: m.RelationshipPage,
  })),
);
const ToolsPage = lazy(() =>
  import('@/features/tools/ToolsPage').then((m) => ({ default: m.ToolsPage })),
);
const WatermarkKtpPage = lazy(() =>
  import('@/features/watermark/WatermarkKtpPage').then((m) => ({ default: m.WatermarkKtpPage })),
);
const WorkspacePage = lazy(() =>
  import('@/features/workspace/WorkspacePage').then((m) => ({ default: m.WorkspacePage })),
);

function RouteFallback() {
  return (
    <div className="space-y-3 py-4">
      <CardSkeleton />
      <CardSkeleton />
    </div>
  );
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const token = useAuthStore((s) => s.token);
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return (
    <Layout>
      <Suspense fallback={<RouteFallback />}>{children}</Suspense>
    </Layout>
  );
}

function HomeEntry() {
  const appTemplate = useUIStore((s) => s.appTemplate);
  const moneyEnabled = useUIStore((s) => s.featureFlags.money);
  if (appTemplate === 'finance_focus' && moneyEnabled) {
    return <Navigate to="/money?tab=overview" replace />;
  }
  return <DashboardPage />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <HomeEntry />
          </ProtectedRoute>
        }
      />
      <Route
        path="/money"
        element={
          <ProtectedRoute>
            <MoneyPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/stocks"
        element={
          <ProtectedRoute>
            <StocksPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/calendar"
        element={
          <ProtectedRoute>
            <CalendarPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/workspace"
        element={
          <ProtectedRoute>
            <WorkspacePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/features"
        element={
          <ProtectedRoute>
            <FeaturesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/relationship"
        element={
          <ProtectedRoute>
            <RelationshipPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/tools"
        element={
          <ProtectedRoute>
            <ToolsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/watermark-ktp"
        element={
          <ProtectedRoute>
            <WatermarkKtpPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
