
-- ===== دوال مساعدة =====
create or replace function private.is_member(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m where m.restaurant_id = rid and m.user_id = auth.uid());
$$;

create or replace function private.can_write(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.restaurants r
    where r.id = rid and r.is_active and r.subscription_ends_at > now());
$$;

grant usage on schema private to authenticated, anon;
grant execute on function private.is_member(uuid) to authenticated;
grant execute on function private.can_write(uuid) to authenticated;

-- ===== تفعيل الحماية على كل الجداول =====
alter table public.restaurants enable row level security;
alter table public.members enable row level security;
alter table public.staff enable row level security;
alter table public.items enable row level security;
alter table public.movements enable row level security;
alter table public.stock_counts enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;

revoke all on all tables in schema public from anon;

-- restaurants: المدير يشوف ويعدل إعدادات مطعمه فقط (مو الاشتراك)
create policy r_select on public.restaurants for select to authenticated using (private.is_member(id));
create policy r_update on public.restaurants for update to authenticated using (private.is_member(id)) with check (private.is_member(id));
revoke update on public.restaurants from authenticated;
grant update (name, timezone, work_start, work_end, notify_all_withdrawals, usd_rate) on public.restaurants to authenticated;
revoke insert, delete on public.restaurants from authenticated;

-- members
create policy m_select on public.members for select to authenticated using (user_id = auth.uid() or private.is_member(restaurant_id));
revoke insert, update, delete on public.members from authenticated;

-- staff: القراءة بدون رمز PIN، والكتابة عبر الدوال فقط
create policy s_select on public.staff for select to authenticated using (private.is_member(restaurant_id));
revoke all on public.staff from authenticated;
grant select (id, restaurant_id, name, role, active, locked_until, created_at) on public.staff to authenticated;

-- items
create policy i_select on public.items for select to authenticated using (private.is_member(restaurant_id));
create policy i_insert on public.items for insert to authenticated with check (private.is_member(restaurant_id) and private.can_write(restaurant_id));
create policy i_update on public.items for update to authenticated using (private.is_member(restaurant_id)) with check (private.is_member(restaurant_id) and private.can_write(restaurant_id));
revoke delete on public.items from authenticated;

-- movements: إضافة وقراءة فقط، ممنوع تعديل أو حذف
create policy mv_select on public.movements for select to authenticated using (private.is_member(restaurant_id));
create policy mv_insert on public.movements for insert to authenticated with check (private.is_member(restaurant_id) and private.can_write(restaurant_id));
revoke update, delete on public.movements from authenticated;

-- stock_counts: قراءة فقط (الإنشاء عبر دالة الجرد)
create policy sc_select on public.stock_counts for select to authenticated using (private.is_member(restaurant_id));
revoke insert, update, delete on public.stock_counts from authenticated;

-- notifications: قراءة وتعليم كمقروء
create policy n_select on public.notifications for select to authenticated using (private.is_member(restaurant_id));
create policy n_update on public.notifications for update to authenticated using (private.is_member(restaurant_id)) with check (private.is_member(restaurant_id));
revoke insert, update, delete on public.notifications from authenticated;
grant update (is_read) on public.notifications to authenticated;

-- push_subscriptions
create policy p_select on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy p_insert on public.push_subscriptions for insert to authenticated with check (user_id = auth.uid() and private.is_member(restaurant_id));
create policy p_delete on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());
revoke update on public.push_subscriptions from authenticated;

grant select on public.item_stock to authenticated;

-- ===== تثبيت هوية من سجّل الحركة (ما ينزوّر) =====
create or replace function private.movement_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_item public.items;
begin
  select * into v_item from public.items where id = new.item_id;
  if v_item.id is null or v_item.restaurant_id <> new.restaurant_id then
    raise exception 'المادة غير موجودة بهذا المطعم';
  end if;
  new.created_at := now();
  if auth.uid() is not null and new.by_staff_id is null then
    new.by_user_id := auth.uid();
    select m.display_name into new.actor_name from public.members m
      where m.restaurant_id = new.restaurant_id and m.user_id = auth.uid();
  end if;
  if new.type = 'in' and new.unit_cost is null then
    new.unit_cost := v_item.cost_price;
  end if;
  return new;
end $$;
create trigger trg_movement_before_insert before insert on public.movements
for each row execute function private.movement_before_insert();

-- ===== إنشاء مطعم جديد (تسجيل ذاتي) =====
create or replace function public.create_restaurant(p_name text, p_owner_name text default 'المدير')
returns public.restaurants
language plpgsql security definer set search_path = '' as $$
declare v_code text; v_r public.restaurants;
begin
  if auth.uid() is null then raise exception 'سجّل دخول أولاً'; end if;
  if (select count(*) from public.members where user_id = auth.uid()) >= 10 then
    raise exception 'وصلت الحد الأعلى لعدد المطاعم';
  end if;
  loop
    v_code := upper(substr(translate(encode(extensions.gen_random_bytes(8), 'base64'), '+/=0O1IL', ''), 1, 6));
    exit when char_length(v_code) = 6 and not exists (select 1 from public.restaurants where code = v_code);
  end loop;
  insert into public.restaurants(name, code) values (trim(p_name), v_code) returning * into v_r;
  insert into public.members(restaurant_id, user_id, role, display_name)
    values (v_r.id, auth.uid(), 'owner', coalesce(nullif(trim(p_owner_name), ''), 'المدير'));
  return v_r;
