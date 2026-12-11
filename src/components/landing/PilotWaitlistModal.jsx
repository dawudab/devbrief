import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Rocket, X } from 'lucide-react';
import { backend } from '@/lib/data';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';

const TIERS = ['free', 'solo', 'studio', 'team', 'enterprise'];
const ROLES = ['solo_dev', 'agency_lead', 'product_owner', 'eng_manager'];
const DEFAULT_TIER = 'solo';

/**
 * Free 30-Day Pilot survey ($0 while testing). Four fields only: name, email/WhatsApp, role, interested plan.
 * Submits through the `joinPilotWaitlist` callable (Demo Mode: local mock).
 */
export function PilotWaitlistModal({ open, onClose, initialPlan = DEFAULT_TIER }) {
  const { t } = useLanguage();
  const toast = useToast();
  const firstFieldRef = useRef(null);
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [role, setRole] = useState(ROLES[0]);
  const [interestedTier, setInterestedTier] = useState(DEFAULT_TIER);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (open) {
      setInterestedTier(TIERS.includes(initialPlan) ? initialPlan : DEFAULT_TIER);
      setSubmitted(false);
      queueMicrotask(() => firstFieldRef.current?.focus());
    }
  }, [open, initialPlan]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || contact.trim().length < 3 || submitting) return;
    setSubmitting(true);
    try {
      await backend.joinPilotWaitlist({
        name: name.trim(),
        contact: contact.trim(),
        role: t(`pilot.role.${role}`),
        interestedTier,
      });
      setSubmitted(true);
      setName('');
      setContact('');
    } catch (err) {
      toast.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'h-11 w-full rounded-xl border-0 bg-ink-50 px-3.5 text-sm text-ink-900 ring-1 ring-inset ring-ink-200 placeholder:text-ink-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700 dark:placeholder:text-slate-500';
  const labelCls = 'mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pilot-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl ring-1 ring-ink-200 dark:bg-slate-900 dark:ring-slate-800">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-400 dark:ring-brand-500/30">
              <Rocket className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 id="pilot-modal-title" className="font-display text-lg font-bold text-ink-900 dark:text-white">
                {t('pilot.title')}
              </h3>
              <p className="text-xs text-ink-500 dark:text-slate-400">{t('pilot.sub')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label={t('pilot.close')}
            className="rounded-full p-1.5 text-ink-400 transition hover:bg-ink-100 hover:text-ink-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {submitted ? (
          <div className="mt-6 space-y-4 rounded-2xl bg-emerald-50/70 p-5 text-center ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/10 dark:ring-emerald-500/30">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h4 className="font-display text-base font-bold text-ink-900 dark:text-white">{t('pilot.successTitle')}</h4>
              <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">{t('pilot.successDesc')}</p>
            </div>
            <Button variant="primary" size="md" onClick={onClose} className="w-full">
              {t('pilot.done')}
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <label className="block">
              <span className={labelCls}>{t('pilot.name')} *</span>
              <input
                ref={firstFieldRef}
                required
                maxLength={100}
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className={labelCls}>{t('pilot.contact')} *</span>
              <input
                required
                minLength={3}
                maxLength={140}
                autoComplete="email"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder={t('pilot.contactPlaceholder')}
                className={inputCls}
                dir="ltr"
              />
            </label>
            <label className="block">
              <span className={labelCls}>{t('pilot.yourRole')} *</span>
              <Select value={role} onChange={(e) => setRole(e.target.value)} className="h-11 text-sm">
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {t(`pilot.role.${r}`)}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block">
              <span className={labelCls}>{t('pilot.interestedPlan')} *</span>
              <Select value={interestedTier} onChange={(e) => setInterestedTier(e.target.value)} className="h-11 text-sm">
                {TIERS.map((tier) => (
                  <option key={tier} value={tier}>
                    {t(`pilot.tier.${tier}`)}
                  </option>
                ))}
              </Select>
            </label>

            <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30">
              {t('pilot.freeNote')}
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button type="button" variant="ghost" size="md" onClick={onClose} disabled={submitting}>
                {t('feed.cancel')}
              </Button>
              <Button type="submit" variant="primary" size="md" loading={submitting}>
                {t('pilot.submit')}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
