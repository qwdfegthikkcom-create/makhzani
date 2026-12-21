-- كل فحص يفشل يوقف الاختبار
create function pg_temp.must_fail(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin execute p_sql;
  exception when others then
    if sqlerrm not like p_like then raise exception 'خطأ غير متوقع لـ [%]: %', p_sql, sqlerrm; end if;
    return;
  end;
  raise exception 'المفروض ينرفض: %', p_sql;
end $$;

insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'owner-a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'owner-b@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'admin@example.com');
do $$ begin
  if exists (select 1 from auth.users where email_confirmed_at is not null) then raise exception 'الحساب تأكد تلقائياً'; end if;
end $$;
insert into public.platform_admins(user_id) values ('00000000-0000-0000-0000-00000000000c');

-- ===== مالك A =====
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select id as rid, code as rcode from public.create_restaurant('مطعم أ', 'أحمد') \gset
select public.owner_save_staff(:'rid', null, 'علي', 'worker', '1234') as sid \gset
insert into public.items(restaurant_id, name) values (:'rid', 'رز') returning id as iid \gset
insert into public.movements(restaurant_id, item_id, type, qty, reason, note, unit_cost, client_id)
  values (:'rid', :'iid', 'in', 10, null, null, 5, gen_random_uuid());
do $$ begin
  if (select actor_name from public.movements) <> 'أحمد' then raise exception 'اسم المسجل غلط'; end if;
  if (select stock from public.item_stock) <> 10 then raise exception 'الرصيد غلط'; end if;
end $$;
select pg_temp.must_fail(format('insert into public.movements(restaurant_id,item_id,type,qty,by_staff_id,actor_name) values (%L,%L,''out'',-1,%L,''علي'')', :'rid', :'iid', :'sid'), 'permission denied%');
select pg_temp.must_fail('update public.movements set qty = 1', 'permission denied%');
select pg_temp.must_fail('delete from public.movements', 'permission denied%');
select pg_temp.must_fail('truncate public.movements cascade', 'permission denied%');
select pg_temp.must_fail('update public.restaurants set plan = ''lifetime''', 'permission denied%');
select pg_temp.must_fail('select pin_hash from public.staff', 'permission denied%');
select pg_temp.must_fail('select * from public.admin_audit_log', 'permission denied%');
select pg_temp.must_fail('select public.admin_stats()', 'غير مسموح');
select pg_temp.must_fail('select public.admin_readonly_query(''select 1'')', 'غير مسموح');
select pg_temp.must_fail('select private.run_reader_query(''select 1'')', 'permission denied%');

-- ===== مالك B ما يشوف بيانات A =====
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  if exists (select 1 from public.restaurants) or exists (select 1 from public.items) or exists (select 1 from public.movements)
    or exists (select 1 from public.item_stock) then raise exception 'تسريب بين المطاعم'; end if;
end $$;

-- ===== الموظف بدون حساب =====
select set_config('request.jwt.claim.sub', '', false);
reset role; set role app_owner; set role anon;
select pg_temp.must_fail('select * from public.items', 'permission denied%');
select pg_temp.must_fail('select * from public.item_stock', 'permission denied%');
select public.staff_login(:'rcode', :'sid', '1234') ->> 'token' as token \gset
select public.staff_move(:'token', :'iid', 'out', 2);
select pg_temp.must_fail(format('select public.staff_move(%L, %L, ''in'', 2)', :'token', :'iid'), 'الاستلام%');
select public.staff_login(:'rcode', :'sid', '0000') from generate_series(1, 5);
select pg_temp.must_fail(format('select public.staff_login(%L, %L, ''1234'')', :'rcode', :'sid'), 'الحساب مقفول%');

-- ===== صاحب المنصة =====
reset role; set role app_owner; set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select public.admin_unlock_staff(:'sid');
select plan from public.admin_set_subscription(:'rid', 'monthly', 30);
do $$ begin
  if jsonb_array_length(public.admin_readonly_query('select action from admin_audit_log')) <> 2 then raise exception 'سجل الإدارة ناقص'; end if;
end $$;
do $$ begin
  if public.admin_readonly_query('select name, stock from item_stock') <> '[{"name": "رز", "stock": 8}]'::jsonb then raise exception 'استعلام المساعد غلط'; end if;
end $$;
select pg_temp.must_fail(format('select public.admin_readonly_query(%L)', q), 'permission denied%') from (values
  ('select * from staff'), ('select to_jsonb(s) from staff s'), ('select * from private.config'), ('select * from private . staff_sessions'),
  ('select * from auth.users'), ('select code from manager_invites'), ('select auth from push_subscriptions'), ('select * from platform_admins'),
  ('select public.push_config_get()')) t(q);
select pg_temp.must_fail('select public.admin_readonly_query(''with x as (delete from items returning 1) select * from x'')', '%');
select pg_temp.must_fail('select public.admin_readonly_query(''select set_config(''''role'''', ''''app_owner'''', true)'')', '%role%');
select 'OK: كل فحوصات الأمان نجحت' as result;
