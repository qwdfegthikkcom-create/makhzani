# التشغيل والنشر

## نشر الواجهة
الواجهة ملفات ثابتة على GitHub Pages. عند تغيير أي ملف منها ارفع رقم النسخة بـ`index.html` (`?v=`) و`sw.js` (`mk-v`) سوية. الفحص التلقائي يتأكد إنهن متطابقات.

فرع `gh-pages` نسخة من `main`. إذا إعدادات Pages تنشر منه، حدّثه بعد الدمج:
```bash
git fetch origin && git push origin origin/main:gh-pages
```

## نشر قاعدة البيانات والدوال
```bash
supabase link --project-ref pbprckkajrschcvxdhvw
supabase db push --dry-run   # راجع شنو راح يتطبق
supabase db push
supabase functions deploy
```
لا تعدّل migration متطبقة. ضيف ملف جديد دائماً.

## رسائل تأكيد الإيميل
التسجيل يحتاج تأكيد إيميل، وخدمة الإرسال الافتراضية بـSupabase محدودة وما توصل لكل الناس. من إعدادات Auth بـSupabase:
1. فعّل **Confirm email**.
2. ضيف بيانات **Custom SMTP** من خدمة إرسال إيميل.
3. حط رابط الموقع بـ**Site URL** و**Redirect URLs**.

نفس الخدمة ترسل روابط "نسيت كلمة السر".

## إضافة صاحب منصة
يسجل حساب بالتطبيق أولاً، وبعدها من Supabase → SQL Editor:
```sql
insert into public.platform_admins(user_id)
select id from auth.users where email = 'admin@example.com';
```

## تفعيل اشتراك مطعم
من لوحة التحكم `#/admin`، اختار المطعم ومدد اشتراكه. لا تعدله بـSQL مباشرة، لأن التعديل ما ينحفظ بالسجل.

## مراجعة سجل الإدارة
```sql
select created_at, admin_id, action, restaurant_id, details
from public.admin_audit_log order by created_at desc limit 50;
```

## المساعد الذكي
يحتاج السر `ANTHROPIC_API_KEY` بإعدادات Edge Functions. `ANTHROPIC_MODEL` اختياري.
