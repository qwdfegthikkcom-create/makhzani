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
  window.MKCount = { due, diff, value, extra, split, streak, steps, gaps };

  /* ---------- الصفحات ---------- */
  window.MKCounts = function (ctx) {
    const { on, $, $$, S, API, routes, esc, fmt, money, uuid, store, rid, go, shell, sheet, confirmBox, busy, toast, failBox, canWrite, loadItems, saveFile, fileName, isoDay, dayText, dateStr } = ctx;
    const key = () => 'mk-count-' + rid(), num = v => `<span class="num">${v}</span>`, few = a => a.length > 4 ? a.slice(0, 4).join('، ') + ' وغيرها' : a.join('، ');
    const shift = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10), dayOf = t => isoDay(new Date(t));

    routes.count = async open => {
      if (open) return result(open);
      shell('more', '<div class="empty">لحظة…</div>', { back: '#/more', title: 'جرد المخزن' });
      try {
        // بعد نص الليل وقبل بداية الدوام: اليوم بعده مال أمس
        const early = new Date().toTimeString().slice(0, 5) < String(S.rest.work_start).slice(0, 5), day = shift(isoDay(), early ? -1 : 0);
        const [past, sold] = await Promise.all([API.counts(rid()), API.soldDays(rid(), shift(day, -7), isoDay()), loadItems(true)]);
        if (location.hash !== '#/count') return; // المستخدم طلع قبل ما تكمل
        const items = S.items.filter(i => !i.archived), draft = store.get(key(), {}), groups = {};
        items.forEach(i => (groups[i.category] = groups[i.category] || []).push(i));
        const forgot = sold.length > 0 && !sold.some(d => d >= day);
        $('#main').innerHTML = `<div class="note" style="margin-bottom:12px">عدّ الموجود فعلاً بالمخزن واكتبه. المواد اللي تتركها فارغة ما تنحسب. النظام يطلعلك الناقص وقيمته.</div>
          ${forgot && canWrite() && on('sales') ? `<div class="note warn banner" style="margin-bottom:12px"><span>بيع ${early ? 'أمس' : 'اليوم'} بعده ما مسجل. إذا بعت، سجّله قبل الجرد حتى ما يطلع نقص مو حقيقي.</span><a class="btn sm" href="#/sale">سجّل البيع</a></div>` : ''}
          <form id="cf">${Object.entries(groups).map(([g, list]) => `<div class="section-h"><h2>${esc(g)}</h2></div><div class="list">${list.map(i => `
            <div class="count-row"><div><b>${esc(i.name)}</b><div class="small muted">بالنظام: ${num(fmt(i.stock))} ${esc(i.unit)}</div></div>
            <input class="input num" type="number" inputmode="decimal" min="0" step="any" data-c="${i.id}" value="${esc(draft[i.id] ?? '')}" placeholder="الموجود" aria-label="الموجود من ${esc(i.name)}"></div>`).join('')}</div>`).join('') || '<div class="empty">ضيف مواد أولاً</div>'}
          ${items.length && canWrite() ? `<label class="f" style="margin-top:14px">ملاحظة <small>(اختياري)</small><input class="input" id="c-note" maxlength="120"></label><button class="btn block" style="margin-top:14px" id="c-go">حفظ الجرد</button>` : ''}
          </form>
          ${past.length ? `<div class="section-h"><h2>جرودات سابقة</h2></div><div class="list">${past.map(c => { const s = split(c); return `<a class="row" href="#/count/${c.id}"><div class="main"><b>${dateStr(c.created_at)}</b><span>${esc(c.actor_name)}${c.note ? ' · ' + esc(c.note) : ''}</span></div>
            <div class="end">${s.short.length ? `<b class="num diff-neg">${s.lost ? money(s.lost) : ''}</b><span class="pill bad">${s.short.length} ناقصة</span>` : `<span class="pill ok">ماكو نقص</span>`}</div></a>`; }).join('')}</div>` : ''}`;
        $$('[data-c]').forEach(inp => inp.oninput = () => { const d = store.get(key(), {}); if (inp.value === '') delete d[inp.dataset.c]; else d[inp.dataset.c] = inp.value; store.set(key(), d); });
        let id = null, sent = null;
        $('#cf').onsubmit = async e => {
          e.preventDefault();
          const lines = $$('[data-c]').filter(i => i.value !== '').map(i => ({ item_id: i.dataset.c, actual: +i.value }));
          if (!lines.length) return toast('اكتب الموجود لمادة وحدة على الأقل', 'danger');
          const minus = lines.find(l => !(l.actual >= 0));
          if (minus) return toast(`الموجود من ${S.items.find(i => i.id === minus.item_id).name} غير صحيح`, 'danger');
          const note = $('#c-note').value.trim();
          if (!await confirmBox(`حفظ الجرد لـ ${lines.length} مادة؟`, 'حفظ', false, forgot ? `بيع ${early ? 'أمس' : 'اليوم'} بعده ما مسجل، فممكن يطلع نقص مو حقيقي.` : 'الرصيد بالنظام يصير مثل الموجود فعلاً.')) return;
          busy($('#c-go'), async () => {
            // نفس الرقم لنفس الأعداد، حتى إذا انقطع النت الجرد ما ينسجل مرتين
            const now = JSON.stringify([lines, note]);
            if (now !== sent) { id = uuid(); sent = now; }
            const res = await API.stockCount(rid(), lines, note, id);
            store.del(key()); S.itemsAt = 0; toast('انحفظ الجرد ✓', 'ok'); go('#/count/' + res.id);
          });
        };
      } catch (e) { failBox(e); }
    };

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
          <div class="hero"><span class="lbl">${dateStr(c.created_at)} · ${esc(c.actor_name)}</span>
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
  };
})();
