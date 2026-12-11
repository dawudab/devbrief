import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Ban, LogOut } from 'lucide-react';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { WorkspaceProvider, useWorkspace } from '@/context/WorkspaceContext';
import { ToastProvider } from '@/context/ToastContext';
import { LanguageProvider, useLanguage } from '@/context/LanguageContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { AppShell } from '@/components/layout/AppShell';
import { PwaBanners } from '@/components/layout/PwaBanners';
import { Button } from '@/components/ui/Button';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { FullScreenLoader } from '@/components/ui/Feedback';
import { LandingPage } from '@/pages/LandingPage';
import { SignInPage } from '@/pages/SignInPage';
import { PrivacyPage } from '@/pages/PrivacyPage';
import { TermsPage } from '@/pages/TermsPage';
import { SecurityPage } from '@/pages/SecurityPage';
import { AdminPage } from '@/pages/AdminPage';
import { DEMO_OWNER_WORKSPACE_ID } from '@/lib/data/demoIds';
import { OnboardingPage } from '@/pages/OnboardingPage';
import { FeedPage } from '@/pages/FeedPage';
import { RoadmapPage } from '@/pages/RoadmapPage';
import { RequestsPage } from '@/pages/RequestsPage';
import { ActivityPage } from '@/pages/ActivityPage';
import { SettingsPage } from '@/pages/SettingsPage';

function DemoSandboxLauncher() {
  const { enterSandbox } = useAuth();
  useEffect(() => {
    enterSandbox('owner');
  }, [enterSandbox]);
  return <Navigate to="/" replace />;
}

/**
 * `/?demo=1&role=owner|dev` deep links: enter the Sandbox and pre-select the Owner workspace (Acme Coffee) or the
 * Lead Dev workspace (Core API & Checkout). Both stay available in the header WorkspaceSwitcher.
 */
function DemoLinkHandler() {
  const location = useLocation();
  const navigate = useNavigate();
  const { enterSandbox } = useAuth();
  const { switchWorkspace } = useWorkspace();
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('demo') !== '1') return;
    // Both demos open the same shared project; only the persona differs (Owner: Sarah · Lead Dev: Alex).
    switchWorkspace(DEMO_OWNER_WORKSPACE_ID);
    enterSandbox(params.get('role') === 'dev' ? 'lead_dev' : 'owner');
    params.delete('demo');
    params.delete('role');
    const rest = params.toString();
    navigate({ pathname: '/', search: rest ? `?${rest}` : '' }, { replace: true });
  }, [location.search, enterSandbox, switchWorkspace, navigate]);
  return null;
}

function SuspendedAccountScreen() {
  const { user, signOut } = useAuth();
  const { t } = useLanguage();

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-ink-50 px-5 py-12 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-3xl bg-white p-7 text-center shadow-elevated ring-1 ring-ink-200/80 dark:bg-slate-900 dark:ring-slate-800">
        <div className="flex justify-end">
          <LanguageSwitcher compact />
        </div>

        <span className="mx-auto mt-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-400 dark:ring-rose-800/60">
          <Ban className="h-7 w-7" />
        </span>

        <h1 className="mt-4 font-display text-2xl font-bold text-ink-950 dark:text-slate-100">{t('suspended.title')}</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-600 dark:text-slate-300">{t('suspended.desc')}</p>
        <p className="mt-2 text-xs text-ink-400 dark:text-slate-400">{t('suspended.hint')}</p>

        {user?.email && (
          <p className="mt-4 rounded-xl bg-ink-50 px-3 py-2 font-mono text-xs text-ink-600 ring-1 ring-inset ring-ink-200 dark:bg-slate-800/80 dark:text-slate-300 dark:ring-slate-700">
            {user.email}
          </p>
        )}

        <Button
          size="lg"
          variant="dark"
          icon={LogOut}
          onClick={signOut}
          className="mt-6 w-full"
        >
          {t('suspended.signOut')}
        </Button>
      </div>
    </div>
  );
}

function AppRoutes() {
  const { user, isSuperAdmin, isSuspended, loading: authLoading } = useAuth();
  const { workspaces, workspace, loading } = useWorkspace();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const inviteParam = params.get('invite') || params.get('code');
  const isGithubCallback = Boolean(params.get('installation_id') || params.get('github'));

  const isLegalRoute = ['/privacy', '/terms', '/security'].includes(location.pathname);
  if (isLegalRoute) {
    return (
      <Routes>
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/security" element={<SecurityPage />} />
      </Routes>
    );
  }

  if (authLoading) return <FullScreenLoader />;

  // 1. Unauthenticated visitors: Public Landing Page at /, Sign-In at /signin, Full Sandbox at /demo
  if (!user) {
    if (inviteParam && !isGithubCallback && location.pathname !== '/signin') {
      return <Navigate to={`/signin?invite=${encodeURIComponent(inviteParam)}`} replace />;
    }
    return (
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/signin" element={<SignInPage />} />
        <Route path="/demo" element={<DemoSandboxLauncher />} />
        <Route path="/admin" element={<Navigate to="/signin?admin=1" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  // 2. Super Admin session: strictly routed to /admin
  if (isSuperAdmin) {
    return (
      <Routes>
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    );
  }

  // 3. Suspended account: immediately block workspace access
  if (isSuspended) {
    return <SuspendedAccountScreen />;
  }

  // 4. Authenticated active user: bypass Landing Page & Sign-In Page and open workspace
  if (location.pathname === '/demo') {
    return <Navigate to="/" replace />;
  }
  if (workspaces === null) return <FullScreenLoader label="Loading your workspaces…" />;
  if (workspaces.length === 0) return <OnboardingPage />;
  if (isGithubCallback && location.pathname !== '/settings') {
    return <Navigate to={`/settings${location.search}`} replace />;
  }
  if (!isGithubCallback && ((inviteParam && location.pathname !== '/onboarding') || location.pathname === '/join')) {
    const target = inviteParam ? `/onboarding?invite=${encodeURIComponent(inviteParam)}` : '/onboarding';
    return <Navigate to={target} replace />;
  }
  if (loading) return <FullScreenLoader label="Opening workspace…" />;
  if (!workspace) return <FullScreenLoader label="You no longer have access to this workspace." />;

  return (
    <Routes>
      <Route path="/onboarding" element={<OnboardingPage />} />
      <Route element={<AppShell />}>
        <Route index element={<FeedPage />} />
        <Route path="roadmap" element={<RoadmapPage />} />
        <Route path="requests" element={<RequestsPage />} />
        <Route path="activity" element={<ActivityPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>
            <AuthProvider>
              <WorkspaceProvider>
                <PwaBanners />
                <DemoLinkHandler />
                <AppRoutes />
              </WorkspaceProvider>
            </AuthProvider>
          </ToastProvider>
        </LanguageProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
