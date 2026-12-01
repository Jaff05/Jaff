-- Kör i Supabase -> SQL Editor
create table if not exists public.app_users (
  id            bigint generated always as identity primary key,
  username_hash text not null unique,   -- HMAC-SHA256 av användarnamnet
  password_hash text not null,          -- bcrypt av lösenordet
  created_at    timestamptz not null default now()
);

-- Slå på RLS utan policies: ingen kan läsa tabellen via publika nyckeln.
-- Bara servern (service_role) kommer åt den.
alter table public.app_users enable row level security;
