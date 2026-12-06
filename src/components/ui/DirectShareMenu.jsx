import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Mail, ExternalLink, X } from 'lucide-react';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { roleMeta } from '@/lib/constants';
import { mailtoLink, normalizeEmail, normalizeWhatsapp, whatsappLink } from '@/lib/contact';
import { Avatar } from './Avatar';
import { Badge } from './Badge';
import { cn } from '@/lib/utils';

/**
 * Quick "Share via WhatsApp" and "Share via Email" buttons with a teammate picker popover.
 * Lets the user pick a workspace teammate (pre-filling their WhatsApp number or email) or
 * open WhatsApp / Email directly with the pre-formatted message.
 */
export function DirectShareActions({ subject, body, compact = false, className }) {
  const { workspace } = useWorkspace();
  const { t } = useLanguage();
  const [channel, setChannel] = useState(null); // 'whatsapp' | 'email' | null
  const rootRef = useRef(null);

  useEffect(() => {
    if (!channel) return;
    const onPointerDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setChannel(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [channel]);

  const teammates = Object.entries(workspace?.members || {}).map(([uid, memberRole]) => {
    const profile = workspace?.profiles?.[uid] || {};
    return {
      uid,
      role: memberRole,
      name: profile.name || 'Member',
      whatsapp: normalizeWhatsapp(profile.whatsapp),
      email: normalizeEmail(profile.email),
    };
  });

  const toggle = (next, e) => {
    e.stopPropagation();
    e.preventDefault();
    setChannel((curr) => (curr === next ? null : next));
  };

  return (
    <div ref={rootRef} className={cn('relative inline-flex flex-wrap items-center gap-1.5', className)} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={(e) => toggle('whatsapp', e)}
        aria-label={t('share.whatsapp')}
        title={t('share.whatsapp')}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full font-medium transition',
          compact ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-xs',
          channel === 'whatsapp'
            ? 'bg-emerald-600 text-white'
            : 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
        )}
      >
        <MessageCircle className="h-3.5 w-3.5 shrink-0" />
        <span>{compact ? t('share.whatsappShort') : t('share.whatsapp')}</span>
      </button>

      <button
        type="button"
        onClick={(e) => toggle('email', e)}
        aria-label={t('share.email')}
        title={t('share.email')}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full font-medium transition',
          compact ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-xs',
          channel === 'email'
            ? 'bg-ink-900 text-white'
            : 'bg-ink-50 text-ink-700 ring-1 ring-inset ring-ink-200 hover:bg-ink-100 dark:bg-slate-800/70 dark:text-slate-300 dark:ring-slate-800 dark:hover:bg-slate-800',
        )}
      >
        <Mail className="h-3.5 w-3.5 shrink-0" />
        <span>{compact ? t('share.emailShort') : t('share.email')}</span>
      </button>

      {channel && (
        <div
          role="dialog"
          aria-label={channel === 'whatsapp' ? t('share.whatsapp') : t('share.email')}
          className="absolute bottom-full end-0 z-40 mb-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-white p-3 text-start shadow-xl ring-1 ring-ink-200 dark:bg-slate-900 dark:ring-slate-800"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink-700 dark:text-slate-300">{t('share.pickTeammate')}</span>
            <button
              type="button"
              onClick={() => setChannel(null)}
              className="rounded-full p-1 text-ink-400 hover:bg-ink-100 hover:text-ink-700 dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label="Close"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <ul className="max-h-48 space-y-1 overflow-y-auto">
            {teammates.map((m) => {
              const contact = channel === 'whatsapp' ? m.whatsapp : m.email;
              const href =
                channel === 'whatsapp'
                  ? whatsappLink(m.whatsapp, body)
                  : mailtoLink(m.email, subject, body);
              const meta = roleMeta(m.role);

              if (!contact) {
                return (
                  <li
                    key={m.uid}
                    className="flex items-center gap-2 rounded-xl px-2 py-1.5 opacity-50"
                  >
                    <Avatar name={m.name} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-ink-800 dark:text-slate-100">{m.name}</p>
                      <p className="text-[11px] text-ink-400 dark:text-slate-400">{t('share.noContact')}</p>
                    </div>
                    <Badge tone={meta.tone}>{t(`role.${m.role}Short`)}</Badge>
                  </li>
                );
              }

              return (
                <li key={m.uid}>
                  <a
                    href={href}
                    target={channel === 'whatsapp' ? '_blank' : undefined}
                    rel={channel === 'whatsapp' ? 'noreferrer' : undefined}
                    onClick={() => setChannel(null)}
                    className="flex items-center gap-2 rounded-xl px-2 py-1.5 transition hover:bg-ink-50 dark:hover:bg-slate-800"
                  >
                    <Avatar name={m.name} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-ink-900 dark:text-slate-100">{m.name}</p>
                      <p className="truncate font-mono text-[11px] text-ink-500 dark:text-slate-400">{contact}</p>
                    </div>
                    <Badge tone={meta.tone}>{t(`role.${m.role}Short`)}</Badge>
                  </a>
                </li>
              );
            })}
          </ul>

          <div className="mt-2 border-t border-ink-100 pt-2 dark:border-slate-800">
            <a
              href={channel === 'whatsapp' ? whatsappLink('', body) : mailtoLink('', subject, body)}
              target={channel === 'whatsapp' ? '_blank' : undefined}
              rel={channel === 'whatsapp' ? 'noreferrer' : undefined}
              onClick={() => setChannel(null)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-ink-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-ink-800"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{channel === 'whatsapp' ? t('share.openWhatsappDirect') : t('share.openEmailDirect')}</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
