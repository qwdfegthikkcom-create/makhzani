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
  function calc(r, items, price) {
    const c = { lines: [], total: 0, missing: [] };
    for (const l of r.lines) {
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
  window.MKCost = { factor, unitsOf, calc };

  /* ---------- الصفحات ---------- */
  window.MKRecipes = function (ctx) {
    const { $, $$, S, API, routes, I, esc, fmt, money, uuid, store, rid, go, shell, sheet, closeSheet, confirmBox, busy, toast, failBox, canWrite, itemCost, loadItems, itemForm, saveFile, fileName } = ctx;
    const costOf = r => calc(r, S.items, itemCost);
    const state = c => c.missing.length ? ['warn', 'ناقصة'] : !c.sell ? ['', 'بدون سعر بيع'] : c.profit < 0 ? ['bad', 'خسارة'] : [c.pct < 50 ? 'warn' : 'ok', `ربح ${c.pct}%`];
    // اللي يحتاج انتباه يطلع أول: الخسارة، بعدها الناقصة، بعدها الأقل ربح
    const rank = c => c.missing.length ? -2 : !c.sell ? -1 : c.profit < 0 ? -3 : c.pct;
    let q = '', edit = null; // edit: الأكلة المفتوحة، حتى ما تضيع الكتابة إذا انفتح نموذج مادة بالنص
    const draftKey = () => 'mk-rcp-' + rid();

    routes.recipes = async () => {
      edit = null;
      shell('more', '<div class="empty">لحظة…</div>', { back: '#/more', title: 'الوصفات وكلفة الأكل' });
      try {
        const [list] = await Promise.all([API.recipes(rid()), loadItems(true)]);
        const all = list.map(r => ({ r, c: costOf(r) })).sort((a, b) => rank(a.c) - rank(b.c));
        const rows = () => all.filter(({ r }) => r.name.includes(q.trim())).map(({ r, c }) => {
          const [k, t] = state(c);
          return `<a class="row" href="#/recipe/${r.id}"><div class="main"><b>${esc(r.name)}</b><span>${c.missing.length ? 'ناقص ' + esc(c.missing.join('، ')) : `تكلف <span class="num">${money(c.per)}</span>${c.sell ? ` · تنباع <span class="num">${money(c.sell)}</span>` : ''}`}</span></div>
            <div class="end">${c.sell && !c.missing.length ? `<b class="num ${c.profit < 0 ? 'diff-neg' : ''}">${money(c.profit)}</b>` : ''}<span class="pill ${k}">${t}</span></div></a>`;
        }).join('') || '<div class="empty">ماكو نتائج</div>';
        const add = canWrite() ? `<a class="btn block" href="#/recipe/new">${store.get(draftKey(), null) ? 'كمّل الأكلة اللي ما حفظتها' : '+ أكلة جديدة'}</a>` : '';
        $('#main').innerHTML = !all.length
          ? `<div class="stack"><div class="card empty">اكتب مكونات الأكلة وسعر بيعها، والتطبيق يحسبلك شكد تكلفك وشكد تربح منها.</div>${S.items.some(i => !i.archived) ? add : '<a class="btn block" href="#/items">ضيف مواد مخزنك أول</a>'}</div>`
          : `<div class="stack">${add ? `<div class="row2">${add}<a class="btn ghost" href="#/sale">سجّل بيع</a></div>` : ''}
            ${all.length > 8 ? `<div class="search">${I.search}<input class="input" id="rq" placeholder="دوّر على أكلة…" value="${esc(q)}" autocomplete="off"></div>` : ''}
            <div class="list" id="rl">${rows()}</div>
            <button class="btn ghost block" id="rx">تنزيل Excel</button>
            <p class="small muted" style="margin:0">الربح هنا بعد كلفة المكونات بس، بدون الإيجار والرواتب والغاز. إذا تغير سعر مادة، الكلفة تتحدث لحالها.</p></div>`;
        if ($('#rq')) $('#rq').oninput = e => { q = e.target.value; $('#rl').innerHTML = rows(); }; else q = '';
        $('#rx') && ($('#rx').onclick = () => saveFile(fileName('كلفة الأكل'), window.MKExport.xlsx([
          { name: 'الأكلات', rows: [['الأكلة', 'كلفة الصحن (د.ع)', 'سعر البيع (د.ع)', 'الربح (د.ع)', 'نسبة الربح %', 'ملاحظة'],
            ...all.map(({ r, c }) => [r.name, Math.round(c.per), c.sell || null, c.sell ? Math.round(c.profit) : null, c.pct, c.missing.length ? 'ناقص ' + c.missing.join('، ') : null])] },
          { name: 'المكونات', rows: [['الأكلة', 'تكفي كم صحن', 'المكون', 'الكمية', 'الوحدة', 'الكلفة (د.ع)'],
            ...all.flatMap(({ r, c }) => r.lines.map((l, i) => [r.name, +r.portions, S.items.find(x => x.id === l.item_id)?.name, +l.qty, l.unit, c.lines[i] === null ? null : Math.round(c.lines[i])]))] }])));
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
        const d = mine.d = mine.d || (isNew ? store.get(draftKey(), null) || { id: uuid(), name: '', sell_price: '', portions: 1, lines: [] }
          : { id, name: got[0].name, sell_price: +got[0].sell_price || '', portions: +got[0].portions, lines: got[0].lines.map(l => ({ item_id: l.item_id, qty: +l.qty, unit: l.unit })) });
        const items = S.items.filter(i => !i.archived || d.lines.some(l => l.item_id === i.id));
        const itemOf = l => items.find(i => i.id === l.item_id);
        d.lines = d.lines.filter(l => !l.item_id || itemOf(l));
        const pick = (l, it) => { l.item_id = it?.id || ''; l.qty = ''; l.unit = it ? unitsOf(it).pop() : ''; };
        const blank = () => { const l = { item_id: '', qty: '', unit: '' }; d.lines.push(l); return l; };
        // المادة اللي انضافت هسه من "+ مادة جديدة" تدخل بالوصفة مباشرة
        const fresh = mine.known ? items.filter(i => !mine.known.includes(i.id)) : []; mine.known = null;
        if (fresh.length === 1) pick(d.lines.find(l => !l.item_id) || blank(), fresh[0]);
        if (!d.lines.length) blank();

        const totals = () => {
          if (isNew) store.set(draftKey(), d);
          const c = costOf(d);
          c.lines.forEach((v, i) => { const e = $(`[data-lc="${i}"]`); if (e) e.textContent = v === null ? '—' : money(v); });
          const gain = !c.sell ? 'اكتب سعر البيع حتى يطلع الربح' : c.profit < 0 ? `تخسر <span class="num">${money(-c.profit)}</span> بكل صحن` : `تربح <span class="num">${money(c.profit)}</span> (${c.pct}%)`;
          $('#r-top').innerHTML = `<span class="lbl">الصحن الواحد يكلفك</span><span class="big"><span class="num">${money(c.per)}</span></span><span class="lbl">${c.missing.length ? 'الحساب ناقص: ' + esc(c.missing.join('، ')) : gain}</span>
            ${c.per > 0 && !c.missing.length ? `<span class="lbl">سعر مقترح <span class="num">${money(c.suggest)}</span> (المكونات ثلث السعر)</span>` : ''}`;
          $('#r-end').innerHTML = `<span>يكلفك <b class="num">${money(c.per)}</b></span><span class="${c.profit < 0 ? 'diff-neg' : ''}">${gain}</span>`;
        };
        const hint = (l, it, i) => {
          if (ro) return '';
          const bad = factor(it, l.unit) === null ? `<div class="note bad">"${esc(l.unit)}" ما تنحسب من سعر ال${esc(it.unit)}. اختار وحدة ثانية.</div>` : '';
          const pack = kind(it.unit) || PIECE.includes(norm(it.unit)) ? '' : `<button type="button" class="btn ghost sm" data-pack="${i}">${it.pack_qty ? `1 ${esc(it.unit)} = ${fmt(it.pack_qty)} ${esc(it.pack_unit)} · تعديل` : `كم قطعة أو غرام بال${esc(it.unit)}؟`}</button>`;
          return bad + (itemCost(it) > 0 ? '' : `<button type="button" class="btn ghost sm" data-price="${i}">سعر ${esc(it.name)} مو مكتوب. اكتبه</button>`) + pack;
        };
        const line = (l, i) => {
          const it = itemOf(l), units = it ? unitsOf(it) : [];
          if (it && !units.includes(l.unit)) units.push(l.unit);
          return `<div class="card stack inv-line">
            <div class="rc-item"><select class="input" data-item="${i}" aria-label="المكون"><option value="">اختار المكون…</option>${items.map(x => `<option value="${x.id}" ${x === it ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
              ${ro ? '' : `<button type="button" class="icon-btn" data-del="${i}" aria-label="حذف المكون">${I.trash}</button>`}</div>
            ${it ? `<div class="rc-qty"><input class="input num" type="number" inputmode="decimal" min="0" step="any" placeholder="الكمية" data-qty="${i}" value="${esc(l.qty)}" aria-label="كمية ${esc(it.name)}">
              <select class="input" data-unit="${i}" aria-label="وحدة ${esc(it.name)}">${units.map(u => `<option ${u === l.unit ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select><b class="num" data-lc="${i}"></b></div>${hint(l, it, i)}` : ''}</div>`;
        };
        const draw = () => {
          $('#main').innerHTML = `<form id="rf" novalidate><fieldset class="stack plain" ${ro ? 'disabled' : ''}>
            <div class="hero" id="r-top"></div>
            <label class="f">اسم الأكلة<input class="input" id="r-n" maxlength="60" value="${esc(d.name)}"></label>
            <div class="row2"><label class="f">سعر البيع بالدينار<input class="input num" id="r-s" type="number" inputmode="numeric" min="0" step="any" value="${esc(d.sell_price)}"></label>
              <label class="f">المقادير تكفي كم صحن؟<input class="input num" id="r-p" type="number" inputmode="decimal" min="0" step="any" value="${esc(d.portions)}"></label></div>
            <div class="section-h" style="margin:8px 0 0"><h2>المكونات</h2></div>
            ${d.lines.map(line).join('')}
            ${ro ? '' : '<div class="row2"><button type="button" class="btn ghost" id="r-add">+ مكون ثاني</button><button type="button" class="btn ghost" id="r-ni">+ مادة جديدة</button></div>'}
            <div class="card banner" id="r-end"></div><div id="r-e"></div>
            ${ro ? '' : `<button class="btn block" id="r-go">حفظ</button><button type="button" class="btn ghost block" id="r-del">${isNew ? 'مسح اللي كتبته' : 'حذف الأكلة'}</button>`}</fieldset></form>`;
          totals();
          if (ro) return;
          for (const [sel, k] of [['#r-n', 'name'], ['#r-s', 'sell_price'], ['#r-p', 'portions']]) $(sel).oninput = e => { d[k] = e.target.value; totals(); };
          $$('[data-qty]').forEach(e => e.oninput = () => { d.lines[+e.dataset.qty].qty = e.value; totals(); });
          $$('[data-unit]').forEach(e => e.onchange = () => { d.lines[+e.dataset.unit].unit = e.value; draw(); });
          $$('[data-item]').forEach(e => e.onchange = () => { pick(d.lines[+e.dataset.item], items.find(i => i.id === e.value)); draw(); $(`[data-qty="${e.dataset.item}"]`)?.focus(); });
          $$('[data-del]').forEach(b => b.onclick = () => { d.lines.splice(+b.dataset.del, 1); if (!d.lines.length) blank(); draw(); });
          $$('[data-price]').forEach(b => b.onclick = () => itemForm(itemOf(d.lines[+b.dataset.price])));
          $$('[data-pack]').forEach(b => b.onclick = () => packForm(itemOf(d.lines[+b.dataset.pack]), saved => {
            const l = d.lines[+b.dataset.pack], it = itemOf(l), first = !it.pack_qty;
            Object.assign(it, saved);
            if (first || factor(it, l.unit) === null) l.unit = unitsOf(it).pop();
            draw();
          }));
          $('#r-add').onclick = () => { blank(); draw(); };
          $('#r-ni').onclick = () => { mine.known = S.items.map(i => i.id); itemForm(); };
          $('#r-del').onclick = async () => {
            if (!await confirmBox(isNew ? 'تمسح كل اللي كتبته بهاي الأكلة؟' : `تحذف ${d.name}؟`, isNew ? 'مسح' : 'حذف', true)) return;
            busy(null, async () => { if (isNew) store.del(draftKey()); else await API.deleteRecipe(rid(), id); toast(isNew ? 'انمسحت ✓' : 'انحذفت ✓', 'ok'); go('#/recipes'); });
          };
          $('#rf').onsubmit = e => {
            e.preventDefault();
            const err = m => { $('#r-e').innerHTML = `<div class="err">${esc(m)}</div>`; $('#r-e').scrollIntoView({ block: 'center' }); };
            const lines = d.lines.filter(l => l.item_id || l.qty);
            if (d.name.trim().length < 2) return err('اكتب اسم الأكلة');
            if (!(+d.sell_price >= 0)) return err('سعر البيع غير صحيح');
            if (!(+d.portions > 0)) return err('اكتب المقادير تكفي كم صحن');
            if (!lines.length) return err('ضيف مكون واحد على الأقل');
            for (const l of lines) {
              const it = itemOf(l);
              if (!it) return err('اختار المكون بكل سطر');
              if (!(+l.qty > 0)) return err('اكتب كمية ' + it.name);
              if (factor(it, l.unit) === null) return err('اختار وحدة ثانية لـ' + it.name);
            }
            busy($('#r-go'), async () => {
              await API.saveRecipe(rid(), { id: d.id, name: d.name.trim(), sell_price: +d.sell_price || 0, portions: +d.portions, lines: lines.map(l => ({ item_id: l.item_id, qty: +l.qty, unit: l.unit })) });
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
          <label class="f">الوحدة<select class="input" id="pk-u">${list.map(u => `<option ${u === it.pack_unit ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label></div>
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
