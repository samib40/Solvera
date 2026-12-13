# Solvera Sales – Website

Statische Website für Solvera Sales (Inhaber Sami Bssiss), Teams deutschlandweit.
Kein Build-Schritt, kein Framework, kein Server, keine externen Requests.
Läuft unverändert auf GitHub Pages.

---

## ⚠️ Vor dem Livegang erledigen

| # | Was | Wo |
|---|-----|-----|
| 1 | Rechtsform ist ein **Einzelunternehmen** (Inhaber Sami Bssiss). Ändert sich das, Impressum und Datenschutzerklärung (Abschnitt 1) anpassen | `impressum.html`, `datenschutz.html` |
| 2 | **USt-IdNr.** eintragen, sobald erteilt | `impressum.html` |
| 4 | Nicht genutzte **Analyse-Dienste** aus Abschnitt 5 streichen | `datenschutz.html` |
| 5 | Tracking-IDs eintragen – erst dann erscheint der Cookie-Banner | `assets/js/config.js` |
| 6 | Angaben zur Förderung prüfen und Datum aktualisieren | `photovoltaik.html`, `#foerderung` |
| 7 | Anzahl der Vertriebspartner aktuell halten (derzeit 38) | `index.html`, `ueber-uns.html`, `photovoltaik-firmen.html` |
| 8 | Partner-Logos erst nach schriftlicher Freigabe einsetzen | `photovoltaik.html`, `#partner` |
| 9 | `datePosted` / `validThrough` der Stellenanzeige aktualisieren | `bewerben.html`, JSON-LD im `<head>` |
| 10 | Optional: Formulardienst anbinden – siehe „Formulare" | `assets/js/config.js` |

**Erledigt:** Hosting (GitHub Pages) und Fachpartner Energie Plus stehen in der
Datenschutzerklärung, ein Datenschutzbeauftragter ist nicht erforderlich.

## Seitenstruktur

Schwerpunkt der Website ist die Gewinnung von Vertriebspartnern. Die Navigation
lautet **Start · Bewerben · Photovoltaikanlage · Firmenkunden · Über uns**;
„Bewerben" ist als helle Schaltfläche hervorgehoben. Alle Angaben zur Position
stehen gebündelt auf `bewerben.html` und sind dort über eine Sprungmarken-Leiste
erreichbar. Der Photovoltaik-Rechner sitzt am Ende der Photovoltaik-Seite.

Die Telefonnummer steht im Impressum und in der Datenschutzerklärung (dort
gesetzlich vorgeschrieben) und als Anruf-Knopf auf `bewerben.html` – oben neben
dem WhatsApp-Knopf und im Kasten „Rückfragen vorab?“.

| Datei | Inhalt | In der Navigation |
|-------|--------|-------------------|
| `index.html` | Start: Vergütung, Tätigkeit in vier Schritten, Standorte, Entwicklung | Start |
| `ueber-uns.html` | Unternehmensprofil, Geschäftsmodell, Team mit Fotos, Standorte | Über uns (letzter Punkt) |
| `photovoltaik.html` | Vorteile, staatliche Förderung, Umwelt und Wirtschaft, die sieben Qualitätskriterien, Partner, Photovoltaik-Rechner, Hinweis für Firmenkunden | Photovoltaikanlage |
| `bewerben.html` | Vergütung mit Rechner, Rahmenbedingungen, Entwicklungsmodell, Standorte kompakt, Ausbildung, Ablauf, Bewerbungsformular, zwölf häufige Fragen | Bewerben (hervorgehoben) |
| `photovoltaik-firmen.html` | Angebot für Photovoltaik-Fachbetriebe, Anfrageformular | Firmenkunden |
| `impressum.html` | Pflichtangaben nach § 5 DDG | Fußzeile |
| `datenschutz.html` | Datenschutzerklärung nach DSGVO | Fußzeile |
| `404.html` | Fehlerseite | – |
| `vorschau.html` | Alle Seiten in einer Datei, mit Ansichtswechsler – nicht hochladen | – |
| `Solvera-Sales-Website.html` | Alle Seiten in einer Datei, zum Weitergeben – nicht hochladen | – |

```
assets/
├── css/style.css          Design-System (Farben, Komponenten, Responsive)
├── js/config.js           ► ZENTRALE KONFIGURATION – hier alles einstellen
├── js/consent.js          Cookie-Banner, lädt Tracking erst nach Einwilligung
├── js/main.js             Header, Navigation, Scroll-Animationen, FAQ
├── js/forms.js            Validierung + Versand aller Formulare
├── js/calculator.js       Photovoltaik-Rechner (Startseite)
├── js/earnings.js         Provisions-Rechner (Karriereseite)
└── img/                   Logo (PNG, freigestellt), Favicons und vier Teamfotos

tools/
├── vorschau-bauen.py      Erzeugt vorschau.html aus den Einzeldateien
└── gebietsplanung/        Berechnet die Gebietsvorschläge (OSM + Marktstammdatenregister)
```

---

## Bewerbungen landen in der Akademie

Das Bewerbungsformular auf `bewerben.html` fragt in fünf Schritten ab (Position,
Vertriebserfahrung, Führerschein, Bundesland, Kontaktdaten) und schreibt die Bewerbung
direkt in die Supabase-Tabelle `bewerber`. Danach steht nur „Vielen Dank für deine
Bewerbung!“ da – kein E-Mail- oder WhatsApp-Versand. Admins (Inhaber) sehen alle Bewerbungen
in der Akademie unter **Bewerber** (`#/admin/bewerber`), können den Status setzen
(neu, kontaktiert, zum Gespräch eingeladen, eingestellt, abgesagt) und Einträge löschen.
Zu jeder neuen Bewerbung entsteht eine Meldung.

**Einrichtung:** `supabase/erweiterung-bewerber.sql` einmal im SQL Editor ausführen.
Die Website darf in der Tabelle nur anlegen, nicht lesen. Doppelt abgeschickte Bewerbungen
(gleiche E-Mail oder Telefonnummer innerhalb von 10 Minuten) werden abgefangen.
Solange die Tabelle fehlt oder Supabase nicht erreichbar ist, bekommt der Bewerber als
Notlösung den Versand per E-Mail angeboten, damit keine Bewerbung verloren geht.

## Solvera Akademie (Schulungsbereich für Vertriebspartner)

`akademie.html` ist ein geschützter Bereich, in dem neue Vertriebspartner ausgebildet
werden. Verlinkt ist er in der Fußzeile jeder Seite als „Partner-Login (Akademie)“;
er trägt `noindex` und steht in `robots.txt` auf `Disallow`.

**Für Partner:** Registrieren → Freischaltung abwarten → Lektionen in drei Stufen
(Starter, Fortgeschritten, Profi) abarbeiten. Die nächste Stufe öffnet sich erst, wenn
die vorige abgeschlossen ist. Unter „Neuigkeiten“ stehen Wochenschulungen, Ansagen und
Termine (z. B. Teams-Meetings) mit „Teilnehmen“, „Ich bin dabei“ und Kalender-Datei.

**Für den Admin** (zusätzliche Menüpunkte):

| Bereich | Inhalt |
|---------|--------|
| Partner | Neue Registrierungen freischalten oder ablehnen, Tabelle aller Partner mit Stufe, Fortschritt, gesehenen Wochenschulungen und letzter Aktivität, Suche, Filter, CSV-Export. Klick auf einen Partner zeigt jede Lektion mit Datum. |
| Inhalte | Lektionen, Wochenschulungen, Ansagen und Termine anlegen, ändern, als Entwurf speichern, anheften, löschen. Zeigt, wie viele Partner etwas gesehen bzw. zugesagt haben. |
| Meldungen | „X hat sich registriert“, „X hat ‚Lektion‘ abgeschlossen“, „X hat Stufe Starter abgeschlossen“. Zähler im Menü, Abfrage jede Minute, auf Wunsch Desktop-Hinweis. Per E-Mail: siehe Schritt 6. |

**Wie „angesehen“ gemessen wird:** Gezählt werden die Sekunden, die tatsächlich
abgespielt wurden – Vorspulen zählt nicht. Erledigt ist eine Lektion erst, wenn das
Video **komplett** gesehen wurde (`config.js`, `akademie.abschlussAbProzent: 100`).
Selbst abhaken können Partner nichts. Deshalb sind nur messbare Videos erlaubt:
hochgeladene Videos, YouTube, Vimeo und direkte `.mp4`-Links. Eine Lektion lässt sich
nur mit Video veröffentlichen; die zehn Startlektionen sind Entwürfe, bis ein Video
drin ist.

