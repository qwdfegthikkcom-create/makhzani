
-- ===== 1) تصحيح الحركة الغلط =====
alter table public.movements add column reversal_of uuid references public.movements(id) on delete set null;
alter table public.movements add column reversed_by uuid references public.movements(id) on delete set null;
create unique index movements_reversal_once on public.movements(reversal_of) where reversal_of is not null;

create or replace function public.owner_reverse_movement(p_movement_id uuid, p_reason text default null)
returns public.movements
language plpgsql security definer set search_path = '' as $$
declare v_m public.movements; v_new public.movements; v_name text; v_item public.items;
begin
  select * into v_m from public.movements where id = p_movement_id for update;
  if v_m.id is null then raise exception 'الحركة غير موجودة'; end if;
  if not private.is_member(v_m.restaurant_id) and not private.is_platform_admin() then raise exception 'غير مسموح'; end if;
  if v_m.reversal_of is not null then raise exception 'هاي حركة تصحيح، ما تنعكس'; end if;
  if v_m.reversed_by is not null then raise exception 'هاي الحركة مصححة من قبل'; end if;
  select display_name into v_name from public.members where restaurant_id = v_m.restaurant_id and user_id = auth.uid();
  select * into v_item from public.items where id = v_m.item_id;
  insert into public.movements(restaurant_id, item_id, type, qty, reason, note, by_user_id, actor_name, reversal_of)
    values (v_m.restaurant_id, v_m.item_id, 'adjust', -v_m.qty, 'تصحيح',
            nullif(trim(coalesce(p_reason, '')), ''), auth.uid(), coalesce(v_name, 'الإدارة'), v_m.id)
    returning * into v_new;
  update public.movements set reversed_by = v_new.id where id = v_m.id;
  insert into public.notifications(restaurant_id, kind, severity, title, body, movement_id)
    values (v_m.restaurant_id, 'correction', 'info', '✏️ تصحيح حركة: ' || v_item.name,
      coalesce(v_name, 'الإدارة') || ' ألغى حركة ' || v_m.actor_name || ' (' || private.fmt(abs(v_m.qty)) || ' ' || v_item.unit || ')'
      || coalesce(' — السبب: ' || nullif(trim(coalesce(p_reason, '')), ''), ''), v_new.id);
  return v_new;
end $$;

-- ===== 2) صاحب المنصة =====
create table public.platform_admins (user_id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz not null default now());
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;

create or replace function private.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;
grant execute on function private.is_platform_admin() to authenticated;

create or replace function public.am_i_admin() returns boolean
language sql stable security definer set search_path = '' as $$ select private.is_platform_admin(); $$;

-- ===== 3) أكثر من مدير =====
create table public.manager_invites (
  code text primary key,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null default (now() + interval '7 days'),
  used_by uuid references auth.users(id) on delete set null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.manager_invites enable row level security;
revoke all on public.manager_invites from anon, authenticated;

create or replace function private.is_owner(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where restaurant_id = rid and user_id = auth.uid() and role = 'owner');
$$;

create or replace function public.owner_create_invite(p_restaurant_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  if not private.is_owner(p_restaurant_id) then raise exception 'بس صاحب المطعم يگدر يضيف مدراء'; end if;
  if (select count(*) from public.members where restaurant_id = p_restaurant_id) >= 10 then raise exception 'وصلت الحد الأعلى للمدراء'; end if;
  loop
    v_code := upper(substr(translate(encode(extensions.gen_random_bytes(8), 'base64'), '+/=0O1IL', ''), 1, 8));
    exit when char_length(v_code) = 8 and not exists (select 1 from public.manager_invites where code = v_code);
  end loop;
  insert into public.manager_invites(code, restaurant_id, created_by) values (v_code, p_restaurant_id, auth.uid());
  return v_code;
end $$;

create or replace function public.accept_invite(p_code text, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_i public.manager_invites;
begin
  if auth.uid() is null then raise exception 'سجّل دخول أولاً'; end if;
  select * into v_i from public.manager_invites where code = upper(trim(p_code)) for update;
  if v_i.code is null then raise exception 'كود الدعوة غلط'; end if;
  if v_i.used_by is not null then raise exception 'كود الدعوة مستخدم من قبل'; end if;
  if v_i.expires_at < now() then raise exception 'كود الدعوة منتهي، اطلب واحد جديد'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'اكتب اسمك'; end if;
  insert into public.members(restaurant_id, user_id, role, display_name)
    values (v_i.restaurant_id, auth.uid(), 'manager', trim(p_name))
    on conflict (restaurant_id, user_id) do nothing;
  update public.manager_invites set used_by = auth.uid(), used_at = now() where code = v_i.code;
  return v_i.restaurant_id;
end $$;

create or replace function public.owner_members(p_restaurant_id uuid)
returns table(user_id uuid, display_name text, role text, email text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member(p_restaurant_id) then raise exception 'غير مسموح'; end if;
  return query select m.user_id, m.display_name, m.role, u.email::text, m.created_at
    from public.members m join auth.users u on u.id = m.user_id
    where m.restaurant_id = p_restaurant_id order by m.role desc, m.created_at;
end $$;

create or replace function public.owner_remove_member(p_restaurant_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner(p_restaurant_id) then raise exception 'بس صاحب المطعم يگدر يشيل مدراء'; end if;
  if p_user_id = auth.uid() then raise exception 'ما تگدر تشيل نفسك'; end if;
  delete from public.push_subscriptions where restaurant_id = p_restaurant_id and user_id = p_user_id;
  delete from public.members where restaurant_id = p_restaurant_id and user_id = p_user_id and role <> 'owner';
end $$;

create or replace function public.my_display_name_set(p_restaurant_id uuid, p_name text) returns void
language sql security definer set search_path = '' as $$
  update public.members set display_name = trim(p_name)
  where restaurant_id = p_restaurant_id and user_id = auth.uid() and char_length(trim(p_name)) between 2 and 40;
$$;

do $$ declare f text; begin
  foreach f in array array['owner_reverse_movement(uuid,text)','am_i_admin()','owner_create_invite(uuid)','accept_invite(text,text)',
    'owner_members(uuid)','owner_remove_member(uuid,uuid)','my_display_name_set(uuid,text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke execute on function private.is_owner(uuid) from public, anon;
grant execute on function private.is_owner(uuid) to authenticated;

