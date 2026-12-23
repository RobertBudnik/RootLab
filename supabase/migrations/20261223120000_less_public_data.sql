-- Less public data: anyone with the public key could read when each account was created and
-- when each player was last active. The app never needed either of them.
-- Old migrations are not changed; run this one after them.

-- profiles: only the id and the nick can be read. The id is needed to check whether a nick is
-- free and to join the leaderboard. The row policy "profiles: public read" stays.
revoke select on public.profiles from anon, authenticated;
grant select (id, nick) on public.profiles to anon, authenticated;

-- ranking: without an account the time of the last change is hidden. A signed-in user keeps the
-- table-wide right, because the app writes its own row as an upsert that includes updated_at.
revoke select on public.ranking from anon;
grant select (id, nick, xp, zadania, seria) on public.ranking to anon;

-- Signed-in users can still read updated_at of other players, so it is kept only to the day.
create or replace function public.ranking_day_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := date_trunc('day', now());
  return new;
end;
$$;

drop trigger if exists ranking_day_only on public.ranking;
create trigger ranking_day_only
  before insert or update on public.ranking
  for each row execute function public.ranking_day_only();

-- Rows without a profile (old anonymous ones) are left out: ranking_take_nick refuses to touch them.
update public.ranking r set updated_at = r.updated_at
where exists (select 1 from public.profiles p where p.id = r.id);

revoke execute on function public.ranking_day_only() from public, anon, authenticated;

notify pgrst, 'reload schema';