### Leistungs-Dashboard und Mitteilungen

**Dashboard** (Menüpunkt „Dashboard“, für jeden Partner) – **läuft ausschließlich mit
den Daten aus dem Horizon CRM** (siehe „CRM-Abgleich“):

* **Spielerkarte im FIFA-Stil** mit Gesamtwert (Durchschnitt) und vier Werten (1–99),
  alle aus dem CRM, Bronze unter 65, Silber 65–74, Gold ab 75, dazu ein Netzdiagramm.
  Ziele in `config.js` unter `akademie.ziele`; Ziel erreicht = 80:
  * **Disziplin (DIS):** Ø geklingelte Türen pro Arbeitstag (Gebietsplanung, 30 Tage),
    Ziel 300. Gezählt wird jede Nacht der Zuwachs je Gebiet und dem zugewiesenen
    Mitarbeiter zugerechnet; erneute Besuche ohne Statuswechsel zählen nicht.
  * **Leads (LEA):** Ø geschriebene Leads pro Arbeitstag (30 Tage), Ziel 9.
  * **Einwandbehandlung (EIN):** Leads (alle, auch Storno) je 100 Türen, letzte 30
    Tage, nur Tage mit Türdaten. Ziel 3 (= 9 Leads auf 300 Türen).
  * **Stornoquote (STO):** (Nicht qualifiziert + Neu) ÷ alle Leads (90 Tage). Bis 50 %
    gut, darüber mittelmäßig bis schlecht.

  **Stärken** = alle Werte ab 75, **Daran arbeiten** = alle darunter, jeweils mit der
  Zahl dahinter; dazu Notizen des Admins („Notizen bearbeiten“).
* **Kennzahlen** für heute, diese Woche, diesen Monat: Leads, qualifiziert,
  neu/in Bearbeitung, nicht qualifiziert, Stornoquote, Qualifizierungsquote, Anteil
  erreichter Kunden.
* **Diagramm** der Leads der letzten 14 Tage, **Absagegründe** (PV-Status) der
  letzten 90 Tage und eine Tabelle der letzten 30 Tage.

**Admin → Team:** Rangliste aller aktiven Partner (heute, Woche, Monat) nach Leads,
Qualifiziert, Stornoquote oder Gesamtwert. Klick führt zum Dashboard des Partners mit
„Bewertung bearbeiten“.

**Admin → Mitteilungen:** Art (Info, Schulung, Powerwoche, Anfrage), Titel, Text, an
alle oder ausgewählte Partner, optional „Antwort erbeten“. Bei den Partnern poppt die
Mitteilung als Fenster auf, sobald sie die Akademie geöffnet haben (geprüft jede
Minute und beim Zurückwechseln in den Browser), und muss bestätigt oder beantwortet
werden. Der Admin sieht, wer gelesen hat, und bekommt Antworten als Meldung.
Mitteilungen erscheinen nicht als Handy-Benachrichtigung, solange die Seite geschlossen
ist – dafür bräuchte es Web-Push mit einer installierten App auf dem Startbildschirm.

**Einrichtung:** `supabase/erweiterung-dashboard.sql` einmal im SQL Editor ausführen.
Bis dahin läuft die übrige Akademie normal weiter; Dashboard und Mitteilungen zeigen
einen Hinweis.

### CRM-Abgleich (Horizon CRM von Energie Plus)

Jede Stunde meldet sich die Edge Function `crm-abgleich` mit hinterlegten Zugangsdaten
im Horizon CRM an (`/api/login/`), liest die Leads der letzten 90 Tage
(`/api/leads/`) und zählt je Partner („Erstellt von“) und Tag die **Leads**, **Stornos** und die Verteilung
auf Status, PV-Status (Absagegründe) und Kunden-Status. Gespeichert werden nur diese Zahlen (Tabelle `crm_zahlen`), keine
Kundendaten. Das gesamte Dashboard rechnet nur mit diesen Zahlen. Als Storno zählen derzeit
„Nicht qualifiziert“ und „Neu“ (einstellbar unter Admin → CRM).

**Admin → CRM:** „CRM prüfen“ zeigt alle Status-Werte und Namen aus dem CRM (ohne
Kundendaten). Dort per Häkchen festlegen, welche Status als Storno zählen, und
CRM-Namen den Partnern zuordnen. „Jetzt abgleichen“ startet den Abgleich sofort.

Einrichtung:
1. `supabase/erweiterung-crm.sql` im SQL Editor ausführen.
2. Supabase → Edge Functions → *Deploy a new function* → *Via Editor*, Name
   `crm-abgleich`, Code aus `supabase/functions/crm-abgleich/index.ts`. In den
   Einstellungen der Funktion *Verify JWT* ausschalten.
3. Edge Functions → Secrets: `CRM_EMAIL`, `CRM_PASSWORT` (Horizon-Zugang),
   `ABGLEICH_GEHEIMNIS` (lange Zufallszeichenkette).
4. In der Akademie: Admin → CRM → „CRM prüfen“, Storno-Status wählen, Namen zuordnen,
   „Jetzt abgleichen“.
5. Für den nächtlichen Lauf `supabase/crm-zeitplan.sql` (Projekt-Kennung und Geheimnis
   eintragen) ausführen.

Ändert der CRM-Anbieter seine Anmeldung oder Liste, schlägt der Abgleich fehl; der
Fehler steht dann unter Admin → CRM. Das Passwort liegt nur als Secret bei Supabase,
nie auf der Website. Mit Energie Plus abstimmen, dass der automatische Abruf in
Ordnung ist.

### Callcenter (Admin)

Menüpunkt **Callcenter**, nur für Admins. Zeigt die Termine der Berater aus dem
Kalender des Horizon CRM (Standard: Biagio Tarantini, Stefan Pezzarossa, Marvin
Wichmann, Nico Sandhaas – änderbar unten auf der Seite):

* **Anrufliste** je Tag (Standard: morgen) mit Uhrzeit, Berater, Vor- und Nachname des
  Kunden, Telefon/Mobil (antippbar), Ort, Terminart und Status. Häkchen **Angerufen**
  (Tabelle `termin_status`). **An Verkauf übertragen** wird automatisch erkannt: aus dem
  Lead-Verlauf im CRM (`/api/leads/{id}/activity/`, Eintrag „Lead an das Verkaufs-CRM
  übertragen“) mit Uhrzeit.
* **Kalender** der nächsten 7 Tage je Berater mit Fahrzeit zwischen den Terminen.
* **Fahrzeit-Prüfung** (stündlich): benachbarte Termine eines Beraters am selben Tag;
  über 45 Min. Fahrt oder bei Überschneidung kommt eine Meldung. Koordinaten aus der
  eigenen PLZ-Tabelle `plz_orte` (GeoNames, CC BY 4.0; einmal geladen mit Modus
  `plz_laden`), Fahrzeit über den öffentlichen OSRM-Routendienst, ersatzweise geschätzt
  aus der Luftlinie. Es wird keine Kundenadresse an fremde Dienste geschickt.
* **Abend-Erinnerung** ab 18 Uhr: alle Termine für morgen, die laut CRM-Verlauf noch
  nicht an das Verkaufs-CRM übertragen sind (Meldung im Leitstand). Abfrage für einen Tag
  ohne Kundendaten: Modus `uebertragen` mit `"tag": "JJJJ-MM-TT"`.

Kundendaten werden nicht in der Akademie gespeichert, sondern beim Öffnen der Seite
live aus dem CRM geladen (Edge Function, Modus `callcenter`, nur für Admins).

Der **CRM-Abgleich läuft stündlich** (Minute 7, `supabase/crm-zeitplan.sql`).

### Glückwunsch bei jedem Lead (Geld-Geräusch + Handy-Benachrichtigung)

