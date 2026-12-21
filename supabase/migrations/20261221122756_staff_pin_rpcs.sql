
-- قائمة أسماء الموظفين حسب كود المطعم (لشاشة دخول الموظف)
create or replace function public.staff_directory(p_code text)
returns table(restaurant_name text, staff_id uuid, staff_name text, role text)
language sql stable security definer set search_path = '' as $$
  select r.name, s.id, s.name, s.role
  from public.restaurants r join public.staff s on s.restaurant_id = r.id
  where r.code = upper(trim(p_code)) and s.active and r.is_active
  order by s.name;
$$;

-- دخول الموظف بالرمز: يرجع توكن جلسة
create or replace function public.staff_login(p_code text, p_staff_id uuid, p_pin text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_s public.staff; v_r public.restaurants; v_token uuid;
begin
  select r.* into v_r from public.restaurants r where r.code = upper(trim(p_code));
  if v_r.id is null then raise exception 'كود المطعم غلط'; end if;
  select * into v_s from public.staff where id = p_staff_id and restaurant_id = v_r.id and active for update;
  if v_s.id is null then raise exception 'الموظف غير موجود'; end if;
  if v_s.locked_until is not null and v_s.locked_until > now() then
    raise exception 'الحساب مقفول مؤقتاً، حاول بعد % دقيقة', ceil(extract(epoch from v_s.locked_until - now()) / 60);
  end if;
  if v_s.pin_hash <> extensions.crypt(coalesce(p_pin, ''), v_s.pin_hash) then
    update public.staff set failed_attempts = failed_attempts + 1,
      locked_until = case when failed_attempts + 1 >= 5 then now() + interval '10 minutes' else null end
      where id = v_s.id;
    if v_s.failed_attempts + 1 >= 5 then
      insert into public.notifications(restaurant_id, kind, severity, title, body)
        values (v_r.id, 'security', 'danger', '🔒 محاولات دخول خاطئة',
          'تم إدخال رمز خاطئ 5 مرات لحساب ' || v_s.name || '، والحساب مقفول 10 دقائق');
    end if;
    return jsonb_build_object('ok', false, 'error', 'الرمز غلط');
  end if;
  update public.staff set failed_attempts = 0, locked_until = null where id = v_s.id;
  delete from private.staff_sessions where staff_id = v_s.id and expires_at < now();
  insert into private.staff_sessions(staff_id) values (v_s.id) returning token into v_token;
  return jsonb_build_object('ok', true, 'token', v_token, 'staff_id', v_s.id, 'name', v_s.name,
    'role', v_s.role, 'restaurant_id', v_r.id, 'restaurant_name', v_r.name);
end $$;

-- التحقق من الجلسة (داخلي)
create or replace function private.staff_from_token(p_token uuid)
returns public.staff
language plpgsql stable security definer set search_path = '' as $$
declare v_s public.staff;
begin
  select s.* into v_s from private.staff_sessions t join public.staff s on s.id = t.staff_id
    where t.token = p_token and t.expires_at > now() and s.active;
  if v_s.id is null then raise exception 'SESSION_EXPIRED'; end if;
  return v_s;
end $$;

-- المواد ورصيدها للموظف
create or replace function public.staff_items(p_token uuid)
returns table(id uuid, name text, category text, unit text, stock numeric, min_qty numeric)
language plpgsql stable security definer set search_path = '' as $$
declare v_s public.staff;
begin
  v_s := private.staff_from_token(p_token);
  return query select i.id, i.name, i.category, i.unit,
    coalesce((select sum(m.qty) from public.movements m where m.item_id = i.id), 0), i.min_qty
    from public.items i where i.restaurant_id = v_s.restaurant_id and not i.archived
    order by i.category, i.name;
end $$;

-- تسجيل حركة من الموظف (سحب / تالف / استلام لأمين المخزن)
create or replace function public.staff_move(p_token uuid, p_item_id uuid, p_type text, p_qty numeric,
  p_reason text default null, p_note text default null, p_client_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_s public.staff; v_item public.items; v_id uuid; v_q numeric;
begin
  v_s := private.staff_from_token(p_token);
  if not private.can_write(v_s.restaurant_id) then raise exception 'اشتراك المطعم منتهي، راجع المدير'; end if;
  if p_qty is null or p_qty <= 0 or p_qty > 100000 then raise exception 'الكمية غير صحيحة'; end if;
  if p_type not in ('out','waste','in') then raise exception 'نوع الحركة غير صحيح'; end if;
  if p_type = 'in' and v_s.role <> 'storekeeper' then raise exception 'الاستلام لأمين المخزن فقط'; end if;
  if p_client_id is not null then
    select id into v_id from public.movements where client_id = p_client_id;
    if v_id is not null then return jsonb_build_object('ok', true, 'id', v_id, 'duplicate', true); end if;
  end if;
  select * into v_item from public.items where id = p_item_id and restaurant_id = v_s.restaurant_id and not archived;
  if v_item.id is null then raise exception 'المادة غير موجودة'; end if;
  v_q := case when p_type = 'in' then p_qty else -p_qty end;
  insert into public.movements(restaurant_id, item_id, type, qty, reason, note, by_staff_id, actor_name, client_id)
    values (v_s.restaurant_id, v_item.id, p_type, v_q, nullif(trim(p_reason), ''), nullif(trim(p_note), ''),
            v_s.id, v_s.name, p_client_id)
    returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- آخر حركات الموظف
create or replace function public.staff_recent(p_token uuid)
returns table(id uuid, item_name text, unit text, type text, qty numeric, reason text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_s public.staff;
begin
  v_s := private.staff_from_token(p_token);
  return query select m.id, i.name, i.unit, m.type, m.qty, m.reason, m.created_at
    from public.movements m join public.items i on i.id = m.item_id
    where m.by_staff_id = v_s.id order by m.created_at desc limit 30;
end $$;

create or replace function public.staff_logout(p_token uuid) returns void
language sql security definer set search_path = '' as $$
  delete from private.staff_sessions where token = p_token;
$$;

do $$ declare f text; begin
  foreach f in array array['staff_directory(text)','staff_login(text,uuid,text)','staff_items(uuid)',
    'staff_move(uuid,uuid,text,numeric,text,text,uuid)','staff_recent(uuid)','staff_logout(uuid)'] loop
    execute format('revoke execute on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;
revoke execute on function private.staff_from_token(uuid) from public, anon, authenticated;

