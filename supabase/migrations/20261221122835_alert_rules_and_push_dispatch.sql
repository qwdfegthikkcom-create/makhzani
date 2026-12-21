
alter table public.notifications add column dedupe_key text;
create unique index notifications_dedupe on public.notifications(restaurant_id, dedupe_key) where dedupe_key is not null;

create or replace function private.fmt(n numeric) returns text
language sql immutable set search_path = '' as $$ select trim_scale(round(n, 3))::text $$;

-- ===== قواعد التنبيه عند كل حركة =====
create or replace function private.movement_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.restaurants; v_item public.items;
  v_after numeric; v_before numeric; v_local time; v_in_hours boolean;
  v_sev text := 'info'; v_reasons text[] := '{}'; v_title text; v_body text; v_abs numeric;
  v_kind text := 'withdraw'; v_actor text;
begin
  select * into v_r from public.restaurants where id = new.restaurant_id;
  select * into v_item from public.items where id = new.item_id;
  select coalesce(sum(qty), 0) into v_after from public.movements where item_id = new.item_id;
  v_before := v_after - new.qty;
  v_abs := abs(new.qty);
  v_actor := coalesce(nullif(new.actor_name, ''), 'شخص');

  if new.type in ('out', 'waste') then
    v_local := (now() at time zone v_r.timezone)::time;
    v_in_hours := case when v_r.work_start <= v_r.work_end
      then v_local between v_r.work_start and v_r.work_end
      else v_local >= v_r.work_start or v_local <= v_r.work_end end;

    if v_item.alert_qty is not null and v_abs >= v_item.alert_qty then
      v_sev := 'danger'; v_kind := 'big_withdraw';
      v_reasons := v_reasons || ('كمية كبيرة (الحد ' || private.fmt(v_item.alert_qty) || ')');
    end if;
    if not v_in_hours then
      v_sev := 'danger'; v_kind := case when v_kind = 'withdraw' then 'after_hours' else v_kind end;
      v_reasons := v_reasons || 'خارج وقت الدوام'::text;
    end if;
    if v_after < 0 then
      v_sev := 'danger';
      v_reasons := v_reasons || 'الرصيد صار بالسالب - تأكد من تسجيل الوارد'::text;
    end if;
    if v_item.is_critical and v_sev = 'info' then v_sev := 'warning'; end if;
    if new.type = 'waste' then
      v_kind := 'waste'; if v_sev = 'info' then v_sev := 'warning'; end if;
    end if;

    if v_sev <> 'info' or v_r.notify_all_withdrawals then
      v_title := case
        when v_sev = 'danger' then '🚨 '
        when v_sev = 'warning' then '⚠️ '
        else '📦 ' end
        || case when new.type = 'waste' then 'تالف: ' else 'سحب: ' end || v_item.name;
      v_body := v_actor || (case when new.type = 'waste' then ' سجّل تالف ' else ' سحب ' end)
        || private.fmt(v_abs) || ' ' || v_item.unit || ' ' || v_item.name
        || coalesce(' (' || new.reason || ')', '')
        || ' — الباقي: ' || private.fmt(v_after) || ' ' || v_item.unit
        || case when array_length(v_reasons, 1) > 0 then E'\n' || array_to_string(v_reasons, ' • ') else '' end;
      insert into public.notifications(restaurant_id, kind, severity, title, body, movement_id)
        values (new.restaurant_id, v_kind, v_sev, v_title, v_body, new.id);
    end if;

    if v_item.min_qty > 0 and v_before > v_item.min_qty and v_after <= v_item.min_qty then
      insert into public.notifications(restaurant_id, kind, severity, title, body, movement_id)
        values (new.restaurant_id, 'low_stock', 'warning', '📉 قرب يخلص: ' || v_item.name,
          'باقي ' || private.fmt(v_after) || ' ' || v_item.unit || ' من ' || v_item.name
          || ' (الحد الأدنى ' || private.fmt(v_item.min_qty) || ') — وقت الطلب من المورد', new.id);
    end if;

  elsif new.type = 'adjust' and new.reason = 'جرد' then
    -- فرق الجرد يتجمع بإشعار واحد من دالة الجرد
    null;
  end if;
  return new;
end $$;
create trigger trg_movement_after_insert after insert on public.movements
for each row execute function private.movement_after_insert();

-- ===== إشعار نتيجة الجرد =====
create or replace function private.count_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_n int; v_neg int;
begin
  select count(*) filter (where (l->>'diff')::numeric <> 0), count(*) filter (where (l->>'diff')::numeric < 0)
    into v_n, v_neg from jsonb_array_elements(new.lines) l;
  insert into public.notifications(restaurant_id, kind, severity, title, body)
  values (new.restaurant_id, 'count',
    case when new.diff_value < 0 then 'danger' when v_n > 0 then 'warning' else 'info' end,
    '📋 نتيجة الجرد',
    case when v_n = 0 then 'الجرد مطابق 100% — ماكو أي فرق 👌'
      else v_n || ' مواد بيها فرق (' || v_neg || ' ناقصة). قيمة الفرق: '
        || to_char(round(new.diff_value), 'FM999,999,999,990') || ' د.ع' end);
  return new;
