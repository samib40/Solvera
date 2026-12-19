/* =========================================================================
   Solvera Akademie – Oberfläche
   -------------------------------------------------------------------------
   Kleine Einzelseiten-Anwendung mit Adressen nach dem #:
     #/                    Übersicht
     #/lektionen           Ausbildungsplan (Starter, Fortgeschritten, Profi)
     #/lektion/<id>        eine Lektion mit Video
     #/neuigkeiten         Wochenschulungen, Ansagen, Termine
     #/beitrag/<id>        ein Beitrag
     #/profil              eigene Angaben, Passwort, Abmelden
     #/admin               Partnerübersicht mit Ausbildungsstand
     #/admin/partner/<id>  Ausbildungsstand eines Partners
     #/admin/inhalte       Lektionen und Beiträge pflegen
     #/admin/lektion/<id|neu>, #/admin/beitrag/<id|neu>
     #/admin/meldungen     Benachrichtigungen
     #/admin/bewerber      Bewerbungen von der Website (nur Admins)
   Daten kommen ausschließlich über window.AkademieDaten.
   ========================================================================= */
(function () {
  'use strict';

  var D = window.AkademieDaten;
  var V = window.AkademieVideo;
  var CFG = (window.SOLVERA && window.SOLVERA.akademie) || {};
  var SCHWELLE = CFG.abschlussAbProzent || 100;
  var NACHEINANDER = CFG.stufenNacheinander !== false;

  var main = document.getElementById('ak-main');
  var nav = document.getElementById('ak-nav');
  var konto = document.getElementById('ak-konto');

  var STUFEN = [
    { id: 'starter', name: 'Starter', text: 'Die Grundlagen für deine ersten Tage an der Tür.' },
    { id: 'fortgeschritten', name: 'Fortgeschritten', text: 'Gesprächsführung, Einwände und Wirtschaftlichkeit im Detail.' },
    { id: 'profi', name: 'Profi', text: 'Techniken der Besten – und der Weg zur Teamleitung.' }
  ];
  var ARTEN = { woche: 'Wochenschulung', ansage: 'Ansage', termin: 'Termin' };

  /* ---------- Zustand ---------- */
  var S = {
    profil: null, lektionen: [], beitraege: [], meinF: {}, alleF: [], zusagen: [],
    profile: [], meldungen: [], geladen: false,
    berichte: [], bewertungen: [], mitteilungen: [], gelesen: [], erweiterungFehlt: false,
    crmZahlen: [], crmAbgleiche: [], crmRegeln: [], crmPruefung: null, crmFehlt: false, tueren: []
  };
  var player = null;
  var abfrage = null;

  /* ---------- Hilfen ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function istAdmin() { return S.profil && S.profil.rolle === 'admin' && S.profil.status === 'aktiv'; }
  function name(p) { return p ? ((p.vorname || '') + ' ' + (p.nachname || '')).trim() || p.email : ''; }
  function initialen(p) {
    var n = ((p.vorname || '')[0] || '') + ((p.nachname || '')[0] || '');
    return (n || (p.email || '?')[0]).toUpperCase();
  }
  function datum(iso, mitZeit) {
    if (!iso) return '–';
    var o = { day: '2-digit', month: '2-digit', year: 'numeric' };
    if (mitZeit) { o.hour = '2-digit'; o.minute = '2-digit'; }
    return new Date(iso).toLocaleString('de-DE', o);
  }
  function relativ(iso) {
    if (!iso) return 'noch nie';
    var s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return 'gerade eben';
    if (s < 3600) return 'vor ' + Math.floor(s / 60) + (Math.floor(s / 60) === 1 ? ' Minute' : ' Minuten');
    if (s < 86400) return 'vor ' + Math.floor(s / 3600) + (Math.floor(s / 3600) === 1 ? ' Stunde' : ' Stunden');
    if (s < 86400 * 2) return 'gestern';
    if (s < 86400 * 30) return 'vor ' + Math.floor(s / 86400) + ' Tagen';
    return datum(iso);
  }
  function terminText(b) {
    var d = new Date(b.termin_am);
    var ende = new Date(d.getTime() + (b.termin_dauer_min || 60) * 60000);
    return d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' +
      d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + '–' +
      ende.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr';
  }
  function fuerEingabe(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    var z = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + 'T' + z(d.getHours()) + ':' + z(d.getMinutes());
  }
  function sicherUrl(u) { return /^https?:\/\//i.test(u || '') ? u : ''; }

  var ICO = {
    home: '<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>',
    buch: '<path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2Zm0 0A2 2 0 0 0 6 22h14"/>',
    megafon: '<path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1ZM16 8.5a5 5 0 0 1 0 7M19 5.5a9 9 0 0 1 0 13"/>',
    nutzer: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    gruppe: '<circle cx="9" cy="8" r="4"/><path d="M15 21a6 6 0 0 0-12 0M16 4.1a4 4 0 0 1 0 7.8M21 21a6 6 0 0 0-3.5-5.5"/>',
    stift: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    glocke: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
    haken: '<path d="M20 6 9 17l-5-5"/>',
    schloss: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    play: '<path d="M8 5v14l11-7Z"/>',
    links: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    rechts: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    kalender: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m22 8-6 4 6 4Z"/>',
    uhr: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    laden: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    stern: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.5 2.9 1-6.1-4.3-4.3 6.1-.9Z"/>',
    raus: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    pin: '<path d="M12 17v5M9 3h6l-1 7 4 3H6l4-3Z"/>',
    text: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9ZM14 3v6h6M8 13h8M8 17h5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    sanduhr: '<path d="M6 2h12M6 22h12M7 2v4a5 5 0 0 0 10 0V2M7 22v-4a5 5 0 0 1 10 0v4"/>',
    ziel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    blitz: '<path d="M13 2 4 14h7l-1 8 9-12h-7Z"/>',
    frage: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01"/>',
    tacho: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="m12 18 4-6"/>',
    pokal: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0ZM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>',
    brief: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    telefon: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2Z"/>',
    karte: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z"/><path d="M9 4v14M15 6v14"/>',
    auto: '<path d="M5 17h14M6 17v2M18 17v2M3 13l2-6h14l2 6v4H3Z"/><circle cx="7.5" cy="14" r="1"/><circle cx="16.5" cy="14" r="1"/>',
    mehr: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    mikro: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    vollbild: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    jarvis: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',
    ohr: '<path d="M6 9a6 6 0 1 1 12 0c0 3-2 4-3 5.5S14 18 12 19.5 9 21 8 20M9 9a3 3 0 0 1 6 0"/>'
  };
  function ico(n) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICO[n] + '</svg>';
  }

  var toastZeit = null;
  function toast(text, fehler) {
    var t = document.getElementById('ak-toast');
    t.textContent = text;
    t.classList.toggle('err', !!fehler);
    t.classList.add('is-visible');
    clearTimeout(toastZeit);
    toastZeit = setTimeout(function () { t.classList.remove('is-visible'); }, 3800);
  }
  function fehlerZeigen(e) {
    console.error(e);
    toast(e && e.anzeigen ? e.message : 'Das hat nicht geklappt. Bitte versuche es noch einmal.', true);
  }

  /* ---------- Fortschritt auswerten ---------- */
  function fertig(id, nutzerId) {
    if (!nutzerId) { var f = S.meinF[id]; return !!(f && f.abgeschlossen_am); }
    return S.alleF.some(function (x) { return x.nutzer_id === nutzerId && x.inhalt_id === id && x.abgeschlossen_am; });
  }
  function prozentVon(id) { var f = S.meinF[id]; return f ? f.prozent : 0; }
  function lektionenDer(stufe) {
    return S.lektionen.filter(function (l) { return l.stufe === stufe && l.veroeffentlicht; })
      .sort(function (a, b) { return a.reihenfolge - b.reihenfolge; });
  }
  /* Zählt für den Ausbildungsstand: nur Lektionen mit Video – nur die lassen
     sich abschließen. */
  function hatVideo(l) { return !!V.erkennen(l.video_url); }
  function zaehlbar(stufe) { return lektionenDer(stufe).filter(hatVideo); }
  function stufenStand(nutzerId) {
    return STUFEN.map(function (s) {
      var ls = zaehlbar(s.id);
      var n = ls.filter(function (l) { return fertig(l.id, nutzerId); }).length;
      return { stufe: s, gesamt: ls.length, fertig: n, prozent: ls.length ? Math.round(n / ls.length * 100) : 0 };
    });
  }
  function gesamtStand(nutzerId) {
    var st = stufenStand(nutzerId);
    var g = st.reduce(function (a, x) { return a + x.gesamt; }, 0);
    var f = st.reduce(function (a, x) { return a + x.fertig; }, 0);
    var aktuell = st.filter(function (x) { return x.fertig < x.gesamt; })[0];
    return { stufen: st, gesamt: g, fertig: f, prozent: g ? Math.round(f / g * 100) : 0,
             aktuell: aktuell ? aktuell.stufe.name : (g ? 'Abgeschlossen' : '–') };
  }
  function stufeOffen(stufeId) {
    if (!NACHEINANDER || istAdmin()) return true;
    var st = stufenStand();
    for (var i = 0; i < STUFEN.length; i++) {
      if (STUFEN[i].id === stufeId) return true;
      if (st[i].fertig < st[i].gesamt) return false;
    }
    return true;
  }
  function naechsteLektion() {
    for (var i = 0; i < STUFEN.length; i++) {
      if (!stufeOffen(STUFEN[i].id)) return null;
      var offen = zaehlbar(STUFEN[i].id).filter(function (l) { return !fertig(l.id); })[0];
      if (offen) return offen;
    }
    return null;
  }
  function kommendeTermine() {
    var jetzt = Date.now();
    return S.beitraege.filter(function (b) {
      return b.art === 'termin' && b.termin_am && b.veroeffentlicht &&
        new Date(b.termin_am).getTime() + (b.termin_dauer_min || 60) * 60000 > jetzt;
    }).sort(function (a, b) { return new Date(a.termin_am) - new Date(b.termin_am); });
  }
  function habeZugesagt(beitragId) {
    return S.zusagen.some(function (z) { return z.beitrag_id === beitragId && z.nutzer_id === S.profil.id; });
  }

  /* Neuigkeiten seit dem letzten Besuch */
  function gesehenSchluessel() { return 'solvera-ak-neuigkeiten-' + (S.profil ? S.profil.id : ''); }
  function zuletztGesehen() { try { return localStorage.getItem(gesehenSchluessel()) || ''; } catch (e) { return ''; } }
  function neuigkeitenGesehen() { try { localStorage.setItem(gesehenSchluessel(), new Date().toISOString()); } catch (e) { /* egal */ } }
  function anzahlNeu() {
    var z = zuletztGesehen();
    return S.beitraege.filter(function (b) { return b.veroeffentlicht && b.erstellt_am > z; }).length;
  }
  /* Zusatzrechte einzelner Partner: 'team', 'routen' */
  function darf(recht) { return istAdmin() || !!(S.profil && (S.profil.rechte || []).indexOf(recht) !== -1); }
  function ungeleseneMeldungen() { return S.meldungen.filter(function (m) { return !m.gelesen; }).length; }

  /* ---------- Daten laden ---------- */
  /* Alle Daten gleichzeitig holen statt nacheinander (früher acht Runden hintereinander –
     auf dem Handy je Runde 0,2–0,4 s). Pflicht sind Lektionen, Beiträge, Fortschritt,
     Zusagen und beim Admin die Profile; alles andere darf fehlen, ohne dass die
     Akademie stehen bleibt. */
  function weich(f) {
    return Promise.resolve().then(f).then(function (w) { return { ok: true, w: w }; }, function (e) { return { ok: false, e: e }; });
  }
  async function ladeAlles() {
    var admin = istAdmin(), team = !admin && (darf('team') || darf('routen'));
    var grundP = Promise.all([D.lektionen(), D.beitraege(), D.fortschritt(), D.zusagen()]);
    var profileP = admin ? Promise.all([D.alleProfile(), D.meldungen()]) : null;
    var teamP = team ? weich(function () { return D.teamProfile(); }) : null;
    var erwP = weich(function () { return Promise.all([D.berichte(), D.bewertungen(), D.mitteilungen(), D.gelesen()]); });
    var crmP = weich(function () { return D.crmZahlen(); });
    var tuerP = weich(function () { return D.tueren(); });
    var crmAdminP = admin ? weich(function () { return Promise.all([D.crmAbgleiche(), D.einstellung('crm_storno')]); }) : null;
    var erfP = weich(function () { return D.erfolge(); });
    var abrP = weich(function () { return D.abrechnungen(); });
    var bewP = admin ? weich(function () { return D.bewerber(); }) : null;
    // unbehandelte Ablehnungen vermeiden, falls die Pflichtdaten zuerst scheitern
    if (profileP) profileP.catch(function () {});

    var r = await grundP;
    S.lektionen = r[0] || []; S.beitraege = r[1] || []; S.alleF = r[2] || []; S.zusagen = r[3] || [];
    S.meinF = {};
    S.alleF.forEach(function (f) { if (f.nutzer_id === S.profil.id) S.meinF[f.inhalt_id] = f; });
    if (admin) {
      var a = await profileP;
      S.profile = a[0] || []; S.meldungen = a[1] || [];
    } else if (team) {
      var t = await teamP; S.profile = t.ok ? t.w || [] : [];
    }
    /* Dashboard und Mitteilungen: fehlen die Tabellen noch (Erweiterung nicht
       eingespielt), läuft der Rest der Akademie trotzdem weiter. */
    var e = await erwP;
    if (e.ok) {
      S.berichte = e.w[0] || []; S.bewertungen = e.w[1] || []; S.mitteilungen = e.w[2] || []; S.gelesen = e.w[3] || [];
      S.erweiterungFehlt = false;
    } else {
      console.warn('Dashboard/Mitteilungen nicht verfügbar:', e.e);
      S.erweiterungFehlt = true;
    }
    var c = await crmP, tu = await tuerP, ca = crmAdminP ? await crmAdminP : { ok: true, w: null };
    if (c.ok && ca.ok) {
      S.crmZahlen = c.w || [];
      S.tueren = tu.ok ? tu.w || [] : [];
      if (admin) { S.crmAbgleiche = ca.w[0] || []; S.crmRegeln = (ca.w[1] && ca.w[1].regeln) || []; }
      S.crmFehlt = false;
    } else { S.crmZahlen = []; S.tueren = tu.ok ? tu.w || [] : []; S.crmFehlt = true; }
    var er = await erfP; S.erfolge = er.ok ? er.w || [] : [];
    var ab = await abrP;
    if (ab.ok) { S.abrechnungen = ab.w || []; S.abrFehlt = false; } else { S.abrechnungen = []; S.abrFehlt = true; }
    if (bewP) { var bw = await bewP; S.bewerber = bw.ok ? bw.w || [] : []; S.bewFehlt = !bw.ok; }
    S.geladen = true;
  }

  async function meldungenAbfragen() {
    if (!istAdmin()) return;
    try {
      var vorher = ungeleseneMeldungen();
      S.meldungen = await D.meldungen() || [];
      var jetzt = ungeleseneMeldungen();
      if (jetzt > vorher) {
        var neueste = S.meldungen.filter(function (m) { return !m.gelesen; })[0];
        toast(neueste ? neueste.text : 'Neue Meldung');
        if (window.Notification && Notification.permission === 'granted' && neueste) {
          try { new Notification('Solvera Akademie', { body: neueste.text, icon: 'assets/img/favicon-192.png' }); } catch (e) { /* egal */ }
        }
        if (neueste && neueste.art === 'bewerbung') {
          await bewerberNeuLaden();
          if (pfad()[1] === 'bewerber') vBewerber();
        }
        if (/^admin\/?$/.test(pfad().join('/')) || pfad()[1] === 'partner') {
          var r = await Promise.all([D.alleProfile(), D.fortschritt()]);
          S.profile = r[0]; S.alleF = r[1];
          zeigen();
        }
      }
      navZeichnen();
    } catch (e) { /* still weiter versuchen */ }
  }

  /* ---------- Rahmen ---------- */
  function pfad() { return location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean); }
  function geheZu(p) { location.hash = '#/' + p; }

  function navZeichnen() {
    mehrZeigen(false);
    if (!S.profil || S.profil.status !== 'aktiv') {
      nav.hidden = true; nav.innerHTML = '';
      var t = document.getElementById('ak-tabs'); if (t) { t.remove(); document.body.classList.remove('hat-tabs'); }
      return;
    }
    var p = pfad(); var h = p[0] || '';
    var neu = anzahlNeu(), meld = ungeleseneMeldungen();
    var abrNeu = !istAdmin() && S.abrechnungen ? S.abrechnungen.filter(function (a) { return !a.gesehen_am; }).length : 0;
    var mOffen = S.mitteilungen && !istAdmin() ? S.mitteilungen.filter(function (m) { return fuerMich(m) && !meineGelesen(m.id); }).length : 0;
    var P = {
      start: istAdmin() ? ['', 'jarvis', 'Alissa', h === ''] : ['', 'home', 'Übersicht', h === ''],
      leitstand: ['admin/leitstand', 'tacho', 'Leitstand', h === 'admin' && p[1] === 'leitstand'],
      dashboard: ['dashboard', 'tacho', 'Dashboard', h === 'dashboard'],
      lektionen: ['lektionen', 'buch', 'Lektionen', h === 'lektionen' || h === 'lektion'],
      neuigkeiten: ['neuigkeiten', 'megafon', 'Neuigkeiten' + (neu ? ' <span class="ak-zahl">' + neu + '</span>' : ''), h === 'neuigkeiten' || h === 'beitrag'],
      route: ['route', 'karte', 'Meine Route', h === 'route'],
      mitteilungenPartner: ['mitteilungen', 'brief', 'Mitteilungen' + (mOffen ? ' <span class="ak-zahl">' + mOffen + '</span>' : ''), h === 'mitteilungen'],
      profil: ['profil', 'nutzer', 'Profil', h === 'profil'],
      abrechnungen: ['abrechnungen', 'text', 'Abrechnungen' + (abrNeu ? ' <span class="ak-zahl">' + abrNeu + '</span>' : ''), h === 'abrechnungen'],
      abrechnungenAdmin: ['admin/abrechnungen', 'text', 'Abrechnungen', h === 'admin' && p[1] === 'abrechnungen'],
      partner: ['admin', 'gruppe', 'Partner', h === 'admin' && (!p[1] || p[1] === 'partner')],
      bewerber: ['admin/bewerber', 'nutzer', 'Bewerber' + (bewNeu() ? ' <span class="ak-zahl">' + bewNeu() + '</span>' : ''), h === 'admin' && p[1] === 'bewerber'],
      team: ['admin/team', 'pokal', 'Team', h === 'admin' && /team|leistung|bewertung/.test(p[1] || '')],
      callcenter: ['admin/callcenter', 'telefon', 'Callcenter', h === 'admin' && p[1] === 'callcenter'],
      routen: ['admin/routen', 'karte', 'Routen', h === 'admin' && p[1] === 'routen'],
      gebiete: ['admin/gebiete', 'karte', 'Gebietsplanung', h === 'admin' && p[1] === 'gebiete'],
      crm: ['admin/crm', 'laden', 'CRM', h === 'admin' && p[1] === 'crm'],
      inhalte: ['admin/inhalte', 'stift', 'Inhalte', h === 'admin' && /inhalte|lektion|beitrag/.test(p[1] || '')],
      mitteilungenAdmin: ['admin/mitteilungen', 'brief', 'Mitteilungen', h === 'admin' && p[1] === 'mitteilungen'],
      meldungen: ['admin/meldungen', 'glocke', 'Meldungen' + (meld ? ' <span class="ak-zahl">' + meld + '</span>' : ''), h === 'admin' && p[1] === 'meldungen']
    };
    /* Reihenfolge: Admin nach Wunsch der Vertriebsleitung, Partner wie gehabt */
    var reihe = istAdmin()
      ? ['start', 'leitstand', 'team', 'partner', 'bewerber', 'routen', 'gebiete', 'callcenter', 'lektionen', 'abrechnungenAdmin', 'neuigkeiten', 'meldungen', 'mitteilungenAdmin', 'inhalte', 'crm', 'profil']
      : ['start'].concat(darf('team') ? ['team'] : [], darf('routen') ? ['routen'] : [],
          ['dashboard', 'lektionen', 'abrechnungen', 'neuigkeiten', 'route', 'mitteilungenPartner', 'profil']);
    var punkte = reihe.map(function (k) { return P[k]; });
    nav.innerHTML = punkte.map(function (x) {
      return '<a href="#/' + x[0] + '" class="' + (x[3] ? 'is-active ' : '') + (x[4] || '') + '"' +
        (x[3] ? ' aria-current="page"' : '') + '>' + ico(x[1]) + x[2] + '</a>';
    }).join('');
    nav.hidden = false;
    tabsZeichnen(P, reihe);
  }

  /* Handy: Leiste unten mit den vier wichtigsten Punkten und „Mehr“ für den Rest –
     mit dem Daumen erreichbar wie in einer App. Ab 641 px bleibt die Leiste oben. */
  var TAB_KURZ = { start: 'Übersicht', dashboard: 'Dashboard', route: 'Route', lektionen: 'Lektionen', team: 'Team', partner: 'Partner', routen: 'Routen' };
  function tabsZeichnen(P, reihe) {
    var tabs = document.getElementById('ak-tabs');
    if (!tabs) {
      tabs = document.createElement('nav'); tabs.id = 'ak-tabs'; tabs.className = 'ak-tabs'; tabs.setAttribute('aria-label', 'Hauptmenü');
      document.body.appendChild(tabs);
      document.body.classList.add('hat-tabs');
    }
    var haupt = istAdmin() ? ['start', 'team', 'partner', 'routen'] : ['start', 'dashboard', 'route', 'lektionen'];
    var rest = reihe.filter(function (k) { return haupt.indexOf(k) === -1; });
    var zahl = function (k) { var m = /ak-zahl">(\d+)/.exec(P[k][2]); return m ? Number(m[1]) : 0; };
    var restZahl = rest.reduce(function (a, k) { return a + zahl(k); }, 0);
    var restAktiv = rest.some(function (k) { return P[k][3]; });
    var offen = !!(document.getElementById('ak-mehr') && !document.getElementById('ak-mehr').hidden);
    tabs.innerHTML = haupt.map(function (k) {
      var x = P[k], z = zahl(k);
      return '<a href="#/' + x[0] + '"' + (x[3] ? ' class="is-active" aria-current="page"' : '') + '>' + ico(x[1]) +
        (z ? '<span class="ak-zahl">' + z + '</span>' : '') + '<span>' + (k === 'start' && istAdmin() ? 'Alissa' : TAB_KURZ[k]) + '</span></a>';
    }).join('') +
      '<button type="button" data-aktion="nav-mehr" aria-expanded="' + offen + '" aria-controls="ak-mehr"' + (restAktiv ? ' class="is-active"' : '') + '>' + ico('mehr') +
      (restZahl ? '<span class="ak-zahl">' + restZahl + '</span>' : '') + '<span>Mehr</span></button>';
    var mehr = document.getElementById('ak-mehr');
    if (!mehr) {
      mehr = document.createElement('div'); mehr.id = 'ak-mehr'; mehr.className = 'ak-mehr'; mehr.hidden = true;
      document.body.appendChild(mehr);
    }
    mehr.innerHTML = '<div class="ak-mehr-hintergrund" data-aktion="nav-mehr-zu"></div><div class="ak-mehr-blatt" role="dialog" aria-label="Weitere Menüpunkte"><span class="ak-mehr-griff" aria-hidden="true"></span>' +
      rest.map(function (k) {
        var x = P[k];
        return '<a href="#/' + x[0] + '"' + (x[3] ? ' class="is-active" aria-current="page"' : '') + '>' + ico(x[1]) + '<span>' + x[2] + '</span></a>';
      }).join('') + '</div>';
  }
  function mehrZeigen(an) {
    var m = document.getElementById('ak-mehr'); if (!m) return;
    m.hidden = !an;
    document.body.classList.toggle('mehr-offen', !!an);
    var k = document.querySelector('#ak-tabs [data-aktion="nav-mehr"]'); if (k) k.setAttribute('aria-expanded', String(!!an));
    if (an) { var a = m.querySelector('a'); if (a) a.focus({ preventScroll: true }); }
  }

  function kontoZeichnen() {
    if (!S.profil) { konto.hidden = true; konto.innerHTML = ''; return; }
    konto.innerHTML = '<div class="ak-konto-name">' + esc(name(S.profil)) +
      '<small>' + (istAdmin() ? 'Admin' : esc(gesamtStand().aktuell === '–' ? 'Partner' : 'Stufe ' + gesamtStand().aktuell)) + '</small></div>' +
      '<a class="ak-avatar" href="#/profil" title="Profil">' + esc(initialen(S.profil)) + '</a>';
    konto.hidden = false;
  }

  function demoLeiste() {
    var el = document.getElementById('ak-demo');
    if (D.modus !== 'demo') { el.hidden = true; return; }
    el.innerHTML = '<strong>Demo-Modus:</strong> Alle Daten bleiben nur in diesem Browser. ' +
      'Zugänge <strong>partner@demo.de</strong> und <strong>admin@demo.de</strong>, Passwort <strong>demo1234</strong>. ' +
      '<button type="button" data-aktion="demo-reset">Beispieldaten zurücksetzen</button>';
    el.hidden = false;
  }

  function setzen(html) {
    if (player) { player.zerstoeren(); player = null; }
    main.innerHTML = '<div class="wrap">' + html + '</div>';
  }

  /* ---------- Bausteine ---------- */
  function balken(p, ok) { return '<div class="ak-balken' + (ok ? ' ok' : '') + '"><i style="width:' + Math.max(0, Math.min(100, p)) + '%"></i></div>'; }

  function lektionEintrag(l, nr, offen) {
    var f = S.meinF[l.id];
    var erledigt = f && f.abgeschlossen_am;
    var sym = !offen ? '<span class="ak-symbol">' + ico('schloss') + '</span>'
      : erledigt ? '<span class="ak-symbol fertig">' + ico('haken') + '</span>'
      : f ? '<span class="ak-symbol laeuft">' + ico('play') + '</span>'
      : '<span class="ak-symbol">' + nr + '</span>';
    var rechts = erledigt ? 'Erledigt' : !hatVideo(l) ? 'Video folgt' : f ? f.prozent + ' %' : '';
    var inhalt = sym + '<div class="txt"><strong>' + esc(l.titel) + '</strong><p>' + esc(l.beschreibung) + '</p>' +
      '<div class="meta">' + (hatVideo(l) ? '<span>Video</span>' : '<span>Video folgt</span>') +
      (l.dauer_min ? '<span>' + l.dauer_min + ' Minuten</span>' : '') +
      (!l.veroeffentlicht ? '<span class="ak-tag warn">Entwurf</span>' : '') + '</div></div>' +
      '<div class="rechts">' + rechts + '</div>';
    return offen ? '<a class="ak-eintrag" href="#/lektion/' + esc(l.id) + '">' + inhalt + '</a>'
                 : '<div class="ak-eintrag" aria-disabled="true">' + inhalt + '</div>';
  }

  function datumKachel(iso) {
    var d = new Date(iso);
    return '<div class="ak-datum" aria-hidden="true"><b>' + d.toLocaleDateString('de-DE', { month: 'short' }).replace('.', '') + '</b>' +
      '<span>' + d.getDate() + '</span><small>' + d.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '') + '</small></div>';
  }

  function terminBlock(b, kurz) {
    var zu = habeZugesagt(b.id);
    var link = sicherUrl(b.meeting_link);
    var anzahl = S.zusagen.filter(function (z) { return z.beitrag_id === b.id; }).length;
    return '<div class="ak-termin">' + datumKachel(b.termin_am) +
      '<div class="txt"><strong>' + (kurz ? '<a href="#/beitrag/' + esc(b.id) + '">' + esc(b.titel) + '</a>' : esc(b.titel)) + '</strong>' +
      '<div class="zeit">' + esc(terminText(b)) + '</div>' +
      (istAdmin() ? '<div class="zeit">' + anzahl + ' Zusage' + (anzahl === 1 ? '' : 'n') + '</div>' : '') +
      '<div class="ak-knoepfe">' +
      (link ? '<a class="btn btn-primary btn-sm" href="' + esc(link) + '" target="_blank" rel="noopener">' + ico('video') + 'Teilnehmen</a>' : '') +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="zusage" data-id="' + esc(b.id) + '" aria-pressed="' + zu + '">' +
      (zu ? ico('haken') + 'Zugesagt' : 'Ich bin dabei') + '</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="ics" data-id="' + esc(b.id) + '">' + ico('kalender') + 'Kalender</button>' +
      '</div></div></div>';
  }

  function beitragKarte(b) {
    var neu = b.erstellt_am > zuletztGesehen();
    var f = S.meinF[b.id];
    if (b.art === 'termin' && b.termin_am) {
      var vorbei = new Date(b.termin_am).getTime() + (b.termin_dauer_min || 60) * 60000 < Date.now();
      return '<div class="ak-beitrag' + (b.angeheftet ? ' angeheftet' : '') + '">' +
        '<div class="ak-beitrag-kopf"><span class="ak-tag termin">Termin</span>' + (vorbei ? '<span class="ak-tag">Vorbei</span>' : '') +
        (neu ? '<span class="ak-tag neu">Neu</span>' : '') + '</div><div class="mt-16">' + terminBlock(b, true) + '</div></div>';
    }
    return '<a class="ak-beitrag' + (b.angeheftet ? ' angeheftet' : '') + '" href="#/beitrag/' + esc(b.id) + '">' +
      '<div class="ak-beitrag-kopf"><span class="ak-tag ' + b.art + '">' + ARTEN[b.art] + '</span>' +
      (b.angeheftet ? '<span>' + ico('pin').replace('<svg', '<svg width="14" height="14"') + '</span>' : '') +
      (neu ? '<span class="ak-tag neu">Neu</span>' : '') +
      (f && f.abgeschlossen_am ? '<span class="ak-tag ok">Gesehen</span>' : '') +
      (!b.veroeffentlicht ? '<span class="ak-tag warn">Entwurf</span>' : '') +
      '<span>' + relativ(b.erstellt_am) + '</span></div>' +
      '<h3>' + esc(b.titel) + '</h3>' +
      (b.text ? '<p>' + esc(b.text.length > 200 ? b.text.slice(0, 200) + '…' : b.text) + '</p>' : '') + '</a>';
  }

  /* =======================================================================
     ANSICHTEN – Anmeldung
     ======================================================================= */
  function feld(id, label, typ, extra) {
    return '<div class="field"><label for="' + id + '">' + label + '</label>' +
      '<input class="input" id="' + id + '" name="' + id + '" type="' + (typ || 'text') + '" ' + (extra || '') + '></div>';
  }
  function pwFeld(id, label, extra) {
    return '<div class="field"><label for="' + id + '">' + label + '</label><div class="ak-pw">' +
      '<input class="input" id="' + id + '" name="' + id + '" type="password" ' + (extra || '') + '>' +
      '<button type="button" data-aktion="pw-zeigen" aria-label="Passwort zeigen" aria-pressed="false">Zeigen</button></div></div>';
  }

  function vAnmelden(hinweis) {
    setzen('<div class="ak-auth"><div class="ak-karte">' +
      '<span class="eyebrow">Partnerbereich</span><h1 class="mt-8">Willkommen in der Solvera Akademie</h1>' +
      '<p class="lead">Melde dich an, um mit deinen Lektionen weiterzumachen.</p>' +
      (hinweis ? '<div class="ak-hinweis mt-16">' + hinweis + '</div>' : '') +
      '<form data-form="anmelden" novalidate>' +
      feld('email', 'E-Mail-Adresse', 'email', 'autocomplete="email" required') +
      pwFeld('passwort', 'Passwort', 'autocomplete="current-password" required') +
      '<div class="form-msg err" role="alert"></div>' +
      '<button class="btn btn-primary btn-full" type="submit">Anmelden</button>' +
      '</form>' +
      (D.modus === 'demo' ? '<div class="ak-schnell"><button class="btn btn-ghost btn-sm" type="button" data-aktion="demo-login" data-wer="partner">Als Partner ansehen</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-aktion="demo-login" data-wer="admin">Als Admin ansehen</button></div>' : '') +
      '<div class="ak-auth-fuss"><a href="#/passwort-vergessen">Passwort vergessen?</a></div>' +
      '</div><p class="ak-auth-fuss">Neu bei Solvera Sales? <a href="#/registrieren">Konto erstellen</a></p></div>');
  }

  function vRegistrieren() {
    setzen('<div class="ak-auth"><div class="ak-karte">' +
      '<span class="eyebrow">Neues Konto</span><h1 class="mt-8">Für die Akademie registrieren</h1>' +
      '<p class="lead">Nach der Registrierung schalten wir dein Konto frei – meist am selben Tag.</p>' +
      '<form data-form="registrieren" novalidate><div class="form-grid">' +
      feld('vorname', 'Vorname', 'text', 'autocomplete="given-name" required') +
      feld('nachname', 'Nachname', 'text', 'autocomplete="family-name" required') +
      '<div class="col-2">' + feld('email', 'E-Mail-Adresse', 'email', 'autocomplete="email" required') + '</div>' +
      feld('telefon', 'Telefon', 'tel', 'autocomplete="tel"') +
      feld('region', 'Stadt / Region', 'text', 'placeholder="z. B. Karlsruhe"') +
      '<div class="col-2">' + pwFeld('passwort', 'Passwort (mind. 8 Zeichen)', 'autocomplete="new-password" minlength="8" required') + '</div>' +
      '<div class="col-2">' + pwFeld('passwort2', 'Passwort wiederholen', 'autocomplete="new-password" required') + '</div>' +
      '</div>' +
      '<label class="consent"><input type="checkbox" name="einwilligung" required><span class="consent-box"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M20 6 9 17l-5-5"/></svg></span>' +
      '<span class="consent-txt">Ich bin einverstanden, dass Solvera Sales meine Angaben und meinen Lernfortschritt (welche Lektionen und Videos ich wann angesehen habe) speichert, um meine Ausbildung zu begleiten. Details in der <a href="datenschutz.html#akademie" target="_blank">Datenschutzerklärung</a>.</span></label>' +
      '<div class="form-msg err" role="alert"></div>' +
      '<button class="btn btn-primary btn-full" type="submit">Konto erstellen</button>' +
      '</form></div><p class="ak-auth-fuss">Schon registriert? <a href="#/anmelden">Anmelden</a></p></div>');
  }

  function vPasswortVergessen() {
    setzen('<div class="ak-auth"><div class="ak-karte">' +
      '<span class="eyebrow">Passwort</span><h1 class="mt-8">Passwort zurücksetzen</h1>' +
      '<p class="lead">Wir schicken dir einen Link, mit dem du ein neues Passwort festlegst.</p>' +
      '<form data-form="vergessen" novalidate>' + feld('email', 'E-Mail-Adresse', 'email', 'autocomplete="email" required') +
      '<div class="form-msg err" role="alert"></div>' +
      '<button class="btn btn-primary btn-full" type="submit">Link anfordern</button></form>' +
      '</div><p class="ak-auth-fuss"><a href="#/anmelden">Zurück zur Anmeldung</a></p></div>');
  }

  function vNeuesPasswort() {
    setzen('<div class="ak-auth"><div class="ak-karte">' +
      '<span class="eyebrow">Passwort</span><h1 class="mt-8">Neues Passwort festlegen</h1>' +
      '<form data-form="neues-passwort" novalidate>' +
      pwFeld('passwort', 'Neues Passwort (mind. 8 Zeichen)', 'autocomplete="new-password" required') +
      pwFeld('passwort2', 'Wiederholen', 'autocomplete="new-password" required') +
      '<div class="form-msg err" role="alert"></div>' +
      '<button class="btn btn-primary btn-full" type="submit">Speichern</button></form></div></div>');
  }

  function vZustand() {
    var wartet = S.profil.status === 'wartend';
    setzen('<div class="ak-zustand"><div class="ico-tile ico-tile-lg">' + ico(wartet ? 'sanduhr' : 'schloss') + '</div>' +
      '<h1>' + (wartet ? 'Fast geschafft, ' + esc(S.profil.vorname) + '!' : 'Konto gesperrt') + '</h1>' +
      '<p>' + (wartet
        ? 'Dein Konto ist angelegt und wird gerade geprüft. Sobald wir dich freigeschaltet haben, stehen dir alle Lektionen, Wochenschulungen und Termine offen. Schau einfach später noch einmal vorbei.'
        : 'Dein Zugang zur Akademie ist derzeit nicht aktiv. Bei Fragen melde dich bitte bei deiner Vertriebsleitung.') + '</p>' +
      '<div class="ak-knoepfe" style="justify-content:center;margin-top:26px">' +
      '<button class="btn btn-primary" type="button" data-aktion="neu-laden">Status prüfen</button>' +
      '<button class="btn btn-ghost" type="button" data-aktion="abmelden">' + ico('raus') + 'Abmelden</button></div></div>');
  }

  /* =======================================================================
     ANSICHTEN – Partner
     ======================================================================= */
  /* ---------- Neue Leads: Geld-Geräusch, Hinweis, Handy-Benachrichtigung ---------- */
  var audio = null;
  function audioBereit() {
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch (e) { audio = null; }
    return audio;
  }
  /* iOS spielt Töne erst nach einer Berührung ab: beim ersten Tippen freischalten */
  ['pointerdown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { if (istAdmin && S.profil && istAdmin()) audioBereit(); }, { once: true, passive: true }); });
  function leadTonAn() { try { return localStorage.getItem('solvera-ak-lead-ton') !== 'aus'; } catch (e) { return true; } }
  /* „Ka-ching“: Schublade (Rauschen) + zwei helle Glockentöne, selbst erzeugt */
  function kaching() {
    var a = audioBereit(); if (!a) return;
    var t = a.currentTime + 0.02, aus = a.createGain(); aus.gain.value = 0.55; aus.connect(a.destination);
    var n = a.createBuffer(1, a.sampleRate * 0.12, a.sampleRate), d = n.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    var r = a.createBufferSource(); r.buffer = n; var f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2500; f.Q.value = 0.8;
    r.connect(f); f.connect(aus); r.start(t);
    [[1568, 0.10], [2093, 0.10], [2637, 0.22], [3136, 0.22]].forEach(function (x, k) {
      var o = a.createOscillator(), g = a.createGain(), s0 = t + 0.08 + (k > 1 ? 0.12 : 0);
      o.type = 'sine'; o.frequency.value = x[0]; g.gain.setValueAtTime(0.0001, s0);
      g.gain.exponentialRampToValueAtTime(x[1] * 2.2, s0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, s0 + 0.9);
      o.connect(g); g.connect(aus); o.start(s0); o.stop(s0 + 1);
    });
  }
  var leadSeit = new Date().toISOString();
  async function leadsAbfragen() {
    if (!S.profil || !istAdmin()) return;
    try {
      var neu = await D.leadMeldungen(leadSeit) || [];
      if (!neu.length) return;
      leadSeit = neu[neu.length - 1].erstellt_am;
      if (leadTonAn()) kaching();
      leadHinweis(neu);
      jvLeadsMelden(neu);
    } catch (e) { /* still weiter */ }
  }
  function leadHinweis(neu) {
    var el = document.getElementById('ak-lead-hinweis');
    if (!el) { el = document.createElement('div'); el.id = 'ak-lead-hinweis'; el.className = 'ak-lead-hinweis'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.innerHTML = '<span class="muenze" aria-hidden="true">€</span><div><strong>' + (neu.length === 1 ? 'Neuer Lead!' : neu.length + ' neue Leads!') + '</strong>' +
      neu.slice(-3).map(function (m) { return '<p>' + esc(m.text) + '</p>'; }).join('') + '</div>';
    el.classList.remove('zeigen'); void el.offsetWidth; el.classList.add('zeigen');
    clearTimeout(leadHinweis.t); leadHinweis.t = setTimeout(function () { el.classList.remove('zeigen'); }, 8000);
  }

  function pushMoeglich() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!CFG.pushSchluessel; }
  function schluesselBytes(b64) {
    var p = '='.repeat((4 - b64.length % 4) % 4), r = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/'));
    var u = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) u[i] = r.charCodeAt(i); return u;
  }
  async function pushAbo() {
    if (!pushMoeglich()) return null;
    var reg = await navigator.serviceWorker.getRegistration('./akademie'); if (!reg) return null;
    return reg.pushManager.getSubscription();
  }
  var PUSH = { abo: null, geprueft: false };
  function pushPruefen() { if (PUSH.geprueft) return; PUSH.geprueft = true; pushAbo().then(function (a) { PUSH.abo = a; if ((pfad()[0] || '') === 'profil' || (pfad()[0] || '') === '') zeigen(); }).catch(function () {}); }
  function pushBereich() {
    pushPruefen();
    var push;
    if (!pushMoeglich()) push = '<p class="small muted">Dieses Gerät/dieser Browser unterstützt keine Benachrichtigungen.</p>';
    else if (istIos() && !alsAppGeoeffnet()) push = '<p class="small">Auf dem iPhone kommen Benachrichtigungen nur in der <b>installierten App</b>: erst „Zum Home-Bildschirm“ (siehe oben), dann in der App hier aktivieren.</p>';
    else if (PUSH.abo) push = '<p class="small"><span class="ak-tag ok">aktiv auf diesem Gerät</span></p><div class="ak-knoepfe">' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="' + (istAdmin() ? 'push-test' : 'push-test-lokal') + '">Test-Benachrichtigung</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="push-aus">Ausschalten</button></div>';
    else if (window.Notification && Notification.permission === 'denied') push = '<p class="small">Benachrichtigungen sind für die Akademie blockiert. In den Einstellungen des Handys (Mitteilungen → Akademie) erlauben.</p>';
    else push = '<div class="ak-knoepfe"><button class="btn btn-primary btn-sm" type="button" data-aktion="push-an">' + ico('glocke') + 'Benachrichtigungen aktivieren</button></div>';
    return push;
  }
  function partnerPushKarte(ort) {
    if (istAdmin()) return '';
    if (ort === 'start') { pushPruefen(); if (!pushMoeglich() || !alsAppGeoeffnet() || PUSH.abo || !PUSH.geprueft || (window.Notification && Notification.permission === 'denied')) return ''; }
    return '<section class="ak-karte' + (ort === 'start' ? ' ak-app' : '') + '"><h2>Benachrichtigungen</h2><p class="small mt-8">Bekomme eine Nachricht aufs Handy – zum Beispiel, wenn du in einer Woche über 2.000 € verdienst, bei neuen Schulungen und Mitteilungen.</p>' +
      pushBereich() + (D.modus === 'demo' && ort !== 'start' ? '<div class="ak-knoepfe"><button class="btn btn-ghost btn-sm" type="button" data-aktion="demo-erfolg">Wochen-Erfolg simulieren</button></div>' : '') + '</section>';
  }
  function leadKarte() {
    if (!istAdmin()) return '';
    var push = pushBereich();
    return '<section class="ak-karte"><h2>Glückwunsch bei jedem Lead</h2><p class="small mt-8">Schreibt jemand einen Lead, kommt innerhalb einer Minute eine Nachricht mit Namen: „Glückwunsch! … hat noch einen Lead geschrieben“.</p>' +
      '<h3 class="ak-klein-titel">In der Akademie</h3><label class="ak-schalter"><input type="checkbox" data-lead-ton' + (leadTonAn() ? ' checked' : '') + '> Geld-Geräusch abspielen</label>' +
      '<div class="ak-knoepfe"><button class="btn btn-ghost btn-sm" type="button" data-aktion="ton-test">Ton testen</button>' +
      (D.modus === 'demo' ? '<button class="btn btn-ghost btn-sm" type="button" data-aktion="demo-lead">Lead simulieren</button>' : '') + '</div>' +
      '<h3 class="ak-klein-titel">Aufs Handy (auch wenn die App zu ist)</h3>' + push +
      '<p class="tiny mt-8">Auf dem Sperrbildschirm erklingt der normale Mitteilungston des Handys – eigene Töne lassen Apple und Android dort nicht zu.</p></section>';
  }

  /* ---------- Erfolg: Wochenverdienst feiern ---------- */
  var feierOffen = false;
  function euro(n) { return Number(n).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' }); }
  function fanfare() {
    var a = audioBereit(); if (!a) return;
    kaching();
    var t = a.currentTime + 0.45;
    [[523.25, 0], [659.25, 0.12], [783.99, 0.24], [1046.5, 0.38]].forEach(function (x) {
      ['triangle', 'sine'].forEach(function (typ, j) {
        var o = a.createOscillator(), g = a.createGain(); o.type = typ; o.frequency.value = x[0] * (j ? 2 : 1);
        var s0 = t + x[1], lang = x[1] > 0.3 ? 1.1 : 0.32;
        g.gain.setValueAtTime(0.0001, s0); g.gain.exponentialRampToValueAtTime(j ? 0.05 : 0.16, s0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s0 + lang);
        o.connect(g); g.connect(a.destination); o.start(s0); o.stop(s0 + lang + 0.05);
      });
    });
  }
  function konfetti(rahmen) {
    var c = document.createElement('canvas'); c.className = 'ak-konfetti'; rahmen.appendChild(c);
    var w = c.width = window.innerWidth * (window.devicePixelRatio || 1), h = c.height = window.innerHeight * (window.devicePixelRatio || 1);
    var x = c.getContext('2d'), farben = ['#e8c877', '#c99a2e', '#fff1b8', '#ffffff', '#b8862b', '#f4d98b'];
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var teile = []; for (var i = 0; i < 160; i++) teile.push({ x: w / 2 + (Math.random() - .5) * w * .3, y: h * .45, vx: (Math.random() - .5) * w * .018, vy: -Math.random() * h * .022 - h * .006,
      r: (Math.random() * 6 + 4) * (window.devicePixelRatio || 1), f: farben[i % farben.length], d: Math.random() * 6, m: Math.random() < .25 });
    var start = performance.now();
    (function schritt(jetzt) {
      var t = (jetzt - start) / 1000; x.clearRect(0, 0, w, h);
      teile.forEach(function (p) {
        p.vy += h * .0006; p.vx *= .992; p.x += p.vx; p.y += p.vy; p.d += .12;
        x.save(); x.translate(p.x, p.y); x.rotate(p.d); x.fillStyle = p.f;
        if (p.m) { x.beginPath(); x.arc(0, 0, p.r * .8, 0, 6.3); x.fill(); x.fillStyle = 'rgba(120,80,0,.35)'; x.fillRect(-p.r * .15, -p.r * .5, p.r * .3, p.r); }
        else x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2 * Math.abs(Math.cos(p.d)) + 1);
        x.restore();
      });
      if (t < 5 && document.body.contains(c)) requestAnimationFrame(schritt);
    })(start);
  }
  function erfolgZeigen(e) {
    if (feierOffen || !e) return;
    feierOffen = true;
    var vorname = S.profil.vorname || name(S.profil);
    var dt = e.details || {}, nl = Number(dt.netto_lead) || 70, nt = Number(dt.netto_team) || 0;
    var h = document.createElement('div'); h.className = 'ak-feier'; h.setAttribute('role', 'dialog'); h.setAttribute('aria-modal', 'true'); h.setAttribute('aria-label', 'Glückwunsch');
    h.innerHTML = '<div class="ak-feier-karte"><div class="ak-feier-pokal" aria-hidden="true">' + ico('pokal') + '</div>' +
      '<span class="ak-feier-eyebrow">' + (e.stufe > 2000 ? 'Unaufhaltsam' : 'Starke Woche') + '</span>' +
      '<h2>Hey ' + esc(vorname) + ', Glückwunsch!</h2><p>Du hast diese Woche schon</p>' +
      '<div class="ak-feier-betrag" data-ziel="' + Number(e.betrag) + '">' + euro(0) + '</div><p>verdient.</p>' +
      '<div class="ak-feier-details"><span><b>' + e.leads + '</b> ' + (dt.team_leads ? 'eigene Leads' : 'qualifizierte Leads') + '</span><span>× ' + euro(nl * 1.19) + ' brutto</span>' +
      (dt.team_leads ? '<span><b>' + dt.team_leads + '</b> Team-Leads</span><span>× ' + euro(nt * 1.19) + ' brutto</span>' : '') + '</div>' +
      '<button class="btn ak-feier-knopf" type="button">Weiter so 🔥</button><small>' + nl + ' € netto je qualifiziertem Lead' + (dt.team_leads ? ' + ' + nt + ' € je Team-Lead' : '') + ' zuzüglich 19 % Mehrwertsteuer, Woche ab Montag</small></div>';
    document.body.appendChild(h);
    konfetti(h); fanfare();
    var el = h.querySelector('.ak-feier-betrag'), ziel = Number(e.betrag), t0 = performance.now();
    (function zaehlen(t) { var f = Math.min(1, (t - t0) / 1600), w = 1 - Math.pow(1 - f, 3); el.textContent = euro(ziel * w); if (f < 1) requestAnimationFrame(zaehlen); })(t0);
    var zu = function () {
      h.classList.add('weg'); setTimeout(function () { h.remove(); }, 300); feierOffen = false;
      e.gesehen_am = new Date().toISOString(); D.erfolgGesehen(e.id).catch(function () {});
      setTimeout(erfolgPruefenAnzeigen, 600);
    };
    h.querySelector('button').addEventListener('click', zu);
    h.querySelector('button').focus();
  }
  function erfolgPruefenAnzeigen() {
    if (!S.profil || istAdmin() || popupOffen) return;
    var offen = (S.erfolge || []).filter(function (e) { return e.nutzer_id === S.profil.id && !e.gesehen_am; })
      .sort(function (a, b) { return b.betrag - a.betrag; });
    if (offen.length) {
      // nur den höchsten zeigen, die übrigen still als gesehen markieren
      offen.slice(1).forEach(function (e) { e.gesehen_am = new Date().toISOString(); D.erfolgGesehen(e.id).catch(function () {}); });
      erfolgZeigen(offen[0]);
    }
  }
  async function erfolgeAbfragen() {
    if (!S.profil || istAdmin()) return;
    try { S.erfolge = await D.erfolge() || []; erfolgPruefenAnzeigen(); } catch (e) { /* still */ }
  }

  /* ---------- Als App installieren ---------- */
  var installAufforderung = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installAufforderung = e; });
  window.addEventListener('appinstalled', function () { installAufforderung = null; toast('Die Akademie ist jetzt als App installiert.'); });
  function alsAppGeoeffnet() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; }
  function istIos() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && 'ontouchend' in document); }
  function appHinweisWeg() { try { return localStorage.getItem('solvera-ak-app-hinweis') === 'weg'; } catch (e) { return false; } }
  /* ort: 'start' (ausblendbarer Hinweis) oder 'profil' (immer) */
  function appKarte(ort) {
    if (alsAppGeoeffnet() || (ort === 'start' && appHinweisWeg())) return '';
    var anleitung = istIos()
      ? '<ol class="ak-app-schritte"><li>Unten in Safari auf <b>Teilen</b> tippen (Quadrat mit Pfeil nach oben)</li><li><b>„Zum Home-Bildschirm“</b> wählen</li><li>Oben rechts <b>„Hinzufügen“</b> tippen</li></ol>'
      : installAufforderung ? '<button class="btn btn-primary btn-sm" type="button" data-aktion="app-installieren">' + ico('plus') + 'App installieren</button>'
      : '<ol class="ak-app-schritte"><li>Im Browser-Menü (⋮ oben rechts) <b>„App installieren“</b> oder <b>„Zum Startbildschirm hinzufügen“</b> wählen</li><li>Bestätigen – fertig</li></ol>';
    return '<section class="ak-karte ak-app"><img src="assets/img/akademie-app-192.png" alt="" width="56" height="56"><div class="txt">' +
      '<h2>Akademie als App</h2><p>Mit eigenem Symbol auf dem Home-Bildschirm, startet im Vollbild – ohne App Store.' +
      (istIos() ? ' In der App einmal neu anmelden.' : '') + '</p>' + anleitung + '</div>' +
      (ort === 'start' ? '<button class="ak-app-zu" type="button" data-aktion="app-hinweis-weg" aria-label="Hinweis ausblenden">×</button>' : '') + '</section>';
  }

  /* ---------- Provisionsabrechnungen ---------- */
  function abrMonat(z) {
    if (!/^\d{4}-\d{2}$/.test(z || '')) return z || '';
    return new Date(z + '-15T12:00:00').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  }
  function abrTitel(a) { return a.titel || (a.zeitraum ? 'Provision ' + abrMonat(a.zeitraum) : a.datei_name); }
  function abrEuro(b) { return b == null || b === '' ? '' : Number(b).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' }); }
  function abrGroesse(n) { return !n ? '' : n > 1048576 ? (n / 1048576).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function abrFehlt() {
    setzen('<div class="ak-kopf"><div><span class="eyebrow">Abrechnungen</span><h1>Provisionsabrechnungen</h1></div></div>' +
      '<div class="ak-hinweis">' + (istAdmin() ? 'Die Datenbank-Erweiterung <code>supabase/erweiterung-abrechnungen.sql</code> ist noch nicht eingespielt. Einmal im SQL Editor ausführen, dann funktioniert dieser Bereich.' : 'Dieser Bereich wird gerade eingerichtet.') + '</div>');
  }
  function abrKnoepfe(a) {
    return '<button class="btn btn-ghost btn-sm" type="button" data-aktion="abr-oeffnen" data-id="' + esc(a.id) + '">' + ico('text') + 'Öffnen</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="abr-laden" data-id="' + esc(a.id) + '">' + ico('laden') + 'Herunterladen</button>';
  }

  function vAbrechnungen() {
    if (S.abrFehlt) return abrFehlt();
    var l = S.abrechnungen || [];
    setzen('<div class="ak-kopf"><div><span class="eyebrow">Deine Unterlagen</span><h1>Provisionsabrechnungen</h1>' +
      '<p>Hier findest du alle deine Abrechnungen. Nur du und die Vertriebsleitung können sie sehen.</p></div></div>' +
      (l.length ? '<div class="ak-abr-liste">' + l.map(function (a) {
        return '<article class="ak-karte ak-abr' + (a.gesehen_am ? '' : ' neu') + '"><span class="ak-symbol gold">' + ico('text') + '</span>' +
          '<div class="txt"><h2>' + esc(abrTitel(a)) + (a.gesehen_am ? '' : ' <span class="ak-tag woche">neu</span>') + '</h2>' +
          '<p class="meta">' + [a.zeitraum ? abrMonat(a.zeitraum) : '', 'bereitgestellt am ' + datum(a.erstellt_am), abrGroesse(a.groesse)].filter(Boolean).join(' · ') + '</p>' +
          (a.notiz ? '<p class="ak-abr-notiz">' + esc(a.notiz) + '</p>' : '') + '</div>' +
          (a.betrag != null ? '<div class="ak-abr-betrag">' + abrEuro(a.betrag) + '</div>' : '') +
          '<div class="ak-knoepfe">' + abrKnoepfe(a) + '</div></article>';
      }).join('') + '</div>' : '<p class="ak-leer">Noch keine Abrechnungen vorhanden. Sobald eine bereitsteht, siehst du sie hier.</p>'));
  }

  var ABR = { filter: '' };
  function vAbrechnungenAdmin() {
    if (S.abrFehlt) return abrFehlt();
    var partner = S.profile.filter(function (p) { return p.rolle !== 'admin' && p.status === 'aktiv'; })
      .sort(function (a, b) { return name(a).localeCompare(name(b)); });
    var nameVon = function (id) { var p = S.profile.filter(function (x) { return x.id === id; })[0]; return p ? name(p) : 'Unbekannt'; };
    var vormonat = (function () { var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); })();
    var liste = (S.abrechnungen || []).filter(function (a) { return !ABR.filter || a.nutzer_id === ABR.filter; });
    var offen = (S.abrechnungen || []).filter(function (a) { return !a.gesehen_am; }).length;

    setzen('<div class="ak-kopf"><div><span class="eyebrow">Admin</span><h1>Provisionsabrechnungen</h1>' +
      '<p>Abrechnung hochladen – der Partner sieht sie sofort in seiner Akademie unter „Abrechnungen“, kein E-Mail-Versand nötig. Sie sehen, wer sie schon geöffnet hat.</p></div></div>' +
      '<div class="ak-raster"><section class="ak-karte"><h2>Neue Abrechnung</h2>' +
      '<form class="ak-formular mt-16" data-form="abrechnung" novalidate>' +
      '<div class="field"><label for="abr-partner">Partner</label><select class="select" id="abr-partner" name="nutzer_id" required><option value="">Bitte wählen …</option>' +
      partner.map(function (p) { return '<option value="' + esc(p.id) + '"' + (ABR.filter === p.id ? ' selected' : '') + '>' + esc(name(p)) + '</option>'; }).join('') + '</select></div>' +
      '<div class="ak-zwei">' + feld('zeitraum', 'Monat', 'month', 'value="' + vormonat + '"') + feld('betrag', 'Betrag in € (optional)', 'text', 'inputmode="decimal" placeholder="z. B. 2.450,00"') + '</div>' +
      feld('titel', 'Titel (optional)', 'text', 'placeholder="Standard: Provision ' + esc(abrMonat(vormonat)) + '"') +
      '<div class="field"><label for="abr-notiz">Notiz für den Partner (optional)</label><textarea class="textarea" id="abr-notiz" name="notiz" rows="2"></textarea></div>' +
      '<div class="field"><label for="abr-datei">Datei (PDF, Bild oder Excel, max. 25 MB)</label><input class="input" id="abr-datei" name="datei" type="file" accept="application/pdf,image/*,.xlsx,.xls" required></div>' +
      '<div class="form-msg err" role="alert"></div><div><button class="btn btn-primary" type="submit">' + ico('plus') + 'Hochladen und bereitstellen</button></div></form></section>' +

      '<section class="ak-karte"><div class="ak-karte-kopf"><h2>Bereitgestellt</h2>' +
      '<select class="select ak-abr-filter" data-abr-filter aria-label="Partner filtern"><option value="">Alle Partner</option>' +
      partner.map(function (p) { return '<option value="' + esc(p.id) + '"' + (ABR.filter === p.id ? ' selected' : '') + '>' + esc(name(p)) + '</option>'; }).join('') + '</select></div>' +
      '<p class="tiny">' + (S.abrechnungen || []).length + ' Abrechnungen · ' + offen + ' noch nicht geöffnet</p>' +
      (liste.length ? '<ul class="ak-abr-admin">' + liste.map(function (a) {
        return '<li><div><strong>' + esc(nameVon(a.nutzer_id)) + '</strong> · ' + esc(abrTitel(a)) + (a.betrag != null ? ' · ' + abrEuro(a.betrag) : '') +
          '<small>' + esc(a.datei_name) + ' · hochgeladen ' + datum(a.erstellt_am, true) + '</small></div>' +
          '<span class="ak-tag ' + (a.gesehen_am ? 'ok' : '') + '">' + (a.gesehen_am ? 'geöffnet ' + relativ(a.gesehen_am) : 'noch nicht geöffnet') + '</span>' +
          '<div class="ak-knoepfe"><button class="btn btn-ghost btn-sm" type="button" data-aktion="abr-oeffnen" data-id="' + esc(a.id) + '">Öffnen</button>' +
          '<button class="btn btn-ghost btn-sm ak-gefahr" type="button" data-aktion="abr-loeschen" data-id="' + esc(a.id) + '">Löschen</button></div></li>';
      }).join('') + '</ul>' : '<p class="ak-leer mt-16">Noch keine Abrechnungen hochgeladen.</p>') + '</section></div>');
  }
  function abrSuchen(id) { return (S.abrechnungen || []).filter(function (a) { return String(a.id) === String(id); })[0]; }
  async function abrAufrufen(id, herunterladen) {
    var a = abrSuchen(id); if (!a) return;
    // Fenster sofort öffnen (sonst blockiert Safari das Popup nach dem Warten)
    var w = herunterladen ? null : window.open('about:blank', '_blank');
    try {
      var url = await D.abrechnungAdresse(a, herunterladen);
      if (w) w.location.href = url; else location.href = url;
      if (!istAdmin() && !a.gesehen_am) {
        a.gesehen_am = new Date().toISOString();
        D.abrechnungGesehen(a.id).catch(function () {});
        navZeichnen(); if ((pfad()[0] || '') === 'abrechnungen') { var y = window.scrollY; vAbrechnungen(); window.scrollTo(0, y); }
      }
    } catch (err) { if (w) w.close(); fehlerZeigen(err); }
  }

  /* ---------- Jarvis: Sprachassistent auf der Startseite der Vertriebsleitung ---------- */
  var J = {
    zustand: 'bereit', verlauf: [], briefings: null, verkauf: null, punkte: null, ki: null,
    dauerhaft: false, tv: false, wach: null, erk: null, erkLaeuft: false, wartetBis: 0,
    pegel: 0, ziel: 0, raf: null, blinzeln: 0, stimmen: [], poll: null, geladenAm: 0,
    untertitel: '', ich: '', tts: null, quellen: [], sprichNr: 0
  };
  var JV_SPEICHER = 'solvera-jarvis';
  function jvEinst() { try { return JSON.parse(localStorage.getItem(JV_SPEICHER) || '{}'); } catch (e) { return {}; } }
  function jvEinstSetzen(k, v) { try { var e = jvEinst(); e[k] = v; localStorage.setItem(JV_SPEICHER, JSON.stringify(e)); } catch (e2) { /* egal */ } }
  function jvAktiv() { return !!document.getElementById('jv'); }
  function jvErkennungDa() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }

  function vJarvis() {
    var v = jvEinst();
    var stimmen = jvStimmenListe();
    setzen('<section class="jv" id="jv" data-zustand="' + J.zustand + '">' +
      '<div class="jv-oben"><div class="jv-zeit"><strong id="jv-uhr"></strong><span id="jv-datum"></span></div>' +
      '<div class="jv-status"><i></i><span id="jv-status-text"></span></div>' +
      '<button class="jv-tv-aus" type="button" data-aktion="jv-tv" aria-label="TV-Modus beenden">✕</button></div>' +
      '<div class="jv-mitte"><canvas id="jv-gesicht" class="jv-gesicht" width="480" height="560" aria-hidden="true"></canvas>' +
      '<p class="jv-untertitel" id="jv-untertitel" aria-live="polite"></p><p class="jv-ich" id="jv-ich"></p></div>' +
      '<div class="jv-steuer">' +
      '<button class="jv-mikro" type="button" data-aktion="jv-mikro" aria-label="Mit Alissa sprechen">' + ico('mikro') + '</button>' +
      '<form class="jv-eingabe" data-form="jarvis" autocomplete="off"><input class="input" name="frage" placeholder="Oder hier tippen … z. B. „Was steht morgen an?“" aria-label="Frage an Alissa"><button class="btn btn-ghost btn-sm" type="submit">Fragen</button></form>' +
      '<div class="jv-knoepfe">' +
      '<button class="jv-knopf' + (J.dauerhaft ? ' an' : '') + '" type="button" data-aktion="jv-dauerhaft">' + ico('ohr') + '<span>Immer zuhören <small>„Alissa, …“</small></span></button>' +
      '<button class="jv-knopf" type="button" data-aktion="jv-briefing">' + ico('jarvis') + '<span>Briefing</span></button>' +
      '<button class="jv-knopf" type="button" data-aktion="jv-tv">' + ico('vollbild') + '<span>TV-Modus</span></button>' +
      '</div></div>' +
      '<div id="jv-mail"></div><div id="jv-termin"></div>' +
      '<div class="jv-karten" id="jv-karten"></div>' +
      '<details class="jv-einst"><summary>Einstellungen</summary><div class="jv-einst-inhalt">' +
      '<label>Stimme <select class="select" data-jv-stimme>' + (stimmen.length ? stimmen.map(function (s) {
        return '<option value="' + esc(s.name) + '"' + (v.stimme === s.name ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') : '<option>Standard</option>') + '</select></label>' +
      '<label class="jv-check"><input type="checkbox" data-jv-leads' + (v.leadsSagen === false ? '' : ' checked') + '> Neue Leads ansagen</label>' +
      '<label class="jv-check"><input type="checkbox" data-jv-unterbrechen' + (v.unterbrechen === false ? '' : ' checked') + '> Unterbrechen mit „Alissa“, während sie spricht</label>' +
      '<label class="jv-check"><input type="checkbox" data-jv-auto' + (v.autoBriefing === false ? '' : ' checked') + '> Morgens und abends automatisch vorlesen (TV-Modus)</label>' +
      '<p class="tiny">Tipp fürs iPad am Fernseher: Einstellungen → Anzeige &amp; Helligkeit → Automatische Sperre „Nie“, Gerät ans Ladekabel. ' +
      (jvErkennungDa() ? '' : '<strong>Dieser Browser unterstützt keine Spracheingabe – bitte Safari oder Chrome verwenden.</strong> ') +
      'Sprache wird vom Browser bzw. Apple/Google erkannt; Alissa hört nur zu, solange „Immer zuhören“ an ist oder Sie das Mikrofon antippen.</p></div></details>' +
      '</section>');
    document.body.classList.toggle('jv-tv', J.tv);
    jvUhr(); jvStatus(); jvUntertitel(J.untertitel || jvBegruessung(), true); jvIch(J.ich);
    jvKarten(); jvMailZeigen(); jvTerminZeigen(); jvLaden(false); jvZeichnenStarten();
    if (J.gesicht === undefined) {
      J.gesicht = null;
      D.einstellung('jarvis_gesicht').then(function (w) {
        if (!w || !w.b) return;
        var roh = atob(w.b), b = new Float32Array(roh.length);
        for (var i = 0; i < roh.length; i++) b[i] = roh.charCodeAt(i) / 255;
        J.gesicht = { c: w.c, r: w.r, b: b, m: w.m };
        if (jvAktiv()) jvZeichnenStarten();
      }).catch(function () { /* dann das gezeichnete Gesicht */ });
    }
    if (!J.poll) J.poll = setInterval(function () { if (jvAktiv()) { jvUhr(); if (Date.now() - J.geladenAm > 5 * 60000) jvLaden(true); } }, 15000);
  }
  function jvBegruessung() {
    var h = new Date().getHours();
    return (h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend') + ', ' + (S.profil.vorname || 'Sami') + '. Wie kann ich helfen?';
  }
  function jvUhr() {
    var u = document.getElementById('jv-uhr'); if (!u) return;
    var d = new Date();
    u.textContent = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    document.getElementById('jv-datum').textContent = d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  function jvZustand(z) {
    J.zustand = z; var el = document.getElementById('jv'); if (el) el.setAttribute('data-zustand', z); jvStatus();
    if ((z === 'spricht' || z === 'denkt') && jvUnterbrechenErlaubt() && !J.erkLaeuft) setTimeout(function () { jvErkennungStart(false, true); }, 0);
  }
  function jvUnterbrechenErlaubt() { return J.dauerhaft && jvEinst().unterbrechen !== false && jvErkennungDa() && jvAktiv(); }
  // Alissa stoppt sofort (Ton, Browser-Stimme, laufende Anfrage) und hört zu
  function jvUnterbrechen() {
    J.sprichNr = (J.sprichNr || 0) + 1; J.frageNr = (J.frageNr || 0) + 1;
    jvStopAudio(); clearInterval(J.weiter);
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    J.ziel = 0; jvZustand('hoert');
  }
  function jvStatus() {
    var t = document.getElementById('jv-status-text'); if (!t) return;
    t.textContent = { bereit: J.dauerhaft ? 'Hört auf „Alissa“' : 'Bereit', hoert: 'Hört zu …', denkt: 'Denkt nach …', spricht: 'Spricht' }[J.zustand] || '';
    var k = document.querySelector('[data-aktion="jv-dauerhaft"]'); if (k) k.classList.toggle('an', J.dauerhaft);
  }
  function jvUntertitel(t, still) { J.untertitel = t; var el = document.getElementById('jv-untertitel'); if (el) { el.textContent = t; if (!still) { el.classList.remove('neu'); void el.offsetWidth; el.classList.add('neu'); } } }
  function jvIch(t) { J.ich = t; var el = document.getElementById('jv-ich'); if (el) el.textContent = t ? '„' + t + '“' : ''; }

  /* --- Daten --- */
  async function jvLaden(still) {
    J.geladenAm = Date.now();
    var heute = new Date(heuteIso() + 'T00:00:00');
    var auf = [
      D.jarvisBriefings().then(function (r) { J.briefings = r || []; }).catch(function () { if (J.briefings === null) J.briefings = []; }),
      D.socialPosts().then(function (r) { J.social = r || []; }).catch(function () { if (!J.social) J.social = []; }),
      D.crmAufrufen('uebertragen').then(function (r) { J.verkauf = r && r.termine ? r.termine : []; }).catch(function () { if (J.verkauf === null) J.verkauf = []; }),
      D.routenPunkte(heute.toISOString(), new Date(heute.getTime() + 86400000).toISOString()).then(function (r) { J.punkte = r || []; }).catch(function () { if (J.punkte === null) J.punkte = []; })
    ];
    if (!S.crmZahlen.length && !S.crmFehlt) auf.push(D.crmZahlen().then(function (r) { S.crmZahlen = r || []; }).catch(function () {}));
    await Promise.all(auf);
    jvKarten();
    if (still) jvAutoBriefing();
  }
  function jvTag(n) { return tagPlus(heuteIso(), n); }
  function jvTermine(tag) {
    // jüngstes Briefing, das Termine für diesen Tag enthält (morgens: heute+morgen, abends: morgen+übermorgen)
    // jüngstes Briefing, dessen Kalenderzeitraum diesen Tag abdeckt (neu: 7 Tage, ältere Briefings: 1–2 Tage)
    var mit = (J.briefings || []).filter(function (x) { return x.daten && Array.isArray(x.daten.termine) && jvAbdeckung(x) >= tag; });
    if (!mit.length) return null;
    var b = mit[0];
    return b.daten.termine.filter(function (t) { return t.tag === tag; }).sort(function (a, c) { return String(a.von).localeCompare(String(c.von)); });
  }
  function jvAbdeckung(b) {
    var bis = b.daten && b.daten.bis; if (/^\d{4}-\d{2}-\d{2}$/.test(bis || '')) return bis;
    var d = new Date(b.erstellt_am).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    return tagPlus(d, b.art === 'abend' ? 2 : 1);
  }
  function jvMails() { var b = (J.briefings || []).filter(function (x) { return x.daten && x.daten.mails; })[0]; return b ? { b: b, m: b.daten.mails } : null; }
  function jvLeads() {
    var heute = heuteIso(), d = new Date(heute + 'T12:00:00'), mo = tagPlus(heute, -((d.getDay() + 6) % 7));
    var partner = {}; S.profile.forEach(function (p) { partner[p.id] = p; });
    var tag = {}, woche = {}, tagSumme = 0, wocheQ = 0;
    S.crmZahlen.forEach(function (c) {
      var n = name(partner[c.nutzer_id]) || '?';
      if (c.datum === heute) { tag[n] = (tag[n] || 0) + c.leads; tagSumme += c.leads; }
      if (c.datum >= mo && c.datum <= heute) { var q = crmTag(c).quali; woche[n] = (woche[n] || 0) + q; wocheQ += q; }
    });
    return { tag: tag, tagSumme: tagSumme, woche: woche, wocheQ: wocheQ, stand: S.crmZahlen.reduce(function (m, c) { return c.aktualisiert_am > m ? c.aktualisiert_am : m; }, '') };
  }
  function jvTeam() {
    var t = {};
    (J.punkte || []).forEach(function (x) {
      var k = x.nutzer_id || x.crm_name; var z = t[k] = t[k] || { name: rtName(x), haeuser: 0, letzte: x.zeit };
      z.haeuser++; if (x.zeit > z.letzte) z.letzte = x.zeit;
    });
    return Object.keys(t).map(function (k) { var z = t[k]; z.minuten = Math.round((Date.now() - new Date(z.letzte).getTime()) / 60000); return z; });
  }
  function jvSocial() {
    var posts = J.social || [], heute = heuteIso(), vor7 = tagPlus(heute, -6);
    var tagVon = function (x) { return x.veroeffentlicht_am ? new Date(x.veroeffentlicht_am).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }) : ''; };
    var r = { stand: posts.reduce(function (m, x) { return x.aktualisiert_am > m ? x.aktualisiert_am : m; }, ''), plattformen: {} };
    ['instagram', 'tiktok'].forEach(function (pf) {
      var l = posts.filter(function (x) { return x.plattform === pf; });
      var w = l.filter(function (x) { return tagVon(x) >= vor7; });
      var tage = {}; w.forEach(function (x) { tage[tagVon(x)] = 1; });
      var best = w.slice().sort(function (a, c) { return (c.aufrufe || 0) - (a.aufrufe || 0); })[0] || null;
      r.plattformen[pf] = {
        heute: l.some(function (x) { return tagVon(x) === heute; }), letzter: l[0] || null,
        woche: w.length, wocheTage: Object.keys(tage).length, aufrufe: w.reduce(function (a, x) { return a + (x.aufrufe || 0); }, 0),
        follower: w.reduce(function (a, x) { return a + (x.neue_follower || 0); }, 0), best: best
      };
    });
    return r;
  }
  function jvPfName(pf) { return pf === 'tiktok' ? 'TikTok' : 'Instagram'; }
  function jvKontext() {
    var m = jvMails(), so = jvSocial();
    return {
      termine_heute: jvTermine(jvTag(0)), termine_morgen: jvTermine(jvTag(1)),
      emails: m ? { stand: m.b.erstellt_am, zusammenfassung: m.b.text, wichtig: m.m.wichtig || [], info: m.m.info || [], werbung: m.m.werbung || 0 } : null,
      leads: jvLeads(), team_heute: jvTeam(),
      team_zahlen: (function () {
        var h = heuteIso(), d = new Date(h + 'T12:00:00'), zs = { heute: { von: h, bis: h }, woche: { von: tagPlus(h, -((d.getDay() + 6) % 7)), bis: h }, monat: { von: h.slice(0, 8) + '01', bis: h } };
        return jvPartner().map(function (p) {
          var o = { name: name(p), region: p.region || '' };
          Object.keys(zs).forEach(function (k) { var w = jvWerte(p, zs[k]); o[k] = { leads: w.c.leads, qualifiziert: w.c.quali, nicht_qualifiziert: w.c.nicht, offen: w.c.offen, stornoquote: Math.round(w.c.quote), tueren: w.t.tueren, nicht_angetroffen: w.t.werte.niemand_erreicht || 0, arbeitstage: w.c.tage }; o.letzter_lead = w.letzter; });
          return o;
        });
      })(),
      social: { stand: so.stand, plattformen: so.plattformen, letzte_posts: (J.social || []).slice(0, 14).map(function (x) {
        return { plattform: x.plattform, am: x.veroeffentlicht_am, typ: x.typ, text: String(x.text || '').slice(0, 120), aufrufe: x.aufrufe, reichweite: x.reichweite, likes: x.likes, kommentare: x.kommentare, shares: x.shares, gespeichert: x.gespeichert, schnitt_s: x.schnitt_s, dauer_s: x.dauer_s, voll_rate: x.voll_rate, skip_rate: x.skip_rate, neue_follower: x.neue_follower };
      }) },
      verkauf_morgen: (J.verkauf || []).map(function (t) { return { zeit: t.zeit, berater: t.berater, uebertragen: !!t.uebertragen_am }; }),
      offene_meldungen: S.meldungen.filter(function (x) { return !x.gelesen; }).slice(0, 15).map(function (x) { return { art: x.art, text: x.text, zeit: x.erstellt_am }; })
    };
  }
  function jvKarten() {
    var el = document.getElementById('jv-karten'); if (!el) return;
    var tm = jvTermine(jvTag(1)), th = jvTermine(jvTag(0)), m = jvMails(), l = jvLeads();
    var tListe = function (l2) { return l2 && l2.length ? '<ul>' + l2.slice(0, 5).map(function (t) { return '<li><b>' + esc(t.von || '') + '</b> ' + esc(t.titel || '') + '</li>'; }).join('') + '</ul>' : '<p>Keine Termine.</p>'; };
    var offen = (J.verkauf || []).filter(function (t) { return !t.uebertragen_am; }).length;
    el.innerHTML =
      '<div class="jv-karte"><small>' + ico('kalender') + 'Heute</small>' + (th === null ? '<p>Kalender folgt mit dem nächsten Briefing.</p>' : tListe(th)) + '</div>' +
      '<div class="jv-karte"><small>' + ico('kalender') + 'Morgen</small>' + (tm === null ? '<p>Kalender folgt mit dem nächsten Briefing.</p>' : tListe(tm)) + '</div>' +
      '<div class="jv-karte"><small>' + ico('brief') + 'E-Mails</small>' + (m ? '<p><b>' + (m.m.wichtig || []).length + '</b> wichtig · ' + (m.m.info || []).length + ' Info · ' + (m.m.werbung || 0) + ' Werbung</p>' +
        (jvMailListe().filter(function (x) { return x.wichtig; }).length ? '<ul class="jv-mailliste">' + jvMailListe().filter(function (x) { return x.wichtig; }).slice(0, 5).map(function (x) {
          return '<li><span><b>' + esc(String(x.von || '').split(/[(<]/)[0].trim()) + '</b> ' + esc(x.betreff || '') + '</span><button class="btn btn-ghost btn-sm" type="button" data-aktion="jv-antworten" data-nr="' + x.nr + '">Antworten</button></li>';
        }).join('') + '</ul>' : '') +
        '<p class="tiny">Stand ' + relativ(m.b.erstellt_am) + '</p>' : '<p>Noch kein Briefing.</p>') + '</div>' +
      '<div class="jv-karte"><small>' + ico('pokal') + 'Leads</small><p><b>' + fmt(l.tagSumme) + '</b> heute · <b>' + fmt(l.wocheQ) + '</b> qualifiziert diese Woche</p>' +
      '</div>' +
      (J.verkauf ? '<div class="jv-karte jv-verkauf"><small>' + ico('kalender') + 'Verkauf morgen</small>' +
        (J.verkauf.length ? '<ul>' + J.verkauf.map(function (t) { return '<li>' + (t.uebertragen_am ? '✅' : '⏳') + ' <b>' + esc(t.zeit || '') + '</b> ' + esc(String(t.berater || '').split(' ')[0]) + '</li>'; }).join('') + '</ul>' +
          '<p class="tiny">' + J.verkauf.length + ' Termine · ' + (offen ? offen + ' nicht übertragen' : 'alle übertragen') + '</p>' : '<p>Keine Termine für morgen.</p>') +
        (offen ? '<button class="jv-knopf jv-uebertragen" type="button" data-aktion="jv-uebertragen"' + (J.uebertraegt ? ' disabled' : '') + '>' + ico('rechts') + '<span>' + (J.uebertraegt ? 'Wird übertragen …' : 'Alle an Verkauf übertragen') + '</span></button>' : '') +
        '</div>' : '') +
      (J.social && J.social.length ? (function () {
        var so = jvSocial();
        return '<div class="jv-karte"><small>' + ico('video') + 'Social Media</small>' + ['instagram', 'tiktok'].map(function (pf) {
          var z = so.plattformen[pf];
          return '<p>' + (z.heute ? '✅' : '⚠️') + ' <b>' + jvPfName(pf) + '</b> · ' + z.woche + ' Videos · ' + fmt(z.aufrufe) + ' Aufrufe (7 Tage)</p>';
        }).join('') + '<p class="tiny">Stand ' + relativ(so.stand) + '</p></div>';
      })() : '');
  }

  /* --- Befehle --- */
  function jvListe(a) { return a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1]; }
  function jvUhrzeit(t) { return String(t || '').replace(/^0(\d)/, '$1') + ' Uhr'; }
  function jvTermineSagen(n) {
    var tag = jvTag(n), l = jvTermine(tag), wort = n === 0 ? 'heute' : n === 1 ? 'morgen' : 'am ' + new Date(tag + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long' });
    if (l === null) return 'Ihren Kalender bekomme ich mit dem nächsten Briefing. Im Moment habe ich dazu noch keine Daten.';
    if (!l.length) return 'Sie haben ' + wort + ' keine Termine im Kalender.';
    return 'Sie haben ' + wort + ' ' + (l.length === 1 ? 'einen Termin' : l.length + ' Termine') + ': ' +
      jvListe(l.map(function (t) { return 'um ' + jvUhrzeit(t.von) + ' ' + (t.titel || 'ein Termin') + (t.ort ? ', ' + t.ort : ''); })) + '.';
  }
  function jvTermineWoche() {
    var tage = [], letzter = null;
    for (var n = 1; n <= 7; n++) {
      var l = jvTermine(jvTag(n)); if (l === null) break;
      letzter = n; if (l.length) tage.push({ n: n, l: l });
    }
    if (letzter === null) return 'Für die nächsten Tage habe ich noch keinen Kalender. Der kommt mit dem nächsten Briefing.';
    var wort = function (n) { return n === 1 ? 'Morgen' : n === 2 ? 'Übermorgen' : 'Am ' + new Date(jvTag(n) + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long' }); };
    var bisWort = wort(letzter).replace(/^Am /, '').replace(/^Morgen$/, 'morgen').replace(/^Übermorgen$/, 'übermorgen');
    if (!tage.length) return 'Bis einschließlich ' + bisWort + ' haben Sie keine Termine im Kalender.' + (letzter < 7 ? ' Weiter reicht mein Kalender gerade noch nicht.' : '');
    return tage.map(function (t) {
      return wort(t.n) + ': ' + jvListe(t.l.map(function (x) { return (x.von && x.von !== 'ganztägig' ? 'um ' + jvUhrzeit(x.von) + ' ' : 'ganztägig ') + (x.titel || 'ein Termin') + (x.ort ? ', ' + x.ort : ''); })) + '.';
    }).join(' ') + ' Sonst ist bis ' + bisWort + ' nichts eingetragen.' + (letzter < 7 ? ' Weiter reicht mein Kalender gerade noch nicht.' : '');
  }
  function jvMailsSagen(kurz) {
    var x = jvMails(); if (!x) return 'Zu Ihren E-Mails habe ich noch kein Briefing. Das kommt morgens um sieben und abends um viertel vor sieben.';
    var w = x.m.wichtig || [];
    var s = 'Stand ' + relativ(x.b.erstellt_am) + ': ' + (w.length ? (w.length === 1 ? 'eine wichtige E-Mail' : w.length + ' wichtige E-Mails') : 'keine wichtigen E-Mails') +
      ((x.m.werbung || 0) ? ' und ' + x.m.werbung + ' Werbung oder Spam' : '') + '. ';
    if (!kurz) s += w.slice(0, 5).map(function (m) { return (m.von || 'Jemand') + ': ' + (m.worum || m.betreff || '') + (m.todo ? ' Zu tun: ' + m.todo + '.' : ''); }).join(' ');
    return s.trim();
  }
  function jvLeadsSagen(woche) {
    var l = jvLeads();
    if (woche) {
      var b = Object.keys(l.woche).filter(function (k) { return l.woche[k]; }).sort(function (a, c) { return l.woche[c] - l.woche[a]; });
      return 'Diese Woche ' + (l.wocheQ === 1 ? 'ist es ein qualifizierter Lead.' : 'sind es ' + l.wocheQ + ' qualifizierte Leads.') + (b.length ? ' Vorne: ' + jvListe(b.slice(0, 3).map(function (k) { return k.split(' ')[0] + ' mit ' + l.woche[k]; })) + '.' : '');
    }
    var t = Object.keys(l.tag).sort(function (a, c) { return l.tag[c] - l.tag[a]; });
    return (l.tagSumme ? 'Heute ' + (l.tagSumme === 1 ? 'ein Lead' : l.tagSumme + ' Leads') + ': ' + jvListe(t.map(function (k) { return k.split(' ')[0] + ' ' + l.tag[k]; })) + '.' : 'Heute ist im Abgleich noch kein Lead eingegangen.') +
      ' Diese Woche ' + (l.wocheQ === 1 ? 'einer' : l.wocheQ) + ' qualifiziert.';
  }
  function jvTeamSagen() {
    var t = jvTeam();
    if (!t.length) return 'Heute hat noch niemand ein Haus in der Gebietsplanung angeklickt.';
    var aktiv = t.filter(function (z) { return z.minuten < 20; }), pause = t.filter(function (z) { return z.minuten >= 20; });
    return 'Heute unterwegs: ' + t.length + ' Leute, zusammen ' + t.reduce(function (a, z) { return a + z.haeuser; }, 0) + ' Häuser. ' +
      (aktiv.length ? 'Gerade aktiv: ' + jvListe(aktiv.map(function (z) { return z.name.split(' ')[0]; })) + '. ' : '') +
      (pause.length ? 'Seit einer Weile nichts mehr von ' + jvListe(pause.map(function (z) { return z.name.split(' ')[0]; })) + '.' : '');
  }
  function jvVerkaufSagen() {
    if (!J.verkauf) return 'Die Verkaufstermine lade ich noch.';
    if (!J.verkauf.length) return 'Für morgen stehen beim Verkauf keine Termine.';
    var offen = J.verkauf.filter(function (t) { return !t.uebertragen_am; });
    return 'Morgen hat der Verkauf ' + J.verkauf.length + ' Termine. ' + (offen.length
      ? (offen.length === 1 ? 'Einer ist' : offen.length + ' sind') + ' noch nicht übertragen: ' + jvListe(offen.map(function (t) { return jvUhrzeit(t.zeit) + ' bei ' + String(t.berater || '').split(' ')[0]; })) + '. Mit dem Knopf „Alle an Verkauf übertragen“ schicke ich sie rüber.'
      : 'Alle sind an den Verkauf übertragen.');
  }
  function jvSocialSagen(art) {
    if (!J.social) return 'Die Social-Media-Zahlen lade ich noch.';
    if (!J.social.length) return 'Zu Instagram und TikTok habe ich noch keine Zahlen. Die kommen mit dem nächsten Abgleich.';
    var so = jvSocial(), pfs = art === 'instagram' || art === 'tiktok' ? [art] : ['instagram', 'tiktok'];
    var s = pfs.map(function (pf) {
      var z = so.plattformen[pf], t = jvPfName(pf) + ': ';
      t += z.heute ? 'Heute ist ein Video online. ' : 'Heute ist noch kein Video hochgeladen. ';
      t += 'In den letzten sieben Tagen ' + (z.woche === 1 ? 'ein Beitrag' : z.woche + ' Beiträge') + ' an ' + z.wocheTage + ' von 7 Tagen, zusammen ' + fmt(z.aufrufe) + ' Aufrufe' + (z.follower ? ' und ' + z.follower + ' neue Follower' : '') + '. ';
      if (z.best && z.best.aufrufe) {
        t += 'Am besten lief „' + String(z.best.text || 'ohne Titel').split(/[\n.!?#]/)[0].slice(0, 60).trim() + '“ mit ' + fmt(z.best.aufrufe) + ' Aufrufen';
        if (z.best.schnitt_s && z.best.dauer_s) t += ', im Schnitt ' + Math.round(z.best.schnitt_s) + ' von ' + Math.round(z.best.dauer_s) + ' Sekunden angeschaut';
        else if (z.best.schnitt_s) t += ', im Schnitt ' + Math.round(z.best.schnitt_s) + ' Sekunden angeschaut';
        t += '. ';
      }
      return t;
    }).join(' ');
    return (s + 'Stand ' + relativ(so.stand) + '.').replace(/\s+/g, ' ').trim();
  }
  function jvSocialFehlt() {
    if (!J.social || !J.social.length || new Date().getHours() < 15) return '';
    var so = jvSocial(), fehlt = ['instagram', 'tiktok'].filter(function (pf) { return !so.plattformen[pf].heute; });
    return fehlt.length ? 'Übrigens: Auf ' + jvListe(fehlt.map(jvPfName)) + ' ist heute noch kein Video online.' : '';
  }
  function jvBriefingText() {
    var h = new Date().getHours(), abend = h >= 15;
    var s = (h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend') + ', ' + (S.profil.vorname || 'Sami') + '. ';
    s += jvTermineSagen(abend ? 1 : 0) + ' ' + jvMailsSagen(false) + ' ' + jvLeadsSagen(false) + ' ';
    if (abend) s += jvVerkaufSagen(); else if (jvTeam().length) s += jvTeamSagen();
    s += ' ' + jvSocialFehlt();
    return s.replace(/\s+/g, ' ').trim();
  }
  /* --- Team-Fragen: dieselben Zahlen wie auf der Team-Seite --- */
  function jvPartner() { return S.profile.filter(function (p) { return p.rolle !== 'admin' && p.status === 'aktiv'; }); }
  function jvZeit(t) {
    var heute = heuteIso(), d = new Date(heute + 'T12:00:00'), mo = tagPlus(heute, -((d.getDay() + 6) % 7)), m1 = heute.slice(0, 8) + '01';
    if (/vorgestern/.test(t)) { var v = tagPlus(heute, -2); return { von: v, bis: v, wort: 'vorgestern' }; }
    if (/gestern/.test(t)) { var g = tagPlus(heute, -1); return { von: g, bis: g, wort: 'gestern' }; }
    if (/letzte[nr]? woche|vorige[nr]? woche|vergangene[nr]? woche/.test(t)) return { von: tagPlus(mo, -7), bis: tagPlus(mo, -1), wort: 'letzte Woche' };
    if (/letzte[nr]? monat|vorige[nr]? monat|vergangene[nr]? monat/.test(t)) { var vm = new Date(d.getFullYear(), d.getMonth() - 1, 1); return { von: isoVon(vm), bis: tagPlus(m1, -1), wort: 'letzten Monat' }; }
    if (/monat/.test(t)) return { von: m1, bis: heute, wort: 'diesen Monat' };
    if (/woche/.test(t)) return { von: mo, bis: heute, wort: 'diese Woche' };
    if (/jahr/.test(t)) return { von: heute.slice(0, 4) + '-01-01', bis: heute, wort: 'dieses Jahr' };
    if (/heute|jetzt|bisher|gerade/.test(t)) return { von: heute, bis: heute, wort: 'heute' };
    return null;
  }
  function jvImZeitraum(l, z) { return l.filter(function (x) { return x.datum >= z.von && x.datum <= z.bis; }); }
  function jvWerte(p, z) {
    var c = summeCrm(jvImZeitraum(crmVon(p.id), z)), tu = summeTueren(jvImZeitraum(tuerenVon(p.id), z));
    var letzter = crmVon(p.id).reduce(function (m, b) { return b.leads && b.datum > m ? b.datum : m; }, '');
    return { p: p, name: name(p), vor: (p.vorname || name(p)).split(' ')[0], c: c, t: tu, letzter: letzter };
  }
  function jvPersonFinden(t) {
    var treffer = null, laenge = 0;
    jvPartner().forEach(function (p) {
      [name(p), p.vorname, p.nachname].forEach(function (n) {
        n = String(n || '').toLowerCase().trim(); if (n.length < 3) return;
        var re = new RegExp('(^|[^a-zäöüß])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(s|\'s)?($|[^a-zäöüß])');
        if (re.test(t) && n.length > laenge) { treffer = p; laenge = n.length; }
      });
    });
    return treffer;
  }
  function jvZahlWort(n, eins, mehr) { return n === 1 ? 'ein' + (eins === 'Lead' || eins === 'Haus' ? '' : 'e') + ' ' + eins : fmt(n) + ' ' + mehr; }
  function jvTeamFrage(t) {
    var partner = jvPartner();
    var istTeam = /team|partner|mitarbeiter|leute|jungs|verkäufer|vertriebler|kollegen/.test(t);
    var istLead = /lead|abschl|geschrieben|qualifiz|storno|quote/.test(t), istTuer = /tür|haus|häuser|geklingelt|klingel|angetroffen/.test(t);
    var person = jvPersonFinden(t);
    if (!person && !istTeam && !istLead && !istTuer) return null;
    var z = jvZeit(t) || { von: heuteIso(), bis: heuteIso(), wort: 'heute' }, zw = z.wort;

    // Eine Person
    if (person) {
      var w = jvWerte(person, z);
      var tm = jvTeam().filter(function (x) { return x.name === name(person) || x.name.split(' ')[0] === w.vor; })[0];
      var route = tm ? ' Heute ' + jvZahlWort(tm.haeuser, 'Haus', 'Häuser') + ' in der Gebietsplanung, zuletzt vor ' + (tm.minuten < 1 ? 'weniger als einer Minute' : tm.minuten + ' Minuten') + '.' : '';
      if (/unterwegs|wo ist|draußen|pause|feierabend|aktiv/.test(t) && !istLead && !istTuer) {
        return tm ? w.vor + ' hat heute ' + jvZahlWort(tm.haeuser, 'Haus', 'Häuser') + ' angeklickt, zuletzt vor ' + (tm.minuten < 1 ? 'weniger als einer Minute' : tm.minuten + ' Minuten') + '.' : w.vor + ' hat heute noch kein Haus in der Gebietsplanung angeklickt.';
      }
      var s = w.name + ' ' + zw + ': ' + jvZahlWort(w.c.leads, 'Lead', 'Leads');
      if (w.c.leads) s += ', davon ' + fmt(w.c.quali) + ' qualifiziert' + (w.c.nicht ? ' und ' + fmt(w.c.nicht) + ' nicht qualifiziert' : '') + (w.c.offen ? ', ' + fmt(w.c.offen) + ' noch in Bearbeitung' : '') + '. Stornoquote ' + prozent(w.c.quote);
      s += '.';
      if (w.t.tueren) s += ' Türen: ' + fmt(w.t.tueren) + ', davon ' + fmt(w.t.werte.niemand_erreicht || 0) + ' nicht angetroffen.';
      if (z.von !== z.bis && w.c.tage) s += ' ' + fmt(w.c.tage) + ' Arbeitstage, im Schnitt ' + String(w.c.jeTag).replace('.', ',') + ' Leads pro Tag.';
      if (!w.c.leads) s += w.letzter ? ' Der letzte Lead war ' + tagText(w.letzter).replace(/\.$/, '') + '.' : ' Bisher hat ' + w.vor + ' noch keinen Lead.';
      if (z.wort === 'heute') s += route;
      return s.replace(': 0 Leads.', ': noch kein Lead.');
    }
    if (!partner.length) return 'Ich sehe gerade keine aktiven Partner im Team.';
    var alle = partner.map(function (p) { return jvWerte(p, z); });
    // heute: Türen aus der Gebietsplanung (die Türen-Statistik kommt erst mit dem Abgleich)
    if (istTuer && z.von === heuteIso() && z.bis === z.von && !alle.some(function (w) { return w.t.tueren; })) {
      var jt = jvTeam();
      if (!jt.length) return 'Heute hat noch niemand ein Haus in der Gebietsplanung angeklickt.';
      jt.sort(function (a, b) { return b.haeuser - a.haeuser; });
      return 'Heute ' + fmt(jt.reduce(function (a, x) { return a + x.haeuser; }, 0)) + ' Häuser in der Gebietsplanung: ' + jvListe(jt.map(function (x) { return x.name.split(' ')[0] + ' ' + x.haeuser; })) + '.';
    }

    // Wie viele / wer ist im Team
    if (/wie viele|wieviele|wer (ist|sind|gehört)|anzahl|liste/.test(t) && istTeam && !istLead && !istTuer)
      return 'Im Team sind ' + partner.length + ' aktive Partner: ' + jvListe(alle.map(function (w) { return w.name; })) + '.';
    // Wer hat keinen Lead / war nicht unterwegs
    if (/keine[nr]? lead|nichts geschrieben|ohne lead|null lead|noch nichts|nicht geschrieben/.test(t)) {
      var ohne = alle.filter(function (w) { return !w.c.leads; });
      return ohne.length ? zw.charAt(0).toUpperCase() + zw.slice(1) + ' noch ohne Lead: ' + jvListe(ohne.map(function (w) { return w.vor; })) + '.' : zw.charAt(0).toUpperCase() + zw.slice(1) + ' hat jeder mindestens einen Lead.';
    }
    // Rangliste
    var feld = istTuer ? 'tueren' : /storno|quote/.test(t) ? 'quote' : /qualifiz/.test(t) ? 'quali' : 'leads';
    var wert = function (w) { return feld === 'tueren' ? w.t.tueren : feld === 'quote' ? w.c.quote : feld === 'quali' ? w.c.quali : w.c.leads; };
    var rang = alle.filter(function (w) { return feld === 'quote' ? w.c.leads >= 3 : wert(w) > 0; })
      .sort(function (a, b) { return feld === 'quote' ? wert(a) - wert(b) : wert(b) - wert(a); });
    var nenne = function (w) { return w.vor + ' mit ' + (feld === 'quote' ? prozent(wert(w)) : fmt(wert(w))); };
    if (/wer|meiste|beste|best|top|platz|rang|vorne|führt|schlechteste|wenigste|letzte[rn]? platz/.test(t)) {
      if (!rang.length) return zw.charAt(0).toUpperCase() + zw.slice(1) + ' gibt es dazu noch keine Zahlen.';
      if (/schlechteste|wenigste|hinten|letzte[rn]? platz/.test(t)) { var r2 = rang.slice().reverse(); return 'Hinten ' + zw + ': ' + jvListe(r2.slice(0, 3).map(nenne)) + '.'; }
      var nameFeld = { leads: 'die meisten Leads', tueren: 'die meisten Türen', quali: 'die meisten qualifizierten Leads', quote: 'die niedrigste Stornoquote' }[feld];
      return rang[0].vor + ' hat ' + zw + ' ' + nameFeld + (feld === 'quote' ? ' (' + prozent(wert(rang[0])) + ')' : ' (' + fmt(wert(rang[0])) + ')') + '.' + (rang.length > 1 ? ' Danach ' + jvListe(rang.slice(1, 3).map(nenne)) + '.' : '');
    }
    // Summen fürs ganze Team
    var sc = summeCrm(jvImZeitraum(S.crmZahlen.filter(function (b) { return partner.some(function (p) { return p.id === b.nutzer_id; }); }), z));
    var stu = alle.reduce(function (a, w) { a.t += w.t.tueren; a.n += (w.t.werte.niemand_erreicht || 0); return a; }, { t: 0, n: 0 });
    if (istTuer) return 'Das Team hat ' + zw + ' ' + fmt(stu.t) + ' Türen gemacht, ' + fmt(stu.n) + ' davon nicht angetroffen.' + (rang.length ? ' Vorne: ' + jvListe(rang.slice(0, 3).map(nenne)) + '.' : '');
    if (/storno|quote/.test(t)) return 'Die Stornoquote ' + zw + ' liegt bei ' + (sc.leads ? prozent(sc.quote) : 'null Prozent, es gibt noch keine Leads') + '. Die Qualifizierungsquote bei ' + (sc.bearbeitet ? prozent(sc.qualiquote) : 'noch nichts bearbeitet') + '.';
    var top = alle.filter(function (w) { return w.c.leads; }).sort(function (a, b) { return b.c.leads - a.c.leads; });
    if (!sc.leads) return zw.charAt(0).toUpperCase() + zw.slice(1) + ' hat das Team keine Leads.';
    return zw.charAt(0).toUpperCase() + zw.slice(1) + ' ' + (sc.leads === 1 ? 'hat das Team einen Lead' : 'hat das Team ' + fmt(sc.leads) + ' Leads') + ', davon ' + fmt(sc.quali) + ' qualifiziert' +
      (sc.offen ? ' und ' + fmt(sc.offen) + ' noch in Bearbeitung' : '') + '. ' + (top.length ? 'Vorne: ' + jvListe(top.slice(0, 3).map(function (w) { return w.vor + ' mit ' + w.c.leads; })) + '.' : '');
  }
  function jvLokal(f) {
    var t = f.toLowerCase();
    var morgen = /morgen/.test(t) && !/guten morgen/.test(t), heute = /heute/.test(t), woche = /woche/.test(t);
    if (/^(danke|vielen dank|dankeschön)/.test(t)) return 'Sehr gern.';
    if (/^(hallo|hi|hey|servus|guten (morgen|tag|abend))\W*$/.test(t)) return jvBegruessung();
    if (/wer bist du|was kannst du|hilfe/.test(t)) return 'Ich bin Alissa. Ich schreibe Ihnen E-Mail-Entwürfe und trage Termine ein, sagen Sie z. B. „Schreib Biagio eine Mail, dass …“ oder „Trag mir morgen um 14 Uhr Zahnarzt ein“. Fragen Sie mich außerdem nach Ihren Terminen, E-Mails, Instagram und TikTok, nach Leads, Türen und Stornoquote fürs ganze Team oder einzelne Partner (heute, gestern, diese Woche, diesen Monat), wer vom Team unterwegs ist oder ob die Termine für morgen an den Verkauf übertragen sind. Mit „Briefing“ fasse ich alles zusammen.';
    if (/wie spät|uhrzeit|wieviel uhr|wie viel uhr/.test(t)) return 'Es ist ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr.';
    if (/welcher tag|datum|den wievielten/.test(t)) return 'Heute ist ' + new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) + '.';
    if (/übermorgen|woche|nächsten tage|kommenden tage|demnächst|sonst noch/.test(t) && /termin|kalender|steht|an\b|vor|geplant|los/.test(t) && !/lead|mail|video|insta|tiktok/.test(t)) return jvTermineWoche();
    if ((morgen || heute) && /steht.*an|ist.*los|vor mir|geplant|plan/.test(t)) return jvTermineSagen(morgen ? 1 : 0);
    if (/briefing|überblick|zusammenfass|steht.*an|was gibt.?s neues|lagebericht|status/.test(t)) return jvBriefingText();
    if (/insta|tiktok|tik tok|social|reel|video|aufrufe|views|follower|beitr|gepostet|hochgeladen/.test(t)) return jvSocialSagen(/insta/.test(t) ? 'instagram' : /tik ?tok/.test(t) ? 'tiktok' : '');
    if (/übertrag|verkauf/.test(t)) return jvVerkaufSagen();
    if (/termin|kalender|was hab ich|was habe ich/.test(t)) return jvTermineSagen(morgen ? 1 : 0);
    if (/mail|post|posteingang|nachricht/.test(t)) return jvMailsSagen(/kurz|wie viele/.test(t));
    if (/wer (ist|sind) (gerade |heute |jetzt )?(unterwegs|draußen|aktiv)|wer läuft|unterwegs|feierabend/.test(t) && !/lead|tür/.test(t) && !jvPersonFinden(t)) return jvTeamSagen();
    var tf = jvTeamFrage(t); if (tf) return tf;
    if (/lead|abschl|qualifiziert/.test(t)) return jvLeadsSagen(woche && !heute);
    if (/team|jungs/.test(t)) return jvTeamSagen();
    return null;
  }
  /* --- E-Mail-Entwürfe: Alissa schreibt, Sami öffnet sie in der Mail-App und sendet selbst --- */
  var JV_MAIL_RE = /\b(schreib\w*|verfass\w*|formulier\w*|entwirf|entwurf|antworte)\b[\s\S]*\b(e-?mail|mail|nachricht)\b|\b(e-?mail|mail)\s+an\b/i;
  var JV_MAIL_AENDERN_RE = /\b(kürzer|länger|freundlicher|förmlicher|lockerer|netter|strenger|ergänz\w*|füg\w*|betreff|statt|duz\w*|siez\w*)\b|änder/i;
  function jvMailListe() {
    var x = jvMails(); if (!x) return [];
    var l = [];
    (x.m.wichtig || []).forEach(function (m) { l.push(Object.assign({ wichtig: true }, m)); });
    (x.m.info || []).forEach(function (m) { l.push(Object.assign({ wichtig: false }, m)); });
    l.forEach(function (m, i) { m.nr = i; });
    return l;
  }
  // „Antworte auf die Indeed-Mail“ → passende Mail aus dem letzten Briefing suchen
  function jvMailFinden(f) {
    var stop = /^(antwort\w*|beantwort\w*|auf|die|der|das|den|dem|mail|e-mail|email|nachricht|von|vom|bitte|alissa|jarvis|und|ihm|ihr|ihn|sie|er|mit|dass|einen|eine|ein|zum|zur|am|um|schreib\w*|sag\w*|lade|lad|ein|kurz|freundlich)$/i;
    var w = f.toLowerCase().replace(/[^a-zäöüß0-9@. -]/g, ' ').split(/\s+/).filter(function (x) { return x.length > 2 && !stop.test(x); });
    var beste = null, punkte = 0;
    jvMailListe().forEach(function (m) {
      var hay = (m.von + ' ' + m.betreff + ' ' + (m.antwort_an || '') + ' ' + (m.worum || '')).toLowerCase(), p = 0;
      w.forEach(function (x) { if (hay.indexOf(x) >= 0) p += (String(m.von + ' ' + m.betreff).toLowerCase().indexOf(x) >= 0 ? 2 : 1); });
      if (m.wichtig) p += 0.1;
      if (p > punkte) { punkte = p; beste = m; }
    });
    return punkte >= 1 ? beste : null;
  }
  function jvMailZeigen() {
    var el = document.getElementById('jv-mail'); if (!el) return;
    var m = J.mail;
    if (!m) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="jv-karte jv-mail"><small>' + ico('brief') + (m.original ? 'Antwort-Entwurf' : 'E-Mail-Entwurf') + (m.laedt ? ' · wird geschrieben …' : '') + '</small>' +
      (m.original ? '<p class="tiny">Antwort auf: <b>' + esc(m.original.von || '') + '</b> – ' + esc(m.original.betreff || '') +
        (m.original.thread_id ? ' · <a class="ak-link" href="https://mail.google.com/mail/u/0/#all/' + encodeURIComponent(m.original.thread_id) + '" target="_blank" rel="noopener">Original in Gmail</a>' : '') + '</p>' : '') +
      '<label>An <input class="input" type="email" data-jv-mail="an_email" value="' + esc(m.an_email || '') + '" placeholder="E-Mail-Adresse von ' + esc(m.an_name || 'Empfänger') + '"></label>' +
      '<label>Betreff <input class="input" data-jv-mail="betreff" value="' + esc(m.betreff || '') + '"></label>' +
      '<label>Text <textarea class="textarea" data-jv-mail="text" rows="9">' + esc(m.text || '') + '</textarea></label>' +
      '<div class="jv-mail-knoepfe"><button class="btn btn-primary btn-sm" type="button" data-aktion="jv-mail-oeffnen"' + (m.laedt ? ' disabled' : '') + '>' + ico('brief') + 'In Mail-App öffnen</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="jv-mail-kopieren">Kopieren</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="jv-mail-weg">Verwerfen</button></div>' +
      '<p class="tiny">Gesendet wird erst, wenn Sie in der Mail-App auf Senden tippen. Änderungen per Sprache: z. B. „mach sie kürzer“.</p></div>';
  }
  function jvMailFelder() {
    if (!J.mail) return null;
    document.querySelectorAll('[data-jv-mail]').forEach(function (x) { J.mail[x.getAttribute('data-jv-mail')] = x.value; });
    return J.mail;
  }
  async function jvMail(f, ueberarbeiten, original) {
    var nr = J.frageNr = (J.frageNr || 0) + 1, alt = ueberarbeiten ? jvMailFelder() : null;
    original = original || (alt && alt.original) || null;
    jvZustand('denkt'); jvUntertitel(alt ? 'Ich überarbeite die Mail …' : 'Ich schreibe die Mail …', true);
    J.mail = Object.assign({}, alt || { an_name: original ? original.von : '', an_email: original ? original.antwort_an || '' : '', betreff: original ? 'Re: ' + (original.betreff || '') : '', text: '' }, { laedt: true, original: original }); jvMailZeigen();
    var auftrag = alt ? 'Überarbeite diesen E-Mail-Entwurf: ' + JSON.stringify({ an_name: alt.an_name, an_email: alt.an_email, betreff: alt.betreff, text: alt.text }) + '\nÄnderungswunsch: ' + f : f;
    var r = null;
    try { r = await D.crmAufrufen('mail_entwurf', { frage: auftrag, verlauf: J.verlauf.slice(-9, -1), kontext: jvKontext(), original: original }); } catch (e) { r = null; }
    if (nr !== J.frageNr) return;
    if (!r || !r.entwurf) {
      J.mail = alt ? Object.assign(alt, { laedt: false }) : null; jvMailZeigen();
      var t = r && r.grund === 'demo' ? 'Im Demo-Modus schreibe ich keine Mails.' : 'Die Mail konnte ich gerade nicht schreiben. Versuchen Sie es bitte gleich noch einmal.';
      J.verlauf.push({ rolle: 'jarvis', text: t }); jvSagen(t); return;
    }
    var e = r.entwurf;
    if (!e.an_email && alt && alt.an_email) e.an_email = alt.an_email;
    if (!e.an_email && original && original.antwort_an) e.an_email = original.antwort_an;
    if (original && !e.betreff) e.betreff = 'Re: ' + (original.betreff || '');
    J.mail = { an_name: e.an_name, an_email: e.an_email, betreff: e.betreff, text: e.text, laedt: false, original: original };
    jvMailZeigen();
    var satz = (alt ? 'Ich habe die Mail angepasst.' : original ? 'Die Antwort an ' + String(original.von || e.an_name || '').split(/[(<]/)[0].trim() + ' ist fertig.' : 'Die Mail' + (e.an_name ? ' an ' + e.an_name : '') + ' ist fertig.') +
      (e.an_email ? '' : ' Die Adresse kenne ich noch nicht, bitte oben eintragen.') +
      (e.hinweis ? ' ' + e.hinweis : '') + ' Schauen Sie kurz drüber und tippen Sie auf „In Mail-App öffnen“.';
    J.verlauf.push({ rolle: 'jarvis', text: satz });
    jvSagen(satz);
    var el = document.getElementById('jv-mail'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* --- Kalendereinträge: Alissa bereitet vor, Sami speichert in Google Kalender bzw. Apple Kalender --- */
  var JV_TERMIN_RE = /\btrag\w*\b[\s\S]*\b(ein|kalender)\b|\b(in|im)\s+(den\s+|meinen\s+|meinem\s+)?kalender\b|\bnotier\w*\b|\bblockier\w*\b|\berinner\w*\s+mich\b|\bleg\w*\b[\s\S]*\b(termin|eintrag)\b[\s\S]*\ban\b|\b(eintragen|einplanen)\b/i;
  var JV_TERMIN_AENDERN_RE = /\b(verschieb\w*|stattdessen|lieber|statt|uhr|ort|dauer|länger|kürzer|später|früher|titel|ganztägig|morgen|übermorgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b|änder/i;
  function jvTerminZeigen() {
    var el = document.getElementById('jv-termin'); if (!el) return;
    var t = J.termin;
    if (!t) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="jv-karte jv-mail"><small>' + ico('kalender') + 'Kalendereintrag' + (t.laedt ? ' · wird vorbereitet …' : '') + '</small>' +
      '<label>Titel <input class="input" data-jv-termin="titel" value="' + esc(t.titel || '') + '"></label>' +
      '<div class="jv-termin-zeile"><label>Datum <input class="input" type="date" data-jv-termin="datum" value="' + esc(t.datum || '') + '"></label>' +
      '<label>Von <input class="input" type="time" data-jv-termin="start" value="' + esc(t.start || '') + '"></label>' +
      '<label>Bis <input class="input" type="time" data-jv-termin="ende" value="' + esc(t.ende || '') + '"></label></div>' +
      (t.bis ? '<label>Bis einschließlich <input class="input" type="date" data-jv-termin="bis" value="' + esc(t.bis) + '"></label>' : '') +
      '<label>Ort <input class="input" data-jv-termin="ort" value="' + esc(t.ort || '') + '"></label>' +
      '<label>Notiz <textarea class="textarea" data-jv-termin="notiz" rows="2">' + esc(t.notiz || '') + '</textarea></label>' +
      '<div class="jv-mail-knoepfe"><button class="btn btn-primary btn-sm" type="button" data-aktion="jv-termin-google"' + (t.laedt ? ' disabled' : '') + '>' + ico('kalender') + 'In Google Kalender</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="jv-termin-ics"' + (t.laedt ? ' disabled' : '') + '>Apple Kalender</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="jv-termin-weg">Verwerfen</button></div>' +
      '<p class="tiny">Ohne Uhrzeit wird der Eintrag ganztägig. Eingetragen ist er erst, wenn Sie im Kalender auf Sichern bzw. Hinzufügen tippen.</p></div>';
  }
  function jvTerminFelder() {
    if (!J.termin) return null;
    document.querySelectorAll('[data-jv-termin]').forEach(function (x) { J.termin[x.getAttribute('data-jv-termin')] = x.value; });
    J.termin.ganztag = !J.termin.start;
    if (J.termin.start && !J.termin.ende) { var d = new Date('2000-01-01T' + J.termin.start + ':00'); d.setHours(d.getHours() + 1); J.termin.ende = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
    return J.termin;
  }
  function jvTerminZeiten(t) {
    var z = function (d) { return d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0') + String(d.getUTCDate()).padStart(2, '0') + 'T' + String(d.getUTCHours()).padStart(2, '0') + String(d.getUTCMinutes()).padStart(2, '0') + '00Z'; };
    var tag = function (iso, plus) { var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + (plus || 0)); return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); };
    if (t.ganztag) return { ganztag: true, von: tag(t.datum), bis: tag(t.bis || t.datum, 1) };
    // Uhrzeit gilt immer in Berliner Zeit, egal wie das Gerät eingestellt ist
    var berlin = function (datum, zeit) {
      var p = (datum + ' ' + zeit).match(/(\d+)-(\d+)-(\d+) (\d+):(\d+)/), u = Date.UTC(+p[1], +p[2] - 1, +p[3], +p[4], +p[5]);
      var b = new Date(u).toLocaleString('sv-SE', { timeZone: 'Europe/Berlin' }).match(/(\d+)-(\d+)-(\d+) (\d+):(\d+)/);
      return new Date(u - (Date.UTC(+b[1], +b[2] - 1, +b[3], +b[4], +b[5]) - u));
    };
    var a = berlin(t.datum, t.start), e = berlin(t.datum, t.ende || t.start);
    if (e <= a) e = new Date(a.getTime() + 3600000);
    return { ganztag: false, von: z(a), bis: z(e) };
  }
  async function jvTermin(f, ueberarbeiten) {
    var nr = J.frageNr = (J.frageNr || 0) + 1, alt = ueberarbeiten ? jvTerminFelder() : null;
    jvZustand('denkt'); jvUntertitel('Einen Moment …', true);
    J.termin = Object.assign({}, alt || { titel: '', datum: '', start: '', ende: '', ort: '', notiz: '' }, { laedt: true }); jvTerminZeigen();
    var auftrag = alt ? 'Vorhandener Entwurf: ' + JSON.stringify({ titel: alt.titel, datum: alt.datum, start: alt.start, ende: alt.ende, bis: alt.bis || '', ort: alt.ort, notiz: alt.notiz }) + '\nÄnderung: ' + f : f;
    var r = null;
    try { r = await D.crmAufrufen('termin_entwurf', { frage: auftrag }); } catch (e) { r = null; }
    if (nr !== J.frageNr) return;
    if (!r || !r.entwurf) {
      J.termin = alt ? Object.assign(alt, { laedt: false }) : null; jvTerminZeigen();
      var t0 = r && r.grund === 'demo' ? 'Im Demo-Modus trage ich nichts ein.' : 'Das habe ich nicht ganz verstanden. Sagen Sie zum Beispiel: Trag mir morgen um 14 Uhr Zahnarzt ein.';
      J.verlauf.push({ rolle: 'jarvis', text: t0 }); jvSagen(t0); return;
    }
    var e = r.entwurf;
    J.termin = { titel: e.titel, datum: e.datum, start: e.start, ende: e.ende, bis: e.bis || '', ort: e.ort, notiz: e.notiz, ganztag: !e.start, laedt: false };
    jvTerminZeigen();
    var wann = new Date(e.datum + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
    var satz = (alt ? 'Geändert: ' : '') + e.titel + ' am ' + wann + (e.bis ? ' bis ' + new Date(e.bis + 'T12:00:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long' }) : '') +
      (e.start ? ' um ' + jvUhrzeit(e.start) : ', ganztägig') + (e.ort ? ' in ' + e.ort : '') + '.' + (e.hinweis ? ' ' + e.hinweis : '') + ' Tippen Sie auf „In Google Kalender“, dann ist er drin.';
    J.verlauf.push({ rolle: 'jarvis', text: satz });
    jvSagen(satz);
    var el = document.getElementById('jv-termin'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function jvFrage(f) {
    f = String(f || '').trim(); if (!f) return;
    if (/\b(antwort\w*|beantwort\w*)\b/i.test(f) && !/\?$/.test(f) && !/^(was|wie|wann|wer|welche)\b/i.test(f)) {
      var orig = jvMailFinden(f);
      if (orig) { jvIch(f); J.verlauf.push({ rolle: 'ich', text: f }); return jvMail(f, false, orig); }
      if (jvMailListe().length && /\b(mail|e-mail|nachricht)\b/i.test(f)) {
        jvIch(f); J.verlauf.push({ rolle: 'ich', text: f });
        var wahl = 'Auf welche Mail soll ich antworten? ' + jvListe(jvMailListe().filter(function (x) { return x.wichtig; }).slice(0, 4).map(function (x) { return String(x.von || '').split(/[(<]/)[0].trim(); })) + '. Oder tippen Sie bei der Mail auf „Antworten“.';
        J.verlauf.push({ rolle: 'jarvis', text: wahl }); return jvSagen(wahl);
      }
    }
    if (!JV_MAIL_RE.test(f) && (JV_TERMIN_RE.test(f) || (J.termin && !J.termin.laedt && JV_TERMIN_AENDERN_RE.test(f) && !/\?$/.test(f) && !/^(was|wie|wann|wo|wer|welche|habe|hab|gibt|steht|sind)\b/i.test(f)))) {
      jvIch(f); J.verlauf.push({ rolle: 'ich', text: f });
      return jvTermin(f, !!J.termin && !JV_TERMIN_RE.test(f));
    }
    if (JV_MAIL_RE.test(f) || (J.mail && !J.mail.laedt && JV_MAIL_AENDERN_RE.test(f) && !/\?$/.test(f))) {
      jvIch(f); J.verlauf.push({ rolle: 'ich', text: f });
      var neu = !J.mail || /\b(neue|noch eine|andere)\s+(e-?)?mail\b|\b(e-?mail|mail)\s+an\b|\b(schreib\w*|verfass\w*|formulier\w*)\s+(?!die\b|diese\b|sie\b|das\b)\S+\s+(eine\s+)?(e-?)?mail\b/i.test(f);
      return jvMail(f, !neu);
    }
    jvIch(f); J.verlauf.push({ rolle: 'ich', text: f });
    var lokal = null; try { lokal = jvLokal(f); } catch (e) { lokal = null; }
    var antwort = null, nr = J.frageNr = (J.frageNr || 0) + 1;
    // Jede Frage geht an Claude (mit allen Zahlen der Seite und der lokal berechneten Antwort als Grundlage).
    // Ohne Schlüssel oder bei einem Fehler antwortet Jarvis selbst.
    if (J.ki !== false) {
      jvZustand('denkt'); jvUntertitel('Einen Moment …', true);
      try {
        var k = jvKontext(); k.vorberechnet = lokal;
        var r = await D.crmAufrufen('jarvis', { frage: f, verlauf: J.verlauf.slice(-13, -1), kontext: k });
        if (r && r.antwort) { antwort = r.antwort; J.ki = true; }
        else if (r && (r.grund === 'kein_schluessel' || r.grund === 'demo' || r.grund === 'schluessel_ungueltig')) J.ki = false;
      } catch (e) { /* unten Ersatzantwort */ }
      if (nr !== J.frageNr) return;                       // inzwischen neue Frage gestellt
    }
    if (!antwort) antwort = lokal || (J.ki === false
      ? 'Das kann ich noch nicht beantworten. Fragen Sie mich nach Terminen, E-Mails, Leads, dem Team oder dem Verkauf – oder sagen Sie „Briefing“.'
      : 'Da gab es gerade ein Problem mit meiner Verbindung. Versuchen Sie es bitte gleich noch einmal.');
    J.verlauf.push({ rolle: 'jarvis', text: antwort });
    if (J.verlauf.length > 30) J.verlauf = J.verlauf.slice(-30);
    jvSagen(antwort);
  }

  /* --- Sprechen --- */
  function jvStimmenListe() {
    if (!('speechSynthesis' in window)) return [];
    var alle = speechSynthesis.getVoices().filter(function (v) { return /^de/i.test(v.lang); });
    J.stimmen = alle; return alle;
  }
  function jvStimme() {
    var l = J.stimmen.length ? J.stimmen : jvStimmenListe(), w = jvEinst().stimme;
    var gewaehlt = l.filter(function (v) { return v.name === w; })[0];
    if (gewaehlt) return gewaehlt;
    var vorlieben = [/anna.*(premium|erweitert|enhanced)|helena.*(premium|erweitert|enhanced)/i, /anna|helena|petra|marlene|vicki|katja|google deutsch/i, /premium|erweitert|enhanced/i];
    for (var i = 0; i < vorlieben.length; i++) { var t = l.filter(function (v) { return vorlieben[i].test(v.name); })[0]; if (t) return t; }
    return l[0] || null;
  }
  if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = function () {
    jvStimmenListe();
    var sel = document.querySelector('[data-jv-stimme]');
    if (sel && J.stimmen.length && sel.options.length <= 1) { var w = jvEinst().stimme; sel.innerHTML = J.stimmen.map(function (s) { return '<option value="' + esc(s.name) + '"' + (w === s.name ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join(''); }
  };
  /* Menschliche Stimme über die Server-Funktion (ElevenLabs/OpenAI), abgespielt per Web Audio mit Lippensynchronität */
  /* Ton: ein <audio>-Element spielt die Stimme ab (auf dem iPad zuverlässig, auch im
     Lautlos-Modus und nachdem das Mikrofon benutzt wurde). Der Mund folgt einer vorab
     berechneten Lautstärke-Hüllkurve derselben MP3 (Web Audio nur zum Dekodieren). */
  var JV_STILLE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
  function jvAudio() {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    if (!J.ac) J.ac = new AC();
    return J.ac;
  }
  function jvEl() {
    if (!J.el) {
      J.el = new Audio(); J.el.preload = 'auto'; J.el.setAttribute('playsinline', '');
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* älteres iOS */ }
    }
    return J.el;
  }
  // iOS gibt Ton erst nach einer Berührung frei – bei jeder Berührung (bis es geklappt hat) entsperren
  ['pointerdown', 'touchend', 'keydown', 'click'].forEach(function (ev) {
    document.addEventListener(ev, function () {
      if (!jvAktiv() || J.entsperrt || J.audioSpricht) return;
      var el = jvEl(); el.src = JV_STILLE;
      var p = el.play(); if (p && p.then) p.then(function () { J.entsperrt = true; }).catch(function () {});
      var ac = jvAudio(); if (ac && ac.state !== 'running') ac.resume().catch(function () {});
    }, { passive: true });
  });
  function jvTeile(text) {
    var saetze = text.match(/[^.!?]+[.!?]*\s*/g) || [text], teile = [], akt = '';
    saetze.forEach(function (x) { var grenze = teile.length ? 420 : 160; if (akt && (akt + x).length > grenze) { teile.push(akt.trim()); akt = ''; } akt += x; });
    if (akt.trim()) teile.push(akt.trim());
    return teile;
  }
  function jvB64(b) { var bin = atob(b), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
  function jvHuelle(b64) {
    var ac = jvAudio(); if (!ac) return Promise.resolve(null);
    return new Promise(function (ok) {
      try {
        ac.decodeAudioData(jvB64(b64), function (buf) {
          var d = buf.getChannelData(0), schritt = Math.max(1, Math.round(buf.sampleRate * 0.02)), h = [];
          for (var i = 0; i < d.length; i += schritt) { var sum = 0, n = Math.min(schritt, d.length - i); for (var k = 0; k < n; k++) sum += d[i + k] * d[i + k]; h.push(Math.sqrt(sum / n)); }
          ok(jvGlaetten(h));
        }, function () { ok(null); });
      } catch (e) { ok(null); }
    });
  }
  /* Lautstärke → Mundöffnung 0…1: auf die laute Sprache des Clips normiert, leise Pausen schließen
     den Mund, schnelles Öffnen (≈40 ms) und weiches Schließen (≈110 ms) – kein Zittern. */
  function jvGlaetten(h) {
    if (!h || !h.length) return h;
    var sortiert = h.slice().sort(function (a, b) { return a - b; });
    var laut = sortiert[Math.floor(sortiert.length * 0.9)] || 0.1, ruhe = Math.max(0.01, laut * 0.12);
    var out = new Array(h.length), v = 0;
    for (var i = 0; i < h.length; i++) {
      var x = Math.max(0, (h[i] - ruhe) / Math.max(0.02, laut - ruhe));
      x = Math.min(1, Math.sqrt(x)) * 0.85;
      v += (x - v) * (x > v ? 0.5 : 0.18);
      out[i] = v;
    }
    // kurzer gleitender Mittelwert gegen Restflackern
    var m = new Array(out.length);
    for (var j = 0; j < out.length; j++) m[j] = ((out[j - 1] || out[j]) + out[j] * 2 + (out[j + 1] || out[j])) / 4;
    return m;
  }
  function jvStopAudio() {
    J.audioSpricht = false; J.huelle = null;
    if (J.el) { J.el.onended = J.el.onerror = null; try { J.el.pause(); } catch (e) { /* egal */ } }
  }
  function jvAbspielen(b64, nr) {
    return new Promise(function (ok, nein) {
      var el = jvEl();
      el.onended = function () { ok(); }; el.onerror = function () { nein(new Error('wiedergabe')); };
      el.src = 'data:audio/mpeg;base64,' + b64;
      var p = el.play();
      if (p && p.catch) p.catch(function (e) { nein(e); });
    });
  }
  async function jvSagenKi(text, nr) {
    var teile = jvTeile(text);
    // alle Teile gleichzeitig anfragen, nacheinander abspielen – der erste kurze Teil kommt schnell
    var anfragen = teile.map(function (t) {
      return D.crmAufrufen('stimme', { text: t }).then(function (r) {
        if (!r || !r.audio) { if (r && (r.grund === 'kein_schluessel' || r.grund === 'demo' || r.grund === 'schluessel_ungueltig')) J.tts = false; throw new Error(r && r.grund || 'stimme'); }
        return jvHuelle(r.audio).then(function (h) { return { b64: r.audio, huelle: h }; });
      });
    });
    anfragen.forEach(function (x) { x.catch(function () {}); });
    var gestartet = false;
    for (var i = 0; i < anfragen.length; i++) {
      var teil;
      try { teil = await anfragen[i]; } catch (e) { if (!gestartet) return false; break; }
      if (nr !== J.sprichNr) return true;                       // inzwischen etwas anderes gesagt
      J.huelle = teil.huelle; J.audioSpricht = true;
      if (!gestartet) { gestartet = true; J.tts = true; jvZustand('spricht'); }
      try { await jvAbspielen(teil.b64, nr); }
      catch (e) {
        J.audioSpricht = false;
        if (nr !== J.sprichNr) return true;
        if (i === 0) {                                          // Ton gesperrt → Hinweis + Browser-Stimme
          J.entsperrt = false;
          toast('Ton ist gesperrt – bitte einmal auf den Bildschirm tippen.');
          return false;
        }
        break;
      }
      if (nr !== J.sprichNr) return true;
    }
    if (nr === J.sprichNr) { J.audioSpricht = false; J.huelle = null; jvFertig(); }
    return true;
  }
  function jvSagenBrowser(text) {
    if (!('speechSynthesis' in window)) { jvFertig(); return; }
    speechSynthesis.cancel();
    // ein einziger Satzfluss statt einzelner Sätze – keine Pausen dazwischen
    var u = new SpeechSynthesisUtterance(text), stimme = jvStimme();
    u.lang = 'de-DE'; if (stimme) u.voice = stimme; u.rate = 0.98; u.pitch = 1.0;
    u.onend = u.onerror = function () { clearInterval(J.weiter); jvFertig(); };
    speechSynthesis.speak(u);
    // Chrome bricht lange Texte nach ~15 s ab – regelmäßig anstupsen
    clearInterval(J.weiter); if (/Chrome/.test(navigator.userAgent) && !/Mobile|Android/.test(navigator.userAgent)) J.weiter = setInterval(function () { if (speechSynthesis.speaking) { speechSynthesis.pause(); speechSynthesis.resume(); } else clearInterval(J.weiter); }, 10000);
  }
  async function jvSagen(text) {
    jvUntertitel(text);
    jvErkennungStop(); jvStopAudio();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    var nr = J.sprichNr = (J.sprichNr || 0) + 1; J.sprichText = text;
    if (J.tts !== false) {
      jvZustand('denkt');
      var ok = false; try { ok = await jvSagenKi(text, nr); } catch (e) { ok = false; }
      if (nr !== J.sprichNr) return;
      if (ok) return;
    }
    jvZustand('spricht');
    jvSagenBrowser(text);
  }
  function jvFertig() { J.ziel = 0; jvZustand('bereit'); if (J.dauerhaft) setTimeout(jvErkennungStart, 350); }

  /* --- Zuhören --- */
  // nur eindeutige Namensformen, solange Alissa selbst spricht (sie soll sich nicht selbst unterbrechen)
  var JV_WECK_STRENG = /\b(alissa|alisa|alyssa|elissa|alissia|jarvis)\b[\s,.!:]*(.*)$/i;
  function jvErkennungStart(einmal, waehrend) {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast('Dieser Browser unterstützt keine Spracheingabe. Bitte Safari oder Chrome verwenden – oder tippen Sie die Frage ein.', true); return; }
    if (J.erkLaeuft || !jvAktiv()) return;
    if ((J.zustand === 'spricht' || J.zustand === 'denkt') && !(waehrend && jvUnterbrechenErlaubt())) return;
    var r = new SR(); J.erk = r;
    r.lang = 'de-DE'; r.interimResults = true; r.continuous = !einmal; r.maxAlternatives = 1;
    r.onstart = function () { J.erkLaeuft = true; if (einmal) jvZustand('hoert'); };
    r.onresult = function (ev) {
      var zwischen = '', final = '';
      for (var i = ev.resultIndex; i < ev.results.length; i++) { var x = ev.results[i][0].transcript; if (ev.results[i].isFinal) final += x; else zwischen += x; }
      var ganz = (final || zwischen).trim();
      if (einmal) { if (ganz) jvIch(ganz); if (final) { r.onend = null; r.stop(); J.erkLaeuft = false; jvFrage(final); } return; }
      if (J.zustand === 'spricht' || J.zustand === 'denkt') {
        var t2 = JV_WECK_STRENG.exec(ganz);
        if (!t2 || JV_WECK_STRENG.test(J.sprichText || '')) return;   // nichts – oder sie sagt gerade selbst ihren Namen
        jvUnterbrechen();
        if (!final) { jvIch(t2[2]); return; }                          // Rest der Frage kommt gleich
      }
      var treffer = /\b(alissa|alisa|alyssa|elisa|elissa|alissia|alicia|melissa|jarvis|javis|dschawis|tschawis|service)\b[\s,.!:]*(.*)$/i.exec(ganz);
      if (treffer || Date.now() < J.wartetBis) {
        jvZustand('hoert'); jvIch(treffer ? treffer[2] : ganz);
        if (!final) return;
        var befehl = treffer ? treffer[2].trim() : final.trim();
        if (befehl.length < 3) { J.wartetBis = Date.now() + 8000; jvBestaetigen(); return; }
        J.wartetBis = 0; r.onend = null; r.stop(); J.erkLaeuft = false; jvFrage(befehl);
      }
    };
    r.onerror = function (ev) {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        J.dauerhaft = false; jvStatus(); toast('Mikrofon ist nicht erlaubt. Bitte in den Browser-Einstellungen das Mikrofon für diese Seite freigeben.', true);
      }
    };
    r.onend = function () {
      J.erkLaeuft = false;
      if (J.zustand === 'hoert') jvZustand('bereit');
      if (J.dauerhaft && jvAktiv() && J.zustand === 'bereit') setTimeout(jvErkennungStart, 300);
      else if ((J.zustand === 'spricht' || J.zustand === 'denkt') && jvUnterbrechenErlaubt()) setTimeout(function () { jvErkennungStart(false, true); }, 250);
    };
    try { r.start(); } catch (e) { J.erkLaeuft = false; }
  }
  function jvErkennungStop() { if (J.erk) { J.erk.onend = null; try { J.erk.abort(); } catch (e) { /* egal */ } } J.erkLaeuft = false; }
  function jvBestaetigen() {
    // kurzer Ton statt Sprache, damit das Mikrofon offen bleibt
    try {
      var c = jvAudio() || new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(c.destination);
      g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.2, c.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.25);
      o.start(); o.stop(c.currentTime + 0.3);
    } catch (e) { /* egal */ }
    jvUntertitel('Ja?');
  }

  /* --- Wach bleiben, TV-Modus, Automatik --- */
  async function jvWachHalten() {
    if (!('wakeLock' in navigator) || J.wach) return;
    try { J.wach = await navigator.wakeLock.request('screen'); J.wach.addEventListener('release', function () { J.wach = null; }); } catch (e) { /* z. B. Akku-Sparmodus */ }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && J.tv) { jvWachHalten(); if (J.dauerhaft && jvAktiv()) jvErkennungStart(); }
  });
  function jvTv(an) {
    J.tv = an; document.body.classList.toggle('jv-tv', an);
    var d = document.documentElement;
    if (an) {
      window.scrollTo(0, 0); jvWachHalten();
      var f = d.requestFullscreen || d.webkitRequestFullscreen; if (f) { try { var p = f.call(d); if (p && p.catch) p.catch(function () {}); } catch (e) { /* iPhone: kein Vollbild */ } }
      if (!J.dauerhaft && jvErkennungDa()) { J.dauerhaft = true; jvStatus(); }
      if (J.dauerhaft) jvErkennungStart();
    } else {
      if (J.wach) { J.wach.release().catch(function () {}); J.wach = null; }
      var x = document.exitFullscreen || document.webkitExitFullscreen; if (x && (document.fullscreenElement || document.webkitFullscreenElement)) { try { x.call(document); } catch (e) { /* egal */ } }
    }
  }
  function jvAutoBriefing() {
    if (!J.tv || jvEinst().autoBriefing === false || !J.briefings || !J.briefings.length) return;
    var b = J.briefings.filter(function (x) { return x.art === 'morgen' || x.art === 'abend'; })[0]; if (!b) return;
    var gesagt = jvEinst().gesagt || 0;
    if (b.id <= gesagt) return;
    jvEinstSetzen('gesagt', b.id);
    if (Date.now() - new Date(b.erstellt_am).getTime() > 3 * 3600000) return; // nur frische Briefings
    if (J.zustand !== 'bereit') return;
    fanfare(); setTimeout(function () { jvSagen(jvBriefingText()); }, 1200);
  }
  window.addEventListener('hashchange', function () {
    setTimeout(function () {
      if (jvAktiv()) return;
      if (J.tv) jvTv(false);
      jvErkennungStop(); J.sprichNr = (J.sprichNr || 0) + 1; jvStopAudio(); if ('speechSynthesis' in window) speechSynthesis.cancel();
      J.zustand = 'bereit';
    }, 0);
  });
  function jvLeadsMelden(neu) {
    if (!jvAktiv() || jvEinst().leadsSagen === false || J.zustand !== 'bereit') return;
    var namen = neu.map(function (m) { var t = /^(.+?) hat/.exec(m.text || ''); return t ? t[1].split(' ')[0] : ''; }).filter(Boolean);
    setTimeout(function () { jvSagen(namen.length ? 'Glückwunsch! Neuer Lead von ' + jvListe(namen.slice(0, 3)) + '.' : 'Glückwunsch, ein neuer Lead ist eingegangen.'); }, 1400);
  }


  /* Gesicht aus einem Foto (Helligkeitsraster aus einstellungen.jarvis_gesicht, nur Admins).
     Mund öffnet sich beim Sprechen (Unterkiefer wird nach unten verschoben), Augen blinzeln. */
  function jvMundZiel(ms) {
    if (J.audioSpricht && J.huelle && J.el) {
      return J.huelle[Math.floor((J.el.currentTime + 0.04) / 0.02)] || 0;
    }
    // ohne Tonzugriff (Browser-Stimme): ruhige Silbenbewegung mit kurzen Pausen
    var t = ms / 1000, silbe = Math.max(0, Math.sin(t * 2 * Math.PI * 3.6));
    var phrase = Math.max(0, Math.sin(t * 2 * Math.PI * 0.31) + 0.35);
    return Math.min(0.7, Math.pow(silbe, 1.4) * 0.6 * Math.min(1, phrase));
  }
  function jvFotoZeichnen(cv) {
    var G = J.gesicht, C = G.c, R = G.r, B = G.b, M = G.m, mu = M.mund;
    cv.style.aspectRatio = C + ' / ' + R;
    var ctx = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
    var W = 0, H = 0, start = performance.now(), letztes = 0, naechstesBlinzeln = 2000, STUFEN = 20;
    var flimmern = new Float32Array(C * R); for (var i = 0; i < flimmern.length; i++) flimmern[i] = Math.random() * 6.28;
    function groesse() { var r = cv.getBoundingClientRect(); if (!r.width) return; W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function wert(r, c) {
      if (r < 0 || r > R - 1) return 0;
      var r0 = Math.floor(r), f = r - r0, a = B[r0 * C + c], b = r0 + 1 < R ? B[(r0 + 1) * C + c] : a;
      return a + (b - a) * f;
    }
    function bild(t) {
      if (!document.getElementById('jv-gesicht')) { J.raf = null; return; }
      J.raf = requestAnimationFrame(bild);
      if (t - letztes < 33) return; letztes = t;
      if (cv.getBoundingClientRect().width !== W) groesse(); if (!W) return;
      var ms = t - start, z = J.zustand;
      J.ziel = z === 'spricht' ? jvMundZiel(ms) : 0;
      J.pegel += (J.ziel - J.pegel) * (J.ziel > J.pegel ? 0.6 : 0.35);
      if (ms > naechstesBlinzeln) { J.blinzeln = 1; naechstesBlinzeln = ms + 2600 + Math.random() * 4200; }
      J.blinzeln = Math.max(0, J.blinzeln - 0.16);
      var zu = Math.sin(Math.min(1, J.blinzeln) * Math.PI);               // 0 offen … 1 geschlossen
      var auf = J.pegel * 1.7;                                             // Mundöffnung in Rasterzeilen (stufenlos)
      var farbe = z === 'hoert' ? [150, 222, 255] : z === 'denkt' ? [205, 178, 255] : [236, 200, 110];
      var puls = z === 'denkt' ? 0.8 + 0.2 * Math.sin(ms / 170) : 1;
      var scan = ((ms / 2600) % 1.5 - 0.25) * R;
      var dx = Math.sin(ms / 2700) * 1.6, dy = Math.sin(ms / 3400) * 1.2;
      var zelle = Math.min(W / C, H / R), ox = (W - zelle * C) / 2 + dx, oy = (H - zelle * R) / 2 + dy;
      var pfade = []; for (var k = 0; k < STUFEN; k++) pfade.push([]);
      var unten = mu.unten || mu.y + 5, breiteK = Math.min(mu.kiefer, mu.rx * 1.9);
      for (var r = 0; r < R; r++) {
        for (var c = 0; c < C; c++) {
          var v = B[r * C + c], yv = 0;
          // Lippen öffnen sich: Unterlippe geht voll mit, das Kinn nur halb, darunter läuft es weich aus.
          // Wangen bleiben ruhig – so wirkt es wie Sprechen statt wie ein dehnendes Gesicht.
          if (auf > 0.01) {
            var dxm = (c - mu.x), wMund = 1 - Math.pow(dxm / mu.rx, 2), wKiefer = 1 - Math.pow(dxm / breiteK, 2);
            if (r > mu.y && wKiefer > 0) {
              var anteil;
              if (r <= unten + 1) anteil = 1;
              else if (r <= mu.kinn) anteil = 1 - 0.5 * (r - unten - 1) / Math.max(1, mu.kinn - unten - 1);
              else anteil = Math.max(0, 0.5 - (r - mu.kinn) / 12);
              var form = wMund > 0 ? Math.pow(wMund, 0.6) : 0;          // Mitte offen, Mundwinkel fast zu
              var w = r <= unten + 1 ? form : form + (wKiefer * wKiefer - form) * Math.min(1, (r - unten - 1) / 4);
              yv = auf * anteil * Math.max(0, w);
            } else if (r <= mu.y && r > mu.y - 3 && wMund > 0) {
              yv = -auf * 0.15 * Math.pow(wMund, 0.6) * (1 - (mu.y - r) / 3);   // Oberlippe hebt sich leicht
            }
          }
          // Blinzeln: Augenfläche bekommt die Farbe des Lids darüber
          if (zu > 0.02) for (var e = 0; e < M.augen.length; e++) {
            var A = M.augen[e], d = Math.pow((c - A.x) / A.rx, 2) + Math.pow((r - A.y) / A.ry, 2);
            if (d < 1) { var lid = wert(r - A.ry * 1.7, c); v = v + (lid - v) * zu * (1 - d * 0.3); }
          }
          if (v < 0.035) continue;
          if (Math.abs(r - scan) < 2.2) v = Math.min(1, v + 0.22);
          v *= puls * (0.9 + 0.1 * Math.sin(ms / 260 + flimmern[r * C + c]));
          var stufe = Math.min(STUFEN - 1, Math.floor(v * STUFEN));
          pfade[stufe].push(c, r + yv);
        }
      }
      ctx.clearRect(0, 0, W, H);
      for (var s2 = 0; s2 < STUFEN; s2++) {
        var p = pfade[s2]; if (!p.length) continue;
        var tt = (s2 + 0.5) / STUFEN, rad = zelle * (0.13 + 0.37 * Math.pow(tt, 0.6)), f = Math.min(1, 0.22 + tt);
        ctx.fillStyle = 'rgba(' + farbe[0] + ',' + farbe[1] + ',' + farbe[2] + ',' + f.toFixed(3) + ')';
        ctx.beginPath();
        for (var j = 0; j < p.length; j += 2) {
          var x = ox + (p[j] + 0.5) * zelle, y = oy + (p[j + 1] + 0.5) * zelle;
          ctx.moveTo(x + rad, y); ctx.arc(x, y, rad, 0, 6.2832);
        }
        ctx.fill();
      }
    }
    groesse(); J.raf = requestAnimationFrame(bild);
  }
  /* --- Gesicht: Punktraster, gezeichnet auf Canvas (Ersatz ohne Foto) --- */
  function jvZeichnenStarten() {
    if (J.raf) cancelAnimationFrame(J.raf);
    var cv = document.getElementById('jv-gesicht'); if (!cv) return;
    if (J.gesicht) return jvFotoZeichnen(cv);
    var ctx = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
    var W = 0, H = 0, spalten = 44, zeilen = 52, start = performance.now(), naechstesBlinzeln = 2500, rauschen = [];
    for (var i = 0; i < spalten * zeilen; i++) rauschen.push(Math.random());
    function groesse() {
      var r = cv.getBoundingClientRect(); if (!r.width) return;
      W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function ellipse(x, y, cx, cy, rx, ry) { var a = (x - cx) / rx, b = (y - cy) / ry; return a * a + b * b; }
    function bild(t) {
      if (!document.getElementById('jv-gesicht')) { J.raf = null; return; }
      if (cv.getBoundingClientRect().width !== W) groesse();
      var ms = t - start, z = J.zustand;
      if (z === 'spricht' && Math.random() < 0.18) J.ziel = 0.25 + Math.random() * 0.75;
      if (z !== 'spricht') J.ziel = 0;
      J.pegel += (J.ziel - J.pegel) * (J.ziel > J.pegel ? 0.45 : 0.18);
      if (ms > naechstesBlinzeln) { J.blinzeln = 1; naechstesBlinzeln = ms + 2500 + Math.random() * 4000; }
      J.blinzeln = Math.max(0, J.blinzeln - 0.12);
      var auf = 1 - Math.sin(Math.min(1, J.blinzeln) * Math.PI);
      var dreh = Math.sin(ms / 2300) * 0.035 + (z === 'hoert' ? 0.03 : 0), nick = Math.sin(ms / 3100) * 0.02;
      var farbe = z === 'hoert' ? [140, 220, 255] : z === 'denkt' ? [200, 170, 255] : [232, 196, 104];
      var puls = z === 'denkt' ? 0.75 + 0.25 * Math.sin(ms / 180) : 1;
      var scan = ((ms / 2200) % 1.6) - 0.3;
      ctx.clearRect(0, 0, W, H);
      var zelle = Math.min(W / spalten, H / zeilen), ox = (W - zelle * spalten) / 2, oy = (H - zelle * zeilen) / 2;
      for (var r = 0; r < zeilen; r++) {
        for (var c = 0; c < spalten; c++) {
          var x = (c + 0.5) / spalten * 2 - 1, y = ((r + 0.5) / zeilen * 2 - 1) * 1.18;
          var fx = x - dreh, fy = y - nick;
          var breite = 0.74 * (fy > 0.25 ? 1 - 0.5 * Math.pow((fy - 0.25) / 0.85, 2) : 1);
          var kopf = ellipse(fx, fy, 0, -0.02, breite, 0.98);
          var b = 0;
          if (kopf < 1) {
            b = 0.16 + 0.45 * Math.pow(kopf, 3);                       // Rand leuchtet
            b += 0.10 * (1 - Math.abs(fx) / breite) * (fy < 0 ? 1 : 0.6); // leichte Wölbung
            var aug = Math.min(ellipse(fx, fy, -0.3, -0.12, 0.15, 0.08 * auf + 0.008), ellipse(fx, fy, 0.3, -0.12, 0.15, 0.08 * auf + 0.008));
            if (aug < 1) b = 0.95; else if (aug < 1.9) b = Math.max(b, 0.42);
            var braue = Math.min(Math.abs(ellipse(fx, fy, -0.3, -0.18, 0.2, 0.12) - 1), Math.abs(ellipse(fx, fy, 0.3, -0.18, 0.2, 0.12) - 1));
            if (braue < 0.18 && fy < -0.2) b = Math.max(b, 0.6);
            if (Math.abs(fx) < 0.035 && fy > -0.05 && fy < 0.2) b = Math.max(b, 0.45);
            if (ellipse(fx, fy, 0, 0.21, 0.1, 0.03) < 1) b = Math.max(b, 0.5);
            var mundH = 0.018 + J.pegel * 0.11, mund = ellipse(fx, fy, 0, 0.44, 0.24 - J.pegel * 0.04, mundH);
            if (mund < 1) b = J.pegel > 0.12 ? 0.04 : 0.8; else if (mund < 1.8) b = Math.max(b, 0.85);
            if (Math.abs(fy - 0.38) < 0.05 && Math.abs(fx) > 0.32 && Math.abs(fx) < 0.36) b = Math.max(b, 0.3);
          } else if (Math.abs(fx) < 0.3 && fy > 0.85) {
            b = 0.1 * (1 - (fy - 0.85) / 0.35);
          }
          if (b <= 0.02) continue;
          if (Math.abs(y - scan) < 0.06) b = Math.min(1, b + 0.35);
          var n = rauschen[r * spalten + c]; b *= puls * (0.82 + 0.18 * Math.sin(ms / 300 + n * 40));
          var g = zelle * (0.35 + 0.42 * Math.min(1, b));
          ctx.fillStyle = 'rgba(' + farbe[0] + ',' + farbe[1] + ',' + farbe[2] + ',' + Math.min(1, b * 1.1).toFixed(3) + ')';
          ctx.fillRect(ox + c * zelle + (zelle - g) / 2, oy + r * zelle + (zelle - g) / 2, g, g);
        }
      }
      J.raf = requestAnimationFrame(bild);
    }
    groesse(); J.raf = requestAnimationFrame(bild);
  }

  /* ---------- Leitstand: Startseite für Admins ---------- */
  var LS = { punkte: null, laedt: false };
  var WICHTIG = ['fahrzeit', 'feierabend', 'erinnerung'];
  function vLeitstand() {
    if (LS.punkte === null && !LS.laedt && !S.erweiterungFehlt) {
      LS.laedt = true;
      var von = new Date(heuteIso() + 'T00:00:00');
      D.routenPunkte(von.toISOString(), new Date(von.getTime() + 86400000).toISOString())
        .then(function (r) { LS.punkte = r || []; }).catch(function () { LS.punkte = []; })
        .then(function () { LS.laedt = false; if (pfad()[0] === 'admin' && pfad()[1] === 'leitstand') vLeitstand(); });
    }
    var stunde = new Date().getHours();
    var gruss = stunde < 11 ? 'Guten Morgen' : stunde < 18 ? 'Hallo' : 'Guten Abend';
    var wichtig = S.meldungen.filter(function (m) { return WICHTIG.indexOf(m.art) !== -1 && !m.gelesen; });
    var sonstige = S.meldungen.filter(function (m) { return WICHTIG.indexOf(m.art) === -1 && !m.gelesen; }).length;
    var sym = { fahrzeit: 'auto', feierabend: 'uhr', erinnerung: 'telefon' };
    var titel = { fahrzeit: 'Fahrzeit / Überschneidung', feierabend: 'Feierabend?', erinnerung: 'Callcenter' };

    // Team heute aus den Routenpunkten
    var team = {};
    (LS.punkte || []).forEach(function (x) {
      var k = x.nutzer_id || ('crm:' + x.crm_name);
      var t = team[k] = team[k] || { name: rtName(x), anzahl: 0, erste: x.zeit, letzte: x.zeit, nicht: 0 };
      t.anzahl++; if (x.zeit > t.letzte) t.letzte = x.zeit; if (x.zeit < t.erste) t.erste = x.zeit;
      if (x.status === 'niemand_erreicht') t.nicht++;
    });
    var zeilen = Object.keys(team).map(function (k) { return Object.assign({ k: k }, team[k]); })
      .sort(function (a, b) { return b.letzte.localeCompare(a.letzte); });
    var zustand = function (t) {
      var m = (Date.now() - new Date(t.letzte).getTime()) / 60000;
      return m < 20 ? ['ok', 'aktiv'] : m < 120 ? ['warn', 'Pause seit ' + Math.round(m) + ' Minuten'] : ['err', 'Feierabend?'];
    };

    setzen('<section class="ak-hallo"><span class="eyebrow">Leitstand</span><h1>' + gruss + ', ' + esc(S.profil.vorname || name(S.profil)) + '</h1>' +
      '<p>' + (wichtig.length ? wichtig.length + ' wichtige Meldung' + (wichtig.length === 1 ? '' : 'en') + ' offen.' : 'Keine wichtigen Meldungen offen.') +
      (zeilen.length ? ' Heute unterwegs: ' + zeilen.length + ' Mitarbeiter, ' + fmt(zeilen.reduce(function (a, t) { return a + t.anzahl; }, 0)) + ' Häuser.' : '') + '</p></section>' + appKarte('start') +

      '<div class="ak-raster"><section class="ak-karte"><div class="ak-karte-kopf"><h2>Wichtige Meldungen</h2>' +
      (sonstige ? '<a href="#/admin/meldungen">' + sonstige + ' weitere</a>' : '<a href="#/admin/meldungen">Alle Meldungen</a>') + '</div>' +
      (wichtig.length ? '<div class="ak-ls-liste">' + wichtig.map(function (m) {
        return '<div class="ak-ls-meldung ' + m.art + '"><span class="ak-symbol">' + ico(sym[m.art] || 'glocke') + '</span>' +
          '<div class="txt"><small>' + titel[m.art] + ' · ' + relativ(m.erstellt_am) + '</small><p>' + esc(m.text) + '</p></div>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-aktion="meldung-erledigt" data-id="' + esc(m.id) + '">' + ico('haken') + 'Erledigt</button></div>';
      }).join('') + '</div>' : '<p class="ak-leer">Alles ruhig. Fahrzeit-Warnungen, Callcenter-Erinnerungen und „Feierabend“-Hinweise erscheinen hier.</p>') + '</section>' +

      '<section class="ak-karte"><div class="ak-karte-kopf"><h2>Team heute</h2><a href="#/admin/routen">Routen</a></div>' +
      (LS.punkte === null ? '<p class="ak-leer">Wird geladen …</p>' : zeilen.length ? '<ul class="ak-ls-team">' + zeilen.map(function (t) {
        var z = zustand(t);
        return '<li><div><strong>' + esc(t.name) + '</strong><small>' + fmt(t.anzahl) + ' Häuser · ' + rtUhr(t.erste) + '–' + rtUhr(t.letzte) + ' Uhr · ' + fmt(t.nicht) + ' nicht angetroffen</small></div>' +
          '<span class="ak-tag ' + z[0] + '">' + z[1] + '</span></li>';
      }).join('') + '</ul>' : '<p class="ak-leer">Heute hat noch niemand ein Haus in der Gebietsplanung angeklickt.</p>') +
      '<div class="ak-knoepfe"><a class="btn btn-ghost btn-sm" href="#/profil">' + ico('glocke') + 'Lead-Benachrichtigungen</a><a class="btn btn-ghost btn-sm" href="#/admin/callcenter">' + ico('telefon') + 'Callcenter</a><a class="btn btn-ghost btn-sm" href="#/admin/team">' + ico('pokal') + 'Team-Leistung</a></div>' +
      '</section></div>');
  }
  function rtUhr(iso) { return new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); }

  function vUebersicht() {
    if (istAdmin()) return vJarvis();
    var g = gesamtStand();
    var weiter = naechsteLektion();
    var termine = kommendeTermine().slice(0, 3);
    var neueste = S.beitraege.filter(function (b) { return b.art !== 'termin' && b.veroeffentlicht; })
      .sort(function (a, b) { return (b.angeheftet - a.angeheftet) || b.erstellt_am.localeCompare(a.erstellt_am); }).slice(0, 3);
    var stunde = new Date().getHours();
    var gruss = stunde < 11 ? 'Guten Morgen' : stunde < 18 ? 'Hallo' : 'Guten Abend';

    var abrNeu = (S.abrechnungen || []).filter(function (a) { return !a.gesehen_am; });
    setzen(
      (abrNeu.length ? '<a class="ak-abr-hinweis" href="#/abrechnungen"><span class="ak-symbol gold">' + ico('text') + '</span><span><strong>' +
        (abrNeu.length === 1 ? 'Neue Provisionsabrechnung' : abrNeu.length + ' neue Provisionsabrechnungen') + '</strong><small>' +
        esc(abrTitel(abrNeu[0])) + ' – jetzt ansehen</small></span>' + ico('rechts') + '</a>' : '') +
      '<section class="ak-hallo"><span class="eyebrow">Solvera Akademie</span>' +
      '<h1>' + gruss + ', ' + esc(S.profil.vorname || name(S.profil)) + '</h1>' +
      '<p>' + (g.fertig === 0 ? 'Schön, dass du dabei bist. Starte mit der ersten Lektion – sie dauert nur wenige Minuten.'
        : g.fertig === g.gesamt && g.gesamt ? 'Du hast alle Lektionen abgeschlossen. Stark! Neue Inhalte findest du unter Neuigkeiten.'
        : 'Du hast ' + g.fertig + ' von ' + g.gesamt + ' Lektionen abgeschlossen. Mach weiter, wo du aufgehört hast.') + '</p>' +
      (weiter ? '<div class="ak-weiter"><span class="ak-symbol gold">' + ico('play') + '</span><div class="txt"><small>' +
        (S.meinF[weiter.id] ? 'Weiter mit' : 'Als Nächstes') + ' · ' + esc(STUFEN.filter(function (s) { return s.id === weiter.stufe; })[0].name) +
        '</small><strong>' + esc(weiter.titel) + '</strong></div>' +
        '<a class="btn btn-primary" href="#/lektion/' + esc(weiter.id) + '">' + (S.meinF[weiter.id] ? 'Fortsetzen' : 'Starten') + '</a></div>' : '') +
      '</section>' + appKarte('start') + partnerPushKarte('start') +

      '<div class="ak-raster"><div class="ak-spalte">' +
      '<section class="ak-karte"><div class="ak-karte-kopf"><h2>Dein Ausbildungsstand</h2><a href="#/lektionen">Alle Lektionen</a></div>' +
      '<div class="ak-stand"><div class="ak-ring" style="--p:' + g.prozent + '" role="img" aria-label="' + g.prozent + ' Prozent abgeschlossen"><span>' + g.prozent + ' %<small>gesamt</small></span></div>' +
      '<div class="ak-stufen-mini">' + g.stufen.map(function (x) {
        return '<div><div class="zeile"><span>' + x.stufe.name + (stufeOffen(x.stufe.id) ? '' : ' ' + ico('schloss').replace('<svg', '<svg width="13" height="13" style="display:inline;vertical-align:-1px"')) +
          '</span><span>' + x.fertig + ' / ' + x.gesamt + '</span></div>' + balken(x.prozent, x.gesamt && x.fertig === x.gesamt) + '</div>';
      }).join('') + '</div></div></section>' +

      '<section class="ak-karte"><div class="ak-karte-kopf"><h2>Neuigkeiten</h2><a href="#/neuigkeiten">Alle anzeigen</a></div>' +
      (neueste.length ? '<div class="ak-liste">' + neueste.map(beitragKarte).join('') + '</div>' : '<p class="ak-leer">Noch keine Beiträge.</p>') +
      '</section></div>' +

      '<div class="ak-spalte">' + (S.erweiterungFehlt || S.crmFehlt || istAdmin() ? '' : (function () {
        var m = summeCrm(zeitraum(crmVon(S.profil.id), 'monat'));
        return '<section class="ak-karte"><div class="ak-karte-kopf"><h2>Dein Monat</h2><a href="#/dashboard">Dashboard</a></div>' +
          '<div class="ak-heute"><div><b>' + fmt(m.leads) + '</b><span>Leads</span></div><div><b>' + fmt(m.quali) + '</b><span>qualifiziert</span></div><div><b>' + (m.leads ? prozent(m.quote) : '–') + '</b><span>Stornoquote</span></div></div>' +
          '<a class="btn btn-primary btn-full mt-16" href="#/dashboard">' + ico('tacho') + 'Zum Dashboard</a></section>';
      })()) + '<section class="ak-karte"><div class="ak-karte-kopf"><h2>Nächste Termine</h2></div>' +
      (termine.length ? termine.map(function (b) { return terminBlock(b, true); }).join('') : '<p class="ak-leer">Aktuell sind keine Termine geplant.</p>') +
      '</section></div></div>');
  }

  function vLektionen() {
    var html = '<div class="ak-kopf"><div><span class="eyebrow">Ausbildungsplan</span><h1>Deine Lektionen</h1>' +
      '<p>Drei Stufen, Schritt für Schritt. Eine Lektion ist erledigt, sobald du das Video vollständig angesehen hast. Vorspulen zählt nicht.' +
      (NACHEINANDER ? ' Die nächste Stufe öffnet sich, wenn die vorige abgeschlossen ist.' : '') + '</p></div></div>';
    stufenStand().forEach(function (x) {
      var offen = stufeOffen(x.stufe.id);
      var ls = lektionenDer(x.stufe.id);
      if (istAdmin()) ls = S.lektionen.filter(function (l) { return l.stufe === x.stufe.id; }).sort(function (a, b) { return a.reihenfolge - b.reihenfolge; });
      html += '<section class="ak-stufe' + (offen ? '' : ' ak-stufe-zu') + '"><div class="ak-stufe-kopf"><h2>' + x.stufe.name + '</h2>' +
        balken(x.prozent, x.gesamt && x.fertig === x.gesamt) + '<span class="zahl">' + x.fertig + ' von ' + x.gesamt + '</span>' +
        (!offen ? '<span class="ak-tag">' + ico('schloss').replace('<svg', '<svg width="12" height="12"') + 'Noch gesperrt</span>' : '') + '</div>' +
        '<p class="muted small" style="margin:-6px 0 14px">' + x.stufe.text + '</p>' +
        (ls.length ? '<div class="ak-liste">' + ls.map(function (l, i) { return lektionEintrag(l, i + 1, offen); }).join('') + '</div>'
          : '<p class="ak-leer">Für diese Stufe gibt es noch keine Lektionen.</p>') + '</section>';
    });
    setzen(html);
  }

  function lernpunkte(text) {
    var z = String(text || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    if (!z.length) return '';
    return '<ul class="ak-punkte">' + z.map(function (s) { return '<li>' + ico('haken') + '<span>' + esc(s) + '</span></li>'; }).join('') + '</ul>';
  }

  function videoBereich(url) {
    if (V.erkennen(url)) return '<div class="ak-video" id="ak-video"></div>';
    return '<div class="ak-video ak-video-leer"><div>' + ico('video') + '<strong>Video folgt</strong>' +
      '<span class="small">Bis dahin findest du die wichtigsten Punkte unten.</span></div></div>';
  }

  function statusBereich(id, url) {
    var f = S.meinF[id];
    var info = V.erkennen(url);
    if (f && f.abgeschlossen_am) {
      return '<span class="ak-tag ok">' + ico('haken').replace('<svg', '<svg width="13" height="13"') + 'Abgeschlossen am ' + datum(f.abgeschlossen_am) + '</span>';
    }
    if (!info) return '<span class="small muted">Sobald das Video da ist, kannst du diese Lektion abschließen.</span>';
    return balken(f ? f.prozent : 0) + '<span class="zahl">' + (f ? f.prozent : 0) + ' % gesehen</span>' +
      '<span class="small muted" style="flex-basis:100%">Wird automatisch als erledigt markiert, sobald du das Video vollständig angesehen hast. Vorspulen zählt nicht.</span>';
  }

  function playerStarten(inhalt, art) {
    var ziel = document.getElementById('ak-video');
    if (!ziel) return;
    player = V.einbauen(ziel, inhalt.video_url, S.profil.id + '-' + inhalt.id, function (prozent, sek) {
      fortschrittSenden(inhalt.id, art, prozent >= SCHWELLE ? 100 : prozent, sek);
    }, { zeichen: CFG.wasserzeichen ? name(S.profil) + ' · ' + S.profil.email : '', adresse: D.videoAdresse });
  }

  var sendeKette = Promise.resolve();
  function fortschrittSenden(id, art, prozent, sek) {
    if (S.profil.status !== 'aktiv') return Promise.resolve();
    var vorher = S.meinF[id] && S.meinF[id].abgeschlossen_am;
    sendeKette = sendeKette.then(function () {
      return D.fortschrittMelden(S.profil.id, id, art, prozent, sek);
    }).then(function (r) {
      var zeile = r && r[0];
      if (zeile) {
        S.meinF[id] = zeile;
        var i = S.alleF.findIndex(function (x) { return x.nutzer_id === zeile.nutzer_id && x.inhalt_id === id; });
        if (i >= 0) S.alleF[i] = zeile; else S.alleF.push(zeile);
      }
      var st = document.getElementById('ak-lstatus');
      if (st && st.getAttribute('data-id') === id) st.innerHTML = statusBereich(id, st.getAttribute('data-url'));
      if (zeile && zeile.abgeschlossen_am && !vorher) {
        toast(art === 'lektion' ? 'Lektion abgeschlossen – stark!' : 'Als gesehen gespeichert.');
        var w = document.getElementById('ak-weiter-knopf');
        if (w) w.hidden = false;
        kontoZeichnen();
      }
    }).catch(fehlerZeigen);
    return sendeKette;
  }

  function vLektion(id) {
    var l = S.lektionen.filter(function (x) { return x.id === id; })[0];
    if (!l) return vNichtGefunden();
    if (!stufeOffen(l.stufe)) {
      setzen('<div class="ak-zustand"><div class="ico-tile ico-tile-lg">' + ico('schloss') + '</div><h1>Diese Lektion ist noch gesperrt</h1>' +
        '<p>Schließe zuerst die vorige Stufe ab.</p><div class="mt-24"><a class="btn btn-primary" href="#/lektionen">Zu den Lektionen</a></div></div>');
      return;
    }
    var stufe = STUFEN.filter(function (s) { return s.id === l.stufe; })[0];
    var ls = lektionenDer(l.stufe);
    var i = ls.findIndex(function (x) { return x.id === id; });
    var alle = [];
    STUFEN.forEach(function (s) { alle = alle.concat(lektionenDer(s.id)); });
    var gi = alle.findIndex(function (x) { return x.id === id; });
    var zurueck = gi > 0 ? alle[gi - 1] : null;
    var vor = gi >= 0 && gi < alle.length - 1 ? alle[gi + 1] : null;
    var vorOffen = vor && stufeOffen(vor.stufe);

    setzen('<a class="ak-zurueck" href="#/lektionen">' + ico('links') + 'Alle Lektionen</a>' +
      '<div class="ak-raster"><div class="ak-spalte"><div>' + videoBereich(l.video_url) +
      '<div class="ak-lektion-status" id="ak-lstatus" data-id="' + esc(l.id) + '" data-url="' + esc(l.video_url) + '">' + statusBereich(l.id, l.video_url) + '</div></div>' +
      '<div><span class="eyebrow">' + stufe.name + (i >= 0 ? ' · Lektion ' + (i + 1) + ' von ' + ls.length : '') + '</span>' +
      '<h1 class="mt-8" style="font-size:clamp(1.6rem,3.2vw,2.2rem)">' + esc(l.titel) + '</h1>' +
      '<p class="lead mt-16">' + esc(l.beschreibung) + '</p></div>' +
      '<div class="ak-blaettern">' +
      (zurueck ? '<a class="btn btn-ghost" href="#/lektion/' + esc(zurueck.id) + '">' + ico('links') + 'Vorige</a>' : '<span></span>') +
      (vor ? '<a class="btn btn-primary" id="ak-weiter-knopf" href="#/lektion/' + esc(vor.id) + '"' + (vorOffen || fertig(l.id) ? '' : ' hidden') + '>Nächste Lektion' + ico('rechts') + '</a>' : '') +
      '</div></div>' +
      '<div class="ak-spalte"><section class="ak-karte"><h2>Das lernst du</h2>' + (lernpunkte(l.inhalt) || '<p class="ak-leer">–</p>') +
      '<div class="ak-info-liste mt-24"><div><dt>Stufe</dt><dd>' + stufe.name + '</dd></div>' +
      (l.dauer_min ? '<div><dt>Dauer</dt><dd>etwa ' + l.dauer_min + ' Minuten</dd></div>' : '') + '</div>' +
      (istAdmin() ? '<a class="btn btn-ghost btn-sm mt-24" href="#/admin/lektion/' + esc(l.id) + '">' + ico('stift') + 'Bearbeiten</a>' : '') +
      '</section></div></div>');
    playerStarten(l, 'lektion');
  }

  function vNeuigkeiten() {
    var filter = (location.hash.split('?filter=')[1] || 'alle');
    var liste = S.beitraege.filter(function (b) { return filter === 'alle' || b.art === filter; });
    var kommend = filter === 'termin' || filter === 'alle' ? kommendeTermine() : [];
    var rest = liste.filter(function (b) { return kommend.indexOf(b) === -1; })
      .sort(function (a, b) { return (b.angeheftet - a.angeheftet) || b.erstellt_am.localeCompare(a.erstellt_am); });
    var html = '<div class="ak-kopf"><div><span class="eyebrow">Aus dem Team</span><h1>Neuigkeiten</h1>' +
      '<p>Wochenschulungen, Ansagen und Termine wie Teams-Meetings – alles an einem Ort.</p></div></div>' +
      '<div class="ak-filter" role="group" aria-label="Filter">' + [['alle', 'Alle'], ['woche', 'Wochenschulungen'], ['ansage', 'Ansagen'], ['termin', 'Termine']].map(function (x) {
        return '<button type="button" data-aktion="filter" data-wert="' + x[0] + '" aria-pressed="' + (filter === x[0]) + '">' + x[1] + '</button>';
      }).join('') + '</div>';
    if (kommend.length) {
      html += '<section class="ak-karte" style="margin-bottom:22px"><div class="ak-karte-kopf"><h2>Anstehende Termine</h2></div>' +
        kommend.map(function (b) { return terminBlock(b, true); }).join('') + '</section>';
    }
    html += rest.length ? '<div class="ak-liste">' + rest.map(beitragKarte).join('') + '</div>'
      : (kommend.length ? '' : '<p class="ak-leer">Hier ist noch nichts.</p>');
    setzen(html);
    neuigkeitenGesehen();
  }

  function vBeitrag(id) {
    var b = S.beitraege.filter(function (x) { return x.id === id; })[0];
    if (!b) return vNichtGefunden();
    var hatVideo = !!V.erkennen(b.video_url);
    setzen('<a class="ak-zurueck" href="#/neuigkeiten">' + ico('links') + 'Alle Neuigkeiten</a>' +
      '<div class="wrap-narrow" style="padding:0;margin:0 auto">' +
      '<div class="ak-beitrag-kopf"><span class="ak-tag ' + b.art + '">' + ARTEN[b.art] + '</span><span>' + datum(b.erstellt_am) + '</span></div>' +
      '<h1 class="mt-16" style="font-size:clamp(1.6rem,3.2vw,2.3rem)">' + esc(b.titel) + '</h1>' +
      (b.art === 'termin' && b.termin_am ? '<div class="ak-karte mt-24">' + terminBlock(b, false) + '</div>' : '') +
      (hatVideo ? '<div class="mt-24">' + videoBereich(b.video_url) +
        '<div class="ak-lektion-status" id="ak-lstatus" data-id="' + esc(b.id) + '" data-url="' + esc(b.video_url) + '">' + statusBereich(b.id, b.video_url) + '</div></div>' : '') +
      (b.text ? '<div class="ak-textblock mt-24">' + esc(b.text) + '</div>' : '') +
      (istAdmin() ? '<a class="btn btn-ghost btn-sm mt-32" href="#/admin/beitrag/' + esc(b.id) + '">' + ico('stift') + 'Bearbeiten</a>' : '') +
      '</div>');
    if (hatVideo) playerStarten(b, 'beitrag');
  }

  function vProfil() {
    var p = S.profil;
    setzen('<div class="ak-kopf"><div><span class="eyebrow">Dein Konto</span><h1>Profil</h1></div></div>' +
      '<div class="ak-raster"><div class="ak-spalte">' +
      '<section class="ak-karte"><h2>Deine Angaben</h2><form class="ak-formular mt-16" data-form="profil" novalidate><div class="form-grid">' +
      feld('vorname', 'Vorname', 'text', 'value="' + esc(p.vorname) + '" required') +
      feld('nachname', 'Nachname', 'text', 'value="' + esc(p.nachname) + '" required') +
      feld('telefon', 'Telefon', 'tel', 'value="' + esc(p.telefon) + '"') +
      feld('region', 'Stadt / Region', 'text', 'value="' + esc(p.region) + '"') +
      '</div><div class="form-msg err" role="alert"></div><div><button class="btn btn-primary" type="submit">Speichern</button></div></form></section>' +
      '<section class="ak-karte"><h2>Passwort ändern</h2><form class="ak-formular mt-16" data-form="neues-passwort" novalidate><div class="form-grid">' +
      pwFeld('passwort', 'Neues Passwort', 'autocomplete="new-password" required') +
      pwFeld('passwort2', 'Wiederholen', 'autocomplete="new-password" required') +
      '</div><div class="form-msg err" role="alert"></div><div><button class="btn btn-ghost" type="submit">Passwort ändern</button></div></form></section>' +
      '</div><div class="ak-spalte">' + appKarte('profil') + leadKarte() + partnerPushKarte('profil') + '<section class="ak-karte"><h2>Konto</h2><dl class="ak-info-liste mt-16">' +
      '<div><dt>E-Mail</dt><dd>' + esc(p.email) + '</dd></div>' +
      '<div><dt>Rolle</dt><dd>' + (p.rolle === 'admin' ? 'Admin' : 'Vertriebspartner') + '</dd></div>' +
      '<div><dt>Dabei seit</dt><dd>' + datum(p.erstellt_am) + '</dd></div></dl>' +
      '<button class="btn btn-ghost btn-full mt-24" type="button" data-aktion="abmelden">' + ico('raus') + 'Abmelden</button></section></div></div>');
  }

  function vNichtGefunden() {
    setzen('<div class="ak-zustand"><h1>Nicht gefunden</h1><p>Diesen Inhalt gibt es nicht (mehr).</p>' +
      '<div class="mt-24"><a class="btn btn-primary" href="#/">Zur Übersicht</a></div></div>');
  }

  /* =======================================================================
     ANSICHTEN – Admin
     ======================================================================= */
  function partnerZeilen() {
    return S.profile.filter(function (p) { return p.rolle !== 'admin'; }).map(function (p) {
      var g = gesamtStand(p.id);
      var eigene = S.alleF.filter(function (f) { return f.nutzer_id === p.id; });
      var letzte = eigene.reduce(function (m, f) { return f.aktualisiert_am > m ? f.aktualisiert_am : m; }, p.letzte_aktivitaet || '');
      var wochen = eigene.filter(function (f) { return f.art === 'beitrag' && f.abgeschlossen_am; }).length;
      return { p: p, g: g, letzte: letzte || null, wochen: wochen };
    });
  }

  var tabelle = { suche: '', status: 'alle', sort: 'neu' };

  function vAdmin() {
    var zeilen = partnerZeilen();
    var aktive = zeilen.filter(function (z) { return z.p.status === 'aktiv'; });
    var wartend = zeilen.filter(function (z) { return z.p.status === 'wartend'; });
    var schnitt = aktive.length ? Math.round(aktive.reduce(function (a, z) { return a + z.g.prozent; }, 0) / aktive.length) : 0;
    var woche = Date.now() - 7 * 86400000;
    var abschluesse = S.alleF.filter(function (f) { return f.abgeschlossen_am && new Date(f.abgeschlossen_am).getTime() > woche; }).length;

    var html = '<div class="ak-kopf"><div><span class="eyebrow">Admin</span><h1>Ausbildungsstand</h1>' +
      '<p>Wer steht wo? Klicke auf einen Partner für alle Details.</p></div>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="csv">' + ico('laden') + 'Als CSV exportieren</button></div>' +
      '<div class="ak-kennzahlen">' +
      '<div class="ak-kennzahl"><div class="v">' + aktive.length + '</div><div class="k">aktive Partner</div></div>' +
      '<div class="ak-kennzahl"><div class="v">' + wartend.length + '</div><div class="k">warten auf Freischaltung</div></div>' +
      '<div class="ak-kennzahl"><div class="v">' + schnitt + ' %</div><div class="k">Durchschnittlicher Ausbildungsstand</div></div>' +
      '<div class="ak-kennzahl"><div class="v">' + abschluesse + '</div><div class="k">Abschlüsse in 7 Tagen</div></div></div>';

    if (wartend.length) {
      html += '<section class="ak-karte ak-warteliste" style="margin-bottom:22px"><div class="ak-karte-kopf"><h2>Neue Registrierungen</h2></div><div class="ak-liste">' +
        wartend.map(function (z) {
          return '<div class="ak-eintrag"><span class="ak-avatar">' + esc(initialen(z.p)) + '</span><div class="txt"><strong>' + esc(name(z.p)) + '</strong>' +
            '<p>' + esc(z.p.email) + (z.p.telefon ? ' · ' + esc(z.p.telefon) : '') + (z.p.region ? ' · ' + esc(z.p.region) : '') + '</p>' +
            '<div class="meta"><span>registriert ' + relativ(z.p.erstellt_am) + '</span></div></div>' +
            '<div class="ak-knoepfe"><button class="btn btn-primary btn-sm" type="button" data-aktion="status" data-id="' + esc(z.p.id) + '" data-wert="aktiv">Freischalten</button>' +
            '<button class="btn btn-ghost btn-sm ak-gefahr" type="button" data-aktion="status" data-id="' + esc(z.p.id) + '" data-wert="gesperrt">Ablehnen</button></div></div>';
        }).join('') + '</div></section>';
    }

    html += '<div class="ak-werkzeug"><input class="input" type="search" placeholder="Name, E-Mail oder Region suchen" data-tabelle="suche" value="' + esc(tabelle.suche) + '" aria-label="Partner suchen">' +
      '<select class="select" data-tabelle="status" aria-label="Status">' + [['alle', 'Alle Status'], ['aktiv', 'Aktiv'], ['wartend', 'Wartend'], ['gesperrt', 'Gesperrt']].map(function (x) {
        return '<option value="' + x[0] + '"' + (tabelle.status === x[0] ? ' selected' : '') + '>' + x[1] + '</option>';
      }).join('') + '</select>' +
      '<select class="select" data-tabelle="sort" aria-label="Sortierung">' + [['neu', 'Neueste zuerst'], ['name', 'Name'], ['stand', 'Ausbildungsstand'], ['aktiv', 'Letzte Aktivität']].map(function (x) {
        return '<option value="' + x[0] + '"' + (tabelle.sort === x[0] ? ' selected' : '') + '>' + x[1] + '</option>';
      }).join('') + '</select></div><div id="ak-tabelle"></div>';
    setzen(html);
    tabelleZeichnen();
  }

  function tabelleZeichnen() {
    var ziel = document.getElementById('ak-tabelle');
    if (!ziel) return;
    var q = tabelle.suche.toLowerCase();
    var z = partnerZeilen().filter(function (x) {
      if (tabelle.status !== 'alle' && x.p.status !== tabelle.status) return false;
      return !q || [name(x.p), x.p.email, x.p.region].join(' ').toLowerCase().indexOf(q) !== -1;
    });
    z.sort({
      neu: function (a, b) { return b.p.erstellt_am.localeCompare(a.p.erstellt_am); },
      name: function (a, b) { return name(a.p).localeCompare(name(b.p), 'de'); },
      stand: function (a, b) { return b.g.prozent - a.g.prozent; },
      aktiv: function (a, b) { return (b.letzte || '').localeCompare(a.letzte || ''); }
    }[tabelle.sort]);
    if (!z.length) { ziel.innerHTML = '<p class="ak-leer">Keine Partner gefunden.</p>'; return; }
    ziel.innerHTML = '<div class="ak-tabelle-rahmen"><table class="ak-tabelle"><thead><tr>' +
      '<th>Partner</th><th>Region</th><th>Stufe</th><th>Fortschritt</th><th>Starter · Fortg. · Profi</th><th>Wochenschulungen</th><th>Zuletzt aktiv</th><th>Status</th></tr></thead><tbody>' +
      z.map(function (x) {
        var st = { aktiv: '<span class="ak-tag ok">Aktiv</span>', wartend: '<span class="ak-tag warn">Wartend</span>', gesperrt: '<span class="ak-tag err">Gesperrt</span>' }[x.p.status];
        return '<tr class="klickbar" data-aktion="partner" data-id="' + esc(x.p.id) + '" tabindex="0">' +
          '<td class="name"><strong>' + esc(name(x.p)) + '</strong><small>' + esc(x.p.email) + '</small></td>' +
          '<td>' + esc(x.p.region || '–') + '</td>' +
          '<td class="nowrap">' + esc(x.g.aktuell) + '</td>' +
          '<td><div class="row gap-8" style="flex-wrap:nowrap">' + balken(x.g.prozent, x.g.prozent === 100) + '<span class="zahlen">' + x.g.prozent + ' %</span></div></td>' +
          '<td><div class="ak-stufen-zellen" title="' + x.g.stufen.map(function (s) { return s.stufe.name + ': ' + s.fertig + '/' + s.gesamt; }).join(', ') + '">' +
          x.g.stufen.map(function (s) { return '<i class="' + (s.gesamt && s.fertig === s.gesamt ? 'voll' : '') + '"><b style="width:' + s.prozent + '%"></b></i>'; }).join('') + '</div></td>' +
          '<td class="zahlen">' + x.wochen + '</td>' +
          '<td class="zahlen">' + relativ(x.letzte) + '</td>' +
          '<td>' + st + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function vPartner(id) {
    var p = S.profile.filter(function (x) { return x.id === id; })[0];
    if (!p) return vNichtGefunden();
    var g = gesamtStand(p.id);
    var eigene = {};
    S.alleF.forEach(function (f) { if (f.nutzer_id === p.id) eigene[f.inhalt_id] = f; });
    var wochen = S.beitraege.filter(function (b) { return b.art === 'woche'; });
    var zusagen = kommendeTermine().filter(function (b) {
      return S.zusagen.some(function (z) { return z.beitrag_id === b.id && z.nutzer_id === p.id; });
    });
    function statusZelle(f) {
      if (!f) return '<span class="ak-tag">Offen</span>';
      if (f.abgeschlossen_am) return '<span class="ak-tag ok">Erledigt</span>';
      return '<span class="ak-tag warn">' + f.prozent + ' %</span>';
    }
    var html = '<a class="ak-zurueck" href="#/admin">' + ico('links') + 'Alle Partner</a>' +
      '<div class="ak-kopf"><div class="row gap-16" style="flex-wrap:nowrap"><span class="ak-avatar" style="width:54px;height:54px;font-size:1.1rem">' + esc(initialen(p)) + '</span>' +
      '<div><h1 style="margin:0">' + esc(name(p)) + '</h1><p style="margin-top:2px">' + esc(g.aktuell === 'Abgeschlossen' ? 'Alle Stufen abgeschlossen' : 'Aktuelle Stufe: ' + g.aktuell) + ' · ' + g.prozent + ' % gesamt</p></div></div>' +
      '<div class="ak-knoepfe" style="margin:0">' +
      '<a class="btn btn-ghost btn-sm" href="#/admin/leistung/' + esc(p.id) + '">' + ico('tacho') + 'Leistung</a>' +
      (p.rolle !== 'admin' ? '<span class="ak-rechte" title="Zusätzlich sichtbar für diesen Partner">Darf sehen:' + [['team', 'Team'], ['routen', 'Routen']].map(function (r) {
        return '<label class="ak-schalter"><input type="checkbox" data-recht="' + r[0] + '" data-id="' + esc(p.id) + '"' + ((p.rechte || []).indexOf(r[0]) !== -1 ? ' checked' : '') + '> ' + r[1] + '</label>';
      }).join('') + '</span>' : '') +
      (p.status !== 'aktiv' ? '<button class="btn btn-primary btn-sm" type="button" data-aktion="status" data-id="' + esc(p.id) + '" data-wert="aktiv">Freischalten</button>' : '') +
      (p.status !== 'gesperrt' ? '<button class="btn btn-ghost btn-sm ak-gefahr" type="button" data-aktion="status" data-id="' + esc(p.id) + '" data-wert="gesperrt">Sperren</button>' : '') +
      '</div></div>' +
      '<div class="ak-raster"><div class="ak-spalte">';
    g.stufen.forEach(function (s) {
      var ls = lektionenDer(s.stufe.id);
      html += '<section class="ak-karte"><div class="ak-karte-kopf"><h2>' + s.stufe.name + '</h2><span class="zahlen small">' + s.fertig + ' / ' + s.gesamt + '</span></div>' +
        (ls.length ? '<div class="ak-tabelle-rahmen"><table class="ak-tabelle"><thead><tr><th>Lektion</th><th>Status</th><th>Begonnen</th><th>Abgeschlossen</th></tr></thead><tbody>' +
          ls.map(function (l) {
            var f = eigene[l.id];
            return '<tr><td>' + esc(l.titel) + '</td><td>' + statusZelle(f) + '</td><td class="zahlen">' + (f ? datum(f.begonnen_am, true) : '–') +
              '</td><td class="zahlen">' + (f && f.abgeschlossen_am ? datum(f.abgeschlossen_am, true) : '–') + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<p class="ak-leer">Keine Lektionen.</p>') + '</section>';
    });
    html += '<section class="ak-karte"><div class="ak-karte-kopf"><h2>Wochenschulungen</h2></div>' +
      (wochen.length ? '<div class="ak-tabelle-rahmen"><table class="ak-tabelle"><thead><tr><th>Video</th><th>Status</th><th>Gesehen am</th></tr></thead><tbody>' +
        wochen.map(function (b) {
          var f = eigene[b.id];
          return '<tr><td>' + esc(b.titel) + '</td><td>' + statusZelle(f) + '</td><td class="zahlen">' + (f && f.abgeschlossen_am ? datum(f.abgeschlossen_am, true) : '–') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="ak-leer">Noch keine Wochenschulungen.</p>') + '</section>';

    html += '</div><div class="ak-spalte"><section class="ak-karte"><h2>Kontakt</h2><dl class="ak-info-liste mt-16">' +
      '<div><dt>E-Mail</dt><dd><a class="ak-link" href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a></dd></div>' +
      '<div><dt>Telefon</dt><dd>' + (p.telefon ? '<a class="ak-link" href="tel:' + esc(p.telefon.replace(/[^\d+]/g, '')) + '">' + esc(p.telefon) + '</a>' : '–') + '</dd></div>' +
      '<div><dt>Region</dt><dd>' + esc(p.region || '–') + '</dd></div>' +
      '<div><dt>Registriert</dt><dd>' + datum(p.erstellt_am) + '</dd></div>' +
      '<div><dt>Zuletzt aktiv</dt><dd>' + relativ(partnerZeilen().filter(function (z) { return z.p.id === p.id; })[0].letzte) + '</dd></div>' +
      '<div><dt>Status</dt><dd>' + esc(p.status) + '</dd></div></dl></section>' +
      '<section class="ak-karte"><h2>Zusagen zu Terminen</h2>' +
      (zusagen.length ? '<ul class="ak-punkte">' + zusagen.map(function (b) { return '<li>' + ico('kalender') + '<span>' + esc(b.titel) + '<br><small class="muted">' + esc(terminText(b)) + '</small></span></li>'; }).join('') + '</ul>'
        : '<p class="ak-leer mt-8">Keine Zusagen zu anstehenden Terminen.</p>') + '</section></div></div>';
    setzen(html);
  }

  function vInhalte() {
    var html = '<div class="ak-kopf"><div><span class="eyebrow">Admin</span><h1>Inhalte pflegen</h1>' +
      '<p>Lektionen des Ausbildungsplans sowie Wochenschulungen, Ansagen und Termine.</p></div>' +
      '<div class="ak-knoepfe" style="margin:0"><a class="btn btn-primary btn-sm" href="#/admin/beitrag/neu?art=woche">' + ico('plus') + 'Wochenschulung</a>' +
      '<a class="btn btn-ghost btn-sm" href="#/admin/beitrag/neu?art=ansage">' + ico('plus') + 'Ansage</a>' +
      '<a class="btn btn-ghost btn-sm" href="#/admin/beitrag/neu?art=termin">' + ico('plus') + 'Termin</a></div></div>';
    var aktive = S.profile.filter(function (p) { return p.rolle !== 'admin' && p.status === 'aktiv'; });
    function gesehenVon(id) { return S.alleF.filter(function (f) { return f.inhalt_id === id && f.abgeschlossen_am && f.nutzer_id !== S.profil.id; }).length; }

    html += '<section class="ak-karte"><div class="ak-karte-kopf"><h2>Beiträge</h2></div>' +
      (S.beitraege.length ? '<div class="ak-tabelle-rahmen"><table class="ak-tabelle"><thead><tr><th>Titel</th><th>Art</th><th>Datum</th><th>Reichweite</th><th></th></tr></thead><tbody>' +
        S.beitraege.map(function (b) {
          var reich = b.art === 'termin' ? S.zusagen.filter(function (z) { return z.beitrag_id === b.id; }).length + ' Zusagen'
            : b.art === 'woche' ? gesehenVon(b.id) + ' / ' + aktive.length + ' gesehen' : '–';
          return '<tr><td><strong>' + esc(b.titel) + '</strong>' + (!b.veroeffentlicht ? ' <span class="ak-tag warn">Entwurf</span>' : '') + (b.angeheftet ? ' <span class="ak-tag">Angeheftet</span>' : '') + '</td>' +
            '<td><span class="ak-tag ' + b.art + '">' + ARTEN[b.art] + '</span></td>' +
            '<td class="zahlen">' + (b.art === 'termin' && b.termin_am ? datum(b.termin_am, true) : datum(b.erstellt_am)) + '</td>' +
            '<td class="zahlen">' + reich + '</td>' +
            '<td class="nowrap"><a class="btn btn-ghost btn-sm" href="#/admin/beitrag/' + esc(b.id) + '">Bearbeiten</a></td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="ak-leer">Noch keine Beiträge.</p>') + '</section>';

    STUFEN.forEach(function (s) {
      var ls = S.lektionen.filter(function (l) { return l.stufe === s.id; }).sort(function (a, b) { return a.reihenfolge - b.reihenfolge; });
      html += '<section class="ak-karte mt-24"><div class="ak-karte-kopf"><h2>Lektionen · ' + s.name + '</h2>' +
        '<a href="#/admin/lektion/neu?stufe=' + s.id + '">+ Neue Lektion</a></div>' +
        (ls.length ? '<div class="ak-tabelle-rahmen"><table class="ak-tabelle"><thead><tr><th>Nummer</th><th>Titel</th><th>Video</th><th>Abgeschlossen von</th><th></th></tr></thead><tbody>' +
          ls.map(function (l) {
            var info = V.erkennen(l.video_url);
            return '<tr><td class="zahlen">' + l.reihenfolge + '</td><td><strong>' + esc(l.titel) + '</strong>' + (!l.veroeffentlicht ? ' <span class="ak-tag warn">Entwurf</span>' : '') + '</td>' +
              '<td>' + (info ? '<span class="ak-tag ok">' + { speicher: 'Hochgeladen', youtube: 'YouTube', vimeo: 'Vimeo', datei: 'Datei', demo: 'Beispiel' }[info.typ] + '</span>' : '<span class="ak-tag warn">fehlt</span>') + '</td>' +
              '<td class="zahlen">' + gesehenVon(l.id) + ' / ' + aktive.length + '</td>' +
              '<td class="nowrap"><a class="btn btn-ghost btn-sm" href="#/admin/lektion/' + esc(l.id) + '">Bearbeiten</a></td></tr>';
          }).join('') + '</tbody></table></div>' : '<p class="ak-leer">Noch keine Lektionen in dieser Stufe.</p>') + '</section>';
    });
    setzen(html);
  }

  function parameter(n) { var m = location.hash.match(new RegExp('[?&]' + n + '=([^&]+)')); return m ? decodeURIComponent(m[1]) : ''; }

  function speicherName(url) {
    return String(url).replace(/^speicher:/, '').split('/').pop().replace(/^[0-9a-f]{8}-/, '');
  }

  /* Video hochladen oder alternativ einen Link angeben */
  function videoFeld(url) {
    var hoch = String(url || '').indexOf('speicher:') === 0;
    return '<div class="field"><label for="video_datei">Video</label>' +
      '<div class="ak-upload"><input type="file" id="video_datei" accept="video/mp4,video/webm,video/quicktime,video/x-m4v" hidden>' +
      '<input type="hidden" name="video_pfad" id="video_pfad" value="' + (hoch ? esc(url.slice(9)) : '') + '">' +
      '<button class="btn btn-outline btn-sm" type="button" data-aktion="video-waehlen">' + ico('laden').replace('M12 3v12M7 10l5 5 5-5', 'M12 15V3M7 8l5-5 5 5') + (hoch ? 'Anderes Video hochladen' : 'Video hochladen') + '</button>' +
      '<span class="info" id="video_info">' + (hoch ? '<strong>Hochgeladen:</strong> ' + esc(speicherName(url)) : 'MP4 vom Handy oder Computer. Liegt privat bei uns und ist nur für freigeschaltete Partner abspielbar.') + '</span>' +
      (hoch ? '<button class="btn btn-ghost btn-sm ak-gefahr" type="button" data-aktion="video-entfernen">Entfernen</button>' : '') +
      '<div class="ak-balken" id="video_balken" hidden><i style="width:0%"></i></div></div></div>' +
      '<div class="field" id="video_link_feld"' + (hoch ? ' hidden' : '') + '><label for="video_url"><span class="ak-oder">oder</span> Link zu YouTube oder Vimeo</label>' +
      '<input class="input" id="video_url" name="video_url" type="url" placeholder="https://youtu.be/…" value="' + (hoch ? '' : esc(url)) + '">' +
      '<span class="hilfe">Externe Links lassen sich weitergeben. Für interne Schulungen besser hochladen.</span></div>';
  }
  function videoAusFormular(w) { return w.video_pfad ? 'speicher:' + w.video_pfad : (w.video_url || ''); }

  var hochladenLaeuft = false;
  async function videoHochladen(eingabe) {
    var datei = eingabe.files && eingabe.files[0];
    eingabe.value = '';
    if (!datei) return;
    if (!/^video\//.test(datei.type) && !/\.(mp4|mov|m4v|webm)$/i.test(datei.name)) { toast('Bitte eine Videodatei wählen (am besten MP4).', true); return; }
    var form = eingabe.closest('form');
    var info = document.getElementById('video_info');
    var balken = document.getElementById('video_balken');
    var knopf = form.querySelector('[type=submit]');
    var mb = (datei.size / 1048576).toFixed(0);
    hochladenLaeuft = true; knopf.disabled = true; balken.hidden = false;
    info.innerHTML = '<strong>Lädt hoch …</strong> ' + esc(datei.name) + ' (' + mb + ' MB). Bitte das Fenster offen lassen.';
    try {
      var pfad = await D.videoHochladen(datei, function (anteil) {
        balken.firstChild.style.width = Math.round(anteil * 100) + '%';
        info.innerHTML = '<strong>Lädt hoch … ' + Math.round(anteil * 100) + ' %</strong> ' + esc(datei.name) + ' (' + mb + ' MB)';
      });
      if (!document.body.contains(form)) { D.videoLoeschen(pfad).catch(function () {}); toast('Hochladen abgebrochen: Das Formular wurde verlassen.', true); return; }
      var alt = document.getElementById('video_pfad').value;
      if (alt && alt !== form.getAttribute('data-video-alt')) D.videoLoeschen(alt).catch(function () {});
      document.getElementById('video_pfad').value = pfad;
      document.getElementById('video_url').value = '';
      document.getElementById('video_link_feld').hidden = true;
      info.innerHTML = '<strong>Fertig hochgeladen:</strong> ' + esc(datei.name) + '. Jetzt noch speichern.';
      toast('Video hochgeladen. Bitte noch speichern.');
    } catch (e) {
      balken.hidden = true;
      info.innerHTML = '<strong class="ak-gefahr">Hochladen fehlgeschlagen.</strong> ' + esc(e && e.anzeigen ? e.message : 'Bitte noch einmal versuchen.');
    } finally { hochladenLaeuft = false; knopf.disabled = false; }
  }

  /* Nach dem Speichern: ersetztes oder entferntes Video aus dem Speicher löschen */
  function altesVideoAufraeumen(alt, neu) {
    if (alt && alt.indexOf('speicher:') === 0 && alt !== neu) D.videoLoeschen(alt.slice(9)).catch(function () {});
  }

  function vLektionBearbeiten(id) {
    var neu = id === 'neu';
    var l = neu ? { stufe: parameter('stufe') || 'starter', reihenfolge: lektionenDer(parameter('stufe') || 'starter').length + 1, titel: '', beschreibung: '', inhalt: '', video_url: '', dauer_min: '', veroeffentlicht: true }
      : S.lektionen.filter(function (x) { return x.id === id; })[0];
    if (!l) return vNichtGefunden();
    setzen('<a class="ak-zurueck" href="#/admin/inhalte">' + ico('links') + 'Alle Inhalte</a>' +
      '<div class="ak-kopf"><div><span class="eyebrow">Lektion</span><h1>' + (neu ? 'Neue Lektion' : 'Lektion bearbeiten') + '</h1></div></div>' +
      '<section class="ak-karte" style="max-width:820px"><form class="ak-formular" data-form="lektion" data-id="' + (neu ? '' : esc(l.id)) + '" data-video-alt="' + esc(String(l.video_url || '').replace(/^speicher:/, '')) + '" novalidate>' +
      '<div class="zeile3"><div class="field"><label for="stufe">Stufe</label><select class="select" id="stufe" name="stufe">' +
      STUFEN.map(function (s) { return '<option value="' + s.id + '"' + (l.stufe === s.id ? ' selected' : '') + '>' + s.name + '</option>'; }).join('') + '</select></div>' +
      feld('reihenfolge', 'Reihenfolge', 'number', 'min="1" value="' + esc(l.reihenfolge) + '"') +
      feld('dauer_min', 'Dauer in Minuten', 'number', 'min="0" value="' + esc(l.dauer_min) + '"') + '</div>' +
      feld('titel', 'Titel', 'text', 'required value="' + esc(l.titel) + '"') +
      '<div class="field"><label for="beschreibung">Kurzbeschreibung</label><textarea class="textarea" id="beschreibung" name="beschreibung" style="min-height:80px">' + esc(l.beschreibung) + '</textarea></div>' +
      videoFeld(l.video_url) +
      '<div class="field"><label for="inhalt">Das lernst du (ein Punkt je Zeile)</label><textarea class="textarea" id="inhalt" name="inhalt">' + esc(l.inhalt) + '</textarea></div>' +
      '<label class="ak-schalter"><input type="checkbox" name="veroeffentlicht"' + (l.veroeffentlicht ? ' checked' : '') + '> Veröffentlicht (für Partner sichtbar)</label>' +
      '<div class="form-msg err" role="alert"></div>' +
      '<div class="ak-knoepfe"><button class="btn btn-primary" type="submit">Speichern</button>' +
      (neu ? '' : '<a class="btn btn-ghost" href="#/lektion/' + esc(l.id) + '">Ansehen</a><button class="btn btn-ghost ak-gefahr" type="button" data-aktion="lektion-loeschen" data-id="' + esc(l.id) + '">Löschen</button>') +
      '</div></form></section>');
  }

  function vBeitragBearbeiten(id) {
    var neu = id === 'neu';
    var b = neu ? { art: parameter('art') || 'woche', titel: '', text: '', video_url: '', termin_am: null, termin_dauer_min: 60, meeting_link: '', angeheftet: false, veroeffentlicht: true }
      : S.beitraege.filter(function (x) { return x.id === id; })[0];
    if (!b) return vNichtGefunden();
    setzen('<a class="ak-zurueck" href="#/admin/inhalte">' + ico('links') + 'Alle Inhalte</a>' +
      '<div class="ak-kopf"><div><span class="eyebrow">Beitrag</span><h1>' + (neu ? 'Neuer Beitrag' : 'Beitrag bearbeiten') + '</h1>' +
      '<p>Neue Beiträge erscheinen bei allen Partnern unter Neuigkeiten mit dem Hinweis „Neu“.</p></div></div>' +
      '<section class="ak-karte" style="max-width:820px"><form class="ak-formular" data-form="beitrag" data-id="' + (neu ? '' : esc(b.id)) + '" data-video-alt="' + esc(String(b.video_url || '').replace(/^speicher:/, '')) + '" novalidate>' +
      '<div class="field"><label for="art">Art</label><select class="select" id="art" name="art" data-aktion-change="art">' +
      Object.keys(ARTEN).map(function (k) { return '<option value="' + k + '"' + (b.art === k ? ' selected' : '') + '>' + ARTEN[k] + '</option>'; }).join('') + '</select></div>' +
      feld('titel', 'Titel', 'text', 'required value="' + esc(b.titel) + '" placeholder="' + ({ woche: 'z. B. Wochenschulung KW 45: Einwandbehandlung', ansage: 'z. B. Neue Gebiete freigegeben', termin: 'z. B. Teams-Meeting: Wochenstart' }[b.art]) + '"') +
      '<div class="field"><label for="text">Text</label><textarea class="textarea" id="text" name="text">' + esc(b.text) + '</textarea></div>' +
      '<div data-nur="woche ansage" class="ak-formular">' + videoFeld(b.video_url) + '</div>' +
      '<div class="zeile3" data-nur="termin"><div class="field" style="grid-column:span 2"><label for="termin_am">Datum und Uhrzeit</label><input class="input" id="termin_am" name="termin_am" type="datetime-local" value="' + esc(fuerEingabe(b.termin_am)) + '"></div>' +
      feld('termin_dauer_min', 'Dauer in Minuten', 'number', 'min="5" value="' + esc(b.termin_dauer_min || 60) + '"') + '</div>' +
      '<div class="field" data-nur="termin"><label for="meeting_link">Link zum Meeting (Teams, Zoom …)</label><input class="input" id="meeting_link" name="meeting_link" type="url" placeholder="https://teams.microsoft.com/l/meetup-join/…" value="' + esc(b.meeting_link) + '"></div>' +
      '<label class="ak-schalter"><input type="checkbox" name="angeheftet"' + (b.angeheftet ? ' checked' : '') + '> Oben anheften</label>' +
      '<label class="ak-schalter"><input type="checkbox" name="veroeffentlicht"' + (b.veroeffentlicht ? ' checked' : '') + '> Veröffentlicht (für Partner sichtbar)</label>' +
      '<div class="form-msg err" role="alert"></div>' +
      '<div class="ak-knoepfe"><button class="btn btn-primary" type="submit">' + (neu ? 'Veröffentlichen' : 'Speichern') + '</button>' +
      (neu ? '' : '<a class="btn btn-ghost" href="#/beitrag/' + esc(b.id) + '">Ansehen</a><button class="btn btn-ghost ak-gefahr" type="button" data-aktion="beitrag-loeschen" data-id="' + esc(b.id) + '">Löschen</button>') +
      '</div></form></section>');
    artFelder(b.art);
  }

  function artFelder(art) {
    Array.prototype.forEach.call(main.querySelectorAll('[data-nur]'), function (el) {
      el.hidden = el.getAttribute('data-nur').split(' ').indexOf(art) === -1;
    });
  }

  function vMeldungen() {
    var sym = { bewerbung: 'nutzer', registrierung: 'nutzer', abgeschlossen: 'haken', stufe: 'stern', antwort: 'brief', fahrzeit: 'auto', erinnerung: 'telefon', feierabend: 'uhr', abrechnung: 'text', erfolg: 'pokal' };
    var kannDesktop = window.Notification && Notification.permission === 'default';
    setzen('<div class="ak-kopf"><div><span class="eyebrow">Admin</span><h1>Meldungen</h1>' +
      '<p>Neue Registrierungen und abgeschlossene Videos. Per E-Mail kommen sie, sobald der Mail-Versand eingerichtet ist (siehe Anleitung).</p></div>' +
      (kannDesktop ? '<button class="btn btn-ghost btn-sm" type="button" data-aktion="desktop">' + ico('glocke') + 'Desktop-Hinweise einschalten</button>' : '') + '</div>' +
      '<section class="ak-karte">' + (S.meldungen.length ? S.meldungen.map(function (m) {
        var p = S.profile.filter(function (x) { return x.id === m.nutzer_id; })[0];
        return '<div class="ak-meldung' + (m.gelesen ? '' : ' ungelesen') + '"><span class="ak-symbol ' + (m.art === 'abgeschlossen' ? 'fertig' : m.art === 'stufe' ? 'gold' : 'laeuft') + '">' + ico(sym[m.art] || 'glocke') + '</span>' +
          '<div class="txt">' + (p ? '<a href="#/admin/partner/' + esc(p.id) + '">' + esc(m.text) + '</a>' : m.art === 'bewerbung' ? '<a href="#/admin/bewerber">' + esc(m.text) + '</a>' : esc(m.text)) + '<small>' + relativ(m.erstellt_am) + ' · ' + datum(m.erstellt_am, true) + '</small></div></div>';
      }).join('') : '<p class="ak-leer">Noch keine Meldungen.</p>') + '</section>');
    if (ungeleseneMeldungen()) {
      D.meldungenGelesen().then(function () {
        S.meldungen.forEach(function (m) { m.gelesen = true; });
        navZeichnen();
      }).catch(function () { /* egal */ });
    }
  }

  /* =======================================================================
     BEWERBER – Bewerbungen aus dem Formular auf bewerben.html
     ======================================================================= */
  var BEW_STATUS = { neu: 'Neu', kontaktiert: 'Kontaktiert', eingeladen: 'Zum Gespräch eingeladen', eingestellt: 'Eingestellt', abgesagt: 'Abgesagt' };
  var BEW_TAG = { neu: 'neu', kontaktiert: 'warn', eingeladen: 'termin', eingestellt: 'ok', abgesagt: '' };
  var BEW = { filter: '' };
  function bewNeu() { return istAdmin() && S.bewerber ? S.bewerber.filter(function (b) { return b.status === 'neu' && !b.geloescht_am; }).length : 0; }

  function vBewerber() {
    if (S.bewFehlt) {
      return setzen('<div class="ak-kopf"><div><span class="eyebrow">Admin</span><h1>Bewerber</h1></div></div>' +
        '<div class="ak-hinweis">Die Datenbank-Erweiterung <code>supabase/erweiterung-bewerber.sql</code> ist noch nicht eingespielt. ' +
        'Einmal im SQL Editor ausführen, dann landen alle Bewerbungen von der Website automatisch hier.</div>');
    }
    var korb = (S.bewerber || []).filter(function (b) { return b.geloescht_am; });
    var alle = (S.bewerber || []).filter(function (b) { return !b.geloescht_am; });
    var imKorb = BEW.filter === 'papierkorb';
    var liste = imKorb ? korb : alle.filter(function (b) { return !BEW.filter || b.status === BEW.filter; });
    var zahl = function (st) { return alle.filter(function (b) { return b.status === st; }).length; };
    setzen('<div class="ak-kopf"><div><span class="eyebrow">Admin</span><h1>Bewerber</h1>' +
      '<p>Jede Bewerbung über das Formular auf der Website landet automatisch hier – ohne E-Mail, ohne WhatsApp.</p></div>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="bew-neu">' + ico('laden') + 'Aktualisieren</button></div>' +
      '<section class="ak-karte"><div class="ak-karte-kopf"><h2>' + alle.length + (alle.length === 1 ? ' Bewerbung' : ' Bewerbungen') +
      (zahl('neu') ? ' · <span class="accent">' + zahl('neu') + ' neu</span>' : '') + '</h2>' +
      '<select class="select ak-abr-filter" data-bew-filter aria-label="Nach Status filtern"><option value="">Alle</option>' +
      Object.keys(BEW_STATUS).map(function (k) {
        return '<option value="' + k + '"' + (BEW.filter === k ? ' selected' : '') + '>' + BEW_STATUS[k] + ' (' + zahl(k) + ')</option>';
      }).join('') + '<option value="papierkorb"' + (imKorb ? ' selected' : '') + '>Papierkorb (' + korb.length + ')</option></select></div>' +
      (imKorb ? '<p class="tiny mt-8">Gelöschte Bewerbungen bleiben hier, bis Sie sie wiederherstellen oder endgültig löschen.</p>' : '') +
      (liste.length ? '<ul class="ak-abr-admin ak-bewerber' + (imKorb ? ' ak-bew-korb' : '') + '">' + liste.map(function (b) {
        var tel = String(b.telefon || '').replace(/[^0-9+]/g, '');
        return '<li><div><strong>' + esc(b.vorname + ' ' + b.nachname) + '</strong> · ' + esc(b.position) +
          ' <span class="ak-tag ' + (BEW_TAG[b.status] || '') + '">' + esc(BEW_STATUS[b.status] || b.status) + '</span>' +
          '<small>' + esc(b.bundesland) + ' · Vertriebserfahrung: ' + esc(b.erfahrung) + ' · Führerschein: ' + esc(b.fuehrerschein) + '</small>' +
          '<small>eingegangen ' + relativ(b.erstellt_am) + ' · ' + datum(b.erstellt_am, true) +
          (b.geloescht_am ? ' · in den Papierkorb gelegt ' + relativ(b.geloescht_am) : '') + '</small></div>' +
          '<div class="ak-knoepfe">' +
          (imKorb
            ? '<button class="btn btn-primary btn-sm" type="button" data-aktion="bew-zurueck" data-id="' + esc(b.id) + '">Wiederherstellen</button>' +
              '<button class="btn btn-ghost btn-sm ak-gefahr" type="button" data-aktion="bew-endgueltig" data-id="' + esc(b.id) + '">Endgültig löschen</button>'
            : '<a class="btn btn-ghost btn-sm" href="tel:' + esc(tel) + '">' + ico('telefon') + esc(b.telefon) + '</a>' +
          '<a class="btn btn-ghost btn-sm" href="mailto:' + esc(b.email) + '">' + ico('brief') + esc(b.email) + '</a>' +
          '<select class="select ak-bew-status" data-bew-status data-id="' + esc(b.id) + '" aria-label="Status von ' + esc(b.vorname) + '">' +
          Object.keys(BEW_STATUS).map(function (k) { return '<option value="' + k + '"' + (b.status === k ? ' selected' : '') + '>' + BEW_STATUS[k] + '</option>'; }).join('') +
          '</select>' +
          '<button class="btn btn-ghost btn-sm ak-gefahr" type="button" data-aktion="bew-loeschen" data-id="' + esc(b.id) + '">In den Papierkorb</button>') +
          '</div></li>';
      }).join('') + '</ul>'
        : '<p class="ak-leer mt-16">' + (imKorb ? 'Der Papierkorb ist leer.' : alle.length ? 'Keine Bewerbungen mit diesem Status.' : 'Noch keine Bewerbungen. Sobald jemand das Formular auf der Website abschickt, steht die Bewerbung hier.') + '</p>') +
      '</section>');
  }
  async function bewerberNeuLaden() {
    try { S.bewerber = await D.bewerber() || []; S.bewFehlt = false; }
    catch (e) { S.bewFehlt = true; }
  }

  /* =======================================================================
     LEISTUNG – FIFA-Karte, Tageszähler, Kennzahlen, Team
     ======================================================================= */
  /* Sechs Werte der Spielerkarte. auto = wird aus den CRM-Daten
     berechnet, sonst vergibt der Admin den Wert (1–99). */
  var WERTE = [
    ['disziplin', 'DIS', 'Disziplin', true],
    ['leads', 'LEA', 'Leads', true],
    ['einwand', 'EIN', 'Einwandbehandlung', true],
    ['storno', 'STO', 'Stornoquote', true]
  ];
  var ZIELE = Object.assign({ tuerenProTag: 300, leadsProTag: 9, leadsPro100Tueren: 3, stornoquote: 50 }, CFG.ziele || {});
  /* Status im CRM */
  var ST = { quali: 'Qualifiziert', nicht: 'Nicht qualifiziert', neu: 'Neu', bearb: 'In Bearbeitung' };
  var CRM_KATS = [['quali', 'Qualifiziert', 'abs'], ['offen', 'Neu / in Bearbeitung', 'ohne'], ['nicht', 'Nicht qualifiziert', 'nicht']];
  var TUER_KATS = [['geschrieben', 'Lead geschrieben', 'abs'], ['ohne', 'Angetroffen, kein Lead', 'ohne'], ['nichtAn', 'Nicht angetroffen', 'nicht']];

  function heuteIso() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function isoVon(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function tagText(iso, lang) {
    var d = new Date(iso + 'T12:00:00');
    return d.toLocaleDateString('de-DE', lang ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'long', day: '2-digit', month: '2-digit' });
  }

  function zeitraum(liste, art) {
    var jetzt = new Date(), ab;
    if (art === 'heute') ab = heuteIso();
    else if (art === 'woche') { var d = new Date(jetzt); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); ab = isoVon(d); }
    else ab = isoVon(new Date(jetzt.getFullYear(), jetzt.getMonth(), 1));
    return liste.filter(function (b) { return b.datum >= ab; });
  }
  function bewertungVon(id) { return S.bewertungen.filter(function (b) { return b.nutzer_id === id; })[0] || null; }
  function fmt(n) { return Number(n).toLocaleString('de-DE'); }
  function prozent(n) { return String(Math.round(n * 10) / 10).replace('.', ',') + ' %'; }
  function begrenzt(n) { return Math.max(1, Math.min(99, Math.round(n))); }
  function letzteTage(liste, tage) {
    var ab = isoVon(new Date(Date.now() - (tage - 1) * 86400000));
    return liste.filter(function (b) { return b.datum >= ab; });
  }

  /* Alle Werte eines Partners, berechnet aus dem CRM.
     Ziel erreicht = 80 (Gold-Bereich), darüber bis 99. */
  function leistungswerte(id) {
    var bw = bewertungVon(id);
    var l = crmVon(id);
    var c30 = summeCrm(letzteTage(l, 30)), c90 = summeCrm(letzteTage(l, 90));
    var w = {}, info = {};
    WERTE.forEach(function (x) { if (!x[3]) w[x[0]] = bw && bw.werte[x[0]] ? begrenzt(Number(bw.werte[x[0]])) : null; });

    var t30 = summeTueren(letzteTage(tuerenVon(id), 30));
    if (t30.tage) {
      w.disziplin = begrenzt(t30.jeTag / ZIELE.tuerenProTag * 80);
      info.disziplin = 'Im Schnitt ' + fmt(t30.jeTag) + ' Türen pro Arbeitstag (' + fmt(t30.tueren) + ' an ' + t30.tage + ' Tagen, letzte 30 Tage) · Ziel ' + fmt(ZIELE.tuerenProTag);
    } else { w.disziplin = null; info.disziplin = 'Noch keine Türen aus der Gebietsplanung'; }

    if (c30.tage) {
      w.leads = begrenzt(c30.jeTag / ZIELE.leadsProTag * 80);
      info.leads = 'Im Schnitt ' + String(c30.jeTag).replace('.', ',') + ' Leads pro Arbeitstag (' + fmt(c30.leads) + ' an ' + c30.tage + ' Tagen, letzte 30 Tage) · Ziel ' + ZIELE.leadsProTag;
    } else { w.leads = null; info.leads = 'Keine Leads in den letzten 30 Tagen'; }

    /* Einwandbehandlung: Leads (alle, auch Storno) je 100 Türen – nur an Tagen
       mit Türdaten, damit Leads und Türen denselben Zeitraum abdecken */
    var tTage = {}; letzteTage(tuerenVon(id), 30).forEach(function (t) { if (t.tueren) tTage[t.datum] = t.tueren; });
    var tSumme = Object.keys(tTage).reduce(function (a2, k) { return a2 + tTage[k]; }, 0);
    var lSumme = letzteTage(l, 30).filter(function (c) { return tTage[c.datum]; }).reduce(function (a2, c) { return a2 + c.leads; }, 0);
    if (tSumme) {
      var je100 = lSumme / tSumme * 100;
      w.einwand = begrenzt(je100 / ZIELE.leadsPro100Tueren * 80);
      info.einwand = String(Math.round(je100 * 10) / 10).replace('.', ',') + ' Leads pro 100 Türen (' + fmt(lSumme) + ' Leads bei ' + fmt(tSumme) + ' Türen, letzte 30 Tage) · Ziel ' + ZIELE.leadsPro100Tueren + ' (= ' + (ZIELE.leadsPro100Tueren * 3) + ' Leads auf 300 Türen)';
    } else { w.einwand = null; info.einwand = 'Noch keine Türen aus der Gebietsplanung'; }

    if (c90.leads) {
      var q = c90.quote, z = ZIELE.stornoquote;
      /* bis zum Ziel gut (99 → 75), darüber mittelmäßig bis schlecht (75 → 1) */
      w.storno = begrenzt(q <= z ? 99 - 24 * q / z : 75 - (q - z) / (100 - z) * 74);
      info.storno = prozent(q) + ' Storno (' + fmt(c90.stornos) + ' von ' + fmt(c90.leads) + ' Leads nicht qualifiziert oder neu, letzte 90 Tage) · Ziel unter ' + z + ' %';
    } else { w.storno = null; info.storno = 'Noch keine Leads'; }

    var vorhanden = WERTE.filter(function (x) { return w[x[0]] != null; });
    var ovr = vorhanden.length ? Math.round(vorhanden.reduce(function (a, x) { return a + w[x[0]]; }, 0) / vorhanden.length) : 0;
    return { w: w, info: info, bw: bw, ovr: ovr, leer: !vorhanden.length };
  }
  function urteil(wert) {
    if (wert == null) return ['offen', 'Noch offen'];
    return wert >= 75 ? ['gut', 'Gut'] : wert >= 50 ? ['mittel', 'Mittelmäßig'] : ['schlecht', 'Schlecht'];
  }
  function stufeKlasse(L) { return L.leer ? 'leer' : L.ovr >= 75 ? 'gold' : L.ovr >= 65 ? 'silber' : 'bronze'; }

  /* ---------- FIFA-Karte ---------- */
  function fifaKarte(p, L) {
    var stufe = istAdminProfil(p) ? 'ADMIN' : gesamtStand(p.id).aktuell.toUpperCase();
    return '<div class="ak-fifa ' + stufeKlasse(L) + '" role="img" aria-label="Spielerkarte ' + esc(name(p)) + (L.leer ? ', noch keine Werte' : ', Gesamtwert ' + L.ovr) + '">' +
      '<div class="ak-fifa-oben"><div class="ak-fifa-ovr">' + (L.leer ? '–' : L.ovr) + '<small>' + esc(stufe === 'ABGESCHLOSSEN' ? 'PROFI' : stufe) + '</small></div>' +
      '<div class="ak-fifa-logo"><img class="nur-hell" src="' + logoQuelle(true) + '" alt=""><img class="nur-dunkel" src="' + logoQuelle(false) + '" alt=""></div></div>' +
      (fotoVon(p) ? '<img class="ak-fifa-bild ak-fifa-foto" src="' + esc(fotoVon(p)) + '" alt="" width="120" height="120">'
        : '<div class="ak-fifa-bild">' + esc(initialen(p)) + '</div>') +
      '<div class="ak-fifa-name">' + esc((p.nachname || p.vorname || '').toUpperCase()) + '</div>' +
      '<div class="ak-fifa-werte">' + WERTE.map(function (x) {
        return '<div><b>' + (L.w[x[0]] == null ? '–' : L.w[x[0]]) + '</b><span>' + x[2] + '</span></div>';
      }).join('') + '</div></div>';
  }
  function istAdminProfil(p) { return p.rolle === 'admin'; }
  function fotoVon(p) {
    var f = CFG.fotos || {};
    return f[String(p.email || '').toLowerCase()] || '';
  }
  function logoQuelle(hell) {
    var img = document.querySelector('.brand-mark.' + (hell ? 'nur-hell' : 'nur-dunkel'));
    return img ? img.getAttribute('src') : '';
  }

  /* ---------- Netzdiagramm ---------- */
  function radar(L) {
    var g = 300, m = g / 2, r = 100;
    var punkt = function (i, wert) {
      var winkel = -Math.PI / 2 + i * 2 * Math.PI / WERTE.length;
      return [m + Math.cos(winkel) * r * wert / 100, m + Math.sin(winkel) * r * wert / 100];
    };
    var ringe = [20, 40, 60, 80, 100].map(function (st) {
      return '<polygon class="ring" points="' + WERTE.map(function (x, i) { return punkt(i, st).join(','); }).join(' ') + '"/>';
    }).join('');
    var achsen = WERTE.map(function (x, i) { var p = punkt(i, 100); return '<line class="achse" x1="' + m + '" y1="' + m + '" x2="' + p[0] + '" y2="' + p[1] + '"/>'; }).join('');
    var werte = WERTE.map(function (x) { return L.w[x[0]]; });
    var form = L.leer ? '' : '<polygon class="form" points="' + werte.map(function (w, i) { return punkt(i, w || 0).join(','); }).join(' ') + '"/>' +
      werte.map(function (w, i) {
        if (w == null) return '';
        var p = punkt(i, w);
        return '<g class="marke"><circle class="treffer" cx="' + p[0] + '" cy="' + p[1] + '" r="14"><title>' + WERTE[i][2] + ': ' + w + '</title></circle>' +
          '<circle class="punkt" cx="' + p[0] + '" cy="' + p[1] + '" r="4.5"/></g>';
      }).join('');
    var beschriftung = WERTE.map(function (x, i) {
      var p = punkt(i, 124);
      var anker = Math.abs(p[0] - m) < 4 ? 'middle' : p[0] > m ? 'start' : 'end';
      return '<text x="' + p[0] + '" y="' + (p[1] + 4) + '" text-anchor="' + anker + '"><tspan class="kurz">' + x[2] + '</tspan>' +
        '<tspan class="wert" dx="5">' + (werte[i] == null ? '–' : werte[i]) + '</tspan></text>';
    }).join('');
    return '<svg class="ak-radar" viewBox="-100 -8 500 316" role="img" aria-label="Netzdiagramm Stärken und Schwächen: ' +
      WERTE.map(function (x, i) { return x[2] + ' ' + (werte[i] == null ? 'noch offen' : werte[i]); }).join(', ') + '">' +
      ringe + achsen + form + beschriftung + '</svg>';
  }

  /* Stärken = Werte ab 75 (gut), Daran arbeiten = darunter (mittelmäßig/schlecht) */
  function staerkenBlock(L) {
    var punkte = WERTE.map(function (x) {
      return { name: x[2], wert: L.w[x[0]], text: x[3] ? L.info[x[0]] : 'Einschätzung der Vertriebsleitung', auto: !!x[3] };
    });
    var eintrag = function (e) {
      var u = urteil(e.wert);
      return '<li><div class="zeile"><span>' + esc(e.name) + '</span><span class="ak-urteil ' + u[0] + '">' + u[1] + '</span><b>' + (e.wert == null ? '–' : e.wert) + '</b></div>' +
        '<small>' + esc(e.text) + '</small></li>';
    };
    var gut = punkte.filter(function (e) { return e.wert != null && e.wert >= 75; }).sort(function (a, b) { return b.wert - a.wert; });
    var arbeit = punkte.filter(function (e) { return e.wert != null && e.wert < 75; }).sort(function (a, b) { return a.wert - b.wert; });
    var offen = punkte.filter(function (e) { return e.wert == null; });
    return '<div class="ak-sw"><div><h3>' + ico('stern') + 'Stärken</h3>' +
      (gut.length ? '<ul>' + gut.map(eintrag).join('') + '</ul>' : '<p>Noch kein Wert im grünen Bereich (ab 75).</p>') +
      (L.bw && L.bw.staerken ? '<p class="notiz">' + esc(L.bw.staerken) + '</p>' : '') + '</div>' +
      '<div><h3>' + ico('ziel') + 'Daran arbeiten</h3>' +
      (arbeit.length ? '<ul>' + arbeit.map(eintrag).join('') + '</ul>' : '<p>Alles im grünen Bereich.</p>') +
      (L.bw && L.bw.schwaechen ? '<p class="notiz">' + esc(L.bw.schwaechen) + '</p>' : '') + '</div>' +
      (offen.length ? '<p class="tiny">Noch offen: ' + offen.map(function (e) { return esc(e.name); }).join(', ') + '</p>' : '') + '</div>';
  }

  /* ---------- Kennzahlen (CRM) ---------- */
  function kennzahlKachel(titel, c, t) {
    var nichtAn = (t && t.werte && t.werte.niemand_erreicht) || 0;
    return '<div class="ak-kz"><div class="ak-kz-titel">' + titel + '</div>' +
      '<div class="ak-kz-drei">' +
      '<div><b>' + (t && t.tueren ? fmt(t.tueren) : '–') + '</b><span>Türen geklingelt</span></div>' +
      '<div><b>' + fmt(c.leads) + '</b><span>Leads geschrieben</span></div>' +
      '<div><b>' + (t && t.tueren ? fmt(nichtAn) : '–') + '</b><span>nicht angetroffen</span></div></div>' +
      '<dl><div><dt><i class="ak-farbe abs"></i>Qualifiziert</dt><dd>' + fmt(c.quali) + '</dd></div>' +
      '<div><dt><i class="ak-farbe ohne"></i>Neu / in Bearbeitung</dt><dd>' + fmt(c.offen) + '</dd></div>' +
      '<div><dt><i class="ak-farbe nicht"></i>Nicht qualifiziert</dt><dd>' + fmt(c.nicht) + '</dd></div></dl>' +
      '<div class="ak-kz-quoten">' +
      (t && t.tueren ? '<span>Leads pro 100 Türen <b>' + String(Math.round(c.leads / t.tueren * 1000) / 10).replace('.', ',') + '</b></span>' : '') +
      '<span>Stornoquote <b>' + (c.leads ? prozent(c.quote) : '–') + '</b></span>' +
      (c.erreichbar ? '<span>Kunden erreicht <b>' + prozent(c.erreicht / c.erreichbar * 100) + '</b></span>' : '') + '</div></div>';
  }


  /* ---------- Säulendiagramm (gestapelt, letzte 14 Tage) ----------
     kats: [[feld, Bezeichnung, Farbklasse], …] von unten nach oben;
     einheit: Wort für die Summe („Türen“, „Leads“). */
  function tagesDiagramm(liste, kats, einheit) {
    kats = kats || CRM_KATS; einheit = einheit || 'Leads';
    var tage = [];
    for (var i = 13; i >= 0; i--) { var d = new Date(); d.setDate(d.getDate() - i); tage.push(isoVon(d)); }
    var nachTag = {};
    liste.forEach(function (b) { nachTag[b.datum] = b; });
    var reihen = tage.map(function (t) {
      var b = nachTag[t];
      var werte = kats.map(function (k) { return b ? (b[k[0]] || 0) : 0; });
      return { datum: t, werte: werte, leer: !b, summe: werte.reduce(function (x, y) { return x + y; }, 0) };
    });
    var max = Math.max.apply(null, reihen.map(function (r) { return r.summe; }).concat([einheit === 'Türen' ? 10 : 4]));
    var schritt = Math.pow(10, Math.floor(Math.log10(max)));
    [1, 2, 2.5, 5, 10].some(function (f) { if (max / (schritt * f) <= 4) { schritt *= f; return true; } return false; });
    schritt = Math.max(1, schritt);
    var oben = Math.ceil(max / schritt) * schritt;
    /* In echter Breite zeichnen, damit die Schrift nicht mitwächst */
    var B = Math.max(300, Math.min(1100, (main.querySelector('.wrap') || main).clientWidth - 60));
    var H = 240, L = 34, U = 26, O = 8, breite = (B - L) / tage.length, balken = Math.max(10, Math.min(28, breite - 8));
    var y = function (v) { return O + (H - O - U) * (1 - v / oben); };
    var id = 'd' + Math.random().toString(36).slice(2, 7);
    var raster = '';
    for (var v = 0; v <= oben; v += schritt) {
      raster += '<line class="raster' + (v === 0 ? ' basis' : '') + '" x1="' + L + '" x2="' + B + '" y1="' + y(v) + '" y2="' + y(v) + '"/>' +
        '<text class="achse-y" x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + fmt(v) + '</text>';
    }
    var saeulen = reihen.map(function (r, i) {
      var x = L + i * breite + (breite - balken) / 2, basis = y(0), teile = '';
      var gesamtH = basis - y(r.summe);
      if (r.summe) {
        var unten = basis;
        teile += '<clipPath id="' + id + '-' + i + '"><rect x="' + x + '" y="' + y(r.summe) + '" width="' + balken + '" height="' + gesamtH + '" rx="4"/><rect x="' + x + '" y="' + (basis - Math.min(4, gesamtH)) + '" width="' + balken + '" height="' + Math.min(4, gesamtH) + '"/></clipPath><g clip-path="url(#' + id + '-' + i + ')">';
        kats.forEach(function (k, j) {
          var wert = r.werte[j]; if (!wert) return;
          var h = basis - y(wert);
          var luecke = unten < basis ? 2 : 0;
          teile += '<rect class="seg ' + k[2] + '" x="' + x + '" y="' + (unten - h) + '" width="' + balken + '" height="' + Math.max(0, h - luecke) + '"/>';
          unten -= h;
        });
        teile += '</g>';
      }
      var d = new Date(r.datum + 'T12:00:00');
      var label = (i % 2 === (tage.length - 1) % 2) ? '<text class="achse-x" x="' + (x + balken / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + d.getDate() + '.' + (d.getMonth() + 1) + '.</text>' : '';
      return teile + label + '<rect class="treffer" data-tag="' + i + '" x="' + (L + i * breite) + '" y="' + O + '" width="' + breite + '" height="' + (H - O - U) + '"/>';
    }).join('');
    var daten = JSON.stringify({ einheit: einheit, kats: kats, reihen: reihen.map(function (r) { return [tagText(r.datum), r.summe, r.werte, r.leer]; }) });
    return '<div class="ak-diagramm" data-reihen="' + esc(daten) + '">' +
      '<div class="ak-legende">' + kats.slice().reverse().map(function (k) { return '<span><i class="ak-farbe ' + k[2] + '"></i>' + k[1] + '</span>'; }).join('') + '</div>' +
      '<div class="ak-diagramm-flaeche"><svg viewBox="0 0 ' + B + ' ' + H + '" role="img" aria-label="' + einheit + ' pro Tag in den letzten 14 Tagen, gestapelt. Die Zahlen stehen auch in den Kennzahlen.">' +
      raster + saeulen + '</svg><div class="ak-tooltip" hidden></div></div></div>';
  }

  function diagrammHover(e) {
    var t = e.target.closest && e.target.closest('.ak-diagramm .treffer');
    var box = e.target.closest && e.target.closest('.ak-diagramm');
    if (!box) return;
    var tip = box.querySelector('.ak-tooltip');
    if (!t) { tip.hidden = true; return; }
    var D2 = JSON.parse(box.getAttribute('data-reihen'));
    var r = D2.reihen[Number(t.getAttribute('data-tag'))];
    tip.innerHTML = '<strong>' + esc(r[0]) + '</strong>' + (r[3] ? '<span>Keine Daten</span>' :
      '<span>' + fmt(r[1]) + ' ' + esc(D2.einheit) + '</span>' +
      D2.kats.slice().reverse().map(function (k) {
        return '<span><i class="ak-farbe ' + k[2] + '"></i>' + esc(k[1]) + ' <b>' + fmt(r[2][D2.kats.indexOf(k)]) + '</b></span>';
      }).join(''));
    tip.hidden = false;
    var fl = box.querySelector('.ak-diagramm-flaeche').getBoundingClientRect();
    var tr = t.getBoundingClientRect();
    var links = tr.left - fl.left + tr.width / 2;
    tip.style.left = Math.max(8, Math.min(fl.width - tip.offsetWidth - 8, links - tip.offsetWidth / 2)) + 'px';
  }
  document.addEventListener('mousemove', diagrammHover);
  document.addEventListener('click', diagrammHover);
  window.addEventListener('resize', function () {
    Array.prototype.forEach.call(document.querySelectorAll('.ak-tooltip'), function (t) { t.hidden = true; });
  });

  /* ---------- CRM-Zahlen ---------- */
  function crmVon(id) { return S.crmZahlen.filter(function (c) { return c.nutzer_id === id; }); }
  function tuerenVon(id) { return S.tueren.filter(function (t) { return t.nutzer_id === id; }); }
  /* Türen eines Tages aufgeteilt: geschrieben (Leads des Tages), nicht angetroffen, Rest */
  function tuerTage(id) {
    var leadsAm = {};
    crmVon(id).forEach(function (c) { leadsAm[c.datum] = (leadsAm[c.datum] || 0) + c.leads; });
    return tuerenVon(id).map(function (t) {
      var nichtAn = Math.min(t.tueren, (t.werte && t.werte.niemand_erreicht) || 0);
      var geschrieben = Math.min(t.tueren - nichtAn, leadsAm[t.datum] || 0);
      return { datum: t.datum, tueren: t.tueren, nichtAn: nichtAn, geschrieben: geschrieben, ohne: Math.max(0, t.tueren - nichtAn - geschrieben) };
    });
  }
  function summeTueren(liste) {
    var s = { tueren: 0, tage: 0, werte: {} };
    liste.forEach(function (t) {
      s.tueren += t.tueren; if (t.tueren) s.tage++;
      Object.keys(t.werte || {}).forEach(function (k) { s.werte[k] = (s.werte[k] || 0) + t.werte[k]; });
    });
    s.jeTag = s.tage ? Math.round(s.tueren / s.tage) : 0;
    return s;
  }
  function zaehle(c, feld, wert) { return (c.werte && c.werte[feld] && c.werte[feld][wert]) || 0; }
  /* Tageswerte eines Eintrags; ältere Einträge ohne Verteilung: alles außer Storno gilt als qualifiziert */
  function crmTag(c) {
    var hat = c.werte && c.werte.status;
    var quali = hat ? zaehle(c, 'status', ST.quali) : c.leads - c.stornos;
    var nicht = hat ? zaehle(c, 'status', ST.nicht) : c.stornos;
    return { datum: c.datum, leads: c.leads, stornos: c.stornos, quali: quali, nicht: nicht, offen: Math.max(0, c.leads - quali - nicht) };
  }
  function summeCrm(liste) {
    var s = { leads: 0, stornos: 0, quali: 0, nicht: 0, offen: 0, erreicht: 0, erreichbar: 0, tage: 0, gruende: {} };
    liste.forEach(function (c) {
      var t = crmTag(c);
      s.leads += t.leads; s.stornos += t.stornos; s.quali += t.quali; s.nicht += t.nicht; s.offen += t.offen;
      if (t.leads) s.tage++;
      var cs = (c.werte && c.werte.call_status) || {};
      Object.keys(cs).forEach(function (k) { if (k !== '(leer)' && k !== 'Offen') { s.erreichbar += cs[k]; if (k === 'Erreicht') s.erreicht += cs[k]; } });
      var pv = (c.werte && c.werte.pv_status) || {};
      Object.keys(pv).forEach(function (k) { s.gruende[k] = (s.gruende[k] || 0) + pv[k]; });
    });
    s.bearbeitet = s.quali + s.nicht;
    s.quote = s.leads ? s.stornos / s.leads * 100 : 0;
    s.qualiquote = s.bearbeitet ? s.quali / s.bearbeitet * 100 : 0;
    s.jeTag = s.tage ? Math.round(s.leads / s.tage * 10) / 10 : 0;
    return s;
  }

  function gruendeBlock(liste) {
    var g = summeCrm(liste).gruende;
    var namen = Object.keys(g).filter(function (k) { return ['Qualifiziert', 'Offen', '(leer)'].indexOf(k) === -1; })
      .sort(function (a, b) { return g[b] - g[a]; });
    if (!namen.length) return '<p class="ak-leer">Keine Absagegründe im Zeitraum.</p>';
    var max = g[namen[0]], gesamt = namen.reduce(function (a, k) { return a + g[k]; }, 0);
    return '<ul class="ak-gruende">' + namen.slice(0, 8).map(function (k) {
      return '<li><span class="name">' + esc(k) + '</span><span class="ak-balken"><i style="width:' + (g[k] / max * 100) + '%"></i></span>' +
        '<b>' + fmt(g[k]) + '</b><small>' + prozent(g[k] / gesamt * 100) + '</small></li>';
    }).join('') + '</ul>';
  }

  function verlaufTabelleCrm(id) {
    var c30 = letzteTage(crmVon(id), 30), t30 = letzteTage(tuerTage(id), 30);
    var tage = {};
    c30.forEach(function (c) { tage[c.datum] = tage[c.datum] || {}; tage[c.datum].c = crmTag(c); });
    t30.forEach(function (t) { tage[t.datum] = tage[t.datum] || {}; tage[t.datum].t = t; });
    var daten = Object.keys(tage).sort().reverse();
    if (!daten.length) return '<p class="ak-leer">Keine Daten in den letzten 30 Tagen.</p>';
    var mehr = daten.length > 7 ? '<p class="mt-16"><button class="btn btn-ghost btn-sm" type="button" data-aktion="tabelle-alle" data-text="Alle ' + daten.length + ' Tage anzeigen">Alle ' + daten.length + ' Tage anzeigen</button></p>' : '';
    return '<div class="ak-tabelle-rahmen ak-kurz"><table class="ak-tabelle"><thead><tr><th>Tag</th><th>Türen</th><th>Nicht angetroffen</th><th>Leads</th><th>Leads pro 100 Türen</th><th>Qualifiziert</th><th>Neu oder in Bearbeitung</th><th>Nicht qualifiziert</th><th>Stornoquote</th></tr></thead><tbody>' +
      daten.map(function (d) {
        var c = tage[d].c || { leads: 0, quali: 0, offen: 0, nicht: 0, stornos: 0 }, t = tage[d].t;
        return '<tr><td class="nowrap">' + esc(tagText(d)) + '</td><td class="zahlen">' + (t ? fmt(t.tueren) : '–') + '</td><td class="zahlen">' + (t ? fmt(t.nichtAn) : '–') +
          '</td><td class="zahlen"><b>' + fmt(c.leads) + '</b></td><td class="zahlen">' + (t && t.tueren ? String(Math.round(c.leads / t.tueren * 1000) / 10).replace('.', ',') : '–') +
          '</td><td class="zahlen">' + fmt(c.quali) + '</td><td class="zahlen">' + fmt(c.offen) + '</td><td class="zahlen">' + fmt(c.nicht) +
          '</td><td class="zahlen">' + (c.leads ? prozent(c.stornos / c.leads * 100) : '–') + '</td></tr>';
      }).join('') + '</tbody></table></div>' + mehr;
  }


  /* ---------- Dashboard (eigenes oder als Admin für einen Partner) ---------- */
  function vDashboard(id) {
    var adminSicht = istAdmin() && id && id !== S.profil.id;
    var p = adminSicht ? S.profile.filter(function (x) { return x.id === id; })[0] : S.profil;
    if (!p) return vNichtGefunden();
    if (S.erweiterungFehlt || S.crmFehlt) return vErweiterungFehlt();
    var L = leistungswerte(p.id);
    var l = crmVon(p.id);
    var c90 = summeCrm(letzteTage(l, 90));
    var stand = l.reduce(function (m, c) { return c.aktualisiert_am > m ? c.aktualisiert_am : m; }, '');
    var tage = l.map(crmTag);
    setzen((adminSicht ? '<a class="ak-zurueck" href="#/admin/team">' + ico('links') + 'Team-Übersicht</a>' : '') +
      '<div class="ak-kopf"><div><span class="eyebrow">' + (adminSicht ? 'Leistung' : 'Dein Dashboard') + '</span><h1>' + (adminSicht ? esc(name(p)) : 'Deine Leistung') + '</h1>' +
      '<p>' + (c90.leads ? fmt(c90.leads) + ' Leads in den letzten 90 Tagen an ' + fmt(c90.tage) + ' Arbeitstagen · Stornoquote ' + prozent(c90.quote) : 'Noch keine Leads zugeordnet.') +
      (function () { var t = summeTueren(letzteTage(tuerenVon(p.id), 30)); return t.tage ? ' · im Schnitt ' + fmt(t.jeTag) + ' Türen pro Tag' : ''; })() +
      (stand ? ' · Stand ' + datum(stand, true) : '') + '</p></div>' +
      (adminSicht ? '<div class="ak-knoepfe" style="margin:0"><a class="btn btn-primary btn-sm" href="#/admin/bewertung/' + esc(p.id) + '">' + ico('stift') + 'Notizen bearbeiten</a>' +
        '<a class="btn btn-ghost btn-sm" href="#/admin/partner/' + esc(p.id) + '">Ausbildung ansehen</a></div>' : '') + '</div>' +

      (!l.length ? '<div class="ak-hinweis" style="margin-bottom:22px">' + (adminSicht
        ? 'Für ' + esc(p.vorname) + ' sind noch keine Leads zugeordnet. Stimmt der Name nicht mit „Erstellt von“ im CRM überein, unter <a class="ak-link" href="#/admin/crm">CRM</a> zuordnen.'
        : 'Deine Leads erscheinen hier nach dem nächsten Abgleich (jede Nacht). Fehlen sie danach noch, sag der Vertriebsleitung Bescheid.') + '</div>' : '') +

      '<section class="ak-karte ak-spieler"><div class="ak-spieler-karte">' + fifaKarte(p, L) + '</div>' +
      '<div class="ak-spieler-radar">' + radar(L) + '</div>' +
      '<div class="ak-spieler-text"><h2>Stärken und Schwächen</h2>' + staerkenBlock(L) +
      '<p class="tiny mt-16">Skala 1–99 · Ziel erreicht = 80 · ab 75 gut, 50–74 mittelmäßig, unter 50 schlecht. Alle Werte kommen aus dem CRM.</p></div></section>' +

      '<section class="mt-24"><div class="ak-kennzahlen-3">' +
      kennzahlKachel('Heute', summeCrm(zeitraum(l, 'heute')), summeTueren(zeitraum(tuerenVon(p.id), 'heute'))) +
      kennzahlKachel('Diese Woche', summeCrm(zeitraum(l, 'woche')), summeTueren(zeitraum(tuerenVon(p.id), 'woche'))) +
      kennzahlKachel('Dieser Monat', summeCrm(zeitraum(l, 'monat')), summeTueren(zeitraum(tuerenVon(p.id), 'monat'))) + '</div></section>' +

      '<section class="ak-karte mt-24"><div class="ak-karte-kopf"><h2>Türen pro Tag · letzte 14 Tage</h2></div>' +
      (tuerenVon(p.id).length ? tagesDiagramm(tuerTage(p.id), TUER_KATS, 'Türen')
        : '<p class="ak-leer">Noch keine Türen. Sie kommen jede Nacht aus der Gebietsplanung im CRM – aus den Gebieten, die ' + (adminSicht ? esc(p.vorname) : 'dir') + ' dort zugewiesen sind.</p>') + '</section>' +
      '<section class="ak-karte mt-24"><div class="ak-karte-kopf"><h2>Leads pro Tag · letzte 14 Tage</h2></div>' + tagesDiagramm(tage) + '</section>' +

      '<section class="ak-karte mt-24"><div class="ak-karte-kopf"><h2>Absagegründe · letzte 90 Tage</h2></div>' + gruendeBlock(letzteTage(l, 90)) + '</section>' +
      '<section class="ak-karte mt-24"><div class="ak-karte-kopf"><h2>Tage im Detail · letzte 30 Tage</h2></div>' + verlaufTabelleCrm(p.id) + '</section>');
  }

  function vErweiterungFehlt() {
    setzen('<div class="ak-zustand"><div class="ico-tile ico-tile-lg">' + ico('sanduhr') + '</div><h1>Gleich verfügbar</h1>' +
      '<p>' + (istAdmin() ? 'Für Dashboard und Mitteilungen müssen in Supabase einmal <strong>supabase/erweiterung-dashboard.sql</strong> und <strong>supabase/erweiterung-crm.sql</strong> ausgeführt werden (SQL Editor → Run).'
        : 'Dieser Bereich wird gerade eingerichtet. Schau bald wieder vorbei.') + '</p></div>');
  }

  /* ---------- Admin: Team-Übersicht ---------- */
  var team = { zeit: 'woche', sort: 'leads' };
  function vTeam() {
    if (S.erweiterungFehlt || S.crmFehlt) return vErweiterungFehlt();
    var partner = S.profile.filter(function (p) { return p.rolle !== 'admin' && p.status === 'aktiv'; });
    var zeilen = partner.map(function (p) {
      var l = crmVon(p.id);
      var c = summeCrm(zeitraum(l, team.zeit));
      var letzter = l.reduce(function (m, b) { return b.leads && b.datum > m ? b.datum : m; }, '');
      var Lw = leistungswerte(p.id);
      return { p: p, c: c, t: summeTueren(zeitraum(tuerenVon(p.id), team.zeit)), ovr: Lw.leer ? 0 : Lw.ovr, letzter: letzter };
    });
    zeilen.sort({
      leads: function (a, b) { return b.c.leads - a.c.leads; },
      tueren: function (a, b) { return b.t.tueren - a.t.tueren; },
      quali: function (a, b) { return b.c.quali - a.c.quali; },
      quote: function (a, b) { return a.c.quote - b.c.quote; },
      ovr: function (a, b) { return b.ovr - a.ovr; }
    }[team.sort]);
    var t = summeCrm(zeitraum(S.crmZahlen.filter(function (b) { return partner.some(function (p) { return p.id === b.nutzer_id; }); }), team.zeit));
    var zeitName = { heute: 'heute', woche: 'diese Woche', monat: 'diesen Monat' }[team.zeit];
    setzen('<div class="ak-kopf"><div><span class="eyebrow">' + (istAdmin() ? 'Admin' : 'Team') + '</span><h1>Team-Leistung</h1><p>Türen, Leads, Qualifizierung und Storno aller aktiven Partner – ' + zeitName + '.</p></div>' +
      (istAdmin() ? '<a class="btn btn-ghost btn-sm" href="#/admin/crm">' + ico('laden') + 'CRM-Abgleich</a>' : '') + '</div>' +
      '<div class="ak-filter" role="group" aria-label="Zeitraum">' + [['heute', 'Heute'], ['woche', 'Diese Woche'], ['monat', 'Dieser Monat']].map(function (x) {
        return '<button type="button" data-aktion="team-zeit" data-wert="' + x[0] + '" aria-pressed="' + (team.zeit === x[0]) + '">' + x[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="ak-kennzahlen">' +
      '<div class="ak-kennzahl"><div class="v">' + fmt(t.leads) + '</div><div class="k">Leads</div></div>' +
      '<div class="ak-kennzahl"><div class="v">' + fmt(t.quali) + '</div><div class="k">qualifiziert</div></div>' +
      '<div class="ak-kennzahl"><div class="v">' + (t.leads ? prozent(t.quote) : '–') + '</div><div class="k">Stornoquote</div></div>' +
      '<div class="ak-kennzahl"><div class="v">' + (t.bearbeitet ? prozent(t.qualiquote) : '–') + '</div><div class="k">Qualifizierungsquote</div></div></div>' +
      '<div class="ak-werkzeug"><label class="small muted" for="team-sort">Sortieren nach</label><select class="select" id="team-sort" data-team-sort>' +
      [['leads', 'Leads'], ['tueren', 'Türen'], ['quali', 'Qualifiziert'], ['quote', 'Stornoquote (niedrigste zuerst)'], ['ovr', 'Gesamtwert']].map(function (x) {
        return '<option value="' + x[0] + '"' + (team.sort === x[0] ? ' selected' : '') + '>' + x[1] + '</option>';
      }).join('') + '</select></div>' +
      (zeilen.length ? '<div class="ak-tabelle-rahmen"><table class="ak-tabelle"><thead><tr><th>Platz</th><th>Partner</th><th>Wert</th><th>Türen</th><th>Nicht angetroffen</th><th>Leads</th><th>Qualifiziert</th><th>Neu oder in Bearbeitung</th><th>Nicht qualifiziert</th><th>Stornoquote</th><th>Arbeitstage</th><th>Letzter Lead</th></tr></thead><tbody>' +
        zeilen.map(function (z, i) {
          return (istAdmin() ? '<tr class="klickbar" data-aktion="leistung" data-id="' + esc(z.p.id) + '" tabindex="0">' : '<tr>') + '<td class="zahlen">' + (i + 1) + '</td>' +
            '<td class="name"><strong>' + esc(name(z.p)) + '</strong><small>' + esc(z.p.region || '') + '</small></td>' +
            '<td>' + (z.ovr ? '<span class="ak-ovr ' + (z.ovr >= 75 ? 'gold' : z.ovr >= 65 ? 'silber' : 'bronze') + '">' + z.ovr + '</span>' : '<span class="muted">–</span>') + '</td>' +
            '<td class="zahlen">' + (z.t.tueren ? fmt(z.t.tueren) : '–') + '</td><td class="zahlen">' + (z.t.tueren ? fmt(z.t.werte.niemand_erreicht || 0) : '–') + '</td><td class="zahlen"><b>' + fmt(z.c.leads) + '</b></td><td class="zahlen">' + fmt(z.c.quali) + '</td><td class="zahlen">' + fmt(z.c.offen) + '</td><td class="zahlen">' + fmt(z.c.nicht) + '</td>' +
            '<td class="zahlen">' + (z.c.leads ? prozent(z.c.quote) : '–') + '</td><td class="zahlen">' + fmt(z.c.tage) + '</td>' +
            '<td class="zahlen">' + (z.letzter ? esc(tagText(z.letzter)) : 'noch keiner') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="ak-leer">Noch keine aktiven Partner.</p>'));
  }

  /* ---------- Admin: Bewertung bearbeiten ---------- */
  function vBewertung(id) {
    var p = S.profile.filter(function (x) { return x.id === id; })[0];
    if (!p) return vNichtGefunden();
    var bw = bewertungVon(id) || { werte: {}, staerken: '', schwaechen: '' };
    var L = leistungswerte(id);
    setzen('<a class="ak-zurueck" href="#/admin/leistung/' + esc(id) + '">' + ico('links') + 'Zurück zu ' + esc(name(p)) + '</a>' +
      '<div class="ak-kopf"><div><span class="eyebrow">Bewertung</span><h1>' + esc(name(p)) + '</h1><p>Alle Werte berechnet die Akademie aus dem CRM. Hier schreibst du die Notizen zu Stärken und Schwächen, die der Partner sieht.</p></div></div>' +
      '<div class="ak-raster"><section class="ak-karte"><form class="ak-formular" data-form="bewertung" data-id="' + esc(id) + '" novalidate>' +
      WERTE.filter(function (x) { return !x[3]; }).map(function (x) {
        var w = Number(bw.werte[x[0]]) || 60;
        return '<div class="field ak-regler"><label for="w-' + x[0] + '">' + x[2] + ' <span class="kurz">' + x[1] + '</span></label>' +
          '<div class="row gap-12" style="flex-wrap:nowrap"><input type="range" id="w-' + x[0] + '" name="' + x[0] + '" min="1" max="99" value="' + w + '" data-regler style="--fill:' + ((w - 1) / 98 * 100) + '%">' +
          '<output for="w-' + x[0] + '">' + w + '</output></div></div>';
      }).join('') +
      '<h2>Werte aus dem CRM</h2><ul class="ak-auto-liste">' +
      WERTE.filter(function (x) { return x[3]; }).map(function (x) {
        var u = urteil(L.w[x[0]]);
        return '<li><div class="zeile"><span>' + x[2] + '</span><span class="ak-urteil ' + u[0] + '">' + u[1] + '</span><b>' + (L.w[x[0]] == null ? '–' : L.w[x[0]]) + '</b></div><small>' + esc(L.info[x[0]]) + '</small></li>';
      }).join('') + '</ul>' +
      '<div class="field"><label for="staerken">Stärken (Notiz für den Partner)</label><textarea class="textarea" id="staerken" name="staerken" style="min-height:80px">' + esc(bw.staerken) + '</textarea></div>' +
      '<div class="field"><label for="schwaechen">Daran arbeiten (Notiz für den Partner)</label><textarea class="textarea" id="schwaechen" name="schwaechen" style="min-height:80px">' + esc(bw.schwaechen) + '</textarea></div>' +
      '<div class="form-msg err" role="alert"></div><div><button class="btn btn-primary" type="submit">Notizen speichern</button></div></form></section>' +
      '<section class="ak-karte" id="ak-vorschau"><h2>Vorschau</h2><div class="ak-vorschau-inhalt">' + fifaKarte(p, L) + radar(L) + '</div></section></div>');
  }

  function bewertungVorschau(form) {
    var p = S.profile.filter(function (x) { return x.id === form.getAttribute('data-id'); })[0];
    var L = leistungswerte(form.getAttribute('data-id'));
    WERTE.forEach(function (x) { if (!x[3]) L.w[x[0]] = Number(form.elements[x[0]].value); });
    var vorhanden = WERTE.filter(function (x) { return L.w[x[0]] != null; });
    L.ovr = vorhanden.length ? Math.round(vorhanden.reduce(function (a, x) { return a + L.w[x[0]]; }, 0) / vorhanden.length) : 0;
    L.leer = !vorhanden.length;
    var ziel = document.querySelector('#ak-vorschau .ak-vorschau-inhalt');
    if (ziel && p) ziel.innerHTML = fifaKarte(p, L) + radar(L);
  }


  /* =======================================================================
     MITTEILUNGEN – poppen bei Partnern auf
     ======================================================================= */
  var MARTEN = { info: 'Info', schulung: 'Schulung', powerwoche: 'Powerwoche', anfrage: 'Anfrage' };
  var MSYMBOL = { info: 'megafon', schulung: 'buch', powerwoche: 'blitz', anfrage: 'frage' };

  function meineGelesen(id) { return S.gelesen.filter(function (g) { return g.mitteilung_id === id && g.nutzer_id === S.profil.id; })[0]; }
  function fuerMich(m) { return m.an_alle || (m.empfaenger || []).indexOf(S.profil.id) !== -1; }
  function offeneMitteilungen() {
    if (!S.profil || istAdmin() || S.profil.status !== 'aktiv') return [];
    var grenze = new Date(Date.now() - 14 * 86400000).toISOString();
    return S.mitteilungen.filter(function (m) { return fuerMich(m) && !meineGelesen(m.id) && m.erstellt_am > grenze; })
      .sort(function (a, b) { return a.erstellt_am.localeCompare(b.erstellt_am); });
  }

  var popupOffen = false;
  function popupZeigen() {
    if (popupOffen) return;
    var m = offeneMitteilungen()[0];
    if (!m) return;
    popupOffen = true;
    var rest = offeneMitteilungen().length - 1;
    var d = document.createElement('div');
    d.className = 'ak-popup-hintergrund';
    d.innerHTML = '<div class="ak-popup ' + m.art + '" role="dialog" aria-modal="true" aria-labelledby="ak-popup-titel">' +
      '<div class="ak-popup-kopf"><span class="ak-symbol gold">' + ico(MSYMBOL[m.art] || 'megafon') + '</span><div><span class="ak-tag ' + (m.art === 'anfrage' ? 'warn' : 'woche') + '">' + MARTEN[m.art] + '</span>' +
      '<small>' + relativ(m.erstellt_am) + (rest > 0 ? ' · noch ' + rest + ' weitere' : '') + '</small></div></div>' +
      '<h2 id="ak-popup-titel">' + esc(m.titel) + '</h2>' +
      (m.text ? '<div class="ak-textblock">' + esc(m.text) + '</div>' : '') +
      (m.antwort_erwuenscht
        ? '<form data-form="antwort" data-id="' + esc(m.id) + '" class="ak-formular mt-16" novalidate><div class="field"><label for="antwort">Deine Antwort</label>' +
          '<textarea class="textarea" id="antwort" name="antwort" required style="min-height:90px"></textarea></div><div class="form-msg err" role="alert"></div>' +
          '<button class="btn btn-primary btn-full" type="submit">Antwort senden</button></form>'
        : '<button class="btn btn-primary btn-full mt-24" type="button" data-aktion="verstanden" data-id="' + esc(m.id) + '">' + ico('haken') + 'Verstanden</button>') +
      '</div>';
    document.body.appendChild(d);
    var fokusZiel = d.querySelector('textarea, [data-aktion="verstanden"]');
    if (fokusZiel) fokusZiel.focus();
    d.addEventListener('submit', function (e) {
      var form = e.target.closest('form[data-form="antwort"]');
      if (!form) return;
      e.preventDefault();
      var text = form.elements.antwort.value.trim();
      if (!text) { formFehler(form, 'Bitte schreib eine kurze Antwort.'); return; }
      form.querySelector('[type=submit]').disabled = true;
      mitteilungErledigt(form.getAttribute('data-id'), text).catch(function (err) {
        form.querySelector('[type=submit]').disabled = false; formFehler(form, err && err.anzeigen ? err.message : 'Senden hat nicht geklappt.');
      });
    });
  }
  async function mitteilungErledigt(id, antwort) {
    var r = await D.gelesenSetzen(S.profil.id, id, antwort || '');
    S.gelesen = S.gelesen.filter(function (g) { return !(g.mitteilung_id === id && g.nutzer_id === S.profil.id); });
    S.gelesen.push((r && r[0]) || { mitteilung_id: id, nutzer_id: S.profil.id, gelesen_am: new Date().toISOString(), antwort: antwort || '' });
    var h = document.querySelector('.ak-popup-hintergrund');
    if (h) h.remove();
    popupOffen = false;
    if (antwort) toast('Antwort gesendet.');
    navZeichnen();
    if (pfad()[0] === 'mitteilungen') vPartnerMitteilungen();
    setTimeout(popupZeigen, 250);
  }

  function vPartnerMitteilungen() {
    if (S.erweiterungFehlt) return vErweiterungFehlt();
    var liste = S.mitteilungen.filter(fuerMich);
    var kannHinweise = window.Notification && Notification.permission === 'default';
    setzen('<div class="ak-kopf"><div><span class="eyebrow">Von der Vertriebsleitung</span><h1>Mitteilungen</h1>' +
      '<p>Schulungen, Powerwochen und Anfragen an dich. Neue Mitteilungen erscheinen automatisch als Fenster.</p></div>' +
      (kannHinweise ? '<button class="btn btn-ghost btn-sm" type="button" data-aktion="desktop">' + ico('glocke') + 'Hinweise am Gerät erlauben</button>' : '') + '</div>' +
      (liste.length ? '<div class="ak-liste">' + liste.map(function (m) {
        var g = meineGelesen(m.id);
        return '<div class="ak-beitrag"><div class="ak-beitrag-kopf"><span class="ak-tag ' + (m.art === 'anfrage' ? 'warn' : 'woche') + '">' + MARTEN[m.art] + '</span>' +
          (g ? '<span class="ak-tag ok">' + (g.antwort ? 'Beantwortet' : 'Gelesen') + '</span>' : '<span class="ak-tag neu">Neu</span>') +
          '<span>' + relativ(m.erstellt_am) + '</span></div><h3>' + esc(m.titel) + '</h3>' +
          (m.text ? '<p class="ak-textblock">' + esc(m.text) + '</p>' : '') +
          (g && g.antwort ? '<p class="ak-antwort"><b>Deine Antwort:</b> ' + esc(g.antwort) + '</p>' : '') +
          (!g ? '<button class="btn btn-primary btn-sm mt-16" type="button" data-aktion="mitteilung-oeffnen">Öffnen</button>' : '') + '</div>';
      }).join('') + '</div>' : '<p class="ak-leer">Noch keine Mitteilungen.</p>'));
  }

  function vMitteilungenAdmin() {
    if (S.erweiterungFehlt) return vErweiterungFehlt();
    var aktive = S.profile.filter(function (p) { return p.rolle !== 'admin' && p.status === 'aktiv'; });
    setzen('<div class="ak-kopf"><div><span class="eyebrow">Admin</span><h1>Mitteilungen</h1>' +
      '<p>Erscheinen bei den Partnern sofort als Fenster, sobald sie die Akademie geöffnet haben (spätestens nach einer Minute).</p></div></div>' +
      '<div class="ak-raster"><section class="ak-karte"><h2>Neue Mitteilung</h2><form class="ak-formular mt-16" data-form="mitteilung" novalidate>' +
      '<div class="field"><label for="m-art">Art</label><select class="select" id="m-art" name="art">' +
      Object.keys(MARTEN).map(function (k) { return '<option value="' + k + '">' + MARTEN[k] + '</option>'; }).join('') + '</select></div>' +
      feld('titel', 'Titel', 'text', 'required placeholder="z. B. Powerwoche ab Montag"') +
      '<div class="field"><label for="m-text">Text</label><textarea class="textarea" id="m-text" name="text" placeholder="Was, wann, wo?"></textarea></div>' +
      '<fieldset class="ak-empfaenger"><legend>An wen?</legend>' +
      '<label class="ak-schalter"><input type="radio" name="an" value="alle" checked data-aktion-change="empfaenger"> Alle Partner (' + aktive.length + ')</label>' +
      '<label class="ak-schalter"><input type="radio" name="an" value="auswahl" data-aktion-change="empfaenger"> Ausgewählte Partner</label>' +
      '<div class="ak-auswahl" id="ak-auswahl" hidden>' + (aktive.length ? aktive.map(function (p) {
        return '<label class="ak-schalter"><input type="checkbox" name="empfaenger" value="' + esc(p.id) + '"> ' + esc(name(p)) + (p.region ? ' <span class="muted small">' + esc(p.region) + '</span>' : '') + '</label>';
      }).join('') : '<p class="ak-leer">Noch keine aktiven Partner.</p>') + '</div></fieldset>' +
      '<label class="ak-schalter"><input type="checkbox" name="antwort_erwuenscht"> Antwort erbeten (der Partner muss etwas zurückschreiben)</label>' +
      '<div class="form-msg err" role="alert"></div><div><button class="btn btn-primary" type="submit">' + ico('megafon') + 'Mitteilung senden</button></div></form></section>' +
      '<section class="ak-karte"><h2>Gesendet</h2><div class="mt-16">' + gesendetListe(aktive) + '</div></section></div>');
  }

  function gesendetListe(aktive) {
    if (!S.mitteilungen.length) return '<p class="ak-leer">Noch nichts gesendet.</p>';
    return S.mitteilungen.map(function (m) {
      var ziel = m.an_alle ? aktive : aktive.filter(function (p) { return (m.empfaenger || []).indexOf(p.id) !== -1; });
      var gel = S.gelesen.filter(function (g) { return g.mitteilung_id === m.id; });
      var antworten = gel.filter(function (g) { return g.antwort; });
      return '<details class="ak-gesendet"><summary><span class="ak-tag ' + (m.art === 'anfrage' ? 'warn' : 'woche') + '">' + MARTEN[m.art] + '</span>' +
        '<strong>' + esc(m.titel) + '</strong><span class="meta">' + relativ(m.erstellt_am) + ' · ' + gel.length + ' / ' + ziel.length + ' gelesen' +
        (m.antwort_erwuenscht ? ' · ' + antworten.length + ' Antworten' : '') + '</span></summary>' +
        (m.text ? '<p class="ak-textblock">' + esc(m.text) + '</p>' : '') +
        '<ul class="ak-gelesen-liste">' + ziel.map(function (p) {
          var g = gel.filter(function (x) { return x.nutzer_id === p.id; })[0];
          return '<li><span>' + esc(name(p)) + '</span>' + (g ? '<span class="ak-tag ok">gelesen ' + relativ(g.gelesen_am) + '</span>' : '<span class="ak-tag">offen</span>') +
            (g && g.antwort ? '<p class="ak-antwort">' + esc(g.antwort) + '</p>' : '') + '</li>';
        }).join('') + '</ul>' +
        '<button class="btn btn-ghost btn-sm ak-gefahr" type="button" data-aktion="mitteilung-loeschen" data-id="' + esc(m.id) + '">Löschen</button></details>';
    }).join('');
  }

  /* Neue Mitteilungen und Meldungen regelmäßig abholen */
  async function mitteilungenAbfragen() {
    if (!S.profil || S.profil.status !== 'aktiv' || S.erweiterungFehlt) return;
    try {
      var vorher = offeneMitteilungen().length;
      var r = await Promise.all([D.mitteilungen(), D.gelesen()]);
      S.mitteilungen = r[0] || []; S.gelesen = r[1] || [];
      var offen = offeneMitteilungen();
      if (offen.length > vorher && document.hidden && window.Notification && Notification.permission === 'granted') {
        try { new Notification('Solvera Akademie: ' + offen[offen.length - 1].titel, { body: offen[offen.length - 1].text.slice(0, 140), icon: 'assets/img/favicon-192.png' }); } catch (e) { /* egal */ }
      }
      navZeichnen();
      popupZeigen();
    } catch (e) { /* beim nächsten Mal */ }
  }
  /* Zurück in der App (Handy entsperrt, Tab gewechselt): sofort Neues holen. Wer länger als
     15 Minuten weg war, bekommt alle Daten frisch – angezeigt wird neu, aber nur auf Seiten
     ohne Eingabefelder, damit nichts Getipptes verloren geht. */
  var wegSeit = 0;
  var NUR_LESEN = /^(|dashboard|route|neuigkeiten|abrechnungen|lektionen|admin|admin\/team|admin\/routen|admin\/meldungen)$/;
  function istAmTippen() {
    var a = document.activeElement;
    return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) || !!document.querySelector('.ak-popup, .ak-feier');
  }
  async function auffrischen(alles) {
    if (!S.profil || S.profil.status !== 'aktiv' || !navigator.onLine) return;
    mitteilungenAbfragen(); meldungenAbfragen();
    if (istAdmin()) leadsAbfragen(); else erfolgeAbfragen();
    if (!alles) return;
    try {
      await ladeAlles();
      if (NUR_LESEN.test(pfad().join('/')) && !istAmTippen()) { var y = window.scrollY; zeigen(); window.scrollTo(0, y); }
    } catch (e) { /* beim nächsten Mal */ }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { wegSeit = Date.now(); return; }
    auffrischen(wegSeit && Date.now() - wegSeit > 15 * 60000);
    wegSeit = 0;
  });

  /* Ohne Netz (Keller, Funkloch an der Haustür): Hinweis oben, die App bleibt bedienbar */
  function netzHinweis() {
    var el = document.getElementById('ak-offline');
    if (!el) {
      el = document.createElement('div'); el.id = 'ak-offline'; el.className = 'ak-offline'; el.setAttribute('role', 'status');
      el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 8.8a15 15 0 0 1 20 0M5 12.6a10 10 0 0 1 14 0M8.5 16.4a5 5 0 0 1 7 0M12 20h.01M3 3l18 18"/></svg>' +
        '<span>Keine Internetverbindung – du siehst den zuletzt geladenen Stand.</span>';
      document.body.appendChild(el);
    }
    el.hidden = navigator.onLine;
  }
  window.addEventListener('offline', netzHinweis);
  window.addEventListener('online', function () { netzHinweis(); auffrischen(true); toast('Wieder online – Daten sind aktualisiert.'); });
  if (!navigator.onLine) netzHinweis();


  /* =======================================================================
     ADMIN – CRM-Abgleich (Horizon CRM)
     ======================================================================= */
  var CRM_FELDNAMEN = { status: 'Status', pv_status: 'PV-Status', wp_status: 'WP-Status', call_status: 'Kunden-Status', lead_type: 'Art' };
  var crmLaeuft = false;

  function vCrm() {
    if (S.crmFehlt) {
      setzen('<div class="ak-zustand"><div class="ico-tile ico-tile-lg">' + ico('sanduhr') + '</div><h1>CRM-Abgleich einrichten</h1>' +
        '<p>Bitte in Supabase einmal <strong>supabase/erweiterung-crm.sql</strong> ausführen. Danach erscheint hier der Abgleich.</p></div>');
      return;
    }
    var letzter = S.crmAbgleiche[0];
    var P = S.crmPruefung;
    var partner = S.profile.filter(function (p) { return p.rolle !== 'admin' && p.status !== 'gesperrt'; });
    var html = '<div class="ak-kopf"><div><span class="eyebrow">Admin</span><h1>CRM-Abgleich</h1>' +
      '<p>Jede Nacht holt die Akademie die Leads aus dem Horizon CRM und zählt pro Partner und Tag Leads und Stornos. Kundendaten werden nicht übernommen.</p></div>' +
      '<div class="ak-knoepfe" style="margin:0"><button class="btn btn-primary btn-sm" type="button" data-aktion="crm-abgleich"' + (crmLaeuft ? ' disabled' : '') + '>' + ico('laden') + 'Jetzt abgleichen</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="crm-pruefen"' + (crmLaeuft ? ' disabled' : '') + '>CRM prüfen</button></div></div>';

    html += '<section class="ak-karte"><h2>Letzter Abgleich</h2>' + (letzter
      ? '<dl class="ak-info-liste mt-16"><div><dt>Zeitpunkt</dt><dd>' + datum(letzter.zeit, true) + ' (' + relativ(letzter.zeit) + ')</dd></div>' +
        '<div><dt>Ergebnis</dt><dd>' + (letzter.ok ? '<span class="ak-tag ok">Erfolgreich</span>' : '<span class="ak-tag err">Fehlgeschlagen</span>') + '</dd></div>' +
        (letzter.ok ? '<div><dt>Leads gelesen</dt><dd>' + fmt(letzter.leads) + '</dd></div><div><dt>Partnern zugeordnet</dt><dd>' + fmt(letzter.zugeordnet) + '</dd></div>' : '') + '</dl>' +
        (letzter.meldung ? '<div class="ak-hinweis mt-16">' + esc(letzter.meldung) + '</div>' : '') +
        (letzter.nicht_zugeordnet && Object.keys(letzter.nicht_zugeordnet).length
          ? '<p class="small muted mt-16">Nicht zugeordnet: ' + Object.keys(letzter.nicht_zugeordnet).map(function (k) { return esc(k) + ' (' + letzter.nicht_zugeordnet[k] + ')'; }).join(', ') + ' – unten unter „Namen zuordnen“ verknüpfen.</p>' : '')
      : '<p class="ak-leer mt-8">Noch kein Abgleich gelaufen. Tippe auf „CRM prüfen“, um die Verbindung zu testen.</p>') + '</section>';

    /* Storno-Regeln */
    html += '<section class="ak-karte mt-24"><h2>Was zählt als Storno?</h2>';
    if (P) {
      html += '<p class="small muted mt-8">Häkchen bei allen Werten setzen, die einen stornierten Lead bedeuten. Zahlen = Anzahl Leads im Zeitraum.</p>' +
        '<form data-form="crm-regeln" class="mt-16">' + Object.keys(P.werte || {}).filter(function (f) { return Object.keys(P.werte[f]).length; }).map(function (f) {
          return '<fieldset class="ak-crm-feld"><legend>' + esc(CRM_FELDNAMEN[f] || f) + '</legend>' + Object.keys(P.werte[f]).sort().map(function (v) {
            var regel = f + '=' + v;
            return '<label class="ak-schalter"><input type="checkbox" name="regel" value="' + esc(regel) + '"' + (S.crmRegeln.indexOf(regel) !== -1 ? ' checked' : '') + '> ' +
              esc(v) + ' <span class="muted small">(' + fmt(P.werte[f][v]) + ')</span></label>';
          }).join('') + '</fieldset>';
        }).join('') + '<div class="form-msg err" role="alert"></div><button class="btn btn-primary btn-sm mt-16" type="submit">Speichern</button></form>';
    } else {
      html += '<p class="mt-8">' + (S.crmRegeln.length ? 'Derzeit: ' + S.crmRegeln.map(function (r) { var t = r.split('='); return '<span class="ak-tag">' + esc(CRM_FELDNAMEN[t[0]] || t[0]) + ': ' + esc(t.slice(1).join('=')) + '</span>'; }).join(' ')
        : 'Noch nichts festgelegt.') + '</p><p class="small muted mt-8">Tippe oben auf „CRM prüfen“, um alle Status-Werte aus dem CRM zur Auswahl zu bekommen.</p>';
    }
    html += '</section>';

    /* Namen zuordnen */
    if (P) {
      html += '<section class="ak-karte mt-24"><h2>Namen zuordnen</h2><p class="small muted mt-8">„Erstellt von“ im CRM → Partner in der Akademie. Gleiche Namen werden automatisch erkannt.</p>' +
        '<div class="ak-tabelle-rahmen mt-16"><table class="ak-tabelle"><thead><tr><th>Im CRM</th><th>Leads</th><th>Partner in der Akademie</th></tr></thead><tbody>' +
        Object.keys(P.ersteller || {}).sort(function (a, b) { return P.ersteller[b] - P.ersteller[a]; }).map(function (n) {
          var treffer = partner.filter(function (p) { return (p.crm_name && p.crm_name.toLowerCase() === n.toLowerCase()) || name(p).toLowerCase() === n.toLowerCase(); })[0];
          return '<tr><td>' + esc(n) + '</td><td class="zahlen">' + fmt(P.ersteller[n]) + '</td><td><select class="select" data-crm-name="' + esc(n) + '" aria-label="Partner für ' + esc(n) + '">' +
            '<option value="">– nicht zuordnen –</option>' + partner.map(function (p) {
              return '<option value="' + esc(p.id) + '"' + (treffer && treffer.id === p.id ? ' selected' : '') + '>' + esc(name(p)) + '</option>';
            }).join('') + '</select></td></tr>';
        }).join('') + '</tbody></table></div></section>';
      html += '<section class="ak-karte mt-24"><h2>Gefundene Felder</h2><p class="small muted mt-8">' + fmt(P.anzahl) + ' Leads im Zeitraum, Datum erkannt bei ' + fmt(P.datumErkannt) + '.</p>' +
        '<p class="tiny mt-8">' + (P.felder || []).map(esc).join(', ') + '</p></section>';
    }

    html += '<section class="ak-karte mt-24"><h2>Einrichtung</h2><ol class="ak-schritte">' +
      '<li>In Supabase <strong>supabase/erweiterung-crm.sql</strong> ausführen.</li>' +
      '<li>Edge Function <strong>crm-abgleich</strong> anlegen (Code aus <code>supabase/functions/crm-abgleich/index.ts</code>).</li>' +
      '<li>Unter Edge Functions → Secrets <strong>CRM_EMAIL</strong> und <strong>CRM_PASSWORT</strong> mit deinen Horizon-Zugangsdaten eintragen.</li>' +
      '<li>Hier „CRM prüfen“, dann Storno-Status wählen und Namen zuordnen, dann „Jetzt abgleichen“.</li></ol></section>';
    setzen(html);
  }

  async function crmStarten(modus) {
    crmLaeuft = true; vCrm();
    toast(modus === 'pruefen' ? 'Verbinde mit dem CRM …' : 'Abgleich läuft …');
    try {
      var r = await D.crmAufrufen(modus);
      if (!r || !r.ok) throw Object.assign(new Error((r && r.meldung) || 'Unbekannter Fehler'), { anzeigen: true });
      if (modus === 'pruefen') { S.crmPruefung = r; toast(fmt(r.anzahl) + ' Leads gefunden.'); }
      else {
        var c = await Promise.all([D.crmZahlen(), D.crmAbgleiche()]);
        S.crmZahlen = c[0] || []; S.crmAbgleiche = c[1] || [];
        toast('Abgleich fertig: ' + fmt(r.zugeordnet) + ' von ' + fmt(r.leads) + ' Leads zugeordnet.');
      }
    } catch (e) {
      try { S.crmAbgleiche = await D.crmAbgleiche() || S.crmAbgleiche; } catch (x) { /* egal */ }
      fehlerZeigen(e);
    } finally { crmLaeuft = false; if (pfad()[1] === 'crm') vCrm(); }
  }

  /* =======================================================================
     ADMIN – Callcenter: Termine der Berater, Anrufliste, Fahrzeiten
     ======================================================================= */
  var CC = { daten: null, status: {}, fahrten: [], tag: null, laedt: false, fehler: '', geladenAm: null };
  var MAX_FAHRT = 45;

  function tagPlus(iso, n) { var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoVon(d); }

  async function ccLaden(zeigenDanach) {
    CC.laedt = true; CC.fehler = '';
    if (zeigenDanach) vCallcenter();
    try {
      var von = heuteIso(), bis = tagPlus(heuteIso(), 7);
      var r = await Promise.all([D.crmAufrufen('callcenter', { von: von, bis: bis }), D.terminStatus(), D.terminFahrten()]);
      if (!r[0] || !r[0].ok) throw Object.assign(new Error((r[0] && r[0].meldung) || 'Termine konnten nicht geladen werden.'), { anzeigen: true });
      CC.daten = r[0]; CC.status = {};
      (r[1] || []).forEach(function (x) { CC.status[String(x.termin_id)] = x; });
      CC.fahrten = r[2] || [];
      CC.geladenAm = new Date().toISOString();
    } catch (e) { CC.fehler = e && e.anzeigen ? e.message : 'Termine konnten nicht geladen werden.'; }
    finally { CC.laedt = false; if (pfad()[1] === 'callcenter') vCallcenter(); }
  }

  function ccTelefon(nr) {
    if (!nr) return '';
    return '<a class="ak-link nowrap" href="tel:' + esc(String(nr).replace(/[^\d+]/g, '')) + '">' + esc(nr) + '</a>';
  }

  function ccWarnungen(datum) {
    return CC.fahrten.filter(function (f) { return f.datum === datum && f.minuten != null && f.minuten > MAX_FAHRT; });
  }

  function vCallcenter() {
    if (!CC.tag) CC.tag = tagPlus(heuteIso(), 1);
    if (!CC.daten && !CC.laedt && !CC.fehler) { ccLaden(true); return; }
    var tag = CC.tag;
    var termine = CC.daten ? CC.daten.termine : [];
    var amTag = termine.filter(function (t) { return t.datum === tag; })
      .sort(function (a, b) { return (a.zeit + a.berater).localeCompare(b.zeit + b.berater); });
    var aktiv = amTag.filter(function (t) { return t.status !== 'abgesagt'; });
    var angerufen = aktiv.filter(function (t) { return (CC.status[String(t.id)] || {}).angerufen; }).length;
    var uebertragen = aktiv.filter(function (t) { return t.uebertragen_am; }).length;
    var warn = ccWarnungen(tag);
    var tagName = new Date(tag + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
    var morgen = tagPlus(heuteIso(), 1);

    var html = '<div class="ak-kopf"><div><span class="eyebrow">Admin</span><h1>Callcenter</h1>' +
      '<p>Termine von ' + esc((CC.daten && CC.daten.berater || []).join(', ') || 'den Beratern') + '. Am Vortag anrufen und mit „An Verkauf übertragen“ alle Termine des Tages auf einmal übertragen. Fällt ein Berater aus, im Kalender bei ihm „übergeben an …“ wählen – die Termine werden direkt im CRM umgetragen.</p></div>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="cc-neu"' + (CC.laedt ? ' disabled' : '') + '>' + ico('laden') + (CC.laedt ? 'Lädt …' : 'Aktualisieren') + '</button></div>';

    if (CC.fehler) html += '<div class="ak-hinweis" style="margin-bottom:18px"><strong>Fehler:</strong> ' + esc(CC.fehler) + '</div>';
    if (CC.laedt && !CC.daten) { setzen(html + '<p class="ak-leer">Termine werden aus dem CRM geladen …</p>'); return; }

    html += '<div class="ak-cc-tage" role="group" aria-label="Tag wählen">' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="cc-tag" data-wert="-1" aria-label="Vortag">' + ico('links') + '</button>' +
      '<strong>' + esc(tagName) + (tag === morgen ? ' <span class="ak-tag woche">morgen</span>' : tag === heuteIso() ? ' <span class="ak-tag">heute</span>' : '') + '</strong>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="cc-tag" data-wert="1" aria-label="Folgetag">' + ico('rechts') + '</button>' +
      (tag !== morgen ? '<button class="btn btn-ghost btn-sm" type="button" data-aktion="cc-tag" data-wert="morgen">Morgen</button>' : '') + '</div>';

    html += '<div class="ak-kennzahlen">' +
      '<div class="ak-kennzahl"><div class="v">' + aktiv.length + '</div><div class="k">Termine' + (amTag.length - aktiv.length ? ' (+' + (amTag.length - aktiv.length) + ' abgesagt)' : '') + '</div></div>' +
      '<div class="ak-kennzahl"><div class="v">' + angerufen + ' / ' + aktiv.length + '</div><div class="k">angerufen</div></div>' +
      '<div class="ak-kennzahl"><div class="v">' + uebertragen + ' / ' + aktiv.length + '</div><div class="k">an Verkauf übertragen</div></div>' +
      '<div class="ak-kennzahl"><div class="v">' + warn.length + '</div><div class="k">Fahrzeit-Warnungen</div></div></div>';

    if (warn.length) {
      html += '<section class="ak-karte ak-cc-warnung"><h2>' + ico('auto') + 'Fahrzeit über ' + MAX_FAHRT + ' Minuten</h2><ul>' + warn.map(function (f) {
        return '<li><strong>' + esc(f.berater) + '</strong>: ' + esc(f.von_zeit) + ' Uhr (' + esc(f.von_ort) + ') → ' + esc(f.bis_zeit) + ' Uhr (' + esc(f.bis_ort) + ') <b>etwa ' + f.minuten + ' Minuten</b></li>';
      }).join('') + '</ul></section>';
    }

    var offenUe = aktiv.length - uebertragen;
    html += '<section class="ak-karte mt-24"><div class="ak-karte-kopf"><h2>Anrufliste · ' + esc(tagName) + '</h2>' +
      (tag >= heuteIso() && offenUe > 0 ? '<button class="btn btn-primary btn-sm" type="button" data-aktion="cc-uebertragen"' + (CC.uebertraegt ? ' disabled' : '') + '>' + ico('rechts') +
        (CC.uebertraegt ? 'Wird übertragen …' : 'Alle ' + offenUe + ' an Verkauf übertragen') + '</button>' : '') + '</div>' +
      (amTag.length ? '<div class="ak-tabelle-rahmen"><table class="ak-tabelle ak-cc-liste"><thead><tr><th>Uhrzeit</th><th>Berater</th><th>Kunde</th><th>Telefon</th><th>Ort</th><th>Art</th><th>Angerufen</th><th>An Verkauf übertragen</th></tr></thead><tbody>' +
        amTag.map(function (t) {
          var st = CC.status[String(t.id)] || {};
          var abgesagt = t.status === 'abgesagt';
          return '<tr class="' + (abgesagt ? 'ak-cc-abgesagt' : '') + '"><td class="zahlen"><b>' + esc(t.zeit) + '</b></td><td>' + esc(t.berater) +
            (abgesagt || t.datum < heuteIso() ? '' : ccWechselAuswahl([t.id], t.berater, 'Berater ändern')) + '</td>' +
            '<td><strong>' + esc(t.vorname + ' ' + t.nachname) + '</strong>' + (abgesagt ? '<small class="ak-tag err">abgesagt' + (t.absagegrund ? ': ' + esc(t.absagegrund) : '') + '</small>' : '') + '</td>' +
            '<td>' + (ccTelefon(t.mobil) || '') + (t.mobil && t.telefon ? '<br>' : '') + (ccTelefon(t.telefon) || '') + (!t.mobil && !t.telefon ? '<span class="muted">–</span>' : '') + '</td>' +
            '<td>' + esc([t.plz, t.ort].filter(Boolean).join(' ')) + (t.strasse ? '<small>' + esc(t.strasse) + '</small>' : '') + '</td>' +
            '<td>' + esc(t.art || '') + '</td>' +
            '<td>' + (abgesagt ? '' : '<input type="checkbox" class="ak-cc-haken" data-cc-feld="angerufen" data-id="' + esc(t.id) + '" aria-label="Angerufen"' + (st.angerufen ? ' checked' : '') + '>') + '</td>' +
            '<td>' + (abgesagt ? '' : t.uebertragen_am ? '<span class="ak-tag ok" title="laut CRM-Verlauf">' + ico('haken') + new Date(t.uebertragen_am).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + ' Uhr</span>'
              : t.datum < heuteIso() ? '<span class="muted">–</span>' : '<span class="ak-tag warn">noch offen</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="ak-leer">An diesem Tag hat keiner der Berater einen Termin.</p>') + '</section>';

    // Kalender: nächste 7 Tage, je Berater
    var berater = (CC.daten && CC.daten.berater) || [];
    var tage = []; for (var i = 0; i < 7; i++) tage.push(tagPlus(heuteIso(), i));
    html += '<section class="ak-karte mt-24"><div class="ak-karte-kopf"><h2>Kalender · nächste 7 Tage</h2>' +
      (CC.geladenAm ? '<span class="tiny">Stand ' + datum(CC.geladenAm, true) + '</span>' : '') + '</div><div class="ak-tabelle-rahmen"><table class="ak-tabelle ak-cc-kalender"><thead><tr><th>Tag</th>' +
      berater.map(function (b) { return '<th>' + esc(b) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      tage.map(function (d) {
        return '<tr' + (d === tag ? ' class="ak-cc-aktiv"' : '') + '><td class="nowrap"><button type="button" class="ak-link" data-aktion="cc-tag" data-wert="=' + d + '">' +
          esc(new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit' })) + '</button></td>' +
          berater.map(function (b) {
            var l = termine.filter(function (t) { return t.datum === d && klein2(t.berater) === klein2(b); });
            var wechselIds = d >= heuteIso() ? l.filter(function (t) { return t.status !== 'abgesagt'; }).map(function (t) { return t.id; }) : [];
            return '<td>' + (wechselIds.length ? ccWechselAuswahl(wechselIds, b, wechselIds.length === 1 ? 'Übergeben an …' : 'Alle ' + wechselIds.length + ' übergeben an …') : '') + (l.length ? l.map(function (t, k) {
              var f = k > 0 ? CC.fahrten.filter(function (x) { return x.datum === d && klein2(x.berater) === klein2(b) && x.bis_zeit === t.zeit; })[0] : null;
              return (f && f.minuten != null ? '<span class="ak-cc-fahrt' + (f.minuten > MAX_FAHRT ? ' zu-weit' : '') + '">' + ico('auto') + f.minuten + ' Minuten</span>' : '') +
                '<div class="ak-cc-termin' + (t.status === 'abgesagt' ? ' abgesagt' : '') + '"><b>' + esc(t.zeit) + '</b> ' + esc(t.ort || t.plz || '') + '<small>' + esc(t.art || '') + (t.status === 'abgesagt' ? ' · abgesagt' : '') + '</small></div>';
            }).join('') : '<span class="muted">–</span>') + '</td>';
          }).join('') + '</tr>';
      }).join('') + '</tbody></table></div></section>';

    html += '<section class="ak-karte mt-24"><h2>Einstellungen</h2><form class="ak-formular mt-16" data-form="cc-berater" novalidate>' +
      '<div class="field"><label for="cc-berater">Berater im Callcenter (ein Name je Zeile, genau wie im CRM)</label><textarea class="textarea" id="cc-berater" name="berater" style="min-height:110px">' +
      esc(berater.join('\n')) + '</textarea></div><p class="hilfe">Die Akademie prüft stündlich die Fahrzeiten zwischen den Terminen dieser Berater (Warnung ab ' + MAX_FAHRT +
      ' Minuten Fahrt oder bei Überschneidungen) und erinnert ab 18 Uhr an alle Termine für morgen, die noch nicht als „an Verkauf übertragen“ abgehakt sind.</p>' +
      '<div class="form-msg err" role="alert"></div><div><button class="btn btn-primary btn-sm" type="submit">Speichern</button></div></form></section>';
    setzen(html);
  }
  function klein2(x) { return String(x || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function ccWechselAuswahl(ids, von, text) {
    var andere = ((CC.daten && CC.daten.berater) || []).filter(function (b) { return klein2(b) !== klein2(von); });
    if (!ids.length || !andere.length) return '';
    return '<select class="select ak-cc-wechsel" data-cc-wechsel="' + esc(ids.join(',')) + '" data-von="' + esc(von) + '" aria-label="' + esc(text) + '"' + (CC.wechselt ? ' disabled' : '') + '>' +
      '<option value="">' + esc(text) + '</option>' + andere.map(function (b) { return '<option value="' + esc(b) + '">→ ' + esc(b) + '</option>'; }).join('') + '</select>';
  }
  function ccWechseln(sel) {
    var ids = sel.getAttribute('data-cc-wechsel').split(',').map(Number), von = sel.getAttribute('data-von'), nach = sel.value;
    if (!nach) return;
    var n = ids.length;
    if (!confirm((n === 1 ? 'Den Termin' : 'Alle ' + n + ' Termine') + ' von ' + von + ' an ' + nach + ' übergeben?\n\nDas wird sofort im CRM-Kalender geändert.')) { sel.value = ''; return; }
    CC.wechselt = true; var y = window.scrollY; vCallcenter(); window.scrollTo(0, y);
    D.crmAufrufen('berater_wechseln', { termin_ids: ids, berater: nach }).then(function (r) {
      if (!r || !r.ok) throw Object.assign(new Error((r && r.meldung) || 'Der Berater konnte nicht geändert werden.'), { anzeigen: true });
      toast(r.fehler ? r.geaendert + ' geändert, ' + r.fehler + ' fehlgeschlagen: ' + ((r.ergebnisse || []).filter(function (e) { return !e.ok; })[0] || {}).meldung
        : (r.geaendert === 1 ? 'Termin' : r.geaendert + ' Termine') + ' jetzt bei ' + nach + '.', !!r.fehler);
    }).catch(fehlerZeigen).then(function () { CC.wechselt = false; return ccLaden(true); });
  }
  function ccUebertragen() {
    var tag = CC.tag;
    var offen = (CC.daten ? CC.daten.termine : []).filter(function (t) { return t.datum === tag && t.status !== 'abgesagt' && !t.uebertragen_am; });
    if (!offen.length) { toast('Alle Termine an diesem Tag sind schon übertragen.'); return; }
    var tagName = new Date(tag + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit' });
    if (!confirm(offen.length + (offen.length === 1 ? ' Termin' : ' Termine') + ' vom ' + tagName + ' jetzt an den Verkauf übertragen?')) return;
    CC.uebertraegt = true; var y = window.scrollY; vCallcenter(); window.scrollTo(0, y);
    return D.crmAufrufen('uebertragen_ausfuehren', { tag: tag }).then(function (r) {
      if (!r || !r.ok) throw Object.assign(new Error((r && r.meldung) || 'Übertragung fehlgeschlagen.'), { anzeigen: true });
      var fehler = (r.ergebnisse || []).filter(function (e) { return e.ergebnis === 'fehler'; });
      toast((r.uebertragen ? r.uebertragen + (r.uebertragen === 1 ? ' Termin' : ' Termine') + ' an den Verkauf übertragen.' : 'Nichts Neues übertragen.') +
        (r.schon ? ' ' + r.schon + ' waren schon übertragen.' : '') +
        (fehler.length ? ' Fehler bei: ' + fehler.map(function (e) { return e.zeit + ' ' + String(e.berater || '').split(' ')[0] + (e.meldung ? ' (' + e.meldung + ')' : ''); }).join(', ') : ''), !!fehler.length);
    }).catch(fehlerZeigen).then(function () { CC.uebertraegt = false; return ccLaden(true); });
  }

  /* =======================================================================
     ROUTEN – angeklickte Häuser der Gebietsplanung auf der Karte
     ======================================================================= */
  var ROUTE_STATUS = {
    besucht: ['Besucht', '#2563eb'], niemand_erreicht: ['Niemand erreicht', '#f59e0b'], qualifiziert: ['Qualifiziert', '#16a34a'],
    termin: ['Termin vereinbart', '#9333ea'], kein_interesse: ['Kein Interesse', '#dc2626'], nicht_erneut: ['Nicht erneut besuchen', '#1f2937']
  };
  var RT = { tag: null, person: '', punkte: null, laedt: false, fehler: '', karte: null };

  function leafletLaden() {
    if (window.L) return Promise.resolve();
    if (RT.leaflet) return RT.leaflet;
    RT.leaflet = new Promise(function (ok, fehler) {
      var css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css';
      document.head.appendChild(css);
      var js = document.createElement('script');
      js.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
      js.onload = ok; js.onerror = function () { fehler(new Error('Karte konnte nicht geladen werden.')); };
      document.head.appendChild(js);
    });
    return RT.leaflet;
  }

  async function rtLaden() {
    RT.laedt = true; RT.fehler = '';
    var von = new Date(RT.tag + 'T00:00:00'), bis = new Date(von.getTime() + 86400000);
    try { RT.punkte = await D.routenPunkte(von.toISOString(), bis.toISOString()) || []; }
    catch (e) { RT.punkte = []; RT.fehler = e && e.anzeigen ? e.message : 'Routen konnten nicht geladen werden.'; }
    RT.laedt = false;
    if (/^(route|admin)$/.test(pfad()[0] || '')) vRouten();
  }

  function rtSchluessel(x) { return x.nutzer_id || ('crm:' + x.crm_name); }
  function rtName(x) {
    if (x.nutzer_id) { var p = (S.profile.length ? S.profile : [S.profil]).filter(function (q) { return q && q.id === x.nutzer_id; })[0]; if (p) return name(p); }
    return x.crm_name || 'Unbekannt';
  }
  function km(a, b) {
    var r = function (x) { return x * Math.PI / 180; }, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
    var h = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.pow(Math.sin(dLng / 2), 2);
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  }
  function uhr(iso) { return new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); }

  function vRouten() {
    if (!RT.tag) RT.tag = heuteIso();
    if (RT.punkte === null && !RT.laedt) { rtLaden(); }
    var admin = pfad()[0] === 'admin' && darf('routen');
    var alle = RT.punkte || [];
    var personen = {};
    alle.forEach(function (x) { var k = rtSchluessel(x); personen[k] = personen[k] || { name: rtName(x), anzahl: 0 }; personen[k].anzahl++; });
    var schluessel = Object.keys(personen).sort(function (a, b) { return personen[b].anzahl - personen[a].anzahl; });
    if (!admin) RT.person = S.profil.id;
    else if (!personen[RT.person]) RT.person = schluessel[0] || '';
    var punkte = alle.filter(function (x) { return rtSchluessel(x) === RT.person; });
    var strecke = 0; for (var i = 1; i < punkte.length; i++) strecke += km(punkte[i - 1], punkte[i]);
    var zaehl = {}; punkte.forEach(function (x) { zaehl[x.status] = (zaehl[x.status] || 0) + 1; });
    var tagName = new Date(RT.tag + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });

    var html = '<div class="ak-kopf"><div><span class="eyebrow">' + (admin ? (istAdmin() ? 'Admin' : 'Team') : 'Deine Route') + '</span><h1>' + (admin ? 'Routen' : 'Meine Route') + '</h1>' +
      '<p>Jedes in der Gebietsplanung angeklickte Haus mit Uhrzeit, in der Reihenfolge der Klicks. Aktualisiert alle 10 Minuten. Gespeichert werden nur Koordinaten, Uhrzeit und Ergebnis, keine Adressen; nach 30 Tagen wird gelöscht.</p></div>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="rt-neu">' + ico('laden') + 'Aktualisieren</button></div>' +
      '<div class="ak-cc-tage"><button class="btn btn-ghost btn-sm" type="button" data-aktion="rt-tag" data-wert="-1" aria-label="Vortag">' + ico('links') + '</button>' +
      '<strong>' + esc(tagName) + (RT.tag === heuteIso() ? ' <span class="ak-tag">heute</span>' : '') + '</strong>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="rt-tag" data-wert="1" aria-label="Folgetag"' + (RT.tag >= heuteIso() ? ' disabled' : '') + '>' + ico('rechts') + '</button>' +
      (admin && schluessel.length ? '<select class="select" data-rt-person aria-label="Mitarbeiter">' + schluessel.map(function (k) {
        return '<option value="' + esc(k) + '"' + (k === RT.person ? ' selected' : '') + '>' + esc(personen[k].name) + ' (' + personen[k].anzahl + ')' + (k.indexOf('crm:') === 0 ? ' – nicht in der Akademie' : '') + '</option>';
      }).join('') + '</select>' : '') + '</div>';

    if (RT.fehler) html += '<div class="ak-hinweis" style="margin-bottom:16px">' + esc(RT.fehler) + '</div>';
    if (RT.laedt && RT.punkte === null) { setzen(html + '<p class="ak-leer">Wird geladen …</p>'); return; }
    if (!punkte.length) {
      setzen(html + '<p class="ak-leer">' + (admin ? 'An diesem Tag wurden keine Häuser angeklickt.' : 'An diesem Tag hast du keine Häuser in der Gebietsplanung angeklickt.') + '</p>');
      return;
    }
    var erste = punkte[0], letzte = punkte[punkte.length - 1];
    var dauer = Math.round((new Date(letzte.zeit) - new Date(erste.zeit)) / 60000);
    html += '<div class="ak-kennzahlen">' +
      '<div class="ak-kennzahl"><div class="v">' + fmt(punkte.length) + '</div><div class="k">Häuser angeklickt</div></div>' +
      '<div class="ak-kennzahl"><div class="v">' + uhr(erste.zeit) + '–' + uhr(letzte.zeit) + '</div><div class="k">erster bis letzter Klick (' + Math.floor(dauer / 60) + ' Stunden ' + (dauer % 60) + ' Minuten)</div></div>' +
      '<div class="ak-kennzahl"><div class="v">' + String(Math.round(strecke * 10) / 10).replace('.', ',') + '</div><div class="k">Kilometer von Haus zu Haus (Luftlinie)</div></div>' +
      '<div class="ak-kennzahl"><div class="v">' + (zaehl.niemand_erreicht || 0) + '</div><div class="k">nicht angetroffen</div></div></div>' +
      '<section class="ak-karte ak-rt-karte-rahmen"><div class="ak-legende">' + Object.keys(ROUTE_STATUS).map(function (k) {
        return '<span><i class="ak-farbe" style="background:' + ROUTE_STATUS[k][1] + '"></i>' + ROUTE_STATUS[k][0] + (zaehl[k] ? ' (' + zaehl[k] + ')' : '') + '</span>';
      }).join('') + '</div><div id="ak-rt-karte" class="ak-rt-karte" role="img" aria-label="Karte der angeklickten Häuser"></div>' +
      '<p class="tiny mt-8">Linie = Reihenfolge der Klicks. Start ' + uhr(erste.zeit) + ' Uhr (Kreis mit Rand), Ende ' + uhr(letzte.zeit) + ' Uhr. Kartendaten © OpenStreetMap-Mitwirkende.</p></section>';

    // Pausen (über 30 Min. ohne Klick) und Stundenübersicht
    var pausen = [];
    for (var j = 1; j < punkte.length; j++) {
      var m = (new Date(punkte[j].zeit) - new Date(punkte[j - 1].zeit)) / 60000;
      if (m >= 30) pausen.push(uhr(punkte[j - 1].zeit) + '–' + uhr(punkte[j].zeit) + ' (' + Math.round(m) + ' Minuten)');
    }
    var stunden = {};
    punkte.forEach(function (x) { var h2 = new Date(x.zeit).getHours(); stunden[h2] = (stunden[h2] || 0) + 1; });
    html += '<section class="ak-karte mt-24"><div class="ak-karte-kopf"><h2>Ablauf des Tages</h2></div>' +
      '<div class="ak-rt-stunden">' + Object.keys(stunden).sort(function (a, b) { return a - b; }).map(function (h2) {
        return '<div><span>' + h2 + ' Uhr</span><span class="ak-balken"><i style="width:' + Math.min(100, stunden[h2] / 40 * 100) + '%"></i></span><b>' + stunden[h2] + '</b></div>';
      }).join('') + '</div>' +
      (pausen.length ? '<p class="small mt-16"><strong>Pausen über 30 Minuten:</strong> ' + pausen.join(', ') + '</p>' : '<p class="small mt-16 muted">Keine Pause über 30 Minuten.</p>') + '</section>';
    setzen(html);

    leafletLaden().then(function () {
      var el = document.getElementById('ak-rt-karte');
      if (!el) return;
      if (RT.karte) { try { RT.karte.remove(); } catch (e) { /* egal */ } }
      var karte = RT.karte = window.L.map(el, { scrollWheelZoom: false });
      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(karte);
      var linie = punkte.map(function (x) { return [x.lat, x.lng]; });
      window.L.polyline(linie, { color: getComputedStyle(document.documentElement).getPropertyValue('--brass').trim() || '#ab8223', weight: 3, opacity: .8 }).addTo(karte);
      punkte.forEach(function (x, i) {
        var f = (ROUTE_STATUS[x.status] || ['', '#6b7280'])[1];
        window.L.circleMarker([x.lat, x.lng], { radius: i === 0 || i === punkte.length - 1 ? 8 : 5, color: i === 0 || i === punkte.length - 1 ? '#111' : '#fff', weight: 2, fillColor: f, fillOpacity: 1 })
          .bindTooltip(uhr(x.zeit) + ' Uhr · ' + ((ROUTE_STATUS[x.status] || [x.status])[0]) + (i === 0 ? ' · Start' : i === punkte.length - 1 ? ' · Ende' : ''))
          .addTo(karte);
      });
      karte.fitBounds(window.L.latLngBounds(linie).pad(0.15));
    }).catch(function (e) { var el = document.getElementById('ak-rt-karte'); if (el) el.innerHTML = '<p class="ak-leer">' + esc(e.message) + '</p>'; });
  }
  /* =======================================================================
     GEBIETSPLANUNG – Vorschläge aus OpenStreetMap und Marktstammdatenregister
     (assets/data/gebietsplanung.json, erzeugt mit tools/gebietsplanung/),
     abzüglich der bestehenden CRM-Gebiete, Namen fortlaufend, Tagesplan.
     Im CRM angelegt wird erst nach ausdrücklicher Freigabe.
     ======================================================================= */
  var GP_VERSION = '20261206d';
  var GP_BELEGT_AB = 0.15;
  var GP_START_AB = '2027-01-04';  // Wunsch der Vertriebsleitung: Gebiete werden erst ab Mo. 04.01.2027 vergeben       // ab 15 % der Häuser schon in einem CRM-Gebiet → auslassen
  var GP = { daten: null, crm: null, gespeichert: null, laedt: false, fehler: '', karte: null, plan: [], summe: {},
             start: null, tage: 10, samstag: false, aus: {}, zuweisen: true, sendet: false, ergebnis: null,
             ansicht: 'plan', alle: false, gewaehlt: null };
  var GP_FARBEN = ['#2563eb', '#16a34a', '#9333ea', '#dc2626', '#ea580c', '#0891b2', '#ca8a04', '#db2777', '#4f46e5', '#059669', '#7c3aed', '#be123c'];

  async function gpLaden() {
    GP.laedt = true; GP.fehler = '';
    try {
      var r = await Promise.all([
        fetch('assets/data/gebietsplanung.json?v=' + GP_VERSION).then(function (x) { if (!x.ok) throw new Error('Datei fehlt'); return x.json(); }),
        D.crmAufrufen('gebiete_karte').catch(function (e) { return { ok: false, meldung: e && e.message }; }),
        D.einstellung('gebietsplan').catch(function () { return null; }),
        D.einstellung('gebietsplan_partner').catch(function () { return null; })
      ]);
      GP.aus = (r[3] && r[3].aus) || {}; GP.ausGrund = (r[3] && r[3].grund) || {};
      GP.daten = r[0];
      GP.crm = r[1] && r[1].ok ? r[1] : { gebiete: [], nutzer: [], fehlt: true, meldung: (r[1] && r[1].meldung) || '' };
      GP.gespeichert = r[2];
      gpAufbereiten();
      gpPlanen();
    } catch (e) { console.error(e); GP.fehler = 'Die Gebietsvorschläge konnten nicht geladen werden.'; }
    GP.laedt = false;
    if (pfad()[1] === 'gebiete') vGebiete();
  }

  function gpOrtKey(s) { return String(s || '').toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9äöü]/g, ''); }
  function gpImPolygon(lat, lng, poly) {
    var drin = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var yi = poly[i][0], xi = poly[i][1], yj = poly[j][0], xj = poly[j][1];
      if (((yi > lat) !== (yj > lat)) && (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi)) drin = !drin;
    }
    return drin;
  }
  /* CRM-Umriss als [[lat,lng],…] – falls [lng,lat] geliefert wird, drehen */
  function gpUmriss(poly) {
    var p = (poly || []).map(function (x) { return Array.isArray(x) ? [Number(x[0]), Number(x[1])] : [Number(x.lat), Number(x.lng)]; })
      .filter(function (x) { return isFinite(x[0]) && isFinite(x[1]); });
    if (p.length && p[0][0] < 20 && p[0][1] > 40) p = p.map(function (x) { return [x[1], x[0]]; });
    return p;
  }

  function gpAufbereiten() {
    var crm = GP.crm.gebiete.map(function (g) {
      var poly = gpUmriss(g.polygon);
      if (poly.length < 3) return null;
      var la = poly.map(function (p) { return p[0]; }), ln = poly.map(function (p) { return p[1]; });
      return { g: g, poly: poly, b: [Math.min.apply(null, la), Math.max.apply(null, la), Math.min.apply(null, ln), Math.max.apply(null, ln)] };
    }).filter(Boolean);
    GP.crmUmrisse = crm;

    // höchste Nummer „<Ort> 0.N“ je Ort im CRM
    var nummer = {}, namen = {};
    GP.crm.gebiete.forEach(function (g) {
      var n = String(g.name || '').trim();
      namen[klein2(n)] = true;
      var m = /^(.*?)\s*(\d+)\s*[.,]\s*(\d+)/.exec(n);
      if (m && Number(m[2]) === 0) { var k = gpOrtKey(m[1]); nummer[k] = Math.max(nummer[k] || 0, Number(m[3])); }
    });
    // Namen aus dem festgelegten Plan sind vergeben; Gebiete offener Plantage sind „fest“
    var fest = gpFest(), festI = {};
    if (fest) fest.tage.forEach(function (t) {
      (t.gebiete || []).forEach(function (g) {
        var n = String(g.name || '').trim();
        namen[klein2(n)] = true;
        var m = /^(.*?)\s*(\d+)\s*[.,]\s*(\d+)/.exec(n);
        if (m && Number(m[2]) === 0) { var k = gpOrtKey(m[1]); nummer[k] = Math.max(nummer[k] || 0, Number(m[3])); }
        if (t.status === 'offen' && g.i != null) festI[g.i] = g;
      });
    });
    // gleicher Ortsname in zwei Gemeinden (z. B. Oberweier) → Gemeinde dazuschreiben
    var gemeindenJeOrt = {};
    GP.daten.gebiete.forEach(function (k) { var o = gpOrtKey(k.o); (gemeindenJeOrt[o] = gemeindenJeOrt[o] || {})[k.g] = true; });
    var ersteGemeinde = {};
    GP.daten.gebiete.forEach(function (k) {
      k.ok = k.g + '|' + k.o;
      var o = gpOrtKey(k.o);
      if (!ersteGemeinde[o]) ersteGemeinde[o] = k.g;
      k.ortName = Object.keys(gemeindenJeOrt[o]).length > 1 && ersteGemeinde[o] !== k.g && k.o !== k.g ? k.o + ' (' + k.g + ')' : k.o;
      // Stichproben-Häuser in bestehenden CRM-Gebieten?
      var drin = 0;
      k.pt.forEach(function (p) {
        for (var i = 0; i < crm.length; i++) {
          var b = crm[i].b;
          if (p[0] < b[0] || p[0] > b[1] || p[1] < b[2] || p[1] > b[3]) continue;
          if (gpImPolygon(p[0], p[1], crm[i].poly)) { drin++; break; }
        }
      });
      k.belegt = k.pt.length ? drin / k.pt.length : 0;
      k.status = k.belegt >= GP_BELEGT_AB ? 'crm' : k.e ? 'frei' : 'schwach';
      k.name = '';
      var f = festI[k.i];
      if (f && f.p0 && k.p[0] && f.p0[0] === k.p[0][0] && f.p0[1] === k.p[0][1]) { k.status = 'fest'; k.name = f.name; }
      if (k.status === 'frei') {
        var key = gpOrtKey(k.ortName), nr = nummer[key] || 0, name;
        do { nr++; name = k.ortName + ' 0.' + nr; } while (namen[klein2(name)]);
        nummer[key] = nr; namen[klein2(name)] = true; k.name = name;
      }
    });
  }

  function gpPartner() {
    return S.profile.filter(function (p) { return p.rolle === 'partner' && p.status === 'aktiv'; })
      .sort(function (a, b) { return name(a).localeCompare(name(b)); })
      .map(function (p, i) {
        var crmName = p.crm_name || name(p);
        var u = (GP.crm ? GP.crm.nutzer : []).filter(function (x) { return klein2(x.name) === klein2(crmName) || klein2(x.name) === klein2(name(p)); })[0];
        return { id: p.id, i: i, name: name(p), crmName: crmName, crmId: u ? u.id : null, farbe: GP_FARBEN[i % GP_FARBEN.length] };
      });
  }
  function gpAktivePartner() { return gpPartner().filter(function (p) { return !GP.aus[p.id]; }); }
  /* Qualifizierte Leads der letzten 30 Tage (bei Gleichstand 90 Tage) – wer am meisten
     qualifiziert, bekommt am Tag das etwas bessere Gebiet */
  function gpQuali(id, tage) { return summeCrm(letzteTage(crmVon(id), tage || 30)).quali; }
  function gpRangfolge(partner) {
    return partner.slice().sort(function (a, b) {
      return gpQuali(b.id) - gpQuali(a.id) || gpQuali(b.id, 90) - gpQuali(a.id, 90) || a.i - b.i;
    });
  }

  /* Festgelegter Plan (einstellungen.gebietsplan, version 2): Tage mit Status offen /
     freigegeben / uebersprungen. Abends um 18 Uhr fragt der Server per Push nach dem
     nächsten Tag; erst das Go legt die Gebiete im CRM an und weist sie zu. */
  function gpFest() { var g = GP.gespeichert; return g && g.version === 2 && Array.isArray(g.tage) ? g : null; }
  function gpStandardStart() {
    var ab = tagPlus(heuteIso(), 1), fest = gpFest();
    if (ab < GP_START_AB) ab = GP_START_AB;
    if (fest && fest.tage.length) {
      var letzter = fest.tage.map(function (t) { return t.tag; }).sort().pop();
      if (letzter >= ab) ab = tagPlus(letzter, 1);
    }
    return ab;
  }
  function gpNaechsterTag() {
    var fest = gpFest(), heute = heuteIso();
    return fest ? fest.tage.filter(function (t) { return t.status === 'offen' && t.tag >= heute; }).sort(function (a, b) { return a.tag < b.tag ? -1 : 1; })[0] || null : null;
  }

  function gpArbeitstage() {
    var tage = [], d = new Date((GP.start || gpStandardStart()) + 'T12:00:00');
    while (tage.length < GP.tage) {
      var w = d.getDay();
      if (w !== 0 && (w !== 6 || GP.samstag)) tage.push(isoVon(d));
      d.setDate(d.getDate() + 1);
    }
    return tage;
  }

  /* Tagesplan: jeden Tag bekommt jeder Partner ein Gebiet. Die Gebiete eines
     Tages kommen möglichst aus demselben Ort und sind ähnlich gut (kleinste
     Spannweite der Noten). Ist eins trotzdem etwas besser, bekommt es der Partner
     mit den meisten qualifizierten Leads (letzte 30 Tage), das nächste der zweite usw. */
  function gpPlanen() {
    var partner = gpAktivePartner(), P = partner.length;
    var schlange = GP.daten.gebiete.filter(function (k) { return k.status === 'frei'; });
    var summe = {}; partner.forEach(function (p) { summe[p.id] = 0; });
    var plan = [];
    GP.daten.gebiete.forEach(function (k) { k.plan = null; });
    var alleP = gpPartner(), fest = gpFest(), nachI = {};
    GP.daten.gebiete.forEach(function (k) { if (k.status === 'fest') nachI[k.i] = k; });
    if (fest) fest.tage.forEach(function (t) {
      if (t.status !== 'offen') return;
      (t.gebiete || []).forEach(function (g) {
        var k = nachI[g.i]; if (!k) return;
        var p = alleP.filter(function (x) { return x.id === g.partner_id; })[0] || { id: g.partner_id, name: g.partner || '–', farbe: '#6b7280', i: 99 };
        k.plan = { tag: t.tag, p: p, fest: true };
        if (summe[p.id] != null) summe[p.id] += k.s;
      });
    });
    if (P) gpArbeitstage().forEach(function (tag) {
      if (!schlange.length) return;
      var ort = schlange[0].ok;
      var gleich = schlange.filter(function (k) { return k.ok === ort; });
      var pool, wahl;
      if (gleich.length >= P) pool = gleich.slice(0, Math.min(gleich.length, 2 * P));
      else {
        // Rest des Orts komplett nehmen und mit den am besten passenden Gebieten der nächsten Orte auffüllen
        // (erst der nächste Ort der Reihenfolge, nur wenn der nicht reicht, der übernächste)
        var mittel = gleich.reduce(function (a, k) { return a + k.s; }, 0) / gleich.length;
        var fehlt = P - gleich.length, nachOrt = {}, reihe = [];
        schlange.forEach(function (k) {
          if (k.ok === ort) return;
          if (!nachOrt[k.ok]) { nachOrt[k.ok] = []; reihe.push(k.ok); }
          nachOrt[k.ok].push(k);
        });
        pool = gleich.slice();
        for (var r = 0; r < reihe.length && fehlt > 0; r++) {
          var kand = nachOrt[reihe[r]].slice(0, 2 * P);
          if (kand.length > fehlt) kand.sort(function (a, b) { return Math.abs(a.s - mittel) - Math.abs(b.s - mittel); });
          var nimm = kand.slice(0, fehlt);
          pool = pool.concat(nimm); fehlt -= nimm.length;
        }
      }
      wahl = pool;
      if (pool.length > P) {
        var sortiert = pool.slice().sort(function (a, b) { return b.s - a.s; }), beste = null, spanne = 1e9;
        for (var i = 0; i + P <= sortiert.length; i++) {
          var f = sortiert.slice(i, i + P);
          if (f.indexOf(pool[0]) === -1) continue;          // das älteste Gebiet muss mit (sonst bleibt es liegen)
          if (f[0].s - f[P - 1].s < spanne) { spanne = f[0].s - f[P - 1].s; beste = f; }
        }
        wahl = beste || pool.slice(0, P);
      }
      schlange = schlange.filter(function (k) { return wahl.indexOf(k) === -1; });
      var g2 = wahl.slice().sort(function (a, b) { return b.s - a.s; });
      var ps = gpRangfolge(partner);   // bestes Gebiet → meiste qualifizierte Leads
      var zuw = g2.map(function (k, j) { return { p: ps[j], k: k }; });
      zuw.forEach(function (z) { summe[z.p.id] += z.k.s; z.k.plan = { tag: tag, p: z.p }; });
      zuw.sort(function (a, b) { return a.p.i - b.p.i; });
      plan.push({ tag: tag, zuw: zuw });
    });
    GP.plan = plan; GP.summe = summe;
  }

  function gpFarbe(s) {
    var t = Math.max(0, Math.min(1, (s - 35) / 50));
    return 'hsl(' + Math.round(t * 120) + ', 68%, 42%)';
  }
  function gpFahrt(k) { return k.f != null ? Math.round(k.f) + ' Minuten' : '–'; }
  function gpProzent(x) { return Math.round(x * 100) + ' Prozent'; }
  function gpKomma(x) { return String(x).replace('.', ','); }
  function gpTagKurz(iso) { return new Date(iso + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit' }); }

  function gpInfo(k) {
    return '<strong>' + esc(k.name || k.ortName) + '</strong>' + (k.status === 'schwach' ? ' <em>(nicht empfohlen)</em>' : '') +
      '<br>' + esc(k.g) + (k.plz ? ' · Postleitzahl ' + esc(k.plz) : '') +
      '<br>' + k.h + ' Häuser, etwa ' + k.we + ' Wohnungen' +
      '<br>Mehrfamilienhäuser: ' + gpProzent(k.mfh) + ' der Wohnungen' +
      '<br>Häuserdichte: ' + gpKomma(k.d) + ' Häuser pro Hektar' +
      '<br>Häuser mit Photovoltaik (im Postleitzahlgebiet): ' + gpProzent(k.pv) + (k.opv ? ' · ' + k.opv + ' Anlagen auf der Karte eingetragen' : '') +
      '<br>Laufweg: etwa ' + gpKomma(k.km) + ' Kilometer' +
      '<br>Fahrzeit ab Karlsruhe: ' + gpFahrt(k) +
      '<br><b>Note ' + k.s + '</b>' + (k.belegt > 0 ? ' · ' + gpProzent(k.belegt) + ' schon im CRM' : '') +
      (k.plan ? '<br>Plan: ' + esc(gpTagKurz(k.plan.tag)) + ' · ' + esc(k.plan.p.name) : '');
  }

  function vGebiete() {
    if (!GP.daten && !GP.laedt && !GP.fehler) { gpLaden(); }
    var html = '<div class="ak-kopf"><div><span class="eyebrow">Admin</span><h1>Gebietsplanung</h1>' +
      '<p>Vorschläge mit mindestens 250 Häusern: zuerst südlich von Karlsruhe bis Baden-Baden, danach kreisend um Karlsruhe – auch westlich über den Rhein in die Pfalz, alles höchstens eine Stunde Fahrt ab Karlsruhe. Bevorzugt werden wenig Mehrfamilienhäuser, dichte Bebauung, wenig Photovoltaik und kurze Laufwege. Bestehende CRM-Gebiete werden ausgelassen. <strong>Die Jungs bekommen ihre Gebiete erst nach deinem Go:</strong> jeden Abend um 18 Uhr kommt eine Push-Nachricht mit den Gebieten für den nächsten Tag.</p></div>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-aktion="gp-neu"' + (GP.laedt ? ' disabled' : '') + '>' + ico('laden') + (GP.laedt ? 'Lädt …' : 'CRM neu abgleichen') + '</button></div>';
    if (GP.fehler) { setzen(html + '<div class="ak-hinweis">' + esc(GP.fehler) + '</div>'); return; }
    if (!GP.daten) { setzen(html + '<p class="ak-leer">Vorschläge und bestehende CRM-Gebiete werden geladen …</p>'); return; }

    var alle = GP.daten.gebiete;
    var frei = alle.filter(function (k) { return k.status === 'frei'; });
    var imCrm = alle.filter(function (k) { return k.status === 'crm'; }).length;
    var partner = gpPartner(), aktiv = gpAktivePartner();
    var geplant = [];
    GP.plan.forEach(function (t) { t.zuw.forEach(function (z) { geplant.push(z); }); });   // nur der neue Vorschlag
    var schnitt = geplant.length ? Math.round(geplant.reduce(function (a, z) { return a + z.k.s; }, 0) / geplant.length) : 0;

    if (GP.crm.fehlt) {
      html += '<div class="ak-hinweis" style="margin-bottom:18px"><strong>Bestehende CRM-Gebiete konnten nicht geladen werden.</strong> ' +
        esc(GP.crm.meldung || '') + ' Ohne diesen Abgleich könnten Vorschläge doppelt sein – das Anlegen im CRM ist deshalb gesperrt. ' +
        'Prüfen, ob die Edge Function <code>crm-abgleich</code> in der neuen Fassung (Modus <code>gebiete_karte</code>) bereitsteht.</div>';
    }
    html += '<div class="ak-kennzahlen">' +
      '<div class="ak-kennzahl"><div class="v">' + fmt(frei.length) + '</div><div class="k">empfohlene neue Gebiete</div></div>' +
      '<div class="ak-kennzahl"><div class="v">' + fmt(GP.crm.gebiete.length) + '</div><div class="k">Gebiete schon im CRM (' + fmt(imCrm) + ' Vorschläge ausgelassen)</div></div>' +
      '<div class="ak-kennzahl"><div class="v">' + geplant.length + '</div><div class="k">im Tagesplan (' + GP.plan.length + ' Tage mit je ' + aktiv.length + ' Partnern)</div></div>' +
      '<div class="ak-kennzahl"><div class="v">' + (schnitt || '–') + '</div><div class="k">Durchschnittliche Note im Plan (0 bis 100)</div></div></div>';

    // Nächster Tag: Go oder überspringen
    var fest = gpFest(), naechster = gpNaechsterTag(), spaeter = null;
    if (naechster && naechster.tag > tagPlus(heuteIso(), 1)) { spaeter = naechster; naechster = null; }   // gefragt wird erst am Vorabend
    if (fest) {
      var offen = fest.tage.filter(function (t) { return t.status === 'offen'; }).length;
      html += '<section class="ak-karte ak-gp-go"><div class="ak-karte-kopf"><h2>' + (naechster ? 'Gebiete für ' + esc(gpTagKurz(naechster.tag)) + ' – passt das?' : 'Festgelegter Plan') + '</h2>' +
        '<span class="tiny">' + offen + ' Tag' + (offen === 1 ? '' : 'e') + ' warten auf dein Go</span></div>';
      if (naechster) {
        html += '<div class="ak-tabelle-rahmen"><table class="ak-tabelle"><thead><tr><th>Partner</th><th>Gebiet</th><th>Note</th><th>Häuser</th><th>CRM</th></tr></thead><tbody>' +
          naechster.gebiete.map(function (g) {
            return '<tr><td>' + esc(g.partner) + '</td><td>' + (g.i != null ? '<button type="button" class="ak-link" data-aktion="gp-zeigen" data-wert="' + g.i + '">' + esc(g.name) + '</button>' : esc(g.name)) + '</td>' +
              '<td class="zahlen">' + (g.s || '–') + '</td><td class="zahlen">' + (g.h || '–') + '</td><td>' + (g.crm_id != null ? 'wird zugewiesen' : '<span class="muted">ohne Zuweisung</span>') + '</td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<div class="ak-knoepfe mt-16"><button class="btn btn-primary" type="button" data-aktion="gp-go" data-wert="' + esc(naechster.tag) + '"' + (GP.sendet || GP.crm.fehlt ? ' disabled' : '') + '>' +
          (GP.sendet ? 'Wird angelegt …' : 'Go – Gebiete an die Jungs geben') + '</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-aktion="gp-ueberspringen" data-wert="' + esc(naechster.tag) + '"' + (GP.sendet ? ' disabled' : '') + '>Tag überspringen</button></div>' +
          '<p class="tiny mt-8">Nach dem Go werden die Gebiete im Horizon CRM angelegt, dem Partner zugewiesen und jeder bekommt eine Push-Nachricht mit seinem Gebiet. Ohne Go passiert nichts.</p>';
      } else {
        html += spaeter
          ? '<p class="small">Erster Plantag: <strong>' + esc(gpTagKurz(spaeter.tag)) + '</strong> – die Frage nach deinem Go kommt am Vorabend (' + esc(gpTagKurz(tagPlus(spaeter.tag, -1))) + ') um 18 Uhr per Push – vorher wird nichts vergeben.</p>'
          : '<p class="small">Kein offener Tag mehr – unten einen neuen Tagesplan festlegen.</p>';
      }
      html += (GP.goErgebnis ? '<div class="ak-hinweis mt-16">' + GP.goErgebnis + '</div>' : '') +
        '<details class="mt-16"><summary class="small">Ganzer festgelegter Plan</summary><div class="ak-tabelle-rahmen mt-8"><table class="ak-tabelle ak-gp-plan"><thead><tr><th>Tag</th><th>Status</th><th>Gebiete</th></tr></thead><tbody>' +
        fest.tage.slice().sort(function (a, b) { return a.tag < b.tag ? -1 : 1; }).map(function (t) {
          var st = t.status === 'freigegeben' ? '<span class="ak-tag ok">freigegeben</span>' : t.status === 'uebersprungen' ? '<span class="ak-tag">übersprungen</span>' : '<span class="ak-tag woche">wartet auf Go</span>';
          return '<tr><td class="nowrap"><b>' + esc(gpTagKurz(t.tag)) + '</b></td><td>' + st + '</td><td>' + (t.gebiete || []).map(function (g) { return esc(g.partner) + ': ' + esc(g.name); }).join(' · ') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        (offen ? '<p class="mt-8"><button class="btn btn-ghost btn-sm" type="button" data-aktion="gp-verwerfen">Offene Tage verwerfen</button></p>' : '') + '</details>' +
        (pushMoeglich() && !PUSH.abo ? '<p class="tiny mt-8">Auf diesem Gerät sind Benachrichtigungen aus – unter <a href="#/profil">Profil</a> einschalten, damit die Abendfrage ankommt.</p>' : '') +
        '</section>';
    }

    // Einstellungen
    html += '<section class="ak-karte' + (fest ? ' mt-24' : '') + '"><div class="ak-karte-kopf"><h2>' + (fest ? 'Weitere Tage planen' : 'Tagesplan einstellen') + '</h2></div><div class="ak-gp-einst">' +
      '<label class="field"><span>Erster Tag</span><input class="input" type="date" data-gp="start" min="' + GP_START_AB + '" value="' + esc(GP.start || gpStandardStart()) + '"></label>' +
      '<label class="field"><span>Arbeitstage</span><input class="input" type="number" min="1" max="60" data-gp="tage" value="' + GP.tage + '"></label>' +
      '<label class="ak-gp-haken"><input type="checkbox" data-gp="samstag"' + (GP.samstag ? ' checked' : '') + '> Samstag mitplanen</label></div>' +
      '<p class="small mt-16"><strong>Partner:</strong></p><div class="ak-gp-partner">' + (partner.length ? partner.map(function (p) {
        return '<label class="ak-gp-haken"><input type="checkbox" data-gp-partner="' + esc(p.id) + '"' + (GP.aus[p.id] ? '' : ' checked') + '>' +
          '<i class="ak-farbe" style="background:' + p.farbe + '"></i>' + esc(p.name) + ' <small class="muted">' + gpQuali(p.id) + ' qualifizierte Leads in 30 Tagen</small>' + (GP.aus[p.id] && GP.ausGrund && GP.ausGrund[p.id] ? ' <small class="muted">– nicht dabei: ' + esc(GP.ausGrund[p.id].replace(/^[^:]*:\s*/, '')) + '</small>' : '') +
          (p.crmId != null ? '' : ' <small class="muted" title="Im CRM kein Mitarbeiter mit dem Namen „' + esc(p.crmName) + '“ gefunden – Gebiet wird ohne Zuweisung angelegt">(nicht im CRM gefunden)</small>') + '</label>';
      }).join('') : '<span class="muted">Keine aktiven Partner.</span>') + '</div>' +
      '<p class="tiny mt-8">Vergeben wird frühestens ab ' + esc(gpTagKurz(GP_START_AB)) + '. Feiertage werden nicht berücksichtigt – bei Bedarf „Erster Tag“ oder die Zahl der Tage anpassen.</p></section>';

    // Karte
    html += '<section class="ak-karte mt-24 ak-rt-karte-rahmen"><div class="ak-karte-kopf"><h2>Karte</h2>' +
      '<div class="ak-filter" style="margin:0">' + [['plan', 'Tagesplan'], ['alle', 'Alle Vorschläge']].map(function (a) {
        return '<button type="button" data-aktion="gp-ansicht" data-wert="' + a[0] + '" aria-pressed="' + (GP.ansicht === a[0]) + '">' + a[1] + '</button>';
      }).join('') + '</div></div>' +
      '<div class="ak-legende">' + (GP.ansicht === 'plan'
        ? aktiv.map(function (p) { return '<span><i class="ak-farbe" style="background:' + p.farbe + '"></i>' + esc(p.name) + '</span>'; }).join('') +
          '<span><i class="ak-farbe" style="background:#9ca3af"></i>weitere Vorschläge</span>'
        : '<span><i class="ak-farbe" style="background:' + gpFarbe(85) + '"></i>Note 85+</span><span><i class="ak-farbe" style="background:' + gpFarbe(60) + '"></i>Note 60</span><span><i class="ak-farbe" style="background:' + gpFarbe(35) + '"></i>Note 35</span>') +
      '<span><i class="ak-farbe" style="background:#374151"></i>schon im CRM</span></div>' +
      '<div id="ak-gp-karte" class="ak-rt-karte ak-gp-karte" role="img" aria-label="Karte der Gebietsvorschläge"></div>' +
      '<p class="tiny mt-8">Klick auf ein Gebiet zeigt die Werte. Daten: © OpenStreetMap-Mitwirkende (Open Database License), Geofabrik-Auszüge Regierungsbezirk Karlsruhe und Pfalz · Marktstammdatenregister der Bundesnetzagentur (Datenlizenz Deutschland – Namensnennung – Version 2.0) · Stand ' + esc(datum(GP.daten.stand + 'T12:00:00')) + '.</p></section>';

    // Tagesplan-Tabelle
    html += '<section class="ak-karte mt-24"><div class="ak-karte-kopf"><h2>' + (fest ? 'Vorschlag für weitere Tage' : 'Tagesplan') + '</h2><span class="tiny">je Partner ein Gebiet pro Tag, möglichst im selben Ort, ähnlich gute Noten – das beste bekommt, wer die meisten qualifizierten Leads hat</span></div>' +
      (GP.plan.length ? '<div class="ak-tabelle-rahmen"><table class="ak-tabelle ak-gp-plan"><thead><tr><th>Tag</th><th>Ort</th>' +
        aktiv.map(function (p) { return '<th><i class="ak-farbe" style="background:' + p.farbe + '"></i> ' + esc(p.name) + '</th>'; }).join('') + '<th>Spanne</th></tr></thead><tbody>' +
        GP.plan.map(function (t) {
          var orte = {}; t.zuw.forEach(function (z) { orte[z.k.ortName] = true; });
          var noten = t.zuw.map(function (z) { return z.k.s; });
          return '<tr><td class="nowrap"><b>' + esc(gpTagKurz(t.tag)) + '</b></td><td>' + esc(Object.keys(orte).join(', ')) + '</td>' +
            aktiv.map(function (p) {
              var z = t.zuw.filter(function (x) { return x.p.id === p.id; })[0];
              return '<td>' + (z ? '<button type="button" class="ak-link" data-aktion="gp-zeigen" data-wert="' + z.k.i + '">' + esc(z.k.name) + '</button>' +
                '<small>Note ' + z.k.s + ' · ' + z.k.h + ' Häuser · ' + gpKomma(z.k.km) + ' Kilometer Laufweg · ' + gpFahrt(z.k) + ' Fahrt ab Karlsruhe</small>' : '<span class="muted">–</span>') + '</td>';
            }).join('') + '<td class="zahlen">' + (noten.length > 1 ? (Math.max.apply(null, noten) - Math.min.apply(null, noten)) : 0) + '</td></tr>';
        }).join('') + '</tbody><tfoot><tr><td colspan="2"><b>Summe der Noten</b></td>' +
        aktiv.map(function (p) { return '<td class="zahlen"><b>' + fmt(GP.summe[p.id] || 0) + '</b></td>'; }).join('') + '<td></td></tr></tfoot></table></div>'
        : '<p class="ak-leer">' + (aktiv.length ? 'Keine freien Gebiete mehr.' : 'Mindestens einen Partner auswählen.') + '</p>') + '</section>';

    // Bestehende CRM-Gebiete löschen (Wunsch der Vertriebsleitung: Neustart)
    if (GP.crm.gebiete.length && !GP.crm.fehlt && !fest) {
      html += '<section class="ak-karte mt-24 ak-gp-loeschen"><h2>Bestehende CRM-Gebiete löschen</h2>' +
        '<p class="small">Löscht alle <strong>' + GP.crm.gebiete.length + ' Gebiete</strong>, die gerade im Horizon CRM stehen, <strong>endgültig</strong> – mit allen Hausständen („nicht erneut besuchen“, „kein Interesse“ …). Das lässt sich nicht rückgängig machen. ' +
        'Danach plant die Seite ohne Rücksicht auf alte Gebiete und die Nummern beginnen wieder bei 0.1.</p>' +
        '<div class="mt-16"><button class="btn btn-ghost ak-gefahr" type="button" data-aktion="gp-loeschen"' + (GP.loescht ? ' disabled' : '') + '>' +
        (GP.loescht ? 'Wird gelöscht …' : 'Alle ' + GP.crm.gebiete.length + ' Gebiete im CRM endgültig löschen') + '</button></div>' +
        (GP.loeschErgebnis ? '<div class="ak-hinweis mt-16">' + GP.loeschErgebnis + '</div>' : '') + '</section>';
    } else if (GP.loeschErgebnis) {
      html += '<section class="ak-karte mt-24"><h2>Bestehende CRM-Gebiete löschen</h2><div class="ak-hinweis">' + GP.loeschErgebnis + '</div></section>';
    }

    // Plan festlegen (noch nichts im CRM)
    var ohneCrm = aktiv.filter(function (p) { return p.crmId == null; });
    html += '<section class="ak-karte mt-24 ak-gp-freigabe"><h2>Plan festlegen</h2>' +
      '<p class="small">„Plan festlegen“ speichert die <strong>' + GP.plan.length + ' Tage</strong> oben – <strong>im CRM passiert dabei noch nichts.</strong> ' +
      'Jeden Abend um 18 Uhr bekommst du eine Push-Nachricht mit den Gebieten für den nächsten Tag. Erst wenn du hier „Go“ gibst, werden sie im Horizon CRM angelegt (Name, Umriss, Startdatum = Plantag, Notiz mit Partner und Note) und den Partnern zugewiesen.</p>' +
      '<label class="ak-gp-haken mt-8"><input type="checkbox" data-gp="zuweisen"' + (GP.zuweisen ? ' checked' : '') + '> Beim Go dem jeweiligen Partner zuweisen</label>' +
      (GP.zuweisen && ohneCrm.length ? '<p class="tiny mt-8">Ohne Zuweisung (Name im CRM nicht gefunden): ' + esc(ohneCrm.map(function (p) { return p.name; }).join(', ')) + '. Name unter Admin → CRM zuordnen.</p>' : '') +
      '<div class="mt-16"><button class="btn btn-primary" type="button" data-aktion="gp-festlegen"' + (GP.crm.fehlt || !geplant.length || GP.sendet ? ' disabled' : '') + '>' +
      (fest ? GP.plan.length + ' weitere Tage festlegen' : 'Plan mit ' + GP.plan.length + ' Tagen festlegen') + '</button></div>' +
      (GP.ergebnis ? '<div class="ak-hinweis mt-16">' + GP.ergebnis + '</div>' : '') +
      '</section>';

    // Liste
    var liste = GP.alle ? frei : frei.slice(0, 120);
    html += '<section class="ak-karte mt-24"><div class="ak-karte-kopf"><h2>Alle Vorschläge in Reihenfolge</h2><span class="tiny">' + fmt(frei.length) + ' Gebiete · ohne Gebiete mit vielen Mehrfamilienhäusern, lockerer Bebauung oder schwacher Note</span></div>' +
      '<div class="ak-tabelle-rahmen"><table class="ak-tabelle ak-gp-liste"><thead><tr><th>Reihenfolge</th><th>Name</th><th>Gemeinde</th><th>Häuser</th><th>Wohnungen</th><th>Anteil Mehrfamilienhäuser</th><th>Häuser pro Hektar</th><th>Häuser mit Photovoltaik</th><th>Laufweg</th><th>Fahrzeit ab Karlsruhe</th><th>Note</th><th>Geplant für</th></tr></thead><tbody>' +
      liste.map(function (k, n) {
        return '<tr' + (GP.gewaehlt === k.i ? ' class="ak-cc-aktiv"' : '') + '><td class="zahlen">' + (n + 1) + '</td><td><button type="button" class="ak-link" data-aktion="gp-zeigen" data-wert="' + k.i + '">' + esc(k.name) + '</button>' +
          (k.ph === 'sued' ? ' <small class="ak-tag woche">südlich von Karlsruhe</small>' : '') + '</td><td>' + esc(k.g) + '</td><td class="zahlen">' + k.h + '</td><td class="zahlen">' + k.we + '</td>' +
          '<td class="zahlen">' + gpProzent(k.mfh) + '</td><td class="zahlen">' + gpKomma(k.d) + '</td><td class="zahlen">' + gpProzent(k.pv) + '</td><td class="zahlen">' + gpKomma(k.km) + ' Kilometer</td><td class="zahlen">' + gpFahrt(k) + '</td>' +
          '<td class="zahlen"><b style="color:' + gpFarbe(k.s) + '">' + k.s + '</b></td><td class="nowrap">' + (k.plan ? esc(gpTagKurz(k.plan.tag)) + ' · ' + esc(k.plan.p.name) : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      (frei.length > liste.length ? '<p class="mt-16"><button class="btn btn-ghost btn-sm" type="button" data-aktion="gp-alle">Alle ' + fmt(frei.length) + ' anzeigen</button></p>' : '') +
      '<p class="tiny mt-16">Es stehen nur empfohlene Gebiete in der Liste. Die Note setzt sich zusammen aus: 30 Prozent wenig Mehrfamilienhäuser, 25 Prozent dichte Bebauung, 25 Prozent wenig Photovoltaik und 20 Prozent kurzer Laufweg. Weggelassen wurden Gebiete, in denen mehr als 40 Prozent der Wohnungen in Mehrfamilienhäusern liegen, mit weniger als 5 Häusern pro Hektar oder mit einer Note unter 35. ' +
      'Die Zahl der Wohnungen ist aus Gebäudeart, Grundfläche und Stockwerken geschätzt. Häuser mit Photovoltaik = Dachanlagen bis 30 Kilowatt-Peak im Postleitzahlgebiet geteilt durch die Ein- und Zweifamilienhäuser dort.</p></section>';

    var y = window.scrollY;
    setzen(html);
    if (GP.erhalten) { window.scrollTo(0, y); GP.erhalten = false; }
    gpKarte();
  }

  function gpKarte() {
    leafletLaden().then(function () {
      var el = document.getElementById('ak-gp-karte');
      if (!el) return;
      if (GP.karte) { try { GP.karte.remove(); } catch (e) { /* egal */ } }
      var L = window.L;
      var karte = GP.karte = L.map(el, { scrollWheelZoom: false, preferCanvas: true });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(karte);
      GP.crmUmrisse.forEach(function (c) {
        L.polygon(c.poly, { color: '#374151', weight: 1, dashArray: '4 3', fillColor: '#374151', fillOpacity: 0.25 })
          .bindTooltip('Im CRM: ' + esc(c.g.name) + (c.g.nutzer && c.g.nutzer.length ? ' · ' + esc(c.g.nutzer.join(', ')) : '')).addTo(karte);
      });
      var grenzen = [], GP_SCHICHT = {};
      GP.daten.gebiete.forEach(function (k) {
        if (k.status === 'crm') return;
        var stil;
        if (GP.ansicht === 'plan') {
          if (k.plan) stil = { color: k.plan.p.farbe, weight: 2.5, fillColor: k.plan.p.farbe, fillOpacity: 0.35 };
          else if (k.status === 'frei') stil = { color: '#9ca3af', weight: 1, fillColor: '#9ca3af', fillOpacity: 0.15 };
          else return;
        } else {
          stil = k.status === 'frei' ? { color: gpFarbe(k.s), weight: 1.5, fillColor: gpFarbe(k.s), fillOpacity: 0.35 }
            : { color: '#9ca3af', weight: 0.8, fillColor: '#d1d5db', fillOpacity: 0.25 };
        }
        if (GP.gewaehlt === k.i) { stil.weight = 4; stil.color = '#111'; }
        var poly = L.polygon(k.p, stil).bindPopup(gpInfo(k)).addTo(karte);
        GP_SCHICHT[k.i] = poly;
        if (GP.ansicht === 'plan' ? !!k.plan : k.status === 'frei') grenzen.push(poly.getBounds());
      });
      GP.schichten = GP_SCHICHT;
      var ziel = GP.gewaehlt && GP_SCHICHT[GP.gewaehlt];
      if (ziel) { karte.fitBounds(ziel.getBounds().pad(1.5)); ziel.openPopup(); }
      else if (grenzen.length) { var b = grenzen[0]; grenzen.forEach(function (x) { b.extend(x); }); karte.fitBounds(b.pad(0.05)); }
      else karte.setView(GP.daten.ka, 10);
    }).catch(function (e) { var el = document.getElementById('ak-gp-karte'); if (el) el.innerHTML = '<p class="ak-leer">' + esc(e.message) + '</p>'; });
  }

  /* Plan festlegen: nur speichern, im CRM passiert nichts. Tage, die es schon gibt und noch
     offen sind, werden ersetzt; freigegebene Tage bleiben unangetastet. */
  async function gpFestlegen() {
    if (!GP.plan.length) return;
    var neu = GP.plan.map(function (t, n) {
      return { tag: t.tag, status: 'offen', gebiete: t.zuw.map(function (z) {
        return { i: z.k.i, p0: z.k.p[0], name: z.k.name, polygon: z.k.p, color: z.p.farbe, s: z.k.s, h: z.k.h,
          partner_id: z.p.id, partner: z.p.name, crm_id: GP.zuweisen && z.p.crmId != null ? z.p.crmId : null,
          note: 'Solvera Gebietsplanung · ' + gpTagKurz(t.tag) + ' · ' + z.p.name + ' · Note ' + z.k.s + ' · etwa ' + z.k.we + ' Wohnungen, ' + z.k.h + ' Häuser, Mehrfamilienhäuser ' + gpProzent(z.k.mfh) + ', Photovoltaik ' + gpProzent(z.k.pv) };
      }) };
    });
    if (!confirm(neu.length + ' Tage festlegen (' + gpTagKurz(neu[0].tag) + ' bis ' + gpTagKurz(neu[neu.length - 1].tag) + ')?\n\nIm CRM wird noch nichts angelegt. Jeden Abend um 18 Uhr kommt die Frage für den nächsten Tag, erst nach deinem Go bekommen die Jungs ihre Gebiete.')) return;
    GP.sendet = true; GP.ergebnis = null; GP.erhalten = true; vGebiete();
    try {
      var aktuell = await D.einstellung('gebietsplan').catch(function () { return null; });
      var plan = aktuell && aktuell.version === 2 && Array.isArray(aktuell.tage) ? aktuell : { version: 2, tage: [], gefragt: {} };
      var tage = {}; neu.forEach(function (t) { tage[t.tag] = true; });
      var konflikt = plan.tage.filter(function (t) { return tage[t.tag] && t.status === 'freigegeben'; });
      if (konflikt.length) throw Object.assign(new Error('Für ' + konflikt.map(function (t) { return gpTagKurz(t.tag); }).join(', ') + ' sind schon Gebiete freigegeben – bitte einen späteren ersten Tag wählen.'), { anzeigen: true });
      plan.tage = plan.tage.filter(function (t) { return !tage[t.tag]; }).concat(neu).sort(function (a, b) { return a.tag < b.tag ? -1 : 1; });
      plan.festgelegt_am = new Date().toISOString(); plan.von = name(S.profil);
      await D.einstellungSpeichern('gebietsplan', plan);
      GP.gespeichert = plan; GP.start = null;
      GP.ergebnis = '<strong>' + neu.length + ' Tage festgelegt.</strong> Die erste Frage kommt am ' + esc(gpTagKurz(tagPlus(neu[0].tag, -1))) + ' um 18 Uhr' + (neu[0].tag === tagPlus(heuteIso(), 1) && new Date().getHours() >= 18 ? ' – für morgen kannst du oben direkt Go geben' : '') + '.';
      toast(neu.length + ' Tage festgelegt.');
      gpAufbereiten(); gpPlanen();
    } catch (e) {
      GP.ergebnis = '<strong>Fehler:</strong> ' + esc(e && e.anzeigen ? e.message : 'Speichern fehlgeschlagen.');
    }
    GP.sendet = false; GP.erhalten = true;
    if (pfad()[1] === 'gebiete') vGebiete();
  }

  /* Go des Admins (oder Tag überspringen): der Server legt die Gebiete des Tages im CRM an,
     weist sie zu und schickt den Partnern eine Push-Nachricht. */
  async function gpGo(tag, ueberspringen) {
    var t = (gpFest() || { tage: [] }).tage.filter(function (x) { return x.tag === tag; })[0];
    if (!t) return;
    if (!confirm(ueberspringen ? gpTagKurz(tag) + ' überspringen? Die Gebiete dieses Tages werden nicht vergeben.'
      : 'Go für ' + gpTagKurz(tag) + '?\n\n' + t.gebiete.map(function (g) { return g.partner + ': ' + g.name; }).join('\n') + '\n\nDie Gebiete werden jetzt im CRM angelegt und zugewiesen.')) return;
    GP.sendet = true; GP.goErgebnis = null; GP.erhalten = true; vGebiete();
    var erg;
    try {
      var r = await D.crmAufrufen('gebiete_freigeben', { tag: tag, ueberspringen: !!ueberspringen });
      if (!r || !r.ok) throw Object.assign(new Error((r && r.meldung) || 'Fehlgeschlagen.'), { anzeigen: true });
      var fehler = (r.ergebnis || []).filter(function (e) { return !e.ok; });
      erg = ueberspringen ? gpTagKurz(tag) + ' übersprungen.'
        : '<strong>' + gpTagKurz(tag) + ': ' + (r.angelegt || 0) + ' Gebiete im CRM angelegt und zugewiesen.</strong>' + (r.push ? ' ' + r.push + ' Push-Nachricht' + (r.push === 1 ? '' : 'en') + ' an die Partner.' : '') +
          (fehler.length ? '<br>' + fehler.map(function (e) { return esc(e.name + ': ' + e.meldung); }).join('<br>') : '');
      toast(ueberspringen ? 'Tag übersprungen.' : 'Gebiete vergeben.');
    } catch (e) {
      erg = '<strong>Fehler:</strong> ' + esc(e && e.anzeigen ? e.message : 'Fehlgeschlagen.');
    }
    GP.sendet = false;
    GP.daten = null;           // neu laden: Plan-Status und CRM-Bestand
    await gpLaden();
    GP.goErgebnis = erg; GP.erhalten = true;
    if (pfad()[1] === 'gebiete') vGebiete();
  }

  async function gpVerwerfen() {
    if (!confirm('Alle noch offenen Tage des festgelegten Plans verwerfen? Freigegebene Tage bleiben.')) return;
    var aktuell = await D.einstellung('gebietsplan').catch(function () { return null; });
    if (!aktuell || aktuell.version !== 2) return;
    aktuell.tage = aktuell.tage.filter(function (t) { return t.status !== 'offen'; });
    await D.einstellungSpeichern('gebietsplan', aktuell);
    GP.gespeichert = aktuell; GP.start = null;
    gpAufbereiten(); gpPlanen(); GP.erhalten = true; vGebiete();
    toast('Offene Tage verworfen.');
  }

  async function gpLoeschen() {
    var ids = GP.crm.gebiete.map(function (g) { return g.id; });
    if (!ids.length) return;
    if (!confirm('Wirklich alle ' + ids.length + ' Gebiete im Horizon CRM endgültig löschen?\n\nAlle Hausstände dieser Gebiete gehen verloren. Das lässt sich nicht rückgängig machen.')) return;
    var eingabe = prompt('Zur Sicherheit bitte ALLE LÖSCHEN eintippen:');
    if (eingabe === null) return;
    if (eingabe.trim().toUpperCase() !== 'ALLE LÖSCHEN') { toast('Nicht gelöscht – Bestätigung stimmte nicht.', true); return; }
    GP.loescht = true; GP.loeschErgebnis = null; GP.erhalten = true; vGebiete();
    var summe = 0, fehler = [], rest = ids;
    try {
      for (var runde = 0; runde < 20 && rest.length; runde++) {
        var r = await D.crmAufrufen('gebiete_loeschen', { ids: rest, bestaetigung: 'ALLE LÖSCHEN' });
        if (!r || !r.ok) throw Object.assign(new Error((r && r.meldung) || 'Löschen fehlgeschlagen.'), { anzeigen: true });
        summe += r.geloescht || 0;
        fehler = fehler.concat(r.fehler || []);
        if (r.abgebrochen || !r.offen || !r.geloescht) break;
        var kontrolle = await D.crmAufrufen('gebiete_karte');          // was ist noch übrig?
        var noch = {}; (kontrolle.gebiete || []).forEach(function (g) { noch[String(g.id)] = true; });
        rest = rest.filter(function (id) { return noch[String(id)]; });
      }
      GP.loeschErgebnis = '<strong>' + summe + ' von ' + ids.length + ' Gebieten im CRM gelöscht.</strong>' +
        (fehler.length ? '<br>Fehler:<br>' + fehler.slice(0, 10).map(esc).join('<br>') : '');
      toast(summe + ' Gebiete im CRM gelöscht.');
    } catch (e) {
      GP.loeschErgebnis = '<strong>Fehler:</strong> ' + esc(e && e.anzeigen ? e.message : 'Löschen fehlgeschlagen.') + (summe ? '<br>Bis dahin gelöscht: ' + summe + '.' : '');
    }
    GP.loescht = false;
    var erg = GP.loeschErgebnis;
    GP.daten = null;
    await gpLaden();
    GP.loeschErgebnis = erg; GP.erhalten = true;
    if (pfad()[1] === 'gebiete') vGebiete();
  }

  function gpEinstellung(el) {
    var f = el.getAttribute('data-gp');
    if (f === 'start') GP.start = el.value && el.value >= GP_START_AB ? el.value : (el.value ? GP_START_AB : null);
    else if (f === 'tage') GP.tage = Math.max(1, Math.min(60, Number(el.value) || 10));
    else if (f === 'samstag') GP.samstag = el.checked;
    else if (f === 'zuweisen') GP.zuweisen = el.checked;
    if (el.hasAttribute('data-gp-partner')) {
      var pid = el.getAttribute('data-gp-partner');
      if (el.checked) delete GP.aus[pid]; else GP.aus[pid] = true;
      // dauerhaft merken (z. B. Partner aus Mainz, die mit einem anderen System arbeiten)
      D.einstellungSpeichern('gebietsplan_partner', { aus: GP.aus, grund: GP.ausGrund || {} }).catch(function () { toast('Partner-Auswahl konnte nicht gespeichert werden.', true); });
    }
    gpPlanen(); GP.erhalten = true; vGebiete();
  }

  /* =======================================================================
     Router
     ======================================================================= */
  var OFFEN = ['anmelden', 'registrieren', 'passwort-vergessen', 'neues-passwort'];

  function zeigen() {
    var p = pfad();
    var h = p[0] || '';
    navZeichnen();
    kontoZeichnen();

    if (!S.profil) {
      if (h === 'registrieren') vRegistrieren();
      else if (h === 'passwort-vergessen') vPasswortVergessen();
      else if (h === 'neues-passwort') vNeuesPasswort();
      else { if (h !== 'anmelden') { history.replaceState(null, '', '#/anmelden'); } vAnmelden(); }
      fokus();
      return;
    }
    if (h === 'neues-passwort') { vNeuesPasswort(); fokus(); return; }
    if (OFFEN.indexOf(h) !== -1) { history.replaceState(null, '', '#/'); h = ''; p = []; navZeichnen(); }
    if (S.profil.status !== 'aktiv') { if (h === 'profil') vProfil(); else vZustand(); fokus(); return; }

    if (h === 'admin' && !istAdmin() && !((p[1] === 'team' && darf('team')) || (p[1] === 'routen' && darf('routen')))) { geheZu(''); return; }
    switch (h) {
      case '': vUebersicht(); break;
      case 'lektionen': vLektionen(); break;
      case 'lektion': vLektion(p[1]); break;
      case 'neuigkeiten': vNeuigkeiten(); navZeichnen(); break;
      case 'beitrag': vBeitrag(p[1]); break;
      case 'profil': vProfil(); break;
      case 'dashboard': vDashboard(); break;
      case 'mitteilungen': vPartnerMitteilungen(); break;
      case 'route': vRouten(); break;
      case 'abrechnungen': vAbrechnungen(); break;
      case 'admin':
        if (!p[1]) vAdmin();
        else if (p[1] === 'partner') vPartner(p[2]);
        else if (p[1] === 'inhalte') vInhalte();
        else if (p[1] === 'lektion') vLektionBearbeiten(p[2]);
        else if (p[1] === 'beitrag') vBeitragBearbeiten(p[2]);
        else if (p[1] === 'meldungen') vMeldungen();
        else if (p[1] === 'bewerber') vBewerber();
        else if (p[1] === 'leitstand') vLeitstand();
        else if (p[1] === 'team') vTeam();
        else if (p[1] === 'leistung') vDashboard(p[2]);
        else if (p[1] === 'bewertung') vBewertung(p[2]);
        else if (p[1] === 'mitteilungen') vMitteilungenAdmin();
        else if (p[1] === 'crm') vCrm();
        else if (p[1] === 'callcenter') vCallcenter();
        else if (p[1] === 'routen') vRouten();
        else if (p[1] === 'gebiete') vGebiete();
        else if (p[1] === 'abrechnungen') vAbrechnungenAdmin();
        else vNichtGefunden();
        break;
      default: vNichtGefunden();
    }
    fokus();
    setTimeout(popupZeigen, 400);
    setTimeout(erfolgPruefenAnzeigen, 900);
  }

  var ersterAufruf = true;
  function fokus() {
    if (ersterAufruf) { ersterAufruf = false; return; }
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }

  async function anmeldungAbschliessen() {
    S.profil = await D.profil();
    if (!S.profil) throw Object.assign(new Error('Dein Profil wurde nicht gefunden. Bitte wende dich an die Vertriebsleitung.'), { anzeigen: true });
    if (S.profil.status === 'aktiv') await ladeAlles();
    clearInterval(abfrage);
    // Abfragen nur, solange die App sichtbar ist (spart Akku und Datenvolumen im Hintergrund)
    var sichtbar = function (f) { return function () { if (!document.hidden && navigator.onLine) f(); }; };
    abfrage = setInterval(sichtbar(function () { meldungenAbfragen(); mitteilungenAbfragen(); }), 60000);
    clearInterval(anmeldungAbschliessen.lead);
    if (istAdmin()) anmeldungAbschliessen.lead = setInterval(sichtbar(leadsAbfragen), 20000);
    else anmeldungAbschliessen.lead = setInterval(sichtbar(erfolgeAbfragen), 60000);
  }

  /* =======================================================================
     Formulare
     ======================================================================= */
  function werte(form) {
    var o = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name) return;
      o[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim();
    });
    return o;
  }
  function formFehler(form, text) {
    var m = form.querySelector('.form-msg');
    if (m) { m.textContent = text; m.classList.add('is-visible'); }
  }
  function pflicht(form, namen) {
    var leer = namen.filter(function (n) { return !form.elements[n].value.trim(); });
    namen.forEach(function (n) { form.elements[n].closest('.field').classList.toggle('has-error', leer.indexOf(n) !== -1); });
    if (leer.length) { form.elements[leer[0]].focus(); return false; }
    return true;
  }
  function emailOk(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e); }

  var FORMULARE = {
    abrechnung: async function (form, w) {
      var datei = form.elements.datei.files && form.elements.datei.files[0];
      if (!w.nutzer_id) return formFehler(form, 'Bitte einen Partner wählen.');
      if (!datei) return formFehler(form, 'Bitte eine Datei auswählen.');
      if (datei.size > 25 * 1048576) return formFehler(form, 'Die Datei ist größer als 25 MB.');
      var betrag = null;
      if (w.betrag) {
        betrag = Number(w.betrag.replace(/[€\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
        if (isNaN(betrag)) return formFehler(form, 'Der Betrag ist keine Zahl.');
      }
      var r = await D.abrechnungHochladen(w.nutzer_id, datei, { zeitraum: w.zeitraum || '', titel: w.titel || (w.zeitraum ? 'Provision ' + abrMonat(w.zeitraum) : ''), notiz: w.notiz || '', betrag: betrag });
      S.abrechnungen = [(r && r[0]) || {}].concat(S.abrechnungen || []);
      ABR.filter = w.nutzer_id;
      var p = S.profile.filter(function (x) { return x.id === w.nutzer_id; })[0];
      toast('Abrechnung für ' + (p ? name(p) : 'den Partner') + ' bereitgestellt.');
      vAbrechnungenAdmin();
    },
    anmelden: async function (form, w) {
      if (!pflicht(form, ['email', 'passwort'])) return formFehler(form, 'Bitte E-Mail-Adresse und Passwort eingeben.');
      await D.anmelden(w.email, w.passwort);
      await anmeldungAbschliessen();
      location.hash = '#/';
      zeigen();
    },
    registrieren: async function (form, w) {
      if (!pflicht(form, ['vorname', 'nachname', 'email', 'passwort', 'passwort2'])) return formFehler(form, 'Bitte fülle alle Pflichtfelder aus.');
      if (!emailOk(w.email)) return formFehler(form, 'Bitte gib eine gültige E-Mail-Adresse ein.');
      if (w.passwort.length < 8) return formFehler(form, 'Das Passwort muss mindestens 8 Zeichen haben.');
      if (w.passwort !== w.passwort2) return formFehler(form, 'Die beiden Passwörter stimmen nicht überein.');
      if (!w.einwilligung) return formFehler(form, 'Bitte stimme der Speicherung deines Lernfortschritts zu.');
      var r = await D.registrieren(w);
      if (r.bestaetigen) {
        history.replaceState(null, '', '#/anmelden');
        vAnmelden('<strong>Fast fertig:</strong> Wir haben dir eine E-Mail an ' + esc(w.email) + ' geschickt. Bitte klicke auf den Link darin, um deine Adresse zu bestätigen. Danach kannst du dich hier anmelden.');
        return;
      }
      await anmeldungAbschliessen();
      location.hash = '#/';
      zeigen();
    },
    vergessen: async function (form, w) {
      if (!emailOk(w.email)) return formFehler(form, 'Bitte gib eine gültige E-Mail-Adresse ein.');
      await D.passwortVergessen(w.email);
      history.replaceState(null, '', '#/anmelden');
      vAnmelden(D.modus === 'demo' ? 'Im Demo-Modus werden keine E-Mails verschickt.'
        : 'Falls es ein Konto mit dieser Adresse gibt, ist der Link unterwegs. Schau auch im Spam-Ordner nach.');
    },
    'neues-passwort': async function (form, w) {
      if (w.passwort.length < 8) return formFehler(form, 'Das Passwort muss mindestens 8 Zeichen haben.');
      if (w.passwort !== w.passwort2) return formFehler(form, 'Die beiden Passwörter stimmen nicht überein.');
      await D.neuesPasswort(w.passwort);
      toast('Neues Passwort gespeichert.');
      form.reset();
      if (pfad()[0] === 'neues-passwort') { location.hash = '#/'; }
    },
    profil: async function (form, w) {
      if (!pflicht(form, ['vorname', 'nachname'])) return formFehler(form, 'Vor- und Nachname dürfen nicht leer sein.');
      var r = await D.profilSpeichern(S.profil.id, { vorname: w.vorname, nachname: w.nachname, telefon: w.telefon, region: w.region });
      if (r && r[0]) S.profil = r[0];
      kontoZeichnen();
      toast('Gespeichert.');
    },
    lektion: async function (form, w) {
      if (!pflicht(form, ['titel'])) return formFehler(form, 'Bitte gib einen Titel ein.');
      if (hochladenLaeuft) return formFehler(form, 'Bitte warten, bis das Video fertig hochgeladen ist.');
      if (w.video_url && !w.video_pfad && !V.erkennen(w.video_url)) return formFehler(form, 'Der Link wird nicht erkannt. Möglich sind YouTube, Vimeo oder ein direkter Link auf eine MP4-Datei – nur bei diesen lässt sich messen, ob das Video komplett gesehen wurde.');
      if (w.veroeffentlicht && !w.video_pfad && !w.video_url) return formFehler(form, 'Eine veröffentlichte Lektion braucht ein Video, sonst kann sie niemand abschließen. Lade ein Video hoch oder speichere die Lektion als Entwurf (Haken bei „Veröffentlicht“ entfernen).');
      var d = { stufe: w.stufe, reihenfolge: parseInt(w.reihenfolge, 10) || 1, titel: w.titel, beschreibung: w.beschreibung,
                inhalt: w.inhalt, video_url: videoAusFormular(w), dauer_min: parseInt(w.dauer_min, 10) || 0, veroeffentlicht: w.veroeffentlicht };
      var vorher = null;
      if (form.getAttribute('data-id')) { d.id = form.getAttribute('data-id'); vorher = S.lektionen.filter(function (x) { return x.id === d.id; })[0]; }
      await D.lektionSpeichern(d);
      if (vorher) altesVideoAufraeumen(vorher.video_url, d.video_url);
      S.lektionen = await D.lektionen();
      toast('Lektion gespeichert.');
      geheZu('admin/inhalte');
    },
    beitrag: async function (form, w) {
      if (!pflicht(form, ['titel'])) return formFehler(form, 'Bitte gib einen Titel ein.');
      if (w.art === 'termin' && !w.termin_am) return formFehler(form, 'Bitte Datum und Uhrzeit des Termins angeben.');
      if (hochladenLaeuft) return formFehler(form, 'Bitte warten, bis das Video fertig hochgeladen ist.');
      if (w.video_url && !w.video_pfad && w.art !== 'termin' && !V.erkennen(w.video_url)) return formFehler(form, 'Der Link wird nicht erkannt. Möglich sind YouTube, Vimeo oder ein direkter Link auf eine MP4-Datei.');
      if (w.meeting_link && w.art === 'termin' && !sicherUrl(w.meeting_link)) return formFehler(form, 'Der Meeting-Link muss mit https:// beginnen.');
      var d = { art: w.art, titel: w.titel, text: w.text, angeheftet: w.angeheftet, veroeffentlicht: w.veroeffentlicht,
                video_url: w.art === 'termin' ? '' : videoAusFormular(w),
                termin_am: w.art === 'termin' ? new Date(w.termin_am).toISOString() : null,
                termin_dauer_min: parseInt(w.termin_dauer_min, 10) || 60,
                meeting_link: w.art === 'termin' ? w.meeting_link : '' };
      var vorher = null;
      if (form.getAttribute('data-id')) { d.id = form.getAttribute('data-id'); vorher = S.beitraege.filter(function (x) { return x.id === d.id; })[0]; }
      await D.beitragSpeichern(d);
      if (vorher) altesVideoAufraeumen(vorher.video_url, d.video_url);
      S.beitraege = await D.beitraege();
      toast(d.id ? 'Beitrag gespeichert.' : 'Beitrag veröffentlicht.');
      geheZu('admin/inhalte');
    }
  };

  FORMULARE.bewertung = async function (form, w) {
    var werte = {};
    WERTE.forEach(function (x) { if (!x[3]) werte[x[0]] = begrenzt(parseInt(w[x[0]], 10) || 1); });
    var b = { nutzer_id: form.getAttribute('data-id'), werte: werte, staerken: w.staerken, schwaechen: w.schwaechen };
    var r = await D.bewertungSpeichern(b);
    S.bewertungen = S.bewertungen.filter(function (x) { return x.nutzer_id !== b.nutzer_id; }).concat([(r && r[0]) || b]);
    toast('Notizen gespeichert.');
    geheZu('admin/leistung/' + b.nutzer_id);
  };
  FORMULARE.jarvis = async function (form, w) {
    var f = String(w.frage || '').trim(); if (!f) return;
    form.elements.frage.value = ''; form.elements.frage.blur();
    await jvFrage(f);
  };
  FORMULARE['cc-berater'] = async function (form, w) {
    var namen = String(w.berater || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    if (!namen.length) return formFehler(form, 'Bitte mindestens einen Berater eintragen.');
    await D.einstellungSpeichern('callcenter_berater', { namen: namen });
    toast('Gespeichert. Termine werden neu geladen.');
    await ccLaden(true);
  };
  FORMULARE['crm-regeln'] = async function (form) {
    var regeln = Array.prototype.map.call(form.querySelectorAll('input[name="regel"]:checked'), function (i) { return i.value; });
    await D.einstellungSpeichern('crm_storno', { regeln: regeln });
    S.crmRegeln = regeln;
    toast(regeln.length ? 'Gespeichert. Beim nächsten Abgleich zählen diese Status als Storno.' : 'Gespeichert. Keine Stornos ausgewählt.');
  };
  FORMULARE.mitteilung = async function (form, w) {
    if (!pflicht(form, ['titel'])) return formFehler(form, 'Bitte einen Titel eingeben.');
    var auswahl = Array.prototype.filter.call(form.querySelectorAll('input[name="empfaenger"]:checked'), function () { return true; }).map(function (i) { return i.value; });
    var anAlle = form.querySelector('input[name="an"]:checked').value === 'alle';
    if (!anAlle && !auswahl.length) return formFehler(form, 'Bitte mindestens einen Partner auswählen.');
    var r = await D.mitteilungSenden({ art: w.art, titel: w.titel, text: w.text, an_alle: anAlle, empfaenger: anAlle ? [] : auswahl, antwort_erwuenscht: !!w.antwort_erwuenscht });
    S.mitteilungen = await D.mitteilungen() || (r || []).concat(S.mitteilungen);
    toast('Mitteilung gesendet.');
    vMitteilungenAdmin();
  };

  main.addEventListener('submit', async function (e) {
    var form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    var knopf = form.querySelector('[type=submit]');
    var m = form.querySelector('.form-msg');
    if (m) m.classList.remove('is-visible');
    knopf.disabled = true;
    try { await FORMULARE[form.getAttribute('data-form')](form, werte(form)); }
    catch (err) {
      console.error(err);
      if (document.body.contains(form)) formFehler(form, err && err.anzeigen ? err.message : 'Das hat nicht geklappt. Bitte versuche es noch einmal.');
      else fehlerZeigen(err);
    }
    finally { knopf.disabled = false; }
  });

  /* =======================================================================
     Klicks
     ======================================================================= */
  function icsLaden(b) {
    var f = function (d) { return new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };
    var x = function (s) { return String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1'); };
    var ende = new Date(new Date(b.termin_am).getTime() + (b.termin_dauer_min || 60) * 60000);
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Solvera Sales//Akademie//DE', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      'UID:' + b.id + '@solvera-sales.com', 'DTSTAMP:' + f(new Date()), 'DTSTART:' + f(b.termin_am), 'DTEND:' + f(ende),
      'SUMMARY:' + x(b.titel), 'DESCRIPTION:' + x(b.text + (b.meeting_link ? '\n\n' + b.meeting_link : '')),
      b.meeting_link ? 'LOCATION:' + x(b.meeting_link) : 'LOCATION:Online', b.meeting_link ? 'URL:' + b.meeting_link : '',
      'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:' + x(b.titel), 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
    herunterladen(ics, 'text/calendar', b.titel.replace(/[^\wäöüÄÖÜß -]/g, '').trim() + '.ics');
  }
  function herunterladen(inhalt, typ, datei) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([inhalt], { type: typ + ';charset=utf-8' }));
    a.download = datei;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function csvExport() {
    var q = function (s) { return '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"'; };
    var kopf = ['Vorname', 'Nachname', 'E-Mail', 'Telefon', 'Region', 'Status', 'Registriert', 'Zuletzt aktiv', 'Aktuelle Stufe',
                'Starter', 'Fortgeschritten', 'Profi', 'Gesamt %', 'Wochenschulungen gesehen'];
    var zeilen = partnerZeilen().map(function (z) {
      return [z.p.vorname, z.p.nachname, z.p.email, z.p.telefon, z.p.region, z.p.status, datum(z.p.erstellt_am), z.letzte ? datum(z.letzte, true) : '',
              z.g.aktuell].concat(z.g.stufen.map(function (s) { return s.fertig + '/' + s.gesamt; })).concat([z.g.prozent, z.wochen]);
    });
    var csv = '\ufeff' + [kopf].concat(zeilen).map(function (r) { return r.map(q).join(';'); }).join('\r\n');
    herunterladen(csv, 'text/csv', 'ausbildungsstand-' + new Date().toISOString().slice(0, 10) + '.csv');
  }

  var AKTIONEN = {
    'jv-mikro': function () {
      if (J.zustand === 'spricht' || J.zustand === 'denkt') { J.sprichNr = (J.sprichNr || 0) + 1; jvStopAudio(); if ('speechSynthesis' in window) speechSynthesis.cancel(); jvFertig(); return; }
      if (J.zustand === 'hoert' && !J.dauerhaft) { jvErkennungStop(); jvZustand('bereit'); return; }
      jvErkennungStop(); J.wartetBis = 0; jvErkennungStart(true);
    },
    'jv-dauerhaft': function () {
      J.dauerhaft = !J.dauerhaft; jvStatus();
      if (J.dauerhaft) { jvErkennungStart(); toast('Alissa hört jetzt zu. Sagen Sie z. B. „Alissa, was steht morgen an?“'); }
      else jvErkennungStop();
    },
    'jv-briefing': function () { jvIch('Briefing'); jvSagen(jvBriefingText()); },
    'jv-uebertragen': function () {
      if (J.uebertraegt) return;
      var offen = (J.verkauf || []).filter(function (t) { return !t.uebertragen_am; });
      if (!offen.length) { toast('Alle Termine für morgen sind schon übertragen.'); return; }
      if (!confirm(offen.length + (offen.length === 1 ? ' Termin' : ' Termine') + ' für morgen jetzt an den Verkauf übertragen?')) return;
      J.uebertraegt = true; jvKarten();
      D.crmAufrufen('uebertragen_ausfuehren').then(function (r) {
        if (!r || !r.ok) throw new Error((r && r.meldung) || 'Übertragung fehlgeschlagen');
        var fehler = (r.ergebnisse || []).filter(function (e) { return e.ergebnis === 'fehler'; });
        var text = (r.uebertragen ? r.uebertragen + (r.uebertragen === 1 ? ' Termin ist' : ' Termine sind') + ' jetzt an den Verkauf übertragen.' : 'Es wurde nichts Neues übertragen.') +
          (r.schon ? ' ' + r.schon + ' waren schon übertragen.' : '') +
          (fehler.length ? ' Bei ' + fehler.length + ' gab es einen Fehler: ' + jvListe(fehler.map(function (e) { return jvUhrzeit(e.zeit) + ' bei ' + String(e.berater || '').split(' ')[0]; })) + '.' : '');
        toast(text); jvSagen(text);
        return D.crmAufrufen('uebertragen').then(function (v) { if (v && v.termine) J.verkauf = v.termine; });
      }).catch(function (e) { toast(e.message || 'Übertragung fehlgeschlagen'); })
        .then(function () { J.uebertraegt = false; jvKarten(); });
    },
    'jv-mail-oeffnen': function () {
      var m = jvMailFelder(); if (!m) return;
      if (m.an_email && m.an_name && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.an_email)) {
        D.einstellung('mail_kontakte').then(function (k) {
          k = k || {}; if (k[m.an_name] === m.an_email) return;
          k[m.an_name] = m.an_email; return D.einstellungSpeichern('mail_kontakte', k);
        }).catch(function () { /* Adresse merken ist optional */ });
      }
      var url = 'mailto:' + encodeURIComponent(m.an_email || '').replace(/%40/g, '@') + '?subject=' + encodeURIComponent(m.betreff || '') + '&body=' + encodeURIComponent((m.text || '').replace(/\r?\n/g, '\r\n'));
      window.location.href = url;
    },
    'jv-mail-kopieren': function () {
      var m = jvMailFelder(); if (!m) return;
      var t = (m.betreff ? 'Betreff: ' + m.betreff + '\n\n' : '') + (m.text || '');
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('Text kopiert.'); }).catch(function () { toast('Kopieren hat nicht geklappt.', true); });
    },
    'jv-mail-weg': function () { J.mail = null; jvMailZeigen(); },
    'jv-antworten': function (el) {
      var m = jvMailListe()[Number(el.getAttribute('data-nr'))]; if (!m) return;
      var f = 'Schreib eine passende Antwort auf diese Mail.';
      jvIch('Antwort an ' + String(m.von || '').split(/[(<]/)[0].trim()); J.verlauf.push({ rolle: 'ich', text: f });
      jvMail(f, false, m);
    },
    'jv-termin-google': function () {
      var t = jvTerminFelder(); if (!t || !t.datum) { toast('Bitte ein Datum eintragen.', true); return; }
      var z = jvTerminZeiten(t);
      var url = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(t.titel || 'Termin') + '&dates=' + z.von + '/' + z.bis +
        (z.ganztag ? '' : '&ctz=Europe/Berlin') + (t.ort ? '&location=' + encodeURIComponent(t.ort) : '') + (t.notiz ? '&details=' + encodeURIComponent(t.notiz) : '');
      window.open(url, '_blank', 'noopener');
    },
    'jv-termin-ics': function () {
      var t = jvTerminFelder(); if (!t || !t.datum) { toast('Bitte ein Datum eintragen.', true); return; }
      var z = jvTerminZeiten(t), x = function (v) { return String(v || '').replace(/([,;\\])/g, '\\$1').replace(/\r?\n/g, '\\n'); };
      var jetzt = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
      var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Solvera Akademie//Alissa//DE', 'BEGIN:VEVENT', 'UID:' + Date.now() + '@solvera-sales.com', 'DTSTAMP:' + jetzt,
        z.ganztag ? 'DTSTART;VALUE=DATE:' + z.von : 'DTSTART:' + z.von, z.ganztag ? 'DTEND;VALUE=DATE:' + z.bis : 'DTEND:' + z.bis,
        'SUMMARY:' + x(t.titel || 'Termin')].concat(t.ort ? ['LOCATION:' + x(t.ort)] : [], t.notiz ? ['DESCRIPTION:' + x(t.notiz)] : [], ['END:VEVENT', 'END:VCALENDAR']).join('\r\n');
      window.location.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics);
    },
    'jv-termin-weg': function () { J.termin = null; jvTerminZeigen(); },
    'jv-tv': function () { jvTv(!J.tv); if (J.tv) jvSagen(jvBegruessung()); },
    'pw-zeigen': function (el) {
      var i = el.parentNode.querySelector('input');
      var zeigen = i.type === 'password';
      i.type = zeigen ? 'text' : 'password';
      el.textContent = zeigen ? 'Verbergen' : 'Zeigen';
      el.setAttribute('aria-label', zeigen ? 'Passwort verbergen' : 'Passwort zeigen');
      el.setAttribute('aria-pressed', String(zeigen));
    },
    'tabelle-alle': function (el) {
      var r = el.closest('section').querySelector('.ak-kurz');
      var alle = r.classList.toggle('ak-alle');
      el.textContent = alle ? 'Weniger anzeigen' : el.getAttribute('data-text');
    },
    'demo-login': async function (el) {
      await D.anmelden(el.getAttribute('data-wer') + '@demo.de', 'demo1234');
      await anmeldungAbschliessen();
      location.hash = el.getAttribute('data-wer') === 'admin' ? '#/admin' : '#/';
      zeigen();
    },
    'demo-reset': async function () {
      if (!confirm('Alle Demo-Daten in diesem Browser auf die Beispieldaten zurücksetzen?')) return;
      D.zuruecksetzen();
      try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('solvera-ak-') === 0) localStorage.removeItem(k); }); } catch (e) { /* egal */ }
      S.profil = null;
      location.hash = '#/anmelden';
      zeigen();
    },
    abmelden: async function () {
      await D.abmelden();
      clearInterval(abfrage);
      var pop = document.querySelector('.ak-popup-hintergrund'); if (pop) pop.remove(); popupOffen = false;
      S.profil = null; S.geladen = false;
      location.hash = '#/anmelden';
      zeigen();
    },
    'neu-laden': async function () {
      await anmeldungAbschliessen();
      zeigen();
      if (S.profil.status !== 'aktiv') toast('Noch nicht freigeschaltet.');
    },
    filter: function (el) {
      var w = el.getAttribute('data-wert');
      history.replaceState(null, '', '#/neuigkeiten' + (w === 'alle' ? '' : '?filter=' + w));
      vNeuigkeiten();
    },
    zusage: async function (el) {
      var id = el.getAttribute('data-id');
      var an = !habeZugesagt(id);
      await D.zusageSetzen(S.profil.id, id, an);
      if (an) S.zusagen.push({ nutzer_id: S.profil.id, beitrag_id: id });
      else S.zusagen = S.zusagen.filter(function (z) { return !(z.nutzer_id === S.profil.id && z.beitrag_id === id); });
      toast(an ? 'Zugesagt – bis dann!' : 'Zusage zurückgezogen.');
      var y = window.scrollY; zeigen(); window.scrollTo(0, y);
    },
    ics: function (el) {
      var b = S.beitraege.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
      if (b) icsLaden(b);
    },
    partner: function (el) { geheZu('admin/partner/' + el.getAttribute('data-id')); },
    status: async function (el) {
      var id = el.getAttribute('data-id'), wert = el.getAttribute('data-wert');
      var p = S.profile.filter(function (x) { return x.id === id; })[0];
      if (wert === 'gesperrt' && !confirm(name(p) + ' wirklich sperren? Der Zugang zur Akademie ist dann nicht mehr möglich.')) return;
      await D.profilStatus(id, wert);
      p.status = wert;
      toast(wert === 'aktiv' ? name(p) + ' ist freigeschaltet.' : name(p) + ' ist gesperrt.');
      zeigen();
    },
    csv: csvExport,
    'crm-abgleich': function () { return crmStarten('abgleich'); },
    'cc-neu': function () { return ccLaden(true); },
    'cc-uebertragen': function () { if (!CC.uebertraegt) return ccUebertragen(); },
    'ton-test': function () { kaching(); },
    'push-test-lokal': async function () {
      var reg = await navigator.serviceWorker.getRegistration('./akademie');
      if (reg) reg.showNotification('🏆 Glückwunsch, ' + (S.profil.vorname || '') + '!', { body: 'So sieht eine Benachrichtigung der Akademie aus.', icon: 'assets/img/akademie-app-192.png' });
    },
    'demo-erfolg': async function () { await D.demoErfolg(); erfolgeAbfragen(); },
    'demo-lead': async function () { await D.demoLead(); leadsAbfragen(); },
    'push-an': async function () {
      var erlaubt = await Notification.requestPermission();
      if (erlaubt !== 'granted') { toast('Benachrichtigungen wurden nicht erlaubt.', true); zeigen(); return; }
      var reg = await navigator.serviceWorker.register('akademie-sw.js', { scope: './akademie' });
      await navigator.serviceWorker.ready;
      var abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: schluesselBytes(CFG.pushSchluessel) });
      await D.pushAboSpeichern(S.profil.id, abo, (istIos() ? 'iPhone/iPad' : /Android/.test(navigator.userAgent) ? 'Android' : 'Computer'));
      PUSH.abo = abo; toast('Aktiviert. Ab jetzt kommt bei jedem Lead eine Nachricht.'); zeigen();
    },
    'push-aus': async function () {
      var abo = PUSH.abo || await pushAbo();
      if (abo) { await D.pushAboLoeschen(abo.endpoint).catch(function () {}); await abo.unsubscribe().catch(function () {}); }
      PUSH.abo = null; toast('Benachrichtigungen auf diesem Gerät ausgeschaltet.'); zeigen();
    },
    'push-test': async function () {
      if (D.modus === 'demo') { toast('Im Demo-Modus werden keine Benachrichtigungen verschickt.'); return; }
      var r = await D.crmAufrufen('push_test');
      toast(r && r.push ? 'Test an ' + r.push + ' Gerät' + (r.push === 1 ? '' : 'e') + ' geschickt.' : 'Keine Nachricht verschickt – ist die Einrichtung in Supabase abgeschlossen?', !(r && r.push));
    },
    'app-installieren': async function () {
      if (!installAufforderung) return;
      installAufforderung.prompt();
      try { await installAufforderung.userChoice; } catch (e) { /* egal */ }
      installAufforderung = null; zeigen();
    },
    'app-hinweis-weg': function (el) {
      try { localStorage.setItem('solvera-ak-app-hinweis', 'weg'); } catch (e) { /* egal */ }
      var k = el.closest('.ak-app'); if (k) k.remove();
      toast('Ausgeblendet. Die Anleitung findest du jederzeit unter Profil.');
    },
    'abr-oeffnen': function (el) { return abrAufrufen(el.getAttribute('data-id'), false); },
    'abr-laden': function (el) { return abrAufrufen(el.getAttribute('data-id'), true); },
    'bew-neu': async function (el) {
      el.disabled = true; await bewerberNeuLaden(); vBewerber(); navZeichnen();
    },
    'bew-loeschen': async function (el) {
      var id = el.getAttribute('data-id');
      var b = (S.bewerber || []).filter(function (x) { return x.id === id; })[0]; if (!b) return;
      el.disabled = true;
      try { await D.bewerberLoeschen(id); } catch (e) { el.disabled = false; return toast(e.message, true); }
      b.geloescht_am = new Date().toISOString();
      toast(b.vorname + ' ' + b.nachname + ' liegt im Papierkorb – dort können Sie die Bewerbung wiederherstellen.'); vBewerber(); navZeichnen();
    },
    'bew-zurueck': async function (el) {
      var id = el.getAttribute('data-id');
      var b = (S.bewerber || []).filter(function (x) { return x.id === id; })[0]; if (!b) return;
      el.disabled = true;
      try { await D.bewerberWiederherstellen(id); } catch (e) { el.disabled = false; return toast(e.message, true); }
      b.geloescht_am = null;
      toast(b.vorname + ' ' + b.nachname + ' ist wiederhergestellt.'); vBewerber(); navZeichnen();
    },
    'bew-endgueltig': async function (el) {
      var id = el.getAttribute('data-id');
      var b = (S.bewerber || []).filter(function (x) { return x.id === id; })[0]; if (!b) return;
      if (!confirm('Bewerbung von ' + b.vorname + ' ' + b.nachname + ' endgültig löschen? Das lässt sich nicht rückgängig machen.')) return;
      el.disabled = true;
      try { await D.bewerberEndgueltig(id); } catch (e) { el.disabled = false; return toast(e.message, true); }
      S.bewerber = S.bewerber.filter(function (x) { return x.id !== id; });
      toast('Bewerbung endgültig gelöscht.'); vBewerber(); navZeichnen();
    },
    'abr-loeschen': async function (el) {
      var a = abrSuchen(el.getAttribute('data-id')); if (!a) return;
      if (!confirm('Abrechnung „' + abrTitel(a) + '“ löschen? Der Partner sieht sie dann nicht mehr.')) return;
      await D.abrechnungLoeschen(a);
      S.abrechnungen = S.abrechnungen.filter(function (x) { return x.id !== a.id; });
      toast('Abrechnung gelöscht.'); vAbrechnungenAdmin();
    },
    'meldung-erledigt': async function (el) {
      var id = el.getAttribute('data-id');
      await D.meldungGelesen(id);
      S.meldungen.forEach(function (m) { if (String(m.id) === String(id)) m.gelesen = true; });
      navZeichnen(); vLeitstand();
    },
    'rt-neu': function () { return rtLaden(); },
    'gp-neu': function () { GP.daten = null; GP.ergebnis = null; vGebiete(); },
    'gp-ansicht': function (el) { GP.ansicht = el.getAttribute('data-wert'); GP.erhalten = true; vGebiete(); },
    'gp-alle': function () { GP.alle = true; GP.erhalten = true; vGebiete(); },
    'gp-festlegen': function () { return gpFestlegen(); },
    'nav-mehr': function () { var m = document.getElementById('ak-mehr'); mehrZeigen(m && m.hidden); },
    'nav-mehr-zu': function () { mehrZeigen(false); },
    'gp-go': function (el) { return gpGo(el.getAttribute('data-wert'), false); },
    'gp-ueberspringen': function (el) { return gpGo(el.getAttribute('data-wert'), true); },
    'gp-verwerfen': function () { return gpVerwerfen(); },
    'gp-loeschen': function () { return gpLoeschen(); },
    'gp-zeigen': function (el) {
      GP.gewaehlt = Number(el.getAttribute('data-wert'));
      var k = GP.daten.gebiete.filter(function (x) { return x.i === GP.gewaehlt; })[0];
      if (k && GP.ansicht === 'plan' && !k.plan) GP.ansicht = 'alle';
      vGebiete();
      var el2 = document.getElementById('ak-gp-karte'); if (el2) el2.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
    'rt-tag': function (el) { RT.tag = tagPlus(RT.tag || heuteIso(), Number(el.getAttribute('data-wert'))); RT.punkte = null; vRouten(); },
    'cc-tag': function (el) {
      var w = el.getAttribute('data-wert');
      if (w === 'morgen') CC.tag = tagPlus(heuteIso(), 1);
      else if (w.charAt(0) === '=') CC.tag = w.slice(1);
      else CC.tag = tagPlus(CC.tag || heuteIso(), Number(w));
      vCallcenter();
    },
    'crm-pruefen': function () { return crmStarten('pruefen'); },
    'team-zeit': function (el) { team.zeit = el.getAttribute('data-wert'); vTeam(); },
    leistung: function (el) { geheZu('admin/leistung/' + el.getAttribute('data-id')); },
    verstanden: function (el) { el.disabled = true; return mitteilungErledigt(el.getAttribute('data-id'), ''); },
    'mitteilung-oeffnen': function () { popupZeigen(); },
    'mitteilung-loeschen': async function (el) {
      if (!confirm('Mitteilung löschen? Sie verschwindet auch bei den Partnern.')) return;
      await D.mitteilungLoeschen(el.getAttribute('data-id'));
      S.mitteilungen = S.mitteilungen.filter(function (m) { return m.id !== el.getAttribute('data-id'); });
      toast('Mitteilung gelöscht.');
      vMitteilungenAdmin();
    },
    'video-waehlen': function () { document.getElementById('video_datei').click(); },
    'video-entfernen': function (el) {
      document.getElementById('video_pfad').value = '';
      document.getElementById('video_link_feld').hidden = false;
      document.getElementById('video_info').innerHTML = 'Video wird beim Speichern entfernt.';
      el.remove();
    },
    desktop: function () {
      Notification.requestPermission().then(function (r) {
        toast(r === 'granted' ? 'Desktop-Hinweise sind an, solange die Akademie geöffnet ist.' : 'Desktop-Hinweise wurden nicht erlaubt.');
        zeigen();
      });
    },
    'lektion-loeschen': async function (el) {
      if (!confirm('Lektion wirklich löschen? Der Fortschritt aller Partner zu dieser Lektion geht verloren.')) return;
      var l = S.lektionen.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
      await D.lektionLoeschen(el.getAttribute('data-id'));
      if (l) altesVideoAufraeumen(l.video_url, '');
      S.lektionen = await D.lektionen();
      toast('Lektion gelöscht.');
      geheZu('admin/inhalte');
    },
    'beitrag-loeschen': async function (el) {
      if (!confirm('Beitrag wirklich löschen?')) return;
      var b = S.beitraege.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
      await D.beitragLoeschen(el.getAttribute('data-id'));
      if (b) altesVideoAufraeumen(b.video_url, '');
      S.beitraege = await D.beitraege();
      toast('Beitrag gelöscht.');
      geheZu('admin/inhalte');
    }
  };

  document.addEventListener('click', async function (e) {
    var el = e.target.closest('[data-aktion]');
    if (!el || !AKTIONEN[el.getAttribute('data-aktion')]) return;
    if (el.tagName === 'A') e.preventDefault();
    try { await AKTIONEN[el.getAttribute('data-aktion')](el); }
    catch (err) { fehlerZeigen(err); el.disabled = false; }
  });
  main.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.matches('tr[data-aktion="partner"]')) AKTIONEN.partner(e.target);
    if (e.key === 'Enter' && e.target.matches('tr[data-aktion="leistung"]')) AKTIONEN.leistung(e.target);
  });
  main.addEventListener('input', function (e) {
    if (e.target.hasAttribute('data-regler')) {
      var o = e.target.parentNode.querySelector('output'); if (o) o.textContent = e.target.value;
      e.target.style.setProperty('--fill', ((e.target.value - 1) / 98 * 100) + '%');
      bewertungVorschau(e.target.form);
    }
    var t = e.target.getAttribute('data-tabelle');
    if (t) { tabelle[t] = e.target.value; tabelleZeichnen(); }
  });
  main.addEventListener('change', function (e) {
    if (e.target.hasAttribute('data-bew-filter')) { BEW.filter = e.target.value; vBewerber(); return; }
    if (e.target.hasAttribute('data-bew-status')) {
      var bid = e.target.getAttribute('data-id'), st = e.target.value;
      D.bewerberAendern(bid, { status: st }).then(function () {
        (S.bewerber || []).forEach(function (b) { if (b.id === bid) b.status = st; });
        toast('Status: ' + BEW_STATUS[st]); vBewerber(); navZeichnen();
      }).catch(fehlerZeigen);
      return;
    }
    var t = e.target.getAttribute('data-tabelle');
    if (t) { tabelle[t] = e.target.value; tabelleZeichnen(); }
    if (e.target.getAttribute('data-aktion-change') === 'art') artFelder(e.target.value);
    if (e.target.id === 'video_datei') videoHochladen(e.target);
    if (e.target.hasAttribute('data-team-sort')) { team.sort = e.target.value; vTeam(); }
    if (e.target.hasAttribute('data-rt-person')) { RT.person = e.target.value; vRouten(); }
    if (e.target.hasAttribute('data-gp') || e.target.hasAttribute('data-gp-partner')) gpEinstellung(e.target);
    if (e.target.hasAttribute('data-lead-ton')) {
      try { localStorage.setItem('solvera-ak-lead-ton', e.target.checked ? 'an' : 'aus'); } catch (e2) { /* egal */ }
      if (e.target.checked) kaching();
    }
    if (e.target.hasAttribute('data-recht')) {
      var rp = S.profile.filter(function (x) { return x.id === e.target.getAttribute('data-id'); })[0];
      if (rp) {
        var rr = (rp.rechte || []).filter(function (x) { return x !== e.target.getAttribute('data-recht'); });
        if (e.target.checked) rr.push(e.target.getAttribute('data-recht'));
        D.rechteSpeichern(rp.id, rr).then(function () { rp.rechte = rr; toast('Gespeichert. Gilt beim nächsten Öffnen der Akademie.'); })
          .catch(function (err) { e.target.checked = !e.target.checked; fehlerZeigen(err); });
      }
    }
    if (e.target.hasAttribute('data-jv-stimme')) { jvEinstSetzen('stimme', e.target.value); jvSagen('So klinge ich jetzt.'); }
    if (e.target.hasAttribute('data-jv-leads')) jvEinstSetzen('leadsSagen', e.target.checked);
    if (e.target.hasAttribute('data-jv-auto')) jvEinstSetzen('autoBriefing', e.target.checked);
    if (e.target.hasAttribute('data-jv-unterbrechen')) jvEinstSetzen('unterbrechen', e.target.checked);
    if (e.target.hasAttribute('data-abr-filter')) { ABR.filter = e.target.value; vAbrechnungenAdmin(); }
    if (e.target.hasAttribute('data-cc-wechsel')) ccWechseln(e.target);
    if (e.target.hasAttribute('data-cc-feld')) {
      var ccId = Number(e.target.getAttribute('data-id')), ccFeld = e.target.getAttribute('data-cc-feld'), ccWert = e.target.checked, ccDaten = {};
      ccDaten[ccFeld] = ccWert;
      CC.status[String(ccId)] = Object.assign({ termin_id: ccId }, CC.status[String(ccId)] || {}, ccDaten);
      D.terminStatusSetzen(ccId, ccDaten).then(function () { var y = window.scrollY; vCallcenter(); window.scrollTo(0, y); }).catch(function (err) { e.target.checked = !ccWert; fehlerZeigen(err); });
    }
    if (e.target.hasAttribute('data-crm-name')) {
      var crmName = e.target.getAttribute('data-crm-name'), pid = e.target.value;
      var vorher = S.profile.filter(function (p) { return p.crm_name && p.crm_name.toLowerCase() === crmName.toLowerCase(); });
      Promise.all(vorher.filter(function (p) { return p.id !== pid; }).map(function (p) { p.crm_name = ''; return D.crmNameSpeichern(p.id, ''); }))
        .then(function () { if (!pid) return; var p = S.profile.filter(function (x) { return x.id === pid; })[0]; p.crm_name = crmName; return D.crmNameSpeichern(pid, crmName); })
        .then(function () { toast(pid ? 'Zugeordnet. Gilt ab dem nächsten Abgleich.' : 'Zuordnung entfernt.'); })
        .catch(fehlerZeigen);
    }
    if (e.target.getAttribute('data-aktion-change') === 'empfaenger') {
      document.getElementById('ak-auswahl').hidden = e.target.value !== 'auswahl';
    }
  });

  window.addEventListener('hashchange', zeigen);
  window.addEventListener('beforeunload', function (e) { if (hochladenLaeuft) { e.preventDefault(); e.returnValue = ''; } });
  /* Beim Verlassen der Seite den letzten Stand des Videos noch senden */
  window.addEventListener('pagehide', function () { if (player) { player.zerstoeren(); player = null; } });

  /* =======================================================================
     Start
     ======================================================================= */
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') mehrZeigen(false); });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
    navigator.serviceWorker.register('akademie-sw.js', { scope: './akademie' }).catch(function () { /* ohne Offline-Speicher weiter */ });
  }
  (async function () {
    demoLeiste();
    try {
      var rueck = await D.start();
      if (rueck && rueck.fehler) {
        history.replaceState(null, '', '#/anmelden');
        S.profil = null; zeigen();
        vAnmelden('<strong>Der Link hat nicht funktioniert:</strong> ' + esc(rueck.fehler) + ' Bitte fordere einen neuen an.');
        return;
      }
      S.profil = await D.profil();
      if (S.profil) await anmeldungAbschliessen();
      if (rueck && rueck.art === 'recovery') history.replaceState(null, '', '#/neues-passwort');
      else if (rueck && rueck.art) { history.replaceState(null, '', '#/'); toast('E-Mail-Adresse bestätigt – willkommen!'); }
    } catch (e) {
      console.error(e);
      S.profil = null;
      toast(e && e.anzeigen ? e.message : 'Die Akademie konnte nicht geladen werden.', true);
    }
    zeigen();
  })();
})();
