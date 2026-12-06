import { Outlet } from 'react-router-dom';
import { useWorkspace } from '@/context/WorkspaceContext';
import { usePresenceHeartbeat } from '@/hooks/usePresence';
import { Header } from './Header';
import { BottomNav } from './BottomNav';

export function AppShell() {
  const { workspaceId } = useWorkspace();
  usePresenceHeartbeat();
  return (
    <div className="min-h-dvh bg-ink-50 text-ink-900 dark:bg-slate-950 dark:text-slate-100">
      <Header />
      <main key={workspaceId} className="mx-auto w-full max-w-3xl px-4 pb-[calc(env(safe-area-inset-bottom)+6.5rem)] pt-5 sm:px-6 md:pb-12 md:pt-7">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  );
}

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-ink-900 dark:text-slate-100 sm:text-[26px]">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-ink-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
