/* مخزني — المطعم التجريبي (#/demo): نفس صفحات التطبيق، وبداله السيرفر مخزن مثال بذاكرة الصفحة.
   ما يتصل بالسيرفر، وما يحفظ شي بالموبايل، ويختفي كله أول ما يطلع الزائر. القواعد نفس دوال قاعدة البيانات */
(function () {
  'use strict';
  const RID = 'demo', ME = 'المدير', DAYS = 35; // شهر كامل ويه زيادة، حتى الربح الصافي يطلع صحيح بأي يوم من الشهر
  const SHIFT = 'نقل بين المخازن', NOT_KITCHEN = ['ضيافة', 'وجبة موظفين', 'فرع ثاني'];

  // أسماء المثال بالكردي. مو بـku.js حتى ما تنترجم مواد المطاعم الحقيقية
  MKI18N.more({
    'مطعم المثال': 'ڕێستۆرانتی نموونە', 'المواد الجافة': 'کەرەستەی وشک', 'الثلاجة': 'بەفرگر', 'المشروبات': 'خواردنەوەکان', 'رز بسمتي': 'برنجی بەسمەتی', 'زيت': 'زەیت',
    'معجون طماطة': 'دۆشاوی تەماتە', 'بهارات مشكلة': 'بەهاراتی تێکەڵ', 'تغليف': 'پێچانەوە', 'علب سفري': 'قوتووی سەفەری', 'مشروبات': 'خواردنەوە', 'ماي': 'ئاو',
    'لحوم': 'گۆشت', 'لحم غنم': 'گۆشتی مەڕ', 'دجاج': 'مریشک', 'خضار': 'سەوزە', 'طماطة': 'تەماتە', 'بصل': 'پیاز',
    'مخبز': 'نانەوا', 'خبز': 'نان', 'لبن': 'ماست', 'مشروب غازي': 'خواردنەوەی گازی', 'مواد جافة': 'کەرەستەی وشک', 'علي': 'عەلی',
    'زينب': 'زەینەب', 'محمد': 'محەمەد', 'قصابة الريف': 'قەسابی لادێ', 'لحم ودجاج': 'گۆشت و مریشک', 'علوة الخضار': 'عەلوەی سەوزە', 'خضار وخبز': 'سەوزە و نان',
    'شركة المواد الغذائية': 'کۆمپانیای خۆراک', 'رز وزيت ومشروبات': 'برنج و زەیت و خواردنەوە', 'كباب': 'کەباب', 'تمن ودجاج': 'برنج و مریشک', 'تكة دجاج': 'تکەی مریشک', 'للبراد': 'بۆ بەفرگر',
    'إيجار': 'کرێ', 'رواتب': 'مووچە', 'مولدة وكهرباء': 'مۆلیدە و کارەبا', 'تصليح الثلاجة': 'چاککردنەوەی بەفرگر', 'ألبان': 'شیرەمەنی',
  });

  window.MKDemo = function ({ S, API, store, push, isoDay }) {
    const { uuid, fmt, money } = window.UI, { factor, calc } = window.MKCost;
    const db = { items: [], moves: [], batches: [], uses: [], sups: [], invoices: [], pays: [], recipes: [], sales: [], counts: [], transfers: [], expenses: [], staff: [], notes: [], asks: [] };
    const rest = { id: RID, name: 'مطعم المثال', code: 'MTHAL0', timezone: 'Asia/Baghdad', work_start: '06:00:00', work_end: '02:00:00', notify_all_withdrawals: true, usd_rate: 1500, plan: 'monthly', is_active: true,
      expiry_alert_days: 5, block_reason: null, summary_hour: 0, phone: null, signup_state: null, features_off: ['scan', 'photos', 'branches', 'transfer', 'chat'], store_names: ['المواد الجافة', 'الثلاجة', 'المشروبات'], count_every: 'week',
      subscription_ends_at: new Date(Date.now() + 200 * 864e5).toISOString(), created_at: new Date(Date.now() - DAYS * 864e5).toISOString(), first_paid_at: null, my_role: 'owner', my_name: ME };

    /* ---------- أدوات ---------- */
    let clock = 0, live = null; // clock: وقت البيانات الجاهزة. صفر يعني هسه
    const now = () => clock || Date.now(), iso = () => new Date(now()).toISOString(), day = t => isoDay(new Date(t ?? now()));
    const r6 = n => Math.round(n * 1e6) / 1e6, sum = (list, f) => list.reduce((a, x) => a + (+f(x) || 0), 0);
    const no = m => { throw Object.assign(new Error(m), { raw: 'demo' }); };
    const by = (list, id, m = 'ما لكيناها') => list.find(x => x.id === id) || no(m);
    const item = id => by(db.items, id, 'المادة غير موجودة'), key = t => String(t).trim().toLowerCase();
    const newest = (list, k = 'created_at') => [...list].reverse().sort((a, b) => a[k] < b[k] ? 1 : a[k] > b[k] ? -1 : 0);
    const cost = it => +it.cost_price * (it.cost_currency === 'USD' ? rest.usd_rate : 1);
    const between = (v, a, b) => (!a || v >= a) && (!b || v <= b);
    const names = list => [...new Set(list)].join('، ') || null;
    // المستخدم الحالي مدير. الموظف للبيانات الجاهزة
    const who = s => s ? { by_staff_id: s.id, by_user_id: null, actor_name: s.name } : { by_staff_id: null, by_user_id: 'me', actor_name: ME };

    function notify(kind, severity, title, body, movement_id = null) {
      const n = { id: uuid(), restaurant_id: RID, kind, severity, title, body, movement_id, is_read: false, created_at: iso() };
      db.notes.push(n); if (live && !clock) setTimeout(() => live({ ...n }));
    }

    /* ---------- الحركات ---------- */
    const dated = id => db.batches.filter(b => b.item_id === id && b.qty_left > 0).sort((a, b) => a.expiry_date < b.expiry_date ? -1 : 1);
    const syncExpiry = it => { it.expiry_date = dated(it.id)[0]?.expiry_date || null; };
    function take(mv, qty, first) {
      for (const b of dated(mv.item_id).sort((a, c) => (c.id === first) - (a.id === first))) {
        if (qty <= 1e-6) break;
        const n = Math.min(b.qty_left, qty); b.qty_left = r6(b.qty_left - n); qty -= n; db.uses.push({ move: mv.id, batch: b, qty: n });
      }
    }
    // الموجود بدون تاريخ ينسحب أول، وبعده الأقرب صلاحية
    function useBatches(it, m) {
      if (!m.expiry_date && !db.batches.some(b => b.item_id === it.id)) return;
      if (m.reversal_of) {
        db.uses.filter(u => u.move === m.reversal_of).forEach(u => { u.batch.qty_left = Math.min(u.batch.qty, r6(u.batch.qty_left + u.qty)); });
        db.batches.filter(b => b.movement_id === m.reversal_of).forEach(b => { b.qty_left = 0; });
      } else if (m.qty > 0) {
        if (m.expiry_date) db.batches.push({ id: uuid(), restaurant_id: RID, item_id: it.id, expiry_date: m.expiry_date, qty: m.qty, qty_left: m.qty, movement_id: m.id, created_at: m.created_at });
      } else if (m.batch_id || m.reason === 'منتهي الصلاحية') take(m, -m.qty, m.batch_id);
      else take(m, -m.qty - Math.max(it.stock - m.qty - sum(dated(it.id), b => b.qty_left), 0));
      const over = sum(dated(it.id), b => b.qty_left) - Math.max(it.stock, 0);
      if (over > 0) take(m, over);
      syncExpiry(it);
    }
    function alertOut(it, m) {
      const q = Math.abs(m.qty), t = new Date(now()).toTimeString().slice(0, 5), a = rest.work_start.slice(0, 5), b = rest.work_end.slice(0, 5), waste = m.type === 'waste', why = [];
      const big = it.alert_qty && q >= it.alert_qty, late = !(a <= b ? t >= a && t <= b : t >= a || t <= b);
      if (big) why.push(`كمية كبيرة (الحد ${fmt(it.alert_qty)})`);
      if (late) why.push('خارج وقت الدوام');
      if (it.stock < 0) why.push('الرصيد صار بالسالب - تأكد من تسجيل الوارد');
      const sev = why.length ? 'danger' : it.is_critical || waste ? 'warning' : 'info';
      if (!m.sale_id && !m.transfer_id && !m.request_id && (sev !== 'info' || rest.notify_all_withdrawals)) {
        notify(waste ? 'waste' : big ? 'big_withdraw' : late ? 'after_hours' : 'withdraw', sev, { danger: '🚨 ', warning: '⚠️ ', info: '📦 ' }[sev] + (waste ? 'تالف: ' : 'سحب: ') + it.name,
          `${m.actor_name}${waste ? ' سجّل تالف ' : ' سحب '}${fmt(q)} ${it.unit} ${it.name}${m.reason ? ` (${m.reason})` : ''} — الباقي: ${fmt(it.stock)} ${it.unit}${why.length ? '\n' + why.join(' • ') : ''}`, m.id);
      }
      if (it.min_qty > 0 && it.stock - m.qty > it.min_qty && it.stock <= it.min_qty) notify('low_stock', 'warning', '📉 قرب يخلص: ' + it.name, `باقي ${fmt(it.stock)} ${it.unit} من ${it.name} (الحد الأدنى ${fmt(it.min_qty)}) — وقت الطلب من المورد`, m.id);
    }
    function put(x, staff) {
      const it = item(x.item_id);
      const m = { id: uuid(), restaurant_id: RID, reason: null, note: null, unit_cost: null, client_id: null, reversal_of: null, reversed_by: null, expiry_date: null, batch_id: null, invoice_id: null, sale_id: null, transfer_id: null, request_id: null, ...who(staff), ...x, created_at: iso() };
      m.qty = r6(m.qty);
      const old = m.reversal_of && by(db.moves, m.reversal_of), was = +it.cost_price;
      if (old) Object.assign(m, { unit_cost: old.unit_cost, cost_iqd: old.cost_iqd });
      else {
        if (m.type !== 'in' || m.unit_cost === null) m.unit_cost = was;
        else if (m.unit_cost > 0 && m.unit_cost !== was && (!m.transfer_id || !was)) {
          it.cost_price = m.unit_cost;
          if (!m.invoice_id) priceRise([{ it, was }]);
        }
        m.cost_iqd = m.unit_cost * (it.cost_currency === 'USD' ? rest.usd_rate : 1);
      }
      it.stock = r6(it.stock + m.qty); it.last_move_at = m.created_at;
      db.moves.push(m); useBatches(it, m);
      if (m.type === 'out' || m.type === 'waste') alertOut(it, m);
      return m;
    }
    function undoMove(m, reason) {
      const n = put({ item_id: m.item_id, type: 'adjust', qty: -m.qty, reason: 'تصحيح', note: reason || null, reversal_of: m.id });
      m.reversed_by = n.id; return n;
    }
    // صعد السعر: المواد، وشكد نزل ربح الصحن
    function priceRise(list, from) {
      const up = list.filter(x => x.was > 0 && x.it.cost_price >= x.was * 1.01); if (!up.length) return;
      const cur = x => v => x.it.cost_currency === 'USD' ? '$' + fmt(v) : money(v);
      const old = i => (up.find(x => x.it.id === i.id)?.was ?? i.cost_price) * (i.cost_currency === 'USD' ? rest.usd_rate : 1);
      const dishes = db.recipes.filter(r => r.sell_price && r.lines.some(l => up.some(x => x.it.id === l.item_id))).map(r => [r.name, r.sell_price - dish(r, old), r.sell_price - dish(r)]).filter(d => Math.round(d[1]) > Math.round(d[2]));
      notify('price_rise', up.some(x => x.it.cost_price >= x.was * 1.2) || dishes.some(d => d[2] <= 0) ? 'danger' : 'warning',
        '📈 ' + (up.length === 1 ? 'صعد سعر ' + up[0].it.name : up.length === 2 ? 'صعد سعر مادتين' : `صعد سعر ${up.length} مواد`) + (from ? ' من ' + from : ''),
        up.map(x => `${x.it.name}: من ${cur(x)(x.was)} إلى ${cur(x)(x.it.cost_price)} (+${Math.round((x.it.cost_price / x.was - 1) * 100)}%)`).join('\n')
        + (dishes.length ? '\nربح الصحن نزل:\n' + dishes.slice(0, 4).map(d => `${d[0]}: من ${money(d[1])} إلى ${money(d[2])}`).join('\n') + '\nراجع سعر البيع.' : ''));
    }
    // كلفة الصحن، أو null إذا سعر أحد المكونات ناقص
    const dish = (r, price = cost) => { const c = calc({ ...r, lines: r.lines.map(l => ({ ...l, cost: l.cost_iqd })) }, db.items, price); return c.missing.length || c.unpriced.length ? null : c.per; };

    /* ---------- المواد ---------- */
    function saveItem(it) {
      const row = { name: String(it.name).trim(), category: it.category || 'عام', unit: it.unit || 'قطعة', min_qty: +it.min_qty || 0, alert_qty: +it.alert_qty || null, is_critical: !!it.is_critical, cost_price: +it.cost_price || 0,
        cost_currency: it.cost_currency || 'IQD', supplier_id: it.supplier_id || null, archived: !!it.archived, barcode: String(it.barcode || '').trim() || null, store: +it.store || 1 };
      if (row.barcode && db.items.some(x => x.id !== it.id && x.barcode === row.barcode)) no('هذا الباركود مستخدم لمادة ثانية بالمخزن');
      if (it.id) return Object.assign(item(it.id), row);
      const x = { id: uuid(), restaurant_id: RID, ...row, expiry_date: null, created_at: iso(), pack_qty: null, pack_unit: null, sale_deduct: null, stock: 0, last_move_at: null };
      db.items.push(x); return x;
    }
    function storeMove(to, lines, note, client_id, staff) {
      const done = client_id && db.transfers.find(t => t.client_id === client_id); if (done) return done.id;
      const from = item(lines[0].item_id).store, here = rest.store_names[from - 1], there = rest.store_names[to - 1];
      if (from === to) no('المادة بنفس هذا المخزن. اختار مخزن ثاني');
      for (const l of lines) { const it = item(l.item_id); if (!(l.qty > 0)) no(`كمية ${it.name} غير صحيحة`); if (l.qty > it.stock + 0.0005) no(`الموجود من ${it.name} بس ${fmt(Math.max(it.stock, 0))} ${it.unit}`); }
      const t = { id: uuid(), from_id: RID, to_id: RID, from_name: here, to_name: there, from_store: from, to_store: to, note: note || null, ...who(staff), client_id, created_at: iso(), voided_at: null, voided_by: null, lines: [], total_iqd: 0 };
      for (const l of lines) {
        const it = item(l.item_id); let x = db.items.find(i => i.store === to && key(i.name) === key(it.name));
        const fresh = !x || x.archived;
        if (!x) { x = saveItem({ ...it, id: null, barcode: null, min_qty: 0, store: to }); Object.assign(x, { pack_qty: it.pack_qty, pack_unit: it.pack_unit }); }
        x.archived = false;
        const k = factor(x, it.unit) || no(`وحدة ${it.name} مختلفة بالمخزن الثاني. خلي الوحدة نفسها أول`), base = { reason: SHIFT, transfer_id: t.id };
        const out = put({ item_id: it.id, type: 'out', qty: -l.qty, note: 'نقل إلى ' + there, ...base }, staff), used = db.uses.filter(u => u.move === out.id);
        const into = (q, d) => q > 1e-6 && put({ item_id: x.id, type: 'in', qty: q * k, note: 'نقل من ' + here, unit_cost: it.cost_price / k || null, expiry_date: d, ...base }, staff);
        used.forEach(u => into(u.qty, u.batch.expiry_date)); into(l.qty - sum(used, u => u.qty), null); // الصلاحية تروح ويه المادة
        t.lines.push({ item_id: it.id, name: it.name, unit: it.unit, qty: +l.qty, new: fresh, to_item: x.id }); t.total_iqd += Math.round(l.qty * cost(it));
      }
      db.transfers.push(t);
      if (rest.notify_all_withdrawals) notify('transfer', 'info', '🔁 نقل إلى ' + there, `${t.actor_name} نقل من ${here}: ${t.lines.map(l => `${l.name} ${fmt(l.qty)} ${l.unit}`).join('، ')}`);
      return t.id;
    }

    /* ---------- الموردين والفواتير ---------- */
    const supOf = id => by(db.sups, id, 'المورد غير موجود');
    function saveInvoice(v) {
      const done = v.client_id && db.invoices.find(x => x.client_id === v.client_id); if (done) return done.id;
      const s = supOf(v.supplier_id), d = v.date || day();
      if (v.no && db.invoices.some(x => x.supplier_id === s.id && x.invoice_no === v.no && !x.voided_at)) no(`فاتورة رقم ${v.no} مسجلة من قبل لهذا المورد`);
      if (v.due && v.due < d) no('تاريخ التسديد قبل تاريخ الفاتورة');
      const inv = { id: uuid(), restaurant_id: RID, supplier_id: s.id, invoice_no: v.no || null, invoice_date: d, due_date: v.due || null, total_iqd: 0, note: v.note || null, ...who(), client_id: v.client_id, created_at: iso(), voided_at: null, voided_by: null, void_reason: null, lines: [] }, up = [];
      for (const l of v.lines) {
        const it = item(l.item_id), was = +it.cost_price; if (!up.some(x => x.it === it)) up.push({ it, was });
        const m = put({ item_id: it.id, type: 'in', qty: +l.qty, reason: 'فاتورة مورد', note: s.name + (v.no ? ' — فاتورة ' + v.no : ''), unit_cost: +l.unit_cost, expiry_date: l.expiry_date || null, invoice_id: inv.id });
        inv.lines.push({ id: uuid(), invoice_id: inv.id, item_id: it.id, qty: +l.qty, unit_cost: +l.unit_cost, prev_cost: was || null, currency: it.cost_currency, total_iqd: Math.round(l.qty * m.cost_iqd), expiry_date: l.expiry_date || null, movement_id: m.id });
        it.supplier_id ||= s.id;
      }
      inv.total_iqd = sum(inv.lines, l => l.total_iqd); db.invoices.push(inv);
      if (v.paid > 0) pay(s.id, { amount: v.paid, date: d, note: 'مدفوع ويه الفاتورة' }, inv.id);
      priceRise(up, s.name);
      return inv.id;
    }
    function pay(supplier_id, p, invoice_id = null) {
      if (!(+p.amount > 0)) no('المبلغ غير صحيح');
      const x = { id: uuid(), restaurant_id: RID, supplier_id, invoice_id, amount_iqd: +p.amount, paid_on: p.date || day(), note: p.note || null, ...who(), client_id: p.client_id, created_at: iso(), voided_at: null, voided_by: null };
      db.pays.push(x); return x.id;
    }

    /* ---------- البيع ---------- */
    // البيع المسجل بعد الجرد: الرصيد هو اللي انعد، فينكتب بالجرد وما ينقص مرة ثانية
    function countLate(id, used, k, qty) {
      const c = db.counts.find(x => x.created_at >= used && x.lines.some(l => l.item_id === id)); if (!c) return false;
      const l = c.lines.find(x => x.item_id === id); l[k] = (+l[k] || 0) + qty;
      if (k === 'late') c.diff_value += qty * l.cost;
      return true;
    }
    function recordSale(v, staff) {
      const done = v.client_id && db.sales.find(x => x.client_id === v.client_id); if (done) return done.id;
      const [y, mo, d] = v.day.split('-').map(Number), end = new Date(y, mo - 1, d + 1).getTime(), waste = v.waste || null, same = v.counted && newest(db.counts).find(c => day(c.created_at) === v.day);
      const s = { id: uuid(), restaurant_id: RID, sold_on: v.day, used_at: same ? same.created_at : new Date(Math.min(now(), end)).toISOString(), ...who(staff), client_id: v.client_id, created_at: iso(), voided_at: null, voided_by: null, waste_reason: waste, kitchen: {}, lines: [] };
      const need = new Map();
      v.lines.forEach((l, i) => {
        const r = by(db.recipes, l.recipe_id, 'الأكلة غير موجودة'), qty = +l.qty;
        s.lines.push({ pos: i + 1, name: r.name, qty, sell_price: waste ? 0 : r.sell_price, cost_iqd: dish(r) });
        r.lines.filter(x => x.item_id).forEach(x => { const it = item(x.item_id), f = factor(it, x.unit) ?? no(`صلّح وحدة ${it.name} بأكلة ${r.name} أول`); need.set(it, (need.get(it) || 0) + x.qty * f * qty / r.portions); });
      });
      s.total_iqd = Math.round(sum(s.lines, l => l.qty * l.sell_price)); s.cost_iqd = Math.round(sum(s.lines, l => l.qty * l.cost_iqd)); db.sales.push(s);
      const note = s.lines.map(l => `${l.name} ×${fmt(l.qty)}`).join('، '), type = waste ? 'waste' : 'out', me = waste ? who(staff) : { by_staff_id: null, by_user_id: 'me', actor_name: 'البيع' }, minus = [];
      const cut = (id, q) => put({ item_id: id, type, qty: -q, reason: waste, note, sale_id: s.id, ...me });
      for (let [it, q] of need) {
        const skip = v.skip ? v.skip.includes(it.id) : it.sale_deduct === false;
        if (v.skip) it.sale_deduct = !skip;
        q = r6(q);
        if (skip) { s.kitchen[it.id] = q; countLate(it.id, s.used_at, 'need', q); continue; }
        if (countLate(it.id, s.used_at, 'late', q)) { cut(it.id, q); put({ item_id: it.id, type: 'adjust', qty: q, reason: 'جرد', note: (waste ? 'أكل خربان' : 'بيع') + ' انسجل بعد الجرد', sale_id: s.id, ...me }); continue; }
        // ما يكفي بهذا المخزن: الباقي من نفس المادة بالمخازن الثانية
        if (it.stock < q) for (const o of db.items.filter(x => x !== it && !x.archived && key(x.name) === key(it.name) && x.stock > 0 && factor(x, it.unit))) {
          const f = factor(o, it.unit), n = Math.min(o.stock, (q - Math.max(it.stock, 0)) * f); if (n <= 0) break;
          cut(o.id, n); q = r6(q - n / f);
        }
        if (q > 0) { if (it.stock < q - 0.0005) minus.push(it.name); cut(it.id, q); }
      }
      if (minus.length) notify('sale', 'danger', waste ? '🚨 المسجل أكثر من الموجود' : '🚨 البيع أكثر من الموجود', `الرصيد صار بالسالب: ${minus.join('، ')}\nتأكد من تسجيل الوارد أو سوي جرد.`);
      if (waste) notify('waste', 'warning', '⚠️ أكل خربان: ' + note, `${s.actor_name} سجّله (${waste})\nالخسارة ${money(s.cost_iqd)} من المكونات`);
      else if (staff) notify('sale', 'info', `🧾 ${staff.name} سجّل بيع: ${money(s.total_iqd)}`, note);
      return s.id;
    }
    function voidSale(id) {
      const s = by(db.sales, id, 'البيع غير موجود'), what = s.waste_reason ? 'أكل خربان' : 'بيع'; if (s.voided_at) no('هذا البيع ملغي من قبل');
      const mine = db.moves.filter(m => m.sale_id === id && !m.reversed_by);
      for (const i of new Set(mine.map(m => m.item_id))) {
        const list = mine.filter(m => m.item_id === i), took = sum(list.filter(m => m.type !== 'adjust'), m => m.qty), late = sum(list.filter(m => m.type === 'adjust'), m => m.qty);
        list.forEach(m => undoMove(m, 'إلغاء ' + what));
        if (late) countLate(i, s.used_at, 'late', -late);
        else if (countLate(i, s.used_at, 'late', took)) put({ item_id: i, type: 'adjust', qty: took, reason: 'جرد', note: what + ' انلغى بعد الجرد', sale_id: id, actor_name: 'البيع' });
      }
      Object.entries(s.kitchen).forEach(([i, q]) => countLate(i, s.used_at, 'need', -q));
      Object.assign(s, { voided_at: iso(), voided_by: ME });
      notify('correction', 'warning', `✏️ إلغاء ${what} يوم ${s.sold_on.split('-').join('/')}`, `${ME} ألغى ${what}${s.waste_reason ? '' : ' بقيمة ' + money(s.total_iqd)} سجّله ${s.actor_name}، والمكونات رجعت للمخزن.`);
    }

    /* ---------- الجرد ---------- */
    function stockCount(lines, note, client_id) {
      const done = client_id && db.counts.find(c => c.client_id === client_id); if (done) return done;
      const c = { id: uuid(), restaurant_id: RID, ...who(), lines: [], diff_value: 0, note: note || null, client_id, stores: [], created_at: null };
      for (const l of lines) {
        const it = item(l.item_id), actual = +l.actual, system = it.stock, price = cost(it), prev = newest(db.counts).find(x => x.lines.some(y => y.item_id === it.id)), last = prev?.lines.find(y => y.item_id === it.id);
        const since = prev?.created_at || null, f = { in: 0, sale: 0, out: 0, waste: 0, kitchen: 0 };
        for (const m of db.moves) {
          if (m.item_id !== it.id || (since && m.created_at <= since)) continue;
          const o = m.reversal_of && by(db.moves, m.reversal_of), s = db.sales.find(x => x.id === (o || m).sale_id);
          const k = s?.waste_reason ? 'waste' : s ? 'sale' : o && since && o.created_at <= since ? 'fix' : (o || m).type;
          if (k in f) f[k] += k === 'in' ? m.qty : -m.qty;
          if (k === 'out' && !NOT_KITCHEN.includes((o || m).reason)) f.kitchen -= m.qty;
        }
        const start = +last?.actual || 0, need = sum(db.sales.filter(s => !s.voided_at && (!since || s.used_at > since)), s => s.kitchen[it.id]);
        c.lines.push({ item_id: it.id, name: it.name, unit: it.unit, system, actual, diff: r6(actual - system), value: (actual - system) * price, cost: price, since, start, in: r6(f.in), sold: r6(f.sale), out: r6(f.out), kitchen: r6(f.kitchen), waste: r6(f.waste), fix: r6(system - start - f.in + f.sale + f.out + f.waste), need: r6(need) });
        if (actual !== system) put({ item_id: it.id, type: 'adjust', qty: actual - system, reason: 'جرد' });
        if (!c.stores.includes(it.store)) c.stores.push(it.store);
      }
      if (!c.lines.length) no('اكتب الموجود لمادة وحدة على الأقل');
      c.diff_value = sum(c.lines, l => l.value); c.created_at = iso(); db.counts.push(c); return c;
    }
    const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return isoDay(new Date(y, m - 1, d + n)); };
    function countPlan() {
      const every = rest.count_every, on = [...new Set(db.items.filter(i => !i.archived).map(i => i.store))].sort();
      return { every, stores: on.map(n => {
        const c = newest(db.counts).find(x => x.stores.includes(n)), last = c ? day(c.created_at) : null, base = last || day(rest.created_at), [y, m, d] = base.split('-').map(Number);
        const due = every === 'week' ? addDays(base, 7) : every === 'half' ? addDays(base, 15) : every === 'month' ? isoDay(new Date(y, m, Math.min(d, new Date(y, m + 1, 0).getDate()))) : null;
        return { store: n, last, due, now: !!due && due <= day() };
      }) };
    }

    /* ---------- التقارير والربح ---------- */
    function report(from, to) {
      const list = db.moves.filter(m => !m.reversed_by && !m.reversal_of && !(m.transfer_id && m.reason === SHIFT) && (!from || m.created_at >= from) && (!to || m.created_at < to));
      const group = (rows, k) => { const g = new Map(); rows.forEach(m => { const x = k(m); g.has(x) ? g.get(x).push(m) : g.set(x, [m]); }); return [...g]; };
      const of = (l, t) => l.filter(m => m.type === t), v = m => Math.abs(m.qty) * m.cost_iqd, n = l => new Set(l.map(m => m.sale_id || m.id)).size;
      const vals = l => ({ in_v: sum(of(l, 'in'), v), out_v: sum(of(l, 'out'), v), waste_v: sum(of(l, 'waste'), v), adjust_v: sum(of(l, 'adjust'), m => m.qty * m.cost_iqd) });
      const q = (l, t) => r6(sum(of(l, t), m => t === 'adjust' ? m.qty : Math.abs(m.qty)));
      return { totals: { count: list.length, ...vals(list), out_n: of(list, 'out').length, in_n: of(list, 'in').length, waste_n: n(of(list, 'waste')), adjust_n: of(list, 'adjust').length },
        items: group(list, m => m.item_id).map(([id, l]) => { const i = item(id); return { id, name: i.name, category: i.category, unit: i.unit, ...vals(l), in_q: q(l, 'in'), out_q: q(l, 'out'), waste_q: q(l, 'waste'), adjust_q: q(l, 'adjust') }; }).sort((a, b) => b.out_v - a.out_v),
        people: group(list.filter(m => m.type === 'out' || m.type === 'waste'), m => m.actor_name).map(([name, l]) => ({ name, out_n: of(l, 'out').length, out_v: vals(l).out_v, waste_n: n(of(l, 'waste')), waste_v: vals(l).waste_v })).sort((a, b) => b.out_v + b.waste_v - a.out_v - a.waste_v),
        days: group(list, m => day(m.created_at)).map(([d, l]) => ({ day: d, ...vals(l) })).sort((a, b) => a.day < b.day ? -1 : 1) };
    }
    function profitOf(from, to) {
      const sold = db.sales.filter(s => !s.voided_at && between(s.sold_on, from, to)), rows = sold.filter(s => !s.waste_reason).flatMap(s => s.lines), bad = sold.filter(s => s.waste_reason).flatMap(s => s.lines), full = l => l.cost_iqd !== null && l.sell_price > 0;
      const used = new Set(db.recipes.flatMap(r => r.lines.map(l => l.item_id))), mv = db.moves.filter(m => !m.reversed_by && !m.sale_id && !m.transfer_id && between(day(m.created_at), from, to)
        && (m.type === 'waste' || (m.type === 'out' && m.reason !== 'فرع ثاني' && (['ضيافة', 'وجبة موظفين'].includes(m.reason) || !used.has(m.item_id)))));
      const val = l => Math.round(sum(l, m => -m.qty * m.cost_iqd)), nm = l => names(l.map(m => item(m.item_id).name)), out = mv.filter(m => m.type === 'out'), month = from.slice(0, 7), [y, m] = month.split('-').map(Number), all = new Date(y, m, 0).getDate();
      const days = +to.slice(8) - +from.slice(8) + 1, ex = db.expenses.filter(e => e.since ? e.since.slice(0, 7) <= month && (!e.until || e.until.slice(0, 7) >= month) : between(e.spent_on, from, to));
      const p = { sales: Math.round(sum(rows, l => l.qty * l.sell_price)), cost: Math.round(sum(rows.filter(full), l => l.qty * l.cost_iqd)), part: Math.round(sum(rows.filter(l => !full(l)), l => l.qty * l.sell_price)), part_names: names(rows.filter(l => !full(l)).map(l => l.name)),
        dish: Math.round(sum(bad, l => l.qty * l.cost_iqd)), other: val(out), other_names: nm(out), unpriced: nm(mv.filter(x => !x.cost_iqd)), fixed: Math.round(sum(ex.filter(e => e.since), e => e.amount) * days / all), once: sum(ex.filter(e => !e.since), e => e.amount) };
      p.waste = val(mv.filter(x => x.type === 'waste')) + p.dish; p.gross = p.sales - p.part - p.cost; p.net = p.gross - p.waste - p.other - p.fixed - p.once;
      return { ...p, days, month_days: all, sold: rows.length > 0, expenses: db.expenses.filter(e => e.since ? ex.includes(e) : e.spent_on.slice(0, 7) === month) };
    }
    function profit(month) {
      const from = month.slice(0, 7) + '-01', [y, m] = from.split('-').map(Number), end = isoDay(new Date(y, m, 0));
      return { ...profitOf(from, end < day() ? end : day()), month: from };
    }
    function usage() {
      const from = now() - 14 * 864e5, out = {};
      for (const it of db.items) {
        const l = db.moves.filter(m => m.item_id === it.id && new Date(m.created_at) > from && (m.type === 'out' || m.type === 'waste') && !m.reversed_by && !m.transfer_id), age = (now() - new Date(it.created_at)) / 864e5;
        if (age > 3 && new Set(l.map(m => day(m.created_at))).size >= 2) out[it.id] = r6(sum(l, m => -m.qty) / Math.min(14, age));
      }
      return out;
    }

    /* ---------- بدل السيرفر ---------- */
    const withItem = m => ({ ...m, items: { name: item(m.item_id).name, unit: item(m.item_id).unit, archived: item(m.item_id).archived } });
    const invRow = ({ lines, ...v }) => ({ ...v, suppliers: { name: supOf(v.supplier_id).name } });
    const server = {
      session: () => ({ user: { id: 'demo' } }), myRestaurants: () => [rest], accountDeletion: () => ({ delete_at: null }), members: () => [{ user_id: 'me', display_name: ME, role: 'owner', email: 'demo@example.com', joined: rest.created_at }],
      updateRestaurant: (id, patch) => Object.assign(rest, patch),
      items: () => [...db.items].sort((a, b) => a.category.localeCompare(b.category, 'ar') || a.name.localeCompare(b.name, 'ar')), usage,
      saveItem: (r, it) => saveItem(it), setPrice: (r, id, p) => { item(id).cost_price = +p; }, setPack: (r, id, qty, unit) => { Object.assign(item(id), { pack_qty: qty, pack_unit: unit }); }, setDeduct: (r, id, on) => { item(id).sale_deduct = on; },
      openStock: (r, lines) => lines.forEach(l => put({ item_id: l.item_id, type: 'in', qty: +l.qty, reason: 'رصيد افتتاحي', client_id: l.client_id })),
      move: (r, m) => put({ item_id: m.item_id, type: m.type, qty: m.type === 'adjust' ? +m.qty : Math.abs(+m.qty) * (m.type === 'in' ? 1 : -1), reason: m.reason || null, note: m.note || null, unit_cost: +m.unit_cost || null, client_id: m.client_id, expiry_date: (m.type === 'in' && m.expiry_date) || null, batch_id: m.batch_id || null }),
      movements: (r, { from, to, itemId, type, who: w, offset = 0, limit = 300 } = {}) => newest(db.moves).filter(m => (!from || m.created_at >= from) && (!to || m.created_at < to) && (!itemId || m.item_id === itemId) && (!type || m.type === type) && (!w || m.actor_name === w)).slice(offset, offset + limit).map(withItem),
      allMovements: (r, o) => server.movements(r, { ...o, limit: 1e6 }), report: (r, from, to) => report(from, to),
      reverseMovement: (id, reason) => {
        const m = by(db.moves, id, 'الحركة غير موجودة'), it = item(m.item_id);
        if (m.reversal_of) no('هاي حركة تصحيح، ما تنعكس'); if (m.reversed_by) no('هاي الحركة مصححة من قبل');
        if (m.invoice_id) no('هاي الحركة من فاتورة مورد. ألغِ الفاتورة كلها من شاشة الموردين'); if (m.transfer_id) no('هاي الحركة من نقل بين المخازن. ألغِ النقل كله من صفحة النقل'); if (m.sale_id) no('هاي الحركة من البيع. ألغِ البيع من صفحة المبيعات');
        const n = undoMove(m, reason);
        notify('correction', 'info', '✏️ تصحيح حركة: ' + it.name, `${ME} ألغى حركة ${m.actor_name} (${fmt(Math.abs(m.qty))} ${it.unit})${reason ? ' — السبب: ' + reason : ''}`, n.id); return n;
      },
      storeMove: (r, to, lines, note, cid) => storeMove(+to, lines, note, cid), transfers: () => newest(db.transfers), transferBy: (cid, id) => db.transfers.find(t => id ? t.id === id : t.client_id === cid) || null,
      voidTransfer: id => {
        const t = by(db.transfers, id, 'النقل غير موجود'), mine = db.moves.filter(m => m.transfer_id === id && !m.reversed_by); if (t.voided_at) no('النقل ملغي من قبل');
        const gone = names(mine.filter(m => m.qty > 0 && item(m.item_id).stock < sum(mine.filter(x => x.qty > 0 && x.item_id === m.item_id), x => x.qty) - 0.0005).map(m => item(m.item_id).name));
        if (gone) no(`انصرف من ${gone} بعد النقل، فما يرجع كله. سوي نقل ثاني بالباقي`);
        mine.forEach(m => undoMove(m, 'إلغاء نقل بين المخازن')); Object.assign(t, { voided_at: iso(), voided_by: ME });
        t.lines.filter(l => l.new && !db.moves.some(m => m.item_id === l.to_item && m.transfer_id !== id && !m.reversal_of && !m.reversed_by && m.created_at >= t.created_at)).forEach(l => { item(l.to_item).archived = true; });
        notify('correction', 'info', `✏️ انلغى نقل من ${t.from_name} إلى ${t.to_name}`, `${ME} ألغاه، والمواد رجعت مثل ما كانت.`);
      },
      batches: (r, { itemId, until } = {}) => db.batches.filter(b => b.qty_left > 0 && (!itemId || b.item_id === itemId) && (!until || b.expiry_date <= until)).sort((a, b) => a.expiry_date < b.expiry_date ? -1 : 1).map(withItem),
      addBatch: (id, d, qty) => {
        const it = item(id), free = it.stock - sum(dated(id), b => b.qty_left); if (!(+qty > 0)) no('الكمية غير صحيحة'); if (qty > free) no(`الموجود بدون تاريخ بس ${fmt(Math.max(free, 0))}`);
        db.batches.push({ id: uuid(), restaurant_id: RID, item_id: id, expiry_date: d, qty: +qty, qty_left: +qty, movement_id: null, created_at: iso() }); syncExpiry(it);
      },
      updateBatch: (id, d, left) => { const b = by(db.batches, id, 'الوجبة غير موجودة'); if (!(left >= 0 && left <= b.qty_left)) no(`الباقي لازم يكون بين 0 و ${fmt(b.qty_left)}`); Object.assign(b, { expiry_date: d, qty_left: +left }); syncExpiry(item(b.item_id)); },
      suppliers: () => db.sups.map(s => {
        const inv = db.invoices.filter(v => v.supplier_id === s.id && !v.voided_at), a = sum(inv, v => v.total_iqd), b = sum(db.pays.filter(p => p.supplier_id === s.id && !p.voided_at), p => p.amount_iqd);
        return { ...s, invoices: inv.length, invoiced_iqd: a, paid_iqd: b, balance_iqd: a - b, last_invoice_on: inv.map(v => v.invoice_date).sort().pop() || null };
      }).sort((a, b) => a.name.localeCompare(b.name, 'ar')),
      saveSupplier: (r, s) => { const row = { name: s.name, phone: s.phone || null, note: s.note || null, archived: !!s.archived }; if (s.id) return Object.assign(supOf(s.id), row); const x = { id: uuid(), restaurant_id: RID, ...row, created_at: iso() }; db.sups.push(x); return x; },
      invoices: (r, { supplierId, offset = 0, limit = 50 } = {}) => newest(newest(db.invoices).reverse(), 'invoice_date').filter(v => !supplierId || v.supplier_id === supplierId).slice(offset, offset + limit).map(invRow),
      invoice: (r, id) => { const v = db.invoices.find(x => x.id === id); return v ? { ...invRow(v), purchase_lines: v.lines.map(withItem), supplier_payments: db.pays.filter(p => p.invoice_id === id) } : null; },
      payments: (r, id) => newest(db.pays, 'paid_on').filter(p => p.supplier_id === id), saveInvoice: (r, v) => saveInvoice(v), scanInfo: () => ({ on: false }), addPayment: (r, id, p) => pay(id, p), voidPayment: id => { Object.assign(by(db.pays, id), { voided_at: iso(), voided_by: ME }); },
      voidInvoice: (id, reason) => {
        const v = by(db.invoices, id, 'الفاتورة غير موجودة'); if (v.voided_at) no('الفاتورة ملغية من قبل');
        db.moves.filter(m => m.invoice_id === id && !m.reversed_by).forEach(m => undoMove(m, reason || 'إلغاء فاتورة'));
        v.lines.forEach(l => { const it = item(l.item_id); if (l.prev_cost && it.cost_price === l.unit_cost) it.cost_price = l.prev_cost; });
        db.pays.filter(p => p.invoice_id === id).forEach(p => Object.assign(p, { voided_at: iso(), voided_by: ME })); Object.assign(v, { voided_at: iso(), voided_by: ME, void_reason: reason || null });
        notify('correction', 'warning', '🧾 إلغاء فاتورة: ' + supOf(v.supplier_id).name, `${ME} ألغى فاتورة بقيمة ${money(v.total_iqd)}${reason ? ' — السبب: ' + reason : ''}`);
      },
      itemPrices: (r, id, limit = 8) => newest(db.invoices).filter(v => !v.voided_at).flatMap(v => v.lines.filter(l => l.item_id === id).map(l => ({ ...l, purchase_invoices: { invoice_date: v.invoice_date, created_at: v.created_at, suppliers: { name: supOf(v.supplier_id).name } } }))).slice(0, limit),
      recipes: (r, id) => db.recipes.filter(x => !id || x.id === id).sort((a, b) => a.name.localeCompare(b.name, 'ar')),
      saveRecipe: (r, v) => {
        if (db.recipes.some(x => x.id !== v.id && key(x.name) === key(v.name))) no('عندك أكلة باسم ' + v.name);
        const row = { id: v.id || uuid(), restaurant_id: RID, name: v.name.trim(), sell_price: +v.sell_price || 0, portions: +v.portions || 1, note: v.note || null, lines: v.lines.map((l, i) => ({ pos: i + 1, item_id: l.item_id || null, qty: l.qty === '' || l.qty == null ? null : +l.qty, unit: l.unit || null, name: l.item_id ? null : l.name, cost_iqd: l.item_id || l.cost === '' || l.cost == null ? null : +l.cost })) };
        const old = db.recipes.find(x => x.id === row.id); if (old) Object.assign(old, row); else db.recipes.push(row); return row.id;
      },
      deleteRecipe: (r, id) => { db.recipes = db.recipes.filter(x => x.id !== id); },
      sales: (r, { from, to, id, clientId } = {}) => newest(newest(db.sales).reverse(), 'sold_on').filter(s => between(s.sold_on, from, to) && (!id || s.id === id) && (!clientId || s.client_id === clientId)),
      soldDays: (r, from, to) => [...new Set(newest(db.sales, 'sold_on').filter(s => !s.voided_at && !s.waste_reason && between(s.sold_on, from, to)).map(s => s.sold_on))], recordSale: (r, v) => recordSale(v), voidSale,
      profit: (r, month) => profit(month),
      saveExpense: (r, v) => {
        const m = String(v.month).slice(0, 7) + '-01', e = db.expenses.find(x => x.id === v.id), row = { name: v.name, amount: +v.amount }; if (!(row.amount > 0)) no('المبلغ غير صحيح');
        if (!e) db.expenses.push({ id: v.id, ...row, since: v.spent_on ? null : m, spent_on: v.spent_on || null, until: null });
        else if (e.spent_on || e.since === m || e.amount === row.amount) Object.assign(e, row, e.spent_on && v.spent_on ? { spent_on: v.spent_on } : {});
        else { db.expenses.push({ id: uuid(), ...row, since: m, spent_on: null, until: e.until }); e.until = addDays(m, -1); }
      },
      deleteExpense: (id, month) => { const e = by(db.expenses, id, 'المصروف غير موجود'), m = String(month).slice(0, 7) + '-01'; if (e.spent_on || m <= e.since) db.expenses = db.expenses.filter(x => x !== e); else e.until = addDays(m, -1); },
      stockCount: (r, lines, note, cid) => stockCount(lines, note, cid), countPlan, counts: (r, limit = 20) => newest(db.counts).slice(0, limit), staffCounts: () => [],
      staff: () => db.staff,
      saveStaff: (r, s) => { const row = { name: s.name, role: s.role, active: s.active !== false, can_sell: !!s.can_sell, must_ask: !!s.must_ask, can_count: !!s.can_count, can_receive: !!s.can_receive, stores: s.stores || [1, 2, 3] }, old = db.staff.find(x => x.id === s.id); if (old) Object.assign(old, row); else db.staff.push({ id: uuid(), ...row, locked_until: null, created_at: iso() }); },
      requests: (r, { status, id, limit = 40 } = {}) => newest(db.asks).filter(q => id ? q.id === id : !status || (q.status === 'pending') === (status === 'pending')).slice(0, limit),
      decideRequest: (id, yes, lines, reason) => {
        const q = by(db.asks, id, 'الطلب غير موجود. يمكن الموظف لغاه'), given = l => +(lines ? lines.find(x => x.item_id === l.item_id)?.qty || 0 : l.qty); if (q.status !== 'pending') no('هذا الطلب انحسم من قبل');
        if (yes && !q.lines.some(given)) no('اكتب كمية لمادة وحدة على الأقل، أو ارفض الطلب');
        if (yes) q.lines = q.lines.map(l => { const n = given(l); if (n) put({ item_id: l.item_id, type: 'out', qty: -n, reason: 'مطبخ', note: 'وافق ' + ME, request_id: id }, db.staff.find(s => s.id === q.staff_id)); return { ...l, given: n }; });
        Object.assign(q, { status: yes ? 'approved' : 'rejected', reason: reason || null, decided_by: ME, decided_at: iso() });
      },
      notifications: (r, limit = 100) => newest(db.notes).slice(0, limit), unreadCount: () => db.notes.filter(n => !n.is_read).length, markRead: (r, id) => db.notes.forEach(n => { if (!id || n.id === id) n.is_read = true; }), chatUnread: () => 0, photos: () => ({ v: {}, img: {} }),
    };
    // أي دالة ما مكتوبة فوگ تنرفض، فماكو شي يوصل للسيرفر الحقيقي. والنتيجة نسخة، حتى الصفحات ما تعدل البيانات نفسها
    for (const k of Object.keys(API)) if (typeof API[k] === 'function' && k !== 'logError') API[k] = async (...a) => server[k] ? JSON.parse(JSON.stringify(server[k](...a) ?? null)) : no('هاي ما تشتغل بالمثال. سجّل مطعمك وجربها');
    Object.assign(API, { saved: () => ({ user: { id: 'demo' } }), listen: (r, fn) => { live = fn; }, unlisten: () => {}, onSignedOut: () => {} });
    // المحفوظ بالموبايل ما ينقرا وما ينكتب
    const mem = { 'mk-start': JSON.stringify({ [RID]: { done: true } }) };
    Object.assign(store, { get: (k, d) => k in mem ? JSON.parse(mem[k]) : d, set: (k, v) => { mem[k] = JSON.stringify(v); }, del: k => { delete mem[k]; } });
    Object.assign(push, { banner: () => '', bind: () => {}, sync: () => {}, off: () => {}, state: () => 'unsupported' });

    const [meat, ali] = seed();
    // بعد شوية يسحب موظف قدام الزائر، حتى يشوف شلون يوصل التنبيه
    setTimeout(() => live && put({ item_id: meat.id, type: 'out', qty: -4, reason: 'مطبخ' }, ali), 9000);
    return rest;

    /* ---------- البيانات الجاهزة: كل يوم سحب وبيع، وكل كم يوم فاتورة ---------- */
    function seed() {
      const start = new Date(), at = (ago, h, m = 0) => { clock = new Date(start.getFullYear(), start.getMonth(), start.getDate() - ago, h, m).getTime(); if (clock > start) clock = start.getTime(); };
      let n = 7; const rnd = max => (n = n * 16807 % 2147483647) % max;
      at(DAYS, 9);
      const mk = (store, category, name, unit, cost_price, min_qty, o = {}) => saveItem({ store, category, name, unit, cost_price, min_qty, ...o });
      const rice = mk(1, 'مواد جافة', 'رز بسمتي', 'كيلو', 2250, 20), oil = mk(1, 'مواد جافة', 'زيت', 'لتر', 2500, 10), paste = mk(1, 'مواد جافة', 'معجون طماطة', 'علبة', 1500, 10), spice = mk(1, 'مواد جافة', 'بهارات مشكلة', 'كيلو', 9000, 1);
      const box = mk(1, 'تغليف', 'علب سفري', 'قطعة', 100, 150), spare = mk(1, 'مشروبات', 'ماي', 'قنينة', 150, 0);
      const meat = mk(2, 'لحوم', 'لحم غنم', 'كيلو', 17000, 8, { is_critical: true, alert_qty: 4 }), hen = mk(2, 'لحوم', 'دجاج', 'كيلو', 4500, 12, { is_critical: true, alert_qty: 15 });
      const tomato = mk(2, 'خضار', 'طماطة', 'كيلو', 1000, 6), onion = mk(2, 'خضار', 'بصل', 'كيلو', 750, 5), bread = mk(2, 'مخبز', 'خبز', 'قطعة', 125, 40), milk = mk(2, 'ألبان', 'لبن', 'علبة', 1000, 6);
      const cola = mk(3, 'مشروبات', 'مشروب غازي', 'علبة', 400, 48), water = mk(3, 'مشروبات', 'ماي', 'قنينة', 150, 48);
      const staff = (name, o) => { const s = { id: uuid(), name, role: 'worker', active: true, can_sell: false, must_ask: false, can_count: false, can_receive: false, stores: [1, 2, 3], locked_until: null, created_at: iso(), ...o }; db.staff.push(s); return s; };
      const ali = staff('علي', { can_receive: true, stores: [1, 2] }), zainab = staff('زينب', { can_sell: true, stores: [3] }), mohammed = staff('محمد', { must_ask: true, stores: [1, 2] });
      const sup = (name, note) => server.saveSupplier(RID, { name, note }).id, butcher = sup('قصابة الريف', 'لحم ودجاج'), market = sup('علوة الخضار', 'خضار وخبز'), dry = sup('شركة المواد الغذائية', 'رز وزيت ومشروبات');
      const rc = (name, sell_price, lines) => server.saveRecipe(RID, { name, sell_price, portions: 1, lines: lines.map(([it, qty, unit]) => ({ item_id: it.id, qty, unit: unit || it.unit })) });
      const kebab = rc('كباب', 9000, [[meat, 220, 'غرام'], [tomato, 80, 'غرام'], [onion, 50, 'غرام'], [spice, 4, 'غرام'], [bread, 2]]), plate = rc('تمن ودجاج', 7000, [[rice, 200, 'غرام'], [hen, 350, 'غرام'], [oil, 30, 'مل'], [spice, 3, 'غرام']]);
      const tikka = rc('تكة دجاج', 7500, [[hen, 300, 'غرام'], [tomato, 60, 'غرام'], [spice, 4, 'غرام'], [bread, 2]]), soda = rc('مشروب غازي', 1000, [[cola, 1]]), aqua = rc('ماي', 500, [[water, 1]]);
      const byHand = [meat, tomato, onion, spice, rice, hen, oil].map(i => i.id); // الموظف يسحبها للمطبخ، فما تنقص ويه البيع
      for (const [it, q] of [[rice, 70], [oil, 24], [paste, 36], [spice, 6], [box, 900], [spare, 96], [meat, 14], [hen, 22], [tomato, 12], [onion, 12], [bread, 160], [milk, 12], [cola, 120], [water, 96]]) put({ item_id: it.id, type: 'in', qty: q, reason: 'رصيد افتتاحي' });
      const go = (s, it, q, reason = 'مطبخ', type = 'out') => put({ item_id: it.id, type, qty: -q, reason }, s);
      // فاتورة تكمل كل مادة لحد كمية. paid: المدفوع منها، 1 يعني كلها
      let num = 1040;
      const buy = (id, list, paid = 1, due) => {
        const lines = list.map(([it, to, unit_cost = it.cost_price, expiry_date]) => ({ item_id: it.id, qty: Math.ceil(to - it.stock), unit_cost, expiry_date })).filter(l => l.qty > 0); if (!lines.length) return;
        const total = sum(lines, l => Math.round(l.qty * l.unit_cost));
        saveInvoice({ supplier_id: id, no: String(++num), date: day(), due: due && addDays(day(), due), paid: paid < 1 ? Math.floor(total * paid / 1000) * 1000 : total, lines });
      };
      for (let d = DAYS - 1; d > 0; d--) {
        at(d, 9, 20);
        if (d % 2) buy(butcher, [[meat, 18, d < 9 ? 18500 : 17000], [hen, 26]], d === 1 ? 0 : 1, d === 1 ? 3 : 0);
        if (d % 2 === 0) buy(market, [[tomato, 14], [onion, 12], [bread, 170]]);
        if (d % 9 === 2) buy(dry, [[rice, 70], [paste, 36], [spice, 5], [box, 900], ...(d > 9 ? [[oil, 19]] : []), [cola, 140], [spare, 96], ...(d > 9 ? [[water, 110]] : [])], d === 2 ? 0.5 : 1, d === 2 ? 10 : 0);
        if (d === 12) put({ item_id: milk.id, type: 'in', qty: 10, reason: 'شراء من السوق', expiry_date: addDays(day(), 14) });
        if (d === 3) put({ item_id: milk.id, type: 'in', qty: 12, reason: 'شراء من السوق', expiry_date: addDays(day(), 20) });
        at(d, 11, 5 + rnd(20));
        go(ali, meat, 2.5); go(ali, hen, 5); go(ali, rice, 3); go(ali, tomato, 1.5 + rnd(3) / 2); go(ali, onion, 1);
        if (d % 3 === 0) go(ali, spice, 0.25); if (d % 2) go(ali, paste, 2);
        at(d, 17, 10 + rnd(30));
        go(ali, meat, 2); go(ali, hen, 4); go(ali, oil, 1); go(ali, box, 20 + rnd(10));
        if (d % 5 === 0) go(ali, milk, 2, 'وجبة موظفين');
        if (d % 8 === 4) go(ali, tomato, 1.5, 'خربان', 'waste');
        if (d === 6 || d === 20) { at(d, 18, 5); storeMove(3, [{ item_id: spare.id, qty: 48 }], 'للبراد', uuid(), ali); }
        at(d, 22, 30);
        recordSale({ day: day(), skip: byHand, client_id: uuid(), lines: [[kebab, 14 + rnd(7)], [plate, 11 + rnd(6)], [tikka, 9 + rnd(6)], [soda, 9 + rnd(7)], [aqua, 6 + rnd(5)]].map(([recipe_id, qty]) => ({ recipe_id, qty })) }, zainab);
        if (d === 4) recordSale({ day: day(), client_id: uuid(), waste: 'احترق', lines: [{ recipe_id: kebab, qty: 2 }] });
        // كل أسبوع جرد، وبالثلاجة يطلع ناقص
        at(d, 23, 40);
        const count = list => stockCount(list.map(([it, less = 0]) => ({ item_id: it.id, actual: r6(Math.max(it.stock - less, 0)) })), null, uuid());
        if (d === 15 || d === 8) count([[meat, d === 8 ? 1.5 : 0.5], [hen, 0.75], [tomato, 0.5], [onion], [bread, 6], [milk]]);
        if (d === 12 || d === 5) count([[cola, d === 5 ? 3 : 0], [water, 2]]);
        if (d === 11 || d === 4) count([[rice, 1], [oil], [paste], [spice, 0.05], [box, 10], [spare]]);
        if (d === 2) { at(1, 3, 10); go(ali, hen, 2); } // خارج الدوام
        at(d - 1, 0, 5);
        const s = profitOf(addDays(day(), -1), addDays(day(), -1)), top = db.sales[db.sales.length - 1].lines.slice(0, 3);
        notify('summary', 'info', '🌙 ملخص أمس: بعت ' + money(s.sales), `${s.net < 0 ? 'خسارة' : 'الربح'} ${money(Math.abs(s.net))} بعد كلفة المكونات والتالف والمصاريف\nالأكثر بيعاً: ${top.map(l => `${l.name} ×${l.qty}`).join('، ')}`);
      }
      // شغل اليوم: قبل كم دقيقة من هسه
      const ago = min => { clock = start.getTime() - min * 6e4; };
      ago(170); go(ali, rice, 3); go(ali, hen, 5);
      ago(95); go(ali, tomato, 2); go(ali, onion, 1);
      ago(40); recordSale({ day: day(), skip: byHand, client_id: uuid(), lines: [[kebab, 6], [plate, 5], [soda, 4]].map(([recipe_id, qty]) => ({ recipe_id, qty })) }, zainab);
      db.notes.forEach(x => { x.is_read = true; });
      ago(24); go(ali, meat, 2.5);
      ago(9);
      const lines = [[oil, 2], [paste, 3]].map(([it, qty]) => ({ item_id: it.id, name: it.name, unit: it.unit, qty }));
      db.asks.push({ id: uuid(), restaurant_id: RID, staff_id: mohammed.id, actor_name: mohammed.name, lines, note: null, status: 'pending', reason: null, decided_by: null, decided_at: null, created_at: iso() });
      notify('request', 'warning', '🙋 محمد يطلب مواد', lines.map(l => `${l.name} ${l.qty} ${l.unit}`).join('، ') + '\nافتح التنبيهات ووافق أو ارفض.');
      const m = day().slice(0, 8) + '01';
      db.expenses.push(...[['إيجار', 1500000], ['رواتب', 2250000], ['مولدة وكهرباء', 350000]].map(([name, amount]) => ({ id: uuid(), name, amount, since: m, spent_on: null, until: null })), { id: uuid(), name: 'تصليح الثلاجة', amount: 75000, since: null, spent_on: day(), until: null });
      clock = 0; return [meat, ali];
    }
  };
})();
