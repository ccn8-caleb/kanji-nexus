// The service worker every concatn8 app shares: network-first with an offline cache.
// Taken from Kanji Nexus 0.6.10, where Reibun, Avalon and Shaberi had copies.
//
// * Online: every same-origin GET goes to the network (so deploys are picked up at
//   once) and the response refreshes the cache. Pages revalidate past the browser's
//   HTTP cache, so a new deploy's HTML and its new ?v= asset URLs arrive together.
// * Slow network: after a few seconds the cached copy is served, if there is one.
// * Offline: the cached copy; a page not yet cached falls back to the start page.
// * Install: the whole app is precached, so every page works offline after one visit.
// * The concatn8 app picker hosted on concatn8.com: network first, kept in a cache that
//   deploys don't clear. Other cross-origin requests are never touched.
//
// A classic script, not a module, so every browser can load it. The app's sw.js keeps
// the two lines `bh static stamp` fills in, then hands them over:
//
//   const VERSION = 'dev';
//   const PRECACHE = [];
//   importScripts('js/c8/sw/core.js');
//   c8ServiceWorker({ name: 'reibun', version: VERSION, precache: PRECACHE });
//
// Optional: cacheFirst: [{ cache: 'reibun-kuromoji-0.1.2', match: (url) => … }] for big
// files that never change under a given name; their caches survive deploys.

/* exported c8ServiceWorker */
function c8ServiceWorker({ name, version, precache, cacheFirst = [], networkTimeoutMs = 4000 }) {
  if (typeof name !== 'string' || typeof version !== 'string' || !Array.isArray(precache)) {
    throw new Error('[c8 sw] c8ServiceWorker needs { name, version, precache }');
  }
  const CACHE = `${name}-${version}`;
  const keep = new Set([CACHE, ...cacheFirst.map((c) => c.cache)]);
  const SHARED_PICKER = 'https://concatn8.com/shared/concatn8-apps.js';
  const SHARED_CACHE = 'concatn8-shared';

  self.addEventListener('install', (event) => {
    event.waitUntil(
      caches
        .open(CACHE)
        .then((cache) => cache.addAll(precache))
        .then(() => self.skipWaiting())
    );
  });

  self.addEventListener('activate', (event) => {
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((k) => k.startsWith(`${name}-`) && !keep.has(k)).map((k) => caches.delete(k))))
        .then(() => self.clients.claim())
    );
  });

  async function networkFirst(request) {
    const cache = await caches.open(CACHE);
    const isPage = request.mode === 'navigate';
    // Pages are cached without their query, so one entry serves every deep link.
    const key = isPage ? new URL(request.url).origin + new URL(request.url).pathname : request;
    // Offline page fallback: the exact page, else the start page (index.html or "/").
    const fromCache = async () =>
      (await cache.match(key)) ||
      (isPage ? (await cache.match(new URL('./index.html', self.location).href)) || (await cache.match(new URL('./', self.location).href)) : undefined);

    // A navigate-mode Request can't take init options, hence fetching pages by URL.
    const network = (isPage ? fetch(request.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(request)).then((response) => {
      if (response.ok) cache.put(key, response.clone());
      return response;
    });
    try {
      const winner = await Promise.race([network, new Promise((r) => setTimeout(r, networkTimeoutMs, 'timeout'))]);
      if (winner !== 'timeout') return winner;
      return (await fromCache()) || (await network);
    } catch (err) {
      const cached = await fromCache();
      if (cached) return cached;
      throw err;
    }
  }

  async function fromCacheFirst(cacheName, request) {
    const cache = await caches.open(cacheName);
    const hit = await cache.match(request);
    if (hit) return hit;
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  }

  // Offline, an installed app shows the last hosted picker it saw.
  async function sharedPicker(request) {
    const cache = await caches.open(SHARED_CACHE);
    try {
      const response = await fetch(request);
      if (response.ok) cache.put(SHARED_PICKER, response.clone());
      return response;
    } catch (err) {
      const cached = await cache.match(SHARED_PICKER);
      if (cached) return cached;
      throw err;
    }
  }

  self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;
    if (request.url.split('?')[0] === SHARED_PICKER) return event.respondWith(sharedPicker(request));
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    const rule = cacheFirst.find((c) => c.match(url));
    event.respondWith(rule ? fromCacheFirst(rule.cache, request) : networkFirst(request));
  });
}
