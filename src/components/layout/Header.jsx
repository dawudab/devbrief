import { NavLink, useNavigate } from 'react-router-dom';
import { Newspaper, Map as MapIcon, ClipboardList, Activity, Settings, Sparkles, X, Building2, Code2 } from 'lucide-react';
import { backend } from '@/lib/data';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useTickets } from '@/hooks/useWorkspaceData';
import { useWorkspacePresence } from '@/hooks/usePresence';
import { useNow } from '@/hooks/useNow';
import { isMemberOnline, roleMeta } from '@/lib/constants';
import { Badge } from '@/components/ui/Badge';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';
import { DEMO_OWNER_WORKSPACE_ID } from '@/lib/data/demoIds';
import { cn } from '@/lib/utils';

export function Header() {
  const { user, isSandbox, exitSandbox } = useAuth();
  const { role, isDeveloper, switchWorkspace } = useWorkspace();
  const { t } = useLanguage();
  const { tickets } = useTickets();
  const { presenceByUid } = useWorkspacePresence();
  const now = useNow(15_000);
  const navigate = useNavigate();

  const meta = roleMeta(role);
  const myPresence = user?.uid ? presenceByUid[user.uid] : null;
  const online = isMemberOnline(myPresence, now);
  const openTickets = tickets.filter((tk) => tk.status !== 'completed').length;

  const navItems = [
    { to: '/', label: t('nav.feed'), icon: Newspaper, end: true },
    { to: '/roadmap', label: t('nav.roadmap'), icon: MapIcon },
    { to: '/requests', label: t('nav.requests'), icon: ClipboardList, badge: openTickets },
    ...(isDeveloper ? [{ to: '/activity', label: t('nav.webhooks'), icon: Activity }] : []),
    { to: '/settings', label: t('nav.settings'), icon: Settings },
  ];

  const handleCreateFreeAccount = () => {
    exitSandbox();
    navigate('/signin');
  };

  // Sandbox: flip between the Owner (Sarah) and Lead Dev (Alex) accounts on the same shared project.
  const demoPersona = user?.roleHint;
  const handleSwitchPersona = (persona) => {
    if (persona === demoPersona) return;
    switchWorkspace(DEMO_OWNER_WORKSPACE_ID);
    backend.setDemoPersona(persona);
  };

  const renderPersonaToggle = (className) => (
    <div
      role="group"
      aria-label={t('sandbox.viewingAs')}
      className={cn('flex items-center gap-0.5 rounded-full bg-white/15 p-0.5 ring-1 ring-inset ring-white/20', className)}
    >
      {[
        { id: 'owner', label: t('sandbox.asOwner'), icon: Building2 },
        { id: 'lead_dev', label: t('sandbox.asLeadDev'), icon: Code2 },
      ].map((opt) => {
        const active = demoPersona === opt.id;
        const Icon = opt.icon;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => handleSwitchPersona(opt.id)}
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:flex-none',
              active ? 'bg-white text-brand-700 shadow-sm' : 'text-white/85 hover:bg-white/15',
            )}
          >
            <Icon className="h-3 w-3" aria-hidden="true" />
            {opt.label}
          </button>
        );
      })}
    </div>
  );
  const personaToggle = renderPersonaToggle('order-last w-full sm:order-none sm:w-auto');

  const handleExitSandbox = () => {
    exitSandbox();
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
      {isSandbox ? (
        <div className="bg-gradient-to-r from-brand-700 via-brand-600 to-ink-900 px-4 py-2 text-white">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-medium">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span className="font-semibold">{t('sandbox.banner')}</span>
              <span className="hidden text-white/75 lg:inline">· {t('sandbox.sub')}</span>
            </div>
            {personaToggle}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCreateFreeAccount}
                className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-brand-700 shadow-sm transition hover:bg-brand-50"
              >
                {t('sandbox.cta')}
              </button>
              <button
                type="button"
                onClick={handleExitSandbox}
                aria-label={t('sandbox.exit')}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium text-white/90 hover:bg-white/25"
              >
                <X className="h-3 w-3" />
                <span className="hidden sm:inline">{t('sandbox.exit')}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        backend.mode === 'demo' && (
          <div className="bg-slate-900 px-4 py-1.5 text-[11px] font-medium text-white/85 dark:bg-slate-800">
            <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1.5 sm:justify-between">
              <span className="text-center">{t('demo.banner')}</span>
              {renderPersonaToggle('w-full sm:w-auto')}
            </div>
          </div>
        )
      )}

      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left Zone: Brand mark + compact single-line Workspace Switcher */}
        <div className="flex min-w-0 max-w-[200px] shrink-0 items-center gap-1.5 xl:max-w-[240px]">
          <NavLink
            to="/"
            aria-label="DevBrief Home"
            className="hidden shrink-0 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:inline-flex"
          >
            <BrandLogo size="sm" />
          </NavLink>
          <div className="min-w-0 flex-1">
            <WorkspaceSwitcher />
          </div>
        </div>

        {/* Center Zone: Desktop Navigation Tabs (lg+ only) */}
        <nav className="hidden shrink-0 items-center gap-1 lg:flex" aria-label="Desktop primary">
          {navItems.map(({ to, label, icon: Icon, end, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
              {badge > 0 && (
                <span className="ms-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {badge}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Right Zone: Compact Utility Controls */}
        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle className="h-8 w-8 shrink-0" />
          <LanguageSwitcher compact className="shrink-0" />

          {(isSandbox || backend.mode === 'demo') ? (
            <Badge tone="brand" className="hidden shrink-0 whitespace-nowrap px-2.5 py-1 text-xs font-medium sm:inline-flex">
              {role === 'owner' ? t('demo.sampleClientView') : t('demo.demoWorkspace')}
            </Badge>
          ) : (
            <>
              {user && (
                <span
                  title={online ? t('presence.online') : t('presence.offline')}
                  className={cn(
                    'hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1 text-xs font-medium ring-1 ring-inset lg:inline-flex',
                    online
                      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30'
                      : 'bg-slate-100 text-slate-500 ring-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700',
                  )}
                >
                  <span className={cn('h-2 w-2 shrink-0 rounded-full', online ? 'bg-emerald-500' : 'bg-slate-400')} />
                  <span className="hidden xl:inline">{online ? t('presence.online') : t('presence.offline')}</span>
                </span>
              )}

              {role && (
                <Badge tone={meta.tone} className="hidden shrink-0 whitespace-nowrap px-2.5 py-1 text-xs font-medium sm:inline-flex">
                  {t(`role.${role}`)}
                </Badge>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  );
}
