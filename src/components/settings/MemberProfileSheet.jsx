import { MessageCircle, Mail, Briefcase, Calendar } from 'lucide-react';
import { roleMeta } from '@/lib/constants';
import { mailtoLink, normalizeEmail, normalizeWhatsapp, whatsappLink } from '@/lib/contact';
import { useLanguage } from '@/context/LanguageContext';
import { PresenceBadge } from '@/hooks/usePresence';
import { Sheet } from '@/components/ui/Sheet';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { formatDateTime } from '@/lib/utils';

export function MemberProfileSheet({ member, open, onClose }) {
  const { t, lang } = useLanguage();

  if (!member) return null;

  const { name, role, title, whatsapp, email, presence, isSelf } = member;
  const meta = roleMeta(role);
  const cleanPhone = normalizeWhatsapp(whatsapp);
  const cleanMail = normalizeEmail(email);

  return (
    <Sheet open={open} onClose={onClose} title={t('member.profileTitle')}>
      <div className="space-y-5">
        <div className="flex items-center gap-4">
          <Avatar name={name || 'Member'} size="lg" />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-lg font-bold text-ink-900 dark:text-slate-100">
              {name || 'Member'}{' '}
              {isSelf && <span className="text-sm font-normal text-ink-400 dark:text-slate-400">{t('settings.you')}</span>}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge tone={meta.tone}>{t(`role.${role}`)}</Badge>
              <PresenceBadge presence={presence} />
            </div>
          </div>
        </div>

        {(title || presence?.joinedAt) && (
          <div className="space-y-2 rounded-2xl bg-ink-50 p-3.5 ring-1 ring-inset ring-ink-100 dark:bg-slate-800/70 dark:ring-slate-800">
            {title && (
              <p className="flex items-center gap-2 text-sm text-ink-700 dark:text-slate-300">
                <Briefcase className="h-4 w-4 shrink-0 text-ink-400 dark:text-slate-400" />
                <span>{title}</span>
              </p>
            )}
            {presence?.joinedAt && (
              <p className="flex items-center gap-2 text-xs text-ink-500 dark:text-slate-400">
                <Calendar className="h-4 w-4 shrink-0 text-ink-400 dark:text-slate-400" />
                <span>{t('member.joined', { date: formatDateTime(presence.joinedAt, lang) })}</span>
              </p>
            )}
          </div>
        )}

        <section className="space-y-2.5">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-400 dark:text-slate-400">{t('member.contactInfo')}</h4>
          {cleanPhone || cleanMail ? (
            <div className="space-y-2">
              {cleanPhone && (
                <a
                  href={whatsappLink(cleanPhone)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between gap-3 rounded-2xl bg-emerald-50 p-3.5 text-emerald-800 ring-1 ring-inset ring-emerald-200 transition hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30"
                >
                  <span className="flex items-center gap-2.5 text-sm font-semibold">
                    <MessageCircle className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                    {t('member.messageWhatsapp')}
                  </span>
                  <span className="font-mono text-xs text-emerald-900 dark:text-emerald-300">{cleanPhone}</span>
                </a>
              )}
              {cleanMail && (
                <a
                  href={mailtoLink(cleanMail)}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-ink-50 p-3.5 text-ink-800 ring-1 ring-inset ring-ink-200 transition hover:bg-ink-100 dark:bg-slate-800/70 dark:text-slate-100 dark:ring-slate-800 dark:hover:bg-slate-800"
                >
                  <span className="flex items-center gap-2.5 text-sm font-semibold">
                    <Mail className="h-4 w-4 shrink-0 text-ink-500 dark:text-slate-400" />
                    {t('member.sendEmail')}
                  </span>
                  <span className="truncate font-mono text-xs text-ink-600 dark:text-slate-300">{cleanMail}</span>
                </a>
              )}
            </div>
          ) : (
            <p className="rounded-2xl bg-ink-50 p-3.5 text-sm text-ink-500 ring-1 ring-inset ring-ink-100 dark:bg-slate-800/70 dark:text-slate-400 dark:ring-slate-800">
              {t('member.noContactYet')}
            </p>
          )}
        </section>
      </div>
    </Sheet>
  );
}
