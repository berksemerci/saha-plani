// Önce ağ, bağlantı yoksa önbellek: çevrimiçi kullanıcı her zaman güncel sürümü görür.
const CACHE = 'saha-plani-v2';
const SHELL = [
  './', 'app.js', 'js/core.js', 'js/templates.js', 'js/store.js', 'js/export.js', 'js/tour.js',
  'styles.css', 'kits.css', 'tour.css', 'settings.css', 'responsive.css', 'substitution.css', 'features.css',
  'manifest.webmanifest', 'icons/logo.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('saha-plani-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(request);
      if (res.ok && !res.redirected) e.waitUntil(cache.put(request, res.clone()));
      return res;
    } catch (err) {
      const hit = await cache.match(request, { ignoreSearch: true }) || (request.mode === 'navigate' && await cache.match('./'));
      if (hit) return hit;
      throw err;
    }
  })());
});
