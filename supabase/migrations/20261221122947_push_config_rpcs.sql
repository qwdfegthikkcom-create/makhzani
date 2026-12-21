
create or replace function public.push_config_get() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from private.config where key like 'vapid_%';
$$;
create or replace function public.push_config_set(p_public text, p_private text) returns void
language sql security definer set search_path = '' as $$
  insert into private.config(key, value) values ('vapid_public', p_public), ('vapid_private', p_private)
  on conflict (key) do nothing;
$$;
revoke execute on function public.push_config_get() from public, anon, authenticated;
revoke execute on function public.push_config_set(text, text) from public, anon, authenticated;
grant execute on function public.push_config_get() to service_role;
grant execute on function public.push_config_set(text, text) to service_role;

-- المفتاح العام فقط للتطبيق
create or replace function public.get_vapid_public_key() returns text
language sql stable security definer set search_path = '' as $$
  select value from private.config where key = 'vapid_public';
$$;
revoke execute on function public.get_vapid_public_key() from public, anon;
grant execute on function public.get_vapid_public_key() to authenticated;

insert into private.config(key, value) values
  ('push_url', 'https://pbprckkajrschcvxdhvw.supabase.co/functions/v1/send-push');