end $$;
revoke execute on function public.create_restaurant(text, text) from public, anon;
grant execute on function public.create_restaurant(text, text) to authenticated;

-- ===== إدارة الموظفين =====
create or replace function public.owner_save_staff(p_restaurant_id uuid, p_staff_id uuid, p_name text, p_role text, p_pin text, p_active boolean default true)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not private.is_member(p_restaurant_id) then raise exception 'غير مسموح'; end if;
  if p_pin is not null and p_pin !~ '^[0-9]{4,6}$' then raise exception 'الرمز لازم يكون 4 إلى 6 أرقام'; end if;
  if p_role not in ('worker','storekeeper') then raise exception 'دور غير صحيح'; end if;
  if p_staff_id is null then
    if p_pin is null then raise exception 'حدد رمز PIN'; end if;
    if not private.can_write(p_restaurant_id) then raise exception 'الاشتراك منتهي'; end if;
    insert into public.staff(restaurant_id, name, role, pin_hash)
      values (p_restaurant_id, trim(p_name), p_role, extensions.crypt(p_pin, extensions.gen_salt('bf')))
      returning id into v_id;
  else
    update public.staff set
      name = trim(p_name), role = p_role, active = p_active,
      pin_hash = case when p_pin is null then pin_hash else extensions.crypt(p_pin, extensions.gen_salt('bf')) end,
      failed_attempts = case when p_pin is null then failed_attempts else 0 end,
      locked_until = case when p_pin is null then locked_until else null end
    where id = p_staff_id and restaurant_id = p_restaurant_id returning id into v_id;
    if v_id is null then raise exception 'الموظف غير موجود'; end if;
    if not p_active or p_pin is not null then
      delete from private.staff_sessions where staff_id = v_id;
    end if;
  end if;
  return v_id;
end $$;
revoke execute on function public.owner_save_staff(uuid, uuid, text, text, text, boolean) from public, anon;
grant execute on function public.owner_save_staff(uuid, uuid, text, text, text, boolean) to authenticated;

-- ===== الجرد: يسجل الفرق كحركة تسوية =====
create or replace function public.owner_stock_count(p_restaurant_id uuid, p_lines jsonb, p_note text default null)
returns public.stock_counts
language plpgsql security definer set search_path = '' as $$
declare
  v_line jsonb; v_item public.items; v_sys numeric; v_actual numeric; v_diff numeric;
  v_lines jsonb := '[]'::jsonb; v_value numeric := 0; v_rate numeric; v_name text; v_rec public.stock_counts;
  v_cost numeric;
begin
  if not private.is_member(p_restaurant_id) then raise exception 'غير مسموح'; end if;
  if not private.can_write(p_restaurant_id) then raise exception 'الاشتراك منتهي'; end if;
  select usd_rate into v_rate from public.restaurants where id = p_restaurant_id;
  select display_name into v_name from public.members where restaurant_id = p_restaurant_id and user_id = auth.uid();
  for v_line in select * from jsonb_array_elements(p_lines) loop
    select * into v_item from public.items where id = (v_line->>'item_id')::uuid and restaurant_id = p_restaurant_id;
    if v_item.id is null then continue; end if;
    v_actual := (v_line->>'actual')::numeric;
    if v_actual is null or v_actual < 0 then continue; end if;
    select coalesce(sum(qty), 0) into v_sys from public.movements where item_id = v_item.id;
    v_diff := v_actual - v_sys;
    v_cost := case when v_item.cost_currency = 'USD' then v_item.cost_price * v_rate else v_item.cost_price end;
    if v_diff <> 0 then
      insert into public.movements(restaurant_id, item_id, type, qty, reason, by_user_id, actor_name)
        values (p_restaurant_id, v_item.id, 'adjust', v_diff, 'جرد', auth.uid(), coalesce(v_name, ''));
    end if;
    v_value := v_value + v_diff * v_cost;
    v_lines := v_lines || jsonb_build_object('item_id', v_item.id, 'name', v_item.name, 'unit', v_item.unit,
      'system', v_sys, 'actual', v_actual, 'diff', v_diff, 'value', v_diff * v_cost);
  end loop;
  insert into public.stock_counts(restaurant_id, by_user_id, actor_name, lines, diff_value, note)
    values (p_restaurant_id, auth.uid(), coalesce(v_name, ''), v_lines, v_value, p_note)
    returning * into v_rec;
  return v_rec;
end $$;
revoke execute on function public.owner_stock_count(uuid, jsonb, text) from public, anon;
grant execute on function public.owner_stock_count(uuid, jsonb, text) to authenticated;

