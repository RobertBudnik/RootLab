-- Ranking globalny RootLab. Wklej całość w Supabase: SQL Editor → New query → Run.
-- Potem: Authentication → Sign In / Providers → włącz „Allow anonymous sign-ins”.
--
-- Każda instalacja (każde konto lokalne) loguje się anonimowo i może zapisać, zmienić
-- i usunąć tylko swój wiersz. Czytać ranking może każdy. Aplikacja używa wyłącznie
-- klucza anon; klucza service_role nigdzie nie wpisuj.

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

drop policy if exists "ranking: odczyt dla wszystkich" on public.ranking;
create policy "ranking: odczyt dla wszystkich" on public.ranking
  for select to anon, authenticated using (true);

drop policy if exists "ranking: dodanie swojego wiersza" on public.ranking;
create policy "ranking: dodanie swojego wiersza" on public.ranking
  for insert to authenticated with check (id = (select auth.uid()));

drop policy if exists "ranking: zmiana swojego wiersza" on public.ranking;
create policy "ranking: zmiana swojego wiersza" on public.ranking
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "ranking: usunięcie swojego wiersza" on public.ranking;
create policy "ranking: usunięcie swojego wiersza" on public.ranking
  for delete to authenticated using (id = (select auth.uid()));

-- Jedno zapytanie dla ekranu rankingu: pierwsza dziesiątka, liczba graczy
-- i miejsce zalogowanego gracza (remis = to samo miejsce).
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