`supabase/erweiterung-leads.sql` ausführen (Tabelle `push_abos`, Zeitplan `crm-leads` jede Minute).
Supabase-Secrets `VAPID_OEFFENTLICH` (= `pushSchluessel` in config.js) und `VAPID_PRIVAT`.
Die Funktion (Modus `leads`) vergleicht die heutigen Leads mit dem letzten Stand
(`einstellungen.lead_stand`), schreibt je neuem Lead eine Meldung (Art `lead`, nicht im
Meldungs-Zähler) und schickt Web-Push an Geräte von Admins. In der offenen Akademie
(Admin) wird alle 20 s geprüft: Geld-Geräusch (Web Audio, selbst erzeugt) + Hinweis.
Einschalten unter Profil → „Glückwunsch bei jedem Lead“; auf dem iPhone nur in der
installierten App (iOS 16.4+). Test: Modus `push_test`.

### Erfolgs-Benachrichtigung (Wochenverdienst ab 2.000 €)

`supabase/erweiterung-erfolge.sql` (Tabelle `erfolge`, Funktion `erfolg_gesehen`). Der stündliche
Abgleich zählt je Partner die qualifizierten Leads (Status „Qualifiziert“, Erstelldatum ab Montag
der laufenden Woche) × 70 € netto × 1,19 = 83,30 € brutto. Ab 2.000 € und danach alle 500 €
einmal: Eintrag in `erfolge`, Push an die Geräte des Partners, Meldung + Push an die Admins.
In der App erscheint beim Öffnen eine Feier-Ansicht (Konfetti, Fanfare, hochzählender Betrag).
Partner aktivieren Handy-Benachrichtigungen unter Profil bzw. über den Hinweis auf der Übersicht.

### Alissa (früher „Jarvis“, Sprachassistentin, Startseite der Vertriebsleitung)

Im Code heißt sie weiterhin `jarvis`/`jv`; angezeigt wird „Alissa“, Weckwort „Alissa, …“ (auch „Jarvis“ funktioniert noch). Die Stimme wird über ein `<audio>`-Element abgespielt (auf dem iPad auch im Lautlos-Modus und nach Mikrofon-Nutzung), der Mund folgt einer vorab berechneten Lautstärke-Hüllkurve.

Für Admins ist die Startseite der Akademie „Jarvis“: ein Pixel-Gesicht, das spricht (Sprachausgabe des Browsers) und zuhört (Spracherkennung von Safari/Chrome). Das frühere Dashboard ist für Admins ausgeblendet, der Leitstand liegt jetzt unter `#/admin/leitstand`.

- **Befehle** (Mikrofon antippen, tippen oder bei „Immer zuhören“ mit „Jarvis, …“): Briefing, Termine heute/morgen, E-Mails, Leads heute/diese Woche, Team unterwegs, „an Verkauf übertragen?“, Uhrzeit. Diese Antworten entstehen direkt im Browser.
- **Freie Fragen** beantwortet Claude über die Edge Function (`modus: "jarvis"`), sobald das Secret `ANTHROPIC_API_KEY` gesetzt ist (Supabase → Edge Functions → Secrets; Schlüssel von console.anthropic.com, Abrechnung nach Verbrauch). Ohne Schlüssel sagt Jarvis, was er kann.
- **Unterbrechen**: Ist „Immer zuhören“ an, hört Alissa auch beim Nachdenken und Sprechen auf ihren Namen. „Alissa“ stoppt sie sofort (Ton und laufende Anfrage); folgt direkt eine Frage („Alissa, wie spät ist es?“), beantwortet sie diese, sonst piept sie und wartet 8 Sekunden. Abschaltbar unter Einstellungen („Unterbrechen mit „Alissa““). Während sie spricht, zählen nur eindeutige Namensformen, und nicht, wenn ihr eigener Text den Namen enthält.
- **TV-Modus**: Vollbild, Bildschirm bleibt an (Screen Wake Lock), „Immer zuhören“ an, frische Morgen-/Abend-Briefings werden automatisch vorgelesen, neue Leads angesagt. Auf dem iPad zusätzlich Automatische Sperre „Nie“.
- **Gesicht**: aus einem Foto berechnetes Helligkeitsraster (84 × 123 Punkte) in `einstellungen.jarvis_gesicht` – nur für Admins lesbar, nicht in den öffentlichen Dateien. Beim Sprechen öffnen sich die Lippen (Mitte stärker als die Mundwinkel, Kinn nur halb, Wangen bleiben ruhig), gesteuert von einer geglätteten, pro Clip normierten Lautstärke-Hüllkurve; die Augen blinzeln. Fehlt der Eintrag, zeichnet Jarvis ein einfaches Ersatzgesicht.
- **Daten für E-Mails und Kalender**: Tabelle `jarvis_briefings` (`supabase/erweiterung-jarvis.sql`, nur Admins lesen). Gefüllt von zwei geplanten Claude-Aufgaben (7:13 und 18:47 Uhr) mit Gmail- und Kalender-Connector; sie lesen nur und schreiben je ein Briefing (`art`, `text`, `daten.termine`, `daten.mails`).

### Jarvis-Intelligenz
- Mit Secret `ANTHROPIC_API_KEY` geht jede Frage an Claude (Denkaufwand „medium“, Websuche für aktuelle Themen); die Seite schickt alle Zahlen (Termine, Mails, Leads, `team_zahlen` je Partner, Social Media) und ihre eigene vorberechnete Antwort mit. Ohne Schlüssel oder bei Fehlern antwortet Jarvis selbst.

### E-Mail-Entwürfe mit Alissa
- „Schreib Biagio eine Mail, dass …“ → Edge Function `modus: "mail_entwurf"` (Claude) liefert Empfänger, Betreff und Text; Adressen aus `profile` und `einstellungen.mail_kontakte` (wird gefüllt, wenn Sami eine Adresse im Entwurf einträgt und die Mail öffnet).
- Antworten auf eingegangene Mails: Die geplanten Mail-Briefings speichern je Mail `antwort_an` (Reply-To, bei Indeed die Relay-Adresse), `thread_id` und bei wichtigen Mails `inhalt`. In der Karte „E-Mails“ steht bei jeder wichtigen Mail „Antworten“; per Sprache „Antworte auf die Indeed-Mail, lade ihn Donnerstag 15 Uhr ein“. Der Entwurf geht an `antwort_an`, Betreff „Re: …“, mit Link zum Original in Gmail.
- Karte „E-Mail-Entwurf“ (bearbeitbar), Änderungen per Sprache („mach sie kürzer“). „In Mail-App öffnen“ öffnet einen `mailto:`-Link – gesendet wird nur, wenn Sami in der Mail-App auf Senden tippt. Die Seite selbst sendet nichts.

### Kalendereinträge mit Alissa
- „Trag mir morgen um 14 Uhr Zahnarzt ein“, „Erinnere mich Freitag an …“, „Urlaub vom 21. bis 28. Dezember“ → Edge Function `modus: "termin_entwurf"` (Claude) liefert Titel, Datum, Uhrzeit, Ort; Änderungen per Sprache („verschieb das auf 16 Uhr“).
- Karte „Kalendereintrag“ (bearbeitbar): „In Google Kalender“ öffnet die vorausgefüllte Google-Kalender-Seite, „Apple Kalender“ eine .ics-Datei. Eingetragen wird erst, wenn Sami dort speichert; die Seite hat keinen Schreibzugriff auf den Kalender. Zeiten gelten in Berliner Zeit.

### An Verkauf übertragen (Knopf)
- Karte „Verkauf morgen“ auf der Jarvis-Startseite: zeigt alle Berater-Termine von morgen (✅ übertragen, ⏳ offen) und den Knopf „Alle an Verkauf übertragen“.
- Der Knopf ruft die Edge Function mit `modus: "uebertragen_ausfuehren"` auf: für jeden offenen Termin `POST /api/leads/{id}/push-to-sales/` im CRM. Abgesagte, schon übertragene und Nicht-Berater-Termine werden übersprungen; Jarvis sagt danach, wie viele übertragen wurden und wo es Fehler gab. Optional `tag: "JJJJ-MM-TT"`, sonst morgen.

### Callcenter: Berater wechseln und Sammel-Übertragung
- Fällt ein Berater aus: im Callcenter-Kalender in seiner Spalte „Alle X übergeben an …“ wählen (oder in der Anrufliste je Termin „Berater ändern“). Die Edge Function (`modus: "berater_wechseln"`, `termin_ids`, `berater`) setzt im CRM per `PATCH /api/appointments/{id}/update/` den neuen `assigned_to_id` (Namen aus `/api/appointments/assignable-users/`).
- Knopf „Alle X an Verkauf übertragen“ über der Anrufliste: überträgt alle offenen Termine des gewählten Tages (`uebertragen_ausfuehren` mit `tag`).