end $$;
create trigger trg_count_after_insert after insert on public.stock_counts
for each row execute function private.count_after_insert();

-- ===== إرسال الإشعار لموبايل المدير (Push) =====
create or replace function private.notification_dispatch() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_url text;
begin
  select value into v_url from private.config where key = 'push_url';
  if v_url is not null and exists (select 1 from public.push_subscriptions where restaurant_id = new.restaurant_id) then
    perform net.http_post(url := v_url, body := jsonb_build_object('notification_id', new.id),
      headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 5000);
  end if;
  return new;
end $$;
create trigger trg_notification_dispatch after insert on public.notifications
for each row execute function private.notification_dispatch();

-- ===== الملخص اليومي + الصلاحية + الاشتراك (يشتغل كل ساعة، ينفذ الساعة 10 بليل بتوقيت المطعم) =====
create or replace function private.daily_jobs() returns void
language plpgsql security definer set search_path = '' as $$
declare v_r public.restaurants; v_day date; v_start timestamptz; v_cnt int; v_waste int; v_val numeric;
  v_top text; v_it record;
begin
  for v_r in select * from public.restaurants where is_active loop
    if extract(hour from now() at time zone v_r.timezone) <> 22 then continue; end if;
    v_day := (now() at time zone v_r.timezone)::date;
    v_start := v_day::timestamp at time zone v_r.timezone;

    select count(*) filter (where m.type = 'out'), count(*) filter (where m.type = 'waste'),
      coalesce(sum(-m.qty * case when i.cost_currency = 'USD' then i.cost_price * v_r.usd_rate else i.cost_price end)
        filter (where m.type in ('out','waste')), 0)
      into v_cnt, v_waste, v_val
      from public.movements m join public.items i on i.id = m.item_id
      where m.restaurant_id = v_r.id and m.created_at >= v_start;

    select string_agg(t.name || ' ' || private.fmt(t.q) || ' ' || t.unit, '، ') into v_top from (
      select i.name, i.unit, sum(-m.qty) q from public.movements m join public.items i on i.id = m.item_id
      where m.restaurant_id = v_r.id and m.created_at >= v_start and m.type = 'out'
      group by i.name, i.unit order by sum(-m.qty * greatest(i.cost_price, 1)) desc limit 3) t;

    insert into public.notifications(restaurant_id, kind, severity, title, body, dedupe_key)
    values (v_r.id, 'summary', 'info', '🌙 ملخص اليوم',
      v_cnt || ' عملية سحب، ' || v_waste || ' تالف. قيمة المصروف تقريباً '
      || to_char(round(v_val), 'FM999,999,999,990') || ' د.ع'
      || coalesce(E'\nأكثر شي: ' || v_top, ''),
      'summary:' || v_day)
    on conflict do nothing;

    for v_it in select i.* , coalesce((select sum(qty) from public.movements where item_id = i.id), 0) stock
      from public.items i where i.restaurant_id = v_r.id and not i.archived
        and i.expiry_date is not null and i.expiry_date <= v_day + 3 loop
      if v_it.stock > 0 then
        insert into public.notifications(restaurant_id, kind, severity, title, body, dedupe_key)
        values (v_r.id, 'expiry', case when v_it.expiry_date < v_day then 'danger' else 'warning' end,
          '⏰ صلاحية: ' || v_it.name,
          case when v_it.expiry_date < v_day then 'انتهت صلاحية ' else 'تنتهي صلاحية ' end || v_it.name
          || ' بتاريخ ' || to_char(v_it.expiry_date, 'YYYY/MM/DD') || ' — الموجود ' || private.fmt(v_it.stock) || ' ' || v_it.unit,
          'expiry:' || v_it.id || ':' || v_day)
        on conflict do nothing;
      end if;
    end loop;

    if v_r.subscription_ends_at - now() between interval '0' and interval '3 days' then
      insert into public.notifications(restaurant_id, kind, severity, title, body, dedupe_key)
      values (v_r.id, 'subscription', 'warning', '💳 الاشتراك قرب يخلص',
        'اشتراككم ينتهي بتاريخ ' || to_char(v_r.subscription_ends_at at time zone v_r.timezone, 'YYYY/MM/DD') || '، جددوا حتى ما يتوقف النظام',
        'sub:' || v_day)
      on conflict do nothing;
    end if;
  end loop;
end $$;

select cron.schedule('makhzani-daily-jobs', '0 * * * *', $$select private.daily_jobs()$$);

-- ===== التحديث اللحظي للإشعارات داخل التطبيق =====
alter publication supabase_realtime add table public.notifications;

