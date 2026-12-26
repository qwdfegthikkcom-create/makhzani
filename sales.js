/* مخزني — المبيعات: المدير أو الموظف يكتب شكد انباع من كل أكلة، والمكونات تنقص من المخزن */
(function () {
  'use strict';
  /* ---------- الحساب (بدون واجهة، ينفحص بـtests/cost.test.js) ---------- */
  // شكد ينقص من كل مادة. نفس حساب owner_record_sales بالسيرفر، والسيرفر هو اللي ينقص
  function needs(dishes, items) {
    const out = new Map(), bad = new Set();
    for (const { r, qty } of dishes) for (const l of r.lines) {
      if (!l.item_id) continue; // مكتوب باليد، ما إله مادة بالمخزن
      const it = items.find(i => i.id === l.item_id), f = it ? window.MKCost.factor(it, l.unit) : null;
      if (f === null) { bad.add(r.id); continue; }
      out.set(it, (out.get(it) || 0) + l.qty * f * qty / r.portions);
    }
    return { list: [...out].map(([it, q]) => ({ it, q })).sort((a, b) => a.it.name.localeCompare(b.it.name, 'ar')), bad };
  }
  // المجموع والربح من أسطر البيع. السطر الناقص (بدون سعر أو كلفة) ينذكر وما يدخل بالربح
  function sum(lines) {
    const by = new Map(), s = { total: 0, cost: 0, profit: 0, missing: [] };
    for (const l of lines) {
      const t = l.qty * l.sell_price, c = l.cost_iqd === null || !(+l.sell_price > 0) ? null : l.qty * l.cost_iqd;
      const d = by.get(l.name) || { name: l.name, qty: 0, total: 0, profit: 0 };
      d.qty += +l.qty; d.total += t; s.total += t;
      if (c === null) { d.profit = null; if (!s.missing.includes(l.name)) s.missing.push(l.name); } else { s.cost += c; s.profit += t - c; if (d.profit !== null) d.profit += t - c; }
      by.set(l.name, d);
    }
    s.dishes = [...by.values()].sort((a, b) => b.qty - a.qty);
    return s;
  }
  window.MKSale = { needs, sum };

  /* ---------- الصفحات ---------- */
  window.MKSales = function (ctx) {
    const { $, $$, S, API, routes, I, esc, fmt, money, uuid, store, rid, go, shell, sheet, closeSheet, confirmBox, busy, toast, failBox, canWrite, itemCost, loadItems, saveFile, fileName, isoDay, dayText, dateStr, timeStr, rangeBar, bindRange, rangeOf } = ctx;
    const draftKey = () => 'mk-sale-' + rid(), DAY = 864e5, back = n => isoDay(new Date(Date.now() - n * DAY));
    const text = lines => lines.map(l => `${l.name} ×${fmt(l.qty)}`).join('، ');
    const without = s => s.missing.length ? `الربح بدون ${esc(s.missing.join('، '))} (سعرها أو سعر مكوناتها ناقص)` : '';
    const f = { period: 'today' };
    // الأكلة الجاهزة اللي خربت تنسجل مثل البيع بس بدون سعر: مكوناتها تنقص وكلفتها خسارة
    const WASTE = ['خرب', 'احترق', 'رجّعه الزبون', 'زايد من البارحة'];
    const lost = lines => lines.reduce((a, l) => a + (l.cost_iqd === null ? 0 : l.qty * l.cost_iqd), 0);
    const chips = sel => `<div><div class="f" style="margin-bottom:6px;font-weight:600;font-size:14px">شنو صار بيها؟</div><div class="chips" style="flex-wrap:wrap">${WASTE.map(r => `<button type="button" class="chip ${sel === r ? 'on' : ''}" data-r="${r}">${r}</button>`).join('')}</div></div>`;
    const bindChips = d => $$('[data-r]').forEach(b => b.onclick = () => { d.why = b.dataset.r; $$('[data-r]').forEach(x => x.classList.toggle('on', x === b)); });
    // بعد نص الليل وقبل بداية الدوام: البيع مال أمس
    const early = ws => new Date().toTimeString().slice(0, 5) < String(ws).slice(0, 5);
    // قائمة الأكلات ويه عدد الصحون، نفسها للمدير والموظف. locked: اللي يطلع بدل العدد للأكلة اللي وحداتها غلط
    const dishList = (list, qty, locked, w) => `${list.length > 8 ? `<div class="search">${I.search}<input class="input" id="s-q" placeholder="دوّر على أكلة…" autocomplete="off"></div>` : ''}
      <div class="list">${list.map(r => `<div class="row" style="cursor:default" data-dish="${esc(r.name)}"><div class="main"><b>${esc(r.name)}</b>${w ? '' : `<span>${+r.sell_price ? `<span class="num">${money(r.sell_price)}</span>` : 'بدون سعر بيع'}</span>`}</div>
        ${locked(r) || `<div class="step"><button type="button" data-d="-1" data-for="${r.id}" aria-label="نقّص ${esc(r.name)}">−</button><input class="input num" type="number" inputmode="decimal" min="0" step="any" placeholder="0" data-n="${r.id}" value="${esc(qty[r.id] || '')}" aria-label="عدد ${esc(r.name)}"><button type="button" data-d="1" data-for="${r.id}" aria-label="زيّد ${esc(r.name)}">+</button></div>`}</div>`).join('')}</div>`;
    const bindDishes = (d, draw) => {
      $('#s-q') && ($('#s-q').oninput = e => $$('[data-dish]').forEach(r => { r.hidden = !r.dataset.dish.includes(e.target.value.trim()); }));
      $$('[data-n]').forEach(i => i.oninput = () => { d.qty[i.dataset.n] = i.value; draw(); });
      $$('[data-d]').forEach(b => b.onclick = () => { const i = $(`[data-n="${b.dataset.for}"]`); i.value = Math.max(0, (+i.value || 0) + +b.dataset.d) || ''; i.oninput(); });
    };
    const oldNote = t => t ? `<div class="note warn"><b>مسجل لهذا اليوم من قبل:</b> ${esc(t)}. اكتب بس اللي ما انسجل.</div>` : '';
    // جرد بنفس يوم البيع: السيرفر ما يعرف الصحون انباعت قبله لو بعده
    const ask = (at, w) => new Promise(res => sheet(`<h3>${S.mode === 'staff' ? 'صار' : 'سويت'} جرد بهذا اليوم الساعة ${timeStr(at)}</h3><p class="muted" style="margin-top:-4px">هاي الصحون ${w ? 'خربت' : 'انباعت'} قبل الجرد لو بعده؟</p>
      <div class="row2"><button class="btn dark" data-b="1">قبل الجرد</button><button class="btn dark" data-b="0">بعد الجرد</button></div>`, el => $$('[data-b]', el).forEach(b => b.onclick = () => { closeSheet(); res(b.dataset.b === '1'); })));
    // السحب بالإيد بآخر أسبوع: نفس المادة ممكن تنقص مرتين، مرة بالسحب ومرة بالبيع
    const handOut = async () => {
      const hand = {};
      (await API.movements(rid(), { from: new Date(Date.now() - 7 * DAY).toISOString(), type: 'out', limit: 1000 })).forEach(m => { if (!m.sale_id && !m.transfer_id && !m.reversed_by) hand[m.item_id] = (hand[m.item_id] || 0) - m.qty; });
      return hand;
    };
    const twiceNote = (it, q) => `<span class="warn-t">انسحب منها ${fmt(q)} ${esc(it.unit)} بالإيد هذا الأسبوع. إذا كان للمطبخ، طفّيها.</span>`;

    routes.sales = async open => {
      shell('more', '<div class="empty">لحظة…</div>', { back: '#/more', title: 'المبيعات' });
      try {
        const { from, to } = rangeOf(f);
        const [list, one] = await Promise.all([API.sales(rid(), { from: isoDay(new Date(from)), to: to ? isoDay(new Date(new Date(to) - 1)) : null }), open ? API.sales(rid(), { id: open }) : []]);
        const live = list.filter(s => !s.voided_at), s = sum(live.filter(x => !x.waste_reason).flatMap(x => x.lines)), loss = lost(live.filter(x => x.waste_reason).flatMap(x => x.lines));
        $('#main').innerHTML = `<div class="stack">
          ${canWrite() ? `<a class="btn block" href="#/sale">${store.get(draftKey(), null) ? 'كمّل البيع اللي ما سجلته' : '+ سجّل بيع'}</a>` : ''}
          ${rangeBar(f)}
          <div class="hero"><span class="lbl">المبيعات</span><span class="big"><span class="num">${money(s.total)}</span></span>
            <span class="lbl">كلفة المكونات <span class="num">${money(s.cost)}</span> · الربح <span class="num">${money(s.profit)}</span></span>${s.missing.length ? `<span class="lbl">${without(s)}</span>` : ''}${loss > 0 ? `<span class="lbl">وخسارة الأكل الخربان <span class="num">${money(loss)}</span></span>` : ''}</div>
          ${s.dishes.length > 1 ? `<div class="section-h" style="margin:4px 0 0"><h2>الأكثر بيعاً</h2></div><div class="list">${s.dishes.slice(0, 5).map(d => `<div class="row" style="cursor:default"><div class="main"><b>${esc(d.name)}</b><span><span class="num">${money(d.total)}</span></span></div><b class="num">×${fmt(d.qty)}</b></div>`).join('')}</div>` : ''}
          <div class="section-h" style="margin:4px 0 0"><h2>البيع المسجل</h2>${list.length ? '<button class="btn ghost sm" id="sx">تنزيل Excel</button>' : ''}</div>
          <div class="list">${list.map(x => `<button class="row" data-s="${x.id}"><div class="main"><b><span class="day">${dayText(x.sold_on)}</span></b><span>${esc(text(x.lines))}${x.by_staff_id ? ` · سجّله ${esc(x.actor_name)}` : ''}</span></div>
            <div class="end"><b class="num ${x.waste_reason ? 'diff-neg' : ''}" ${x.voided_at ? 'style="text-decoration:line-through;opacity:.6"' : ''}>${x.waste_reason ? money(-lost(x.lines)) : money(x.total_iqd)}</b>${x.voided_at ? '<span class="pill bad">ملغي</span>' : x.waste_reason ? '<span class="pill warn">خربان</span>' : ''}</div></button>`).join('') || '<div class="empty">ماكو بيع مسجل بهاي الفترة</div>'}</div>
          ${canWrite() ? '<a class="btn ghost block" href="#/spoil">أكلة خربت؟ سجّلها</a>' : ''}
          <a class="btn ghost block" href="#/deduct">المواد اللي تنقص ويه البيع</a>
          <p class="small muted" style="margin:0">الربح هنا بعد كلفة المكونات بس، بدون الإيجار والرواتب والغاز.${S.rest.my_role === 'owner' ? ' <a href="#/profit">شوف الربح الصافي</a>' : ''}</p></div>`;
        bindRange(f, () => routes.sales());
        $$('[data-s]').forEach(b => b.onclick = () => detail(list.find(x => x.id === b.dataset.s)));
        $('#sx') && ($('#sx').onclick = () => saveFile(fileName('المبيعات'), window.MKExport.xlsx([
          { name: 'المبيعات', rows: [['يوم البيع', 'الأكلة', 'العدد', 'سعر الصحن (د.ع)', 'المبيعات (د.ع)', 'كلفة المكونات (د.ع)', 'الربح (د.ع)', 'منو سجّله', 'الحالة'],
            ...list.flatMap(x => x.lines.map(l => { const d = sum([l]), cost = l.cost_iqd === null ? null : Math.round(l.qty * l.cost_iqd), w = x.waste_reason; return [window.MKExport.day(x.sold_on), l.name, +l.qty, +l.sell_price, Math.round(d.total), cost, w ? cost === null ? null : -cost : d.missing.length ? null : Math.round(d.profit), x.actor_name, [w && 'خربان: ' + w, x.voided_at && 'ملغي'].filter(Boolean).join('، ')]; }))] },
          { name: 'الأكلات', rows: [['الأكلة', 'العدد', 'المبيعات (د.ع)', 'الربح (د.ع)'], ...s.dishes.map(d => [d.name, d.qty, Math.round(d.total), d.profit === null ? null : Math.round(d.profit)])] }])));
        if (one[0]) detail(one[0]);
      } catch (e) { failBox(e); }
    };

    function detail(x) {
      const w = x.waste_reason, s = sum(x.lines), row = (a, b) => `<div class="row" style="cursor:default"><div class="main"><span>${a}</span></div><b>${b}</b></div>`;
      sheet(`<h3>${w ? 'أكل خربان' : 'بيع'} يوم ${dayText(x.sold_on)}</h3>
        <div class="list" style="margin-bottom:12px">${x.lines.map(l => row(`${esc(l.name)} <span class="num">×${fmt(l.qty)}</span>`, `<span class="num">${w ? l.cost_iqd === null ? '—' : money(l.qty * l.cost_iqd) : money(l.qty * l.sell_price)}</span>`)).join('')}
          ${w ? row('شنو صار', esc(w)) + row('الخسارة', `<span class="num">${money(lost(x.lines))}</span>`) : `${row('كلفة المكونات', `<span class="num">${money(s.cost)}</span>`)}${row('الربح', `<span class="num">${money(s.profit)}</span>`)}`}${row('منو سجّله', `${esc(x.actor_name || '—')} · <span class="num">${dateStr(x.created_at)}</span>`)}</div>
        ${!w && s.missing.length ? `<div class="note warn" style="margin-bottom:12px">${without(s)}</div>` : ''}
        ${x.voided_at ? `<div class="note warn">ملغي، والمكونات رجعت للمخزن. ألغاه ${esc(x.voided_by)}.</div>` : canWrite() ? `<button class="btn danger block" id="sv">${w ? 'إلغاء' : 'إلغاء البيع'} وترجيع المكونات</button>` : ''}`, el => {
        $('#sv', el) && ($('#sv', el).onclick = async () => {
          if (!await confirmBox(w ? 'تلغي تسجيل هذا الأكل الخربان؟' : 'تلغي هذا البيع؟', w ? 'نعم، ألغيه' : 'إلغاء البيع', true, 'المكونات ترجع للمخزن، ويبقى بالقائمة مكتوب عليه ملغي.')) return;
          busy(null, async () => { await API.voidSale(x.id); S.itemsAt = 0; toast(`${w ? 'انلغى' : 'انلغى البيع'} ورجعت المكونات ✓`, 'ok'); location.hash === '#/sales' ? routes.sales() : go('#/sales'); });
        });
      });
    }

    routes.sale = () => form(false);
    routes.spoil = () => form(true);
    // w: أكل خربان بدل بيع. نفس الأكلات والمواد، بس بدون سعر ولا اختيار شنو ينقص
    async function form(w) {
      const here = w ? '#/spoil' : '#/sale', draftKey = () => (w ? 'mk-spoil-' : 'mk-sale-') + rid();
      shell('more', '<div class="empty">لحظة…</div>', { back: w ? '#/move/waste' : '#/sales', title: w ? 'أكل خربان' : 'تسجيل بيع' });
      if (!canWrite()) { $('#main').innerHTML = '<div class="note bad">الاشتراك منتهي، ما تگدر تسجل.</div>'; return; }
      try {
        const [recipes, , hand, counts] = await Promise.all([API.recipes(rid()), loadItems(true), w ? {} : handOut(), API.counts(rid(), 10)]);
        if (location.hash !== here) return; // المستخدم طلع قبل ما تكمل
        if (!recipes.length) { $('#main').innerHTML = '<div class="stack"><div class="card empty">اكتب أكلاتك ومكوناتها أول، وبعدها كل ما تسجل أكلة تنقص مكوناتها من المخزن.</div><a class="btn block" href="#/recipe/new">+ أكلة جديدة</a></div>'; return; }
        const night = early(S.rest.work_start);
        const d = store.get(draftKey(), null) || { client_id: uuid(), day: night ? back(1) : isoDay(), qty: {}, skip: {}, why: WASTE[0] };
        if (d.day < back(60)) d.day = isoDay();
        const bad = needs(recipes.map(r => ({ r, qty: 1 })), S.items).bad;
        const dishes = () => recipes.filter(r => !bad.has(r.id) && +d.qty[r.id] > 0).map(r => ({ r, qty: +d.qty[r.id] }));
        const skipped = it => d.skip[it.id] ?? it.sale_deduct === false;
        // المادة اللي انعدت بعد يوم البيع رصيدها صحيح أصلاً، فالسيرفر ما ينقصها مرة ثانية
        const dayOf = c => isoDay(new Date(c.created_at)), has = (c, it) => c.lines.some(l => l.item_id === it.id);
        const counted = it => counts.some(c => dayOf(c) > d.day && has(c, it));
        const keep = () => { if (dishes().length) store.set(draftKey(), d); else store.del(draftKey()); };

        $('#main').innerHTML = `<form class="stack" id="sf" novalidate>
          <label class="f"><span>${w ? 'بيا يوم' : 'يوم البيع'} <small id="s-early"></small></span><input class="input" type="date" id="s-day" value="${d.day}" min="${back(60)}" max="${isoDay()}"></label>
          <div id="s-old"></div>
          ${dishList(recipes, d.qty, r => bad.has(r.id) ? `<a class="btn ghost sm" href="#/recipe/${r.id}">صلّح وحداتها أول</a>` : '', w)}
          ${w ? chips(d.why) : ''}
          <div id="s-out"></div><div id="s-e"></div>
          <button class="btn block" id="s-go">${w ? 'سجّل الأكل الخربان' : 'سجّل البيع'}</button></form>`;
        if (w) bindChips(d);

        const draw = () => {
          keep(); $('#s-early').textContent = night && d.day === back(1) ? '(أمس، لأن دوام اليوم بعده ما بدا)' : '';
          const ds = dishes(), { list } = needs(ds, S.items);
          const s = sum(ds.map(({ r, qty }) => { const c = window.MKCost.calc(r, S.items, itemCost); return { name: r.name, qty, sell_price: r.sell_price, cost_iqd: c.missing.length ? null : c.per }; }));
          $('#s-go').disabled = !ds.length;
          if (w) {
            const take = list.filter(x => !skipped(x.it) && !counted(x.it));
            const cost = sum(ds.map(({ r, qty }) => { const c = window.MKCost.calc(r, S.items, itemCost); return { name: r.name, qty, sell_price: 1, cost_iqd: c.missing.length ? null : c.per }; }));
            $('#s-out').innerHTML = !ds.length ? '' : `<div class="stack"><div class="card banner"><span>الخسارة عليك</span><b class="num diff-neg">${money(cost.cost)}</b></div>
              ${cost.missing.length ? `<div class="small muted">بدون ${esc(cost.missing.join('، '))} (سعر مكوناتها ناقص)</div>` : ''}
              ${take.length ? `<p class="small muted" style="margin:0">ينقص من المخزن: ${take.map(({ it, q }) => `${esc(it.name)} <span class="num">${fmt(q)}</span> ${esc(it.unit)}`).join('، ')}</p>` : ''}</div>`;
            return;
          }
          $('#s-out').innerHTML = !ds.length ? '' : `<div class="stack"><div class="card banner"><span>المبيعات <b class="num">${money(s.total)}</b></span><span>الربح <b class="num ${s.profit < 0 ? 'diff-neg' : ''}">${money(s.profit)}</b></span></div>
            ${s.missing.length ? `<div class="small muted">${without(s)}</div>` : ''}
            <div class="section-h" style="margin:4px 0 0"><h2>ينقص من المخزن</h2></div>
            <p class="small muted" style="margin:0">المادة اللي يسحبها الموظف بالتطبيق للمطبخ طفّيها، حتى ما تنقص مرتين. ونتذكر اختيارك للمرة الجاية.</p>
            <div class="list">${list.map(({ it, q }) => {
              const off = skipped(it), done = !off && counted(it), left = it.stock - q, few = !done && left < -0.0005, u = esc(it.unit), n = x => `<span class="num">${fmt(x)}</span>`;
              const take = `تنقص ${n(q)} ${u}${it.pack_qty && q % 1 ? ` (${n(q * it.pack_qty)} ${esc(it.pack_unit)})` : ''}`;
              const twice = !off && !done && it.sale_deduct === null && !(it.id in d.skip) && hand[it.id] > 0;
              return `<label class="row switch"><div class="main"><b>${esc(it.label)}</b>
                <span class="${!off && few ? 'bad-t' : ''}">${off ? 'ما تنقص ويه البيع' : done ? 'انعدّت بالجرد بعد هذا اليوم، فما تنقص مرة ثانية' : few ? `${take}، والموجود ${n(Math.max(it.stock, 0))} بس` : `${take}، ويبقى ${n(left)}`}</span>
                ${twice ? twiceNote(it, hand[it.id]) : ''}</div>
                <input type="checkbox" data-k="${it.id}" ${off ? '' : 'checked'} aria-label="${esc(it.name)} تنقص ويه البيع"></label>`;
            }).join('')}</div></div>`;
          $$('[data-k]').forEach(c => c.onchange = () => { d.skip[c.dataset.k] = !c.checked; draw(); $(`[data-k="${c.dataset.k}"]`).focus(); });
        };
        // إذا انسجل بيع لنفس اليوم من قبل، ينعرض حتى ما ينكتب مرتين
        const old = async () => {
          const day = d.day, list = (await API.sales(rid(), { from: day, to: day }).catch(() => [])).filter(x => !x.voided_at && !!x.waste_reason === w);
          if ($('#s-old') && day === d.day) $('#s-old').innerHTML = oldNote(list.map(x => text(x.lines)).join('، '));
        };
        $('#s-day').onchange = e => { d.day = e.target.value || isoDay(); e.target.value = d.day; draw(); old(); };
        bindDishes(d, draw);
        $('#sf').onsubmit = async e => {
          e.preventDefault();
          const ds = dishes(), err = m => { $('#s-e').innerHTML = `<div class="err">${esc(m)}</div>`; };
          if (!ds.length) return err('اكتب عدد الصحون لأكلة وحدة على الأقل');
          if (Object.values(d.qty).some(v => +v < 0)) return err('العدد ما يصير بالسالب');
          if (d.day > isoDay() || d.day < back(60)) return err('تاريخ البيع غير صحيح');
          const list = needs(ds, S.items).list, v = { client_id: d.client_id, day: d.day, lines: ds.map(({ r, qty }) => ({ recipe_id: r.id, qty })), skip: w ? null : list.filter(x => skipped(x.it)).map(x => x.it.id), waste: w ? d.why || WASTE[0] : null };
          const same = counts.find(c => dayOf(c) === d.day && list.some(x => has(c, x.it)));
          if (same) v.counted = await ask(same.created_at, w);
          busy($('#s-go'), async () => {
            // النت انقطع بالمحاولة السابقة وتغير المكتوب بعدها: ممكن الأول انسجل فعلاً
            const now = JSON.stringify(v);
            if (d.sent && d.sent !== now && (await API.sales(rid(), { clientId: d.client_id })).length) {
              store.del(draftKey()); go('#/sales');
              return toast((w ? 'المحاولة الأولى انسجلت' : 'البيع الأول انسجل') + ' قبل ما ينقطع النت. إذا بيه غلط ألغيه وسجله من جديد', 'danger');
            }
            d.sent = now; keep();
            await API.recordSale(rid(), v);
            store.del(draftKey()); S.itemsAt = 0;
            Object.assign(f, d.day === isoDay() ? { period: 'today' } : { period: 'custom', a: d.day, b: d.day }); // القائمة تفتح على يوم البيع
            if (w) { toast('انسجل الأكل الخربان ✓ ونقصت مكوناته', 'ok'); return go('#/sales'); }
            toast('انسجل البيع ✓' + (list.some(x => !skipped(x.it) && !counted(x.it) && !(v.counted && has(same, x.it))) ? ' ونقصت المكونات من المخزن' : ''), 'ok'); go('#/sales');
          });
        };
        draw(); old();
      } catch (e) { failBox(e); }
    }

    // اختيار المدير ينطبق على بيعه وبيع الموظف. الموظف ما يشوف المخزن بصفحة البيع، فلازم يتحدد من هنا
    routes.deduct = async () => {
      shell('more', '<div class="empty">لحظة…</div>', { back: '#/sales', title: 'المواد اللي تنقص ويه البيع' });
      try {
        const [recipes, , hand] = await Promise.all([API.recipes(rid()), loadItems(true), handOut()]);
        if (location.hash !== '#/deduct') return;
        const used = new Set(recipes.flatMap(r => r.lines.map(l => l.item_id).filter(Boolean))), list = S.items.filter(i => used.has(i.id)).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
        const draw = () => {
          $('#main').innerHTML = !list.length ? '<div class="stack"><div class="card empty">اكتب أكلاتك ومكوناتها أول، وبعدها حدد شنو ينقص ويه البيع.</div><a class="btn block" href="#/recipe/new">+ أكلة جديدة</a></div>'
            : `<div class="stack"><div class="note">كل ما ينسجل بيع، منك أو من الموظف، تنقص هاي المواد من المخزن. المادة اللي يسحبها الموظف بالتطبيق للمطبخ <b>طفّيها</b>، حتى ما تنقص مرتين.</div>
              <div class="list">${list.map(it => { const on = it.sale_deduct !== false; return `<label class="row switch"><div class="main"><b>${esc(it.label)}</b><span>${on ? 'تنقص ويه البيع' : 'تنقص بس لما تنسحب بالإيد'}</span>${it.sale_deduct === null && hand[it.id] > 0 ? twiceNote(it, hand[it.id]) : ''}</div>
                <input type="checkbox" data-k="${it.id}" ${on ? 'checked' : ''} ${canWrite() ? '' : 'disabled'} aria-label="${esc(it.name)} تنقص ويه البيع"></label>`; }).join('')}</div>
              <p class="small muted" style="margin:0">ينحفظ لحاله، ويمشي على البيع الجديد بس.</p></div>`;
          $$('[data-k]').forEach(c => c.onchange = async () => {
            const it = list.find(i => i.id === c.dataset.k), on = c.checked;
            await busy(null, async () => { await API.setDeduct(rid(), it.id, on); it.sale_deduct = on; S.itemsAt = 0; });
            if (location.hash === '#/deduct') { draw(); $(`[data-k="${it.id}"]`).focus(); }
          });
        };
        draw();
      } catch (e) { failBox(e); }
    };

    /* ---------- بيع الموظف برمزه: بدون كلفة ولا ربح ---------- */
    const KEY = 'mk-staff-sales';
    const staffInfo = () => { const x = store.get(KEY, null); return S.staff && x?.dishes && x.sid === S.staff.sid ? { asks: [], my_counts: [], ...x } : null; };
    const staffLoad = async () => { const { sid, token } = S.staff, x = await API.staffSales(token); if (S.staff?.sid === sid) store.set(KEY, { ...x, sid }); };
    // waiting: البيع المحفوظ بهذا الموبايل وبعده ما انرسل. send: ترسله أو تحفظه إذا ماكو نت
    async function staffPage(waiting, send, w, undo) {
      try { await staffLoad(); } catch (e) { if (e.expired) return window.UI.onExpired(); if (!staffInfo()) { $('#main').innerHTML = `<div class="err">${esc(e.message)}</div>`; return; } }
      if (location.hash !== (w ? '#/s/waste' : '#/s/sale')) return;
      const x = staffInfo(), key = (w ? 'mk-swaste-' : 'mk-ssale-') + S.staff.sid, msg = t => { $('#main').innerHTML = `<div class="card empty">${t}</div>`; };
      if (!x || (!w && !x.can)) return msg('تسجيل البيع مو مفتوح إلك. راجع المدير.');
      if (!x.dishes.length) return msg('المدير بعده ما كاتب أكلات. بلّغه يكتبها بصفحة الوصفات.');
      const night = early(x.work_start), days = night ? [[back(1), 'دوام هاي الليلة'], [back(2), 'الدوام اللي قبله']] : [[isoDay(), 'اليوم'], [back(1), 'أمس']];
      const d = store.get(key, null) || { client_id: uuid(), day: days[0][0], qty: {}, why: WASTE[0] };
      if (!days.some(y => y[0] === d.day)) d.day = days[0][0];
      const dishes = () => x.dishes.filter(r => !r.bad && +d.qty[r.id] > 0).map(r => ({ r, qty: +d.qty[r.id] }));
      const total = () => dishes().reduce((a, { r, qty }) => a + r.sell_price * qty, 0), row = (a, b, c) => `<div class="row" style="cursor:default"><div class="main"><b><span class="day">${dayText(a)}</span></b><span>${esc(b)}</span></div><div class="end">${c}</div></div>`;
      const x1 = id => `<button type="button" class="btn ghost sm" data-ux="${id}">الغيه</button>`;
      const mine = [...waiting().map(m => row(m.day, m.name + ' · بانتظار النت', x1(m.client_id))), ...x.mine.filter(m => !!m.waste === w).map(m => row(m.day, m.text, `${w ? `<b>${esc(m.waste)}</b>` : `<b class="num" ${m.voided ? 'style="text-decoration:line-through;opacity:.6"' : ''}>${money(m.total)}</b>`}${m.voided ? '<span class="pill bad">ملغي</span>' : m.undo ? x1(m.id) : ''}`))];
      $('#main').innerHTML = `<form class="stack" id="sf" novalidate>
        <div><div class="seg">${days.map(([k, t]) => `<button type="button" data-day="${k}">${t}</button>`).join('')}</div><p class="small muted center" style="margin:6px 0 0">${w ? 'أكل خربان' : 'بيع'} يوم <span class="day" id="s-day"></span></p></div>
        <div id="s-old"></div>
        ${dishList(x.dishes, d.qty, r => r.bad ? '<span class="small muted">بلّغ المدير يصلح وصفتها</span>' : '', w)}
        ${w ? chips(d.why) : ''}
        <div id="s-out"></div><div id="s-e"></div>
        <button class="btn block" id="s-go">${w ? 'سجّل الأكل الخربان' : 'سجّل البيع'}</button>
        <p class="small muted center" style="margin:0">إذا سجلت غلط، تگدر تلغيه من جوه خلال 10 دقايق. وبعدها بلّغ المدير.</p>
        ${mine.length ? `<div class="section-h" style="margin:4px 0 0"><h2>${w ? 'آخر أكل خربان سجلته' : 'آخر بيع سجلته'}</h2></div><div class="list">${mine.join('')}</div>` : ''}</form>`;
      const draw = () => {
        const ds = dishes();
        if (ds.length) store.set(key, d); else store.del(key);
        $$('[data-day]').forEach(b => { b.classList.toggle('on', b.dataset.day === d.day); b.setAttribute('aria-pressed', b.dataset.day === d.day); });
        $('#s-day').textContent = dayText(d.day);
        $('#s-old').innerHTML = w ? '' : oldNote([text(x.recorded.filter(y => y.day === d.day)), ...waiting().filter(m => m.day === d.day).map(m => m.name)].filter(Boolean).join('، '));
        $('#s-go').disabled = !ds.length;
        $('#s-out').innerHTML = ds.length && !w ? `<div class="card banner"><span>المجموع</span><b class="num">${money(total())}</b></div>` : '';
      };
      bindDishes(d, draw);
      if (w) bindChips(d);
      $$('[data-day]').forEach(b => b.onclick = () => { d.day = b.dataset.day; draw(); });
      $('#sf').onsubmit = async e => {
        e.preventDefault();
        const ds = dishes(), err = m => { $('#s-e').innerHTML = m ? `<div class="err">${esc(m)}</div>` : ''; };
        if (!ds.length) return err('اكتب عدد الصحون لأكلة وحدة على الأقل');
        if (Object.values(d.qty).some(v => +v < 0)) return err('العدد ما يصير بالسالب');
        err('');
        const name = text(ds.map(({ r, qty }) => ({ name: r.name, qty })));
        if (!await confirmBox(w ? 'تسجل هذا الأكل خربان؟' : `تسجل بيع${total() ? ' بـ ' + money(total()) : ''}؟`, 'سجّل', false, `${name}. يوم ${dayText(d.day)}`)) return;
        const c = x.counts.find(y => isoDay(new Date(y.at)) === d.day && ds.some(({ r }) => y.dishes.includes(r.id)));
        const m = { client_id: d.client_id, type: 'sale', day: d.day, lines: ds.map(({ r, qty }) => ({ recipe_id: r.id, qty })), counted: c ? await ask(c.at, w) : false, waste: w ? d.why || WASTE[0] : null, at: Date.now(), name, sid: S.staff.sid, who: S.staff.name };
        busy($('#s-go'), async () => {
          const r = await send(m);
          store.del(key);
          toast(r === 'sent' ? (w ? 'انسجل الأكل الخربان ✓' : 'انسجل البيع ✓') : r === 'busy' ? 'السيرفر مشغول — انحفظ وراح ينرسل تلقائياً' : 'ماكو إنترنت — انحفظ وراح ينرسل أول ما يرجع النت', r === 'sent' ? 'ok' : '');
          go('#/s');
        });
      };
      const again = () => { if (location.hash === (w ? '#/s/waste' : '#/s/sale')) staffPage(waiting, send, w, undo); }, what = w ? 'هذا الأكل الخربان' : 'هذا البيع';
      $$('[data-ux]').forEach(b => b.onclick = () => undo(b.dataset.ux, what, { then: again }));
      draw();
    }
    return { staffInfo, staffLoad, staffPage };
  };
})();
