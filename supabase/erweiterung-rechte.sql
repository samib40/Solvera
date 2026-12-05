--  Solvera Akademie – Erweiterung: Zusatzrechte für einzelne Partner
--  -------------------------------------------------------------------------
--  Einmal im SQL Editor ausführen (wiederholbar), NACH erweiterung-crm.sql.
--  Ein Partner kann zusätzlich "team" (Team-Leistung) und/oder "routen"
--  (Routen aller Mitarbeiter) sehen. Vergeben im Admin-Bereich beim Partner.

alter table public.profile add column if not exists rechte text[] not null default '{}';

-- Partner dürfen sich ihre Rechte nicht selbst geben
create or replace function public.profil_schuetzen() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.ist_admin() then
    new.rolle  := old.rolle;
    new.status := old.status;
    new.email  := old.email;
    new.rechte := old.rechte;
  end if;
  return new;
end $$;

create or replace function public.darf(recht text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.ist_admin() or exists (
    select 1 from public.profile
    where id = auth.uid() and status = 'aktiv' and recht = any(rechte));
$$;
grant execute on function public.darf(text) to authenticated;

-- Namen der Mitarbeiter für Team/Routen (ohne E-Mail und Telefon)
create or replace function public.team_profile()
returns table (id uuid, vorname text, nachname text, region text, rolle text, status text, crm_name text)
language sql stable security definer set search_path = public as $$
  select p.id, p.vorname, p.nachname, p.region, p.rolle, p.status, p.crm_name
  from public.profile p
  where public.darf('team') or public.darf('routen');
$$;
revoke all on function public.team_profile() from public, anon;
grant execute on function public.team_profile() to authenticated;

drop policy if exists crm_zahlen_lesen on public.crm_zahlen;
create policy crm_zahlen_lesen on public.crm_zahlen for select
  using (nutzer_id = auth.uid() or public.darf('team'));
drop policy if exists tueren_lesen on public.tueren;
create policy tueren_lesen on public.tueren for select
  using (nutzer_id = auth.uid() or public.darf('team'));
drop policy if exists route_lesen on public.route_punkte;
create policy route_lesen on public.route_punkte for select
  using (nutzer_id = auth.uid() or public.darf('routen'));

-- Monis Manai: Team und Routen
update public.profile set rechte = array['team', 'routen']
where lower(email) = 'manai@solvera-sales.de';

select vorname, nachname, rechte from public.profile where rechte <> '{}';
