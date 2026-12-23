-- Idempotent: link auth.users to vaults and deny all client PostgREST access.
-- Apply in the Supabase SQL editor after pulling this change.
-- Account password ≠ vault passphrase. Resetting Auth cannot decrypt records.
-- Direct REST as `authenticated` or `anon` is denied (403). Reads/writes go
-- through /api/sync with the server secret key (service_role), which bypasses RLS.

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

drop policy if exists vault_snapshots_select on public.vault_snapshots;
drop policy if exists vault_snapshots_insert on public.vault_snapshots;
drop policy if exists vault_snapshots_update on public.vault_snapshots;
drop policy if exists vault_auth_select on public.vault_auth;
drop policy if exists vault_auth_insert on public.vault_auth;
drop policy if exists vault_auth_update on public.vault_auth;
drop policy if exists vault_owners_select on public.vault_owners;
drop policy if exists vault_owners_insert on public.vault_owners;

revoke all on table public.vault_owners, public.vault_auth, public.vault_snapshots from authenticated;
revoke all on table public.vault_owners, public.vault_auth, public.vault_snapshots from anon;
grant all on table public.vault_owners, public.vault_auth, public.vault_snapshots to service_role;
