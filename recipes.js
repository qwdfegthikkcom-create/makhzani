/* مخزني — الوصفات وكلفة الأكلة */
(function () {
  'use strict';
  /* ---------- الحساب (بدون واجهة، ينفحص بـtests/cost.test.js) ---------- */
  // عائلة الوحدة وحجمها، حتى 200 غرام تنحسب من سعر الكيلو
  const KIND = {};
  [['g', 1000, 'كيلو كغم كغ كيلوغرام kg'], ['g', 1, 'غرام غم غ جرام g'], ['ml', 1000, 'لتر ليتر l'], ['ml', 1, 'مل ملي مليلتر ml']]
    .forEach(([f, n, names]) => names.split(' ').forEach(u => { KIND[u] = [f, n]; }));
  const SMALL = { g: 'غرام', ml: 'مل' }, PIECE = ['قطعة', 'حبة', 'شريحة'];
  const norm = u => String(u || '').trim().toLowerCase(), kind = u => KIND[norm(u)];
  const ratio = (a, b) => {
    if (norm(a) === norm(b)) return 1;
    const x = kind(a), y = kind(b);
    return x && y && x[0] === y[0] ? x[1] / y[1] : null;
  };
  // الواحد من unit شكد يساوي من وحدة المادة. null يعني ما بيناتهم علاقة
  function factor(it, unit) {
    const r = ratio(unit, it.unit);
    if (r !== null || !(+it.pack_qty > 0)) return r;
    const p = ratio(unit, it.pack_unit);
    return p === null ? null : p / +it.pack_qty;
  }
  // الوحدات اللي تنفع لهاي المادة، من الأكبر للأصغر
  function unitsOf(it) {
    const out = [];
    const add = u => { if (!out.some(x => ratio(x, u) === 1)) out.push(u); };
    for (const u of [it.unit, it.pack_unit]) if (u) { add(u); if (kind(u)?.[1] > 1) add(SMALL[kind(u)[0]]); }
    return out;
  }
  // نفس الاسم حتى لو اختلفت الهمزة أو التاء المربوطة أو الفراغات
  const fold = t => String(t || '').trim().replace(/\s+/g, ' ').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase();
  const byName = (items, name) => { const t = String(name || '').trim(), k = fold(t); return k ? items.find(i => i.label === t) || items.find(i => i.name === t) || items.find(i => fold(i.name) === k) : undefined; };
  // السطر يا مادة من المخزن (item_id) يا مكون مكتوب باليد (name وسعره cost اختياري). unpriced: المكتوب باليد بدون سعر
  function calc(r, items, price) {
    const c = { lines: [], total: 0, missing: [], unpriced: [] };
    for (const l of r.lines) {
      if (!l.item_id && l.name) {
        const v = l.cost === '' || l.cost == null ? null : +l.cost;
        c.lines.push(v); c.total += v || 0;
        if (v === null) c.unpriced.push(l.name);
        continue;
      }
      const it = items.find(i => i.id === l.item_id), f = it ? factor(it, l.unit) : null, p = it ? price(it) : 0;
      const v = f === null ? null : (+l.qty || 0) * f * p;
      c.lines.push(v); c.total += v || 0;
      if (it && f === null) c.missing.push('وحدة ' + it.name); else if (it && !(p > 0)) c.missing.push('سعر ' + it.name);
    }
    c.per = c.total / (+r.portions > 0 ? +r.portions : 1);
    c.sell = +r.sell_price || 0;
    c.profit = c.sell ? c.sell - c.per : null;
    c.pct = c.sell ? Math.round(c.profit / c.sell * 100) : null;
    c.suggest = Math.ceil(c.per * 3 / 250) * 250; // المكونات ثلث السعر، مدوّر لربع ألف
    return c;
  }
  window.MKCost = { factor, unitsOf, calc, byName };

  /* ---------- تحضير المطبخ: ينكتب وزن المادة الأساسية، والمكونات تنحسب بنفس النسبة وتنقص من المخزن ---------- */
  // api.plan(وزن) يرجع المعاينة من السيرفر بدون ما يكتب، api.commit(وزن، رقم المحاولة) يسجل التحضير
  window.MKPrep = function (ctx) {
    const { esc, fmt, sheet, closeSheet, toast, uuid } = ctx;
    function box(el, api) {
      const q = s => el.querySelector(s), cid = uuid(); // نفس المحاولة برقم واحد: لو النت قطع وضغط مرة ثانية ما ينخصم مرتين
      let timer = 0, seq = 0, plan = null, saving = false;
      const show = html => { q('#pb-plan').innerHTML = html; };
      const err = e => { plan = null; q('#pb-go').disabled = true; show(`<div class="note bad">${esc(e.message)}</div>`); };
      const paint = p => {
        plan = p.lines.length ? p : null;
        q('#pb-go').disabled = !plan || saving;
        show(!plan ? '' : `<div class="card banner"><span>يطلع تقريبا</span><b class="num">${fmt(p.est)} صحن</b></div>
          <div class="list">${p.lines.map(l => `<div class="row" style="cursor:default"><div class="main"><b>${esc(l.name)}</b></div><div class="end"><b class="num">${fmt(l.qty)} ${esc(l.unit)}</b></div></div>`).join('')}</div>
          <p class="small muted" style="margin:0">هاي الكميات راح تنقص من المخزن</p>`);
      };
      const run = async () => {
        const v = +q('#pb-q').value, my = ++seq;
        if (!(v > 0)) { plan = null; q('#pb-go').disabled = true; show(''); return; }
        try { const p = await api.plan(v); if (my === seq) paint(p); } catch (e) { if (my === seq) err(e); }
      };
      q('#pb-q').oninput = () => { clearTimeout(timer); timer = setTimeout(run, 300); };
      api.plan(null).then(p => {
        q('#pb-lbl').textContent = `كم استعملت من ${p.base.name}؟ (${p.base.unit})`;
        q('#pb-hint').textContent = `الوصفة فيها ${fmt(p.base.qty)} ${p.base.unit} من ${p.base.name}. اكتب الوزن اللي وزنته الحين، والمكونات الثانية تتعدل بنفس النسبة.`;
        q('#pb-q').disabled = false;
      }).catch(err);
      q('#pb-go').onclick = async () => {
        const v = +q('#pb-q').value;
        if (!plan || !(v > 0) || saving) return;
        saving = true; q('#pb-go').disabled = true; q('#pb-e').innerHTML = '';
        try {
          const r = await api.commit(v, cid);
          closeSheet();
          toast(r.request ? 'طلبك وصل للمدير. ما ينقص من المخزن إلا بعد ما يوافق' : r.duplicate ? 'هذا التحضير انسجل قبل' : 'تم التحضير، المكونات نقصت من المخزن');
        } catch (e) { saving = false; q('#pb-go').disabled = false; q('#pb-e').innerHTML = `<div class="note bad">${esc(e.message)}</div>`; }
      };
    }
    return {
      open(title, api) {
        sheet(`<h3>تحضير ${esc(title)}</h3><p class="muted" style="margin-top:-4px" id="pb-hint">لحظة…</p>
          <label class="f"><span id="pb-lbl">كم استعملت؟</span><input class="input num" id="pb-q" type="number" inputmode="decimal" min="0" step="any" placeholder="0" disabled></label>
          <div id="pb-plan"></div><div id="pb-e"></div>
          <button class="btn block" id="pb-go" disabled>سجّل التحضير</button>`, el => box(el, api));
      },
    };
  };

  /* ---------- الصفحات ---------- */
  window.MKRecipes = function (ctx) {
    const { on, $, $$, S, API, routes, I, esc, fmt, money, uuid, store, rid, go, shell, sheet, closeSheet, confirmBox, busy, toast, failBox, canWrite, itemCost, loadItems, itemForm, saveFile, fileName, UNITS } = ctx;
    const costOf = r => calc(r, S.items, itemCost);
    const MKP = window.MKPrep({ esc, fmt, sheet, closeSheet, toast, uuid });
    const state = c => c.missing.length ? ['warn', 'ناقصة'] : c.unpriced.length ? ['', 'بدون كلفة'] : !c.sell ? ['', 'بدون سعر بيع'] : c.profit < 0 ? ['bad', 'خسارة'] : [c.pct < 50 ? 'warn' : 'ok', `ربح ${c.pct}%`];
    // اللي يحتاج انتباه يطلع أول: الخسارة، بعدها الناقصة، بعدها الأقل ربح
    const rank = c => c.missing.length ? -2 : c.unpriced.length || !c.sell ? -1 : c.profit < 0 ? -3 : c.pct;
    let q = '', edit = null; // edit: الأكلة المفتوحة، حتى ما تضيع الكتابة إذا انفتح نموذج مادة بالنص
    const draftKey = () => 'mk-rcp-' + rid();
    const count = n => n === 1 ? 'مكون واحد' : n === 2 ? 'مكونين' : `${n} ${n < 11 ? 'مكونات' : 'مكون'}`;

    routes.recipes = async () => {
      edit = null;
      shell('more', '<div class="empty">لحظة…</div>', { back: '#/more', title: 'الوصفات وكلفة الأكل' });
      try {
        const [list] = await Promise.all([API.recipes(rid()), loadItems(true)]);
        list.forEach(r => r.lines.forEach(l => { l.cost = l.cost_iqd; }));
        const all = list.map(r => ({ r, c: costOf(r) })).sort((a, b) => rank(a.c) - rank(b.c));
        const rows = () => all.filter(({ r }) => r.name.includes(q.trim())).map(({ r, c }) => {
          const [k, t] = state(c);
          return `<a class="row" href="#/recipe/${r.id}"><div class="main"><b>${esc(r.name)}</b><span>${c.missing.length ? 'ناقص ' + esc(c.missing.join('، ')) : `${c.unpriced.length ? count(r.lines.length) : `تكلف <span class="num">${money(c.per)}</span>`}${c.sell ? ` · تنباع <span class="num">${money(c.sell)}</span>` : ''}`}</span></div>
            <div class="end">${c.sell && !c.missing.length && !c.unpriced.length ? `<b class="num ${c.profit < 0 ? 'diff-neg' : ''}">${money(c.profit)}</b>` : ''}<span class="pill ${k}">${t}</span></div></a>`;
        }).join('') || '<div class="empty">ماكو نتائج</div>';
        const add = canWrite() ? `<a class="btn block" href="#/recipe/new">${store.get(draftKey(), null) ? 'كمّل الأكلة اللي ما حفظتها' : '+ أكلة جديدة'}</a>` : '';
        $('#main').innerHTML = !all.length
          ? `<div class="stack"><div class="card empty">اكتب أكلتك ومكوناتها بإيدك، والتطبيق يحسبلك شكد تكلفك وشكد تربح منها.</div>${add}</div>`
          : `<div class="stack">${add && on('sales') ? `<div class="row2">${add}<a class="btn ghost" href="#/sale">سجّل بيع</a></div>` : add}
            ${all.length > 8 ? `<div class="search">${I.search}<input class="input" id="rq" placeholder="دوّر على أكلة…" value="${esc(q)}" autocomplete="off"></div>` : ''}
            <div class="list" id="rl">${rows()}</div>
            <button class="btn ghost block" id="rx">تنزيل Excel</button>
            <p class="small muted" style="margin:0">الربح هنا بعد كلفة المكونات بس، بدون الإيجار والرواتب والغاز. إذا تغير سعر مادة، الكلفة تتحدث لحالها.</p></div>`;
        if ($('#rq')) $('#rq').oninput = e => { q = e.target.value; $('#rl').innerHTML = rows(); }; else q = '';
        $('#rx') && ($('#rx').onclick = () => saveFile(fileName('كلفة الأكل'), window.MKExport.xlsx([
          { name: 'الأكلات', rows: [['الأكلة', 'كلفة الصحن (د.ع)', 'سعر البيع (د.ع)', 'الربح (د.ع)', 'نسبة الربح %', 'ملاحظة', 'طريقة التحضير'],
            ...all.map(({ r, c }) => { const no = c.unpriced.length > 0; return [r.name, no ? null : Math.round(c.per), c.sell || null, c.sell && !no ? Math.round(c.profit) : null, no ? null : c.pct, c.missing.length || no ? 'ناقص ' + [...c.missing, ...c.unpriced.map(n => 'سعر ' + n)].join('، ') : null, r.note]; })] },
          { name: 'المكونات', rows: [['الأكلة', 'تكفي كم صحن', 'المكون', 'الكمية', 'الوحدة', 'الكلفة (د.ع)'],
            ...all.flatMap(({ r, c }) => r.lines.map((l, i) => [r.name, +r.portions, l.name || S.items.find(x => x.id === l.item_id)?.name, l.qty === null ? null : +l.qty, l.unit, c.lines[i] === null ? null : Math.round(c.lines[i])]))] }])));
      } catch (e) { failBox(e); }
    };

    routes.recipe = async id => {
      const isNew = id === 'new', ro = !canWrite();
      shell('more', '<div class="empty">لحظة…</div>', { back: '#/recipes', title: isNew ? 'أكلة جديدة' : 'كلفة الأكلة' });
      if (isNew && ro) { $('#main').innerHTML = '<div class="note bad">الاشتراك منتهي، ما تگدر تضيف أكلات.</div>'; return; }
      try {
        if (edit?.id !== id || edit.rid !== rid()) edit = { id, rid: rid() };
        const mine = edit;
        const [got] = await Promise.all([isNew || mine.d ? null : API.recipes(rid(), id), loadItems(true)]);
        if (location.hash !== '#/recipe/' + id) return; // المستخدم طلع قبل ما تكمل
        if (got && !got.length) { $('#main').innerHTML = '<div class="empty">الأكلة غير موجودة</div>'; return; }
        const saved = isNew && store.get(draftKey(), null);
        const d = mine.d = mine.d || (isNew ? { id: uuid(), name: '', sell_price: '', portions: 1, note: '', ...saved, lines: (saved?.lines || []).map(l => ({ name: '', cost: '', ...l })) }
          : { id, name: got[0].name, sell_price: +got[0].sell_price || '', portions: +got[0].portions, note: got[0].note || '',
            lines: got[0].lines.map(l => ({ item_id: l.item_id || '', name: l.name || '', qty: l.qty === null ? '' : +l.qty, unit: l.unit || '', cost: l.cost_iqd === null ? '' : +l.cost_iqd })) });
        const items = S.items.filter(i => !i.archived || d.lines.some(l => l.item_id === i.id));
        const itemOf = l => items.find(i => i.id === l.item_id);
        d.lines = d.lines.filter(l => !l.item_id || itemOf(l));
        // الاسم ينكتب باليد. إذا نفسه مادة بالمخزن السطر ينربط بيها، فتنحسب كلفته من سعرها وتنقص ويه البيع
        const link = (l, it) => { l.item_id = it.id; l.name = ''; l.cost = ''; if (!l.unit || factor(it, l.unit) === null) l.unit = unitsOf(it).pop(); };
        const unlink = (l, name) => { l.item_id = ''; l.name = name; };
        const blank = () => { const l = { item_id: '', name: '', qty: '', unit: '', cost: '' }; d.lines.push(l); return l; };
        // المادة اللي انضافت هسه من "ضيفه لمخزنك" تنربط بسطرها
        const back = mine.adding && items.find(i => !mine.adding.ids.includes(i.id));
        if (back && d.lines[mine.adding.at]) link(d.lines[mine.adding.at], back);
        mine.adding = null;
        if (!d.lines.length) blank();

        const totals = () => {
          if (isNew) store.set(draftKey(), d);
          const c = costOf(d);
          c.lines.forEach((v, i) => { const e = $(`[data-lc="${i}"]`); if (e) e.textContent = v === null ? '—' : money(v); });
          const need = c.unpriced.length ? 'اكتب سعر ' + esc(c.unpriced.slice(0, 3).join('، ')) + (c.unpriced.length > 3 ? ' وغيرها' : '') + ' حتى يطلع الربح' : '';
          const gain = need || (!c.sell ? 'اكتب سعر البيع حتى يطلع الربح' : c.profit < 0 ? `تخسر <span class="num">${money(-c.profit)}</span> بكل صحن` : `تربح <span class="num">${money(c.profit)}</span> (${c.pct}%)`);
          $('#r-top').innerHTML = `<span class="lbl">الصحن الواحد يكلفك</span><span class="big"><span class="num">${money(c.per)}</span></span><span class="lbl">${c.missing.length ? 'الحساب ناقص: ' + esc(c.missing.join('، ')) : gain}</span>
            ${c.per > 0 && !c.missing.length && !need ? `<span class="lbl">سعر مقترح <span class="num">${money(c.suggest)}</span> (المكونات ثلث السعر)</span>` : ''}`;
          $('#r-end').innerHTML = `<span>يكلفك <b class="num">${money(c.per)}</b></span><span class="${c.profit < 0 && !need ? 'diff-neg' : ''}">${gain}</span>`;
        };
        const hint = (l, it, i) => {
          if (ro) return '';
          if (!it) {
            const same = byName(items, l.name);
            return !l.name ? '' : same ? `<button type="button" class="btn ghost sm" data-link="${i}">${esc(same.name)} موجود بمخزنك. اربطه حتى ينقص ويه البيع</button>`
              : `<button type="button" class="linkish small" data-new="${i}">مو بمخزنك، فما ينقص ويه البيع. <b>ضيفه للمخزن</b></button>`;
          }
          const bad = factor(it, l.unit) === null ? `<div class="note bad">"${esc(l.unit)}" ما تنحسب من سعر ال${esc(it.unit)}. اختار وحدة ثانية.</div>` : '';
          const pack = kind(it.unit) || PIECE.includes(norm(it.unit)) ? '' : `<button type="button" class="btn ghost sm" data-pack="${i}">${it.pack_qty ? `1 ${esc(it.unit)} = ${fmt(it.pack_qty)} ${esc(it.pack_unit)} · تعديل` : `كم قطعة أو غرام بال${esc(it.unit)}؟`}</button>`;
          return bad + (itemCost(it) > 0 ? '' : `<button type="button" class="btn ghost sm" data-price="${i}">سعر ${esc(it.name)} مو مكتوب. اكتبه</button>`) + pack;
        };
        const unitCell = (l, it, i) => {
          if (!it) return `<input class="input" data-unit="${i}" list="r-us" maxlength="15" placeholder="الوحدة" autocomplete="off" enterkeyhint="next" value="${esc(MKI18N.val(l.unit))}" aria-label="الوحدة">`;
          const units = unitsOf(it); if (!units.includes(l.unit)) units.push(l.unit);
          return `<select class="input" data-unit="${i}" aria-label="وحدة ${esc(it.name)}">${units.map(u => `<option value="${esc(u)}" ${u === l.unit ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select>`;
        };
        const costCell = (l, it, i) => it ? `<b class="num" data-lc="${i}"></b>` : `<input class="input num" data-cost="${i}" type="number" inputmode="numeric" min="0" step="any" placeholder="سعرها" enterkeyhint="next" value="${esc(l.cost)}" aria-label="سعر الكمية بالدينار">`;
        const line = (l, i) => {
          const it = itemOf(l);
          return `<div class="card stack inv-line" data-ln="${i}">
            <div class="rc-item"><input class="input" data-name="${i}" list="r-ns" maxlength="60" placeholder="اسم المكون" autocomplete="off" enterkeyhint="next" value="${esc(it ? it.label : l.name)}" aria-label="اسم المكون">
              ${ro ? '' : `<button type="button" class="icon-btn" data-del="${i}" aria-label="حذف المكون">${I.trash}</button>`}</div>
            <div class="rc-qty"><input class="input num" type="number" inputmode="decimal" min="0" step="any" placeholder="الكمية" enterkeyhint="next" data-qty="${i}" value="${esc(l.qty)}" aria-label="الكمية">
              <span data-uc="${i}">${unitCell(l, it, i)}</span><span class="cost" data-cc="${i}">${costCell(l, it, i)}</span></div><div class="stack" data-hc="${i}">${hint(l, it, i)}</div></div>`;
        };
        // يبدل خانات السطر اللي تعتمد على نوعه بس، حتى ما تنزل لوحة الكتابة والمستخدم يكتب
        const cells = i => {
          const l = d.lines[i], it = itemOf(l);
          $(`[data-uc="${i}"]`).innerHTML = unitCell(l, it, i); $(`[data-cc="${i}"]`).innerHTML = costCell(l, it, i); hints(i); bindCells(i);
        };
        const hints = i => { $(`[data-hc="${i}"]`).innerHTML = hint(d.lines[i], itemOf(d.lines[i]), i); bindHints(i); };
        const bindCells = i => {
          const l = d.lines[i], u = $(`[data-unit="${i}"]`), c = $(`[data-cost="${i}"]`);
          if (u.tagName === 'SELECT') u.onchange = () => { l.unit = u.value; hints(i); totals(); }; else u.oninput = () => { l.unit = MKI18N.un(u.value); totals(); };
          if (c) c.oninput = () => { l.cost = c.value; totals(); };
        };
        const bindHints = i => {
          const l = d.lines[i], on = (k, fn) => { const b = $(`[data-${k}="${i}"]`); if (b) b.onclick = fn; };
          on('link', () => { link(l, byName(items, l.name)); draw(); });
          on('new', () => { mine.adding = { ids: S.items.map(x => x.id), at: i }; itemForm({ name: l.name.trim(), unit: l.unit || undefined }); });
          on('price', () => itemForm(itemOf(l)));
          on('pack', () => packForm(itemOf(l), saved => {
            const it = itemOf(l), first = !it.pack_qty;
            Object.assign(it, saved);
            if (first || factor(it, l.unit) === null) l.unit = unitsOf(it).pop();
            draw();
          }));
        };
        const draw = () => {
          $('#main').innerHTML = `<form id="rf" novalidate><fieldset class="stack plain" ${ro ? 'disabled' : ''}>
            <div class="hero" id="r-top"></div>
            ${isNew || ro || S.demo ? '' : '<button type="button" class="btn ghost block" id="r-prep">حضّر منها الحين</button>'}
            <label class="f">اسم الأكلة<input class="input" id="r-n" maxlength="60" value="${esc(d.name)}"></label>
            <div class="row2"><label class="f">سعر البيع بالدينار<input class="input num" id="r-s" type="number" inputmode="numeric" min="0" step="any" value="${esc(d.sell_price)}"></label>
              <label class="f">المقادير تكفي كم صحن؟<input class="input num" id="r-p" type="number" inputmode="decimal" min="0" step="any" value="${esc(d.portions)}"></label></div>
            <div class="section-h" style="margin:8px 0 0"><h2>المكونات</h2></div>
            ${ro ? '' : '<p class="small muted" style="margin:-6px 0 0">اكتب اسم كل مكون بإيدك. إذا نفسه موجود بمخزنك ينربط وياه، فتنحسب كلفته وتنقص كميته لما تبيع.</p>'}
            <datalist id="r-ns">${items.map(x => `<option value="${esc(x.label)}">`).join('')}</datalist><datalist id="r-us">${UNITS.map(u => `<option value="${MKI18N.val(u)}">`).join('')}</datalist>
            ${d.lines.map(line).join('')}
            ${ro ? '' : '<button type="button" class="btn ghost block" id="r-add">+ مكون ثاني</button>'}
            <label class="f">طريقة التحضير <small>(اختياري)</small><textarea class="input" id="r-note" rows="4" maxlength="2000">${esc(d.note)}</textarea></label>
            <div class="card banner" id="r-end"></div><div id="r-e"></div>
            ${ro ? '' : `<button class="btn block" id="r-go">حفظ</button><button type="button" class="btn ghost block" id="r-del">${isNew ? 'مسح اللي كتبته' : 'حذف الأكلة'}</button>`}</fieldset></form>`;
          totals();
          if (ro) return;
          if (!isNew && !S.demo) $('#r-prep').onclick = () => MKP.open(got[0].name, {
            plan: b => API.prepPlan(rid(), id, b),
            commit: (b, cid) => API.prepSave(rid(), id, b, cid),
          });
          for (const [sel, k] of [['#r-n', 'name'], ['#r-s', 'sell_price'], ['#r-p', 'portions'], ['#r-note', 'note']]) $(sel).oninput = e => { d[k] = e.target.value; totals(); };
          $$('[data-qty]').forEach(e => e.oninput = () => { d.lines[+e.dataset.qty].qty = e.value; totals(); });
          $$('[data-name]').forEach(e => {
            const i = +e.dataset.name, l = d.lines[i];
            e.oninput = () => {
              const was = l.item_id, it = byName(items, e.value);
              if (it) { if (was !== it.id) link(l, it); } else unlink(l, e.value.trim());
              if (was !== l.item_id) cells(i); else if (!it) hints(i);
              totals();
            };
            e.onchange = () => { const it = itemOf(l); if (it) e.value = it.label; };
          });
          d.lines.forEach((_, i) => { bindCells(i); bindHints(i); });
          // زر "التالي" بالكيبورد ينقل للخانة الجاية، وما يحفظ الأكلة وهي ناقصة
          $('#rf').onkeydown = e => {
            const here = e.target.closest('.inv-line');
            if (e.key !== 'Enter' || !here || e.target.tagName === 'BUTTON') return;
            e.preventDefault();
            const all = $$('.inv-line input, .inv-line select'), next = all[all.indexOf(e.target) + 1];
            if (next) next.focus(); else $('#r-add').click();
          };
          $$('[data-del]').forEach(b => b.onclick = () => { d.lines.splice(+b.dataset.del, 1); if (!d.lines.length) blank(); draw(); });
          $('#r-add').onclick = () => { blank(); draw(); $(`[data-name="${d.lines.length - 1}"]`).focus(); };
          $('#r-del').onclick = async () => {
            if (!await confirmBox(isNew ? 'تمسح كل اللي كتبته بهاي الأكلة؟' : `تحذف ${d.name}؟`, isNew ? 'مسح' : 'حذف', true)) return;
            busy(null, async () => { if (isNew) store.del(draftKey()); else await API.deleteRecipe(rid(), id); toast(isNew ? 'انمسحت ✓' : 'انحذفت ✓', 'ok'); go('#/recipes'); });
          };
          $('#rf').onsubmit = e => {
            e.preventDefault();
            const err = m => { $('#r-e').innerHTML = `<div class="err">${esc(m)}</div>`; $('#r-e').scrollIntoView({ block: 'center' }); };
            const lines = d.lines.filter(l => l.item_id || l.name || l.qty || l.cost);
            if (d.name.trim().length < 2) return err('اكتب اسم الأكلة');
            if (!(+d.sell_price >= 0)) return err('سعر البيع غير صحيح');
            if (!(+d.portions > 0)) return err('اكتب المقادير تكفي كم صحن');
            if (!lines.length) return err('ضيف مكون واحد على الأقل');
            for (const l of lines) {
              const it = itemOf(l);
              if (!it) {
                if (!l.name) return err('اكتب اسم المكون بكل سطر');
                if (l.qty !== '' && !(+l.qty > 0)) return err('كمية ' + l.name + ' غير صحيحة');
                if (l.cost !== '' && !(+l.cost >= 0)) return err('سعر ' + l.name + ' غير صحيح');
                continue;
              }
              if (!(+l.qty > 0)) return err('اكتب كمية ' + it.name);
              if (factor(it, l.unit) === null) return err('اختار وحدة ثانية لـ' + it.name);
            }
            busy($('#r-go'), async () => {
              await API.saveRecipe(rid(), { id: d.id, name: d.name.trim(), sell_price: +d.sell_price || 0, portions: +d.portions, note: d.note.trim(),
                lines: lines.map(l => l.item_id ? { item_id: l.item_id, qty: +l.qty, unit: l.unit } : { name: l.name, qty: l.qty === '' ? null : +l.qty, unit: l.unit.trim() || null, cost: l.cost === '' ? null : +l.cost }) });
              if (isNew) store.del(draftKey());
              toast('انحفظت الأكلة ✓', 'ok'); go('#/recipes');
            });
          };
        };
        draw();
      } catch (e) { failBox(e); }
    };

    // المادة تنشرى كيس أو كارتون، والوصفة تاخذ جزء منه
    function packForm(it, done) {
      const list = ['قطعة', 'حبة', 'شريحة', 'غرام', 'كيلو', 'مل', 'لتر', 'قنينة', 'علبة', 'كيس'].filter(u => u !== it.unit);
      if (it.pack_unit && !list.includes(it.pack_unit)) list.push(it.pack_unit);
      sheet(`<h3>${esc(it.name)}: شكد بال${esc(it.unit)} الواحد؟</h3><p class="muted" style="margin-top:-4px">مثلاً كيس الخبز بيه 6 قطعة، وعلبة الجبن بيها 500 غرام.</p>
        <form class="stack" id="pkf" novalidate><div class="row2"><label class="f">العدد<input class="input num" id="pk-q" type="number" inputmode="decimal" min="0" step="any" value="${it.pack_qty ? +it.pack_qty : ''}"></label>
          <label class="f">الوحدة<select class="input" id="pk-u">${list.map(u => `<option value="${esc(u)}" ${u === it.pack_unit ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label></div>
          <button class="btn block" id="pk-go">حفظ</button></form>`, el => {
        $('#pkf', el).onsubmit = e => {
          e.preventDefault();
          const qty = +$('#pk-q', el).value, unit = $('#pk-u', el).value;
          if (!(qty > 0)) return toast('اكتب العدد', 'danger');
          busy($('#pk-go', el), async () => { await API.setPack(rid(), it.id, qty, unit); closeSheet(); done({ pack_qty: qty, pack_unit: unit }); });
        };
      });
    }
  };
})();
