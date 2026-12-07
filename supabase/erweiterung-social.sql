-- Social-Media-Zahlen (Instagram + TikTok), befüllt von den geplanten Aufgaben über Windsor.ai
create table if not exists public.social_posts (
  plattform text not null,              -- 'instagram' | 'tiktok'
  post_id text not null,
  veroeffentlicht_am timestamptz,
  typ text,                             -- REEL, VIDEO, IMAGE, CAROUSEL_ALBUM …
  text text default '',
  link text,
  dauer_s numeric,
  aufrufe bigint, reichweite bigint, likes bigint, kommentare bigint,
  shares bigint, gespeichert bigint, neue_follower bigint, profilaufrufe bigint,
  schnitt_s numeric,                    -- durchschnittliche Wiedergabezeit in Sekunden
  voll_rate numeric,                    -- TikTok: Anteil komplett angesehen (%)
  skip_rate numeric,                    -- Instagram: Anteil in den ersten 3 s weggewischt (%)
  aktualisiert_am timestamptz not null default now(),
  primary key (plattform, post_id)
);
alter table public.social_posts enable row level security;
drop policy if exists "social lesen" on public.social_posts;
create policy "social lesen" on public.social_posts for select
  using (exists (select 1 from public.profile p where p.id = auth.uid() and p.rolle = 'admin'));
create index if not exists social_posts_zeit on public.social_posts (veroeffentlicht_am desc);
