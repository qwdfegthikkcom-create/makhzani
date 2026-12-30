/* مخزني — الموردين والفواتير والدفعات، وقائمة الطلب، والصلاحيات */
window.MKPurchases = function (ctx) {
  'use strict';
  const { on, $, $$, S, API, routes, I, esc, fmt, money, uuid, store, rid, go, shell, sheet, closeSheet, confirmBox, busy, toast, copy, failBox, canWrite, itemCost, loadItems, loadSups, itemForm,
    isoDay, dayText, daysTo, dateStr, batchRow, bindBatchRows, scanBarcode, findByCode, saveFile, fileName, printDoc, docTable, stockState, isLow, priceDiff } = ctx;

  // 07701234567 → 9647701234567
  function phoneNorm(v) {
    let d = String(v || '').replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, '');
    if (d.startsWith('00')) d = d.slice(2);
    if (/^07\d{9}$/.test(d)) d = '964' + d.slice(1);
    return d;
  }
  const waLink = (phone, text) => `https://wa.me/${phoneNorm(phone)}${text ? '?text=' + encodeURIComponent(text) : ''}`;
  const balText = b => +b > 0 ? 'باقي عليك' : +b < 0 ? 'إلك عنده' : 'مسدد';
  const info = (label, val, cls = '') => `<div class="row" style="cursor:default"><div class="main"><span>${label}</span></div><b class="${cls}">${val}</b></div>`;

  /* ---------- الموردين ---------- */
  routes.suppliers = async () => {
    shell('more', '<div class="empty">لحظة…</div>', { back: '#/more', title: 'الموردين والفواتير' });
    try {
      const [sups, inv] = await Promise.all([loadSups(true), API.invoices(rid(), { limit: 15 })]);
      const act = sups.filter(s => !s.archived || +s.balance_iqd), debt = act.reduce((a, s) => a + Math.max(+s.balance_iqd, 0), 0);
      $('#main').innerHTML = `
        <div class="hero"><span class="lbl">مجموع الديون للموردين</span><span class="big num">${money(debt)}</span></div>
        ${canWrite() ? '<div class="row2" style="margin-top:12px"><a class="btn" href="#/invoice/new">+ فاتورة</a><button class="btn ghost" id="sp-add">+ مورد</button></div>' : ''}
        <div class="section-h"><h2>الموردين (${act.length})</h2></div>
        <div class="list">${act.map(s => `<a class="row" href="#/supplier/${s.id}"><span class="icon-btn" style="border:0;background:var(--bg)">${I.truck}</span><div class="main"><b>${esc(s.name)}</b><span>${s.invoices} فاتورة${s.last_invoice_on ? ' · آخرها ' + dayText(s.last_invoice_on) : ''}${s.archived ? ' · مؤرشف' : ''}</span></div>
          <div class="end"><b class="num ${+s.balance_iqd > 0 ? 'diff-neg' : ''}">${money(Math.abs(s.balance_iqd))}</b><span class="small muted">${balText(s.balance_iqd)}</span></div></a>`).join('') || '<div class="empty">ضيف أول مورد حتى تسجل فواتيره وديونه</div>'}</div>
        <div class="section-h"><h2>آخر الفواتير</h2></div>
        <div class="list">${inv.map(v => invoiceRow(v, true)).join('') || '<div class="empty">ماكو فواتير بعد</div>'}</div>`;
      $('#sp-add') && ($('#sp-add').onclick = () => supplierForm());
    } catch (e) { failBox(e); }
  };
  function invoiceRow(v, withName) {
    return `<a class="row" href="#/invoice/${v.id}"><div class="main"><b>${withName ? esc(v.suppliers.name) : 'فاتورة ' + esc(v.invoice_no || '')}</b><span>${dayText(v.invoice_date)}${withName && v.invoice_no ? ' · رقم ' + esc(v.invoice_no) : ''}${v.due_date ? ' · التسديد ' + dayText(v.due_date) : ''}</span></div>
      <div class="end"><b class="num" ${v.voided_at ? 'style="text-decoration:line-through;opacity:.6"' : ''}>${money(v.total_iqd)}</b>${v.voided_at ? '<span class="pill bad">ملغية</span>' : ''}</div></a>`;
  }
  function supplierForm(s = {}, after) {
    sheet(`<h3>${s.id ? 'تعديل ' + esc(s.name) : 'مورد جديد'}</h3><form class="stack" id="spf" novalidate>
        <label class="f">اسم المورد<input class="input" id="sp-n" maxlength="60" value="${esc(s.name || '')}"></label>
        <label class="f">رقم الواتساب <small>(اختياري)</small><input class="input num" id="sp-p" type="tel" inputmode="tel" maxlength="20" placeholder="0770 123 4567" value="${esc(s.phone || '')}"></label>
        <label class="f">ملاحظة <small>(اختياري)</small><input class="input" id="sp-t" maxlength="200" value="${esc(s.note || '')}"></label>
        ${s.id ? `<label class="switch"><span><b>أرشفة المورد</b><br><small class="muted">يختفي من القوائم وتبقى فواتيره</small></span><input type="checkbox" id="sp-a" ${s.archived ? 'checked' : ''}></label>` : ''}
        <div id="sp-e"></div><button class="btn block" id="sp-go">حفظ</button></form>`, el => {
      $('#spf', el).onsubmit = e => {
        e.preventDefault();
        const name = $('#sp-n', el).value.trim(), raw = $('#sp-p', el).value.trim(), phone = phoneNorm(raw);
        const err = m => { $('#sp-e', el).innerHTML = `<div class="err">${esc(m)}</div>`; };
        if (name.length < 2) return err('اكتب اسم المورد');
        if (raw && !/^\d{7,15}$/.test(phone)) return err('الرقم غير صحيح');
        busy($('#sp-go', el), async () => {
          const r = await API.saveSupplier(rid(), { id: s.id, name, phone, note: $('#sp-t', el).value.trim(), archived: $('#sp-a', el)?.checked });
          await loadSups(true); closeSheet(); toast('انحفظ ✓', 'ok');
          after ? after(r) : go('#/supplier/' + r.id);
        });
      };
    });
  }

  /* ---------- صفحة المورد ---------- */
  routes.supplier = async id => {
    shell('more', '<div class="empty">لحظة…</div>', { back: '#/suppliers', title: 'المورد' });
    try {
      const [sups, inv, pays] = await Promise.all([loadSups(true), API.invoices(rid(), { supplierId: id, limit: 100 }), API.payments(rid(), id)]);
      const s = sups.find(x => x.id === id);
      if (!s) { $('#main').innerHTML = '<div class="empty">المورد غير موجود</div>'; return; }
      $('.topbar .title b').textContent = s.name;
      $('#main').innerHTML = `
        <div class="hero"><span class="lbl">${balText(s.balance_iqd)}</span><span class="big num">${money(Math.abs(s.balance_iqd))}</span>
          <span class="lbl">الفواتير <span class="num">${money(s.invoiced_iqd)}</span> · المدفوع <span class="num">${money(s.paid_iqd)}</span></span></div>
        ${canWrite() ? `<div class="row2" style="margin-top:12px">${s.archived ? '' : `<a class="btn" href="#/invoice/new/${s.id}">+ فاتورة</a>`}<button class="btn dark" id="pay">تسجيل دفعة</button></div>` : ''}
        <div class="row2" style="margin-top:10px">${s.phone ? `<a class="btn ghost sm" target="_blank" rel="noopener" href="${waLink(s.phone)}">واتساب</a>` : ''}<button class="btn ghost sm" id="stm">كشف حساب</button>${canWrite() ? '<button class="btn ghost sm" id="ed">تعديل</button>' : ''}</div>
        ${s.note ? `<div class="note" style="margin-top:12px">${esc(s.note)}</div>` : ''}
        <div class="section-h"><h2>الفواتير</h2></div>
        <div class="list">${inv.map(v => invoiceRow(v)).join('') || '<div class="empty">ماكو فواتير</div>'}</div>
        <div class="section-h"><h2>الدفعات</h2></div>
        <div class="list">${pays.map(p => `<button class="row" data-pay="${p.id}"><div class="main"><b class="num" style="text-align:right;${p.voided_at ? 'text-decoration:line-through;opacity:.6' : ''}">${money(p.amount_iqd)}</b><span>${dayText(p.paid_on)} · ${esc(p.actor_name)}${p.note ? ' · ' + esc(p.note) : ''}</span></div>${p.voided_at ? '<span class="pill bad">ملغية</span>' : ''}</button>`).join('') || '<div class="empty">ماكو دفعات</div>'}</div>`;
      $('#ed') && ($('#ed').onclick = () => supplierForm(s, () => routes.supplier(id)));
      $('#pay') && ($('#pay').onclick = () => paymentForm(s));
      $('#stm').onclick = () => {
        const rows = [...inv.filter(v => !v.voided_at).map(v => ({ d: v.invoice_date, at: v.created_at, t: 'فاتورة ' + (v.invoice_no || ''), inn: +v.total_iqd, out: 0 })),
          ...pays.filter(p => !p.voided_at).map(p => ({ d: p.paid_on, at: p.created_at, t: 'دفعة' + (p.note ? ' — ' + p.note : ''), inn: 0, out: +p.amount_iqd }))]
          .sort((a, b) => a.d.localeCompare(b.d) || a.at.localeCompare(b.at));
        // القائمة آخر 100 فاتورة ودفعة، والأقدم يندمج برصيد أول المدة
        let bal = +s.balance_iqd - rows.reduce((a, r) => a + r.inn - r.out, 0);
        const lines = [...(Math.round(bal) ? [[null, 'رصيد سابق', null, null, bal]] : []), ...rows.map(r => [r.d, r.t, r.inn || null, r.out || null, bal += r.inn - r.out])];
        sheet(`<h3>كشف حساب: ${esc(s.name)}</h3><div class="row2"><button class="btn" id="st-x">تنزيل Excel</button><button class="btn dark" id="st-p">طباعة / PDF</button></div>`, el => {
          const head = ['التاريخ', 'البيان', 'الفاتورة', 'المدفوع', 'الرصيد'];
          $('#st-x', el).onclick = () => { closeSheet(); saveFile(fileName('كشف ' + s.name), window.MKExport.xlsx([{ name: 'كشف حساب', rows: [head, ...lines.map(l => [window.MKExport.day(l[0]), ...l.slice(1)])] }])); };
          $('#st-p', el).onclick = () => { closeSheet(); printDoc('كشف حساب: ' + s.name, docTable(head, lines.map(l => [dayText(l[0]), l[1], l[2] ? money(l[2]) : '', l[3] ? money(l[3]) : '', money(l[4])]))); };
        });
      };
      $$('[data-pay]').forEach(b => b.onclick = async () => {
        const p = pays.find(x => x.id === b.dataset.pay);
        if (p.voided_at || !canWrite()) return;
        if (await confirmBox(`تلغي دفعة ${money(p.amount_iqd)} بتاريخ ${dayText(p.paid_on)}؟ المبلغ يرجع دين.`, 'إلغاء الدفعة', true)) busy(null, async () => { await API.voidPayment(p.id); toast('انلغت الدفعة ✓', 'ok'); routes.supplier(id); });
      });
    } catch (e) { failBox(e); }
  };
  function paymentForm(s) {
    const cid = uuid();
    sheet(`<h3>دفعة لـ ${esc(s.name)}</h3><form class="stack" id="pf" novalidate>
        <label class="f">المبلغ بالدينار ${+s.balance_iqd > 0 ? `<small>(الباقي ${money(s.balance_iqd)})</small>` : ''}<input class="input num" id="p-a" type="number" inputmode="numeric" min="0" step="any"></label>
        ${+s.balance_iqd > 0 ? '<button type="button" class="btn ghost sm" id="p-all">كل الباقي</button>' : ''}
        <div class="row2"><label class="f">التاريخ<input class="input" id="p-d" type="date" value="${isoDay()}" max="${isoDay()}"></label><label class="f">ملاحظة<input class="input" id="p-n" maxlength="200"></label></div>
        <button class="btn block" id="p-go">تسجيل الدفعة</button></form>`, el => {
      $('#p-all', el) && ($('#p-all', el).onclick = () => { $('#p-a', el).value = +s.balance_iqd; });
      $('#pf', el).onsubmit = async e => {
        e.preventDefault();
        const amount = +$('#p-a', el).value;
        if (!(amount > 0)) return toast('اكتب المبلغ', 'danger');
        busy($('#p-go', el), async () => {
          await API.addPayment(rid(), s.id, { amount, date: $('#p-d', el).value, note: $('#p-n', el).value.trim(), client_id: cid });
          closeSheet(); toast('انسجلت الدفعة ✓', 'ok'); routes.supplier(s.id);
        });
      };
    });
  }

  /* ---------- الفاتورة ---------- */
  routes.invoice = async (id, supId) => id === 'new' ? invoiceForm(supId) : invoiceView(id);
  async function invoiceView(id) {
    shell('more', '<div class="empty">لحظة…</div>', { back: '#/suppliers', title: 'فاتورة' });
    try {
      const v = await API.invoice(rid(), id);
      if (!v) { $('#main').innerHTML = '<div class="empty">الفاتورة غير موجودة</div>'; return; }
      const paid = v.supplier_payments.filter(p => !p.voided_at).reduce((a, p) => a + +p.amount_iqd, 0);
      const cur = l => l.currency === 'USD' ? '$' + fmt(l.unit_cost) : money(l.unit_cost);
      $('#main').innerHTML = `
        ${v.voided_at ? `<div class="note bad" style="margin-bottom:12px"><b>فاتورة ملغية</b> — ${esc(v.voided_by || '')} · ${dateStr(v.voided_at)}${v.void_reason ? ' · ' + esc(v.void_reason) : ''}</div>` : ''}
        <div class="hero"><span class="lbl">${esc(v.suppliers.name)}</span><span class="big num">${money(v.total_iqd)}</span></div>
        <div class="list" style="margin-top:12px">${v.invoice_no ? info('رقم الفاتورة', esc(v.invoice_no)) : ''}${info('التاريخ', dayText(v.invoice_date), 'num')}${v.due_date ? info('موعد التسديد', dayText(v.due_date), 'num') : ''}${info('مدفوع وياها', money(paid), 'num')}${info('منو سجّلها', esc(v.actor_name))}${v.note ? info('ملاحظة', esc(v.note)) : ''}</div>
        <div class="section-h"><h2>المواد (${v.purchase_lines.length})</h2></div>
        <div class="list">${v.purchase_lines.map(l => `<a class="row" href="#/item/${l.item_id}"><div class="main"><b>${esc(l.items.name)}</b><span>${fmt(l.qty)} ${esc(l.items.unit)} × ${cur(l)} ${priceDiff(l.prev_cost, l.unit_cost)}${l.expiry_date ? ' · صلاحية ' + dayText(l.expiry_date) : ''}</span></div><b class="num">${money(l.total_iqd)}</b></a>`).join('')}</div>
        <div class="stack" style="margin-top:14px"><a class="btn ghost block" href="#/supplier/${v.supplier_id}">حساب المورد</a>
          ${canWrite() && !v.voided_at ? '<button class="btn danger block" id="void">إلغاء الفاتورة</button>' : ''}</div>`;
      $('#void') && ($('#void').onclick = () => sheet(`<h3>إلغاء الفاتورة</h3><form class="stack" id="vf"><div class="note warn">كميات الفاتورة تنطرح من المخزن، والمبلغ المدفوع وياها ينلغي. الفاتورة تبقى بالسجل كملغية.</div>
        <label class="f">السبب<input class="input" id="v-r" maxlength="200"></label><button class="btn danger block" id="v-go">إلغاء الفاتورة</button></form>`, el => {
        $('#vf', el).onsubmit = e => { e.preventDefault(); busy($('#v-go', el), async () => { await API.voidInvoice(id, $('#v-r', el).value.trim()); closeSheet(); toast('انلغت الفاتورة ✓', 'ok'); S.itemsAt = 0; invoiceView(id); }); };
      }));
    } catch (e) { failBox(e); }
  }

  const draftKey = () => 'mk-inv-' + rid();
  const newLine = (item, qty = '') => ({ item_id: item?.id || '', qty, unit_cost: item && +item.cost_price ? +item.cost_price : '', expiry_date: '' });
  const newDraft = () => ({ supplier_id: '', no: '', date: isoDay(), due: '', note: '', pay: 'full', paid: '', lines: [], client_id: uuid() });

  async function invoiceForm(supId) {
    shell('more', '<div class="empty">لحظة…</div>', { back: '#/suppliers', title: 'فاتورة جديدة' });
    if (!canWrite()) { $('#main').innerHTML = '<div class="note bad">الاشتراك منتهي، ما تگدر تسجل فواتير.</div>'; return; }
    try {
      // قراءة الصورة إضافة: إذا ما انعرفت حالتها، الفاتورة تنكتب عادي
      const [scan] = await Promise.all([API.scanInfo(rid()).catch(() => null), loadItems(true), loadSups(true)]);
      const items = S.items.filter(i => !i.archived), sups = S.sups.filter(s => !s.archived);
      const d = { ...newDraft(), ...store.get(draftKey(), {}) };
      if (supId) d.supplier_id = supId;
      if (!sups.some(s => s.id === d.supplier_id)) d.supplier_id = sups.length === 1 ? sups[0].id : '';
      d.lines = d.lines.filter(l => !l.item_id || items.some(i => i.id === l.item_id));
      if (!d.lines.length) d.lines.push(newLine());
      const save = () => store.set(draftKey(), d);
      const itemOf = l => items.find(i => i.id === l.item_id);
      const lineTotal = l => { const it = itemOf(l); return it ? Math.round((+l.qty || 0) * (+l.unit_cost || 0) * (it.cost_currency === 'USD' ? +S.rest.usd_rate : 1)) : 0; };
      const total = () => d.lines.reduce((a, l) => a + lineTotal(l), 0);
      // السعر تغير عن آخر مرة: يبين وهو يكتب
      const was = l => { const it = itemOf(l), diff = it ? priceDiff(it.cost_price, l.unit_cost) : ''; return diff && `قبل ${it.cost_currency === 'USD' ? '$' + fmt(it.cost_price) : money(it.cost_price)} ${diff}`; };
      const totals = () => {
        d.lines.forEach((l, i) => { const e = $(`[data-lt="${i}"]`); if (e) { e.textContent = money(lineTotal(l)); $(`[data-was="${i}"]`).innerHTML = was(l); } });
        $('#v-total').textContent = money(total());
        const n = d.lines.filter(l => l.raw).length, look = d.lines.filter(l => l.raw && (l.warn || !l.item_id)).length;
        if (n) $('#v-sum').innerHTML = `<div class="note ${look ? 'warn' : ''}">قرينا <b>${n === 1 ? 'مادة وحدة' : n === 2 ? 'مادتين' : n + (n < 11 ? ' مواد' : ' مادة')}</b>. ${look ? `<b>${look}</b> منها تحتاج منك نظرة، تلگاها مأشرة.` : 'قارن الأرقام ويه الورقة وبعدها احفظ.'}</div>`;
        // المجموع المكتوب بالورقة يكشف الرقم اللي انقرا غلط. الأقل من 250 دينار فرق تقريب
        if (d.seen) $('#v-seen').innerHTML = Math.abs(total() - d.seen) < 250 ? '<div class="note ok">نفس المجموع المكتوب بالفاتورة ✓</div>' : `<div class="note warn"><b>المكتوب بالفاتورة ${money(d.seen)}</b>، والفرق ${money(Math.abs(total() - d.seen))}. راجع الكميات والأسعار.</div>`;
        const paid = d.pay === 'full' ? total() : d.pay === 'part' ? +d.paid || 0 : 0;
        $('#v-rest').textContent = d.pay === 'full' ? 'مدفوعة كاملة' : 'يبقى دين ' + money(Math.max(total() - paid, 0));
      };
      // السطر المقروء من الصورة ياخذ كميته وسعره من الورقة، والعادي ياخذ آخر سعر
      const link = (l, it) => { l.item_id = it?.id || ''; if (it && l.raw) Object.assign(l, window.MKScan.fit(l.raw, it, +S.rest.usd_rate)); else l.unit_cost = it && +it.cost_price ? +it.cost_price : ''; };
      const draw = () => {
        save();
        const scanned = d.lines.filter(l => l.raw);
        $('#main').innerHTML = `<form class="stack" id="vf" novalidate>
          ${!scan?.on ? '' : reading === rid() ? '<div class="note center" role="status"><b>⏳ نقرا الفاتورة…</b><br><span class="small">تاخذ لحد دقيقة، وتگدر تكمل شغلك لحد ما تخلص</span></div>'
            : `<label class="btn ${scanned.length ? 'ghost' : 'dark'} block file" id="v-ph">📷 ${scanned.length ? 'صوّر الصفحة الثانية' : 'صوّر الفاتورة ونقراها إلك'}<input type="file" accept="image/*"></label>`}
          <div id="v-sum"></div>
          <label class="f">المورد<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px"><select class="input" id="v-s"><option value="">اختار المورد…</option>${sups.map(s => `<option value="${s.id}" ${s.id === d.supplier_id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select><button type="button" class="btn ghost" id="v-ns">+ جديد</button></div></label>
          ${d.new_sup ? `<div class="small" id="v-sup"><b>المورد المكتوب بالفاتورة «${esc(d.new_sup)}» مو عندك.</b> <button type="button" class="linkish" id="v-nsup" style="text-decoration:underline">ضيفه</button></div>` : ''}
          <div class="row2"><label class="f">رقم الفاتورة<input class="input" id="v-no" maxlength="40" placeholder="اختياري" value="${esc(d.no)}"></label>
            <label class="f">تاريخ الفاتورة<input class="input" type="date" id="v-d" value="${esc(d.date)}" max="${isoDay()}"></label></div>
          <div class="section-h" style="margin:8px 0 0"><h2>المواد</h2><button type="button" class="btn ghost sm" id="v-scan">مسح QR</button></div>
          ${d.lines.map((l, i) => { const it = itemOf(l); return `<div class="card stack inv-line${l.raw && (l.warn || !it) ? ' look' : ''}">
            ${l.raw ? `<div class="small muted">بالفاتورة: <b>${esc(l.raw.name)}</b>${l.raw.qty ? ` · ${fmt(l.raw.qty)} ${esc(l.raw.unit || '')}` : ''}${l.raw.price ? ` × ${l.raw.cur === 'USD' ? '$' : ''}${fmt(l.raw.price)}` : ''}</div>` : ''}
            <div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px"><select class="input" data-f="item_id" data-i="${i}" aria-label="المادة"><option value="">اختار المادة…</option>${items.map(x => `<option value="${x.id}" ${x.id === l.item_id ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select>
              <button type="button" class="icon-btn" data-del="${i}" aria-label="حذف السطر">${I.trash}</button></div>
            ${l.raw && !it ? `<div class="small"><b>ما لكيناها بمخزنك.</b> اختارها من القائمة، أو <button type="button" class="linkish" data-new="${i}" style="text-decoration:underline">ضيفها مادة جديدة</button></div>` : l.warn ? `<div class="small" data-warn="${i}"><b>⚠️ ${esc(l.warn)}</b></div>` : ''}
            <div class="inv-3"><label class="f">الكمية${it ? ` <small>${esc(it.unit)}</small>` : ''}<input class="input num" type="number" inputmode="decimal" min="0" step="any" data-f="qty" data-i="${i}" value="${esc(l.qty)}"></label>
              <label class="f">سعر الوحدة <small>${it?.cost_currency === 'USD' ? 'دولار' : 'دينار'}</small><input class="input num" type="number" inputmode="decimal" min="0" step="any" data-f="unit_cost" data-i="${i}" value="${esc(l.unit_cost)}"></label>
              <label class="f">الصلاحية <small>اختياري</small><input class="input" type="date" data-f="expiry_date" data-i="${i}" value="${esc(l.expiry_date)}"></label></div>
            <div class="banner small muted"><span>المجموع</span><span data-was="${i}"></span><b class="num" data-lt="${i}"></b></div></div>`; }).join('')}
          <div class="row2"><button type="button" class="btn ghost" id="v-add">+ سطر ثاني</button><button type="button" class="btn ghost" id="v-ni">+ مادة جديدة</button></div>
          <div class="hero"><span class="lbl">مجموع الفاتورة</span><span class="big num" id="v-total"></span><span class="lbl" id="v-rest"></span></div>
          <div id="v-seen"></div>
          <div class="seg">${[['full', 'مدفوعة'], ['part', 'جزء'], ['debt', 'دين']].map(([k, t]) => `<button type="button" class="${d.pay === k ? 'on' : ''}" data-pm="${k}">${t}</button>`).join('')}</div>
          ${d.pay === 'part' ? `<label class="f">المدفوع هسه بالدينار<input class="input num" id="v-p" type="number" inputmode="numeric" min="0" step="any" value="${esc(d.paid)}"></label>` : ''}
          ${d.pay !== 'full' ? `<label class="f">موعد تسديد الباقي <small>(اختياري، نذكرك قبله بيوم)</small><input class="input" id="v-due" type="date" min="${esc(d.date)}" value="${esc(d.due)}"></label>` : ''}
          <label class="f">ملاحظة <small>(اختياري)</small><input class="input" id="v-n" maxlength="200" value="${esc(d.note)}"></label>
          <div id="v-e"></div>
          <button class="btn block" id="v-go">حفظ الفاتورة</button>
          <button type="button" class="btn ghost block" id="v-clr">مسح المسودة</button></form>`;
        totals();
        const keep = (sel, k) => { const e = $(sel); if (e) e.oninput = () => { d[k] = e.value; save(); totals(); }; };
        $('#v-s').oninput = e => { d.supplier_id = e.target.value; d.new_sup = ''; $('#v-sup')?.remove(); save(); }; keep('#v-no', 'no'); keep('#v-d', 'date'); keep('#v-p', 'paid'); keep('#v-due', 'due'); keep('#v-n', 'note');
        $$('[data-f]').forEach(e => e.oninput = () => {
          const l = d.lines[+e.dataset.i]; l[e.dataset.f] = e.value;
          if (e.dataset.f === 'item_id') { link(l, itemOf(l)); return draw(); }
          // عدّل الرقم بإيده، فالتنبيه خلص
          if (l.warn && e.dataset.f !== 'expiry_date') { l.warn = ''; const w = $(`[data-warn="${e.dataset.i}"]`); if (w) { w.closest('.inv-line').classList.remove('look'); w.remove(); } }
          save(); totals();
        });
        $$('[data-del]').forEach(b => b.onclick = () => { d.lines.splice(+b.dataset.del, 1); if (!d.lines.length) d.lines.push(newLine()); draw(); });
        $$('[data-pm]').forEach(b => b.onclick = () => { d.pay = b.dataset.pm; draw(); });
        $('#v-add').onclick = () => { d.lines.push(newLine()); draw(); };
        $('#v-ni').onclick = () => itemForm();
        // يرجع لنفس المكان بالصفحة
        const again = () => { const y = scrollY; save(); invoiceForm().then(() => scrollTo(0, y)); };
        const newSup = name => supplierForm({ name }, s => { d.supplier_id = s.id; d.new_sup = ''; again(); });
        $('#v-ns').onclick = () => newSup('');
        $('#v-nsup') && ($('#v-nsup').onclick = () => newSup(d.new_sup));
        $$('[data-new]').forEach(b => b.onclick = () => { const l = d.lines[+b.dataset.new], x = l.raw; itemForm({ name: x.name, unit: x.unit || undefined, cost_price: x.price ?? undefined, cost_currency: x.cur }, it => { link(l, it); again(); }); });
        $('#v-ph') && ($('#v-ph').onchange = e => { const f = e.target.files[0]; if (f) readPhoto(f, draw); });
        $('#v-scan').onclick = async () => {
          const c = await scanBarcode(); if (!c) return;
          const it = findByCode(items, c);
          if (!it) return toast('هذا الكود مو لمادة من مخزنك', 'danger');
          const free = d.lines.findIndex(l => !l.item_id);
          if (free >= 0) d.lines[free] = newLine(it); else d.lines.push(newLine(it));
          draw();
        };
        $('#v-clr').onclick = async () => { if (await confirmBox('تمسح كل اللي كتبته بهاي الفاتورة؟', 'مسح', true)) { store.del(draftKey()); invoiceForm(); } };
        $('#vf').onsubmit = e => {
          e.preventDefault();
          const err = m => { $('#v-e').innerHTML = `<div class="err">${esc(m)}</div>`; $('#v-e').scrollIntoView({ block: 'center' }); };
          const lines = d.lines.filter(l => l.item_id || l.qty || l.raw);
          if (!d.supplier_id) return err('اختار المورد');
          if (!lines.length) return err('ضيف مادة وحدة على الأقل');
          for (const l of lines) {
            const it = itemOf(l);
            if (!it) return err(l.raw ? `«${l.raw.name}» مو مربوطة بمادة من مخزنك. اختار مادتها، أو امسح سطرها` : 'اختار المادة بكل سطر');
            if (!(+l.qty > 0)) return err('اكتب كمية ' + it.name);
            if (l.unit_cost === '' || !(+l.unit_cost >= 0)) return err('اكتب سعر ' + it.name);
          }
          const paid = d.pay === 'full' ? total() : d.pay === 'part' ? +d.paid || 0 : 0;
          if (paid > total()) return err('المدفوع أكثر من مجموع الفاتورة');
          if (d.pay === 'part' && !paid) return err('اكتب المبلغ المدفوع، أو اختار "دين"');
          const post = async got => {
            const id = await API.saveInvoice(rid(), { supplier_id: d.supplier_id, no: d.no.trim(), date: d.date, due: d.pay === 'full' ? null : d.due, note: d.note.trim(), paid, client_id: d.client_id, received: got.map(m => m.id),
              lines: lines.map(l => ({ item_id: l.item_id, qty: +l.qty, unit_cost: +l.unit_cost, expiry_date: l.expiry_date || got.find(m => m.item_id === l.item_id && m.expiry_date)?.expiry_date || null })) });
            store.del(draftKey()); S.itemsAt = 0; closeSheet(); toast(got.length ? 'انحفظت الفاتورة بدل استلام الموظف ✓' : 'انحفظت الفاتورة وزاد المخزون ✓', 'ok'); go('#/invoice/' + id);
          };
          busy($('#v-go'), async () => {
            const got = await received(lines, d.date);
            if (!got.length) return post([]);
            sheet(`<h3>هاي البضاعة استلمها الموظف من قبل؟</h3>
              <div class="list">${got.map(m => `<label class="row switch"><div class="main"><b>${esc(m.items.name)} · <span class="num">${fmt(m.qty)}</span> ${esc(m.items.unit)}</b><span>${esc(m.actor_name)} · <span class="num">${dateStr(m.created_at)}</span>${m.note ? ' · ' + esc(m.note) : ''}</span></div><input type="checkbox" value="${m.id}" ${m.same ? 'checked' : ''}></label>`).join('')}</div>
              <p class="small muted" style="margin:12px 0">خلي الأخضر بس على اللي مكتوب بهاي الفاتورة. كميته تنحسب مرة وحدة، حسب الفاتورة.</p>
              <div class="stack"><button type="button" class="btn block" id="v-same">إي، نفس البضاعة</button><button type="button" class="btn ghost block" id="v-other">لا، بضاعة ثانية</button></div>`, el => {
              $('#v-same', el).onclick = e => { const on = $$('.switch input:checked', el).map(x => x.value); busy(e.target, () => post(got.filter(m => on.includes(m.id)))); };
              $('#v-other', el).onclick = e => busy(e.target, () => post([]));
            });
          });
        };
      };
      draw();
    } catch (e) { failBox(e); }
  }

  // استلام سجله موظف بآخر أسبوعين لنفس المواد، وبعده بدون فاتورة. نأشر الأقرب لتاريخ الفاتورة لحد ما تكمل كميتها
  const received = async (lines, date) => {
    const need = {}, far = m => Math.abs(new Date(isoDay(new Date(m.created_at))) - new Date(date));
    lines.forEach(l => { need[l.item_id] = (need[l.item_id] || 0) + +l.qty; });
    const got = (await API.movements(rid(), { type: 'in', from: new Date(Date.now() - 14 * 864e5).toISOString(), limit: 1000 })).filter(m => m.item_id in need && m.by_staff_id && !m.invoice_id && !m.transfer_id && !m.reversed_by);
    [...got].sort((a, b) => far(a) - far(b)).forEach(m => { m.same = need[m.item_id] > 0; need[m.item_id] -= m.qty; });
    return got;
  };

  // القراءة تطول، والمدير ممكن يكمل كتابة أو يطلع من الصفحة. فالنتيجة تنضاف على آخر مسودة محفوظة لنفس المطعم
  let reading = null;
  async function readPhoto(file, draw) {
    const id = rid(), key = draftKey(), here = () => rid() === id && location.hash.startsWith('#/invoice/new');
    try {
      reading = id; draw();
      const r = await API.scanInvoice(id, await window.MKScan.shrink(file));
      reading = null;
      if (rid() !== id) return;
      store.set(key, window.MKScan.merge({ ...newDraft(), ...store.get(key, {}) }, r, S.items.filter(i => !i.archived), S.sups.filter(s => !s.archived), +S.rest.usd_rate, isoDay()));
      toast(here() ? 'انقرت الفاتورة. راجعها قبل الحفظ' : 'انقرت الفاتورة. تلگاها بالفاتورة الجديدة', 'ok');
      if (here()) invoiceForm();
    } catch (e) {
      reading = null;
      if (!here() || !$('#vf')) return toast(e.message, 'danger');
      invoiceForm();
      sheet(`<h3>ما انقرت الفاتورة</h3><p style="margin-top:0">${esc(e.message)}</p><button class="btn block" id="sc-ok">تمام</button>`, el => { $('#sc-ok', el).onclick = () => closeSheet(); });
    }
  }

  /* ---------- قائمة الطلب ---------- */
  let order = null, orderRid = null;
  // اللي يكفي أسبوع حسب السحب الفعلي، أو لحد ضعف الحد الأدنى، الأكثر بينهم
  const suggest = it => { const s = Math.max(+it.stock, 0) + (it.other || 0), need = Math.max(+it.min_qty * 2 - s, +it.min_qty, ((it.use || 0) + (it.otherUse || 0)) * 7 - s, 1); return Math.ceil(need - 1e-6); };
  routes.order = async () => {
    shell('more', '<div class="empty">لحظة…</div>', { back: '#/more', title: 'قائمة الطلب' });
    try {
      await Promise.all([loadItems(true), loadSups(true)]);
      const items = S.items.filter(i => !i.archived);
      if (!order || orderRid !== rid()) { order = {}; orderRid = rid(); }
      items.filter(isLow).forEach(i => { if (order[i.id] === undefined) order[i.id] = suggest(i); });
      const draw = () => {
        const list = items.filter(i => order[i.id] !== undefined), groups = new Map();
        list.forEach(i => { const s = S.sups.find(x => x.id === i.supplier_id && !x.archived); const k = s?.id || ''; if (!groups.has(k)) groups.set(k, { s, list: [] }); groups.get(k).list.push(i); });
        const sorted = [...groups.values()].sort((a, b) => !a.s - !b.s);
        $('#main').innerHTML = `<div class="stack">
          <div class="note">المواد اللي خلصت أو قربت تخلص، والكمية تكفي أسبوع تقريباً. عدّل الكميات ودزها للمورد. الكمية 0 ما تنرسل.</div>
          ${sorted.map((g, gi) => `<div class="section-h" style="margin-bottom:0"><h2>${g.s ? esc(g.s.name) : 'بدون مورد محدد'}</h2></div>
            <div class="list">${g.list.map(i => `<div class="count-row"><div><b>${esc(i.label)}</b><div class="small muted">الموجود <span class="num">${fmt(+i.stock + (i.other || 0))}</span> ${esc(i.unit)}${/^(يكفي|يخلص)/.test(stockState(i)[1]) ? ` (${stockState(i)[1]})` : ''} · الكلفة تقريباً <span class="num" data-oc="${i.id}">${money((+order[i.id] || 0) * itemCost(i))}</span></div></div>
              <input class="input num" type="number" inputmode="decimal" min="0" step="any" data-o="${i.id}" value="${esc(order[i.id])}" aria-label="كمية ${esc(i.name)}"></div>`).join('')}</div>
            <div class="row2"><button class="btn sm" data-wa="${gi}">إرسال واتساب</button><button class="btn ghost sm" data-cp="${gi}">نسخ</button></div>
            ${canWrite() && on('purchases') ? `<button class="btn ghost sm" data-inv="${gi}">وصلت البضاعة؟ حوّلها لفاتورة</button>` : ''}`).join('') || '<div class="card empty">كل المواد متوفرة 👌</div>'}
          <label class="f" style="margin-top:10px">إضافة مادة ثانية للطلب<select class="input" id="o-add"><option value="">اختار المادة…</option>${items.filter(i => order[i.id] === undefined).map(i => `<option value="${i.id}">${esc(i.label)} — ${fmt(i.stock)} ${esc(i.unit)}</option>`).join('')}</select></label>
          ${sorted.some(g => !g.s) ? '<p class="small muted" style="margin:0">حتى تنفرز المواد حسب المورد، حدد المورد من تعديل المادة أو سجّل فاتورة منه.</p>' : ''}</div>`;
        $$('[data-o]').forEach(e => e.oninput = () => { order[e.dataset.o] = e.value; $(`[data-oc="${e.dataset.o}"]`).textContent = money((+e.value || 0) * itemCost(items.find(i => i.id === e.dataset.o))); });
        $('#o-add').onchange = e => { const it = items.find(i => i.id === e.target.value); if (it) { order[it.id] = suggest(it); draw(); } };
        const picked = g => g.list.filter(i => +order[i.id] > 0);
        const text = g => MKI18N.tr(`طلب من ${S.rest.name}\n${dayText(isoDay())}\n\n${picked(g).map((i, n) => `${n + 1}. ${i.name}: ${fmt(order[i.id])} ${i.unit}`).join('\n')}`);
        const guard = (g, fn) => picked(g).length ? fn() : toast('اكتب كمية لمادة وحدة على الأقل', 'danger');
        $$('[data-wa]').forEach(b => b.onclick = () => { const g = sorted[+b.dataset.wa]; guard(g, () => window.open(waLink(g.s?.phone, text(g)), '_blank', 'noopener')); });
        $$('[data-cp]').forEach(b => b.onclick = () => { const g = sorted[+b.dataset.cp]; guard(g, () => copy(text(g))); });
        $$('[data-inv]').forEach(b => b.onclick = () => { const g = sorted[+b.dataset.inv]; guard(g, async () => {
          const old = store.get(draftKey(), null);
          if (old?.lines?.some(l => l.item_id) && !await confirmBox('عندك مسودة فاتورة ما محفوظة. تستبدلها بهذا الطلب؟', 'استبدال', true)) return;
          store.set(draftKey(), { ...newDraft(), supplier_id: g.s?.id || '', lines: picked(g).map(i => newLine(i, +order[i.id])) });
          picked(g).forEach(i => delete order[i.id]);
          go('#/invoice/new');
        }); });
      };
      draw();
    } catch (e) { failBox(e); }
  };

  /* ---------- الصلاحيات ---------- */
  let expF = 'soon';
  routes.expiry = async () => {
    shell('more', '<div class="empty">لحظة…</div>', { back: '#/more', title: 'الصلاحيات' });
    try {
      const all = (await API.batches(rid())).filter(b => !b.items.archived), days = S.rest.expiry_alert_days || 3;
      const F = { bad: ['منتهية', b => daysTo(b.expiry_date) < 0], soon: ['قريبة', b => daysTo(b.expiry_date) >= 0 && daysTo(b.expiry_date) <= Math.max(days, 7)], all: ['الكل', () => true] };
      const n = k => all.filter(F[k][1]).length;
      if (expF === 'soon' && !n('soon') && n('bad')) expF = 'bad';
      const draw = () => {
        const list = all.filter(F[expF][1]);
        $('#main').innerHTML = `<div class="stack"><div class="seg">${Object.entries(F).map(([k, [t]]) => `<button class="${expF === k ? 'on' : ''}" data-x="${k}">${t} (${n(k)})</button>`).join('')}</div>
          <div class="list">${list.map(b => batchRow(b, true)).join('') || `<div class="empty">${all.length ? 'ماكو شي هنا 👌' : 'اكتب تاريخ الصلاحية وقت الاستلام أو بالفاتورة، ويطلع هنا'}</div>`}</div>
          <p class="small muted" style="margin:0">السحب ينحسب من الموجود بدون تاريخ أولاً، وبعده من الأقرب صلاحية. التنبيه يوصلك قبل ${days} يوم، وتگدر تغيره من <a href="#/settings"><b>الإعدادات</b></a>.</p></div>`;
        $$('[data-x]').forEach(b => b.onclick = () => { expF = b.dataset.x; draw(); });
        bindBatchRows(list);
      };
      draw();
    } catch (e) { failBox(e); }
  };
};
