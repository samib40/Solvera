-- Jarvis: Briefings (E-Mails, Kalender), die die geplanten Claude-Aufgaben schreiben.
-- Nur Admins dürfen lesen; geschrieben wird mit Dienstrechten.
create table if not exists public.jarvis_briefings (
  id bigint generated always as identity primary key,
  art text not null default 'update',          -- 'morgen' | 'abend' | 'update'
  erstellt_am timestamptz not null default now(),
  text text not null default '',               -- zum Vorlesen (kurz, gesprochen)
  daten jsonb not null default '{}'::jsonb      -- { termine:[{tag,von,bis,titel,ort}], mails:{wichtig:[{von,betreff,worum,todo}], info:[..], werbung:n} }
);
alter table public.jarvis_briefings enable row level security;
drop policy if exists "jarvis lesen" on public.jarvis_briefings;
create policy "jarvis lesen" on public.jarvis_briefings for select
  using (exists (select 1 from public.profile p where p.id = auth.uid() and p.rolle = 'admin'));
create index if not exists jarvis_briefings_zeit on public.jarvis_briefings (erstellt_am desc);
