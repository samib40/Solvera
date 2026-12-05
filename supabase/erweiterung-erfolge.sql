--  Solvera Akademie – Erweiterung: Erfolgs-Benachrichtigung (Wochenverdienst)
--  -------------------------------------------------------------------------
--  Einmal im SQL Editor ausführen (wiederholbar), NACH erweiterung-leads.sql.
--  Der stündliche CRM-Abgleich rechnet je Partner die qualifizierten Leads der
--  laufenden Woche (Mo–So) hoch: 70 € netto + 19 % = 83,30 € brutto je Lead.
--  Ab 2.000 € (danach alle 500 €) gibt es einmal einen Glückwunsch in der App
--  und aufs Handy.

create table if not exists public.erfolge (
  id           bigint generated always as identity primary key,
  nutzer_id    uuid not null references public.profile (id) on delete cascade,
  woche        date not null,            -- Montag der Woche
  stufe        int not null,             -- 2000, 2500, 3000 …
  betrag       numeric(10,2) not null,   -- brutto
  leads        int not null,             -- qualifizierte Leads der Woche
  erstellt_am  timestamptz not null default now(),
  gesehen_am   timestamptz,
  unique (nutzer_id, woche, stufe)
);
alter table public.erfolge enable row level security;
drop policy if exists erfolge_lesen on public.erfolge;
create policy erfolge_lesen on public.erfolge for select
  using (nutzer_id = auth.uid() or public.ist_admin());
grant select on public.erfolge to authenticated;
revoke all on public.erfolge from anon;

create or replace function public.erfolg_gesehen(erfolg bigint)
returns void language sql security definer set search_path = public as $$
  update public.erfolge set gesehen_am = now()
  where id = erfolg and nutzer_id = auth.uid() and gesehen_am is null;
$$;
revoke all on function public.erfolg_gesehen(bigint) from public, anon;
grant execute on function public.erfolg_gesehen(bigint) to authenticated;

-- Aufschlüsselung (eigene Leads, Team-Leads, Sätze)
alter table public.erfolge add column if not exists details jsonb not null default '{}'::jsonb;

-- Abweichende Vergütung: Moenis Manai 100 € je eigenem + 14 € je Team-Lead (netto)
insert into public.einstellungen (schluessel, wert)
select 'provision', jsonb_build_object(id::text, jsonb_build_object('netto', 100, 'team_netto', 14))
from public.profile where lower(email) = 'manai@solvera-sales.de'
on conflict (schluessel) do update set wert = public.einstellungen.wert || excluded.wert;
