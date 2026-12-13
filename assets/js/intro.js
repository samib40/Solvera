/* =========================================================================
   Solvera Sales – Intro vor der Bewerbung (bewerbung.html)

   Goldene Splitter fliegen zusammen und bilden das S aus dem Logo, die
   Pfeilspitze setzt sich an, der Schriftzug aus dem Logo erscheint. Dann schießt der
   Pfeil mit einem Lichtstrahl nach oben rechts und zieht das Intro nach oben
   weg – darunter kommt die Bewerbung. Etwa fünf Sekunden, überspringbar.

   Läuft einmal pro Besuch (sessionStorage). Nicht bei „Bewegung reduzieren“
   und nicht mit ?intro=0 in der Adresse.
   ========================================================================= */
(function () {
  'use strict';

  var intro = document.getElementById('intro');
  if (!intro) return;

  var SCHLUESSEL = 'solvera-intro-gesehen';
  var ruhig = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var gesehen = false;
  try { gesehen = sessionStorage.getItem(SCHLUESSEL) === '1'; } catch (e) { /* privater Modus */ }
  var aus = /[?&]intro=0\b/.test(location.search);

  function weg(sofort) {
    if (intro.classList.contains('ist-weg')) return;
    try { sessionStorage.setItem(SCHLUESSEL, '1'); } catch (e) { /* egal */ }
    intro.classList.add('ist-weg');
    if (!sofort) document.body.classList.add('intro-fertig');
    window.setTimeout(function () {
      document.documentElement.classList.remove('intro-laeuft');
      if (intro.parentNode) intro.parentNode.removeChild(intro);
    }, sofort ? 0 : 1000);
  }

  if (ruhig || gesehen || aus) { weg(true); return; }

  /* Splitter: ein unregelmäßiges Dreiecksnetz über dem Wappen. Jeder Splitter
     zeigt genau seinen Ausschnitt des Wappens und fliegt von außen herein. */
  var buehne = intro.querySelector('.intro-logo');
  var bild = buehne.getAttribute('data-bild');
  var SP = 4, ZE = 5;                    // Spalten, Zeilen (Logo ist hochkant)
  var zufall = (function (s) { return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })(20261214);
  var punkte = [];
  for (var z = 0; z <= ZE; z++) {
    punkte[z] = [];
    for (var x = 0; x <= SP; x++) {
      var rand = x === 0 || x === SP || z === 0 || z === ZE;
      punkte[z][x] = [
        Math.max(0, Math.min(100, x / SP * 100 + (rand ? 0 : (zufall() - .5) * 12))),
        Math.max(0, Math.min(100, z / ZE * 100 + (rand ? 0 : (zufall() - .5) * 14)))
      ];
    }
  }
  var dreiecke = [];
  for (var r = 0; r < ZE; r++) {
    for (var c = 0; c < SP; c++) {
      var a = punkte[r][c], b = punkte[r][c + 1], d = punkte[r + 1][c], e = punkte[r + 1][c + 1];
      if ((r + c) % 2) { dreiecke.push([a, b, e], [a, e, d]); } else { dreiecke.push([a, b, d], [b, e, d]); }
    }
  }
  var html = '';
  dreiecke.forEach(function (t, i) {
    var mx = (t[0][0] + t[1][0] + t[2][0]) / 3 - 50, my = (t[0][1] + t[1][1] + t[2][1]) / 3 - 50;
    var weit = 140 + zufall() * 160;
    var laenge = Math.sqrt(mx * mx + my * my) || 1;
    var dx = (mx / laenge) * weit + (zufall() - .5) * 80, dy = (my / laenge) * weit + (zufall() - .5) * 80;
    var dreh = (zufall() - .5) * 220, dz = (zufall() - .5) * 60;
    var verz = .15 + zufall() * .75;
    html += '<span class="intro-splitter" style="' +
      'clip-path:polygon(' + t.map(function (p) { return p[0].toFixed(1) + '% ' + p[1].toFixed(1) + '%'; }).join(',') + ');' +
      '--dx:' + dx.toFixed(0) + 'px;--dy:' + dy.toFixed(0) + 'px;--dreh:' + dreh.toFixed(0) + 'deg;--kipp:' + dz.toFixed(0) + 'deg;' +
      '--verz:' + verz.toFixed(2) + 's"><img src="' + bild + '" alt="" draggable="false"></span>';
  });
  buehne.insertAdjacentHTML('afterbegin', html);

  document.documentElement.classList.add('intro-laeuft');
  // Erst starten, wenn das Wappen geladen ist – sonst fliegen leere Splitter
  var probe = new Image();
  var gestartet = false;
  function los() {
    if (gestartet) return; gestartet = true;
    intro.classList.add('laeuft');
    // Pfeil schießt los (CSS ab 3,7 s), kurz danach zieht er das Intro nach oben weg
    window.setTimeout(function () { weg(false); }, 4050);
  }
  probe.onload = los; probe.onerror = function () { weg(true); };
  probe.src = bild;
  window.setTimeout(los, 1500);          // spätestens dann

  intro.querySelector('[data-intro-weg]').addEventListener('click', function () { weg(false); });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') weg(false); });
})();
