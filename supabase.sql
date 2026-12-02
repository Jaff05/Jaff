-- Kör i Supabase -> SQL Editor
-- OBS: tar bort den gamla tabellen (de hashade användarna fungerar inte längre).
drop table if exists public.app_users;

create table public.app_users (
  id         bigint generated always as identity primary key,
  username   text not null,          -- vanlig text, ändras fritt i Table Editor
  password   text not null,          -- vanlig text, ändras fritt i Table Editor
  created_at timestamptz not null default now()
);

-- Unikt användarnamn oavsett stora/små bokstäver
create unique index app_users_username_key on public.app_users (lower(username));

-- RLS på utan policies: ingen kommer åt tabellen via publika (anon) nyckeln.
-- Bara servern med service_role-nyckeln läser den.
alter table public.app_users enable row level security;

-- Exempelanvändare – byt gärna direkt i Table Editor
insert into public.app_users (username, password) values ('admin', 'byt-mig');
