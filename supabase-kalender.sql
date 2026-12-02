-- Kör i Supabase -> SQL Editor (efter supabase.sql).
-- Rör inte app_users eller projects, så du kan köra den utan att tappa något.

create table if not exists public.events (
  id          bigint generated always as identity primary key,
  user_id     bigint not null references public.app_users(id) on delete cascade,
  title       text not null default '',
  event_date  date not null,
  all_day     boolean not null default false,
  start_time  text not null default '',            -- "HH:MM" eller tom
  end_time    text not null default '',            -- "HH:MM" eller tom
  category    text not null default 'privat',      -- jobb, privat, skola, tran, ovr
  recur       text not null default '',            -- '', 'w' (vecka), 'm' (månad), 'y' (år)
  note        text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists events_user_idx on public.events (user_id);

-- Samma upplägg som övriga tabeller: RLS på utan policies, bara servern (service_role) kommer åt den.
alter table public.events enable row level security;

grant all on table public.events to service_role;
grant usage, select on all sequences in schema public to service_role;
