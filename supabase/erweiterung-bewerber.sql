--  Solvera Akademie – Erweiterung: Bewerber von der Website
--  -------------------------------------------------------------------------
--  Einmal im SQL Editor ausführen (wiederholbar), NACH einrichtung.sql.
--
--  Das Bewerbungsformular auf bewerben.html legt jede Bewerbung direkt hier
--  ab. Die Website (ohne Anmeldung) darf nur NEUE Bewerbungen anlegen – lesen,
--  ändern und löschen dürfen ausschließlich Admins (Inhaber) in der Akademie
--  unter „Bewerber“. Zu jeder neuen Bewerbung entsteht eine Meldung.

create table if not exists public.bewerber (
  id            uuid primary key default gen_random_uuid(),
  position      text not null check (position in ('Vertriebsmitarbeiter', 'Teamleiter', 'Agenturpartner', 'Sonstiges')),
  erfahrung     text not null check (erfahrung in ('Ja', 'Nein')),
  fuehrerschein text not null check (fuehrerschein in ('Ja', 'Nein')),
  bundesland    text not null check (char_length(bundesland) between 2 and 40),
  vorname       text not null check (char_length(vorname) between 1 and 80),
  nachname      text not null check (char_length(nachname) between 1 and 80),
  telefon       text not null check (char_length(telefon) between 6 and 40),
  email         text not null check (char_length(email) between 5 and 160 and email ~* '^[^@\s]+@[^@\s]+\.[a-z]{2,}$'),
  einwilligung  boolean not null check (einwilligung),
  status        text not null default 'neu' check (status in ('neu', 'kontaktiert', 'eingeladen', 'eingestellt', 'abgesagt')),
  notiz         text not null default '',
  erstellt_am   timestamptz not null default now()
);
create index if not exists bewerber_erstellt on public.bewerber (erstellt_am desc);
-- Papierkorb: „Löschen“ in der Akademie setzt nur geloescht_am; endgültig gelöscht wird erst aus dem Papierkorb
alter table public.bewerber add column if not exists geloescht_am timestamptz;

alter table public.bewerber enable row level security;

drop policy if exists bewerber_anlegen  on public.bewerber;
drop policy if exists bewerber_lesen    on public.bewerber;
drop policy if exists bewerber_aendern  on public.bewerber;
drop policy if exists bewerber_loeschen on public.bewerber;
-- Website: nur anlegen, und nur als neue Bewerbung ohne Notiz
create policy bewerber_anlegen  on public.bewerber for insert to anon, authenticated
  with check (status = 'neu' and notiz = '');
create policy bewerber_lesen    on public.bewerber for select using (public.ist_admin());
create policy bewerber_aendern  on public.bewerber for update using (public.ist_admin()) with check (public.ist_admin());
create policy bewerber_loeschen on public.bewerber for delete using (public.ist_admin());

revoke all on public.bewerber from anon;
grant insert on public.bewerber to anon;
grant select, insert, update, delete on public.bewerber to authenticated;

-- Schutz vor doppelt abgeschickten Formularen und Massen-Einträgen
create or replace function public.bewerber_pruefen() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.bewerber
             where (lower(email) = lower(new.email) or telefon = new.telefon)
               and erstellt_am > now() - interval '10 minutes') then
    raise exception 'Diese Bewerbung ist bereits eingegangen.';
  end if;
  if (select count(*) from public.bewerber where erstellt_am > now() - interval '1 hour') >= 60 then
    raise exception 'Gerade gehen sehr viele Bewerbungen ein. Bitte versuche es später noch einmal.';
  end if;
  new.status := 'neu';
  new.notiz  := '';
  new.geloescht_am := null;
  new.erstellt_am := now();
  return new;
end $$;
drop trigger if exists bewerber_pruefen on public.bewerber;
create trigger bewerber_pruefen before insert on public.bewerber
  for each row execute function public.bewerber_pruefen();

-- Meldung für die Admins (erscheint unter „Meldungen“, per Mail falls eingerichtet)
create or replace function public.bewerber_melden() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.meldungen (art, text)
  values ('bewerbung', 'Neue Bewerbung: ' || new.vorname || ' ' || new.nachname ||
                       ' (' || new.position || ', ' || new.bundesland || ')');
  return new;
end $$;
drop trigger if exists bewerber_melden on public.bewerber;
create trigger bewerber_melden after insert on public.bewerber
  for each row execute function public.bewerber_melden();

select 'Tabelle bewerber ist eingerichtet.' as ergebnis;
