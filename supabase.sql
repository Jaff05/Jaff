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

-- Ge servern (service_role) behörighet. Krävs i nyare Supabase-projekt.
grant usage on schema public to service_role;
grant all on table public.app_users to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Exempelanvändare – byt gärna direkt i Table Editor
insert into public.app_users (username, password) values ('admin', 'byt-mig');
