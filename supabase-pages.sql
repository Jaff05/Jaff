-- GitHub Pages-versionen: kör i Supabase -> SQL Editor.
-- Gör det EFTER att du har skapat användarna under Authentication -> Users (se README).
-- Skriptet går att köra flera gånger. Det tar inte bort något.

-- 1. Varje rad får en ägare från Supabase Auth. Nya rader får inloggad användare automatiskt.
alter table public.projects add column if not exists owner uuid references auth.users(id) on delete cascade;
alter table public.events   add column if not exists owner uuid references auth.users(id) on delete cascade;
alter table public.projects alter column owner set default auth.uid();
alter table public.events   alter column owner set default auth.uid();

-- Den gamla kopplingen till app_users behövs inte längre för nya rader.
alter table public.projects alter column user_id drop not null;
alter table public.events   alter column user_id drop not null;

create index if not exists projects_owner_idx on public.projects (owner);
create index if not exists events_owner_idx   on public.events (owner);

-- 2. Flytta befintliga projekt och händelser till de nya kontona.
--    Matchar app_users.username mot det som står före @ i Auth-användarens e-post.
update public.projects p set owner = au.id
  from public.app_users u join auth.users au on lower(split_part(au.email, '@', 1)) = lower(u.username)
 where p.user_id = u.id and p.owner is null;

update public.events e set owner = au.id
  from public.app_users u join auth.users au on lower(split_part(au.email, '@', 1)) = lower(u.username)
 where e.user_id = u.id and e.owner is null;

-- 3. RLS: inloggade användare når bara sina egna rader. Utloggade når ingenting.
alter table public.projects enable row level security;
alter table public.events   enable row level security;

drop policy if exists "egna projekt" on public.projects;
create policy "egna projekt" on public.projects for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());

drop policy if exists "egna händelser" on public.events;
create policy "egna händelser" on public.events for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());

grant select, insert, update, delete on public.projects, public.events to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke all on public.projects, public.events from anon;

-- 4. Regler som servern tidigare kontrollerade (gäller nya och ändrade rader).
alter table public.projects drop constraint if exists projects_falt_ok;
alter table public.projects add constraint projects_falt_ok check (
  char_length(title) <= 120 and char_length(description) <= 2000
  and jsonb_typeof(goals) = 'array' and jsonb_array_length(goals) <= 50
  and abs(x) <= 1e6 and abs(y) <= 1e6
) not valid;

alter table public.events drop constraint if exists events_falt_ok;
alter table public.events add constraint events_falt_ok check (
  char_length(title) between 1 and 120 and char_length(note) <= 500
  and category in ('jobb', 'privat', 'skola', 'tran', 'ovr')
  and recur in ('', 'w', 'm', 'y')
  and start_time ~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$'
  and end_time   ~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$'
) not valid;

-- 5. Kontroll: rader som inte fick någon ägare (ska vara 0 och 0).
select
  (select count(*) from public.projects where owner is null) as projekt_utan_agare,
  (select count(*) from public.events   where owner is null) as handelser_utan_agare;

-- När allt fungerar kan du ta bort den gamla användartabellen med lösenord i klartext:
-- alter table public.projects drop column user_id;
-- alter table public.events   drop column user_id;
-- drop table public.app_users;
