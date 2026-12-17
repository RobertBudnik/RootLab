-- RootLab cloud accounts: Supabase Auth + per-user progress + global leaderboard.
-- Run in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- The desktop client uses only the public anon/publishable key. The service_role key is
-- never used by the client; only the delete-account edge function uses it, server-side.
--
-- Column names on the leaderboard stay Polish for backward compatibility:
--   zadania = number of solved tasks, seria = streak (days).

-- Case-insensitive nicknames so "Ala" and "ala" cannot both exist.
create extension if not exists citext;

-- --------------------------------------------------------------------------
-- profiles: one public row per user. The nick is public (leaderboard); the
-- email lives only in auth.users and is never exposed here.
-- --------------------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  nick       citext not null unique
               check (char_length(nick) between 2 and 24
                      and nick ~ '^[^[:space:][:cntrl:]]+$'),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles: public read" on public.profiles;
create policy "profiles: public read" on public.profiles
  for select to anon, authenticated using (true);

drop policy if exists "profiles: insert own" on public.profiles;
create policy "profiles: insert own" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- --------------------------------------------------------------------------
-- progress: all private learning data, keyed by the auth user id. Readable and
-- writable only by its owner. Loose size guards stop a single row from growing
-- without bound (the client also caps notes).
-- --------------------------------------------------------------------------
create table if not exists public.progress (
  id         uuid primary key references auth.users (id) on delete cascade,
  solved     jsonb   not null default '{}'::jsonb check (octet_length(solved::text)   <= 200000),
  hints      jsonb   not null default '{}'::jsonb check (octet_length(hints::text)    <= 100000),
  notes      jsonb   not null default '{}'::jsonb check (octet_length(notes::text)    <= 2000000),
  activity   jsonb   not null default '{}'::jsonb check (octet_length(activity::text) <= 200000),
  skipped    jsonb   not null default '[]'::jsonb check (octet_length(skipped::text)  <= 10000),
  tier       text    not null default 'zero' check (tier in ('zero', 'basic', 'adv')),
  onboarded  boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.progress enable row level security;

drop policy if exists "progress: read own" on public.progress;
create policy "progress: read own" on public.progress
  for select to authenticated using (id = (select auth.uid()));

drop policy if exists "progress: insert own" on public.progress;
create policy "progress: insert own" on public.progress
  for insert to authenticated with check (id = (select auth.uid()));

drop policy if exists "progress: update own" on public.progress;
create policy "progress: update own" on public.progress
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "progress: delete own" on public.progress;
create policy "progress: delete own" on public.progress
  for delete to authenticated using (id = (select auth.uid()));

-- --------------------------------------------------------------------------
-- ranking: the public leaderboard summary. One row per user, written only by
-- its owner, readable by everyone. The nick shown always comes from profiles
-- (join below), so it is the single, unique source of truth.
-- --------------------------------------------------------------------------
create table if not exists public.ranking (
  id         uuid primary key references auth.users (id) on delete cascade,
  nick       text not null check (char_length(nick) between 2 and 24),
  xp         integer not null default 0 check (xp between 0 and 20000),
  zadania    integer not null default 0 check (zadania between 0 and 2000),
  seria      integer not null default 0 check (seria between 0 and 3650),
  updated_at timestamptz not null default now()
);

create index if not exists ranking_xp_idx on public.ranking (xp desc, nick);

alter table public.ranking enable row level security;

drop policy if exists "ranking: everyone can read" on public.ranking;
create policy "ranking: everyone can read" on public.ranking
  for select to anon, authenticated using (true);

drop policy if exists "ranking: add own row" on public.ranking;
create policy "ranking: add own row" on public.ranking
  for insert to authenticated with check (id = (select auth.uid()));

drop policy if exists "ranking: change own row" on public.ranking;
create policy "ranking: change own row" on public.ranking
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "ranking: delete own row" on public.ranking;
create policy "ranking: delete own row" on public.ranking
  for delete to authenticated using (id = (select auth.uid()));

-- --------------------------------------------------------------------------
-- When a new auth user is created, set up their public profile, empty progress
-- and leaderboard rows. Runs as the definer (bypasses RLS), reads the nick and
-- tier from the sign-up metadata. A duplicate nick makes sign-up fail here,
-- which is what we want; the client checks availability first to avoid the race.
-- --------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nick text := nullif(trim(new.raw_user_meta_data ->> 'nick'), '');
  v_tier text := coalesce(new.raw_user_meta_data ->> 'tier', 'zero');
begin
  if v_nick is null then
    v_nick := 'user_' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;
  if v_tier not in ('zero', 'basic', 'adv') then
    v_tier := 'zero';
  end if;
  insert into public.profiles (id, nick) values (new.id, v_nick);
  insert into public.progress (id, tier) values (new.id, v_tier);
  insert into public.ranking (id, nick) values (new.id, v_nick)
    on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- --------------------------------------------------------------------------
-- Leaderboard query for the app: the top ten, the number of players, and the
-- place of the signed-in player (a tie = the same place). The nick always comes
-- from profiles. Rows without a profile (e.g. old anonymous rows) are dropped.
-- --------------------------------------------------------------------------
create or replace function public.ranking_widok()
returns json
language sql
stable
security invoker
set search_path = ''
as $$
  select json_build_object(
    'top', coalesce((
      select json_agg(t)
      from (
        select r.id, p.nick, r.xp, r.zadania, r.seria
        from public.ranking r
        join public.profiles p on p.id = r.id
        order by r.xp desc, p.nick asc
        limit 10
      ) t
    ), '[]'::json),
    'total', (
      select count(*)
      from public.ranking r
      join public.profiles p on p.id = r.id
    ),
    'me', (
      select json_build_object(
        'id', r.id, 'nick', p.nick, 'xp', r.xp, 'zadania', r.zadania, 'seria', r.seria,
        'pos', 1 + (select count(*) from public.ranking o where o.xp > r.xp)
      )
      from public.ranking r
      join public.profiles p on p.id = r.id
      where r.id = (select auth.uid())
    )
  );
$$;

grant execute on function public.ranking_widok() to anon, authenticated;