### Automatische Terminbestätigung (E-Mail an den Kunden)
- Jede Minute (mit `modus: "leads"`) prüft die Edge Function neue Termine im CRM: nur Ersttermine der Berater aus der Callcenter-Liste (nicht Telefonate, nicht andere Mitarbeiter), angelegt nach dem Einschalten, mindestens 3 Minuten alt, nicht abgesagt, in der Zukunft, noch keine Bestätigung. Dafür wird einmal `POST /api/appointments/{id}/send-confirmation/` ausgelöst (wie der CRM-Knopf, Standardvorlage). Fehler (z. B. keine E-Mail-Adresse) erscheinen unter Meldungen.
- Schalter: `einstellungen.termin_bestaetigung = {"aktiv": true, "ab": "<Zeitpunkt>"}`; ausschalten mit `"aktiv": false`.

### Jarvis-Stimme
- Menschliche Stimme über die Server-Funktion (`modus: 'stimme'`): Secret `ELEVENLABS_API_KEY` (bevorzugt, optional `ELEVENLABS_STIMME` = Voice-ID) oder `OPENAI_API_KEY` (optional `OPENAI_STIMME`, Standard `nova`) in Supabase → Edge Functions → Secrets.
- Wiedergabe per Web Audio; der Mund folgt der echten Lautstärke. Ohne Schlüssel spricht die Browser-/iPad-Stimme (am besten „Anna (Premium)“ in den iPad-Einstellungen laden).

### Social Media (Instagram + TikTok)
- Datenquelle: Windsor.ai (Connectors `instagram`, `tiktok_organic`), nur lesend. Tabelle `social_posts` (`supabase/erweiterung-social.sql`, nur Admin lesbar).
- Geplante Aufgabe „Social-Media-Check“ täglich 18:53 Uhr: aktualisiert die Zahlen, schreibt ein Jarvis-Briefing (`art = 'social'`) und schickt eine Push-Nachricht – mit Warnung, wenn heute noch kein Video online ist; montags mit Wochenanalyse.
- Jarvis: Karte „Social Media“ und Fragen wie „Wie laufen meine Videos?“ oder „Habe ich heute auf TikTok gepostet?“; abends erinnert das Briefing an fehlende Videos.

### Gebietsplanung (Admin)

Menüpunkt **Gebietsplanung**, nur für Admins. Schlägt neue Gebiete mit **mindestens 250
Häusern** vor (Regierungsbezirk Karlsruhe bis 42 km um Karlsruhe und die Pfalz westlich des
Rheins bis 75 km: Wörth, Kandel, Germersheim, Landau, Speyer, Neustadt bis Kaiserslautern
und Landstuhl; davon nur, was **höchstens 60 Minuten Fahrt** ab Karlsruhe liegt), zeigt sie auf der Karte und verteilt sie als **Tagesplan** auf die Partner. Die
Partner bekommen ihre Gebiete **erst nach dem Go des Admins am Vorabend**: der Plan wird nur
festgelegt, jeden Abend um 18 Uhr kommt eine Push-Nachricht „Gebiete für morgen – passt das?“,
und erst das Go legt die Gebiete des Tages im Horizon CRM an und weist sie zu.

**Vorschläge** (`assets/data/gebietsplanung.json`, einmal berechnet mit `tools/gebietsplanung/`):

* **Quellen:** OpenStreetMap (Geofabrik, Regierungsbezirk Karlsruhe und Pfalz; geladen über den
  Geofabrik-Spiegel der GWDG, weil download.geofabrik.de im Cloud-Container gesperrt ist) und
  Marktstammdatenregister (Gesamtdatenexport der Bundesnetzagentur).
* **Wohneinheiten** je Gebäude geschätzt aus Gebäudetyp, Grundfläche und Stockwerken
  (Haus = 1, große Grundfläche = 2, Mehrfamilienhaus nach Fläche × Stockwerke). Garagen,
  Gewerbe und Nebengebäude ohne Adresse zählen nicht. Weiler und Aussiedlerhöfe (Siedlung
  unter 40 WE) fallen weg.
* **Zuschnitt:** je Ortsteil und zusammenhängender Siedlung, getrennt an Autobahnen,
  Bundesstraßen, Bahnlinien und Flüssen, fortgesetzt entlang der Längsachse halbiert; jedes
  Gebiet hat mindestens 250 Häuser (gezählt im fertigen Umriss). Kleinere Teile werden an den
  nächsten Teil desselben Orts gehängt (bis 800 m); Orte mit insgesamt unter 250 Häusern
  bekommen kein eigenes Gebiet.
* **Note 0–100:** 30 % wenig Mehrfamilienhäuser, 25 % Häuserdichte (Häuser/ha), 25 % wenig
  Photovoltaik (Dachanlagen bis 30 kWp je PLZ ÷ Ein- und Zweifamilienhäuser der PLZ), 20 % kurzer
  Laufweg. **Nicht empfohlen** (grau, nicht im Plan): über 40 % der WE in Mehrfamilienhäusern,
  unter 5 Häuser/ha oder Note unter 35.
* **Reihenfolge:** zuerst der Korridor südlich von Karlsruhe bis Baden-Baden (Rheinstetten,
  Ettlingen, Durmersheim, Malsch, … Sinzheim), danach Ringe à 5 km um Karlsruhe, im Ring im
  Uhrzeigersinn ab Süden – die Pfalz kommt dabei im Westen jedes Rings dran. Ein Ort bleibt
  immer zusammen.

* **Fahrzeit:** je Gebiet vom Marktplatz Karlsruhe zum Gebietsmittelpunkt über den öffentlichen
  OSRM-Routendienst (Auto, ohne Verkehr); über 60 Minuten fällt weg (z. B. Kaiserslautern,
  laut OSRM 82 Min.). Gesendet werden nur Gebietsmittelpunkte.

**Live in der Akademie** (beim Öffnen der Seite):

* Die bestehenden CRM-Gebiete werden geladen (Edge Function, Modus `gebiete_karte`, nur
  Umrisse und Namen, keine Adressen). Liegen ab 15 % der Häuser eines Vorschlags schon in
  einem CRM-Gebiet, fällt er weg. CRM-Gebiete erscheinen dunkelgrau auf der Karte.
* **Namen** wie im CRM: „Ettlingen 0.1“, „Ettlingen 0.2“ … – fortlaufend nach der höchsten
  Nummer „<Ort> 0.N“, die es im CRM schon gibt.
* **Tagesplan:** erster Tag, Zahl der Arbeitstage (Mo–Fr, optional Samstag) und Partner wählen.
  Jeden Tag bekommt jeder Partner ein Gebiet; die Gebiete eines Tages kommen möglichst aus
  demselben Ort und haben ähnliche Noten (Spalte „Spanne“). Das beste Gebiet des Tages geht an
  den Partner mit den meisten qualifizierten Leads der letzten 30 Tage (bei Gleichstand 90 Tage),
  das zweitbeste an den zweiten usw. Partner, die nicht mitplanen (Haken weg, z. B. Leonard aus
  Mainz mit eigenem System), werden dauerhaft unter `einstellungen.gebietsplan_partner` gemerkt.
  Feiertage werden nicht berücksichtigt.
* **Bestehende CRM-Gebiete löschen:** Knopf „Alle … Gebiete im CRM endgültig löschen“ (Wunsch
  der Vertriebsleitung für einen Neustart). Rückfrage plus Eintippen von „ALLE LÖSCHEN“; gelöscht
  werden genau die Gebiete, die auf der Seite angezeigt wurden (Edge Function, Modus
  `gebiete_loeschen`, zuerst `DELETE /api/territories/{id}/delete/`, sonst
  `DELETE /api/territories/{id}/`). **Nicht rückgängig zu machen** – die Hausstände im CRM
  („nicht erneut besuchen“ usw.) sind danach weg. Die zugehörigen Zeilen in `gebiet_stand` /
  `route_gebiet_stand` werden mit gelöscht; Routenpunkte der letzten 30 Tage bleiben.
