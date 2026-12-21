// Çayxana service worker: tətbiq kimi açılsın, internet zəif olanda da qabıq yüklənsin.
const CACHE = 'cayxana-v21';
const SHELL = ['/', '/baki.png', '/sahil.webp', '/oyunlar.webp', '/musiqi.webp', '/index.html', '/style.css', '/app.js', '/virtual-bots.mjs', '/club-games.mjs', '/aurora-games.mjs', '/aurora-puzzles.mjs', '/aurora-tools.mjs', '/community-ui.mjs', '/helper-ui.mjs', '/aurora-expansion.mjs', '/aurora-studio.mjs', '/aurora-admin.mjs', '/aurora-dashboard.mjs', '/aurora-city.mjs', '/aurora-final.mjs', '/feature-center.mjs', '/feature-admin.mjs', '/club-ui.mjs', '/premium-catalog.mjs', '/premium-ui.mjs', '/config.js', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.pathname.startsWith('/api/') || e.request.method !== 'GET' || u.origin !== location.origin) return; // Firebase, YouTube və s. birbaşa getsin
  // Əvvəl internetdən (həmişə yeni versiya), olmasa yaddaşdan
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then((r) => r || caches.match('/index.html'))));
});
