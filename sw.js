/* Çankaya Asansör Defter: ekran dosyalarını saklar, internet yavaşken de açılsın diye.
   Kayıtlar (Google tarafı) saklanmaz; her zaman canlı çekilir. Dosya değişince SURUM'u bir artırın. */
const SURUM = 'ca-defter-v6';
const DOSYALAR = ['./', 'index.html', 'binalar.html', 'guzergah.html', 'takip.html', 'arizalar.html', 'teklifler.html', 'lib/ortak.css', 'lib/fontlar.css', 'lib/ortak.js', 'lib/ayar.js',
  'lib/jspdf.min.js', 'lib/html2canvas.min.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon.png',
  'fonts/inter-latin-400-normal.woff2', 'fonts/inter-latin-500-normal.woff2', 'fonts/inter-latin-600-normal.woff2',
  'fonts/inter-latin-ext-400-normal.woff2', 'fonts/inter-latin-ext-500-normal.woff2', 'fonts/inter-latin-ext-600-normal.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SURUM).then(c => c.addAll(DOSYALAR.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== SURUM).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
  /* Önce ağ (güncel sürüm), 3 sn içinde gelmezse ya da internet yoksa saklanan kopya */
  e.respondWith(new Promise(coz => {
    let bitti = false;
    const bitir = x => { if (x && !bitti) { bitti = true; coz(x); } };
    const sakli = () => caches.match(r, { ignoreSearch: true });
    const zaman = setTimeout(() => sakli().then(bitir), 3000);
    fetch(r, { cache: 'no-cache' }).then(y => {
      if (y.redirected) y = new Response(y.body, { status: y.status, statusText: y.statusText, headers: y.headers });
      if (y.ok) { const k = y.clone(); caches.open(SURUM).then(c => c.put(r.url.split('?')[0], k)); }
      clearTimeout(zaman); bitir(y);
    }).catch(() => sakli().then(x => { clearTimeout(zaman); bitir(x || Response.error()); }));
  }));
});
