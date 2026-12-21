
-- إصلاح: اسم من سجّل الحركة لا يصير فارغ إذا المسجّل مو عضو بالمطعم (مثل صاحب المنصة)
create or replace function private.movement_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_item public.items; v_name text;
begin
  select * into v_item from public.items where id = new.item_id;
  if v_item.id is null or v_item.restaurant_id <> new.restaurant_id then
    raise exception 'المادة غير موجودة بهذا المطعم';
  end if;
  new.created_at := now();
  if auth.uid() is not null and new.by_staff_id is null then
    new.by_user_id := auth.uid();
    select m.display_name into v_name from public.members m
      where m.restaurant_id = new.restaurant_id and m.user_id = auth.uid();
    new.actor_name := coalesce(v_name, nullif(new.actor_name, ''), 'الإدارة');
  end if;
  if new.type = 'in' and new.unit_cost is null then new.unit_cost := v_item.cost_price; end if;
  return new;
end $$;

-- ===== قائمة المطاعم مع مؤشراتها =====
create or replace function public.admin_restaurants()
returns table(id uuid, name text, code text, plan text, subscription_ends_at timestamptz, is_active boolean, created_at timestamptz,
  owner_email text, managers int, staff int, items int, moves_7d int, last_move_at timestamptz, push_devices int,
  negative_items int, locked_staff int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'غير مسموح'; end if;
  return query
  select r.id, r.name, r.code, r.plan, r.subscription_ends_at, r.is_active, r.created_at,
    (select u.email::text from public.members m join auth.users u on u.id = m.user_id where m.restaurant_id = r.id and m.role = 'owner' limit 1),
    (select count(*)::int from public.members m where m.restaurant_id = r.id),
    (select count(*)::int from public.staff s where s.restaurant_id = r.id and s.active),
    (select count(*)::int from public.items i where i.restaurant_id = r.id and not i.archived),
    (select count(*)::int from public.movements mv where mv.restaurant_id = r.id and mv.created_at > now() - interval '7 days'),
    (select max(mv.created_at) from public.movements mv where mv.restaurant_id = r.id),
    (select count(*)::int from public.push_subscriptions p where p.restaurant_id = r.id),
    (select count(*)::int from public.items i where i.restaurant_id = r.id and not i.archived
       and (select coalesce(sum(qty),0) from public.movements x where x.item_id = i.id) < 0),
    (select count(*)::int from public.staff s where s.restaurant_id = r.id and s.locked_until > now())
  from public.restaurants r order by r.created_at desc;
end $$;

-- ===== المشاكل اللي تحتاج انتباه =====
create or replace function public.admin_problems()
returns table(severity text, kind text, restaurant_id uuid, restaurant_name text, ref_id uuid, message text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'غير مسموح'; end if;
  return query
  select 'danger', 'expired', r.id, r.name, null::uuid, 'الاشتراك منتهي من ' || to_char(r.subscription_ends_at at time zone 'Asia/Baghdad', 'YYYY/MM/DD')
    from public.restaurants r where r.is_active and r.subscription_ends_at < now()
  union all
  select 'warning', 'expiring', r.id, r.name, null, 'الاشتراك ينتهي خلال ' || greatest(ceil(extract(epoch from r.subscription_ends_at - now()) / 86400), 0)::int || ' يوم'
    from public.restaurants r where r.is_active and r.subscription_ends_at between now() and now() + interval '7 days'
  union all
  select 'danger', 'disabled', r.id, r.name, null, 'المطعم موقوف'
    from public.restaurants r where not r.is_active
  union all
  select 'warning', 'locked_staff', s.restaurant_id, r.name, s.id, 'الموظف ' || s.name || ' مقفول بسبب رمز غلط'
    from public.staff s join public.restaurants r on r.id = s.restaurant_id where s.locked_until > now()
  union all
  select 'warning', 'negative_stock', i.restaurant_id, r.name, i.id, 'رصيد ' || i.name || ' بالسالب (' || private.fmt(st.s) || ' ' || i.unit || ')'
    from public.items i join public.restaurants r on r.id = i.restaurant_id
    cross join lateral (select coalesce(sum(qty),0) s from public.movements x where x.item_id = i.id) st
    where not i.archived and st.s < 0
  union all
  select 'info', 'no_items', r.id, r.name, null, 'سجّل من ' || greatest(extract(day from now() - r.created_at)::int, 0) || ' يوم وما ضاف مواد'
    from public.restaurants r where r.created_at < now() - interval '1 day'
      and not exists (select 1 from public.items i where i.restaurant_id = r.id)
  union all
  select 'info', 'no_staff', r.id, r.name, null, 'ما ضاف أي موظف'
    from public.restaurants r where r.created_at < now() - interval '1 day'
      and exists (select 1 from public.items i where i.restaurant_id = r.id)
      and not exists (select 1 from public.staff s where s.restaurant_id = r.id)
  union all
  select 'info', 'no_push', r.id, r.name, null, 'المدير ما شغّل إشعارات الموبايل'
    from public.restaurants r where r.created_at < now() - interval '1 day'
      and not exists (select 1 from public.push_subscriptions p where p.restaurant_id = r.id)
  union all
  select 'warning', 'inactive', r.id, r.name, null, 'ماكو أي حركة من 7 أيام'
    from public.restaurants r where r.is_active and r.subscription_ends_at > now()
      and exists (select 1 from public.movements mv where mv.restaurant_id = r.id)
      and not exists (select 1 from public.movements mv where mv.restaurant_id = r.id and mv.created_at > now() - interval '7 days')
  union all
  select 'warning', 'push_failed', n.restaurant_id, r.name, null, count(*)::text || ' إشعار ما انرسل للموبايل خلال آخر 24 ساعة'
    from public.notifications n join public.restaurants r on r.id = n.restaurant_id
    where n.pushed_at is null and n.created_at between now() - interval '24 hours' and now() - interval '5 minutes'
      and exists (select 1 from public.push_subscriptions p where p.restaurant_id = n.restaurant_id)
    group by n.restaurant_id, r.name;
end $$;

-- ===== أرقام عامة =====
create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'غير مسموح'; end if;
  return jsonb_build_object(
    'restaurants', (select count(*) from public.restaurants),
    'active_paid', (select count(*) from public.restaurants where is_active and plan <> 'trial' and subscription_ends_at > now()),
    'trial', (select count(*) from public.restaurants where is_active and plan = 'trial' and subscription_ends_at > now()),
    'expired', (select count(*) from public.restaurants where subscription_ends_at <= now() or not is_active),
    'expiring_7d', (select count(*) from public.restaurants where is_active and subscription_ends_at between now() and now() + interval '7 days'),
    'new_30d', (select count(*) from public.restaurants where created_at > now() - interval '30 days'),
    'staff', (select count(*) from public.staff where active),
    'managers', (select count(*) from public.members),
    'items', (select count(*) from public.items where not archived),
    'moves_today', (select count(*) from public.movements where created_at > date_trunc('day', now() at time zone 'Asia/Baghdad') at time zone 'Asia/Baghdad'),
    'moves_7d', (select count(*) from public.movements where created_at > now() - interval '7 days'),
    'push_devices', (select count(*) from public.push_subscriptions),
    'db_size_mb', round(pg_database_size(current_database()) / 1048576.0, 1)
  );
end $$;

-- ===== تفاصيل مطعم =====
create or replace function public.admin_restaurant_detail(p_restaurant_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'غير مسموح'; end if;
  return jsonb_build_object(
    'restaurant', (select to_jsonb(r) from public.restaurants r where r.id = p_restaurant_id),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('name', m.display_name, 'role', m.role, 'email', u.email)), '[]')
        from public.members m join auth.users u on u.id = m.user_id where m.restaurant_id = p_restaurant_id),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'role', s.role, 'active', s.active,
        'locked', s.locked_until > now(), 'failed_attempts', s.failed_attempts)), '[]') from public.staff s where s.restaurant_id = p_restaurant_id),
    'recent_moves', (select coalesce(jsonb_agg(x), '[]') from (select m.id, i.name item, m.type, m.qty, i.unit, m.actor_name, m.reason, m.created_at, m.reversed_by is not null reversed
        from public.movements m join public.items i on i.id = m.item_id where m.restaurant_id = p_restaurant_id order by m.created_at desc limit 25) x),
    'recent_notifications', (select coalesce(jsonb_agg(x), '[]') from (select n.title, n.body, n.severity, n.created_at, n.pushed_at is not null pushed
        from public.notifications n where n.restaurant_id = p_restaurant_id order by n.created_at desc limit 15) x)
  );
