import { Outlet } from 'react-router-dom';
import { useWorkspace } from '@/context/WorkspaceContext';
import { usePresenceHeartbeat } from '@/hooks/usePresence';
import { Header } from './Header';
import { BottomNav } from './BottomNav';

export function AppShell() {
  const { workspaceId } = useWorkspace();
  usePresenceHeartbeat();
  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Header />
      <main
        key={workspaceId}
        className="mx-auto w-full min-w-0 max-w-4xl flex-1 px-4 py-6 pb-28 sm:px-6 md:pb-10"
      >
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
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-[26px]">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>}
      </div>
      {action && <div className="min-w-0 max-w-full">{action}</div>}
    </div>
  );
}
