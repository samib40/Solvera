/* =========================================================================
   Solvera Sales – Intro vor der Bewerbung (bewerbung.html)

   Das Logo steht als Vektorgrafik direkt in der Seite und bleibt dadurch in
   jedem Moment scharf. Eine goldene Linie zeichnet das S nach, es füllt sich,
   die Buchstaben steigen auf, die Linien bei SALES öffnen sich. Dann schießt
   der Pfeil mit einem Lichtstrahl nach oben rechts und zieht das Intro nach
   oben weg – darunter kommt die Bewerbung. Etwa fünf Sekunden, überspringbar.
   Die Bewegung selbst steht in style.css (Abschnitt „Intro vor der Bewerbung“).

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

  document.documentElement.classList.add('intro-laeuft');
  // Ein Bild später starten, damit der Anfangszustand sicher gezeichnet ist
  window.requestAnimationFrame(function () {
    window.requestAnimationFrame(function () { intro.classList.add('laeuft'); });
  });
  // Pfeil schießt los (CSS ab 3,7 s), kurz danach zieht er das Intro nach oben weg
  window.setTimeout(function () { weg(false); }, 4050);

  intro.querySelector('[data-intro-weg]').addEventListener('click', function () { weg(false); });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') weg(false); });
})();
