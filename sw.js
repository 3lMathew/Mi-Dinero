/* Mi Dinero service worker: caches the app shell so it opens offline.
   Financial data itself is stored by the app in IndexedDB/localStorage,
   never in this cache.

   v3: navigations and index.html always revalidate against the network
   (cache:'no-cache'), so a freshly published build is not stuck behind
   the HTTP cache or this worker; the cached shell is only the offline
   fallback. Only same-origin GET responses are cached — Google sign-in
   and Drive API traffic is never intercepted into the cache. */
const CACHE = 'mi-dinero-shell-v12';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('mi-dinero-shell-') && k !== CACHE)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const isShellPage = request.mode === 'navigate'
    || url.pathname.endsWith('/')
    || url.pathname.endsWith('/index.html');
  event.respondWith(
    fetch(isShellPage ? url.href : request,
          isShellPage ? { cache: 'no-cache', credentials: 'same-origin' } : undefined)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: isShellPage })
        .then((hit) => hit || caches.match('./index.html')))
  );
});
