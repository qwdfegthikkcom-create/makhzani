-- إلغاء التأكيد التلقائي: الحساب الجديد لازم يأكد إيميله من الرابط
drop trigger if exists trg_auto_confirm_user on auth.users;
drop function if exists private.auto_confirm_user();
