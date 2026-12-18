-- Hardening: the nick rules in the database match the app, and the leaderboard row
-- can no longer carry a nick that differs from the profile.
-- The app already requires 3-20 letters, digits, "_" or "-". The database was looser (any
-- character but whitespace), so a client that talks to the API directly could store markup.
-- NOT VALID: the rule applies to every new or changed row and does not fail on old rows.

alter table public.profiles drop constraint if exists profiles_nick_check;
alter table public.profiles add constraint profiles_nick_check
  check (char_length(nick) between 3 and 20
         and nick ~ '^[^[:space:][:cntrl:]]+$'
         and nick !~ '[<>"''&`\\/]') not valid;

-- ranking.nick always comes from profiles, whatever the client sends.
create or replace function public.ranking_take_nick()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select p.nick::text into new.nick from public.profiles p where p.id = new.id;
  if new.nick is null then
    raise exception 'no profile for this user';
  end if;
  return new;
end;
$$;

drop trigger if exists ranking_take_nick on public.ranking;
create trigger ranking_take_nick
  before insert or update on public.ranking
  for each row execute function public.ranking_take_nick();

-- Keep the ranking row in step when a nick changes.
create or replace function public.profile_nick_to_ranking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.ranking set nick = new.nick::text where id = new.id and nick is distinct from new.nick::text;
  return new;
end;
$$;

drop trigger if exists profile_nick_to_ranking on public.profiles;
create trigger profile_nick_to_ranking
  after update of nick on public.profiles
  for each row execute function public.profile_nick_to_ranking();

-- Nobody calls these two directly.
revoke execute on function public.ranking_take_nick() from public, anon, authenticated;
revoke execute on function public.profile_nick_to_ranking() from public, anon, authenticated;
