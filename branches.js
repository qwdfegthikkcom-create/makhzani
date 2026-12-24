/* مخزني — نقل المواد بين فروع نفس المدير. النقص والزيادة سوية بالسيرفر (owner_transfer) */
window.MKBranches = function (ctx) {
  'use strict';
  const { $, $$, S, API, routes, I, esc, fmt, money, uuid, store, rid, go, shell, confirmBox, busy, toast, failBox, canWrite, itemCost, loadItems, dateStr } = ctx;
  const key = () => 'mk-tr-' + rid(), live = r => r.is_active && new Date(r.subscription_ends_at) > new Date();
  const others = () => S.rests.filter(r => r.id !== rid() && live(r));
  const names = t => t.lines.map(l => `${l.name} ${fmt(l.qty)} ${l.unit}`).join('، ');
  const nItems = n => n === 1 ? 'مادة وحدة' : n === 2 ? 'مادتين' : n + (n < 11 ? ' مواد' : ' مادة');

  routes.transfer = async id => id === 'new' ? form() : id ? view(id) : list();

  async function list() {
    shell('more', '<div class="empty">لحظة…</div>', { back: '#/more', title: 'النقل بين الفروع' });
    try {
      const rows = await API.transfers(rid());
      $('#main').innerHTML = `<div class="stack">
        ${others().length ? (canWrite() ? '<a class="btn block" href="#/transfer/new">+ نقل جديد</a>' : '') : '<div class="note">ماكو فرع ثاني شغال عندك. ضيفه من زر "إضافة مطعم أو فرع ثاني" بصفحة المزيد.</div>'}
        <div class="list">${rows.map(t => { const out = t.from_id === rid(); return `<a class="row" href="#/transfer/${t.id}"><span class="icon-btn" style="border:0;background:var(--bg)">${I.truck}</span><div class="main"><b>${out ? 'إلى ' + esc(t.to_name) : 'من ' + esc(t.from_name)}</b><span>${esc(names(t))}</span><span>${dateStr(t.created_at)} · ${esc(t.actor_name)}</span></div>
          <div class="end"><b class="num">${money(t.total_iqd)}</b><span class="pill ${t.voided_at ? 'bad' : out ? '' : 'ok'}">${t.voided_at ? 'ملغي' : out ? 'طلع' : 'وصل'}</span></div></a>`; }).join('') || '<div class="empty">ماكو نقل بعد</div>'}</div></div>`;
    } catch (e) { failBox(e); }
  }

  async function form() {
    shell('more', '<div class="empty">لحظة…</div>', { back: '#/transfer', title: 'نقل لفرع ثاني' });
    if (!canWrite()) { $('#main').innerHTML = '<div class="note bad">الاشتراك منتهي، ما تگدر تنقل مواد.</div>'; return; }
    const to = others();
    if (!to.length) return go('#/transfer');
    try {
      await loadItems(true);
      const items = S.items.filter(i => !i.archived && +i.stock > 0), d = { to: '', qty: {}, note: '', client_id: uuid(), sent: '', ...store.get(key(), {}) };
      if (!to.some(r => r.id === d.to)) d.to = to.length === 1 ? to[0].id : '';
      const picked = () => items.filter(i => String(d.qty[i.id] ?? '') !== '' && +d.qty[i.id] !== 0), save = () => store.set(key(), d);
      $('#main').innerHTML = `<form class="stack" id="tf" novalidate>
        <div class="note">المواد تنقص من <b>${esc(S.rest.name)}</b> وتنضاف للفرع الثاني بنفس اللحظة، ويه صلاحيتها.</div>
        <label class="f">تنقل إلى<select class="input" id="t-to"><option value="">اختار الفرع…</option>${to.map(r => `<option value="${r.id}" ${r.id === d.to ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
        ${items.length > 8 ? `<div class="search">${I.search}<input class="input" id="t-s" placeholder="دوّر على مادة…" autocomplete="off"></div>` : ''}
        <div class="list">${items.map(i => `<div class="count-row" data-row="${esc(i.name)}"><div><b>${esc(i.name)}</b><div class="small muted">الموجود <span class="num">${fmt(i.stock)}</span> ${esc(i.unit)}</div></div>
          <input class="input num" type="number" inputmode="decimal" min="0" max="${+i.stock}" step="any" data-tq="${i.id}" value="${esc(d.qty[i.id] ?? '')}" placeholder="الكمية" aria-label="كمية ${esc(i.name)}"></div>`).join('') || '<div class="empty">ماكو مواد بيها رصيد</div>'}</div>
        <label class="f">ملاحظة <small>(اختياري)</small><input class="input" id="t-n" maxlength="200" value="${esc(d.note)}"></label>
        <div class="card banner"><span id="t-c"></span><b class="num" id="t-v"></b></div>
        <div id="t-e"></div><button class="btn block" id="t-go">نقل</button></form>`;
      const sum = () => { const p = picked(); $('#t-c').textContent = p.length ? nItems(p.length) : 'ما اخترت مواد بعد'; $('#t-v').textContent = p.length ? money(p.reduce((a, i) => a + d.qty[i.id] * itemCost(i), 0)) : ''; };
      sum();
      $('#t-to').onchange = e => { d.to = e.target.value; save(); };
      $('#t-n').oninput = e => { d.note = e.target.value; save(); };
      $('#t-s') && ($('#t-s').oninput = e => $$('[data-row]').forEach(r => { r.hidden = !r.dataset.row.includes(e.target.value.trim()); }));
      $$('[data-tq]').forEach(i => i.oninput = () => { if (i.value === '') delete d.qty[i.dataset.tq]; else d.qty[i.dataset.tq] = i.value; save(); sum(); });
      $('#tf').onsubmit = async e => {
        e.preventDefault();
        const err = m => { $('#t-e').innerHTML = `<div class="err">${esc(m)}</div>`; }, p = picked(), r = to.find(x => x.id === d.to);
        if (!r) return err('اختار الفرع');
        if (!p.length) return err('اكتب كمية لمادة وحدة على الأقل');
        const minus = p.find(i => !(+d.qty[i.id] > 0)), over = p.find(i => +d.qty[i.id] > +i.stock);
        if (minus) return err(`كمية ${minus.name} غير صحيحة`);
        if (over) return err(`الموجود من ${over.name} بس ${fmt(over.stock)} ${over.unit}`);
        $('#t-e').innerHTML = '';
        if (!await confirmBox(`تنقل ${nItems(p.length)} إلى ${r.name}؟`, 'نقل', false, p.map(i => `${i.name} ${fmt(d.qty[i.id])} ${i.unit}`).join('، '))) return;
        busy($('#t-go'), async () => {
          const lines = p.map(i => ({ item_id: i.id, qty: +d.qty[i.id] })), body = JSON.stringify([d.to, lines]);
          // النت ممكن انقطع بعد ما انسجل النقل: نفس الكميات تنرسل بنفس الرقم، وإذا تغيرت نتأكد من الأول قبل
          if (d.sent && d.sent !== body) {
            const old = await API.transferBy(d.client_id);
            if (old) { store.del(key()); S.itemsAt = 0; toast('النقل الأول انسجل من قبل. راجعه', ''); return go('#/transfer/' + old.id); }
            d.client_id = uuid();
          }
          d.sent = body; save();
          const id = await API.transfer(rid(), d.to, lines, d.note.trim(), d.client_id);
          store.del(key()); S.itemsAt = 0; toast(`انتقلت ${nItems(p.length)} إلى ${r.name} ✓`, 'ok'); go('#/transfer/' + id);
        });
      };
    } catch (e) { failBox(e); }
  }

  async function view(id) {
    shell('more', '<div class="empty">لحظة…</div>', { back: '#/transfer', title: 'نقل بين الفروع' });
    try {
      const t = await API.transferBy(null, id);
      if (!t) { $('#main').innerHTML = '<div class="empty">النقل غير موجود</div>'; return; }
      const mine = t.from_id === rid(), both = [t.from_id, t.to_id].every(x => S.rests.some(r => r.id === x && live(r)));
      const info = (k, v, cls = '') => `<div class="row" style="cursor:default"><div class="main"><span>${k}</span></div><b class="${cls}">${v}</b></div>`;
      $('#main').innerHTML = `
        ${t.voided_at ? `<div class="note bad" style="margin-bottom:12px"><b>نقل ملغي</b> — ${esc(t.voided_by || '')} · ${dateStr(t.voided_at)}. المواد رجعت مثل ما كانت.</div>` : ''}
        <div class="list">${info('من', esc(t.from_name))}${info('إلى', esc(t.to_name))}${info('الوقت', dateStr(t.created_at), 'num')}${info('منو نقلها', esc(t.actor_name || '—'))}${info('القيمة تقريباً', money(t.total_iqd), 'num')}${t.note ? info('ملاحظة', esc(t.note)) : ''}</div>
        <div class="section-h"><h2>المواد (${t.lines.length})</h2></div>
        <div class="list">${t.lines.map(l => `<${mine ? `a href="#/item/${l.item_id}"` : 'div style="cursor:default"'} class="row"><div class="main"><b>${esc(l.name)}</b>${l.new ? '<span>مادة جديدة بالفرع الثاني</span>' : ''}</div><b class="num">${fmt(l.qty)} <small>${esc(l.unit)}</small></b></${mine ? 'a' : 'div'}>`).join('')}</div>
        ${!t.voided_at && both ? '<button class="btn danger block" id="t-void" style="margin-top:14px">إلغاء النقل</button>' : ''}`;
      $('#t-void') && ($('#t-void').onclick = async () => {
        if (!await confirmBox('تلغي هذا النقل؟', 'إلغاء النقل', true, `المواد ترجع إلى ${t.from_name} وتنقص من ${t.to_name}.`)) return;
        busy($('#t-void'), async () => { await API.voidTransfer(id); toast('انلغى النقل ✓', 'ok'); S.itemsAt = 0; view(id); });
      });
    } catch (e) { failBox(e); }
  }
};
