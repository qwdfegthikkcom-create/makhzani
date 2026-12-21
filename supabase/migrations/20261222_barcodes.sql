-- الباركود: عمود + فهرس فريد لكل مطعم + توليد EAN-13 داخلي + إرجاعه لمواد الموظف
alter table public.items add column barcode text check (barcode is null or barcode ~ '^[0-9A-Za-z\-\.]{4,40}$');
create unique index items_barcode_per_restaurant on public.items(restaurant_id, barcode) where barcode is not null;
-- (انظر Supabase: item_stock أعيد بناؤه، private.new_ean13، public.owner_generate_barcodes، public.staff_items مع barcode)
