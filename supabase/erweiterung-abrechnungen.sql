-- =========================================================================
--  Solvera Akademie – Erweiterung: Provisionsabrechnungen
--  -------------------------------------------------------------------------
--  Einmal im SQL Editor ausführen (wiederholbar), NACH einrichtung.sql.
--  Der Admin lädt je Partner eine Abrechnung (PDF/Bild) hoch. Nur dieser
--  Partner und Admins können sie sehen. Dateien liegen im privaten Bucket
--  "abrechnungen" unter <nutzer_id>/…, Abruf nur über kurzlebige Links.
-- =========================================================================

create table if not exists public.abrechnungen (
  id           uuid primary key default gen_random_uuid(),
  nutzer_id    uuid not null references public.profile (id) on delete cascade,
  zeitraum     text not null default '',      -- z. B. "2026-11"
  titel        text not null default '',
  betrag       numeric(12,2),
  notiz        text not null default '',
  datei_pfad   text not null,
  datei_name   text not null default '',
  groesse      bigint,
  erstellt_am  timestamptz not null default now(),
  gesehen_am   timestamptz
);
create index if not exists abrechnungen_nutzer_idx on public.abrechnungen (nutzer_id, erstellt_am desc);

alter table public.abrechnungen enable row level security;
drop policy if exists abrechnungen_lesen on public.abrechnungen;
create policy abrechnungen_lesen on public.abrechnungen for select
  using (public.ist_admin() or (nutzer_id = auth.uid() and public.ist_aktiv()));
drop policy if exists abrechnungen_admin on public.abrechnungen;
create policy abrechnungen_admin on public.abrechnungen for all
  using (public.ist_admin()) with check (public.ist_admin());
grant select, insert, update, delete on public.abrechnungen to authenticated;
revoke all on public.abrechnungen from anon;

-- Partner öffnet seine Abrechnung: "gesehen" setzen und dem Admin melden (nur beim ersten Mal)
create or replace function public.abrechnung_gesehen(abrechnung uuid)
returns void language plpgsql security definer set search_path = public as $$
declare a public.abrechnungen%rowtype; n text;
begin
  select * into a from public.abrechnungen where id = abrechnung and nutzer_id = auth.uid();
  if not found or a.gesehen_am is not null then return; end if;
  update public.abrechnungen set gesehen_am = now() where id = abrechnung;
  select trim(vorname || ' ' || nachname) into n from public.profile where id = auth.uid();
  insert into public.meldungen (art, nutzer_id, text)
  values ('abrechnung', auth.uid(), coalesce(n, 'Ein Partner') || ' hat die Provisionsabrechnung ' ||
          coalesce(nullif(a.titel, ''), nullif(a.zeitraum, ''), a.datei_name) || ' geöffnet.');
end $$;
revoke all on function public.abrechnung_gesehen(uuid) from public, anon;
grant execute on function public.abrechnung_gesehen(uuid) to authenticated;

-- Privater Speicher
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('abrechnungen', 'abrechnungen', false, 26214400,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/heic',
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists abrechnung_ansehen on storage.objects;
drop policy if exists abrechnung_hochladen on storage.objects;
drop policy if exists abrechnung_aendern on storage.objects;
drop policy if exists abrechnung_loeschen on storage.objects;
create policy abrechnung_ansehen on storage.objects for select
  using (bucket_id = 'abrechnungen' and (public.ist_admin()
         or (public.ist_aktiv() and (storage.foldername(name))[1] = auth.uid()::text)));
create policy abrechnung_hochladen on storage.objects for insert
  with check (bucket_id = 'abrechnungen' and public.ist_admin());
create policy abrechnung_aendern on storage.objects for update
  using (bucket_id = 'abrechnungen' and public.ist_admin());
create policy abrechnung_loeschen on storage.objects for delete
  using (bucket_id = 'abrechnungen' and public.ist_admin());
