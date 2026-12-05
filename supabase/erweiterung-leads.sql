--  Solvera Akademie – Erweiterung: Glückwunsch bei jedem neuen Lead
--  -------------------------------------------------------------------------
--  Einmal im SQL Editor ausführen (wiederholbar), NACH crm-zeitplan.sql.
--  Jede Minute fragt die Funktion crm-abgleich (Modus "leads") neue Leads ab,
--  schreibt eine Meldung und schickt eine Benachrichtigung an die Handys der
--  Admins, die sie in der Akademie aktiviert haben.

-- Geräte, die Benachrichtigungen bekommen (Web Push)
create table if not exists public.push_abos (
  id          bigint generated always as identity primary key,
  nutzer_id   uuid not null references public.profile (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  geraet      text not null default '',
  erstellt_am timestamptz not null default now()
);
alter table public.push_abos enable row level security;
drop policy if exists push_eigene on public.push_abos;
create policy push_eigene on public.push_abos for all
  using (nutzer_id = auth.uid()) with check (nutzer_id = auth.uid() and public.ist_aktiv());
grant select, insert, update, delete on public.push_abos to authenticated;
revoke all on public.push_abos from anon;

-- Zeitplan: jede Minute (übernimmt Adresse und Schlüssel vom Routen-Zeitplan)
select cron.unschedule('crm-leads') where exists (select 1 from cron.job where jobname = 'crm-leads');
select cron.schedule('crm-leads', '* * * * *',
       replace(replace(command, '"modus": "routen"', '"modus": "leads"'), '120000', '50000'))
from cron.job where jobname = 'crm-routen';

select jobname, schedule from cron.job order by jobname;
