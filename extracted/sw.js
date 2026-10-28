/* ═══════════════════════════════════════════════════
   CampusFlow Service Worker v16
   - Caches all pages for offline use
   - Offline fallback page when network gone
   - Stale-while-revalidate for fast loads on slow data
   - Background sync for failed bookings/listings
   ═══════════════════════════════════════════════════ */

const CACHE = 'cf-v17';
const OFFLINE = '/offline.html';

const PRECACHE = [
  '/', '/index.html', '/accounts.html', '/services.html',
  '/boardinghouse.html', '/marketplace.html', '/providers.html',
  '/chat.html', '/loans.html', '/ratings.html', '/support.html',
  '/list.html', '/transport.html', '/campus.html', '/exchange.html',
  '/advertise.html', '/eden.html', '/offline.html',
  '/css/style.css', '/css/theme.css', '/css/shared.js',
  '/css/pocketbase.js', '/css/cloudinary.js', '/css/resend.js',
  '/manifest.json'
];

/* INSTALL - pre-cache all pages */
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(PRECACHE).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

/* ACTIVATE - delete old caches */
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* FETCH - network first for HTML, stale-while-revalidate for assets */
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  /* Let PocketBase/Cloudinary calls go straight through */
  if (new URL(req.url).pathname.startsWith('/pb/') || new URL(req.url).pathname.startsWith('/api/') ||
      req.url.includes('api.campus-flow.online') ||
      req.url.includes('cloudinary.com') ||
      req.url.includes('resend.com') ||
      req.url.includes('exchangerate') ||
      req.url.includes('jsdelivr')) return;

  const isHTML = req.headers.get('accept')?.includes('text/html');

  if (isHTML) {
    /* Network first → cached → offline page */
    e.respondWith(
      fetch(req)
        .then(res => {
          caches.open(CACHE).then(c => c.put(req, res.clone()));
          return res;
        })
        .catch(() => caches.match(req).then(r => r || caches.match(OFFLINE)))
    );
  } else {
    /* Stale-while-revalidate: serve cache instantly, update in background */
    e.respondWith(
      caches.open(CACHE).then(c =>
        c.match(req).then(cached => {
          const net = fetch(req).then(res => {
            if (res?.status === 200) c.put(req, res.clone());
            return res;
          }).catch(() => cached);
          return cached || net;
        })
      )
    );
  }
});

/* SYNC - retry queued bookings when connection returns */
self.addEventListener('sync', e => {
  if (e.tag === 'sync-bookings') {
    e.waitUntil(self.clients.matchAll().then(clients =>
      clients.forEach(c => c.postMessage({ type: 'SYNC_BOOKINGS' }))
    ));
  }
  if (e.tag === 'sync-listings') {
    e.waitUntil(self.clients.matchAll().then(clients =>
      clients.forEach(c => c.postMessage({ type: 'SYNC_LISTINGS' }))
    ));
  }
});

/* PUSH NOTIFICATIONS */
self.addEventListener('push', e => {
  if (!e.data) return;
  const d = e.data.json();
  e.waitUntil(self.registration.showNotification(d.title || 'CampusFlow', {
    body: d.body || '',
    icon: '/icon-192.png',
    data: d
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(e.notification.data?.url || '/'));
});
