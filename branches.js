/* مخزني — مقارنة فروع نفس المدير (owner_branches)، ونقل المواد بينهم (owner_transfer)، وبين مخازن نفس المطعم (owner_store_move). النقص والزيادة سوية بالسيرفر */
window.MKBranches = function (ctx) {
  'use strict';
  const { featureOn, $, $$, S, API, routes, I, esc, fmt, money, uuid, store, rid, go, shell, confirmBox, busy, toast, failBox, canWrite, itemCost, loadItems, dateStr, isoDay, dayText, saveFile, fileName, switchRest, STORES, storeName, inStore, nameKey } = ctx;
  const key = () => 'mk-tr-' + rid(), live = r => r.is_active && new Date(r.subscription_ends_at) > new Date();
  const others = () => S.rests.filter(r => r.id !== rid() && live(r) && featureOn(r.features_off, 'transfer'));
  const names = t => t.lines.map(l => `${l.name} ${fmt(l.qty)} ${l.unit}`).join('، ');
  const nItems = n => n === 1 ? 'مادة وحدة' : n === 2 ? 'مادتين' : n + (n < 11 ? ' مواد' : ' مادة');

  /* ---------- كل الفروع بصفحة وحدة ---------- */
  let per = 'today';
  const PER = { today: 'اليوم', yday: 'أمس', month: 'هذا الشهر', last: 'الشهر الماضي' };
  function range() {
    const now = isoDay(), first = now.slice(0, 8) + '01', prev = d => new Date(Date.parse(d) - 864e5).toISOString().slice(0, 10);
    return { today: [now, now], yday: [prev(now), prev(now)], month: [first, now], last: [prev(first).slice(0, 8) + '01', prev(first)] }[per];
  }
  routes.branches = async () => {
    shell('more', '<div class="empty">لحظة…</div>', { back: '#/more', title: 'كل الفروع' });
    try {
      const p = per, [from, to] = range(), all = await API.branches(from, to);
      if (location.hash !== '#/branches' || p !== per) return; // طلع أو غيّر الفترة قبل ما تكمل
      const on = all.filter(b => b.active), add = k => on.reduce((a, b) => a + (+b[k] || 0), 0), num = v => `<span class="num ${v < 0 ? 'diff-neg' : ''}">${money(v)}</span>`;
      // المدير اللي مو صاحب المطعم ما يشوف الصافي، فالمقارنة تصير بالربح قبل المصاريف
      const own = on.length > 0 && on.every(b => b.owner), k = own ? 'net' : 'gross', best = on.length > 1 ? on.reduce((a, b) => +b[k] > +a[k] ? b : a) : null;
      const line = (a, b) => `<div class="row" style="cursor:default"><div class="main"><span>${a}</span></div><b>${b}</b></div>`;
      $('#main').innerHTML = `<div class="stack">
        <div class="seg">${Object.entries(PER).map(([x, t]) => `<button class="${x === per ? 'on' : ''}" data-p="${x}">${t}</button>`).join('')}</div>
        <div class="hero"><span class="lbl">مبيعات كل الفروع · <span class="num">${dayText(from)}</span>${from === to ? '' : ` إلى <span class="num">${dayText(to)}</span>`}</span><span class="big num">${money(add('sales'))}</span>
          <span class="lbl">${own ? 'الربح الصافي' : 'الربح قبل المصاريف'} <span class="num">${money(add(k))}</span></span></div>
        ${all.map(b => `<section class="card stack" data-b="${b.id}"><div class="banner"><b style="font-size:17px">${esc(b.name)}</b>${!b.active ? '<span class="pill bad">موقوف</span>' : b === best && +b[k] > 0 ? '<span class="pill ok">الأعلى ربح</span>' : ''}</div>
          ${!b.active ? '<p class="small muted" style="margin:0">دخول هذا الفرع موقوف، فأرقامه ما تنحسب ويه البقية.</p>' : `<div class="list">
            ${b.sold ? line('المبيعات', num(b.sales)) + line(b.owner ? 'الربح الصافي' : 'الربح قبل المصاريف', num(b.owner ? b.net : b.gross)) : line('المبيعات', 'ما انسجل بيع')}
            ${+b.waste ? line('التالف', num(b.waste)) : ''}${line('قيمة المخزن هسه', num(b.stock))}${+b.low ? line('مواد تحت الحد الأدنى', `<span class="num">${b.low}</span>`) : ''}${+b.asks ? line('طلبات مطبخ تنتظر', `<span class="num">${b.asks}</span>`) : ''}</div>
            ${+b.part ? '<p class="small muted" style="margin:0">أكو أكلات سعرها أو كلفتها ناقصة، فما دخل ربحها بالحساب.</p>' : ''}
            ${b.id === rid() ? '<p class="small muted center" style="margin:0">هذا الفرع المفتوح عندك هسه</p>' : `<button class="btn ghost sm" data-open="${b.id}">افتح هذا الفرع</button>`}`}</section>`).join('')}
        ${all.length < 2 ? '<div class="note">عندك فرع واحد. ضيف الثاني من صفحة المزيد، ويطلعون هنا سوية.</div>' : ''}
        <button class="btn ghost block" id="b-x">تنزيل Excel</button></div>`;
      $$('[data-p]').forEach(b => b.onclick = () => { per = b.dataset.p; routes.branches(); });
      $$('[data-open]').forEach(b => b.onclick = () => switchRest(b.dataset.open));
      $('#b-x').onclick = () => saveFile(fileName('كل الفروع'), window.MKExport.xlsx([{ name: 'الفروع', rows: [['الفرع', 'المبيعات (د.ع)', 'الربح قبل المصاريف (د.ع)', 'التالف (د.ع)', 'الربح الصافي (د.ع)', 'قيمة المخزن هسه (د.ع)', 'مواد تحت الحد الأدنى', 'ملاحظة'],
        ...all.map(b => b.active ? [b.name, +b.sales, +b.gross, +b.waste, b.owner && b.sold ? +b.net : null, +b.stock, +b.low, b.sold ? '' : 'ما انسجل بيع'] : [b.name, null, null, null, null, null, null, 'موقوف']),
        ['الفترة', null, null, null, null, null, null, from === to ? from : from + ' إلى ' + to]] }]));
    } catch (e) { failBox(e); }
  };

  /* ---------- النقل: بين الفروع (transfer)، وبين مخازن نفس المطعم (shift) ---------- */
  const TR = { p: 'transfer', tab: 'more', back: '#/more', t: 'النقل بين الفروع', one: 'نقل بين الفروع' };
  const SH = { p: 'shift', tab: 'items', back: '#/items', t: 'النقل بين المخازن', one: 'نقل بين المخازن', stores: true };
  const wait = '<div class="empty">لحظة…</div>', newDraft = () => ({ from: 0, to: '', qty: {}, note: '', client_id: uuid(), sent: '' });
  const picked = (items, d) => items.filter(i => String(d.qty[i.id] ?? '') !== '' && +d.qty[i.id] !== 0);
  routes.transfer = async id => id === 'new' ? form() : id ? view(TR, id) : list(TR);
  routes.shift = async (id, from) => id === 'new' ? shiftForm(from) : id ? view(SH, id) : list(SH); // from: رقم المخزن، أو رقم مادة وحدة

  async function list(k) {
    shell(k.tab, wait, { back: k.back, title: k.t });
    try {
      const rows = await API.transfers(rid(), k.stores);
      if (location.hash !== '#/' + k.p) return;
      $('#main').innerHTML = `<div class="stack">
        ${k.stores || others().length ? (canWrite() ? `<a class="btn block" href="#/${k.p}/new">+ نقل جديد</a>` : '') : '<div class="note">ماكو فرع ثاني شغال عندك. ضيفه من زر "إضافة مطعم أو فرع ثاني" بصفحة المزيد.</div>'}
        <div class="list">${rows.map(t => { const out = t.from_id === rid(); return `<a class="row" href="#/${k.p}/${t.id}"><span class="icon-btn" style="border:0;background:var(--bg)">${k.stores ? I.swap : I.truck}</span><div class="main"><b>${esc(MKI18N.tr(k.stores ? `من ${t.from_name} إلى ${t.to_name}` : out ? 'إلى ' + t.to_name : 'من ' + t.from_name, true))}</b><span>${esc(names(t))}</span><span>${dateStr(t.created_at)} · ${esc(t.actor_name)}</span></div>
          <div class="end"><b class="num">${money(t.total_iqd)}</b>${t.voided_at ? '<span class="pill bad">ملغي</span>' : k.stores ? '' : `<span class="pill ${out ? '' : 'ok'}">${out ? 'طلع' : 'وصل'}</span>`}</div></a>`; }).join('') || '<div class="empty">ماكو نقل بعد</div>'}</div></div>`;
    } catch (e) { failBox(e); }
  }

  const search = '<div class="search">' + I.search + '<input class="input" id="t-s" placeholder="دوّر على مادة…" autocomplete="off"></div>';
  const foot = d => `<label class="f">ملاحظة <small>(اختياري)</small><input class="input" id="t-n" maxlength="200" value="${esc(d.note)}"></label>
        <div class="card banner"><span id="t-c"></span><b class="num" id="t-v"></b></div>
        <div id="t-e"></div><button class="btn block" id="t-go">نقل</button>`;
  // المواد وكمياتها. ممكن آلاف المواد، فتطلع جزء جزء، واللي إلها كمية تطلع أول. more: كلام زايد جوه المادة
  function rows(items, d, save, name, more = () => '') {
    const first = new Set(picked(items, d)), all = [...first, ...items.filter(i => !first.has(i))]; let q = '', n = 60;
    const sum = () => { const p = picked(items, d); $('#t-c').textContent = p.length ? nItems(p.length) : 'ما اخترت مواد بعد'; $('#t-v').textContent = p.length ? money(p.reduce((a, i) => a + d.qty[i.id] * itemCost(i), 0)) : ''; };
    const draw = () => {
      const hit = q ? all.filter(i => i.name.includes(q)) : all;
      $('#t-l').innerHTML = (hit.slice(0, n).map(i => `<div class="count-row" data-row="${esc(i.name)}"><div><b>${esc(i[name])}</b><div class="small muted">الموجود <span class="num">${fmt(i.stock)}</span> ${esc(i.unit)}${more(i)}</div></div>
          <input class="input num" type="number" inputmode="decimal" min="0" max="${+i.stock}" step="any" data-tq="${i.id}" value="${esc(d.qty[i.id] ?? '')}" placeholder="الكمية" aria-label="كمية ${esc(i.name)}"></div>`).join('') || `<div class="empty">${q ? 'ماكو مادة بهذا الاسم' : 'ماكو مواد بيها رصيد'}</div>`)
        + (hit.length > n ? `<button type="button" class="row more-rows" id="t-m">عرض المزيد (باقي ${fmt(hit.length - n)})</button>` : '');
      $$('[data-tq]').forEach(i => i.oninput = () => { if (i.value === '') delete d.qty[i.dataset.tq]; else d.qty[i.dataset.tq] = i.value; save(); sum(); });
      $('#t-m') && ($('#t-m').onclick = () => { n += 180; draw(); });
    };
    $('#t-s') && ($('#t-s').oninput = e => { q = e.target.value.trim(); n = 60; draw(); });
    $('#t-n').oninput = e => { d.note = e.target.value; save(); };
    draw(); sum();
  }
  // يفحص الكميات، يسأل المدير، ويرسل. to: اسم المكان الثاني، call: طلب السيرفر
  async function send(k, d, items, to, { save, drop, call }) {
    const err = m => { $('#t-e').innerHTML = `<div class="err">${esc(m)}</div>`; }, p = picked(items, d);
    if (!to) return err(k.stores ? 'اختار المخزن اللي تنقل إله' : 'اختار الفرع');
    if (!p.length) return err('اكتب كمية لمادة وحدة على الأقل');
    if (p.length > 100) return err('انقل 100 مادة بالأكثر بكل مرة');
    const minus = p.find(i => !(+d.qty[i.id] > 0)), over = p.find(i => +d.qty[i.id] > +i.stock);
    if (minus) return err(`كمية ${minus.name} غير صحيحة`);
    if (over) return err(`الموجود من ${over.name} بس ${fmt(over.stock)} ${over.unit}`);
    $('#t-e').innerHTML = '';
    if (!await confirmBox(`تنقل ${nItems(p.length)} إلى ${to}؟`, 'نقل', false, p.map(i => `${i.name} ${fmt(d.qty[i.id])} ${i.unit}`).join('، '))) return;
    busy($('#t-go'), async () => {
      const lines = p.map(i => ({ item_id: i.id, qty: +d.qty[i.id] })), body = JSON.stringify([d.to, lines]);
      // النت ممكن انقطع بعد ما انسجل النقل: نفس الكميات تنرسل بنفس الرقم، وإذا تغيرت نتأكد من الأول قبل
      if (d.sent && d.sent !== body) {
        const old = await API.transferBy(d.client_id);
        if (old) { drop(); S.itemsAt = 0; toast('النقل الأول انسجل من قبل. راجعه', ''); return go(`#/${k.p}/${old.id}`); }
        d.client_id = uuid();
      }
      d.sent = body; save();
      const id = await call(lines);
      drop(); S.itemsAt = 0; toast(`انتقلت ${nItems(p.length)} إلى ${to} ✓`, 'ok'); go(`#/${k.p}/${id}`);
    });
  }

  async function form() {
    shell('more', wait, { back: '#/transfer', title: 'نقل لفرع ثاني' });
    if (!canWrite()) { $('#main').innerHTML = '<div class="note bad">الاشتراك منتهي، ما تگدر تنقل مواد.</div>'; return; }
    const to = others();
    if (!to.length) return go('#/transfer');
    try {
      await loadItems(true);
      const items = S.items.filter(i => !i.archived && +i.stock > 0), d = { ...newDraft(), ...store.get(key(), {}) }, save = () => store.set(key(), d);
      if (!to.some(r => r.id === d.to)) d.to = to.length === 1 ? to[0].id : '';
      $('#main').innerHTML = `<form class="stack" id="tf" novalidate>
        <div class="note">المواد تنقص من <b>${esc(S.rest.name)}</b> وتنضاف للفرع الثاني بنفس اللحظة، ويه صلاحيتها.</div>
        <label class="f">تنقل إلى<select class="input" id="t-to"><option value="">اختار الفرع…</option>${to.map(r => `<option value="${r.id}" ${r.id === d.to ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
        ${items.length > 8 ? search : ''}<div class="list" id="t-l"></div>${foot(d)}</form>`;
      rows(items, d, save, 'label');
      $('#t-to').onchange = e => { d.to = e.target.value; save(); };
      $('#tf').onsubmit = e => {
        e.preventDefault();
        send(TR, d, items, to.find(x => x.id === d.to)?.name, { save, drop: () => store.del(key()), call: lines => API.transfer(rid(), d.to, lines, d.note.trim(), d.client_id) });
      };
    } catch (e) { failBox(e); }
  }

  async function shiftForm(arg) {
    shell('items', wait, { back: '#/shift', title: 'نقل لمخزن ثاني' });
    if (!canWrite()) { $('#main').innerHTML = '<div class="note bad">الاشتراك منتهي، ما تگدر تنقل مواد.</div>'; return; }
    try {
      await loadItems(true);
      const live = S.items.filter(i => !i.archived && +i.stock > 0), only = live.find(i => i.id === arg), full = STORES.map((_, x) => x + 1).filter(n => live.some(i => inStore(i, n)));
      if (only) $('.topbar .icon-btn').href = '#/item/' + arg;
      if (!full.length) { $('#main').innerHTML = '<div class="card empty">ماكو مواد بيها رصيد حتى تنقلها.</div>'; return; }
      const dk = 'mk-sh-' + rid(), old = only ? {} : store.get(dk, {}), d = { ...newDraft(), ...old }, save = () => { if (!only) store.set(dk, d); };
      const from = n => { if (n !== d.from) Object.assign(d, { from: n, qty: {} }); if (d.to === n) d.to = 0; };
      from(only ? only.store || 1 : /^[123]$/.test(arg) && full.includes(+arg) ? +arg : full.includes(d.from) ? d.from : full[0]);
      const seg = (list, sel, name) => `<div class="seg depots">${list.map(n => `<button type="button" class="${n === sel ? 'on' : ''}" data-${name}="${n}">${esc(storeName(n))}</button>`).join('')}</div>`;
      const draw = () => {
        const items = only ? [only] : live.filter(i => inStore(i, d.from)), there = new Map(S.items.filter(i => !i.archived && d.to && inStore(i, d.to)).map(i => [nameKey(i), i]));
        const twin = i => { const x = there.get(nameKey(i)); return x ? ` · ب${esc(storeName(d.to))} <span class="num">${fmt(x.stock)}</span> ${esc(x.unit)}` : ''; };
        $('#main').innerHTML = `<form class="stack" id="tf" novalidate>
          ${only || full.length < 2 ? `<div class="note">تنقل من <b>${esc(storeName(d.from))}</b></div>` : `<div><div class="f-t">تنقل من</div>${seg(full, d.from, 'from')}</div>`}
          <div><div class="f-t">إلى</div>${seg([1, 2, 3].filter(n => n !== d.from), d.to, 'to')}</div>
          ${items.length > 8 ? search : ''}<div class="list" id="t-l"></div>
          ${only && live.some(i => i !== only && inStore(i, d.from)) ? `<a class="link center" href="#/shift/new/${d.from}">تنقل أكثر من مادة سوية؟</a>` : ''}${foot(d)}</form>`;
        rows(items, d, save, 'name', twin);
        $$('[data-from]').forEach(b => b.onclick = () => { from(+b.dataset.from); save(); draw(); });
        $$('[data-to]').forEach(b => b.onclick = () => { d.to = +b.dataset.to; save(); draw(); });
        $('#tf').onsubmit = e => {
          e.preventDefault();
          send(SH, d, items, d.to && storeName(d.to), { save, drop: () => store.del(dk), call: lines => API.storeMove(rid(), d.to, lines, d.note.trim(), d.client_id) });
        };
      };
      draw();
    } catch (e) { failBox(e); }
  }

  async function view(k, id) {
    shell(k.tab, wait, { back: '#/' + k.p, title: k.one });
    try {
      const t = await API.transferBy(null, id);
      if (!t) { $('#main').innerHTML = '<div class="empty">النقل غير موجود</div>'; return; }
      const mine = t.from_id === rid(), both = [t.from_id, t.to_id].every(x => S.rests.some(r => r.id === x && live(r)));
      const info = (k, v, cls = '') => `<div class="row" style="cursor:default"><div class="main"><span>${k}</span></div><b class="${cls}">${v}</b></div>`;
      $('#main').innerHTML = `
        ${t.voided_at ? `<div class="note bad" style="margin-bottom:12px"><b>نقل ملغي</b> — ${esc(t.voided_by || '')} · ${dateStr(t.voided_at)}. المواد رجعت مثل ما كانت.</div>` : ''}
        <div class="list">${info('من', esc(t.from_name))}${info('إلى', esc(t.to_name))}${info('الوقت', dateStr(t.created_at), 'num')}${info('منو نقلها', esc(t.actor_name || '—'))}${info('القيمة تقريباً', money(t.total_iqd), 'num')}${t.note ? info('ملاحظة', esc(t.note)) : ''}</div>
        <div class="section-h"><h2>المواد (${t.lines.length})</h2></div>
        <div class="list">${t.lines.map(l => `<${mine ? `a href="#/item/${l.item_id}"` : 'div style="cursor:default"'} class="row"><div class="main"><b>${esc(l.name)}</b>${l.new ? `<span>${k.stores ? `انضافت جديدة إلى ${esc(t.to_name)}` : 'مادة جديدة بالفرع الثاني'}</span>` : ''}</div><b class="num">${fmt(l.qty)} <small>${esc(l.unit)}</small></b></${mine ? 'a' : 'div'}>`).join('')}</div>
        ${!t.voided_at && both ? '<button class="btn danger block" id="t-void" style="margin-top:14px">إلغاء النقل</button>' : ''}`;
      $('#t-void') && ($('#t-void').onclick = async () => {
        if (!await confirmBox('تلغي هذا النقل؟', 'إلغاء النقل', true, `المواد ترجع إلى ${t.from_name} وتنقص من ${t.to_name}.`)) return;
        busy($('#t-void'), async () => { await API.voidTransfer(id); toast('انلغى النقل ✓', 'ok'); S.itemsAt = 0; view(k, id); });
      });
    } catch (e) { failBox(e); }
  }
};
