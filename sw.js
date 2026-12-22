/* Stegvis – offlinestöd.
   Med nät: hämtar alltid senaste versionen från servern (förbi webbläsarens HTTP-cache),
   så att nya ändringar syns vid första omladdningen. Utan nät: sparad kopia.
   Byt CACHE-namnet när listan med filer ändras. */
const CACHE = 'stegvis-v26';
const FILES = ['./', 'index.html', 'app.js', 'plan.js', 'timer.js', 'anim.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  // cache: 'reload' så att installationen inte sparar gamla filer från HTTP-cachen
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    // 'no-cache' = fråga alltid servern; oförändrade filer ger ett snabbt 304-svar
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then(r => r || (req.mode === 'navigate' ? caches.match('./') : undefined))
        .then(r => r || Response.error()))
  );
});
