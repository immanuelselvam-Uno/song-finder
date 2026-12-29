// The site moved to https://hccsongs.github.io/. This clears the copy saved on each phone and sends open pages to the new address.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  await caches.delete('song-finder');
  await self.clients.claim();
  const open = await self.clients.matchAll({ type: 'window' });
  await self.registration.unregister();
  await Promise.all(open.map(c => c.navigate('https://hccsongs.github.io/' + new URL(c.url).hash).catch(() => {})));
})()));
