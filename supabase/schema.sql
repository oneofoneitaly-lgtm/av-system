-- ============================================================
--  A.V. SYSTEM s.r.l. - Schema database (Supabase / Postgres)
--  Incolla TUTTO questo file in Supabase > SQL Editor > Run
-- ============================================================

-- Profili utente (ruolo: admin | segreteria | tecnico)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'tecnico' check (role in ('admin','segreteria','tecnico')),
  created_at timestamptz not null default now()
);

-- Il primo utente che si registra diventa admin, gli altri tecnici
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)),
          case when (select count(*) from public.profiles) = 0 then 'admin' else 'tecnico' end);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

-- Tabelle dati (stessa forma: id + documento json + data ultima modifica)
do $$
declare t text;
begin
  foreach t in array array['clients','boilers','interventions','deadlines','parts','contracts','settings']
  loop
    execute format('create table if not exists public.%I (
      id text primary key,
      data jsonb not null default ''{}''::jsonb,
      deleted boolean not null default false,
      updated_at timestamptz not null default now(),
      updated_by uuid default auth.uid()
    )', t);
    execute format('create index if not exists %I on public.%I (updated_at)', t||'_upd', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create or replace function public.touch_row() returns trigger
language plpgsql as $$
begin new.updated_at = now(); new.updated_by = auth.uid(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['clients','boilers','interventions','deadlines','parts','contracts','settings']
  loop
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before insert or update on public.%I for each row execute function public.touch_row()', t);
  end loop;
end $$;

-- Sicurezza (RLS): serve essere loggati. Contratti e impostazioni solo admin/segreteria.
do $$
declare t text;
begin
  foreach t in array array['clients','boilers','interventions','deadlines','parts']
  loop
    execute format('drop policy if exists "all_auth" on public.%I', t);
    execute format('create policy "all_auth" on public.%I for all to authenticated using (true) with check (true)', t);
  end loop;
  foreach t in array array['contracts','settings']
  loop
    execute format('drop policy if exists "read_auth" on public.%I', t);
    execute format('drop policy if exists "write_staff" on public.%I', t);
    execute format('create policy "read_auth" on public.%I for select to authenticated using (true)', t);
    execute format('create policy "write_staff" on public.%I for all to authenticated using (public.my_role() in (''admin'',''segreteria'')) with check (public.my_role() in (''admin'',''segreteria''))', t);
  end loop;
end $$;

alter table public.profiles enable row level security;
drop policy if exists "profiles_read" on public.profiles;
drop policy if exists "profiles_admin_write" on public.profiles;
create policy "profiles_read" on public.profiles for select to authenticated using (true);
create policy "profiles_admin_write" on public.profiles for update to authenticated
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

-- Aggiornamenti in tempo reale (web <-> Android)
do $$
declare t text;
begin
  foreach t in array array['clients','boilers','interventions','deadlines','parts','contracts','settings']
  loop
    begin execute format('alter publication supabase_realtime add table public.%I', t);
    exception when others then null; end;
  end loop;
end $$;

-- Archivio foto e backup (privati)
insert into storage.buckets (id, name, public) values ('photos','photos',false) on conflict do nothing;
insert into storage.buckets (id, name, public) values ('backups','backups',false) on conflict do nothing;

drop policy if exists "photos_rw" on storage.objects;
create policy "photos_rw" on storage.objects for all to authenticated
  using (bucket_id = 'photos') with check (bucket_id = 'photos');
drop policy if exists "backups_admin" on storage.objects;
create policy "backups_admin" on storage.objects for all to authenticated
  using (bucket_id = 'backups' and public.my_role() in ('admin','segreteria'))
  with check (bucket_id = 'backups' and public.my_role() in ('admin','segreteria'));

-- Permessi API per gli utenti loggati (anon non ha accesso)
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on all tables in schema public from anon;
