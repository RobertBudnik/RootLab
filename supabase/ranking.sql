-- RootLab global leaderboard. Paste everything in Supabase: SQL Editor → New query → Run.
-- Then: Authentication → Sign In / Providers → turn on “Allow anonymous sign-ins”.
--
-- Every installation (every local account) signs in anonymously and can add, change
-- and delete only its own row. Everyone can read the leaderboard. The app uses only
-- the anon key; never enter the service_role key anywhere.
-- Column names are Polish: zadania = tasks, seria = streak.

create table if not exists public.ranking (
  id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  nick text not null check (char_length(nick) between 2 and 24),
  xp integer not null default 0 check (xp between 0 and 20000),
  zadania integer not null default 0 check (zadania between 0 and 2000),
  seria integer not null default 0 check (seria between 0 and 3650),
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
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "ranking: delete own row" on public.ranking;
create policy "ranking: delete own row" on public.ranking
  for delete to authenticated using (id = (select auth.uid()));

-- One query for the leaderboard screen: the top ten, the number of players
-- and the place of the signed-in player (a tie = the same place).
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
        select id, nick, xp, zadania, seria
        from public.ranking
        order by xp desc, nick asc
        limit 10
      ) t
    ), '[]'::json),
    'total', (select count(*) from public.ranking),
    'me', (
      select json_build_object(
        'id', r.id, 'nick', r.nick, 'xp', r.xp, 'zadania', r.zadania, 'seria', r.seria,
        'pos', 1 + (select count(*) from public.ranking o where o.xp > r.xp)
      )
      from public.ranking r
      where r.id = (select auth.uid())
    )
  );
$$;

grant execute on function public.ranking_widok() to anon, authenticated;
