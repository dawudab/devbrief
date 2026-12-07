import { NavLink } from 'react-router-dom';
import { Newspaper, Map as MapIcon, ClipboardList, Activity, Settings } from 'lucide-react';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useTickets } from '@/hooks/useWorkspaceData';
import { cn } from '@/lib/utils';

export function BottomNav() {
  const { isDeveloper } = useWorkspace();
  const { t } = useLanguage();
  const { tickets } = useTickets();
  const openTickets = tickets.filter((t) => t.status !== 'completed').length;

  const items = [
    { to: '/', label: t('nav.feed'), icon: Newspaper, end: true },
    { to: '/roadmap', label: t('nav.roadmap'), icon: MapIcon },
    { to: '/requests', label: t('nav.requests'), icon: ClipboardList, badge: openTickets },
    ...(isDeveloper ? [{ to: '/activity', label: t('nav.webhooks'), icon: Activity }] : []),
    { to: '/settings', label: t('nav.settings'), icon: Settings },
  ];

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/90 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] backdrop-blur-lg dark:border-slate-800 dark:bg-slate-900/90 lg:hidden" aria-label="Primary">
      <ul className="mx-auto flex w-full max-w-4xl">
        {items.map(({ to, label, icon: Icon, end, badge }) => (
          <li key={to} className="min-w-0 flex-1">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'relative flex h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors',
                  isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span className={cn('relative flex h-8 w-12 items-center justify-center rounded-full transition-colors', isActive && 'bg-blue-50 dark:bg-blue-500/15')}>
                    <Icon className="h-[21px] w-[21px]" strokeWidth={isActive ? 2.25 : 1.75} />
                    {badge > 0 && (
                      <span className="absolute end-1.5 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-slate-900">
                        {badge}
                      </span>
                    )}
                  </span>
                  <span className="max-w-full truncate">{label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
