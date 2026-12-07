/* Solvera Akademie – Service Worker für die App-Installation.
   Nur Dateien der eigenen Website (Seite, CSS, JS, Bilder): erst aus dem Netz,
   bei fehlender Verbindung aus dem Zwischenspeicher. Anfragen an Supabase
   (Anmeldung, Daten, Videos, Abrechnungen) werden NICHT angefasst. */
var CACHE = 'solvera-akademie-202612070500';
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
/* Strategien (schneller Start auch mit schwachem Netz an der Haustür):
   - Dateien mit Versionsnummer (?v=…) ändern sich nie → sofort aus dem Speicher, sonst Netz.
   - Seite (akademie.html) → Netz mit 3 Sekunden Zeitlimit, danach der gespeicherte Stand.
   - Übrige Dateien (Bilder, Symbole) → gespeicherten Stand zeigen und im Hintergrund erneuern. */
function speichern(r, antwort) {
  if (antwort && antwort.ok && antwort.type === 'basic') { var kopie = antwort.clone(); caches.open(CACHE).then(function (c) { c.put(r, kopie); }); }
  return antwort;
}
function ersatz(r) {
  return caches.match(r, { ignoreSearch: true }).then(function (t) { return t || caches.match('akademie.html', { ignoreSearch: true }); });
}
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  if (u.searchParams.has('v')) {
    e.respondWith(caches.match(r).then(function (t) {
      return t || fetch(r).then(function (a) { return speichern(r, a); }).catch(function () { return ersatz(r); });
    }));
    return;
  }
  if (r.mode === 'navigate' || /\.html$/.test(u.pathname)) {
    e.respondWith(new Promise(function (fertig) {
      var erledigt = false;
      var uhr = setTimeout(function () { ersatz(r).then(function (t) { if (t && !erledigt) { erledigt = true; fertig(t); } }); }, 3000);
      fetch(r).then(function (a) { speichern(r, a); clearTimeout(uhr); if (!erledigt) { erledigt = true; fertig(a); } })
        .catch(function () { clearTimeout(uhr); ersatz(r).then(function (t) { if (!erledigt) { erledigt = true; fertig(t || Response.error()); } }); });
    }));
    return;
  }
  e.respondWith(caches.match(r).then(function (t) {
    var netz = fetch(r).then(function (a) { return speichern(r, a); }).catch(function () { return t || ersatz(r); });
    if (t) e.waitUntil(netz.catch(function () {}));
    return t || netz;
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
