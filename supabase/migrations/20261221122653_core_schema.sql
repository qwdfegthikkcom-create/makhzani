
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_net;
create extension if not exists pg_cron;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.config (key text primary key, value text not null);

-- ========== المطاعم ==========
create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  code text not null unique,
  timezone text not null default 'Asia/Baghdad',
  work_start time not null default '08:00',
  work_end time not null default '02:00',
  notify_all_withdrawals boolean not null default true,
  usd_rate numeric not null default 1500 check (usd_rate > 0),
  plan text not null default 'trial',
  subscription_ends_at timestamptz not null default (now() + interval '30 days'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.members (
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','manager')),
  display_name text not null default 'المدير',
  created_at timestamptz not null default now(),
  primary key (restaurant_id, user_id)
);
create index on public.members(user_id);

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 40),
  role text not null default 'worker' check (role in ('worker','storekeeper')),
  pin_hash text not null,
  active boolean not null default true,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
create index on public.staff(restaurant_id);

create table private.staff_sessions (
  token uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '30 days'),
  created_at timestamptz not null default now()
);

-- ========== المواد ==========
create table public.items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  category text not null default 'عام',
  unit text not null default 'كيلو',
  min_qty numeric not null default 0 check (min_qty >= 0),
  alert_qty numeric check (alert_qty is null or alert_qty > 0),
  is_critical boolean not null default false,
  cost_price numeric not null default 0 check (cost_price >= 0),
  cost_currency text not null default 'IQD' check (cost_currency in ('IQD','USD')),
  expiry_date date,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.items(restaurant_id);

-- ========== الحركات (سجل لا يتعدل ولا ينمسح) ==========
create table public.movements (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete restrict,
  type text not null check (type in ('in','out','waste','adjust')),
  qty numeric not null check (qty <> 0),
  reason text,
  note text,
  unit_cost numeric,
  by_staff_id uuid references public.staff(id) on delete set null,
  by_user_id uuid references auth.users(id) on delete set null,
  actor_name text not null default '',
  client_id uuid unique,
  created_at timestamptz not null default now(),
  constraint qty_sign check (
    (type = 'in' and qty > 0) or (type in ('out','waste') and qty < 0) or type = 'adjust')
);
create index on public.movements(restaurant_id, created_at desc);
create index on public.movements(item_id);

-- ========== الجرد ==========
create table public.stock_counts (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  by_user_id uuid references auth.users(id) on delete set null,
  actor_name text not null default '',
  lines jsonb not null,
  diff_value numeric not null default 0,
  note text,
  created_at timestamptz not null default now()
);
create index on public.stock_counts(restaurant_id, created_at desc);

-- ========== الإشعارات ==========
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  kind text not null,
  severity text not null default 'info' check (severity in ('info','warning','danger')),
  title text not null,
  body text not null,
  movement_id uuid references public.movements(id) on delete set null,
  is_read boolean not null default false,
  pushed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications(restaurant_id, created_at desc);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions(restaurant_id);

-- ========== رصيد كل مادة (يُحسب من الحركات) ==========
create view public.item_stock with (security_invoker = true) as
select i.*,
  coalesce((select sum(m.qty) from public.movements m where m.item_id = i.id), 0) as stock,
  (select max(m.created_at) from public.movements m where m.item_id = i.id) as last_move_at
from public.items i;