end $$;

-- ===== تعديل الاشتراك =====
create or replace function public.admin_set_subscription(p_restaurant_id uuid, p_plan text default null, p_add_days int default null,
  p_ends_at timestamptz default null, p_is_active boolean default null) returns public.restaurants
language plpgsql security definer set search_path = '' as $$
declare v_r public.restaurants;
begin
  if not private.is_platform_admin() then raise exception 'غير مسموح'; end if;
  if p_plan is not null and p_plan not in ('trial','monthly','yearly','lifetime','founder') then raise exception 'خطة غير معروفة'; end if;
  update public.restaurants set
    plan = coalesce(p_plan, plan),
    subscription_ends_at = case
      when p_ends_at is not null then p_ends_at
      when p_add_days is not null then greatest(subscription_ends_at, now()) + make_interval(days => p_add_days)
      else subscription_ends_at end,
    is_active = coalesce(p_is_active, is_active)
  where id = p_restaurant_id returning * into v_r;
  if v_r.id is null then raise exception 'المطعم غير موجود'; end if;
  return v_r;
end $$;

create or replace function public.admin_unlock_staff(p_staff_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'غير مسموح'; end if;
  update public.staff set failed_attempts = 0, locked_until = null where id = p_staff_id;
end $$;

-- ===== استعلام قراءة فقط للمساعد الذكي =====
create or replace function public.admin_readonly_query(p_sql text) returns jsonb
language plpgsql security definer set search_path = 'public, extensions' as $$
declare v jsonb; s text := trim(trailing ';' from trim(p_sql));
begin
  if not private.is_platform_admin() then raise exception 'غير مسموح'; end if;
  if s !~* '^\s*(select|with)\s' then raise exception 'مسموح بس SELECT'; end if;
  if s ~ ';' then raise exception 'أمر واحد بس'; end if;
  if s ~* '(pin_hash|staff_sessions|vapid|private\.config|auth\.sessions|auth\.refresh_tokens|encrypted_password)' then raise exception 'هاي البيانات محمية'; end if;
  set local transaction_read_only = on;
  set local statement_timeout = '5s';
  execute format('select coalesce(jsonb_agg(t), ''[]''::jsonb) from (select * from (%s) q limit 200) t', s) into v;
  return v;
end $$;

do $$ declare f text; begin
  foreach f in array array['admin_restaurants()','admin_problems()','admin_stats()','admin_restaurant_detail(uuid)',
    'admin_set_subscription(uuid,text,integer,timestamptz,boolean)','admin_unlock_staff(uuid)','admin_readonly_query(text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- صاحب المنصة: حساب عبد
insert into public.platform_admins(user_id) select id from auth.users where email = 'sbhy43716@gmail.com' on conflict do nothing;

