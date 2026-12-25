/* مخزني — قراءة الفاتورة من الصورة: تصغير الصورة، وتحويل المكتوب بالفاتورة لوحدة وعملة المادة بمخزنك */
(function () {
  'use strict';
  const near = (n, d) => Math.round(n * 10 ** d) / 10 ** d;
  /* ---------- الحساب (بدون واجهة، ينفحص بـtests/scan.test.js) ---------- */
  // raw: السطر مثل ما انقرا {name, qty, unit, price, cur, sure}. يرجع كمية وسعر بوحدة المادة وعملتها، وتنبيه إذا يحتاج ينكتب باليد
  function fit(raw, it, rate) {
    const old = +it.cost_price ? +it.cost_price : '', f = raw.unit ? window.MKCost.factor(it, raw.unit) : 1;
    if (!(f > 0)) return { qty: '', unit_cost: old, warn: `مكتوب بال${raw.unit} ومادتك بال${it.unit}. اكتب الكمية والسعر بال${it.unit}` };
    const usd = it.cost_currency === 'USD', cur = raw.cur === 'USD' === usd ? 1 : usd ? 1 / rate : rate;
    const cost = raw.price ? near(raw.price / f * cur, usd ? 4 : 2) : '';
    // السعر بعيد عن آخر سعر: على الأغلب صفر زايد أو ناقص، أو الوحدة غير
    const far = cost && old && (cost > old * 4 || cost < old / 4);
    return { qty: raw.qty ? near(raw.qty * f, 4) : '', unit_cost: cost,
      warn: !raw.qty || !raw.price ? 'رقم ما بين بالصورة. اكتبه إنت' : !raw.sure ? 'مو واضح. تأكد من الأرقام' : far ? 'السعر بعيد عن آخر سعر. تأكد من الرقم والوحدة' : '' };
  }
  // يضيف المقروء على المسودة. الصفحة الثانية من نفس الفاتورة تنضاف وتبقى الأولى، واللي كاتبه المدير يبقى. المورد المكتوب بالورقة هو الصح إذا نعرفه
  function merge(d, r, items, sups, rate, today) {
    const lines = r.lines.map(l => {
      const raw = { name: l.name, qty: l.qty, unit: l.unit, price: l.price, cur: r.currency, sure: l.sure }, it = items.find(i => i.id === l.item_id) || window.MKCost.byName(items, l.name);
      return { item_id: it?.id || '', qty: '', unit_cost: '', expiry_date: '', raw, ...(it ? fit(raw, it, rate) : {}) };
    });
    const sup = sups.find(s => s.id === r.supplier_id) || window.MKCost.byName(sups, r.supplier);
    return { ...d, supplier_id: sup?.id || d.supplier_id, new_sup: sup ? '' : r.supplier || d.new_sup || '', no: d.no || r.no || '', date: d.date === today && r.date || d.date,
      // المجموع المكتوب بآخر صفحة هو مجموع الفاتورة كلها
      seen: r.total ? near(r.total * (r.currency === 'USD' ? rate : 1), 0) : d.seen || 0, lines: [...d.lines.filter(l => l.item_id || l.qty || l.raw), ...lines] };
  }

  /* ---------- الصورة ---------- */
  const LONG = 2000, MAX = 2.6e6;
  // الرسم من جديد يشيل مكان التصوير وباقي المعلومات المخفية، ويعدّل الصورة المكلوبة
  const shrink = file => new Promise((ok, no) => {
    const src = URL.createObjectURL(file), im = new Image(), bad = () => { URL.revokeObjectURL(src); no(new Error('الصورة ما تنفتح. جرب صورة ثانية')); };
    im.onerror = bad;
    im.onload = () => {
      const w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, LONG / Math.max(w, h)), c = document.createElement('canvas'), x = c.getContext('2d');
      if (!w || !h) return bad();
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      const out = [0.85, 0.7, 0.5].map(q => c.toDataURL('image/jpeg', q)).find(d => d.length <= MAX);
      if (!out?.startsWith('data:image/jpeg')) return bad();
      URL.revokeObjectURL(src); ok(out.slice(out.indexOf(',') + 1));
    };
    im.src = src;
  });
  window.MKScan = { fit, merge, shrink };
})();
