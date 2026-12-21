-- بدائل بسيطة لأجزاء Supabase حتى تشتغل الـmigrations على PostgreSQL عادي (للاختبار فقط)
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role app_owner login createrole bypassrls;
grant anon, authenticated to app_owner;
grant create on database :"DBNAME" to app_owner;
alter schema public owner to app_owner;
grant usage on schema public to anon, authenticated, service_role;

create schema extensions authorization app_owner;
create extension pgcrypto with schema extensions;
create schema auth authorization app_owner;
create schema net authorization app_owner;
create schema cron authorization app_owner;
create publication supabase_realtime;
alter publication supabase_realtime owner to app_owner;

set role app_owner;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as $$ select 1::bigint $$;
create function cron.schedule(text, text, text) returns bigint language sql as $$ select 1::bigint $$;
