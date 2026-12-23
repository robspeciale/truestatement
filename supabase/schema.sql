-- Run this in a free Supabase project if you want the optional encrypted online copy
-- and email/password sign-in. The app works fully offline without it.
-- The server only ever stores ciphertext, hashes, and auth.uid() → vault_id links.
-- Account password (Supabase Auth) is not the vault passphrase. A password reset
-- cannot decrypt sealed records.
-- Direct REST as `authenticated` or `anon` is denied (403). Reads/writes go
-- through /api/sync with the server secret key (service_role), which bypasses RLS.

create table if not exists public.vault_snapshots (
  vault_id uuid primary key,
  storage_path text not null,
  updated_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete cascade
);

create table if not exists public.vault_auth (
  vault_id uuid primary key,
  token_hash text not null,
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete cascade
);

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

-- Zero client policies. PostgREST as authenticated/anon cannot select, insert, or update.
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

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vault-backups', 'vault-backups', false, 33554432, '{application/json}')
on conflict (id) do update
set file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Access is through the Next.js /api/sync route using the secret key after a
-- verified Supabase session. Do not expose SUPABASE_SECRET_KEY or
-- SUPABASE_SERVICE_ROLE_KEY to the browser.
