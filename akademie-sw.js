/* Solvera Akademie – Service Worker für die App-Installation.
   Nur Dateien der eigenen Website (Seite, CSS, JS, Bilder): erst aus dem Netz,
   bei fehlender Verbindung aus dem Zwischenspeicher. Anfragen an Supabase
   (Anmeldung, Daten, Videos, Abrechnungen) werden NICHT angefasst. */
var CACHE = 'solvera-akademie-202612070200';
var START = ['akademie.html', 'assets/css/style.css', 'assets/css/akademie.css', 'assets/js/config.js', 'assets/js/main.js',
  'assets/js/akademie-daten.js', 'assets/js/akademie-video.js', 'assets/js/akademie.js', 'assets/img/akademie-app-192.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(START); }).catch(function () {}).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) {
    return Promise.all(k.filter(function (n) { return n !== CACHE; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  e.respondWith(fetch(r).then(function (antwort) {
    if (antwort.ok) { var kopie = antwort.clone(); caches.open(CACHE).then(function (c) { c.put(r, kopie); }); }
    return antwort;
  }).catch(function () {
    return caches.match(r, { ignoreSearch: true }).then(function (t) { return t || caches.match('akademie.html', { ignoreSearch: true }); });
  }));
});

/* Handy-Benachrichtigungen (z. B. neuer Lead) */
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { text: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.titel || 'Solvera Akademie', {
    body: d.text || '', icon: 'assets/img/akademie-app-192.png', badge: 'assets/img/akademie-app-192.png',
    tag: d.tag || undefined, data: { url: d.url || 'akademie.html#/' }, vibrate: [80, 40, 80, 40, 160]
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var ziel = new URL((e.notification.data && e.notification.data.url) || 'akademie.html#/', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (l) {
    for (var i = 0; i < l.length; i++) { if (l[i].url.indexOf('akademie') !== -1 && 'focus' in l[i]) { l[i].navigate(ziel).catch(function () {}); return l[i].focus(); } }
    return self.clients.openWindow(ziel);
  }));
});
