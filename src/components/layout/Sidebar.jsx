import { NavLink } from 'react-router-dom';
import { Newspaper, Map as MapIcon, ClipboardList, Activity, Settings } from 'lucide-react';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useTickets } from '@/hooks/useWorkspaceData';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';
import { cn } from '@/lib/utils';

export function Sidebar() {
  const { isDeveloper } = useWorkspace();
  const { t } = useLanguage();
  const { tickets } = useTickets();
  const openTickets = tickets.filter((tk) => tk.status !== 'completed').length;

  const navItems = [
    { to: '/', label: t('nav.feed'), icon: Newspaper, end: true },
    { to: '/roadmap', label: t('nav.roadmap'), icon: MapIcon },
    { to: '/requests', label: t('nav.requests'), icon: ClipboardList, badge: openTickets },
    ...(isDeveloper ? [{ to: '/activity', label: t('nav.webhooks'), icon: Activity }] : []),
    { to: '/settings', label: t('nav.settings'), icon: Settings },
  ];

  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-e border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:flex">
      {/* Brand header */}
      <div className="flex h-16 items-center gap-2.5 border-b border-slate-100 px-5 dark:border-slate-800">
        <img src="/favicon.svg" alt="DevBrief" className="h-8 w-8 shrink-0 rounded-xl shadow-sm" />
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">DevBrief</span>
      </div>

      {/* Workspace Switcher */}
      <div className="border-b border-slate-100 p-3 dark:border-slate-800">
        <div className="rounded-2xl bg-slate-50 p-1.5 ring-1 ring-inset ring-slate-200/70 dark:bg-slate-800/60 dark:ring-slate-700/80">
          <WorkspaceSwitcher fullWidth />
        </div>
      </div>

      {/* Primary vertical navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Sidebar primary">
        {navItems.map(({ to, label, icon: Icon, end, badge }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
              )
            }
          >
            <Icon className="h-[18px] w-[18px] shrink-0" />
            <span className="min-w-0 flex-1 truncate">{label}</span>
            {badge > 0 && (
              <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">
                {badge}
              </span>
            )}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
