import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Copy, HeartHandshake, QrCode, X } from 'lucide-react';
import { backend } from '@/lib/data';
import { CRYPTO_SUPPORT_OPTIONS, qrCodeUrl } from '@/lib/cryptoSupport';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

/**
 * "Support DevBrief (Crypto)" gateway: 5 networks with address, QR code (api.qrserver.com, text fallback),
 * one-click copy and network warnings, plus an optional "Already sent?" form that logs the contribution
 * for Super Admin review via `submitCryptoContribution`. Plans are upgraded manually by an admin after review.
 */
export function CryptoSupportModal({ open, onClose, workspaceId = null }) {
  const { t } = useLanguage();
  const toast = useToast();
  const closeRef = useRef(null);
  const [networkId, setNetworkId] = useState(CRYPTO_SUPPORT_OPTIONS[0].id);
  const [copied, setCopied] = useState(false);
  const [qrFailed, setQrFailed] = useState({});
  const [formOpen, setFormOpen] = useState(false);
  const [txHash, setTxHash] = useState('');
  const [amountNote, setAmountNote] = useState('');
  const [contact, setContact] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSubmitted(false);
    queueMicrotask(() => closeRef.current?.focus());
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const active = CRYPTO_SUPPORT_OPTIONS.find((o) => o.id === networkId) || CRYPTO_SUPPORT_OPTIONS[0];

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(active.address);
      setCopied(true);
      toast.success(t('crypto.copied'));
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(t('crypto.copyFailed'));
    }
  };

  const onTabKey = (e, idx) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const rtl = document.documentElement.dir === 'rtl';
    const forward = (e.key === 'ArrowRight') !== rtl;
    const next = (idx + (forward ? 1 : -1) + CRYPTO_SUPPORT_OPTIONS.length) % CRYPTO_SUPPORT_OPTIONS.length;
    setNetworkId(CRYPTO_SUPPORT_OPTIONS[next].id);
    setCopied(false);
    document.getElementById(`crypto-tab-${CRYPTO_SUPPORT_OPTIONS[next].id}`)?.focus();
  };

  const submit = async (e) => {
    e.preventDefault();
    if (submitting || (!txHash.trim() && !amountNote.trim())) return;
    setSubmitting(true);
    try {
      await backend.submitCryptoContribution({
        network: active.id,
        asset: active.asset,
        walletAddress: '',
        txHash: txHash.trim(),
        amountNote: amountNote.trim(),
        emailOrContact: contact.trim(),
        workspaceId,
      });
      setSubmitted(true);
      setTxHash('');
      setAmountNote('');
    } catch (err) {
      toast.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'h-10 w-full rounded-xl border-0 bg-ink-50 px-3 text-sm text-ink-900 ring-1 ring-inset ring-ink-200 placeholder:text-ink-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700 dark:placeholder:text-slate-500';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crypto-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl ring-1 ring-ink-200 sm:rounded-3xl sm:p-6 dark:bg-slate-900 dark:ring-slate-800">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 id="crypto-modal-title" className="font-display text-lg font-bold text-ink-900 dark:text-white">
                {t('crypto.title')}
              </h3>
              <p className="text-xs text-ink-500 dark:text-slate-400">{t('crypto.sub')}</p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label={t('crypto.close')}
            className="rounded-full p-1.5 text-ink-400 transition hover:bg-ink-100 hover:text-ink-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Network tabs */}
        <div role="tablist" aria-label={t('crypto.networkLabel')} className="mt-4 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
          {CRYPTO_SUPPORT_OPTIONS.map((o, idx) => {
            const selected = o.id === active.id;
            return (
              <button
                key={o.id}
                id={`crypto-tab-${o.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls="crypto-panel"
                tabIndex={selected ? 0 : -1}
                onClick={() => {
                  setNetworkId(o.id);
                  setCopied(false);
                }}
                onKeyDown={(e) => onTabKey(e, idx)}
                className={cn(
                  'rounded-xl px-2 py-2 text-xs font-bold ring-1 ring-inset transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                  selected
                    ? 'bg-brand-600 text-white ring-brand-600'
                    : 'bg-ink-50 text-ink-700 ring-ink-200 hover:bg-ink-100 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700',
                )}
              >
                {o.label}
              </button>
            );
          })}
        </div>

        <div
          id="crypto-panel"
          role="tabpanel"
          aria-labelledby={`crypto-tab-${active.id}`}
          className="mt-4 rounded-2xl bg-ink-50/80 p-4 ring-1 ring-inset ring-ink-200/80 dark:bg-slate-800/60 dark:ring-slate-700"
        >
          <p className="text-sm font-semibold text-ink-900 dark:text-slate-100">{t(`crypto.network.${active.id}`)}</p>
          <p className="text-xs text-ink-500 dark:text-slate-400">{t('crypto.accepts', { asset: active.asset })}</p>

          <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
            <div className="flex h-[180px] w-[180px] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white p-1 ring-1 ring-ink-200 dark:ring-slate-700">
              {qrFailed[active.id] ? (
                <div className="flex flex-col items-center gap-1.5 p-3 text-center text-[11px] text-ink-500">
                  <QrCode className="h-8 w-8 text-ink-300" aria-hidden="true" />
                  {t('crypto.qrUnavailable')}
                </div>
              ) : (
                <img
                  key={active.id}
                  src={qrCodeUrl(active.address)}
                  alt={t('crypto.qrAlt', { network: active.label })}
                  width={180}
                  height={180}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onError={() => setQrFailed((m) => ({ ...m, [active.id]: true }))}
                  className="h-full w-full"
                />
              )}
            </div>
            <div className="w-full min-w-0 space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">{t('crypto.addressLabel')}</p>
              <p className="break-all rounded-xl bg-white px-3 py-2 font-mono text-xs text-ink-900 ring-1 ring-inset ring-ink-200 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700" dir="ltr">
                {active.address}
              </p>
              <Button size="md" variant={copied ? 'secondary' : 'primary'} icon={copied ? Check : Copy} onClick={copyAddress} className="w-full">
                {copied ? t('crypto.copiedBtn') : t('crypto.copyAddress')}
              </Button>
            </div>
          </div>

          <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t(`crypto.warning.${active.id}`)}</span>
          </p>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-ink-500 dark:text-slate-400">{t('crypto.manualNote')}</p>

        {/* Optional: already sent? */}
        <div className="mt-4 rounded-2xl ring-1 ring-inset ring-ink-200 dark:ring-slate-700">
          <button
            type="button"
            onClick={() => setFormOpen((v) => !v)}
            aria-expanded={formOpen}
            aria-controls="crypto-submit-form"
            className="flex w-full items-center justify-between gap-2 rounded-2xl px-4 py-3 text-start text-sm font-semibold text-ink-800 hover:bg-ink-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-slate-100 dark:hover:bg-slate-800/60"
          >
            {t('crypto.alreadySent')}
            <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform', formOpen && 'rotate-180')} aria-hidden="true" />
          </button>
          {formOpen && (
            <div id="crypto-submit-form" className="border-t border-ink-200 px-4 pb-4 pt-3 dark:border-slate-700">
              {submitted ? (
                <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30">
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {t('crypto.submitted')}
                </p>
              ) : (
                <form onSubmit={submit} className="space-y-3">
                  <p className="text-xs text-ink-500 dark:text-slate-400">{t('crypto.submitHint', { network: active.label })}</p>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300">{t('crypto.txHash')}</span>
                    <input value={txHash} onChange={(e) => setTxHash(e.target.value)} maxLength={160} className={cn(inputCls, 'font-mono')} dir="ltr" />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300">{t('crypto.amountNote')}</span>
                    <input
                      value={amountNote}
                      onChange={(e) => setAmountNote(e.target.value)}
                      maxLength={300}
                      placeholder={t('crypto.amountNotePlaceholder')}
                      className={inputCls}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300">{t('crypto.contact')}</span>
                    <input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={140} className={inputCls} dir="ltr" />
                  </label>
                  <Button
                    type="submit"
                    size="md"
                    variant="dark"
                    loading={submitting}
                    disabled={!txHash.trim() && !amountNote.trim()}
                    className="w-full"
                  >
                    {t('crypto.submit')}
                  </Button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
