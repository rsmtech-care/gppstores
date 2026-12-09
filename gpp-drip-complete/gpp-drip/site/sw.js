const C = 'gpp-shop-v1';
const SHELL = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/utils.js', 'js/shop.js', 'js/product.js', 'js/cart.js', 'js/checkout.js', 'js/account.js', 'js/wishlist.js', 'js/config.js', 'favicon.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
