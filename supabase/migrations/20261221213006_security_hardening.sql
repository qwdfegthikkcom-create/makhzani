-- تقوية الأمان: صلاحيات أقل + مساعد ذكي بدور قراءة محدود + سجل لتعديلات الإدارة

-- ===== 1) سجل الحركات: المدير يرسل أعمدة محددة فقط =====
-- قبلها كان يگدر يرسل by_staff_id و actor_name ويسجل حركة باسم موظف، أو يعبث بـ reversed_by.
revoke insert on public.movements from authenticated;
grant insert (restaurant_id, item_id, type, qty, reason, note, unit_cost, client_id) on public.movements to authenticated;

-- ===== 2) صلاحيات زايدة تنطيها Supabase تلقائياً (TRUNCATE ما تمر على RLS) =====
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;
revoke all on public.item_stock from anon, authenticated;
grant select on public.item_stock to authenticated;

-- ===== 3) سجل تعديلات صاحب المنصة =====
create table public.admin_audit_log (
  id bigint generated always as identity primary key,
  admin_id uuid default auth.uid(),
  action text not null,
  restaurant_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.admin_audit_log(restaurant_id, created_at desc);
alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated;

create or replace function public.admin_set_subscription(p_restaurant_id uuid, p_plan text default null, p_add_days int default null,
  p_ends_at timestamptz default null, p_is_active boolean default null) returns public.restaurants
language plpgsql security definer set search_path = '' as $$
declare v_old public.restaurants; v_r public.restaurants;
begin
  if not private.is_platform_admin() then raise exception 'غير مسموح'; end if;
  if p_plan is not null and p_plan not in ('trial','monthly','yearly','lifetime','founder') then raise exception 'خطة غير معروفة'; end if;
  select * into v_old from public.restaurants where id = p_restaurant_id for update;
  if v_old.id is null then raise exception 'المطعم غير موجود'; end if;
  update public.restaurants set
    plan = coalesce(p_plan, plan),
    subscription_ends_at = case
      when p_ends_at is not null then p_ends_at
      when p_add_days is not null then greatest(subscription_ends_at, now()) + make_interval(days => p_add_days)
      else subscription_ends_at end,
    is_active = coalesce(p_is_active, is_active)
  where id = p_restaurant_id returning * into v_r;
  insert into public.admin_audit_log(action, restaurant_id, details) values ('set_subscription', v_r.id, jsonb_build_object(
    'before', jsonb_build_object('plan', v_old.plan, 'subscription_ends_at', v_old.subscription_ends_at, 'is_active', v_old.is_active),
    'after', jsonb_build_object('plan', v_r.plan, 'subscription_ends_at', v_r.subscription_ends_at, 'is_active', v_r.is_active)));
  return v_r;
end $$;

create or replace function public.admin_unlock_staff(p_staff_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_rid uuid;
begin
  if not private.is_platform_admin() then raise exception 'غير مسموح'; end if;
  update public.staff set failed_attempts = 0, locked_until = null where id = p_staff_id returning restaurant_id into v_rid;
  if v_rid is null then raise exception 'الموظف غير موجود'; end if;
  insert into public.admin_audit_log(action, restaurant_id, details)
    values ('unlock_staff', v_rid, jsonb_build_object('staff_id', p_staff_id));
end $$;

-- ===== 4) استعلام المساعد الذكي يشتغل بدور محدود =====
-- قبلها كان يشتغل بصلاحيات postgres ويعتمد على منع كلمات، و "select * from staff" كان يرجع pin_hash.
-- هسه الحماية من قاعدة البيانات نفسها: الدور ما عنده صلاحية على الأعمدة السرية أصلاً.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'makhzani_reader') then
    create role makhzani_reader nologin noinherit;
  end if;
  execute format('grant makhzani_reader to %I', current_user);
end $$;

grant usage on schema public to makhzani_reader;
grant select on public.restaurants, public.members, public.items, public.item_stock, public.movements,
  public.stock_counts, public.notifications, public.admin_audit_log to makhzani_reader;
grant select (id, restaurant_id, name, role, active, failed_attempts, locked_until, created_at) on public.staff to makhzani_reader;
grant select (id, user_id, restaurant_id, created_at) on public.push_subscriptions to makhzani_reader;
grant select (restaurant_id, created_by, expires_at, used_by, used_at, created_at) on public.manager_invites to makhzani_reader;

do $$ declare t text; begin
  foreach t in array array['restaurants','members','staff','items','movements','stock_counts','notifications',
    'push_subscriptions','manager_invites','admin_audit_log'] loop
    execute format('create policy reader_select on public.%I for select to makhzani_reader using (true)', t);
  end loop;
end $$;

create or replace function private.run_reader_query(p_sql text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  execute format('select coalesce(jsonb_agg(t), ''[]''::jsonb) from (select * from (%s) q limit 200) t', p_sql) into v;
  return v;
end $$;
revoke execute on function private.run_reader_query(text) from public, anon, authenticated;
grant usage, create on schema private to makhzani_reader;
alter function private.run_reader_query(text) owner to makhzani_reader;
revoke usage, create on schema private from makhzani_reader;

create or replace function public.admin_readonly_query(p_sql text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s text := trim(trailing ';' from trim(p_sql));
begin
  if not private.is_platform_admin() then raise exception 'غير مسموح'; end if;
  if s is null or s !~* '^\s*(select|with)\s' then raise exception 'مسموح بس SELECT'; end if;
  if s ~ ';' then raise exception 'أمر واحد بس'; end if;
  set local transaction_read_only = on;
  return private.run_reader_query(s);
end $$;
