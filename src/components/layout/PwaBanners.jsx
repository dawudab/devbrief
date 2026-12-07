import { useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { applySwUpdate, subscribeSwUpdate } from '@/sw';

export function PwaBanners() {
  const isOnline = useOnlineStatus();
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => subscribeSwUpdate(setUpdateReady), []);

  if (isOnline && !updateReady) return null;

  return (
    <div className="sticky top-0 z-50 flex flex-col">
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-2 bg-amber-600 px-4 py-2 text-center text-xs font-semibold text-white shadow-sm"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>You&apos;re offline — showing last loaded view</span>
        </div>
      )}
      {updateReady && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-3 bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-sm"
        >
          <span>Update ready — Refresh</span>
          <button
            type="button"
            onClick={applySwUpdate}
            className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold text-white ring-1 ring-inset ring-white/30 transition hover:bg-white/25"
          >
            <RefreshCw className="h-3 w-3" />
            Refresh
          </button>
        </div>
      )}
    </div>
  );
}