* **Plan festlegen:** speichert die Tage des Vorschlags unter `einstellungen.gebietsplan`
  (`version: 2`, je Tag `status` offen / freigegeben / uebersprungen, je Gebiet Name, Umriss,
  Partner, CRM-Mitarbeiter, Notiz). **Im CRM passiert dabei nichts.** Weitere Tage werden
  hinten angehängt (erster Tag = nach dem letzten festgelegten Tag); „Offene Tage verwerfen“
  gibt deren Gebiete wieder frei. Die Namen festgelegter Gebiete sind reserviert.
* **Start:** vergeben wird frühestens ab **Mo. 04.01.2027** (`GP_START_AB` in `akademie.js`).
* **Abendfrage:** Zeitplan `crm-gebiete-abend` (`supabase/erweiterung-gebietsplan.sql`, 16 und
  17 Uhr UTC) ruft den Modus `gebiete_abend` auf. Um 18 Uhr Berliner Zeit geht an alle
  Admin-Geräte eine Push-Nachricht mit den Gebieten des nächsten Tags (nur am Vorabend, also
  Sonntagabend für Montag) (plus Meldung
  im Leitstand), einmal je Tag. Ist nichts mehr geplant, kommt einmal „Gebietsplan aufgebraucht“.
* **Go:** Kasten „Gebiete für … – passt das?“ oben auf der Seite (die Push-Nachricht öffnet ihn).
  „Go“ ruft den Modus `gebiete_freigeben` auf (nur angemeldete Admins, nicht der Zeitplan): legt
  die Gebiete des Tages im CRM an (`POST /api/territories/create/`, Startdatum = Plantag, Status
  aktiv), weist sie dem Partner zu und schickt jedem Partner eine Push-Nachricht mit seinem
  Gebiet. „Tag überspringen“ vergibt nichts. Ohne Go passiert nichts.

**Einrichtung:** neue Fassung von `supabase/functions/crm-abgleich/index.ts` deployen
(Modi `gebiete_karte`, `gebiete_anlegen`, `gebiete_loeschen`, `gebiete_abend`,
`gebiete_freigeben`) und `supabase/erweiterung-gebietsplan.sql` ausführen. Keine neue Tabelle nötig.

**Vorschläge neu berechnen** (z. B. alle paar Monate), in einem leeren Arbeitsordner:

```bash
pip install osmium shapely numpy          # einmalig; dazu osmium-tool (apt)
# OSM: Deutschland von Geofabrik, Südwesten ausschneiden (enthält Regbez Karlsruhe und Pfalz)
curl -O https://download.geofabrik.de/europe/germany-latest.osm.pbf
osmium extract -b 7.0,48.3,9.7,49.8 germany-latest.osm.pbf -o sw.osm.pbf -s smart
osmium tags-filter sw.osm.pbf nwr/building nwr/landuse nwr/addr:housenumber n/place \
  r/boundary=administrative r/boundary=postal_code w/highway=motorway,trunk,primary,motorway_link,trunk_link \
  w/railway=rail w/waterway=river,canal nwr/generator:source=solar -o filt.osm.pbf
python3 tools/gebietsplanung/osm_lesen.py filt.osm.pbf osm.pkl
# Marktstammdatenregister: Gesamtdatenexport (ZIP, ca. 3 GB) von marktstammdatenregister.de/MaStR/Datendownload
python3 tools/gebietsplanung/mastr_pv.py Gesamtdatenexport_JJJJMMTT_xx.zip pv.json
python3 tools/gebietsplanung/planen.py osm.pkl pv.json assets/data/gebietsplanung.json
python3 tools/gebietsplanung/fahrzeit.py assets/data/gebietsplanung.json 60   # OSRM, über 60 Min. raus
```

Danach in `akademie.js` `GP_VERSION` erhöhen. Stellschrauben stehen oben in `planen.py`
(`MIN_HAEUSER`, `RADIUS_BW_KM`, `RADIUS_PFALZ_KM`, `MFH_GRENZE`, Gewichte der Note) und in `akademie.js` (`GP_BELEGT_AB`).

Hinweise: Die WE sind Schätzungen aus OSM, die genaue Hauszahl liefert das CRM nach dem Import.
PV-Werte gibt es nur je PLZ (kleine Anlagen haben im Register keine Koordinaten). Kartendaten
© OpenStreetMap-Mitwirkende (ODbL); Marktstammdatenregister © Bundesnetzagentur (dl-de/by-2-0).

### Zusatzrechte für Partner (Team, Routen)

`supabase/erweiterung-rechte.sql` einmal ausführen. Danach kann beim Partner (Admin → Partner →
Name) „Darf sehen: Team / Routen“ angehakt werden. Der Partner bekommt die Menüpunkte Team
und/oder Routen (alle Mitarbeiter), sonst nichts aus dem Admin-Bereich. Technisch: Spalte
`profile.rechte`, Funktion `darf(recht)` in den Lese-Policies von `crm_zahlen`, `tueren`,
`route_punkte`; Namen der Kollegen über `team_profile()` (ohne E-Mail/Telefon).
Das Skript setzt die beiden Rechte gleich für Monis Manai.

### Provisionsabrechnungen

Einmalig `supabase/erweiterung-abrechnungen.sql` im SQL Editor ausführen. Danach:

* **Admin → Abrechnungen:** Partner wählen, Monat, optional Betrag/Titel/Notiz, Datei
  (PDF, Bild, Excel, max. 25 MB) hochladen. Liste mit Filter je Partner und Status
  „geöffnet / noch nicht geöffnet“, Löschen möglich.
* **Partner → Abrechnungen:** nur die eigenen, mit Öffnen und Herunterladen; neue sind
  im Menü mit Zahl markiert und erscheinen als Hinweis auf der Übersicht.
* Beim ersten Öffnen durch den Partner kommt eine Meldung (Art `abrechnung`).
* Dateien liegen im privaten Bucket `abrechnungen` unter `<nutzer_id>/…`; Zugriff nur
  Admin oder der Partner selbst (Storage-Policy), Abruf über 5-Minuten-Links.

### Routen (Gebietsplanung, alle 10 Minuten)

Ein zweiter Zeitplan (`crm-routen`, alle 10 Minuten) ruft die Edge Function im Modus
`routen` auf: Gebiete, deren Stand sich geändert hat, werden Haus für Haus mit dem
letzten Stand verglichen; für jedes neu angeklickte Haus werden die Details geholt
(exakte Uhrzeit `last_visit_at`, wer `last_visit_by_name`) und als Punkt in
`route_punkte` gespeichert – nur Koordinaten, Uhrzeit, Ergebnis, kein Adresstext, keine
Kundennamen. Punkte älter als 30 Tage werden bei jedem Lauf gelöscht.

* **Admin → Routen:** Karte je Mitarbeiter und Tag (Linie in Klick-Reihenfolge, Punkte
  nach Ergebnis gefärbt), erster/letzter Klick, Strecke, Pausen über 30 Min.,
  Klicks je Stunde. Auch Mitarbeiter ohne Akademie-Konto sind auswählbar.
* **Partner → Meine Route:** dieselbe Ansicht nur für die eigene Route.
* Karte: Leaflet 1.9.4 von cdnjs, Kacheln von OpenStreetMap (in der
  Datenschutzerklärung genannt).

Die Partner müssen über die Auswertung informiert sein (Vertrag/Datenschutzerklärung).

Der Abgleich merkt sich beim ersten Treffer automatisch den CRM-Namen eines Partners
(`profile.crm_name`), damit eine Namensänderung in der Akademie die Zuordnung nicht
verliert.

### Demo-Modus

Solange in `assets/js/config.js` unter `akademie` nichts eingetragen ist, läuft die
Akademie im Demo-Modus mit Beispieldaten – alles bleibt im eigenen Browser.
Zugänge: `partner@demo.de` und `admin@demo.de`, Passwort `demo1234`. **Nicht für echte
Partner verwenden:** Jeder sähe nur seine eigenen Browserdaten.

### Einrichtung (einmalig, ca. 20 Minuten)

Konten und Fortschritte liegen bei [Supabase](https://supabase.com) (kostenloser Tarif
reicht für deutlich über hundert Partner).

1. **Projekt anlegen:** Auf supabase.com registrieren → *New project* → Region
   eine Region in der EU wählen (das Projekt läuft in **West EU, Irland**), Datenbank-Passwort sicher notieren.
