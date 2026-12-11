import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Copy, HeartHandshake, QrCode, ShieldCheck, X } from 'lucide-react';
import { backend } from '@/lib/data';
import { CRYPTO_SUPPORT_OPTIONS, SUPPORT_AMOUNTS, qrCodeUrl, shortAddress } from '@/lib/cryptoSupport';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { Button } from '@/components/ui/Button';
import { CryptoNetworkIcon } from '@/components/billing/CryptoIcons';
import { cn } from '@/lib/utils';

const sectionLabel = 'text-[11px] font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400';
const inputCls =
  'h-10 w-full rounded-xl border-0 bg-ink-50 px-3 text-sm text-ink-900 ring-1 ring-inset ring-ink-200 placeholder:text-ink-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700 dark:placeholder:text-slate-500 dark:focus:bg-slate-800';

/**
 * "Support DevBrief (Crypto)" gateway: pick a network card, an amount, then scan or copy the address.
 * Optional "Already sent?" drawer logs the transfer for Super Admin review via `submitCryptoContribution`.
 * Plans are upgraded manually after review — nothing here charges or connects a wallet.
 */
export function CryptoSupportModal({ open, onClose, workspaceId = null }) {
  const { t } = useLanguage();
  const toast = useToast();
  const closeRef = useRef(null);
  const copyTimer = useRef(null);
  const [networkId, setNetworkId] = useState(CRYPTO_SUPPORT_OPTIONS[0].id);
  const [amount, setAmount] = useState(25); // number | 'custom'
  const [customAmount, setCustomAmount] = useState('');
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

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  if (!open) return null;

  const active = CRYPTO_SUPPORT_OPTIONS.find((o) => o.id === networkId) || CRYPTO_SUPPORT_OPTIONS[0];
  const amountValue = amount === 'custom' ? Number(customAmount) : amount;
  const amountLabel = Number.isFinite(amountValue) && amountValue > 0 ? `$${amountValue}` : null;

  const selectNetwork = (id) => {
    setNetworkId(id);
    setCopied(false);
  };

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(active.address);
      setCopied(true);
      toast.success(t('crypto.copied'));
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t('crypto.copyFailed'));
    }
  };

  // Roving focus for the network radio cards (arrow keys, RTL-aware).
  const onNetworkKey = (e, idx) => {
    let step = 0;
    const rtl = document.documentElement.dir === 'rtl';
    if (e.key === 'ArrowDown') step = 1;
    else if (e.key === 'ArrowUp') step = -1;
    else if (e.key === 'ArrowRight') step = rtl ? -1 : 1;
    else if (e.key === 'ArrowLeft') step = rtl ? 1 : -1;
    if (!step) return;
    e.preventDefault();
    const n = CRYPTO_SUPPORT_OPTIONS.length;
    const next = CRYPTO_SUPPORT_OPTIONS[(idx + step + n) % n];
    selectNetwork(next.id);
    document.getElementById(`crypto-net-${next.id}`)?.focus();
  };

  const toggleDrawer = () => {
    if (!formOpen && !amountNote && amountLabel) setAmountNote(`${amountLabel} · ${active.label}`);
    setFormOpen((v) => !v);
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crypto-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white shadow-2xl ring-1 ring-ink-200 sm:rounded-3xl dark:bg-slate-900 dark:ring-slate-800">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-ink-100 bg-white/95 px-5 pb-4 pt-5 backdrop-blur sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-amber-400 text-white shadow-sm">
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

        <div className="space-y-5 px-5 pb-6 pt-4 sm:px-6">
          {/* 1. Network cards */}
          <div>
            <p id="crypto-network-label" className={sectionLabel}>{t('crypto.step1')}</p>
            <div role="radiogroup" aria-labelledby="crypto-network-label" className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CRYPTO_SUPPORT_OPTIONS.map((o, idx) => {
                const selected = o.id === active.id;
                return (
                  <button
                    key={o.id}
                    id={`crypto-net-${o.id}`}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => selectNetwork(o.id)}
                    onKeyDown={(e) => onNetworkKey(e, idx)}
                    className={cn(
                      'relative flex items-center gap-2.5 rounded-2xl p-2.5 text-start transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900',
                      selected
                        ? o.accent.selected
                        : 'bg-ink-50 ring-1 ring-inset ring-ink-200 hover:bg-ink-100 dark:bg-slate-800/70 dark:ring-slate-700 dark:hover:bg-slate-800',
                    )}
                  >
                    <CryptoNetworkIcon id={o.id} className="h-8 w-8 shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-ink-900 dark:text-slate-100">{o.label}</span>
                      <span className="block truncate text-[11px] text-ink-500 dark:text-slate-400">{o.networkName}</span>
                    </span>
                    {selected && (
                      <span className="absolute end-2 top-2 flex h-4 w-4 items-center justify-center rounded-full bg-ink-900 text-white dark:bg-white dark:text-ink-900">
                        <Check className="h-2.5 w-2.5" aria-hidden="true" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Amount chips */}
          <div>
            <p id="crypto-amount-label" className={sectionLabel}>{t('crypto.step2')}</p>
            <div role="radiogroup" aria-labelledby="crypto-amount-label" className="mt-2 flex flex-wrap gap-2">
              {[...SUPPORT_AMOUNTS, 'custom'].map((a) => {
                const selected = amount === a;
                return (
                  <button
                    key={a}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setAmount(a)}
                    className={cn(
                      'h-9 min-w-[3.75rem] rounded-full px-3.5 text-sm font-semibold ring-1 ring-inset transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1',
                      selected
                        ? cn(active.accent.chip, 'scale-[1.03] shadow-sm')
                        : 'bg-white text-ink-700 ring-ink-200 hover:bg-ink-50 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-700',
                    )}
                  >
                    {a === 'custom' ? t('crypto.custom') : `$${a}`}
                  </button>
                );
              })}
            </div>
            {amount === 'custom' && (
              <label className="mt-2 flex max-w-[12rem] items-center gap-2">
                <span className="text-sm font-semibold text-ink-500 dark:text-slate-400">$</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  autoFocus
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  aria-label={t('crypto.customAmount')}
                  placeholder="75"
                  className={inputCls}
                  dir="ltr"
                />
              </label>
            )}
            <p className={cn('mt-3 flex items-start gap-2 rounded-2xl px-3 py-2 text-xs font-semibold leading-snug ring-1 ring-inset', active.accent.pill)}>
              <ShieldCheck className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {t('crypto.sendOnly', { asset: active.label, network: active.networkName })}
                {amountLabel && <span className="font-bold"> · {t('crypto.approx', { amount: amountLabel })}</span>}
              </span>
            </p>
          </div>

          {/* 3. QR card + address */}
          <div>
            <p className={sectionLabel}>{t('crypto.step3')}</p>
            <div className="mt-2 flex flex-col items-center gap-4 rounded-3xl bg-gradient-to-b from-ink-50 to-white p-4 ring-1 ring-inset ring-ink-200 sm:flex-row sm:items-stretch dark:from-slate-800/80 dark:to-slate-900 dark:ring-slate-700">
              <div className="relative shrink-0 rounded-2xl bg-white p-2.5 shadow-card ring-1 ring-ink-200">
                <div className="flex h-[180px] w-[180px] items-center justify-center overflow-hidden rounded-lg">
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
                {!qrFailed[active.id] && (
                  <span className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-xl bg-white p-1 shadow ring-1 ring-ink-200">
                    <CryptoNetworkIcon id={active.id} className="h-8 w-8" />
                  </span>
                )}
              </div>

              <div className="flex w-full min-w-0 flex-col justify-between gap-3">
                <div>
                  <p className="flex items-center gap-2 text-sm font-bold text-ink-900 dark:text-slate-100">
                    <CryptoNetworkIcon id={active.id} className="h-5 w-5 shrink-0" />
                    {t(`crypto.network.${active.id}`)}
                  </p>
                  <p className="mt-2 font-mono text-base font-bold tracking-tight text-ink-900 dark:text-slate-100" dir="ltr">
                    {shortAddress(active.address)}
                  </p>
                  <p
                    className="mt-1.5 select-all break-all rounded-xl bg-white px-3 py-2 font-mono text-[11px] leading-relaxed text-ink-700 ring-1 ring-inset ring-ink-200 dark:bg-slate-950 dark:text-slate-300 dark:ring-slate-700"
                    dir="ltr"
                  >
                    <span className="sr-only">{t('crypto.addressLabel')}: </span>
                    {active.address}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={copyAddress}
                  className={cn(
                    'inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold shadow-sm transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 active:scale-[0.98] dark:focus-visible:ring-offset-slate-900',
                    copied ? 'scale-[1.02] bg-emerald-600 text-white' : 'bg-brand-600 text-white hover:bg-brand-700',
                  )}
                >
                  {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                  {copied ? t('crypto.copiedBtn') : t('crypto.copyAddress')}
                </button>
              </div>
            </div>

            <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t(`crypto.warning.${active.id}`)}</span>
            </p>
            <p className="mt-2 text-xs leading-relaxed text-ink-500 dark:text-slate-400">{t('crypto.manualNote')}</p>
          </div>

          {/* Optional: already sent? */}
          <div className="rounded-2xl ring-1 ring-inset ring-ink-200 dark:ring-slate-700">
            <button
              type="button"
              onClick={toggleDrawer}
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
    </div>
  );
}
