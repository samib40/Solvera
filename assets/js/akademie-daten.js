/* =========================================================================
   Solvera Akademie – Datenschicht
   -------------------------------------------------------------------------
   Zwei gleichwertige Umsetzungen derselben Schnittstelle:

   LIVE   Supabase (Konten, Datenbank). Wird genutzt, sobald in config.js
          unter akademie.supabaseUrl und supabaseKey etwas steht.
          Kommt ohne fremde Bibliothek aus – nur fetch() gegen die
          REST-Schnittstellen von Supabase (Auth + PostgREST).

   DEMO   Alles im Local Storage dieses Browsers, mit Beispieldaten.
          Zum Ausprobieren, bevor Supabase eingerichtet ist.

   Die Oberflaeche (akademie.js) spricht nur mit window.AkademieDaten und
   merkt nicht, welche Umsetzung dahinter steckt.
   ========================================================================= */
(function () {
  'use strict';

  var CFG = (window.SOLVERA && window.SOLVERA.akademie) || {};
  var LIVE = !!(CFG.supabaseUrl && CFG.supabaseKey);

  function Fehler(text) { var e = new Error(text); e.anzeigen = true; return e; }

  /* Uebersetzt typische Meldungen von Supabase ins Deutsche */
  function uebersetzen(msg) {
    var m = String(msg || '');
    var t = [
      [/invalid login credentials/i, 'E-Mail-Adresse oder Passwort stimmt nicht.'],
      [/email not confirmed/i, 'Bitte bestätige zuerst deine E-Mail-Adresse über den Link in der Willkommens-Mail.'],
      [/already registered|already been registered|user already exists/i, 'Mit dieser E-Mail-Adresse gibt es bereits ein Konto. Bitte melde dich an.'],
      [/password should be at least|password.*(short|length)/i, 'Das Passwort ist zu kurz (mindestens 8 Zeichen).'],
      [/weak.?password/i, 'Das Passwort ist zu leicht zu erraten. Bitte wähle ein längeres.'],
      [/rate limit|too many/i, 'Zu viele Versuche in kurzer Zeit. Bitte warte einen Moment.'],
      [/invalid email|unable to validate email/i, 'Die E-Mail-Adresse ist ungültig.'],
      [/failed to fetch|networkerror|load failed/i, 'Keine Verbindung zum Server. Bitte prüfe deine Internetverbindung.'],
      [/jwt expired/i, 'Deine Sitzung ist abgelaufen. Bitte melde dich neu an.'],
      [/payload too large|maximum allowed size|exceeded the maximum|entity too large/i, 'Das Video ist zu groß für den Speicher. Bitte kleiner exportieren (z. B. 720p) oder die Obergrenze in Supabase erhöhen.'],
      [/mime type .* is not supported|invalid mime/i, 'Dieses Dateiformat wird nicht unterstützt. Bitte MP4 verwenden.']
    ];
    for (var i = 0; i < t.length; i++) if (t[i][0].test(m)) return t[i][1];
    return m || 'Unbekannter Fehler.';
  }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  /* Ablageort eines hochgeladenen Videos: Monat/Zufall-dateiname.mp4 */
  function dateiName(datei) {
    var teile = String(datei.name || 'abrechnung.pdf').toLowerCase().split('.');
    var endung = teile.length > 1 ? teile.pop().replace(/[^a-z0-9]/g, '') : 'pdf';
    return (teile.join('-').normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'abrechnung') + '.' + (endung || 'pdf');
  }
  function videoPfad(datei) {
    var teile = String(datei.name || 'video.mp4').toLowerCase().split('.');
    var endung = teile.length > 1 ? teile.pop().replace(/[^a-z0-9]/g, '') : 'mp4';
    var name = teile.join('-').normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'video';
    return new Date().toISOString().slice(0, 7) + '/' + uuid().slice(0, 8) + '-' + name + '.' + (endung || 'mp4');
  }

  /* =======================================================================
     LIVE: Supabase über REST
     ======================================================================= */
  function liveDaten() {
    var BASIS = CFG.supabaseUrl.replace(/\/+$/, '');
    var KEY = CFG.supabaseKey;
    var SCHLUESSEL = 'solvera-akademie-sitzung';
    var sitzung = null;

    function sitzungLesen() {
      try { sitzung = JSON.parse(localStorage.getItem(SCHLUESSEL)); } catch (e) { sitzung = null; }
    }
    function sitzungSetzen(s) {
      sitzung = s;
      try {
        if (s) localStorage.setItem(SCHLUESSEL, JSON.stringify(s));
        else localStorage.removeItem(SCHLUESSEL);
      } catch (e) { /* privater Modus */ }
    }
    function ausAntwort(d) {
      return {
        access_token: d.access_token,
        refresh_token: d.refresh_token,
        expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600),
        user: d.user
      };
    }

    async function roh(pfad, opt) {
      opt = opt || {};
      var kopf = Object.assign({ apikey: KEY, 'Content-Type': 'application/json' }, opt.kopf || {});
      var token = opt.ohneToken ? null : (sitzung && sitzung.access_token);
      kopf.Authorization = 'Bearer ' + (token || KEY);
      var r;
      try {
        r = await fetch(BASIS + pfad, {
          method: opt.methode || 'GET',
          headers: kopf,
          body: opt.daten !== undefined ? JSON.stringify(opt.daten) : undefined
        });
      } catch (e) { throw Fehler(uebersetzen(e.message)); }
      var text = await r.text();
      var d = null;
      try { d = text ? JSON.parse(text) : null; } catch (e) { d = text; }
      if (!r.ok) {
        var msg = d && (d.meldung || d.msg || d.message || d.error_description || d.error);
        var err = Fehler(uebersetzen(msg || ('Fehler ' + r.status)));
        err.status = r.status;
        throw err;
      }
      return d;
    }

    async function auffrischen() {
      if (!sitzung || !sitzung.refresh_token) return false;
      try {
        var d = await roh('/auth/v1/token?grant_type=refresh_token',
          { methode: 'POST', daten: { refresh_token: sitzung.refresh_token }, ohneToken: true });
        sitzungSetzen(ausAntwort(d));
        return true;
      } catch (e) {
        if (e.status === 400 || e.status === 401) sitzungSetzen(null);
        return false;
      }
    }

    /* Anfrage mit Anmeldung; frischt die Sitzung bei Bedarf auf */
    async function frisch() {
      if (sitzung && sitzung.expires_at - 60 < Date.now() / 1000) await auffrischen();
    }
    async function angemeldet(pfad, opt) {
      await frisch();
      try {
        return await roh(pfad, opt);
      } catch (e) {
        if (e.status === 401 && await auffrischen()) return roh(pfad, opt);
        throw e;
      }
    }
    function db(pfad, opt) { return angemeldet('/rest/v1/' + pfad, opt); }

    function hinterlegen() { return { Prefer: 'return=representation' }; }
    var rueckweg = function () { return location.href.split('#')[0]; };

    async function profilLaden() {
      if (!sitzung) return null;
      var r = await db('profile?select=*&id=eq.' + sitzung.user.id);
      return r && r[0] ? r[0] : null;
    }

    /* Rueckkehr aus einer Mail (Bestaetigung oder Passwort vergessen):
       Supabase haengt die Sitzung an die Adresse an. */
    function ausAdresseUebernehmen() {
      var h = location.hash;
      if (h.indexOf('access_token=') === -1 && h.indexOf('error_description=') === -1) return null;
      var p = new URLSearchParams(h.replace(/^#\/?/, ''));
      history.replaceState(null, '', location.pathname + location.search);
      if (p.get('error_description')) return { fehler: uebersetzen(p.get('error_description')) };
      sitzungSetzen({
        access_token: p.get('access_token'),
        refresh_token: p.get('refresh_token'),
        expires_at: Number(p.get('expires_at')) || Math.floor(Date.now() / 1000) + 3600,
        user: null
      });
      return { art: p.get('type') };
    }

    return {
      modus: 'live',

      start: async function () {
        sitzungLesen();
        var rueck = ausAdresseUebernehmen();
        if (sitzung && !sitzung.user) {
          try {
            sitzung.user = await roh('/auth/v1/user');
            sitzungSetzen(sitzung);
          } catch (e) { sitzungSetzen(null); }
        }
        return rueck;
      },

      profil: async function () {
        if (!sitzung) return null;
        try { return await profilLaden(); }
        catch (e) { if (e.status === 401) { sitzungSetzen(null); return null; } throw e; }
      },

      anmelden: async function (email, passwort) {
        var d = await roh('/auth/v1/token?grant_type=password',
          { methode: 'POST', daten: { email: email, password: passwort }, ohneToken: true });
        sitzungSetzen(ausAntwort(d));
      },

      registrieren: async function (a) {
        var d = await roh('/auth/v1/signup?redirect_to=' + encodeURIComponent(rueckweg()), {
          methode: 'POST', ohneToken: true,
          daten: {
            email: a.email, password: a.passwort,
            data: { vorname: a.vorname, nachname: a.nachname, telefon: a.telefon, region: a.region }
          }
        });
        if (d && d.access_token) { sitzungSetzen(ausAntwort(d)); return { bestaetigen: false }; }
        return { bestaetigen: true };
      },

      abmelden: async function () {
        try { await roh('/auth/v1/logout', { methode: 'POST' }); } catch (e) { /* egal */ }
        sitzungSetzen(null);
      },

      passwortVergessen: function (email) {
        return roh('/auth/v1/recover?redirect_to=' + encodeURIComponent(rueckweg()),
          { methode: 'POST', daten: { email: email }, ohneToken: true });
      },

      neuesPasswort: function (pw) {
        return roh('/auth/v1/user', { methode: 'PUT', daten: { password: pw } });
      },

      profilSpeichern: function (id, felder) {
        return db('profile?id=eq.' + id, { methode: 'PATCH', daten: felder, kopf: hinterlegen() });
      },

      lektionen: function () { return db('lektionen?select=*&order=stufe.asc,reihenfolge.asc'); },
      beitraege: function () { return db('beitraege?select=*&order=erstellt_am.desc'); },

      fortschritt: function (nutzerId) {
        return db('fortschritt?select=*' + (nutzerId ? '&nutzer_id=eq.' + nutzerId : ''));
      },

      fortschrittMelden: function (nutzerId, inhaltId, art, prozent, sekunden) {
        return db('fortschritt?on_conflict=nutzer_id,inhalt_id', {
          methode: 'POST',
          kopf: { Prefer: 'resolution=merge-duplicates,return=representation' },
          daten: { nutzer_id: nutzerId, inhalt_id: inhaltId, art: art,
                   prozent: Math.min(100, Math.round(prozent)), sekunden: Math.round(sekunden || 0) }
        });
      },

      zusagen: function () { return db('zusagen?select=*'); },
      zusageSetzen: function (nutzerId, beitragId, an) {
        if (an) return db('zusagen', { methode: 'POST', daten: { nutzer_id: nutzerId, beitrag_id: beitragId },
                                       kopf: { Prefer: 'resolution=ignore-duplicates' } });
        return db('zusagen?nutzer_id=eq.' + nutzerId + '&beitrag_id=eq.' + beitragId, { methode: 'DELETE' });
      },

      /* ---- Admin ---- */
      alleProfile: function () { return db('profile?select=*&order=erstellt_am.desc'); },
      teamProfile: function () { return db('rpc/team_profile', { methode: 'POST', daten: {} }); },
      rechteSpeichern: function (id, rechte) { return db('profile?id=eq.' + id, { methode: 'PATCH', daten: { rechte: rechte }, kopf: hinterlegen() }); },
      meldungen: function () { return db('meldungen?select=*&art=neq.lead&order=erstellt_am.desc&limit=200'); },
      leadMeldungen: function (seit) {
        return db('meldungen?select=id,text,erstellt_am,nutzer_id&art=eq.lead&erstellt_am=gt.' + encodeURIComponent(seit) + '&order=erstellt_am.asc&limit=50');
      },
      pushAboSpeichern: function (nutzerId, abo, geraet) {
        var j = abo.toJSON();
        return db('push_abos?on_conflict=endpoint', { methode: 'POST', kopf: { Prefer: 'resolution=merge-duplicates' },
          daten: { nutzer_id: nutzerId, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, geraet: geraet || '' } });
      },
      pushAboLoeschen: function (endpoint) { return db('push_abos?endpoint=eq.' + encodeURIComponent(endpoint), { methode: 'DELETE' }); },
      erfolge: function () { return db('erfolge?select=*&order=erstellt_am.desc&limit=30'); },
      erfolgGesehen: function (id) { return db('rpc/erfolg_gesehen', { methode: 'POST', daten: { erfolg: id } }); },
      meldungenGelesen: function () {
        return db('meldungen?gelesen=eq.false', { methode: 'PATCH', daten: { gelesen: true } });
      },
      meldungGelesen: function (id) {
        return db('meldungen?id=eq.' + id, { methode: 'PATCH', daten: { gelesen: true } });
      },
      profilStatus: function (id, status) {
        return db('profile?id=eq.' + id, { methode: 'PATCH', daten: { status: status }, kopf: hinterlegen() });
      },
      lektionSpeichern: function (l) {
        var id = l.id; var d = Object.assign({}, l); delete d.id; delete d.erstellt_am;
        if (id) return db('lektionen?id=eq.' + id, { methode: 'PATCH', daten: d, kopf: hinterlegen() });
        return db('lektionen', { methode: 'POST', daten: d, kopf: hinterlegen() });
      },
      lektionLoeschen: function (id) { return db('lektionen?id=eq.' + id, { methode: 'DELETE' }); },
      beitragSpeichern: function (b) {
        var id = b.id; var d = Object.assign({}, b); delete d.id; delete d.erstellt_am;
        if (id) return db('beitraege?id=eq.' + id, { methode: 'PATCH', daten: d, kopf: hinterlegen() });
        return db('beitraege', { methode: 'POST', daten: d, kopf: hinterlegen() });
      },
      beitragLoeschen: function (id) { return db('beitraege?id=eq.' + id, { methode: 'DELETE' }); },

      /* ---- Videos im privaten Speicher (Bucket "videos") ---- */
      videoHochladen: async function (datei, beiFortschritt) {
        await frisch();
        var pfad = videoPfad(datei);
        await new Promise(function (fertig, fehler) {
          var x = new XMLHttpRequest();
          x.open('POST', BASIS + '/storage/v1/object/videos/' + pfad);
          x.setRequestHeader('apikey', KEY);
          x.setRequestHeader('Authorization', 'Bearer ' + (sitzung && sitzung.access_token));
          x.setRequestHeader('Content-Type', datei.type || 'video/mp4');
          x.setRequestHeader('x-upsert', 'false');
          x.upload.onprogress = function (e) { if (e.lengthComputable && beiFortschritt) beiFortschritt(e.loaded / e.total); };
          x.onload = function () {
            if (x.status < 300) return fertig();
            var d = {}; try { d = JSON.parse(x.responseText); } catch (e) { /* egal */ }
            fehler(Fehler(uebersetzen(d.message || d.error || (x.status === 413 ? 'Payload too large' : 'Hochladen fehlgeschlagen (' + x.status + ')'))));
          };
          x.onerror = function () { fehler(Fehler('Die Verbindung ist beim Hochladen abgebrochen. Bitte noch einmal versuchen.')); };
          x.send(datei);
        });
        return pfad;
      },
      /* Zeitlich begrenzte Abspiel-Adresse (3 Stunden). Wird ein Link
         weitergegeben, funktioniert er danach nicht mehr. */
      videoAdresse: async function (pfad) {
        var d = await angemeldet('/storage/v1/object/sign/videos/' + pfad, { methode: 'POST', daten: { expiresIn: 10800 } });
        var u = d.signedURL || d.signedUrl;
        return /^https?:/.test(u) ? u : BASIS + '/storage/v1' + u;
      },
      videoLoeschen: function (pfad) {
        return angemeldet('/storage/v1/object/videos/' + pfad, { methode: 'DELETE' });
      },

      /* ---- Bewerber von der Website (nur Admins lesen; supabase/erweiterung-bewerber.sql) ---- */
      bewerber: function () { return db('bewerber?select=*&order=erstellt_am.desc&limit=500'); },
      bewerberAendern: function (id, felder) {
        return db('bewerber?id=eq.' + encodeURIComponent(id), { methode: 'PATCH', daten: felder, kopf: hinterlegen() });
      },
      // „Löschen“ legt in den Papierkorb (geloescht_am); endgültig nur aus dem Papierkorb
      bewerberLoeschen: function (id) {
        return db('bewerber?id=eq.' + encodeURIComponent(id), { methode: 'PATCH', daten: { geloescht_am: new Date().toISOString() }, kopf: hinterlegen() });
      },
      bewerberWiederherstellen: function (id) {
        return db('bewerber?id=eq.' + encodeURIComponent(id), { methode: 'PATCH', daten: { geloescht_am: null }, kopf: hinterlegen() });
      },
      bewerberEndgueltig: function (id) { return db('bewerber?id=eq.' + encodeURIComponent(id) + '&geloescht_am=not.is.null', { methode: 'DELETE' }); },

      /* ---- Provisionsabrechnungen (privater Bucket "abrechnungen", Ordner je Partner) ---- */
      abrechnungen: function () { return db('abrechnungen?select=*&order=erstellt_am.desc'); },
      abrechnungHochladen: async function (nutzerId, datei, felder) {
        await frisch();
        var pfad = nutzerId + '/' + new Date().toISOString().slice(0, 10) + '-' + uuid().slice(0, 6) + '-' + dateiName(datei);
        var r = await fetch(BASIS + '/storage/v1/object/abrechnungen/' + pfad, { method: 'POST',
          headers: { apikey: KEY, Authorization: 'Bearer ' + (sitzung && sitzung.access_token), 'Content-Type': datei.type || 'application/pdf', 'x-upsert': 'false' }, body: datei });
        if (!r.ok) { var t = {}; try { t = await r.json(); } catch (e) { /* egal */ } throw Fehler(uebersetzen(t.message || t.error || ('Hochladen fehlgeschlagen (' + r.status + ')'))); }
        try {
          return await db('abrechnungen', { methode: 'POST', kopf: hinterlegen(), daten: Object.assign({ nutzer_id: nutzerId, datei_pfad: pfad, datei_name: datei.name || dateiName(datei), groesse: datei.size || null }, felder) });
        } catch (e) { angemeldet('/storage/v1/object/abrechnungen/' + pfad, { methode: 'DELETE' }).catch(function () {}); throw e; }
      },
      /* Link gilt 5 Minuten */
      abrechnungAdresse: async function (a, herunterladen) {
        var d = await angemeldet('/storage/v1/object/sign/abrechnungen/' + a.datei_pfad, { methode: 'POST', daten: { expiresIn: 300 } });
        var u = d.signedURL || d.signedUrl;
        u = /^https?:/.test(u) ? u : BASIS + '/storage/v1' + u;
        return herunterladen ? u + (u.indexOf('?') === -1 ? '?' : '&') + 'download=' + encodeURIComponent(a.datei_name || 'Abrechnung.pdf') : u;
      },
      abrechnungGesehen: function (id) { return db('rpc/abrechnung_gesehen', { methode: 'POST', daten: { abrechnung: id } }); },
      abrechnungLoeschen: async function (a) {
        await db('abrechnungen?id=eq.' + a.id, { methode: 'DELETE' });
        await angemeldet('/storage/v1/object/abrechnungen/' + a.datei_pfad, { methode: 'DELETE' }).catch(function () {});
      },

      /* ---- Leistung: Tagesberichte und Bewertungen ---- */
      berichte: function (nutzerId) {
        return db('tagesberichte?select=*&order=datum.desc&limit=5000' + (nutzerId ? '&nutzer_id=eq.' + nutzerId : ''));
      },
      berichtSpeichern: function (b) {
        return db('tagesberichte?on_conflict=nutzer_id,datum', {
          methode: 'POST', kopf: { Prefer: 'resolution=merge-duplicates,return=representation' }, daten: b });
      },
      bewertungen: function () { return db('bewertungen?select=*'); },
      bewertungSpeichern: function (b) {
        return db('bewertungen?on_conflict=nutzer_id', {
          methode: 'POST', kopf: { Prefer: 'resolution=merge-duplicates,return=representation' }, daten: b });
      },

      /* ---- Mitteilungen ---- */
      mitteilungen: function () { return db('mitteilungen?select=*&order=erstellt_am.desc&limit=300'); },
      mitteilungSenden: function (m) { return db('mitteilungen', { methode: 'POST', daten: m, kopf: hinterlegen() }); },
      mitteilungLoeschen: function (id) { return db('mitteilungen?id=eq.' + id, { methode: 'DELETE' }); },
      gelesen: function () { return db('mitteilung_gelesen?select=*'); },

      /* ---- CRM-Abgleich ---- */
      crmZahlen: function () { return db('crm_zahlen?select=*&limit=10000'); },
      tueren: function () { return db('tueren?select=*&limit=10000'); },
      crmAbgleiche: function () { return db('crm_abgleiche?select=*&order=zeit.desc&limit=10'); },
      einstellung: async function (schluessel) {
        var r = await db('einstellungen?select=wert&schluessel=eq.' + encodeURIComponent(schluessel));
        return r && r[0] ? r[0].wert : null;
      },
      einstellungSpeichern: function (schluessel, wert) {
        return db('einstellungen?on_conflict=schluessel', { methode: 'POST', daten: { schluessel: schluessel, wert: wert },
          kopf: { Prefer: 'resolution=merge-duplicates,return=representation' } });
      },
      crmNameSpeichern: function (id, crmName) {
        return db('profile?id=eq.' + id, { methode: 'PATCH', daten: { crm_name: crmName }, kopf: hinterlegen() });
      },
      crmAufrufen: function (modus, extra) {
        return angemeldet('/functions/v1/crm-abgleich', { methode: 'POST', daten: Object.assign({ modus: modus }, extra || {}) });
      },
      jarvisBriefings: function () { return db('jarvis_briefings?select=*&order=erstellt_am.desc&limit=6'); },
      socialPosts: function () { return db('social_posts?select=*&order=veroeffentlicht_am.desc&limit=80'); },
      terminStatus: function () { return db('termin_status?select=*'); },
      terminStatusSetzen: function (id, felder) {
        return db('termin_status?on_conflict=termin_id', { methode: 'POST', daten: Object.assign({ termin_id: id, aktualisiert_am: new Date().toISOString() }, felder),
          kopf: { Prefer: 'resolution=merge-duplicates,return=representation' } });
      },
      terminFahrten: function () { return db('termin_fahrten?select=*&order=datum.asc,berater.asc,von_zeit.asc'); },
      routenPunkte: function (von, bis) {
        return db('route_punkte?select=id,nutzer_id,crm_name,zeit,lat,lng,status&zeit=gte.' + encodeURIComponent(von) + '&zeit=lt.' + encodeURIComponent(bis) + '&order=zeit.asc&limit=20000');
      },
      gelesenSetzen: function (nutzerId, mitteilungId, antwort) {
        return db('mitteilung_gelesen?on_conflict=mitteilung_id,nutzer_id', {
          methode: 'POST', kopf: { Prefer: 'resolution=merge-duplicates,return=representation' },
          daten: { mitteilung_id: mitteilungId, nutzer_id: nutzerId, antwort: antwort || '' } });
      }
    };
  }

  /* =======================================================================
     DEMO: alles im Local Storage
     ======================================================================= */
  function demoDaten() {
    var SCHLUESSEL = 'solvera-akademie-demo';
    var speicher = null;

    function jetzt() { return new Date().toISOString(); }
    function vor(tage, stunden) { return new Date(Date.now() - (tage * 24 + (stunden || 0)) * 3600000).toISOString(); }
    function kopie(x) { return JSON.parse(JSON.stringify(x)); }
    function warte() { return new Promise(function (r) { setTimeout(r, 120); }); }

    function naechsterWochentag(tag, stunde) {
      var d = new Date(); d.setHours(stunde, 0, 0, 0);
      var diff = (tag - d.getDay() + 7) % 7 || 7;
      d.setDate(d.getDate() + diff);
      return d.toISOString();
    }

    function beispielDaten() {
      var L = [
        ['starter', 1, 'Willkommen bei Solvera Sales', 'Wer wir sind, wie der Ablauf funktioniert und was dich in den ersten Wochen erwartet.', 'Unser Geschäftsmodell: qualifizierte Termine für Photovoltaik-Fachbetriebe\nDeine Vergütung: 70 € je qualifiziertem Lead plus Boni\nWer dein Ansprechpartner ist und wie du ihn erreichst', 8],
        ['starter', 2, 'Photovoltaik-Grundlagen', 'Das technische Basiswissen, das du an jeder Haustür brauchst – verständlich erklärt.', 'Wie eine PV-Anlage Strom erzeugt\nkWp, Ertrag, Eigenverbrauch und Speicher\nWarum sich eine Anlage für Eigenheimbesitzer rechnet', 15],
        ['starter', 3, 'Der qualifizierte Lead', 'Welche Kriterien ein Kontakt erfüllen muss, damit er vergütet wird.', 'Die sieben Qualitätskriterien unseres Fachpartners\nTypische Fehler, die einen Lead ungültig machen\nSaubere Erfassung der Kundendaten', 10],
        ['starter', 4, 'Dein erster Tag an der Tür', 'Auftreten, Kleidung, Gebietsplanung und die ersten Sätze.', 'Vorbereitung und Ausrüstung\nDer Einstieg in den ersten 10 Sekunden\nGebiete sinnvoll ablaufen', 12],
        ['fortgeschritten', 1, 'Gesprächsleitfaden im Detail', 'Der komplette Ablauf vom Klingeln bis zum vereinbarten Termin.', 'Aufbau des Gesprächs in fünf Phasen\nBedarf erkennen mit den richtigen Fragen\nDen Termin verbindlich festmachen', 18],
        ['fortgeschritten', 2, 'Einwandbehandlung', 'Die häufigsten Einwände und wie du souverän darauf reagierst.', '„Kein Interesse“, „Zu teuer“, „Muss ich mit meinem Partner besprechen“\nEinwand oder Vorwand unterscheiden\nRuhig bleiben und nachfragen', 20],
        ['fortgeschritten', 3, 'Förderung und Wirtschaftlichkeit', 'Aktuelle Förderprogramme und eine einfache Beispielrechnung für das Gespräch.', 'Einspeisevergütung und Eigenverbrauch\nFörderprogramme und Steuervorteile\nAmortisation verständlich erklären', 15],
        ['profi', 1, 'Abschlussstarke Gesprächsführung', 'Fortgeschrittene Techniken für mehr Termine pro Tag.', 'Kaufsignale erkennen\nEmpfehlungen aktiv einholen\nDie eigene Quote messen und verbessern', 22],
        ['profi', 2, 'Selbstorganisation und Zahlen', 'Wie Top-Partner ihre Woche planen und ihre Kennzahlen im Blick behalten.', 'Tages- und Wochenziele setzen\nKontakte, Gespräche, Leads: die Trichter-Rechnung\nMotivation über Wochen hochhalten', 14],
        ['profi', 3, 'Vom Partner zur Teamleitung', 'Was es braucht, um selbst neue Partner einzuarbeiten und ein Team zu führen.', 'Neue Partner begleiten und ausbilden\nVorbild an der Tür sein\nDer Weg im Entwicklungsmodell von Solvera Sales', 16]
      ].map(function (x) {
        return { id: uuid(), stufe: x[0], reihenfolge: x[1], titel: x[2], beschreibung: x[3], inhalt: x[4],
                 video_url: 'demo:' + (20 + x[1] * 5), dauer_min: x[5], veroeffentlicht: true, erstellt_am: vor(30) };
      });

      var B = [
        { art: 'termin', titel: 'Teams-Meeting: Wochenstart', angeheftet: true,
          text: 'Gemeinsamer Start in die Woche: Zahlen der Vorwoche, Ziele, offene Fragen. Kamera bitte an.',
          termin_am: naechsterWochentag(1, 18), termin_dauer_min: 45,
          meeting_link: 'https://teams.microsoft.com/l/meetup-join/beispiel', erstellt_am: vor(1) },
        { art: 'woche', titel: 'Wochenschulung: Die ersten 10 Sekunden an der Tür',
          text: 'Warum der Einstieg über Erfolg oder Misserfolg entscheidet – mit drei Formulierungen zum direkten Ausprobieren.',
          video_url: 'demo:25', erstellt_am: vor(2) },
        { art: 'ansage', titel: 'Neue Gebiete in Baden-Württemberg freigegeben',
          text: 'Ab Montag sind die Gebiete rund um Pforzheim und Bruchsal freigegeben. Bitte vorher mit der Vertriebsleitung abstimmen, wer wo unterwegs ist.',
          erstellt_am: vor(3) },
        { art: 'woche', titel: 'Wochenschulung: Einwand „Wir haben kein Geld“',
          text: 'Wie du mit Finanzierung und Förderung souverän auf den häufigsten Einwand reagierst.',
          video_url: 'demo:20', erstellt_am: vor(9) }
      ].map(function (b) {
        return Object.assign({ id: uuid(), video_url: '', termin_am: null, termin_dauer_min: 60,
                               meeting_link: '', angeheftet: false, veroeffentlicht: true }, b);
      });

      var admin = { id: uuid(), email: 'admin@demo.de', passwort: 'demo1234', vorname: 'Sami', nachname: 'Bssiss',
                    telefon: '', region: 'Karlsruhe', rolle: 'admin', status: 'aktiv', erstellt_am: vor(60), letzte_aktivitaet: vor(0, 1) };
      var partner = { id: uuid(), email: 'partner@demo.de', passwort: 'demo1234', vorname: 'Max', nachname: 'Muster',
                      telefon: '0170 0000000', region: 'Karlsruhe', rolle: 'partner', status: 'aktiv', erstellt_am: vor(6), letzte_aktivitaet: vor(1) };
      var beispiele = [
        ['Lena', 'Beispiel', 'Stuttgart', 21, 'aktiv', 10, 0],
        ['Tom', 'Probe', 'Mannheim', 14, 'aktiv', 6, 2],
        ['Jana', 'Muster', 'Heidelberg', 4, 'aktiv', 2, 1],
        ['Kai', 'Test', 'Freiburg', 0, 'wartend', 0, 0]
      ].map(function (x) {
        return { id: uuid(), email: x[0].toLowerCase() + '@beispiel.de', passwort: 'demo1234', vorname: x[0], nachname: x[1],
                 telefon: '', region: x[2], rolle: 'partner', status: x[4], erstellt_am: vor(x[3] + 1),
                 letzte_aktivitaet: x[5] ? vor(x[6], 3) : null, _anzahl: x[5] };
      });

      var F = [], M = [];
      function abschliessen(p, l, tageZurueck) {
        F.push({ nutzer_id: p.id, inhalt_id: l.id, art: 'lektion', prozent: 100, sekunden: l.dauer_min * 60,
                 begonnen_am: vor(tageZurueck, 2), abgeschlossen_am: vor(tageZurueck, 3), aktualisiert_am: vor(tageZurueck, 3) });
        M.push({ id: M.length + 1, art: 'abgeschlossen', nutzer_id: p.id, inhalt_id: l.id, gelesen: tageZurueck > 1,
                 text: p.vorname + ' ' + p.nachname + ' hat „' + l.titel + '“ abgeschlossen.', erstellt_am: vor(tageZurueck, 3) });
      }
      beispiele.forEach(function (p) {
        for (var i = 0; i < p._anzahl; i++) abschliessen(p, L[i], Math.max(0, p._anzahl - i - 1 + (p.vorname === 'Tom' ? 2 : 0)));
        if (p._anzahl && p._anzahl < L.length) {
          F.push({ nutzer_id: p.id, inhalt_id: L[p._anzahl].id, art: 'lektion', prozent: 40, sekunden: 200,
                   begonnen_am: vor(0, 5), abgeschlossen_am: null, aktualisiert_am: vor(0, 5) });
        }
        delete p._anzahl;
      });
      abschliessen(partner, L[0], 3);
      abschliessen(partner, L[1], 1);
      F.push({ nutzer_id: partner.id, inhalt_id: L[2].id, art: 'lektion', prozent: 35, sekunden: 210,
               begonnen_am: vor(1), abgeschlossen_am: null, aktualisiert_am: vor(1) });
      var kai = beispiele[3];
      M.push({ id: M.length + 1, art: 'registrierung', nutzer_id: kai.id, inhalt_id: null, gelesen: false,
               text: kai.vorname + ' ' + kai.nachname + ' hat sich registriert und wartet auf Freischaltung.', erstellt_am: vor(0, 2) });
      M.push({ id: M.length + 1, art: 'stufe', nutzer_id: beispiele[0].id, inhalt_id: null, gelesen: false,
               text: 'Lena Beispiel hat die Stufe Profi vollständig abgeschlossen.', erstellt_am: vor(0) });

      /* Tagesberichte der letzten 4 Wochen (ohne Sonntage), reproduzierbar */
      var zufall = (function (x) { return function () { x = (x * 16807) % 2147483647; return x / 2147483647; }; })(42);
      var berichte = [];
      function isoTag(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
      [[partner, 0.9, 0.35], [beispiele[0], 1.25, 0.15], [beispiele[1], 1.05, 0.55], [beispiele[2], 0.7, 0.7]].forEach(function (pq) {
        for (var t = 0; t < 28; t++) {
          var d = new Date(Date.now() - t * 86400000);
          if (d.getDay() === 0 || zufall() < 0.12) continue;
          var tueren = Math.round((190 + zufall() * 110) * pq[1]);
          var nicht = Math.round(tueren * (0.5 + zufall() * 0.15));
          var abs = Math.min(tueren - nicht, Math.round((tueren - nicht) * (0.22 + zufall() * 0.2) * pq[1]));
          var sto = t > 6 ? Math.round(abs * (pq[2] + (zufall() - 0.5) * 0.2)) : 0;
          berichte.push({ nutzer_id: pq[0].id, datum: isoTag(d), nicht_angetroffen: nicht, stornos: Math.max(0, Math.min(abs, sto)),
                          angetroffen_ohne: tueren - nicht - abs, abschluesse: abs, notiz: '', aktualisiert_am: d.toISOString() });
        }
      });
      var bewertungen = [
        [partner, [68, 61, 72], 'Freundliches Auftreten, sehr zuverlässig.', 'Wird bei Einwänden noch unsicher.'],
        [beispiele[0], [88, 84, 82], 'Starker Einstieg, holt fast jeden Termin.', 'Dokumentation manchmal knapp.'],
        [beispiele[1], [74, 70, 77], 'Gutes Produktwissen.', 'Zu viele Stornos – Kunden besser aufklären.'],
        [beispiele[2], [58, 62, 66], 'Lernt schnell.', 'Abschluss und Einwände üben.']
      ].map(function (x) {
        var k = ['eroeffnung', 'bedarf', 'wissen'], w = {};
        k.forEach(function (n, i) { w[n] = x[1][i]; });
        return { nutzer_id: x[0].id, werte: w, staerken: x[2], schwaechen: x[3], aktualisiert_am: vor(3) };
      });
      var mitteilungen = [
        { id: uuid(), art: 'powerwoche', titel: 'Powerwoche ab Montag!', an_alle: true, empfaenger: [], antwort_erwuenscht: false,
          text: 'Ab Montag startet die Powerwoche: Treffpunkt jeden Morgen 9:30 Uhr im Büro Karlsruhe, danach gemeinsam ins Gebiet. Ziel: 20 Abschlüsse als Team.',
          erstellt_am: vor(0, 1) },
        { id: uuid(), art: 'anfrage', titel: 'Bitte Steuernummer schicken', an_alle: false, empfaenger: [beispiele[0].id], antwort_erwuenscht: true,
          text: 'Hi Lena, für die Abrechnung brauche ich noch deine Steuernummer.', erstellt_am: vor(1) }
      ];
      var gelesen = [
        { mitteilung_id: mitteilungen[0].id, nutzer_id: beispiele[0].id, gelesen_am: vor(0, 1), antwort: '' },
        { mitteilung_id: mitteilungen[1].id, nutzer_id: beispiele[0].id, gelesen_am: vor(0, 20), antwort: '12/345/67890 – liebe Grüße, Lena' }
      ];
      M.unshift({ id: 9001, art: 'fahrzeit', nutzer_id: null, inhalt_id: null, gelesen: false, erstellt_am: vor(0, 2),
                  text: 'Fahrzeit-Warnung Biagio Tarantini, Mi., 03.12.: 15:00 Uhr (55129 Mainz) → 17:00 Uhr (76228 Karlsruhe) ca. 87 Min. Fahrt – mehr als 45 Min.' });
      M.unshift({ id: 9002, art: 'feierabend', nutzer_id: beispiele[1].id, inhalt_id: null, gelesen: false, erstellt_am: vor(0, 1),
                  text: 'Tom Probe hat wohl Feierabend gemacht: seit 14:05 Uhr kein Haus mehr angeklickt (heute 61 Häuser, ab 09:40 Uhr).' });
      M.unshift({ id: M.length + 1, art: 'antwort', nutzer_id: beispiele[0].id, inhalt_id: mitteilungen[1].id, gelesen: false,
                  text: 'Lena Beispiel hat auf „Bitte Steuernummer schicken“ geantwortet: 12/345/67890 – liebe Grüße, Lena', erstellt_am: vor(0, 20) });

      /* CRM-Zahlen: Leads je Partner und Tag mit Verteilung auf Status, Gründe, Erreichbarkeit */
      var gruende = ['Kein Interesse mehr', 'Will nicht innerhalb 1 Jahres umsetzen', 'Telefonnummer ungültig', 'Dach muss saniert werden', 'Technisch nicht möglich', 'Kwh zu niedrig'];
      var crmZahlen = [];
      [[partner, 5, 0.42], [beispiele[0], 9, 0.62], [beispiele[1], 7, 0.48], [beispiele[2], 4, 0.3]].forEach(function (pq) {
        for (var t = 0; t < 90; t++) {
          var d = new Date(Date.now() - t * 86400000);
          if (d.getDay() === 0 || zufall() < 0.18) continue;
          var leads = Math.max(1, Math.round(pq[1] * (0.6 + zufall() * 0.8)));
          var neu = t < 4 ? Math.round(leads * (0.7 - t * 0.15)) : (zufall() < 0.1 ? 1 : 0);
          neu = Math.min(leads, Math.max(0, neu));
          var quali = Math.round((leads - neu) * (pq[2] + (zufall() - 0.5) * 0.2));
          quali = Math.max(0, Math.min(leads - neu, quali));
          var nicht = leads - neu - quali;
          var pv = { 'Qualifiziert': quali }; if (neu) pv['Offen'] = neu;
          for (var g = 0; g < nicht; g++) { var k = gruende[Math.floor(Math.pow(zufall(), 1.6) * gruende.length)]; pv[k] = (pv[k] || 0) + 1; }
          var erreicht = Math.round(leads * (0.75 + zufall() * 0.2));
          var status = { 'Qualifiziert': quali }; if (nicht) status['Nicht qualifiziert'] = nicht; if (neu) status['Neu'] = neu;
          crmZahlen.push({ nutzer_id: pq[0].id, datum: isoTag(d), leads: leads, stornos: nicht + neu, aktualisiert_am: vor(0, 6),
            werte: { status: status, pv_status: pv, call_status: { 'Erreicht': erreicht, 'Nicht erreicht': leads - erreicht } } });
        }
      });
      var tueren = [];
      [[partner, 260], [beispiele[0], 330], [beispiele[1], 290], [beispiele[2], 180]].forEach(function (pq) {
        for (var t = 1; t < 40; t++) {
          var d = new Date(Date.now() - t * 86400000);
          if (d.getDay() === 0 || zufall() < 0.15) continue;
          var n = Math.round(pq[1] * (0.7 + zufall() * 0.6));
          var ne = Math.round(n * 0.5), ki = Math.round(n * 0.2), ner = Math.round(n * 0.2);
          tueren.push({ nutzer_id: pq[0].id, datum: isoTag(d), tueren: n, aktualisiert_am: vor(0, 6),
            werte: { niemand_erreicht: ne, kein_interesse: ki, nicht_erneut: ner, besucht: n - ne - ki - ner } });
        }
      });
      var crmAbgleiche = [{ id: 1, zeit: vor(0, 6), ok: true, leads: 1402, zugeordnet: 1388,
                            nicht_zugeordnet: { 'Kai T.': 14 }, meldung: '' }];

      return { berichte: berichte, bewertungen: bewertungen, mitteilungen: mitteilungen, gelesen: gelesen,
               crmZahlen: crmZahlen, crmAbgleiche: crmAbgleiche, tueren: tueren, einstellungen: { crm_storno: { regeln: ['status=Nicht qualifiziert', 'status=Neu'] } },
               konten: [admin, partner].concat(beispiele), lektionen: L, beitraege: B,
               fortschritt: F, meldungen: M, zusagen: [{ nutzer_id: beispiele[0].id, beitrag_id: B[0].id, erstellt_am: vor(0) }],
               sitzung: null };
    }

    function videoDb(art, arbeit) {
      return new Promise(function (fertig, fehler) {
        var auf = indexedDB.open('solvera-akademie-videos', 1);
        auf.onupgradeneeded = function () { auf.result.createObjectStore('videos'); };
        auf.onerror = function () { fehler(Fehler('Der Browser erlaubt hier keine Ablage von Videos.')); };
        auf.onsuccess = function () {
          var tx = auf.result.transaction('videos', art);
          var anfrage = arbeit(tx.objectStore('videos'));
          tx.oncomplete = function () { fertig(anfrage && anfrage.result); };
          tx.onerror = function () { fehler(Fehler('Das Video konnte nicht gespeichert werden (Speicher voll?).')); };
        };
      });
    }

    var demoWechsel = {};
    /* Beispiel-Termine für das Callcenter (erfundene Kunden) */
    function demoTermine() {
      var tag = function (n) { var d = new Date(Date.now() + n * 86400000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
      var namen = [['Anna', 'Keller'], ['Peter', 'Schmid'], ['Laura', 'Becker'], ['Jonas', 'Wolf'], ['Sabine', 'Krüger'], ['Markus', 'Hahn'], ['Eva', 'Roth'], ['Frank', 'Vogel'], ['Julia', 'Lang'], ['Thomas', 'Brandt'], ['Nina', 'Graf'], ['Stefan', 'Ernst']];
      var orte = [['76327', 'Pfinztal'], ['76137', 'Karlsruhe'], ['76829', 'Landau'], ['75175', 'Pforzheim'], ['76646', 'Bruchsal'], ['67655', 'Kaiserslautern'], ['55116', 'Mainz']];
      var b = ['Biagio Tarantini', 'Stefan Pezzarossa', 'Marvin Wichmann', 'Nico Sandhaas'], zeiten = ['09:00', '11:00', '13:30', '16:00'];
      var termine = [], fahrten = [], id = 9000, n = 0;
      for (var t = 0; t <= 6; t++) b.forEach(function (be, bi) {
        var anzahl = (t + bi) % 3 + 1, vorher = null;
        for (var k = 0; k < anzahl; k++) {
          var nm = namen[(n++) % namen.length], o = orte[(t + bi + k * 2) % orte.length];
          var e = { id: ++id, datum: tag(t), zeit: zeiten[k], dauer: 90, berater: be, art: k === 0 && t % 2 ? 'Telefonat' : 'Ersttermin', status: (t === 2 && k === 1) ? 'abgesagt' : 'geplant',
                    absagegrund: (t === 2 && k === 1) ? 'Kunde verhindert' : '', vorname: nm[0], nachname: nm[1], telefon: '0721 ' + (400000 + id), mobil: '0170 ' + (1000000 + id),
                    strasse: 'Musterstraße ' + (k + 3), plz: o[0], ort: o[1], lead: 'L-' + id,
                    uebertragen_am: t <= 1 && (t === 0 || k !== 1) ? new Date(Date.now() - (3 - k) * 3600000).toISOString() : null };
          termine.push(e);
          if (vorher && e.status !== 'abgesagt') fahrten.push({ schluessel: vorher.id + '-' + e.id, berater: be, datum: e.datum, von_zeit: vorher.zeit, bis_zeit: e.zeit,
            von_ort: vorher.plz + ' ' + vorher.ort, bis_ort: e.plz + ' ' + e.ort, minuten: vorher.ort === e.ort ? 0 : 18 + ((t + bi + k) * 9) % 40 });
          if (e.status !== 'abgesagt') vorher = e;
        }
      });
      return { termine: termine, fahrten: fahrten };
    }

    function laden() {
      if (speicher) return speicher;
      try { speicher = JSON.parse(localStorage.getItem(SCHLUESSEL)); } catch (e) { speicher = null; }
      if (!speicher || !speicher.konten || speicher.version !== 7) { speicher = beispielDaten(); speicher.version = 7; sichern(); }
      return speicher;
    }
    function sichern() {
      try { localStorage.setItem(SCHLUESSEL, JSON.stringify(speicher)); } catch (e) { /* privater Modus */ }
    }
    function ich() {
      var s = laden();
      return s.konten.filter(function (k) { return k.id === s.sitzung; })[0] || null;
    }
    function ohnePasswort(k) { if (!k) return null; var p = kopie(k); delete p.passwort; return p; }
    function darf(k, recht) { return !!k && (k.rolle === 'admin' || (k.status === 'aktiv' && (k.rechte || []).indexOf(recht) !== -1)); }
    function mussAdmin() { var k = ich(); if (!k || k.rolle !== 'admin') throw Fehler('Keine Berechtigung.'); }
    function name(k) { return (k.vorname + ' ' + k.nachname).trim(); }
    function melden(art, nutzerId, inhaltId, text) {
      var s = laden();
      s.meldungen.unshift({ id: Date.now(), art: art, nutzer_id: nutzerId, inhalt_id: inhaltId,
                            text: text, gelesen: false, erstellt_am: jetzt() });
    }

    return {
      modus: 'demo',
      start: async function () { laden(); return null; },
      profil: async function () { return ohnePasswort(ich()); },

      anmelden: async function (email, passwort) {
        await warte();
        var s = laden();
        var k = s.konten.filter(function (x) { return x.email.toLowerCase() === String(email).toLowerCase(); })[0];
        if (!k || k.passwort !== passwort) throw Fehler('E-Mail-Adresse oder Passwort stimmt nicht.');
        s.sitzung = k.id; sichern();
      },

      registrieren: async function (a) {
        await warte();
        var s = laden();
        if (s.konten.some(function (x) { return x.email.toLowerCase() === a.email.toLowerCase(); })) {
          throw Fehler('Mit dieser E-Mail-Adresse gibt es bereits ein Konto. Bitte melde dich an.');
        }
        var k = { id: uuid(), email: a.email, passwort: a.passwort, vorname: a.vorname, nachname: a.nachname,
                  telefon: a.telefon, region: a.region, rolle: 'partner', status: 'wartend',
                  erstellt_am: jetzt(), letzte_aktivitaet: null };
        s.konten.push(k);
        melden('registrierung', k.id, null, name(k) + ' hat sich registriert und wartet auf Freischaltung.');
        s.sitzung = k.id; sichern();
        return { bestaetigen: false };
      },

      abmelden: async function () { var s = laden(); s.sitzung = null; sichern(); },
      passwortVergessen: async function () { await warte(); },
      neuesPasswort: async function (pw) { var k = ich(); if (k) { k.passwort = pw; sichern(); } },

      profilSpeichern: async function (id, felder) {
        var k = laden().konten.filter(function (x) { return x.id === id; })[0];
        ['vorname', 'nachname', 'telefon', 'region'].forEach(function (f) { if (f in felder) k[f] = felder[f]; });
        sichern(); return [ohnePasswort(k)];
      },

      lektionen: async function () {
        var k = ich();
        return kopie(laden().lektionen.filter(function (l) { return l.veroeffentlicht || (k && k.rolle === 'admin'); }))
          .sort(function (a, b) { return a.stufe.localeCompare(b.stufe) || a.reihenfolge - b.reihenfolge; });
      },
      beitraege: async function () {
        var k = ich();
        return kopie(laden().beitraege.filter(function (b) { return b.veroeffentlicht || (k && k.rolle === 'admin'); }))
          .sort(function (a, b) { return b.erstellt_am.localeCompare(a.erstellt_am); });
      },

      fortschritt: async function (nutzerId) {
        var k = ich(); var s = laden();
        return kopie(s.fortschritt.filter(function (f) {
          if (nutzerId) return f.nutzer_id === nutzerId;
          return k.rolle === 'admin' || f.nutzer_id === k.id;
        }));
      },

      fortschrittMelden: async function (nutzerId, inhaltId, art, prozent, sekunden) {
        var s = laden(); var k = ich();
        if (!k || k.id !== nutzerId || k.status !== 'aktiv') throw Fehler('Keine Berechtigung.');
        var f = s.fortschritt.filter(function (x) { return x.nutzer_id === nutzerId && x.inhalt_id === inhaltId; })[0];
        var vorher = f && f.abgeschlossen_am;
        if (!f) {
          f = { nutzer_id: nutzerId, inhalt_id: inhaltId, art: art, prozent: 0, sekunden: 0,
                begonnen_am: jetzt(), abgeschlossen_am: null };
          s.fortschritt.push(f);
        }
        f.prozent = Math.max(f.prozent, Math.min(100, Math.round(prozent)));
        f.sekunden = Math.max(f.sekunden, Math.round(sekunden || 0));
        if (f.prozent >= 100 && !f.abgeschlossen_am) f.abgeschlossen_am = jetzt();
        f.aktualisiert_am = jetzt();
        k.letzte_aktivitaet = jetzt();

        if (f.abgeschlossen_am && !vorher) {
          var quelle = art === 'lektion' ? s.lektionen : s.beitraege;
          var inhalt = quelle.filter(function (x) { return x.id === inhaltId; })[0] || { titel: 'ein Video' };
          melden('abgeschlossen', k.id, inhaltId, name(k) + ' hat „' + inhalt.titel + '“ abgeschlossen.');
          if (art === 'lektion') {
            var stufe = s.lektionen.filter(function (l) { return l.stufe === inhalt.stufe && l.veroeffentlicht; });
            var fertig = stufe.every(function (l) {
              return s.fortschritt.some(function (x) { return x.nutzer_id === k.id && x.inhalt_id === l.id && x.abgeschlossen_am; });
            });
            if (stufe.length && fertig) {
              var n = { starter: 'Starter', fortgeschritten: 'Fortgeschritten', profi: 'Profi' }[inhalt.stufe];
              melden('stufe', k.id, null, name(k) + ' hat die Stufe ' + n + ' vollständig abgeschlossen.');
            }
          }
        }
        sichern();
        return [kopie(f)];
      },

      zusagen: async function () {
        var k = ich();
        return kopie(laden().zusagen.filter(function (z) { return k.rolle === 'admin' || z.nutzer_id === k.id; }));
      },
      zusageSetzen: async function (nutzerId, beitragId, an) {
        var s = laden();
        s.zusagen = s.zusagen.filter(function (z) { return !(z.nutzer_id === nutzerId && z.beitrag_id === beitragId); });
        if (an) s.zusagen.push({ nutzer_id: nutzerId, beitrag_id: beitragId, erstellt_am: jetzt() });
        sichern();
      },

      teamProfile: async function () {
        var k = ich(); if (!darf(k, 'team') && !darf(k, 'routen')) return [];
        return laden().konten.map(function (x) { return { id: x.id, vorname: x.vorname, nachname: x.nachname, region: x.region || '', rolle: x.rolle, status: x.status, crm_name: x.crm_name || '' }; });
      },
      rechteSpeichern: async function (id, rechte) {
        mussAdmin(); var k = laden().konten.filter(function (x) { return x.id === id; })[0];
        k.rechte = rechte; sichern(); return [ohnePasswort(k)];
      },
      alleProfile: async function () {
        mussAdmin();
        return laden().konten.map(ohnePasswort)
          .sort(function (a, b) { return b.erstellt_am.localeCompare(a.erstellt_am); });
      },
      meldungen: async function () { mussAdmin(); return kopie(laden().meldungen.filter(function (m) { return m.art !== 'lead'; })); },
      leadMeldungen: async function (seit) {
        mussAdmin(); return kopie(laden().meldungen.filter(function (m) { return m.art === 'lead' && m.erstellt_am > seit; }).reverse());
      },
      pushAboSpeichern: async function () { return null; },
      erfolge: async function () {
        var k = ich(), s = laden(); s.erfolge = s.erfolge || [];
        return kopie(s.erfolge.filter(function (e) { return k.rolle === 'admin' || e.nutzer_id === k.id; }).reverse());
      },
      erfolgGesehen: async function (id) {
        var k = ich(); (laden().erfolge || []).forEach(function (e) { if (e.id === id && e.nutzer_id === k.id && !e.gesehen_am) e.gesehen_am = jetzt(); }); sichern();
      },
      /* Nur Demo: Erfolg für den angemeldeten Partner simulieren */
      demoErfolg: async function () {
        var k = ich(), s = laden(); s.erfolge = s.erfolge || [];
        var n = 25 + Math.floor(Math.random() * 12), b = Math.round(n * 70 * 1.19 * 100) / 100;
        s.erfolge.push({ id: Date.now(), nutzer_id: k.id, woche: '', stufe: b >= 2500 ? 2500 : 2000, betrag: b, leads: n, erstellt_am: jetzt(), gesehen_am: null }); sichern();
      },
      pushAboLoeschen: async function () { return null; },
      /* Nur Demo: einen Lead simulieren */
      demoLead: async function () {
        var s = laden(), p = s.konten.filter(function (k) { return k.rolle === 'partner' && k.status === 'aktiv'; });
        var k = p[Math.floor(Math.random() * p.length)] || { vorname: 'Tom', nachname: 'Probe' };
        s.meldungen.unshift({ id: Date.now(), art: 'lead', nutzer_id: k.id || null, inhalt_id: null, gelesen: true, erstellt_am: jetzt(),
          text: 'Glückwunsch! ' + name(k) + ' hat noch einen Lead geschrieben – heute schon ' + (2 + Math.floor(Math.random() * 7)) + '.' });
        sichern();
      },
      meldungenGelesen: async function () {
        mussAdmin(); laden().meldungen.forEach(function (m) { m.gelesen = true; }); sichern();
      },
      meldungGelesen: async function (id) {
        mussAdmin(); laden().meldungen.forEach(function (m) { if (String(m.id) === String(id)) m.gelesen = true; }); sichern();
      },
      profilStatus: async function (id, status) {
        mussAdmin();
        var k = laden().konten.filter(function (x) { return x.id === id; })[0];
        k.status = status; sichern(); return [ohnePasswort(k)];
      },
      lektionSpeichern: async function (l) {
        mussAdmin(); var s = laden();
        if (l.id) {
          var alt = s.lektionen.filter(function (x) { return x.id === l.id; })[0];
          Object.assign(alt, l);
          sichern(); return [kopie(alt)];
        }
        var neu = Object.assign({ id: uuid(), erstellt_am: jetzt() }, l);
        s.lektionen.push(neu); sichern(); return [kopie(neu)];
      },
      lektionLoeschen: async function (id) {
        mussAdmin(); var s = laden();
        s.lektionen = s.lektionen.filter(function (x) { return x.id !== id; });
        s.fortschritt = s.fortschritt.filter(function (x) { return x.inhalt_id !== id; });
        sichern();
      },
      beitragSpeichern: async function (b) {
        mussAdmin(); var s = laden();
        if (b.id) {
          var alt = s.beitraege.filter(function (x) { return x.id === b.id; })[0];
          Object.assign(alt, b);
          sichern(); return [kopie(alt)];
        }
        var neu = Object.assign({ id: uuid(), erstellt_am: jetzt() }, b);
        s.beitraege.push(neu); sichern(); return [kopie(neu)];
      },
      beitragLoeschen: async function (id) {
        mussAdmin(); var s = laden();
        s.beitraege = s.beitraege.filter(function (x) { return x.id !== id; });
        s.zusagen = s.zusagen.filter(function (x) { return x.beitrag_id !== id; });
        sichern();
      },

      /* ---- Leistung ---- */
      berichte: async function (nutzerId) {
        var k = ich();
        return kopie(laden().berichte.filter(function (b) {
          if (nutzerId) return b.nutzer_id === nutzerId && (k.rolle === 'admin' || k.id === nutzerId);
          return k.rolle === 'admin' || b.nutzer_id === k.id;
        })).sort(function (a, b) { return b.datum.localeCompare(a.datum); });
      },
      berichtSpeichern: async function (b) {
        var k = ich(), s = laden();
        if (!k || (k.rolle !== 'admin' && (k.id !== b.nutzer_id || k.status !== 'aktiv'))) throw Fehler('Keine Berechtigung.');
        var alt = s.berichte.filter(function (x) { return x.nutzer_id === b.nutzer_id && x.datum === b.datum; })[0];
        if (k.rolle !== 'admin') b = Object.assign({}, b, { stornos: alt ? (alt.stornos || 0) : 0 });
        if (alt) Object.assign(alt, b, { aktualisiert_am: jetzt() });
        else { alt = Object.assign({ notiz: '', stornos: 0 }, b, { aktualisiert_am: jetzt() }); s.berichte.push(alt); }
        sichern(); return [kopie(alt)];
      },
      bewertungen: async function () {
        var k = ich();
        return kopie(laden().bewertungen.filter(function (b) { return k.rolle === 'admin' || b.nutzer_id === k.id; }));
      },
      bewertungSpeichern: async function (b) {
        mussAdmin(); var s = laden();
        var alt = s.bewertungen.filter(function (x) { return x.nutzer_id === b.nutzer_id; })[0];
        if (alt) Object.assign(alt, b, { aktualisiert_am: jetzt() });
        else { alt = Object.assign({}, b, { aktualisiert_am: jetzt() }); s.bewertungen.push(alt); }
        sichern(); return [kopie(alt)];
      },

      /* ---- Mitteilungen ---- */
      mitteilungen: async function () {
        var k = ich();
        return kopie(laden().mitteilungen.filter(function (m) {
          return k.rolle === 'admin' || (k.status === 'aktiv' && (m.an_alle || m.empfaenger.indexOf(k.id) !== -1));
        })).sort(function (a, b) { return b.erstellt_am.localeCompare(a.erstellt_am); });
      },
      mitteilungSenden: async function (m) {
        mussAdmin(); var neu = Object.assign({ id: uuid(), erstellt_am: jetzt() }, m);
        laden().mitteilungen.push(neu); sichern(); return [kopie(neu)];
      },
      mitteilungLoeschen: async function (id) {
        mussAdmin(); var s = laden();
        s.mitteilungen = s.mitteilungen.filter(function (x) { return x.id !== id; });
        s.gelesen = s.gelesen.filter(function (x) { return x.mitteilung_id !== id; });
        sichern();
      },
      gelesen: async function () {
        var k = ich();
        return kopie(laden().gelesen.filter(function (g) { return k.rolle === 'admin' || g.nutzer_id === k.id; }));
      },
      gelesenSetzen: async function (nutzerId, mitteilungId, antwort) {
        var s = laden(), k = ich();
        if (!k || k.id !== nutzerId) throw Fehler('Keine Berechtigung.');
        s.gelesen = s.gelesen.filter(function (g) { return !(g.nutzer_id === nutzerId && g.mitteilung_id === mitteilungId); });
        var g = { mitteilung_id: mitteilungId, nutzer_id: nutzerId, gelesen_am: jetzt(), antwort: antwort || '' };
        s.gelesen.push(g);
        if (antwort) {
          var m = s.mitteilungen.filter(function (x) { return x.id === mitteilungId; })[0];
          melden('antwort', k.id, mitteilungId, name(k) + ' hat auf „' + (m ? m.titel : 'eine Mitteilung') + '“ geantwortet: ' + antwort.slice(0, 300));
        }
        sichern(); return [kopie(g)];
      },

      /* ---- CRM-Abgleich (Demo mit Beispielwerten) ---- */
      crmZahlen: async function () {
        var k = ich();
        return kopie(laden().crmZahlen.filter(function (z) { return darf(k, 'team') || z.nutzer_id === k.id; }));
      },
      crmAbgleiche: async function () { mussAdmin(); return kopie(laden().crmAbgleiche); },
      tueren: async function () {
        var k = ich();
        return kopie(laden().tueren.filter(function (z) { return darf(k, 'team') || z.nutzer_id === k.id; }));
      },
      einstellung: async function (schluessel) { return kopie(laden().einstellungen[schluessel] || null); },
      einstellungSpeichern: async function (schluessel, wert) { mussAdmin(); laden().einstellungen[schluessel] = wert; sichern(); },
      crmNameSpeichern: async function (id, crmName) {
        mussAdmin(); var k = laden().konten.filter(function (x) { return x.id === id; })[0];
        k.crm_name = crmName; sichern(); return [ohnePasswort(k)];
      },
      terminStatus: async function () { mussAdmin(); return kopie(laden().terminStatus || []); },
      terminStatusSetzen: async function (id, felder) {
        mussAdmin(); var s = laden(); s.terminStatus = s.terminStatus || [];
        var alt = s.terminStatus.filter(function (x) { return x.termin_id === id; })[0];
        if (alt) Object.assign(alt, felder); else s.terminStatus.push(Object.assign({ termin_id: id, angerufen: false, uebertragen: false }, felder));
        sichern(); return [kopie(alt || s.terminStatus[s.terminStatus.length - 1])];
      },
      terminFahrten: async function () { mussAdmin(); return kopie(demoTermine().fahrten); },
      routenPunkte: async function (von, bis) {
        var k = ich(), s = laden();
        /* Beispielroute: ein Vormittag und ein Nachmittag in Pfinztal-Söllingen */
        var tag = von.slice(0, 10), punkte = [], st = ['niemand_erreicht', 'niemand_erreicht', 'kein_interesse', 'besucht', 'nicht_erneut', 'niemand_erreicht', 'termin', 'qualifiziert'];
        var leute = s.konten.filter(function (x) { return x.rolle === 'partner' && x.status === 'aktiv'; }).slice(0, 3);
        leute.forEach(function (p, pi) {
          var lat = 48.995 + pi * 0.012, lng = 8.52 + pi * 0.02, t = new Date(tag + 'T09:30:00').getTime() + pi * 20 * 60000;
          for (var i = 0; i < 90; i++) {
            if (i === 45) t += 70 * 60000;                     // Mittagspause
            lat += Math.sin(i / 7 + pi) * 0.00045; lng += 0.00032 + Math.cos(i / 5) * 0.00018;
            t += (2 + (i * 7 + pi * 3) % 5) * 60000;
            punkte.push({ id: pi * 1000 + i, nutzer_id: p.id, crm_name: p.vorname + ' ' + p.nachname, zeit: new Date(t).toISOString(), lat: lat, lng: lng, status: st[(i * 3 + pi) % st.length] });
          }
        });
        return punkte.filter(function (x) { return darf(k, 'routen') || x.nutzer_id === k.id; });
      },
      jarvisBriefings: async function () {
        mussAdmin();
        var h = new Date(), m = new Date(h.getTime() + 86400000);
        var tag = function (d) { return d.toISOString().slice(0, 10); };
        return [{ id: 1, art: 'morgen', erstellt_am: new Date(h.getTime() - 3 * 3600000).toISOString(),
          text: 'Heute zwei wichtige Mails: Energieplus schickt die Abrechnung für November, und ein Bewerber fragt nach einem Probetag. Dazu acht Werbemails.',
          daten: { termine: [
            { tag: tag(h), von: '10:00', bis: '11:00', titel: 'Steuerberater', ort: 'Karlsruhe' },
            { tag: tag(m), von: '09:30', bis: '10:00', titel: 'Teambesprechung', ort: 'Büro' },
            { tag: tag(m), von: '14:00', bis: '15:00', titel: 'Gespräch Energieplus', ort: 'Google Meet' }],
            mails: { wichtig: [{ von: 'Indeed (Bewerbung von Max Beispiel)', betreff: 'Neue Bewerbung: Vertriebsmitarbeiter (m/w/d)', worum: 'Max Beispiel bewirbt sich als Vertriebler.', todo: 'antworten', antwort_an: 'max-beispiel@indeedemail.com', thread_id: 'demo123', inhalt: 'Max, 24, aus Karlsruhe, verfügbar ab Januar.' }, { von: 'Energieplus', betreff: 'Abrechnung November', worum: 'Die Provisionsabrechnung für November liegt bei.', todo: 'prüfen' },
              { von: 'Bewerber', betreff: 'Probetag', worum: 'Fragt nach einem Probetag nächste Woche.', todo: 'antworten' }], info: [{ von: 'Indeed', betreff: 'Rechnung' }], werbung: 8 } } }];
      },
      socialPosts: async function () {
        mussAdmin();
        var t = function (n, h) { var d = new Date(Date.now() - n * 86400000); d.setHours(h, 0, 0, 0); return d.toISOString(); };
        var j = new Date().toISOString();
        return [
          { plattform: 'tiktok', post_id: 't3', veroeffentlicht_am: t(0, 9), typ: 'VIDEO', text: 'Warum Strom 2027 teurer wird', aufrufe: 1840, likes: 96, kommentare: 12, shares: 9, dauer_s: 31, schnitt_s: 9.4, voll_rate: 18, neue_follower: 14, aktualisiert_am: j },
          { plattform: 'instagram', post_id: 'i2', veroeffentlicht_am: t(1, 18), typ: 'VIDEO', text: 'Ein Tag im Vertrieb', aufrufe: 2310, reichweite: 1900, likes: 140, kommentare: 8, shares: 22, gespeichert: 15, dauer_s: 28, schnitt_s: 7.1, skip_rate: 41, aktualisiert_am: j },
          { plattform: 'tiktok', post_id: 't2', veroeffentlicht_am: t(2, 17), typ: 'VIDEO', text: 'So viel verdient ein Berater', aufrufe: 5120, likes: 310, kommentare: 44, shares: 27, dauer_s: 24, schnitt_s: 11.2, voll_rate: 29, neue_follower: 51, aktualisiert_am: j },
          { plattform: 'instagram', post_id: 'i1', veroeffentlicht_am: t(4, 12), typ: 'VIDEO', text: 'Photovoltaik in 30 Sekunden', aufrufe: 980, reichweite: 850, likes: 51, kommentare: 3, shares: 4, gespeichert: 6, dauer_s: 33, schnitt_s: 5.2, skip_rate: 55, aktualisiert_am: j }];
      },
      crmAufrufen: async function (modus, extra) {
        mussAdmin(); await new Promise(function (r) { setTimeout(r, 600); });
        var s = laden();
        if (modus === 'jarvis' || modus === 'stimme') return { ok: true, antwort: null, grund: 'demo' };
        if (modus === 'termin_entwurf') { var mo = new Date(Date.now() + 86400000); return { ok: true, entwurf: { titel: 'Zahnarzt', datum: mo.getFullYear() + '-' + String(mo.getMonth() + 1).padStart(2, '0') + '-' + String(mo.getDate()).padStart(2, '0'), start: '14:00', ende: '15:00', bis: '', ort: '', notiz: '', hinweis: '' } }; }
        if (modus === 'mail_entwurf') return { ok: true, entwurf: { an_name: 'Max Muster', an_email: '', betreff: 'Termin morgen', text: 'Hallo Max,\n\nbitte sei morgen pünktlich um 10 Uhr da.\n\nViele Grüße\nSami', hinweis: '' } };
        if (modus === 'uebertragen_ausfuehren') return { ok: true, modus: modus, tag: '', uebertragen: 1, schon: 1, fehler: 0, ergebnisse: [{ zeit: '13:30', berater: 'Nico Sandhaas', ergebnis: 'ok' }] };
        if (modus === 'uebertragen') return { ok: true, tag: '', termine: [{ zeit: '10:00', berater: 'Biagio Tarantini', uebertragen_am: jetzt() }, { zeit: '13:30', berater: 'Nico Sandhaas', uebertragen_am: null }] };
        if (modus === 'berater_wechseln') {
          ((extra || {}).termin_ids || []).forEach(function (id) { demoWechsel[id] = extra.berater; });
          return { ok: true, modus: modus, berater: extra.berater, geaendert: ((extra || {}).termin_ids || []).length, fehler: 0, ergebnisse: [] };
        }
        if (modus === 'callcenter') return { ok: true, berater: ['Biagio Tarantini', 'Stefan Pezzarossa', 'Marvin Wichmann', 'Nico Sandhaas'],
          termine: demoTermine().termine.map(function (t) { if (demoWechsel[t.id]) t.berater = demoWechsel[t.id]; return t; }) };
        if (modus === 'gebiete_karte') {
          /* Beispiel: ein paar bestehende CRM-Gebiete (nur Namen, ohne Umriss) und die Partner als CRM-Mitarbeiter */
          var nutzer = s.konten.filter(function (x) { return x.rolle === 'partner'; }).map(function (x, i) { return { id: 100 + i, name: x.vorname + ' ' + x.nachname }; });
          return { ok: true, modus: 'gebiete_karte', nutzer: nutzer, gebiete: ['Malsch 0.1', 'Malsch 0.2', 'Malsch 0.3', 'Kuppenheim 0.1', 'Kuppenheim 0.2', 'Bietigheim 0.1']
            .concat(s.demoGebiete || []).map(function (n, i) { return { id: i + 1, name: n, status: 'aktiv', polygon: [], nutzer: [] }; })
            .filter(function (g) { return (s.demoGebieteGeloescht || []).indexOf(String(g.id)) === -1; }) };
        }
        if (modus === 'gebiete_loeschen') {
          var weg = (extra && extra.ids) || [];
          s.demoGebieteGeloescht = (s.demoGebieteGeloescht || []).concat(weg.map(String)); sichern();
          return { ok: true, modus: 'gebiete_loeschen', geloescht: weg.length, offen: 0, fehler: [] };
        }
        if (modus === 'gebiete_freigeben') {
          var plan = s.einstellungen.gebietsplan, tag = plan && (plan.tage || []).filter(function (t) { return t.tag === (extra && extra.tag); })[0];
          if (!tag) return { ok: false, meldung: 'Diesen Tag gibt es im Plan nicht.' };
          if (tag.status === 'freigegeben') return { ok: false, meldung: 'Dieser Tag ist schon freigegeben.' };
          if (extra.ueberspringen) { tag.status = 'uebersprungen'; sichern(); return { ok: true, tag: tag.tag, status: tag.status, angelegt: 0, ergebnis: [] }; }
          s.demoGebiete = (s.demoGebiete || []).concat(tag.gebiete.map(function (g) { return g.name; }));
          tag.status = 'freigegeben'; tag.freigegeben_am = new Date().toISOString(); sichern();
          return { ok: true, modus: 'gebiete_freigeben', tag: tag.tag, status: tag.status, angelegt: tag.gebiete.length, push: tag.gebiete.length,
            ergebnis: tag.gebiete.map(function (g, i) { return { name: g.name, ok: true, id: 2000 + i }; }) };
        }
        if (modus === 'gebiete_anlegen') {
          var liste = (extra && extra.gebiete) || [];
          s.demoGebiete = (s.demoGebiete || []).concat(liste.map(function (g) { return g.name; })); sichern();
          return { ok: true, modus: 'gebiete_anlegen', angelegt: liste.length, ergebnis: liste.map(function (g, i) { return { name: g.name, ok: true, id: 1000 + i }; }) };
        }
        if (modus === 'pruefen') {
          return { ok: true, modus: 'pruefen', anzahl: 1402, datumErkannt: 1402,
            felder: ['agency_name', 'assigned_to_name', 'billed_at', 'call_status', 'erstellt', 'erstellt_von_name', 'id', 'lead_type', 'projekt', 'pv_status', 'status', 'wp_status'],
            werte: { status: { 'Nicht qualifiziert': 565, 'Qualifiziert': 435, 'Neu': 280, 'In Bearbeitung': 4 }, pv_status: { 'Qualifiziert': 435, 'Kein Interesse mehr': 369, 'Offen': 285, 'Telefonnummer ungültig': 39 },
                     wp_status: {}, call_status: { 'Erreicht': 980, 'Nicht erreicht': 422 }, lead_type: { 'pv': 1210, 'pv_wp': 192 } },
            ersteller: { 'Lena Beispiel': 520, 'Tom Probe': 401, 'Max Muster': 318, 'Jana Muster': 149, 'Kai T.': 14 } };
        }
        s.crmAbgleiche.unshift({ id: Date.now(), zeit: jetzt(), ok: true, leads: 1402, zugeordnet: 1388, nicht_zugeordnet: { 'Kai T.': 14 }, meldung: '' });
        sichern();
        return { ok: true, modus: 'abgleich', leads: 1402, zugeordnet: 1388, nicht_zugeordnet: { 'Kai T.': 14 } };
      },

      /* Videos im Demo-Modus: im IndexedDB-Speicher dieses Browsers */
      videoHochladen: async function (datei, beiFortschritt) {
        mussAdmin();
        var pfad = videoPfad(datei);
        for (var i = 1; i <= 10; i++) { await new Promise(function (r) { setTimeout(r, 70); }); if (beiFortschritt) beiFortschritt(i / 10); }
        await videoDb('readwrite', function (st) { st.put(datei, pfad); });
        return pfad;
      },
      videoAdresse: async function (pfad) {
        var blob = await videoDb('readonly', function (st) { return st.get(pfad); });
        if (!blob) throw Fehler('Das Video ist in diesem Browser nicht mehr vorhanden.');
        return URL.createObjectURL(blob);
      },
      videoLoeschen: function (pfad) {
        return videoDb('readwrite', function (st) { st.delete(pfad); }).catch(function () {});
      },

      /* Bewerber im Demo-Modus: zwei Beispiele, ab dem ersten Aufruf im Browser gespeichert */
      bewerber: async function () {
        mussAdmin(); var s = laden();
        if (!s.bewerber) {
          s.bewerber = [
            { id: uuid(), position: 'Vertriebsmitarbeiter', erfahrung: 'Nein', fuehrerschein: 'Ja', bundesland: 'Baden-Württemberg',
              vorname: 'Lena', nachname: 'Beispiel', telefon: '0151 23456789', email: 'lena@beispiel.de', einwilligung: true,
              status: 'neu', notiz: '', erstellt_am: vor(0, 2) },
            { id: uuid(), position: 'Teamleiter', erfahrung: 'Ja', fuehrerschein: 'Ja', bundesland: 'Bayern',
              vorname: 'Jonas', nachname: 'Muster', telefon: '0172 9876543', email: 'jonas@beispiel.de', einwilligung: true,
              status: 'kontaktiert', notiz: 'Rückruf Montag', erstellt_am: vor(2) }
          ];
          sichern();
        }
        return kopie(s.bewerber).sort(function (a, b) { return b.erstellt_am.localeCompare(a.erstellt_am); });
      },
      bewerberAendern: async function (id, felder) {
        mussAdmin(); var s = laden();
        var b = (s.bewerber || []).filter(function (x) { return x.id === id; })[0];
        if (b) { Object.assign(b, felder); sichern(); }
        return b ? [kopie(b)] : [];
      },
      bewerberLoeschen: async function (id) {
        mussAdmin(); var s = laden();
        (s.bewerber || []).forEach(function (x) { if (x.id === id) x.geloescht_am = new Date().toISOString(); }); sichern();
      },
      bewerberWiederherstellen: async function (id) {
        mussAdmin(); var s = laden();
        (s.bewerber || []).forEach(function (x) { if (x.id === id) x.geloescht_am = null; }); sichern();
      },
      bewerberEndgueltig: async function (id) {
        mussAdmin(); var s = laden();
        s.bewerber = (s.bewerber || []).filter(function (x) { return x.id !== id || !x.geloescht_am; }); sichern();
      },

      /* Abrechnungen im Demo-Modus: Dateien im IndexedDB-Speicher dieses Browsers */
      abrechnungen: async function () {
        var k = ich(), s = laden(); s.abrechnungen = s.abrechnungen || [];
        return kopie(s.abrechnungen.filter(function (a) { return k.rolle === 'admin' || (k.status === 'aktiv' && a.nutzer_id === k.id); }))
          .sort(function (a, b) { return b.erstellt_am.localeCompare(a.erstellt_am); });
      },
      abrechnungHochladen: async function (nutzerId, datei, felder) {
        mussAdmin(); var s = laden(); s.abrechnungen = s.abrechnungen || [];
        var pfad = 'abrechnung/' + nutzerId + '/' + uuid().slice(0, 6) + '-' + dateiName(datei);
        await videoDb('readwrite', function (st) { st.put(datei, pfad); });
        var neu = Object.assign({ id: uuid(), nutzer_id: nutzerId, zeitraum: '', titel: '', betrag: null, notiz: '', datei_pfad: pfad,
          datei_name: datei.name || dateiName(datei), groesse: datei.size || null, erstellt_am: jetzt(), gesehen_am: null }, felder);
        s.abrechnungen.push(neu); sichern(); return [kopie(neu)];
      },
      abrechnungAdresse: async function (a) {
        var blob = await videoDb('readonly', function (st) { return st.get(a.datei_pfad); });
        if (!blob) throw Fehler('Die Datei ist in diesem Browser nicht mehr vorhanden (Demo).');
        return URL.createObjectURL(blob);
      },
      abrechnungGesehen: async function (id) {
        var k = ich(), s = laden();
        (s.abrechnungen || []).forEach(function (a) {
          if (a.id === id && a.nutzer_id === k.id && !a.gesehen_am) { a.gesehen_am = jetzt(); melden('abrechnung', k.id, null, name(k) + ' hat die Provisionsabrechnung ' + (a.titel || a.zeitraum || a.datei_name) + ' geöffnet.'); }
        });
        sichern();
      },
      abrechnungLoeschen: async function (a) {
        mussAdmin(); var s = laden();
        s.abrechnungen = (s.abrechnungen || []).filter(function (x) { return x.id !== a.id; }); sichern();
        videoDb('readwrite', function (st) { st.delete(a.datei_pfad); }).catch(function () {});
      },

      /* Nur im Demo-Modus: alles auf die Beispieldaten zuruecksetzen */
      version: 2,
      zuruecksetzen: function () { speicher = beispielDaten(); speicher.version = 7; sichern(); }
    };
  }

  window.AkademieDaten = LIVE ? liveDaten() : demoDaten();
})();
