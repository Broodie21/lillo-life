begin;

create table public.lillo_backups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  snapshot jsonb not null check (
    jsonb_typeof(snapshot) = 'object'
    and (snapshot -> 'version' = '1'::jsonb) is true
  )
);

create index lillo_backups_owner_created_idx on public.lillo_backups (owner_id, created_at desc);
alter table public.lillo_backups enable row level security;

revoke all on table public.lillo_backups from public, anon, authenticated;
grant select on table public.lillo_backups to authenticated;
grant insert (snapshot) on table public.lillo_backups to authenticated;

create policy "Read own Lillo backups" on public.lillo_backups
  for select to authenticated using ((select auth.uid()) = owner_id);

create policy "Create own Lillo backups" on public.lillo_backups
  for insert to authenticated with check ((select auth.uid()) = owner_id);

commit;
