/**
 * DevBrief Safe App-Shell Service Worker.
 *
 * Security & tenant isolation policy:
 * - Caches ONLY static public app-shell assets (HTML/CSS/JS/icons/manifest).
 * - ALL authenticated Firestore, Firebase Auth, Cloud Functions, and /api/* requests
 *   are strictly NETWORK-ONLY and never written to CacheStorage.
 */

const CACHE_VERSION = 'devbrief-shell-v2';
const APP_SHELL_URLS = [
  '/',
  '/manifest.json',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

const STATIC_ASSET_RE = /^\/(assets\/|icons\/|favicon\.svg$|manifest\.json$)/;
const NETWORK_ONLY_HOST_RE = /(googleapis\.com|firebaseio\.com|cloudfunctions\.net|firebaseapp\.com|github\.com)/i;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL_URLS))
      .catch(() => undefined),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Strictly network-only for cross-origin APIs, Firebase/Firestore/Auth, and /api/*
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/__/')) return;
  if (NETWORK_ONLY_HOST_RE.test(url.hostname)) return;

  // Navigation requests: network-first, fall back to cached app shell if offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put('/', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('/')),
    );
    return;
  }

  // Static public shell assets (JS/CSS bundles, icons, manifest): cache-first with background refresh
  if (STATIC_ASSET_RE.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const fetched = fetch(request)
          .then((res) => {
            if (res.ok && res.type === 'basic') {
              const copy = res.clone();
              caches.open(CACHE_VERSION).then((c) => c.put(request, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || fetched;
      }),
    );
  }
});
