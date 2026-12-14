/* =========================================================================
   Solvera Sales – Bewerbung in fünf Schritten (bewerben.html)

   Vier Auswahlfragen, dann die Kontaktdaten. Ein Klick auf eine Antwort
   führt direkt zur nächsten Frage. Die Antworten landen in versteckten
   Feldern; verschickt wird das Formular wie alle anderen über forms.js.
   ========================================================================= */
(function () {
  'use strict';

  var form = document.getElementById('form-bewerbung');
  if (!form) return;

  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var steps    = $$('.calc-step', form);
  var total    = steps.length;
  var progress = document.getElementById('bew-progress');
  var stepNow  = document.getElementById('bew-step-now');
  var stepMax  = document.getElementById('bew-step-max');
  var card     = document.getElementById('bew-card');
  var current  = 1;
  var ersteAntwort = false;
  var erreicht = 1;
  var ruhig    = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (stepMax) stepMax.textContent = total;
  if (progress) {
    for (var i = 0; i < total; i++) progress.appendChild(document.createElement('i'));
  }

  function zeigeFortschritt() {
    if (stepNow) stepNow.textContent = current;
    if (!progress) return;
    $$('i', progress).forEach(function (bar, idx) { bar.classList.toggle('done', idx < current); });
  }

  function goTo(n) {
    current = Math.max(1, Math.min(total, n));
    steps.forEach(function (s) {
      s.classList.toggle('is-active', Number(s.getAttribute('data-step')) === current);
    });
    zeigeFortschritt();

    // Für die Website-Statistik: wie weit Bewerber kommen (nur mit Einwilligung)
    if (current > erreicht) {
      erreicht = current;
      if (window.solveraMessen) window.solveraMessen('bewerbung_schritt', { schritt: current });
    }

    // Auf schmalen Bildschirmen die Karte wieder in den Blick holen
    if (card && card.getBoundingClientRect().top < 70) {
      var top = card.getBoundingClientRect().top + window.scrollY - 90;
      window.scrollTo({ top: top, behavior: ruhig ? 'auto' : 'smooth' });
    }
    var erstes = steps[current - 1].querySelector('.opt.is-selected, .opt, .input');
    if (erstes && current > 1) { try { erstes.focus({ preventScroll: true }); } catch (e) {} }
  }

  /* Antworten */
  $$('.opt', form).forEach(function (btn) {
    btn.addEventListener('click', function () {
      var key  = btn.getAttribute('data-key');
      var feld = form.querySelector('input[type="hidden"][name="' + key + '"]');
      $$('.opt[data-key="' + key + '"]', form).forEach(function (b) {
        b.classList.remove('is-selected');
        b.setAttribute('aria-pressed', 'false');
      });
      btn.classList.add('is-selected');
      btn.setAttribute('aria-pressed', 'true');
      if (feld) feld.value = btn.getAttribute('data-value');
      if (!ersteAntwort) { ersteAntwort = true; document.dispatchEvent(new CustomEvent('solvera:erste-antwort')); }

      var step = btn.closest('.calc-step');
      var weiter = step.querySelector('[data-bew-next]');
      if (weiter) weiter.disabled = false;

      // Auswahl führt direkt weiter – spart einen Klick
      window.setTimeout(function () {
        if (step.classList.contains('is-active')) goTo(current + 1);
      }, ruhig ? 0 : 260);
    });
  });

  $$('[data-bew-next]', form).forEach(function (b) {
    b.addEventListener('click', function () { if (!b.disabled) goTo(current + 1); });
  });
  $$('[data-bew-prev]', form).forEach(function (b) {
    b.addEventListener('click', function () { goTo(current - 1); });
  });

  // Ist der Versand-Kasten zu sehen, braucht es keine Schrittanzeige mehr
  form.addEventListener('solvera:bereit', function () {
    if (progress) progress.style.display = 'none';
    if (stepNow && stepNow.parentNode) stepNow.parentNode.style.display = 'none';
  });

  zeigeFortschritt();
})();