2. **Datenbank einrichten:** In `supabase/einrichtung.sql` stehen unter `ADMIN_EMAILS`
   die Admin-Adressen (derzeit info@solvera-sales.com, info@solvera-sales.de und info@solvera-immobilien.de). Dann im Dashboard *SQL Editor → New query* den
   ganzen Inhalt einfügen und *Run*. Legt Tabellen, Rechte, Automatik und die zehn
   Startlektionen an.
3. **Adressen eintragen:** *Authentication → URL Configuration*
   * *Site URL*: `https://solvera-sales.com/akademie.html`
   * *Redirect URLs*: dieselbe Adresse und, solange die Domain noch nicht läuft,
     `https://samib40.github.io/Solvera/akademie.html`
   Dorthin führen die Links aus der Bestätigungs- und der Passwort-Mail.
4. **Schlüssel eintragen:** *Project Settings → API* → *Project URL* und den
   *anon public*-Schlüssel in `assets/js/config.js` unter `akademie` eintragen,
   committen, pushen. Der Demo-Hinweis verschwindet dann.
5. **Selbst registrieren** mit der Adresse aus Schritt 2 – dieses Konto ist sofort Admin.
   Danach unter *Inhalte* die Videos zu den Lektionen hochladen und jede Lektion
   veröffentlichen (Haken „Veröffentlicht“).
6. **Für eigene Videos auf den Pro-Tarif wechseln** (*Organization → Billing*, rund
   25 $ im Monat, aktuelle Preise auf supabase.com/pricing). Der kostenlose Tarif
   erlaubt nur Dateien bis 50 MB und 1 GB Speicher. Danach unter
   *Storage → Settings* die *Upload file size limit* auf z. B. 2 GB setzen.
