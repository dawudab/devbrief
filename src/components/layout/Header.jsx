import { useNavigate } from 'react-router-dom';
import { Languages, Sparkles, X } from 'lucide-react';
import { backend } from '@/lib/data';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useWorkspacePresence, PresenceBadge } from '@/hooks/usePresence';
import { roleMeta } from '@/lib/constants';
import { Badge } from '@/components/ui/Badge';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';

export function Header() {
  const { user, isSandbox, exitSandbox } = useAuth();
  const { role } = useWorkspace();
  const { t, lang, setLang } = useLanguage();
  const { presenceByUid } = useWorkspacePresence();
  const navigate = useNavigate();
  const meta = roleMeta(role);
  const myPresence = user?.uid ? presenceByUid[user.uid] : null;

  const handleCreateFreeAccount = () => {
    exitSandbox();
    navigate('/signin');
  };

  const handleExitSandbox = () => {
    exitSandbox();
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur-lg dark:border-slate-800 dark:bg-slate-900/90">
      {isSandbox ? (
        <div className="bg-gradient-to-r from-brand-700 via-brand-600 to-ink-900 px-4 py-2 text-white">
          <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-medium">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span className="font-semibold">{t('sandbox.banner')}</span>
              <span className="hidden text-white/75 sm:inline">· {t('sandbox.sub')}</span>
            </div>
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
          <div className="bg-slate-900 px-4 py-1 text-center text-[11px] font-medium text-white/85 dark:bg-slate-800">
            {t('demo.banner')}
          </div>
        )
      )}

      <div className="mx-auto flex h-16 w-full max-w-4xl items-center justify-between gap-2 px-4 sm:px-6 md:justify-end">
        {/* Mobile-only compact WorkspaceSwitcher */}
        <div className="min-w-0 flex-1 md:hidden">
          <WorkspaceSwitcher />
        </div>

        {/* Utility controls (always clean, never clipped) */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <ThemeToggle className="shrink-0" />
          <button
            type="button"
            onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
            aria-label={t('settings.language')}
            title={lang === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
            className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Languages className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
            <span>{lang === 'ar' ? 'EN' : 'عربي'}</span>
          </button>
          {user && <PresenceBadge presence={myPresence} showLastSeen={false} className="hidden shrink-0 whitespace-nowrap md:inline-flex" />}
          {role && (
            <Badge tone={meta.tone} className="hidden shrink-0 whitespace-nowrap sm:inline-flex">
              {t(`role.${role}`)}
            </Badge>
          )}
        </div>
      </div>
    </header>
  );
}
