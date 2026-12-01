-- =========================================================================
--  Solvera Akademie – Erweiterung: Abgleich mit dem Horizon CRM
--  -------------------------------------------------------------------------
--  Einmal im SQL Editor ausführen, NACH erweiterung-dashboard.sql.
--  Wiederholbar.
--
--  Die Edge Function "crm-abgleich" meldet sich mit den in Supabase
--  hinterlegten Zugangsdaten im CRM an, zählt Leads und Stornos je Partner
--  und Tag und schreibt NUR diese Zahlen in crm_zahlen. Kundendaten werden
--  nicht gespeichert.
-- =========================================================================

-- Name des Partners im CRM („Erstellt von“), falls er vom Akademie-Namen abweicht
alter table public.profile add column if not exists crm_name text not null default '';

create table if not exists public.crm_zahlen (
  nutzer_id        uuid not null references public.profile (id) on delete cascade,
  datum            date not null,
  leads            int  not null default 0,
  stornos          int  not null default 0,
  aktualisiert_am  timestamptz not null default now(),
  primary key (nutzer_id, datum)
);

-- Verteilung je Tag: {"status": {"Qualifiziert": 3, …}, "pv_status": {…}, "call_status": {…}}
alter table public.crm_zahlen add column if not exists werte jsonb not null default '{}'::jsonb;

create table if not exists public.crm_abgleiche (
  id                bigint generated always as identity primary key,
  zeit              timestamptz not null default now(),
  ok                boolean not null,
  leads             int not null default 0,
  zugeordnet        int not null default 0,
  nicht_zugeordnet  jsonb not null default '{}'::jsonb,   -- CRM-Name → Anzahl Leads
  meldung           text not null default ''
);

-- Einstellungen, z. B. welche CRM-Status als Storno zählen
create table if not exists public.einstellungen (
  schluessel  text primary key,
  wert        jsonb not null default '{}'::jsonb
);

alter table public.crm_zahlen    enable row level security;
alter table public.crm_abgleiche enable row level security;
alter table public.einstellungen enable row level security;

drop policy if exists crm_zahlen_lesen on public.crm_zahlen;
create policy crm_zahlen_lesen on public.crm_zahlen for select using (nutzer_id = auth.uid() or public.ist_admin());
drop policy if exists crm_abgleiche_lesen on public.crm_abgleiche;
create policy crm_abgleiche_lesen on public.crm_abgleiche for select using (public.ist_admin());
drop policy if exists einstellungen_admin on public.einstellungen;
create policy einstellungen_admin on public.einstellungen for all using (public.ist_admin()) with check (public.ist_admin());

grant select on public.crm_zahlen, public.crm_abgleiche to authenticated;
grant select, insert, update, delete on public.einstellungen to authenticated;
revoke all on public.crm_zahlen, public.crm_abgleiche, public.einstellungen from anon;

-- ---------- Türen aus der Gebietsplanung ----------
-- Stand je Gebiet beim letzten Abgleich (Anzahl Häuser je Status)
create table if not exists public.gebiet_stand (
  gebiet_id   bigint primary key,
  name        text not null default '',
  by_status   jsonb not null default '{}'::jsonb,
  erfasst_am  timestamptz not null default now()
);
-- Geklingelte Türen je Partner und Tag (Zuwachs seit dem Vortag, nach Status)
create table if not exists public.tueren (
  nutzer_id        uuid not null references public.profile (id) on delete cascade,
  datum            date not null,
  tueren           int  not null default 0,
  werte            jsonb not null default '{}'::jsonb,
  aktualisiert_am  timestamptz not null default now(),
  primary key (nutzer_id, datum)
);
alter table public.gebiet_stand enable row level security;
alter table public.tueren       enable row level security;
drop policy if exists tueren_lesen on public.tueren;
create policy tueren_lesen on public.tueren for select using (nutzer_id = auth.uid() or public.ist_admin());
grant select on public.tueren to authenticated;
revoke all on public.gebiet_stand, public.tueren from anon;