7. **E-Mail bei jeder Meldung (optional, empfohlen):**
   1. Konto bei [Resend](https://resend.com) anlegen, Domain `solvera-sales.com`
      bestätigen, API-Schlüssel erzeugen.
   2. Supabase *Edge Functions → Deploy a new function → Via Editor*, Name
      `meldung-per-mail`, Inhalt von `supabase/functions/meldung-per-mail/index.ts`
      einfügen, deployen. In den Einstellungen der Funktion *Verify JWT* ausschalten
      (die Funktion prüft stattdessen einen eigenen geheimen Header).
   3. *Edge Functions → Secrets*: `RESEND_API_KEY`, `MELDUNG_AN`
      (z. B. `info@solvera-sales.com`), `MELDUNG_VON`
      (z. B. `Solvera Akademie <akademie@solvera-sales.com>`), `WEBHOOK_GEHEIMNIS`
      (lange Zufallszeichenkette). Wer nicht jede abgeschlossene Lektion als Mail
      will: `MELDUNG_ARTEN` = `registrierung,stufe`.
   4. *Database → Webhooks → Create*: Tabelle `meldungen`, Ereignis *Insert*, Typ
      *Supabase Edge Functions* → `meldung-per-mail`, HTTP-Header
      `x-geheimnis` mit dem Wert aus `WEBHOOK_GEHEIMNIS`.
8. **E-Mails an Partner zuverlässig machen:** Supabase verschickt Bestätigungs- und
   Passwort-Mails ab Werk nur in sehr kleiner Zahl pro Stunde. Unter
   *Authentication → Emails → SMTP Settings* den eigenen Versand eintragen (Resend
   bietet dafür SMTP-Zugangsdaten). Dort lassen sich auch die Mail-Texte auf Deutsch
   umstellen.
9. **Datenschutz:** Im Supabase-Dashboard (*Organization → Legal Documents*) den
   Vertrag zur Auftragsverarbeitung abschließen, ebenso mit Resend. Abschnitt 11 der
   Datenschutzerklärung beschreibt die Akademie bereits – bei abweichenden Diensten
   anpassen.

### Videos

**Hochladen:** *Inhalte* → Lektion oder Wochenschulung öffnen → **„Video hochladen“** →
Datei wählen → warten bis 100 % → **Speichern**. Geht auch vom Handy.

**Schutz vor Weitergabe:**

* Die Videos liegen im privaten Speicher-Bucket `videos`. Es gibt keine öffentliche
  Adresse; abspielen dürfen nur angemeldete, freigeschaltete Partner (geregelt in der
  Datenbank, nicht nur in der Oberfläche).
* Jede Wiedergabe bekommt eine eigene Adresse, die nach **3 Stunden verfällt**. Ein
  herauskopierter Link ist danach wertlos.
* Kein Download-Knopf, kein Rechtsklick-Menü, kein Bild-im-Bild.
* Optional: **Name und E-Mail des Zuschauers** halbtransparent im Bild
  (`config.js`, `akademie.wasserzeichen: true`). Derzeit ausgeschaltet.
* Gesperrte Partner kommen sofort an kein Video mehr.

Bildschirmaufnahmen verhindert nur DRM (wie bei Netflix), und auch das nicht auf jedem
Gerät; Abfilmen mit einem zweiten Handy verhindert nichts.

**Dateigröße:** Am besten MP4 in 720p oder 1080p. Ein 10-Minuten-Video vom Handy hat
oft 500 MB bis 1 GB; exportiert in 720p (z. B. mit dem kostenlosen HandBrake,
Voreinstellung „Fast 720p30“) sind es meist 80–150 MB. Kleinere Dateien laden bei den
Partnern unterwegs schneller und schonen das Datenvolumen des Tarifs.

**Kosten grob überschlagen:** 40 Partner × 10 Lektionen × 120 MB ≈ 48 GB
Datenverkehr für eine komplette Ausbildungsrunde, dazu je Wochenschulung etwa 5 GB.
Das liegt innerhalb dessen, was im Pro-Tarif enthalten ist.

Weiterhin möglich: statt hochzuladen einen YouTube- oder Vimeo-Link eintragen. Solche
Links lassen sich aber weitergeben.

### Wissenswert

* Rechte regelt die Datenbank selbst (Row Level Security): Partner sehen nur ihre
  eigenen Daten und Inhalte erst nach Freischaltung, nur der Admin sieht alle.
* Ein gesperrter Partner kommt nicht mehr an die Inhalte. Ein Konto endgültig löschen:
  Supabase *Authentication → Users* – Profil und Fortschritt verschwinden mit.
* Weitere Admins: im SQL Editor
  `update public.profile set rolle = 'admin' where email = '…';`
* Die Messung läuft im Browser. Gegen Vorspulen und Überspringen ist sie sicher,
  gegen gezielte Manipulation durch Programmierkundige, die die Schnittstelle von
  Hand ansprechen, nicht vollständig.
* Die Akademie ist nicht Teil von `vorschau.html`; zum Ansehen `akademie.html` direkt öffnen.
* **App-Bedienung auf dem Handy:** bis 640 px Breite sitzt das Menü unten (vier Hauptpunkte +
  „Mehr“), darüber oben wie gehabt.
* **Schnell auch mit schwachem Netz** (`akademie-sw.js`): Dateien mit `?v=` kommen sofort aus
  dem Speicher, die Seite selbst wartet höchstens 3 Sekunden aufs Netz. Deshalb bei jeder
  Änderung die Versionsnummer in `akademie.html` **und** `CACHE` in `akademie-sw.js` erhöhen.
  Ohne Netz erscheint oben „Keine Internetverbindung“, die App bleibt bedienbar.
* **Frische Daten:** im Hintergrund wird nichts abgefragt (Akku); zurück in der App holt sie
  sofort Neues, nach über 15 Minuten Pause alles.

| Datei | Zweck |
|-------|-------|
| `akademie.html` | Seite der Akademie |
| `assets/css/akademie.css` | zusätzliche Gestaltung |
| `assets/js/akademie.js` | Oberfläche, Ansichten, Admin-Bereich |
| `assets/js/akademie-daten.js` | Anbindung an Supabase bzw. Demo-Daten |
| `assets/js/akademie-video.js` | Player, Wasserzeichen und Messung für hochgeladene Videos, YouTube, Vimeo |
| `supabase/einrichtung.sql` | Datenbank, Rechte, Meldungen, Startlektionen |
| `supabase/erweiterung-dashboard.sql` | Tagesberichte, Bewertungen, Mitteilungen |
| `supabase/erweiterung-crm.sql`, `supabase/crm-zeitplan.sql` | CRM-Zahlen, Einstellungen, nächtlicher Lauf |
| `supabase/functions/crm-abgleich/` | Abgleich mit dem Horizon CRM |
| `supabase/functions/meldung-per-mail/` | E-Mail-Versand der Meldungen |

---

## Formulare

Alle drei Formulare (Photovoltaik-Rechner, Bewerbung, Firmenanfrage) laufen über
dieselbe Logik in `assets/js/forms.js`.

### Ohne Server – so funktioniert es

GitHub Pages liefert nur fertige Dateien aus. Dort läuft kein Programm, das ein
Formular entgegennehmen könnte – ein Formular kann seine Daten also nicht von
selbst verschicken. Die Seite löst das so:

1. Der Besucher füllt aus und klickt auf Absenden.
2. Der Browser prüft die Eingaben und stellt daraus eine fertige Nachricht zusammen.
3. Der Besucher bekommt sie angezeigt und schickt sie mit einem Klick ab –
   **per E-Mail**, **per WhatsApp** oder indem er den Text **kopiert**.

Das ist die Voreinstellung. Sie braucht keinen Vertrag, keinen Dienstleister und
kein Konto, setzt keine Cookies und sendet nichts an Dritte – die Angaben
verlassen den Browser erst, wenn der Besucher sich für einen Weg entscheidet.

### Optional: Versand im Hintergrund

Bequemer wird es mit einem Formulardienst: Dann geht die Anfrage direkt raus und
der Besucher landet auf der Dankeseite. Dafür in `assets/js/config.js` eintragen,
wohin gesendet werden soll:

```js
endpoints: {
  lead:      'https://formspree.io/f/xxxxxxxx',   // Photovoltaik-Rechner
  bewerbung: 'https://formspree.io/f/yyyyyyyy',   // Bewerbungen
  firmen:    'https://formspree.io/f/zzzzzzzz'    // Photovoltaik-Fachbetriebe
}
```

Es funktioniert jede Adresse, die einen `POST` mit JSON annimmt – Formspree,
Web3Forms, FormSubmit, Make, Zapier, n8n oder ein eigener Cloudflare Worker.

Ist ein Ziel eingetragen, aber nicht erreichbar, fällt die Seite von selbst auf
den Weg über E-Mail und WhatsApp zurück. Der Besucher steht also nie vor einer
Fehlermeldung.

> **Vorher klären:** Mit dem Anbieter muss ein Vertrag zur Auftragsverarbeitung
> nach Art. 28 DSGVO geschlossen und der Dienst in der Datenschutzerklärung
> genannt werden – bei Bewerberdaten besonders wichtig. Sitzt der Anbieter
> außerhalb der EU, gehört die Grundlage der Übermittlung dazu. Solange das
> nicht geklärt ist: Felder leer lassen, die Seite funktioniert auch so.

### Dankeseiten

`danke.html` (Bewerbung), `danke-firmen.html` und `danke-beratung.html`. Sie
werden nur angesteuert, wenn oben ein Ziel eingetragen ist. Alle drei tragen
`noindex`.

### Lebenslauf

Das Upload-Feld wurde entfernt: Ohne Server lässt sich kein Anhang übertragen,
und ein Feld, das stillschweigend nichts tut, ist schlimmer als keines. Unter dem
Formular steht stattdessen der Hinweis, Unterlagen formlos per E-Mail
nachzureichen.

## Vorschau und Weitergabe

Die Website besteht aus mehreren Dateien und braucht zum Anschauen normalerweise
einen Server. Ein Skript packt sie deshalb in jeweils eine einzige Datei:

```bash
python3 tools/vorschau-bauen.py
```

Daraus entstehen zwei Dateien im Projektordner:

| Datei | Zweck |
|-------|-------|
| `vorschau.html` | **Zum Prüfen.** Oben eine Leiste, mit der sich zwischen Desktop-, Tablet- und Handy-Ansicht umschalten lässt. |
| `Solvera-Sales-Website.html` | **Zum Weitergeben** über WhatsApp, E-Mail oder USB-Stick. Zeigt nur die Website, ohne Leiste; Teamfotos in kleinerer Auflösung, damit die Datei kompakt bleibt. |

Beide funktionieren per Doppelklick – ohne Server, ohne Internetverbindung und
ohne Anmeldung. Stylesheet, Skripte und Bilder liegen eingebettet in der Datei,
gemeinsame Bestandteile jeweils nur einmal.

> Beide Dateien tragen `noindex` und gehören nicht auf den Server. Dort werden
> die einzelnen Seiten hochgeladen.

---

## Farben ändern

Die gesamte Farbwelt steckt in **einem** Block ganz oben in
`assets/css/style.css` (`:root`). Wer dort die Werte tauscht, färbt die ganze
Website um – es gibt keine fest verdrahteten Farben im Rest der Datei.

```css
--brass:       #c0a16b;   /* gedecktes Messing – Akzent, Symbole, Zahlen */
--brass-light: #dcc394;   /* heller, für Verläufe                        */
--brass-deep:  #8a6f42;   /* dunkler, für Verlaufsenden                  */
--btn-fill:    #f5f4f2;   /* Hauptschaltflächen: Platin auf Schwarz      */
```

Das Messing ist bewusst sparsam eingesetzt: Es färbt Symbole, Kennzahlen, Rahmen
und Ziffern, aber keine großen Flächen. Die Hauptschaltflächen sind hell auf
dunklem Grund – das erzeugt den Kontrast, ohne dass die Seite bunt wirkt.

Wer Farben ändert, sollte den Kontrast gegen `--bg` prüfen: Mindestwert 4,5:1 für
normalen Text, 3:1 für große Überschriften. Alle aktuellen Werte erfüllen WCAG AA.

Das Logo liegt als freigestelltes PNG unter `assets/img/`:

```
logo-mark.png        Bildmarke (S mit Pfeil), transparent
logo-wortmarke.png   Schriftzug SOLVERA SALES, transparent
favicon-32.png       Browser-Symbol
favicon-180.png      Symbol für Startbildschirm auf Mobilgeräten
wappen-panther-hell.svg    Wappen mit den zwei Panthern, Vektorgrafik, Gold für Hell
wappen-panther-dunkel.svg  dasselbe mit hellerem Gold für die dunkle Darstellung
```

Das Wappen wurde aus dem Foto der Goldprägung als Vektorgrafik nachgezeichnet
und bleibt dadurch in jeder Größe scharf. Liefert der Designer eine eigene
SVG-Datei, beide Dateien damit ersetzen.

Liegt das Logo später als Vektordatei (SVG) vor, lassen sich diese Dateien
eins zu eins ersetzen – die Klassen `.brand-mark` und `.brand-wort` steuern
nur die Höhe.

---

## Tracking und Cookie-Banner

Tracking wird **ausschließlich nach ausdrücklicher Einwilligung** geladen
(§ 25 Abs. 1 TDDDG, Art. 6 Abs. 1 lit. a DSGVO). Vorher wird kein Skript eines
Drittanbieters eingebunden und kein Analyse-Cookie gesetzt.

IDs eintragen in `assets/js/config.js`:

```js
tracking: {
  ga4:    'G-XXXXXXXXXX',        // Google Analytics 4 – Mess-ID
  meta:   '1234567890123456',    // Meta-Pixel-ID
  tiktok: ''                     // leer lassen = nicht aktiv
}
```

* **Solange alle drei Felder leer sind, erscheint der Cookie-Banner nicht** und
  die Website ist vollständig trackingfrei.
* Sobald mindestens eine ID eingetragen ist, erscheint der Banner beim ersten Besuch.
* Die Entscheidung wird 182 Tage im Local Storage gespeichert
  (Schlüssel `solvera-consent`), danach wird erneut gefragt.
* Widerruf jederzeit über „Cookie-Einstellungen" im Seitenfuß.

> **Pflicht:** Wenn du einen Dienst aktivierst, muss er auch in der
> Datenschutzerklärung (Abschnitt 5) stehen – und jeder Dienst, den du *nicht*
> nutzt, muss dort gestrichen werden.

**Aktiv ist derzeit nur Google Analytics 4** (Mess-ID `G-QN5MY3MVJ6`). Meta- und
TikTok-Pixel sind leer und deshalb auch aus der Datenschutzerklärung gestrichen.

Zusätzlich zu den Seitenaufrufen zählt `consent.js` diese Ereignisse (nur nach
Einwilligung; zu finden in Google Analytics unter Berichte → Interaktion → Ereignisse):

| Ereignis | Wann |
|----------|------|
| `klick_bewerben` | Klick auf einen Link zu `bewerben.html` oder `#formular` |
| `klick_whatsapp` | Klick auf einen WhatsApp-Knopf |
| `klick_anruf` | Klick auf die Telefonnummer |
| `klick_email` | Klick auf die E-Mail-Adresse |
| `klick_firmenkunden` | Klick auf einen Link zu `photovoltaik-firmen.html` |
| `klick_knopf` | jeder andere Knopf (`.btn`), mit dessen Text |
| `bewerbung_abgeschickt` | Bewerbungsformular vollständig ausgefüllt und abgeschickt |
| `firmenanfrage_abgeschickt` | Anfrage von Firmenkunden abgeschickt |
| `beratungsanfrage_abgeschickt` | Anfrage aus dem Photovoltaik-Rechner abgeschickt |
| `rechner_genutzt` | Vergütungsrechner einmal je Seitenaufruf bewegt |

Jedes Ereignis trägt die Seite (`seite`), Klicks zusätzlich `link_text` und
`link_ziel`. Formularinhalte werden nicht übertragen.

---

## WhatsApp-Bewerbung

Die WhatsApp-Schaltflächen zeigen auf `wa.me/491725843019` mit vorformulierter
Nachricht. Dieselbe Nummer nutzt auch der Versandkasten unter den Formularen.

Beim Wechsel der Nummer sind diese Stellen zu ändern:

| Wo | Was |
|----|-----|
| `assets/js/config.js` | `kontakt.telefon` und `kontakt.whatsapp` |
| `bewerben.html` | `href` der beiden `.wa-btn`-Links, dazu zwei Anruf-Knöpfe (`tel:`-Link und Text) |
| `impressum.html`, `datenschutz.html` | Rufnummer im Text und im `tel:`-Link |

Auf den übrigen Seiten steht bewusst keine Rufnummer – der Kontakt läuft über
„Jetzt bewerben", E-Mail und WhatsApp.

---

## Inhalte pflegen

**Rechenwerte des PV-Rechners** (Strompreis, Einspeisevergütung, Kosten je kWp …)
stehen gesammelt in `assets/js/config.js` unter `calc`. Ändern sich Marktpreise,
genügt eine Anpassung dort – der Rechner übernimmt sie automatisch.

**Provision** (aktuell 70 € pro qualifiziertem Lead, dazu 200 € bei Abschluss und
weitere 200 €, wenn eine Wärmepumpe verbaut wird) steht ebenfalls in `config.js`
unter `provision`: `proLead`, `proAbschluss`, `abschlussquote` (derzeit 0.10),
`proWaermepumpe` und `waermepumpenquote` (derzeit 0.05). Der Vergütungsrechner
rechnet beide Boni mit diesen Quoten ein. Achtung: In den Fließtexten stehen die
Beträge und die Quote zusätzlich ausgeschrieben – bei einer Änderung mit
`grep -rn -e "70 €" -e "200 €" -e "470 €" -e "400 €" -e "10 %" -e "5 %" *.html` alle Stellen mitziehen,
auch die festen Beispielrechnungen (10 Leads × 15 Tage = 15.000 €).

**Qualitätskriterien** (sieben Punkte auf `photovoltaik.html#leads` und
`photovoltaik-firmen.html`) stammen aus der Vorgabe des Fachpartners. Ändert der
Partner seine Kriterien, müssen beide Listen angepasst werden.

**Kennzahlen** auf Start- und Bewerbungsseite sind direkt im HTML hinterlegt.
Der Wert im Attribut `data-count` wird beim Scrollen hochgezählt:

```html
<div class="stat"><div class="v"><span data-count="25">25</span></div> …
```

---

## Teamfotos austauschen

Alle Teamfotos liegen im Format **3:4** (600×800 px, dazu eine kleine Fassung
mit 300×400 px für Mobilgeräte) unter `assets/img/`:

```
team-sami-bssiss.jpg     team-sami-bssiss@small.jpg
team-moenes-manai.jpg     team-moenes-manai@small.jpg
```

Für ein neues Gesicht (z. B. die Teamleitung Nürnberg) beide Größen anlegen und
eine bestehende `<article class="team-card">` in `index.html` kopieren. Damit die
Reihe einheitlich wirkt, sollte der Kopf bei allen Fotos etwa gleich groß sein und
oben rund ein Zehntel der Bildhöhe Luft haben.

---

## Social Media verlinken

Die Symbole in der Fußzeile erscheinen **automatisch**, sobald in
`assets/js/config.js` unter `social` eine Profil-URL eingetragen wird:

```js
social: {
  instagram: 'https://www.instagram.com/…',
  tiktok:    'https://www.tiktok.com/@…',
  linkedin:  '', facebook: '', youtube: ''
}
```

Leere Felder werden übersprungen – es entstehen also keine toten Links. Sind
alle Felder leer, wird die Symbolzeile gar nicht erst angezeigt.

---

## Veröffentlichen und eigene Domain

Die Website ist rein statisch. Es gibt keinen Build-Schritt – die Dateien werden
so genommen, wie sie im Repository liegen.

### GitHub Pages einschalten

Repository → **Settings → Pages** → als Quelle den Branch wählen, in dem die
Dateien liegen, Ordner `/ (root)`. Die Datei `.nojekyll` liegt bereits bei; ohne
sie würde GitHub Ordner mit Unterstrich ignorieren.

### Eigene Domain verbinden

1. Domain registrieren (vorgesehen ist `solvera-sales.com`).
2. Beim Domain-Anbieter im DNS eintragen:

   | Typ | Name | Wert |
   |-----|------|------|
   | A | `@` | `185.199.108.153` |
   | A | `@` | `185.199.109.153` |
   | A | `@` | `185.199.110.153` |
   | A | `@` | `185.199.111.153` |
   | CNAME | `www` | `samib40.github.io` |

3. In **Settings → Pages → Custom domain** die Domain eintragen und speichern.
   GitHub legt dann selbst eine Datei `CNAME` im Repository an.
4. **Enforce HTTPS** anhaken, sobald das Zertifikat da ist. Das dauert nach dem
   DNS-Eintrag meist Minuten bis wenige Stunden.

> Die Datei `CNAME` nicht von Hand anlegen, solange die Domain nicht registriert
> ist. Sonst leitet GitHub Pages auf eine Domain um, die es noch nicht gibt –
> und `samib40.github.io/Solvera/` ist nicht mehr erreichbar.

### Andere Hoster

Auf klassischem Webspace (IONOS, Strato, All-Inkl) alle Dateien und den Ordner
`assets/` per FTP ins Wurzelverzeichnis legen. Bei Netlify oder Vercel das
Repository verbinden, Build-Command leer lassen, Publish-Directory `/`.

### Nach dem Umzug

In `sitemap.xml`, `robots.txt` sowie in den `canonical`- und `og:url`-Angaben
aller Seiten steht `https://solvera-sales.com/`. Bei abweichender Domain
diese Adresse überall ersetzen.

## Technische Hinweise

* **Keine externen Requests.** Schriften sind Systemschriften, Icons sind inline-SVG,
  Grafiken sind CSS-Gradienten. Dadurch lädt die Seite sehr schnell und es ist
  **kein Cookie-Banner erforderlich** – solange kein Tracking ergänzt wird.
* **Barrierefreiheit.** Skip-Link, Fokus-Ringe, `aria`-Attribute an Navigation und
  Akkordeon, `prefers-reduced-motion` wird respektiert. Alle Textfarben erfüllen
  den WCAG-AA-Kontrast.
* **Spam-Schutz.** Jedes Formular enthält ein unsichtbares Honeypot-Feld (`website`).
  Ausgefüllte Einsendungen werden verworfen.
* **Browser.** Getestet für aktuelle Versionen von Chrome, Firefox, Safari und Edge
  (Desktop und Mobil).

---

© Solvera Sales

> **Nach jedem Update der Akademie** in `akademie.html` die Versionsnummer `?v=…` an CSS
> und JS erhöhen, damit Browser die neue Fassung sofort laden.
