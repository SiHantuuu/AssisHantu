import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { LoginPage } from '@/features/auth/LoginPage';
import { CalendarPage } from '@/features/calendar/CalendarPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { MoneyPage } from '@/features/money/MoneyPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { StocksPage } from '@/features/stocks/StocksPage';
import { WatermarkKtpPage } from '@/features/watermark/WatermarkKtpPage';
import { WorkspacePage } from '@/features/workspace/WorkspacePage';
import { useAuthStore } from '@/stores/authStore';
import { useUIStore } from '@/stores/uiStore';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const token = useAuthStore((s) => s.token);
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return <Layout>{children}</Layout>;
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
