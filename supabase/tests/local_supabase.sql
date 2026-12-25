-- The parts of Supabase our migrations expect, for a plain Postgres. Only
-- tests/run.sh uses it. NEVER run it in Supabase, which has its own.

do $$
begin
  -- Roles belong to the whole server, so they may be there from an earlier run
  if not exists (select from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end;
$$;

create schema auth;
create schema extensions;
grant usage on schema auth, extensions, public to anon, authenticated, service_role;

create table auth.users (id uuid primary key, email text);

-- The signed-in user: the tests set request.jwt.claims, as Supabase does
create function auth.uid() returns uuid
language sql stable
as $$ select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid $$;
grant execute on function auth.uid() to public;

do $$
begin
  execute format('alter database %I set search_path = "$user", public, extensions', current_database());
end;
$$;
