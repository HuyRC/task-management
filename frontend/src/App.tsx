import { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { queryClient } from './lib/queryClient';
import { useAuthStore } from './store/authStore';
import { useThemeStore } from './store/themeStore';
import { useNotifications } from './hooks/useNotifications';
import GlobalQuickAiListener from './components/ai/quick-ai/GlobalQuickAiListener';
import GuideChatbotWidget from './components/ai/guide/GuideChatbotWidget';
import { cleanupOrphanAttachments } from './api/attachments';
import { warmupAiModels } from './api/ai';
import './index.css';

const AuthPage = lazy(() => import('./pages/AuthPage'));
const TasksPage = lazy(() => import('./pages/TasksPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const ProjectsPage = lazy(() => import('./pages/ProjectsPage'));
const RecurringTasksPage = lazy(() => import('./pages/RecurringTasksPage'));

function PageLoader() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
      <div className="spinner" style={{ width: 32, height: 32 }} />
    </div>
  );
}

/**
 * Listens to Supabase Realtime notifications and triggers toast alerts.
 */
function NotificationListener() {
  useNotifications();
  return null;
}

function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, isLoading, isRecoveryMode, needsMfaVerification } = useAuthStore();

  if (isLoading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
        <div className="spinner" style={{ width: 32, height: 32 }} />
      </div>
    );
  }

  const isResetFlow =
    isRecoveryMode ||
    (typeof window !== 'undefined' &&
      (window.location.search.includes('mode=reset-password') ||
        window.location.search.includes('type=recovery')));

  if (isResetFlow) {
    return <Navigate to="/auth?mode=reset-password" replace />;
  }

  if (!user || needsMfaVerification) return <Navigate to="/auth" replace />;
  return <>{children}</>;
}

function GuestGuard({ children }: { children: React.ReactNode }) {
  const { user, isLoading, isRecoveryMode, needsMfaVerification } = useAuthStore();
  const location = useLocation();

  if (isLoading) return null;

  const params = new URLSearchParams(location.search);
  const isResetFlow =
    isRecoveryMode ||
    params.get('mode') === 'reset-password' ||
    params.get('type') === 'recovery';

  if (user && !isResetFlow && !needsMfaVerification) return <Navigate to="/tasks" replace />;
  return <>{children}</>;
}

export default function App() {
  const { initialize, user } = useAuthStore();
  const theme = useThemeStore((s) => s.theme);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    initialize().then((fn) => { cleanup = fn; });
    cleanupOrphanAttachments().catch(() => {});
    return () => { cleanup?.(); };
  }, [initialize]);

  useEffect(() => {
    if (!user?.id) return;
    warmupAiModels().catch(() => {});
  }, [user?.id]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        {/* Global QuickAI keyboard shortcut & unfinished form guard */}
        <GlobalQuickAiListener />
        {/* Built-in AI User Guide Chatbot */}
        <GuideChatbotWidget />
        {/* Realtime notification subscriber */}
        <NotificationListener />
        <Suspense fallback={<PageLoader />}>
          <Routes>
          <Route path="/" element={<Navigate to="/tasks" replace />} />
          <Route
            path="/auth"
            element={
              <GuestGuard>
                <AuthPage />
              </GuestGuard>
            }
          />
          <Route
            path="/tasks"
            element={
              <AuthGuard>
                <TasksPage />
              </AuthGuard>
            }
          />
          <Route
            path="/dashboard"
            element={
              <AuthGuard>
                <DashboardPage />
              </AuthGuard>
            }
          />
          <Route
            path="/projects"
            element={
              <AuthGuard>
                <ProjectsPage />
              </AuthGuard>
            }
          />
          <Route
            path="/projects/:projectId"
            element={
              <AuthGuard>
                <ProjectsPage />
              </AuthGuard>
            }
          />
          <Route
            path="/recurring"
            element={
              <AuthGuard>
                <RecurringTasksPage />
              </AuthGuard>
            }
          />
          <Route
            path="/notifications"
            element={
              <AuthGuard>
                <NotificationsPage />
              </AuthGuard>
            }
          />
          <Route
            path="/account"
            element={
              <AuthGuard>
                <AccountPage />
              </AuthGuard>
            }
          />
          <Route path="*" element={<Navigate to="/tasks" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
      {/* Global toast notification system */}
      <Toaster
        theme={theme}
        position="top-center"
        expand={false}
        visibleToasts={3}
        closeButton
        toastOptions={{
          className: 'app-sonner-toast',
          style: {
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-text)',
            boxShadow: 'var(--shadow-lg)',
            borderRadius: '14px',
            padding: '14px 16px',
            fontFamily: 'var(--font-sans)',
          },
          classNames: {
            title: 'app-sonner-title',
            description: 'app-sonner-description',
            closeButton: 'app-sonner-close',
          },
        }}
      />
    </QueryClientProvider>
  );
}
