-- الباركود: عمود + فهرس فريد لكل مطعم + توليد EAN-13 داخلي + إرجاعه لمواد الموظف
alter table public.items add column barcode text check (barcode is null or barcode ~ '^[0-9A-Za-z\-\.]{4,40}$');
create unique index items_barcode_per_restaurant on public.items(restaurant_id, barcode) where barcode is not null;

-- رصيد المواد (نعيد بناءه حتى يشمل الباركود)
drop view public.item_stock;
create view public.item_stock with (security_invoker = true) as
select i.*,
  coalesce((select sum(m.qty) from public.movements m where m.item_id = i.id), 0) as stock,
  (select max(m.created_at) from public.movements m where m.item_id = i.id) as last_move_at
from public.items i;
grant select on public.item_stock to authenticated;

-- باركود EAN-13 داخلي (يبدأ بـ 2 = للاستخدام الداخلي)، ينقرا بسهولة بكاميرة الموبايل
create or replace function private.new_ean13() returns text
language plpgsql volatile set search_path = '' as $$
declare b text; s int := 0; i int;
begin
  loop
    b := '2' || lpad((floor(random() * 1e11))::bigint::text, 11, '0');
    s := 0;
    for i in 1..12 loop s := s + substr(b, i, 1)::int * case when i % 2 = 0 then 3 else 1 end; end loop;
    b := b || ((10 - s % 10) % 10)::text;
    exit when not exists (select 1 from public.items where barcode = b);
  end loop;
  return b;
end $$;

create or replace function public.owner_generate_barcodes(p_restaurant_id uuid, p_item_ids uuid[] default null) returns int
language plpgsql security definer set search_path = '' as $$
declare v_n int := 0; v_id uuid;
begin
  if not private.is_member(p_restaurant_id) then raise exception 'غير مسموح'; end if;
  for v_id in select id from public.items where restaurant_id = p_restaurant_id and barcode is null and not archived
      and (p_item_ids is null or id = any(p_item_ids)) loop
    update public.items set barcode = private.new_ean13() where id = v_id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke execute on function public.owner_generate_barcodes(uuid, uuid[]) from public, anon;
grant execute on function public.owner_generate_barcodes(uuid, uuid[]) to authenticated;

-- مواد الموظف مع الباركود
drop function public.staff_items(uuid);
create function public.staff_items(p_token uuid)
returns table(id uuid, name text, category text, unit text, stock numeric, min_qty numeric, barcode text)
language plpgsql stable security definer set search_path = '' as $$
declare v_s public.staff;
begin
  v_s := private.staff_from_token(p_token);
  return query select i.id, i.name, i.category, i.unit,
    coalesce((select sum(m.qty) from public.movements m where m.item_id = i.id), 0), i.min_qty, i.barcode
    from public.items i where i.restaurant_id = v_s.restaurant_id and not i.archived
    order by i.category, i.name;
end $$;
revoke execute on function public.staff_items(uuid) from public;
grant execute on function public.staff_items(uuid) to anon, authenticated;
