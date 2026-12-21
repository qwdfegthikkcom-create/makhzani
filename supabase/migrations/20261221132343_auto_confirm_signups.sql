
-- تأكيد الحسابات تلقائياً حتى أصحاب المطاعم يدخلون مباشرة بدون رسالة تأكيد
create or replace function private.auto_confirm_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is null then new.email_confirmed_at := now(); end if;
  return new;
end $$;
drop trigger if exists trg_auto_confirm_user on auth.users;
create trigger trg_auto_confirm_user before insert on auth.users
for each row execute function private.auto_confirm_user();

update auth.users set email_confirmed_at = now() where email_confirmed_at is null;

