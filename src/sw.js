/**
 * Service Worker registration & update lifecycle helper.
 * Emits a callback when a new app-shell version is waiting so the UI can show
 * a non-intrusive "Update ready — Refresh" banner.
 */

let waitingWorker = null;
const updateListeners = new Set();

function notifyUpdateAvailable(worker) {
  waitingWorker = worker;
  updateListeners.forEach((cb) => cb(true));
}

export function subscribeSwUpdate(cb) {
  updateListeners.add(cb);
  if (waitingWorker) cb(true);
  return () => updateListeners.delete(cb);
}

export function applySwUpdate() {
  if (waitingWorker) {
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  } else if (typeof window !== 'undefined') {
    window.location.reload();
  }
}

export function registerServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  // Avoid caching Vite HMR modules during local dev unless explicitly served from production build
  if (import.meta.env.DEV) return;

  window.addEventListener('load', () => {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        if (reg.waiting) {
          notifyUpdateAvailable(reg.waiting);
        }
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              notifyUpdateAvailable(installing);
            }
          });
        });
      })
      .catch(() => {
        // Non-fatal: SW unavailable in private browsing or unsupported contexts
      });
  });
}
