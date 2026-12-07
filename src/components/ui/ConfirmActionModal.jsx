import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Button } from './Button';
import { cn } from '@/lib/utils';

/**
 * Reusable confirmation modal with explicit impact preview for destructive actions.
 */
export function ConfirmActionModal({
  open,
  onClose,
  onConfirm,
  title,
  impact,
  details = null,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  loading = false,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loading, onClose]);

  if (!open) return null;

  const isAmber = tone === 'amber';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div className="w-full max-w-md animate-card-in rounded-3xl bg-white p-5 shadow-xl ring-1 ring-ink-200 dark:bg-slate-900 dark:ring-slate-800">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ring-1 ring-inset',
              isAmber
                ? 'bg-amber-50 text-amber-600 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:ring-amber-500/30'
                : 'bg-rose-50 text-rose-600 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:ring-rose-500/30',
            )}
          >
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 id="confirm-modal-title" className="text-base font-bold text-ink-900 dark:text-slate-100">
              {title}
            </h3>
            {details && (
              <p className="mt-1 truncate font-mono text-xs text-ink-500 dark:text-slate-400">{details}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close confirmation dialog"
            className="rounded-full p-1.5 text-ink-400 transition hover:bg-ink-100 hover:text-ink-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          className={cn(
            'mt-4 rounded-2xl p-3.5 text-sm leading-relaxed ring-1 ring-inset',
            isAmber
              ? 'bg-amber-50/70 text-amber-900 ring-amber-200/80 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/30'
              : 'bg-rose-50/70 text-rose-900 ring-rose-200/80 dark:bg-rose-500/10 dark:text-rose-200 dark:ring-rose-500/30',
          )}
        >
          {impact}
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={isAmber ? 'primary' : 'danger'}
            size="sm"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
