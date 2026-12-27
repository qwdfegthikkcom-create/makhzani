/* مخزني — الجرد وكشف النقص: شكد لازم يبقى من كل مادة، وشكد موجود فعلاً. الأرقام من السيرفر (owner_stock_count) */
(function () {
  'use strict';
  /* ---------- الحساب (بدون واجهة، ينفحص بـtests/cost.test.js) ---------- */
  const r3 = n => Math.round(n * 1000) / 1000;
  // late: بيع انسجل أو انلغى بعد الجرد. ينقص من "المفروض يبقى"، والموجود يبقى مثل ما انعد
  const due = l => r3(+l.system - (+l.late || 0));
  const diff = l => r3(+l.actual - due(l));
  // الجرود القديمة ما بيها كلفة المادة، فنطلعها من قيمة الفرق
  const value = l => diff(l) * (l.cost != null ? +l.cost : +l.diff ? l.value / l.diff : 0);
  // المادة اللي ما تنقص ويه البيع: الزايد اللي راح للمطبخ عن حاجة البيع
  const extra = l => +l.need > 0 ? Math.max(0, r3(l.kitchen - l.need)) : 0;
  function split(c) {
    const by = (a, b) => Math.abs(value(b)) - Math.abs(value(a)) || Math.abs(diff(b)) - Math.abs(diff(a));
    const short = c.lines.filter(l => diff(l) < 0).sort(by), over = c.lines.filter(l => diff(l) > 0).sort(by), add = a => a.reduce((s, l) => s + Math.abs(value(l)), 0);
    return { short, over, same: c.lines.length - short.length - over.length, lost: add(short), gain: add(over),
      kitchen: c.lines.filter(extra).sort((a, b) => extra(b) * b.cost - extra(a) * a.cost), free: short.filter(l => !value(l)).map(l => l.name) };
  }
  // كم جرد ورا بعض ناقصة بيه المادة. counts من الأحدث للأقدم، ونبدي من c
  function streak(counts, c, item) {
    let n = 0;
    for (const x of counts.slice(counts.findIndex(x => x.id === c.id))) {
      const l = x.lines.find(l => l.item_id === item);
      if (l && diff(l) >= 0) break;
      if (l) n++;
    }
    return n;
  }
  // أسطر الحساب بالترتيب، ومجموعها يساوي المفروض بالضبط. فارغة إذا الجرد قديم أو وحدة المادة تغيرت
  function steps(l) {
    if (l.start == null) return [];
    return [[l.since ? 'الموجود بآخر جرد' : '', +l.start], ['استلام', +l.in], ['راح بالبيع', -l.sold], [+l.late < 0 ? 'بيع انلغى بعد الجرد' : 'بيع انسجل بعد الجرد', -(l.late || 0)],
      ['سحب بالإيد', -l.out], ['تالف', -l.waste], ['تصحيح حركات قديمة', +l.fix]].filter(([, v], i) => (i === 0 && l.since) || r3(v));
  }
  // الأيام بين الجردين اللي ما مسجل بيها بيع (نصوص 2026-12-23). بدون after نبدي من أول يوم بيه بيع
  function gaps(sold, after, day) {
    const out = [], next = d => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10), set = new Set(sold);
    for (let d = after ? next(after) : [...sold].sort()[0]; d && d <= day; d = next(d)) if (!set.has(d)) out.push(d);
    return out;
  }
  // جرد الموظف إذا وافق المدير: val المعدود، وrest الرصيد بعد حركات ما بعد العد، وd فرقه عن النظام. before: البيع المسجل بعد العد چان قبله (نفس owner_decide_count)
  const settle = (l, val, before) => { const rest = Math.max(0, r3(+val + +l.moved + (before ? 0 : +l.sold))); return { rest, d: r3(rest - l.stock) }; };
  window.MKCount = { due, diff, value, extra, split, streak, steps, gaps, settle };

  /* ---------- الصفحات ---------- */
  window.MKCounts = function (ctx) {
    const { on, $, $$, S, API, routes, I, esc, fmt, money, uuid, store, rid, go, shell, sheet, closeSheet, confirmBox, busy, toast, failBox, canWrite, itemCost, loadItems, saveFile, fileName, isoDay, dayText, dateStr, ago, storeName, inStore, STORES,
      MKS, RQ, send, waiting, sync, undo, scanBarcode, findByCode } = ctx;
    const key = () => 'mk-count-' + rid(), num = v => `<span class="num">${v}</span>`, few = a => a.length > 4 ? a.slice(0, 4).join('، ') + ' وغيرها' : a.join('، ');
    const shift = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10), dayOf = t => isoDay(new Date(t));

    // بيع اليوم بعده ما مسجل؟ بعد نص الليل وقبل بداية الدوام: اليوم بعده مال أمس
    async function unsold() {
      const early = new Date().toTimeString().slice(0, 5) < String(S.rest.work_start).slice(0, 5), day = shift(isoDay(), early ? -1 : 0), sold = await API.soldDays(rid(), shift(day, -7), isoDay());
      return sold.length > 0 && !sold.some(d => d >= day) ? (early ? 'أمس' : 'اليوم') : '';
    }

    /* ---------- موعد الجرد: كل مخزن وحده ---------- */
    const EVERY = { week: ['أسبوعي', 'كل أسبوع', 'الأسبوعي'], half: ['نصف شهري', 'كل 15 يوم', 'النصف شهري'], month: ['شهري', 'كل شهر', 'الشهري'] };
    const plan = () => !on('count') ? null : API.countPlan(rid()).catch(() => null);
    const dueCard = p => {
      const now = (p?.stores || []).filter(x => x.now); if (!now.length || !EVERY[p.every]) return '';
      return `<a class="note warn banner" href="#/count${now.length === 1 ? '/s' + now[0].store : ''}" style="text-decoration:none"><span><b>📋 وقت الجرد ${EVERY[p.every][2]}</b><br>${now.map(x => esc(storeName(x.store))).join('، ')}</span><b>اجرد</b></a>`;
    };
    routes.count = open => !open ? hub() : /^s[123]$/.test(open) ? form(+open[1]) : result(open);
    // الصفحة الأولى: الموعد، والمخازن، والجرودات السابقة
    async function hub() {
      shell('more', '<div class="empty">لحظة…</div>', { back: '#/home', title: 'الجرد' });
      try {
        const [past, asks, p] = await Promise.all([API.counts(rid()), pending(), API.countPlan(rid())]);
        if (location.hash !== '#/count') return;
        const w = canWrite(), at = d => num(dayText(d));
        $('#main').innerHTML = `<div class="stack">${card(asks)}
          ${w ? `<section class="card stack"><h2 style="font-size:17px">كل شكد تجرد؟</h2><div class="seg" id="ev">${Object.entries(EVERY).map(([k, [t, d]]) => `<button type="button" data-ev="${k}" class="${p.every === k ? 'on' : ''}" aria-pressed="${p.every === k}">${t}<small>${d}</small></button>`).join('')}</div>
            ${p.every ? '<p class="small muted" style="margin:0">من يجي الموعد يوصلك تنبيه. <button type="button" class="link" data-ev="">وقّف التذكير</button></p>' : '<p class="small muted" style="margin:0">اختار، ونذكّرك من يجي الموعد.</p>'}</section>` : ''}
          <div class="section-h" style="margin:4px 0 0"><h2>اختار المخزن وابدي</h2></div>
          ${p.stores.length ? `<div class="list">${p.stores.map(x => `<a class="row" href="#/count/s${x.store}"><div class="main"><b>${esc(storeName(x.store))}</b><span>${x.last ? `آخر جرد ${at(x.last)}` : 'ما انجرد بعد'}${x.due && !x.now ? ` · الجاي ${at(x.due)}` : ''}</span></div><span class="pill ${x.now ? 'warn' : ''}">${x.now ? 'وقته هسه' : 'اجرد'}</span></a>`).join('')}</div>` : '<div class="card empty">ضيف مواد أول، وبعدها اجردها.</div><a class="btn block" href="#/items">المخازن</a>'}
          ${past.length ? `<div class="section-h" style="margin:4px 0 0"><h2>جرودات سابقة</h2></div><div class="list">${past.map(c => { const s = split(c); return `<a class="row" href="#/count/${c.id}"><div class="main"><b>${dateStr(c.created_at)}</b><span>${esc([(c.stores || []).map(n => storeName(n)).join('، '), c.actor_name, c.note].filter(Boolean).join(' · '))}</span></div>
            <div class="end">${s.short.length ? `<b class="num diff-neg">${s.lost ? money(s.lost) : ''}</b><span class="pill bad">${s.short.length} ناقصة</span>` : `<span class="pill ok">ماكو نقص</span>`}</div></a>`; }).join('')}</div>` : ''}
          ${w ? '<p class="small muted center" style="margin:0">تريد الموظف يعد بدالك من موبايله؟ افتح <a href="#/team">الموظفين</a>، اضغط على اسمه، وشغّل "يجرد المخزن".</p>' : ''}</div>`;
        $$('[data-ev]').forEach(b => b.onclick = () => busy(b, async () => {
          const every = b.dataset.ev || null;
          Object.assign(S.rest, await API.updateRestaurant(rid(), { count_every: every }));
          toast(every ? `نذكّرك ${EVERY[every][1]} ✓` : 'وقف التذكير', every ? 'ok' : ''); if (location.hash === '#/count') hub();
        }));
      } catch (e) { failBox(e); }
    }

    async function form(st) {
      shell('more', '<div class="empty">لحظة…</div>', { back: '#/count', title: MKI18N.tr('جرد ' + storeName(st), true) });
      try {
        const [forgot] = await Promise.all([unsold(), loadItems(true)]);
        if (location.hash !== '#/count/s' + st) return; // المستخدم طلع قبل ما تكمل
        const items = S.items.filter(i => !i.archived && inStore(i, st)), draft = store.get(key(), {}), groups = {};
        items.forEach(i => (groups[i.category] = groups[i.category] || []).push(i));
        $('#main').innerHTML = `<div class="note" style="margin-bottom:12px">عدّ الموجود فعلاً بالمخزن واكتبه. المواد اللي تتركها فارغة ما تنحسب. النظام يطلعلك الناقص وقيمته.</div>
          ${forgot && canWrite() && on('sales') ? `<div class="note warn banner" style="margin-bottom:12px"><span>بيع ${forgot} بعده ما مسجل. إذا بعت، سجّله قبل الجرد حتى ما يطلع نقص مو حقيقي.</span><a class="btn sm" href="#/sale">سجّل البيع</a></div>` : ''}
          ${items.length > 12 ? `<div class="search">${I.search}<input class="input" id="c-q" placeholder="دوّر على مادة…" autocomplete="off"></div>` : ''}
          <form id="cf" novalidate>${Object.entries(groups).map(([g, list]) => `<section data-g><div class="section-h"><h2>${esc(g)}</h2></div><div class="list">${list.map(i => `
            <div class="count-row" data-name="${esc(i.name)}"><div><b>${esc(i.name)}</b><div class="small muted">بالنظام: ${num(fmt(i.stock))} ${esc(i.unit)}</div></div>
            <input class="input num" type="number" inputmode="decimal" min="0" step="any" data-c="${i.id}" value="${esc(draft[i.id] ?? '')}" placeholder="الموجود" aria-label="الموجود من ${esc(i.name)}"></div>`).join('')}</div></section>`).join('') || '<div class="empty">ماكو مواد هنا بعد</div>'}
          ${items.length && canWrite() ? `<label class="f" style="margin-top:14px">ملاحظة <small>(اختياري)</small><input class="input" id="c-note" maxlength="120"></label><button class="btn block" style="margin-top:14px" id="c-go">حفظ الجرد</button>` : ''}
          </form>`;
        $('#c-q') && ($('#c-q').oninput = () => seek($('#c-q').value));
        $$('[data-c]').forEach(inp => inp.oninput = () => { const d = store.get(key(), {}); if (inp.value === '') delete d[inp.dataset.c]; else d[inp.dataset.c] = inp.value; store.set(key(), d); });
        let id = null, sent = null;
        $('#cf').onsubmit = async e => {
          e.preventDefault();
          const lines = $$('[data-c]').filter(i => i.value !== '').map(i => ({ item_id: i.dataset.c, actual: +i.value }));
          const wrong = $$('[data-c]').find(i => i.validity.badInput), minus = wrong ? { item_id: wrong.dataset.c } : lines.find(l => !(l.actual >= 0));
          if (minus) return toast(`الموجود من ${S.items.find(i => i.id === minus.item_id).name} غير صحيح`, 'danger');
          if (!lines.length) return toast('اكتب الموجود لمادة وحدة على الأقل', 'danger');
          const note = $('#c-note').value.trim();
          if (!await confirmBox(`حفظ الجرد لـ ${lines.length} مادة؟`, 'حفظ', false, forgot ? `بيع ${forgot} بعده ما مسجل، فممكن يطلع نقص مو حقيقي.` : 'الرصيد بالنظام يصير مثل الموجود فعلاً.')) return;
          busy($('#c-go'), async () => {
            // نفس الرقم لنفس الأعداد، حتى إذا انقطع النت الجرد ما ينسجل مرتين
            const now = JSON.stringify([lines, note]);
            if (now !== sent) { id = uuid(); sent = now; }
            const res = await API.stockCount(rid(), lines, note, id);
            const left = store.get(key(), {}); items.forEach(i => delete left[i.id]); Object.keys(left).length ? store.set(key(), left) : store.del(key()); // مسودة المخازن الثانية تبقى
            S.itemsAt = 0; toast('انحفظ الجرد ✓', 'ok'); go('#/count/' + res.id);
          });
        };
      } catch (e) { failBox(e); }
    };

    // البحث داخل قائمة الجرد. يرجع true إذا بقى شي ظاهر
    function seek(text, st) {
      const q = text.trim(); let any = false;
      $$('[data-g]').forEach(g => { let some = false; $$('[data-name]', g).forEach(r => { const show = r.dataset.name.includes(q) && (!st || g.dataset.g === String(st)); r.style.display = show ? '' : 'none'; some ||= show; }); g.style.display = some ? '' : 'none'; any ||= some; });
      return any;
    }

    async function result(id) {
      shell('more', '<div class="empty">لحظة…</div>', { back: '#/count', title: 'نتيجة الجرد' });
      try {
        const counts = await API.counts(rid()), at = counts.findIndex(x => x.id === id), c = counts[at];
        if (!c) { $('#main').innerHTML = '<div class="card empty">الجرد غير موجود</div>'; return; }
        const day = dayOf(c.created_at), prev = counts[at + 1], after = prev && dayOf(prev.created_at), month = shift(day, -30);
        const days = await API.soldDays(rid(), after && after < month ? after : month, day);
        if (location.hash !== '#/count/' + id) return;
        // المطعم اللي ما يسجل بيع بالتطبيق ما ننبهه
        const miss = days.length ? gaps(days, after, day) : [];
        const s = split(c), n = v => num(fmt(v)), top = [...s.short, ...s.over];
        const row = l => { const d = diff(l); return `<button class="row" data-l="${c.lines.indexOf(l)}"><div class="main"><b>${esc(l.name)}</b><span>المفروض ${n(due(l))} · الموجود ${n(l.actual)} ${esc(l.unit)}</span></div>
          <div class="end"><b class="num ${d < 0 ? 'diff-neg' : 'diff-pos'}">${d > 0 ? '+' : ''}${fmt(d)}</b><span class="small muted num">${value(l) ? money(Math.abs(value(l))) : 'بدون سعر'}</span></div></button>`; };
        const list = (title, a, html) => a.length ? `<div class="section-h" style="margin:4px 0 0"><h2>${title}</h2></div><div class="list">${a.map(html).join('')}</div>` : '';
        $('#main').innerHTML = `<div class="stack">
          <div class="hero"><span class="lbl">${c.stores?.length ? esc(c.stores.map(n => storeName(n)).join('، ')) + ' · ' : ''}${dateStr(c.created_at)} · ${esc(c.actor_name)}</span>
            <span class="big">${s.lost ? num(money(s.lost)) : s.short.length ? `${num(s.short.length)} ناقصة` : 'ماكو نقص 👌'}</span>
            <span class="lbl">${s.lost ? 'قيمة النقص · ' : ''}${[[s.lost ? s.short.length : 0, 'ناقصة'], [s.over.length, 'زايدة'], [s.same, 'مطابقة']].filter(x => x[0]).map(x => `${num(x[0])} ${x[1]}`).join(' · ')}</span></div>
          ${c.note ? `<div class="note">${esc(c.note)}</div>` : ''}
          ${miss.length && on('sales') ? `<div class="note warn"><b>ما مسجل بيع ${miss.length > 4 ? `بـ ${num(miss.length)} يوم من آخر جرد` : 'يوم ' + miss.map(d => `<span class="day">${dayText(d)}</span>`).join('، ')}.</b> إذا بعت بيها قبل الجرد <a href="#/sale">سجّل بيعها</a>، والنقص يتعدل لحاله.</div>` : ''}
          ${s.free.length ? `<div class="note warn">اكتب سعر ${esc(few(s.free))}، حتى تنحسب قيمة نقصها بالجرد الجاي.</div>` : ''}
          ${list('مواد ناقصة', s.short, row)}
          ${s.kitchen.length ? `${list('سحب المطبخ أكثر من البيع', s.kitchen, l => `<button class="row" data-l="${c.lines.indexOf(l)}"><div class="main"><b>${esc(l.name)}</b><span>انسحب ${n(l.kitchen)} · البيع يحتاج ${n(l.need)} ${esc(l.unit)}</span></div>
            <div class="end"><b class="num diff-neg">+${fmt(extra(l))}</b><span class="small muted num">${+l.cost ? money(extra(l) * l.cost) : 'بدون سعر'}</span></div></button>`)}
            <p class="small muted" style="margin:0">هاي مو ناقصة من المخزن. ممكن الزايد بعده بالمطبخ، أو أكو بيع ما انسجل، أو كمية الوصفة أقل من الحقيقي.</p>` : ''}
          ${list('مواد زايدة', s.over, row)}
          ${top.length ? '<p class="small muted" style="margin:0">اضغط على المادة حتى تشوف منين جا رقمها.</p>' : ''}
          <button class="btn ghost block" id="cnt-xl">تنزيل Excel</button></div>`;
        $$('[data-l]').forEach(b => b.onclick = () => why(c.lines[b.dataset.l], streak(counts, c, c.lines[b.dataset.l].item_id)));
        $('#cnt-xl').onclick = () => saveFile(fileName('جرد'), window.MKExport.xlsx([{ name: 'الجرد', rows: [
          ['المادة', 'الوحدة', 'آخر جرد', 'استلام', 'بيع', 'سحب بالإيد', 'تالف', 'تصحيح', 'المفروض', 'الموجود', 'الفرق', 'قيمة الفرق (د.ع)', 'سحب المطبخ', 'البيع يحتاج'],
          ...c.lines.map(l => { const old = l.start == null, v = x => old ? null : r3(x); return [l.name, l.unit, l.since ? +l.start : null, v(l.in), old ? null : r3(+l.sold + (+l.late || 0)), v(l.out), v(l.waste), v(l.fix), due(l), +l.actual, diff(l), Math.round(value(l)), +l.need ? r3(l.kitchen) : null, +l.need ? r3(l.need) : null]; })] }]));
      } catch (e) { failBox(e); }
    }

    // منين جا الرقم، وشنو السبب الأقرب
    function why(l, times) {
      const d = diff(l), rows = steps(l), n = v => num(fmt(v)), line = (a, b, cls = '') => `<div class="row" style="cursor:default"><div class="main"><span>${a}</span></div><b class="${cls}">${b}</b></div>`;
      const tips = [];
      if (d < 0 && times > 1) tips.push(`ناقصة بآخر ${times === 2 ? 'جردين' : num(times) + ' جرودات'} ورا بعض.`);
      if (rows.length && !l.since && d) tips.push('هذا أول جرد لهاي المادة، فالفرق ممكن يكون من كمية البداية.');
      if (d < 0 && l.need - l.kitchen > 0.0005) tips.push(`البيع يحتاج ${n(l.need)} ${esc(l.unit)}، والمسحوب للمطبخ ${n(l.kitchen)} بس. غالباً أكو سحب ما انسجل.`);
      if (d > 0 && +l.sold > 0 && +l.kitchen > 0) tips.push('هاي المادة تنقص ويه البيع وتنسحب للمطبخ هم. طفّيها بصفحة تسجيل البيع حتى ما تنقص مرتين.');
      sheet(`<h3>${esc(l.name)}</h3>
        <div class="list" style="margin-bottom:12px">${rows.map(([t, v], i) => line(t, num((v > 0 && !(l.since && !i) ? '+' : '') + fmt(v)))).join('')}
          ${line('<b>المفروض يبقى</b>', `${n(due(l))} ${esc(l.unit)}`)}${line('<b>الموجود فعلاً</b>', `${n(l.actual)} ${esc(l.unit)}`)}
          ${d ? line(`<b>${d < 0 ? 'النقص' : 'الزيادة'}</b>`, `${n(Math.abs(d))} ${esc(l.unit)}${value(l) ? ' · ' + num(money(Math.abs(value(l)))) : ''}`, d < 0 ? 'diff-neg' : 'diff-pos') : line('مطابق', '✓')}</div>
        ${tips.map(t => `<div class="note warn" style="margin-bottom:12px">${t}</div>`).join('')}
        ${d < 0 ? '<p class="small muted" style="margin:0 0 12px">الأسباب المعتادة: بيع أو تالف ما انسجل، أو كمية الوصفة أقل من الحقيقي، أو سرقة.</p>' : ''}
        <a class="btn ghost block" href="#/item/${l.item_id}">شوف حركات المادة</a>`);
    }

    /* ================= الموظف: يعد من موبايله ويدز للمدير ================= */
    const nItems = RQ.nItems, info = () => MKS.staffInfo(), skey = () => 'mk-scount-' + S.staff.sid, sentKey = () => 'mk-scount-sent-' + S.staff.sid;
    // المسودة تبقى بالموبايل: at وقت عد كل مادة، حتى السيرفر يحسب اللي تحرك بعدها
    const draft = () => store.get(skey(), null) || { client_id: uuid(), lines: {} };
    const STATE = { pending: ['warn', 'ينتظر'], approved: ['ok', 'وافق'], rejected: ['bad', 'انرفض'] };
    const button = () => {
      if (!info()?.count) return '';
      const n = Object.keys(draft().lines).length, wait = info().my_counts.some(c => c.status === 'pending') || waiting().length;
      return `<a class="btn ghost block" href="#/s/count">${I.count} ${n ? 'كمّل الجرد' : 'الجرد'}${wait ? ' <span class="pill warn">ينتظر</span>' : ''}</a>`;
    };
    function drawMine() {
      const box = $('#sc-mine'); if (!box || !info()) return;
      const list = info().my_counts, wait = waiting(), n = list.filter(c => c.status === 'pending').length + wait.length;
      const row = (when, body, end) => `<div class="row" style="cursor:default"><div class="main"><b>${when}</b>${body}</div>${end}</div>`, x = id => `<button type="button" class="btn ghost sm" data-cx="${id}">الغيه</button>`;
      box.innerHTML = !list.length && !wait.length ? '' : `<div class="list"><details class="fold" ${n || $('details', box)?.open ? 'open' : ''}><summary><div class="main"><b>جرودي</b><span>${n ? 'ينتظر جواب المدير' : `آخر جرد: ${list[0].status === 'approved' ? 'وافق المدير' : 'انرفض'}`}</span></div>${n ? `<span class="pill warn num">${n}</span>` : ''}</summary>
        ${wait.map(m => row(ago(m.at), `<span>${esc(m.name)} · بانتظار النت</span>`, x(m.client_id))).join('')}
        ${list.map(c => row(ago(c.at), `<span>${nItems(c.n)}</span>${c.reason ? `<span>المدير: ${esc(c.reason)}</span>` : ''}`, c.status === 'pending' ? x(c.id) : `<span class="pill ${STATE[c.status][0]}">${STATE[c.status][1]}</span>`)).join('')}</details></div>`;
      $$('[data-cx]', box).forEach(b => b.onclick = async () => {
        const id = b.dataset.cx, cid = list.find(c => c.id === id)?.client_id || id, sent = store.get(sentKey(), null);
        if (!await undo(id, 'هذا الجرد', { more: 'المدير بعده ما جاوب عليه. أرقامك ترجعلك حتى تعدلها.' })) return;
        // الأرقام ترجع، حتى يصلح الغلط وما يعد من جديد
        if (sent?.client_id === cid && !Object.keys(draft().lines).length) { store.set(skey(), { ...sent, client_id: uuid() }); store.del(sentKey()); }
        if (location.hash === '#/s/count') staffPage();
      });
    }
    const find = code => {
      const it = findByCode(S.sItems, code), inp = it && $(`[data-sc="${it.id}"]`);
      if (!inp) return toast('هذا الكود مو لمادة من هذا المخزن. بلّغ المدير', 'danger');
      const q = $('#sc-q'); q.value = ''; pick(0);
      inp.scrollIntoView({ block: 'center' }); inp.focus(); inp.select();
    };
    let depot = 0; const pick = n => { depot = n; $$('[data-ds]').forEach(b => b.classList.toggle('on', +b.dataset.ds === n)); $('#sc-q').oninput(); };
    async function staffPage() {
      try { await Promise.all([sync(), RQ.refresh()]); } catch (e) { if (e.expired) return window.UI.onExpired(); if (!info() || !S.sItems?.length) { $('#main').innerHTML = `<div class="err">${esc(e.message)}</div>`; return; } }
      if (location.hash !== '#/s/count' || !S.staff) return;
      if (!info()?.count) { $('#main').innerHTML = '<div class="card empty">الجرد مو مفتوح إلك. راجع المدير.</div>'; return; }
      const d = draft(), groups = {}, key = skey(), save = () => Object.keys(d.lines).length || d.note ? store.set(key, d) : store.del(key);
      Object.keys(d.lines).forEach(id => { if (!S.sItems.some(i => i.id === id)) delete d.lines[id]; });
      const names = info().stores, depots = [...new Set(S.sItems.map(i => i.store || 1))].sort();
      [...S.sItems].sort((a, b) => (a.store || 1) - (b.store || 1)).forEach(i => { const k = (i.store || 1) + i.category; (groups[k] = groups[k] || []).push(i); });
      const had = Object.values(d.lines), from = had.length && Math.min(...had.map(l => l.at));
      $('#main').innerHTML = `<div class="stack">
        <div class="note">عدّ الموجود فعلاً واكتبه. المادة اللي ما عدّيتها اتركها فارغة. من تخلص، دزه للمدير يوافق عليه.</div>
        <div id="sc-mine"></div>
        ${had.length ? `<div class="note banner"><span>أرقامك محفوظة من ${ago(from)}: ${nItems(had.length)}</span><button type="button" class="btn ghost sm" id="sc-new">ابدي من جديد</button></div>` : ''}
        <div class="banner"><div class="search" style="flex:1">${I.search}<input class="input" id="sc-q" placeholder="دوّر على مادة…" autocomplete="off"></div><button type="button" class="btn ghost" id="sc-scan" aria-label="مسح QR">📷</button></div>
        ${depots.length > 1 ? `<div class="seg depots">${[0, ...depots].map(n => `<button type="button" data-ds="${n}">${n ? esc(storeName(n, names)) : 'الكل'}</button>`).join('')}</div>` : ''}
        ${Object.values(groups).map(list => `<section data-g="${list[0].store || 1}"><div class="section-h" style="margin:4px 0 8px"><h2>${depots.length > 1 ? esc(storeName(list[0].store, names)) + ' · ' : ''}${esc(list[0].category)}</h2></div><div class="list">${list.map(i => `
          <label class="count-row" data-name="${esc(i.name)}"><div><b>${esc(i.name)}</b><div class="small muted">${esc(i.unit)}</div></div>
          <input class="input num" type="number" inputmode="decimal" min="0" step="any" data-sc="${i.id}" value="${esc(d.lines[i.id]?.v ?? '')}" placeholder="الموجود"></label>`).join('')}</div></section>`).join('') || '<div class="empty">ماكو مواد</div>'}
        <div class="empty" id="sc-none" style="display:none">ماكو مادة بهذا الاسم</div>
        <label class="f">ملاحظة للمدير <small>(اختياري)</small><input class="input" id="sc-n" maxlength="200" value="${esc(d.note || '')}"></label>
        <div class="save-bar low" id="sc-bar"><button type="button" class="btn block" id="sc-go"></button></div></div>`;
      const bad = i => i.validity.badInput || (i.value !== '' && !(+i.value >= 0 && +i.value <= 1e7));
      const count = () => { const n = Object.keys(d.lines).length; $('#sc-bar').style.display = n ? '' : 'none'; $('#sc-go').textContent = `دز الجرد للمدير (${nItems(n)})`; };
      drawMine(); count();
      $$('[data-sc]').forEach(i => i.oninput = () => { if (i.value === '' || bad(i)) delete d.lines[i.dataset.sc]; else d.lines[i.dataset.sc] = { v: i.value, at: Date.now() }; save(); count(); });
      $('#sc-n').oninput = () => { d.note = $('#sc-n').value.trim(); save(); };
      $('#sc-q').oninput = () => { $('#sc-none').style.display = seek($('#sc-q').value, depot) || !S.sItems.length ? 'none' : ''; };
      $$('[data-ds]').forEach(b => b.onclick = () => pick(+b.dataset.ds)); pick(depots.length > 1 && depots.includes(depot) ? depot : 0);
      $('#sc-scan').onclick = async () => { const c = await scanBarcode(); if (c) find(c); };
      $('#sc-new') && ($('#sc-new').onclick = async () => { if (await confirmBox('تمسح الأرقام وتبدي من جديد؟', 'امسحها', true, '', 'لا')) { store.del(key); staffPage(); } });
      $('#sc-go').onclick = async () => {
        const wrong = $$('[data-sc]').find(bad);
        if (wrong) { $('#sc-q').value = ''; pick(0); wrong.focus(); return toast('هذا الرقم غير صحيح', 'danger'); }
        const lines = Object.entries(d.lines).map(([item_id, l]) => ({ item_id, actual: +l.v, at: l.at })), rest = S.sItems.length - lines.length;
        if (!await confirmBox(`تدز جرد ${nItems(lines.length)} للمدير؟`, 'دزه', false, rest ? `${nItems(rest)} ما عدّيتها، تبقى مثل ما هي.` : 'عدّيت كل المواد 👌')) return;
        busy($('#sc-go'), async () => {
          const r = await send({ client_id: d.client_id, type: 'count', lines, note: d.note, at: Date.now(), name: `جرد ${nItems(lines.length)}`, sid: S.staff.sid, who: S.staff.name });
          store.set(sentKey(), d); store.del(key);
          toast(r === 'sent' ? 'وصل جردك للمدير ✓ يوصلك جوابه' : r === 'busy' ? 'السيرفر مشغول — انحفظ الجرد وراح ينرسل تلقائياً' : 'ماكو إنترنت — انحفظ الجرد وراح ينرسل أول ما يرجع النت', r === 'sent' ? 'ok' : '');
          go('#/s');
        });
      };
    }

    /* ================= المدير: يشوف جرد الموظف ويوافق ================= */
    const pending = async () => !on('count') ? [] : API.staffCounts(rid()).catch(() => []);
    const card = list => !list?.length ? '' : `<a class="note warn banner" href="#/counted${list.length === 1 ? '/' + list[0].id : ''}" style="margin-bottom:12px;text-decoration:none"><span><b>📋 ${list.length === 1 ? `${esc(list[0].actor_name)} كمّل جرد` : `${list.length === 2 ? 'جردين' : list.length + ' جرودات'} من الموظفين`}</b><br>ينتظر موافقتك</span><b>شوف</b></a>`;
    const SKIP = { gone: 'انحذفت من المخزن', unit: 'تغيرت وحدتها بعد العد', counted: 'انجردت مرة ثانية بعد هذا العد' };
    let kept = {}; // تعديلات المدير على الجرد المفتوح، حتى ما تضيع إذا طلع ورجع: { id, vals, before }

    routes.counted = async id => {
      shell('home', '<div class="empty">لحظة…</div>', { back: '#/home', title: 'جرد الموظف' });
      try {
        if (!id) {
          const list = await API.staffCounts(rid());
          if (location.hash !== '#/counted') return;
          if (list.length === 1) return location.replace('#/counted/' + list[0].id);
          $('#main').innerHTML = list.length ? `<div class="list">${list.map(c => `<a class="row" href="#/counted/${c.id}"><div class="main"><b>${esc(c.actor_name)}</b><span>${ago(c.created_at)}</span></div><span class="pill warn">ينتظرك</span></a>`).join('')}</div>`
            : '<div class="stack"><div class="card empty">ماكو جرد ينتظر موافقتك 👌</div><a class="btn ghost block" href="#/count">شوف الجرودات السابقة</a></div>';
          return;
        }
        const [c, forgot] = await Promise.all([API.staffCountOf(id), unsold(), loadItems(true)]);
        if (location.hash !== '#/counted/' + id) return;
        if (c.status !== 'pending') {
          if (c.count_id) return location.replace('#/count/' + c.count_id);
          $('#main').innerHTML = `<div class="card empty">${c.status === 'rejected' ? `${esc(c.decided_by || 'المدير')} رفض هذا الجرد${c.reason ? `: ${esc(c.reason)}` : ''}` : 'هذا الجرد انحسم من قبل'}</div>`; return;
        }
        if (kept.id !== id) kept = { id, vals: {}, before: null };
        const w = canWrite(), live = c.lines.filter(l => !l.skip), out = c.lines.filter(l => l.skip), n = v => num(fmt(v)), who = esc(c.actor_name);
        const cost = l => itemCost(S.items.find(i => i.id === l.item_id)), val = l => kept.vals[l.item_id] ?? +l.actual, st = l => settle(l, val(l), kept.before);
        const asksSold = live.some(l => r3(l.sold));
        const sub = l => {
          if (val(l) === '') return '<span class="muted">ما تنحسب بهذا الجرد</span>';
          const { rest, d } = st(l), mv = r3(rest - val(l)), v = Math.abs(d) * cost(l);
          return `${mv ? `<span class="muted">بعد العد ${mv < 0 ? 'نقص' : 'زاد'} ${n(Math.abs(mv))}، فالموجود ${n(rest)}</span><br>` : ''}<span class="muted">بالنظام ${n(l.stock)} ${esc(l.unit)}</span> · ${d ? `<b class="${d < 0 ? 'diff-neg' : 'diff-pos'}">${d < 0 ? 'ناقص' : 'زايد'} ${n(Math.abs(d))}</b>${v ? ` <span class="muted">(${num(money(v))})</span>` : ''}` : '<span class="muted">مطابق</span>'}`;
        };
        const row = l => `<label class="count-row"><div><b>${esc(l.name)}</b><div class="small" data-sub="${l.item_id}">${sub(l)}</div></div><input class="input num" type="number" inputmode="decimal" min="0" step="any" data-v="${l.item_id}" value="${esc(val(l))}" placeholder="—" ${w ? '' : 'disabled'} aria-label="اللي عدّه من ${esc(l.name)}"></label>`;
        const hero = () => {
          const a = live.filter(l => val(l) !== '').map(l => ({ l, d: st(l).d })), lost = a.filter(x => x.d < 0), sum = lost.reduce((s, x) => s - x.d * cost(x.l), 0);
          return `<span class="lbl">${who} · ${ago(c.created_at)}</span><span class="big">${sum ? num(money(sum)) : lost.length ? `${num(lost.length)} ناقصة` : 'ماكو نقص 👌'}</span>
            <span class="lbl">${sum ? 'قيمة النقص · ' : ''}${[[sum ? lost.length : 0, 'ناقصة'], [a.filter(x => x.d > 0).length, 'زايدة'], [a.filter(x => !x.d).length, 'مطابقة']].filter(x => x[0]).map(x => `${num(x[0])} ${x[1]}`).join(' · ')}</span>`;
        };
        const draw = () => {
          const by = (a, b) => Math.abs(st(b).d) * cost(b) - Math.abs(st(a).d) * cost(a) || Math.abs(st(b).d) - Math.abs(st(a).d);
          const off = live.filter(l => val(l) === '' || st(l).d).sort((a, b) => val(a) === '' ? 1 : val(b) === '' ? -1 : by(a, b)), same = live.filter(l => !off.includes(l));
          $('#main').innerHTML = `<div class="stack">
            <div class="hero" id="cd-h">${hero()}</div>
            ${c.note ? `<div class="note">${esc(c.note)}</div>` : ''}
            ${forgot && w && on('sales') ? `<div class="note warn banner"><span>بيع ${forgot} بعده ما مسجل. إذا بعت، سجّله أول حتى ما يطلع نقص مو حقيقي.</span><a class="btn sm" href="#/sale">سجّل البيع</a></div>` : ''}
            ${asksSold && w ? `<section class="card stack" id="cd-q"><b>انسجل بيع بعد ما عدّ ${who}. هذا البيع چان قبل العد لو بعده؟</b><div class="seg"><button type="button" data-b="1">قبل العد</button><button type="button" data-b="0">بعد العد</button></div><span class="small muted">حتى ما تنقص مواده مرتين.</span></section>` : ''}
            ${w && live.length ? `<div class="note">الأرقام بالمربعات هي اللي عدّها ${who}. تگدر تصلح أي رقم، أو تمسحه حتى ما تنحسب المادة.</div>` : ''}
            ${off.length ? `<div class="section-h" style="margin:4px 0 0"><h2>تختلف عن النظام (${off.length})</h2></div><div class="list">${off.map(row).join('')}</div>` : ''}
            ${same.length ? `<div class="list"><details class="fold" ${off.length ? '' : 'open'}><summary><div class="main"><b>مطابقة للنظام</b></div><span class="pill ok num">${same.length}</span></summary>${same.map(row).join('')}</details></div>` : ''}
            ${out.length ? `<div class="section-h" style="margin:4px 0 0"><h2>ما تنحسب</h2></div><div class="list">${out.map(l => `<div class="row" style="cursor:default"><div class="main"><b>${esc(l.name)}</b><span>عدّها ${n(l.actual)} ${esc(l.unit)} · ${SKIP[l.skip]}</span></div></div>`).join('')}</div>` : ''}
            ${w ? `<div class="save-bar low"><div class="row2">${live.length ? '<button type="button" class="btn" id="cd-y">وافق واحفظ</button>' : ''}<button type="button" class="btn ghost" id="cd-n">ارفض</button></div></div>` : ''}</div>`;
          $$('[data-b]').forEach(b => { const on = kept.before === (b.dataset.b === '1'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.onclick = () => { kept.before = b.dataset.b === '1'; draw(); }; });
          $$('[data-v]').forEach(i => i.oninput = () => {
            const l = live.find(x => x.item_id === i.dataset.v);
            if (i.validity.badInput || +i.value < 0) return;
            kept.vals[l.item_id] = i.value; $(`[data-sub="${l.item_id}"]`).innerHTML = sub(l); $('#cd-h').innerHTML = hero();
          });
          const fail = e => { toast(e.message, 'danger'); if (/انحسم|غير موجود/.test(e.message) && location.hash === '#/counted/' + id) routes.counted(id); };
          $('#cd-n') && ($('#cd-n').onclick = () => RQ.refuse(`ترفض جرد ${c.actor_name}؟`, async why => {
            try { await API.decideCount(id, false, null, why); } catch (e) { closeSheet(); return fail(e); }
            kept = {}; closeSheet(); toast('انرفض الجرد، والموظف يوصله جوابك', 'ok'); go('#/home');
          }));
          $('#cd-y') && ($('#cd-y').onclick = async () => {
            const wrong = $$('[data-v]').find(i => i.validity.badInput || +i.value < 0 || +i.value > 1e7);
            if (wrong) { wrong.closest('details')?.setAttribute('open', ''); wrong.focus(); return toast('هذا الرقم غير صحيح', 'danger'); }
            if (asksSold && kept.before === null) { $('#cd-q').scrollIntoView({ block: 'center' }); return toast('اختار أول: البيع چان قبل العد لو بعده؟', 'danger'); }
            const lines = live.map(l => ({ item_id: l.item_id, actual: val(l) === '' ? null : +val(l) })), k = lines.filter(l => l.actual !== null).length;
            if (!k) return toast('ما بقت مادة تنحسب. اكتب رقم لمادة وحدة، أو ارفض الجرد', 'danger');
            if (!await confirmBox(`توافق على جرد ${nItems(k)}؟`, 'وافق', false, 'الرصيد بالنظام يصير مثل الموجود فعلاً.')) return;
            busy($('#cd-y'), async () => {
              let res; try { res = await API.decideCount(id, true, lines, null, kept.before); } catch (e) { return fail(e); }
              kept = {}; S.itemsAt = 0; toast('انحفظ الجرد ✓', 'ok'); go('#/count/' + res);
            });
          });
        };
        draw();
      } catch (e) { failBox(e); }
    };
    return { button, drawMine, find, staffPage, pending, card, plan, dueCard };
  };
})();