-- ---------- Callcenter: Termine der Berater ----------
-- Häkchen je Termin (Termin-ID aus dem CRM): angerufen / an Verkauf übertragen
create table if not exists public.termin_status (
  termin_id        bigint primary key,
  angerufen        boolean not null default false,
  uebertragen      boolean not null default false,
  aktualisiert_am  timestamptz not null default now()
);
-- Fahrzeit zwischen zwei aufeinanderfolgenden Terminen eines Beraters
create table if not exists public.termin_fahrten (
  schluessel   text primary key,          -- "<termin_a>-<termin_b>"
  berater      text not null,
  datum        date not null,
  von_zeit     text not null,
  bis_zeit     text not null,
  von_ort      text not null default '',  -- nur PLZ und Ort
  bis_ort      text not null default '',
  minuten      int,
  luftlinie_km numeric,
  berechnet_am timestamptz not null default now()
);
-- Deutsche Postleitzahlen mit Orten und Koordinaten (GeoNames, CC BY 4.0),
-- geladen von der Funktion crm-abgleich (Modus plz_laden)
create table if not exists public.plz_orte (
  plz  text not null,
  ort  text not null,
  lat  double precision not null,
  lng  double precision not null,
  primary key (plz, ort)
);
-- Bereits verschickte Hinweise (damit jede Warnung nur einmal kommt)
create table if not exists public.hinweise_gesendet (
  schluessel  text primary key,
  zeit        timestamptz not null default now()
);
alter table public.termin_status     enable row level security;
alter table public.termin_fahrten    enable row level security;
alter table public.plz_orte          enable row level security;
alter table public.hinweise_gesendet enable row level security;
drop policy if exists termin_status_admin on public.termin_status;
create policy termin_status_admin on public.termin_status for all using (public.ist_admin()) with check (public.ist_admin());
drop policy if exists termin_fahrten_admin on public.termin_fahrten;
create policy termin_fahrten_admin on public.termin_fahrten for select using (public.ist_admin());
grant select, insert, update, delete on public.termin_status to authenticated;
grant select on public.termin_fahrten to authenticated;
revoke all on public.termin_status, public.termin_fahrten, public.plz_orte, public.hinweise_gesendet from anon;

-- ---------- Routen aus der Gebietsplanung (alle 10 Minuten) ----------
-- Stand je Gebiet und je Haus beim letzten Routen-Lauf
create table if not exists public.route_gebiet_stand (
  gebiet_id   bigint primary key,
  by_status   jsonb not null default '{}'::jsonb,
  erfasst_am  timestamptz not null default now()
);
create table if not exists public.route_haus_stand (
  haus_id    bigint primary key,
  gebiet_id  bigint not null,
  st         text not null default '',
  erfasst_am timestamptz not null default now()
);
-- Ein Punkt je angeklicktem Haus: wann, wo (Koordinaten), welches Ergebnis, wer.
-- Keine Adresse, kein Kundenname. Wird nach 30 Tagen automatisch gelöscht.
create table if not exists public.route_punkte (
  id         bigint generated always as identity primary key,
  nutzer_id  uuid references public.profile (id) on delete cascade,
  crm_name   text not null default '',
  zeit       timestamptz not null,
  lat        double precision not null,
  lng        double precision not null,
  status     text not null default '',
  gebiet_id  bigint,
  haus_id    bigint,
  erfasst_am timestamptz not null default now(),
  unique (haus_id, zeit)
);
create index if not exists route_punkte_zeit_idx on public.route_punkte (zeit);
alter table public.route_gebiet_stand enable row level security;
alter table public.route_haus_stand   enable row level security;
alter table public.route_punkte       enable row level security;
drop policy if exists route_lesen on public.route_punkte;
create policy route_lesen on public.route_punkte for select using (nutzer_id = auth.uid() or public.ist_admin());
grant select on public.route_punkte to authenticated;
revoke all on public.route_gebiet_stand, public.route_haus_stand, public.route_punkte from anon;
