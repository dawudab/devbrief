import { useEffect, useState } from 'react';
import { CheckCircle2, Mail, MessageCircle, Rocket, X } from 'lucide-react';
import { backend } from '@/lib/data';
import { useToast } from '@/context/ToastContext';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';

const PLAN_OPTIONS = [
  { value: 'pilot_30_day', label: '30-Day Pilot' },
  { value: 'solo', label: 'Solo ($24/mo)' },
  { value: 'studio', label: 'Studio / Agency ($89/mo)' },
  { value: 'team', label: 'Team — $450 guided pilot' },
  { value: 'enterprise', label: 'Enterprise (custom)' },
];

export function PilotWaitlistModal({ open, onClose, initialPlan = 'pilot_30_day' }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [contactType, setContactType] = useState('email'); // 'email' | 'whatsapp'
  const [contact, setContact] = useState('');
  const [planInterest, setPlanInterest] = useState(initialPlan);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (open) {
      setPlanInterest(initialPlan);
      setSubmitted(false);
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
    if (!name.trim() || !company.trim() || !contact.trim() || submitting) return;
    setSubmitting(true);
    try {
      await backend.submitPilotRequest({
        name: name.trim(),
        company: company.trim(),
        contactType,
        contact: contact.trim(),
        planInterest,
        notes: notes.trim(),
      });
      setSubmitted(true);
      setName('');
      setCompany('');
      setContact('');
      setNotes('');
    } catch (err) {
      toast.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'h-11 w-full rounded-xl border-0 bg-ink-50 px-3.5 text-sm text-ink-900 ring-1 ring-inset ring-ink-200 placeholder:text-ink-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700 dark:placeholder:text-slate-500';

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
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl ring-1 ring-ink-200 dark:bg-slate-900 dark:ring-slate-800">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-400 dark:ring-brand-500/30">
              <Rocket className="h-5 w-5" />
            </span>
            <div>
              <h3 id="pilot-modal-title" className="font-display text-lg font-bold text-ink-900 dark:text-white">
                Join the DevBrief 30-Day Pilot
              </h3>
              <p className="text-xs text-ink-500 dark:text-slate-400">
                Get early access to Pro &amp; Agency features with direct founder onboarding.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close waitlist dialog"
            className="rounded-full p-1.5 text-ink-400 transition hover:bg-ink-100 hover:text-ink-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {submitted ? (
          <div className="mt-6 space-y-4 rounded-2xl bg-emerald-50/70 p-5 text-center ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/10 dark:ring-emerald-500/30">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <div>
              <h4 className="font-display text-base font-bold text-ink-900 dark:text-white">
                You&apos;re on the pilot list!
              </h4>
              <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
                We&apos;ve received your request and will reach out shortly via your preferred contact method.
              </p>
            </div>
            <Button variant="primary" size="md" onClick={onClose} className="w-full">
              Done
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300">Your Name *</span>
                <input
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300">Agency / Company *</span>
                <input
                  required
                  maxLength={120}
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="Acme Studio"
                  className={inputCls}
                />
              </label>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-ink-700 dark:text-slate-300">Preferred Contact *</span>
              <div className="mb-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setContactType('email')}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ring-1 ring-inset transition ${
                    contactType === 'email'
                      ? 'bg-brand-50 text-brand-700 ring-brand-300 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/40'
                      : 'bg-ink-50 text-ink-600 ring-ink-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700'
                  }`}
                >
                  <Mail className="h-3.5 w-3.5" />
                  Email
                </button>
                <button
                  type="button"
                  onClick={() => setContactType('whatsapp')}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ring-1 ring-inset transition ${
                    contactType === 'whatsapp'
                      ? 'bg-emerald-50 text-emerald-700 ring-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/40'
                      : 'bg-ink-50 text-ink-600 ring-ink-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700'
                  }`}
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </button>
              </div>
              <input
                required
                type={contactType === 'email' ? 'email' : 'tel'}
                maxLength={140}
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder={contactType === 'email' ? 'you@agency.com' : '+1 415 555 0199'}
                className={inputCls}
              />
            </div>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300">Plan Interest *</span>
              <Select
                value={planInterest}
                onChange={(e) => setPlanInterest(e.target.value)}
                className="h-11 text-sm"
              >
                {PLAN_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300">Notes (optional)</span>
              <textarea
                rows={3}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="How many client workspaces or repos do you manage?"
                className="w-full rounded-xl border-0 bg-ink-50 p-3 text-sm text-ink-900 ring-1 ring-inset ring-ink-200 placeholder:text-ink-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700 dark:placeholder:text-slate-500"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button type="button" variant="ghost" size="md" onClick={onClose} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md" loading={submitting}>
                Request Access
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
