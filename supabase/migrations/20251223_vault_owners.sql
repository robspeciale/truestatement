-- Idempotent: link auth.users to vaults and tighten RLS.
-- Apply in the Supabase SQL editor after pulling this change.
-- Account password ≠ vault passphrase. Resetting Auth cannot decrypt records.

alter table public.vault_snapshots
  add column if not exists user_id uuid references auth.users (id) on delete cascade;

alter table public.vault_auth
  add column if not exists user_id uuid references auth.users (id) on delete cascade;

create table if not exists public.vault_owners (
  user_id uuid primary key references auth.users (id) on delete cascade,
  vault_id uuid not null unique,
  created_at timestamptz not null default now()
);

create index if not exists vault_snapshots_user_id_idx on public.vault_snapshots (user_id);
create index if not exists vault_auth_user_id_idx on public.vault_auth (user_id);

alter table public.vault_snapshots enable row level security;
alter table public.vault_auth enable row level security;
alter table public.vault_owners enable row level security;

grant select, insert, update on table public.vault_snapshots to authenticated;
grant select, insert, update on table public.vault_auth to authenticated;
grant select, insert on table public.vault_owners to authenticated;
revoke all on table public.vault_snapshots from anon;
revoke all on table public.vault_auth from anon;
revoke all on table public.vault_owners from anon;

drop policy if exists vault_snapshots_select on public.vault_snapshots;
drop policy if exists vault_snapshots_insert on public.vault_snapshots;
drop policy if exists vault_snapshots_update on public.vault_snapshots;
drop policy if exists vault_auth_select on public.vault_auth;
drop policy if exists vault_auth_insert on public.vault_auth;
drop policy if exists vault_auth_update on public.vault_auth;
drop policy if exists vault_owners_select on public.vault_owners;
drop policy if exists vault_owners_insert on public.vault_owners;

create policy vault_snapshots_select on public.vault_snapshots
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy vault_snapshots_insert on public.vault_snapshots
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy vault_snapshots_update on public.vault_snapshots
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy vault_auth_select on public.vault_auth
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy vault_auth_insert on public.vault_auth
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy vault_auth_update on public.vault_auth
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy vault_owners_select on public.vault_owners
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy vault_owners_insert on public.vault_owners
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
