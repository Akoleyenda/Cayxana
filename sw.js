// Çayxana service worker: tətbiq qabığı yaddaşda, yeni versiya həmişə internetdən.
const CACHE = 'cayxana-v46';
const SHELL = ['/', '/style.css', '/app.js', '/core.mjs', '/room.mjs', '/cinema.mjs', '/live.mjs', '/webcinema.mjs', '/filmplayer.mjs', '/hls-text.mjs', '/film-role.mjs', '/beam.mjs', '/sync.mjs', '/people.mjs', '/picker.mjs', '/domino.mjs', '/dboard.mjs', '/voice.mjs', '/push.mjs', '/admin.mjs', '/config.js', '/manifest.webmanifest', '/fonts/onest-latin.woff2', '/fonts/onest-latin-ext.woff2', '/fonts/unbounded-latin.woff2', '/fonts/unbounded-latin-ext.woff2', '/icons/logo.webp', '/icons/glass.webp', '/icons/icon-192.png', '/icons/icon-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE && x !== 'cx-photos').map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || e.request.headers.has('range')) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || (e.request.mode === 'navigate' ? caches.match('/') : Response.error()))));
});
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch (x) {}
  if (!d.title) d = { title: 'Çayxana', body: 'Yeni xəbər var', hash: 'home' };
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => {
    // sayt açıqdırsa, onsuz da ekranda göstərilir (iPhone hər dəfə göstərməyi tələb edir)
    if (l.some((c) => c.visibilityState === 'visible') && !/iPhone|iPad|Macintosh/.test(self.navigator.userAgent)) return null;
    return self.registration.showNotification(d.title, { body: d.body, icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', tag: d.tag || d.hash, renotify: true, vibrate: [90, 50, 90], data: { hash: d.hash } });
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const hash = e.notification.data?.hash || 'home';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => { const c = l[0]; if (c) { c.postMessage({ hash }); return c.focus(); } return self.clients.openWindow('/#' + hash); }));
});
