-- Kör i Supabase -> SQL Editor (efter supabase.sql).
-- Rör inte app_users, så du kan köra den utan att tappa användare.

create table if not exists public.projects (
  id          bigint generated always as identity primary key,
  user_id     bigint not null references public.app_users(id) on delete cascade,
  title       text not null default '',
  description text not null default '',
  x           double precision not null default 0,   -- position på nodytan
  y           double precision not null default 0,
  goals       jsonb not null default '[]'::jsonb,    -- [{id, text, done}]
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists projects_user_idx on public.projects (user_id);

-- Samma upplägg som app_users: RLS på utan policies, bara servern (service_role) kommer åt den.
alter table public.projects enable row level security;

grant all on table public.projects to service_role;
grant usage, select on all sequences in schema public to service_role;
