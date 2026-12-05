/* Solvera Akademie – Service Worker für die App-Installation.
   Nur Dateien der eigenen Website (Seite, CSS, JS, Bilder): erst aus dem Netz,
   bei fehlender Verbindung aus dem Zwischenspeicher. Anfragen an Supabase
   (Anmeldung, Daten, Videos, Abrechnungen) werden NICHT angefasst. */
var CACHE = 'solvera-akademie-202612051500';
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
