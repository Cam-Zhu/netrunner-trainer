// ─── Runner's Toolkit Service Worker ─────────────────────────────────────────
// Network-first for this site's own files: online visitors always get the
// latest deploy, and the saved copy is only used when the network fails.
// Other domains (NRDB, card images, fonts, analytics) are left to the browser.

// Only needs changing if the caching logic itself changes, not on each deploy.
const CACHE_NAME = 'runnerstoolkit-v2';

const STATIC_ASSETS = [
  '/',
  '/style.css',
  '/app.js',
  '/flashcards.js',
  '/challenge.js',
  '/mechanics.js',
  '/cardbrowser.js',
  '/learning.js',
  '/rules.js',
  '/skilltree.js',
  '/deckanalysis.js',
  '/card-data.js',
  '/card-images.js',
  '/card-sets.js',
  '/manifest.json',
];

// ─── Install ──────────────────────────────────────────────────────────────────

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // 'no-cache' checks with the server, so an old browser copy isn't saved
      .then(cache => cache.addAll(STATIC_ASSETS.map(url => new Request(url, { cache: 'no-cache' }))))
      .then(() => self.skipWaiting())
  );
});

// ─── Activate ─────────────────────────────────────────────────────────────────

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// ─── Fetch ────────────────────────────────────────────────────────────────────

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  event.respondWith(networkFirst(event));
});

async function networkFirst(event) {
  const { request } = event;
  try {
    const response = await fetch(request);
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(() => {})
      );
    }
    return response;
  } catch (err) {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    // Any page request falls back to the app itself
    if (request.mode === 'navigate') {
      const home = await caches.match('/');
      if (home) return home;
    }
    throw err;
  }
}
