// Weather Witch service worker.
//  - Offline: the app shell and built assets, recent map tiles, and the last
//    API answers stay available without a connection.
//  - Push: alerts arrive even when the app is closed. Pushes carry no data;
//    they wake this worker, which fetches the queued messages from the API.
const VERSION = 'v4';
const SHELL = `ww-shell-${VERSION}`;
const ASSETS = `ww-assets-${VERSION}`;
const TILES = 'ww-tiles';
const DATA = 'ww-data';
const CONFIG = 'ww-config';
const KEEP = [SHELL, ASSETS, TILES, DATA, CONFIG];

const TILE_HOSTS = ['server.arcgisonline.com', 'tile.openstreetmap.org', 'basemaps.cartocdn.com', 'tile.opentopomap.org', 'basemap.nationalmap.gov', 'mesonet.agron.iastate.edu', 'tilecache.rainviewer.com'];
const DATA_HOSTS = ['api.weatherwitch.app', 'api.open-meteo.com', 'api.weather.gov'];
const MAX_TILES = 400;
const MAX_DATA = 120;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(['/', '/index.html', '/icon.svg', '/icon-192.png'])));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

// Network first, cache as the fallback (pages and API data).
async function networkFirst(request, cacheName, max) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const copy = response.clone();
      caches.open(cacheName).then((c) => c.put(request, copy)).then(() => max && trim(cacheName, max));
    }
    return response;
  } catch {
    const hit = await caches.match(request);
    if (hit) return hit;
    if (request.mode === 'navigate') return (await caches.match('/index.html')) ?? Response.error();
    return Response.error();
  }
}

// Cache first (hashed build files never change).
async function cacheFirst(request, cacheName) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) {
    const copy = response.clone();
    caches.open(cacheName).then((c) => c.put(request, copy));
  }
  return response;
}

// Show the cached tile at once and refresh it in the background.
async function staleWhileRevalidate(request, cacheName, max) {
  const hit = await caches.match(request);
  const refresh = fetch(request)
    .then((response) => {
      if (response.ok || response.type === 'opaque') {
        const copy = response.clone();
        caches.open(cacheName).then((c) => c.put(request, copy)).then(() => trim(cacheName, max));
      }
      return response;
    })
    .catch(() => hit ?? Response.error());
  return hit ?? refresh;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/assets/')) event.respondWith(cacheFirst(request, ASSETS));
    else event.respondWith(networkFirst(request, SHELL));
    return;
  }
  if (TILE_HOSTS.some((h) => url.hostname.endsWith(h))) {
    event.respondWith(staleWhileRevalidate(request, TILES, MAX_TILES));
    return;
  }
  // API answers: never the push routes, never anything signed in.
  if (DATA_HOSTS.includes(url.hostname) && !url.pathname.startsWith('/push/') && !url.pathname.startsWith('/places') && !request.headers.has('Authorization')) {
    event.respondWith(networkFirst(request, DATA, MAX_DATA));
  }
});

/* ---------- Push ---------- */

// The page tells us where the API lives when notifications are turned on.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'ww-config' && event.data.api) {
    event.waitUntil(caches.open(CONFIG).then((c) => c.put('/__config', new Response(JSON.stringify({ api: event.data.api })))));
  }
});

async function readConfig() {
  const res = await caches.match('/__config');
  return res ? res.json() : {};
}

async function showPending() {
  let messages = [];
  try {
    const { api } = await readConfig();
    const sub = await self.registration.pushManager.getSubscription();
    if (api && sub) {
      const res = await fetch(`${api}/push/pending`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      });
      if (res.ok) messages = (await res.json()).messages ?? [];
    }
  } catch {
    // fall through to the generic notice
  }
  // Browsers require a visible notification for every push.
  if (!messages.length) messages = [{ title: 'Weather Witch', body: 'New weather alerts for your places.', tag: 'ww-generic', url: '/' }];
  await Promise.all(
    messages.map((m) =>
      self.registration.showNotification(m.title, { body: m.body, tag: m.tag ?? undefined, icon: '/icon-192.png', badge: '/icon.svg', data: { url: m.url ?? '/' } })
    )
  );
}

self.addEventListener('push', (event) => {
  event.waitUntil(showPending());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url ?? '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const open = clients.find((c) => c.url.startsWith(self.location.origin) && 'focus' in c);
      if (open) {
        open.navigate?.(target);
        return open.focus();
      }
      return self.clients.openWindow(target);
    })
  );
});
