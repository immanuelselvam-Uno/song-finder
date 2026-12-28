// Keeps a copy of the site so it opens without internet. Fresh files win whenever there is a connection.
const BOX = 'song-finder', FILES = ['./', 'index.html', 'engine.js', 'cloud.js', 'gate.js', 'config.js', 'fonts.css', 'manifest.webmanifest', 'icon-192.png',
  ...['latin-400', 'latin-500', 'latin-700', 'tamil-400', 'tamil-500', 'tamil-700'].map(x => 'fonts/mukta-malar-' + x + '-normal.woff2'), 'fonts/ubuntu-mono-latin-400-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(BOX).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/__/')) return;
  e.respondWith((async () => {
    const box = await caches.open(BOX), old = await box.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) box.put(e.request, r.clone()); return r; });
    if (!old) return fresh;
    return Promise.race([fresh.catch(() => old), new Promise(ok => setTimeout(() => ok(old), 2500))]);   // slow church wifi: use the saved copy
  })());
});
