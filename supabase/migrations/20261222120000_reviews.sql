-- Daily reviews (app 1.19.2 and newer) are part of the private progress row.
-- Without this column the API refuses the whole row, so 1.19.2 can neither sync nor sign in.
alter table public.progress
  add column if not exists reviews jsonb not null default '{}'::jsonb
  check (octet_length(reviews::text) <= 200000);

-- The API keeps a copy of the table layout; refresh it at once.
notify pgrst, 'reload schema';
