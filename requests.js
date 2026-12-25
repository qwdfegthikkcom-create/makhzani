/* مخزني — طلبات المطبخ: الموظف يجمع المواد ويدز طلب، والمدير يوافق أو يرفض. المخزن ينقص بالسيرفر وقت الموافقة (owner_decide_request) */
window.MKRequests = function (ctx) {
  'use strict';
  const { on, $, $$, S, API, routes, esc, fmt, uuid, store, rid, go, shell, sheet, closeSheet, busy, toast, beep, failBox, canWrite, loadItems, dateStr, ago, MKS, send, waiting, sync, redraw, undo } = ctx;
  const nItems = n => n === 1 ? 'مادة وحدة' : n === 2 ? 'مادتين' : n + (n < 11 ? ' مواد' : ' مادة');
  // given: الكمية اللي وافق عليها المدير، تنكتب بعد الموافقة بس
  const lineText = l => l.given === undefined || +l.given === +l.qty ? `${l.name} ${fmt(l.qty)} ${l.unit}` : +l.given ? `${l.name} ${fmt(l.given)} من ${fmt(l.qty)} ${l.unit}` : `${l.name} (ما وافق عليها)`;
  const text = q => q.lines.map(lineText).join('، ');
  const STATE = { pending: ['warn', 'ينتظر'], approved: ['ok', 'وافق'], rejected: ['bad', 'انرفض'] };
  const pill = q => { const [k, t] = STATE[q.status]; return `<span class="pill ${k}">${q.status === 'approved' && q.lines.some(l => +l.given < +l.qty) ? 'وافق على قسم' : t}</span>`; };

  /* ================= الموظف ================= */
  const info = () => MKS.staffInfo(), asks = () => !!info()?.ask, key = () => 'mk-ask-' + S.staff.sid;
  const draft = () => store.get(key(), null) || { client_id: uuid(), lines: {} };
  const basket = () => draft().lines;
  function put(id, qty) {
    const d = draft(); if (qty > 0) d.lines[id] = qty; else delete d.lines[id];
    if (Object.keys(d.lines).length) store.set(key(), d); else store.del(key());
  }
  const picked = () => Object.entries(basket()).map(([id, qty]) => ({ it: S.sItems.find(i => i.id === id), qty })).filter(x => x.it);
  const bar = () => { const n = picked().length; return n ? `<div class="save-bar low"><button type="button" class="btn block" id="rq-go">دز الطلب للمدير (${nItems(n)})</button></div>` : ''; };

  // طلباتي: سطر واحد مطوي، ينفتح إذا يريد يشوفها
  let open = false;
  function mine() {
    const list = info().asks, wait = waiting(), n = list.filter(q => q.status === 'pending').length + wait.length;
    if (!list.length && !wait.length) return '';
    const row = (when, body, end) => `<div class="row" style="cursor:default"><div class="main"><b>${when}</b>${body}</div>${end}</div>`;
    return `<div class="list"><details class="fold" id="rq-mine" ${open ? 'open' : ''}><summary><div class="main"><b>طلباتي</b><span>${n ? 'ينتظر جواب المدير' : `آخر طلب: ${list[0].status === 'approved' ? 'وافق المدير' : 'انرفض'}`}</span></div>${n ? `<span class="pill warn num">${n}</span>` : ''}</summary>
      ${wait.map(m => row(ago(m.at), `<span>${esc(m.name)}</span><span>بانتظار النت</span>`, `<button type="button" class="btn ghost sm" data-ua="${m.client_id}">الغيه</button>`)).join('')}
      ${list.map(q => row(ago(q.at), `<span>${esc(text(q))}</span>${q.reason ? `<span>المدير: ${esc(q.reason)}</span>` : ''}`, q.status === 'pending' ? `<button type="button" class="btn ghost sm" data-ua="${q.id}">الغيه</button>` : pill(q))).join('')}</details></div>`;
  }
  function bind() {
    $('#rq-mine')?.addEventListener('toggle', e => { open = e.target.open; });
    $('#rq-go') && ($('#rq-go').onclick = review);
    $$('#rq-mine [data-ua]').forEach(b => b.onclick = () => undo(b.dataset.ua, 'هذا الطلب', { more: 'المدير بعده ما جاوب عليه.' }));
  }
  function review() {
    const d = draft(), list = picked();
    if (!list.length) return redraw();
    sheet(`<h3>طلبك من المخزن</h3>
      <div class="list">${list.map(({ it, qty }) => `<div class="row" style="cursor:default"><div class="main"><b>${esc(it.name)}</b></div><b class="num">${fmt(qty)} <small>${esc(it.unit)}</small></b><button type="button" class="icon-btn" data-rm="${it.id}" aria-label="شيل ${esc(it.name)}">✕</button></div>`).join('')}</div>
      <label class="f" style="margin-top:12px">ملاحظة للمدير <small>(اختياري)</small><input class="input" id="rq-n" maxlength="200" value="${esc(d.note || '')}"></label>
      <button class="btn block" id="rq-send" style="margin-top:14px">دز الطلب</button>`, el => {
      const keep = () => { const x = draft(); x.note = $('#rq-n', el).value.trim(); store.set(key(), x); };
      $$('[data-rm]', el).forEach(b => b.onclick = () => { keep(); put(b.dataset.rm, 0); redraw(); picked().length ? review() : closeSheet(); });
      $('#rq-n', el).onchange = keep;
      $('#rq-send', el).onclick = () => busy($('#rq-send', el), async () => {
        keep();
        const now = draft(), lines = picked();
        const r = await send({ client_id: now.client_id, type: 'ask', lines: lines.map(({ it, qty }) => ({ item_id: it.id, qty })), note: now.note, at: Date.now(),
          name: lines.map(({ it, qty }) => `${it.name} ${fmt(qty)} ${it.unit}`).join('، '), sid: S.staff.sid, who: S.staff.name });
        store.del(key()); closeSheet();
        toast(r === 'sent' ? 'وصل طلبك للمدير ✓ يطلعلك جوابه هنا' : r === 'busy' ? 'السيرفر مشغول — انحفظ الطلب وراح ينرسل تلقائياً' : 'ماكو إنترنت — انحفظ الطلب وراح ينرسل أول ما يرجع النت', r === 'sent' ? 'ok' : '');
        if (r === 'sent') await refresh().catch(() => {});
        redraw();
      });
    });
  }
  // يجيب صلاحيات الموظف وطلباته وجروده، وينبهه إذا المدير جاوب على شي چان ينتظر
  const all = () => [...(info()?.asks || []), ...(info()?.my_counts || [])], waits = () => all().filter(q => q.status === 'pending');
  async function refresh() {
    const sid = S.staff.sid, was = waits().map(q => q.id);
    await MKS.staffLoad();
    if (S.staff?.sid !== sid) return;
    const done = all().filter(q => q.status !== 'pending' && was.includes(q.id));
    for (const q of done) {
      const yes = q.status === 'approved', what = q.lines ? 'طلبك' : 'جردك', body = q.lines ? text(q) : yes ? `انحفظ جرد ${nItems(q.n)}` : 'عدّ من جديد';
      toast(yes ? body : (q.reason || body), yes ? 'ok' : 'danger', yes ? `وافق المدير على ${what} ✓` : `المدير رفض ${what}`);
      beep(yes ? 'warning' : 'danger');
    }
    if (done.some(q => q.status === 'approved')) await sync();
    return done.length > 0;
  }
  // طول ما اكو طلب ينتظر نسأل كل نص دقيقة، وأول ما يرجع يفتح التطبيق
  const poll = () => {
    if (S.mode !== 'staff' || !S.staff || document.hidden || !navigator.onLine || !waits().length) return;
    refresh().then(ch => ch && redraw(), e => { if (e.expired) window.UI.onExpired(); });
  };
  setInterval(poll, 30000);
  document.addEventListener('visibilitychange', poll);

  /* ================= المدير ================= */
  const pending = async () => !on('requests') ? [] : API.requests(rid(), { status: 'pending', limit: 100 }).catch(() => []);
  const card = list => !list?.length ? '' : `<a class="note warn banner" href="#/requests" style="margin-bottom:12px;text-decoration:none"><span><b>🙋 ${list.length === 1 ? `${esc(list[0].actor_name)} يطلب مواد` : `${list.length === 2 ? 'طلبين' : list.length + ' طلبات'} من المطبخ`}</b><br>${esc(list.length === 1 ? text(list[0]) : [...new Set(list.map(q => q.actor_name))].join('، '))}</span><b>شوف</b></a>`;
  // رفض الموظف مع سبب اختياري، للطلب وللجرد
  const refuse = (title, done) => sheet(`<h3>${esc(title)}</h3><form class="stack" id="rj"><label class="f">السبب <small>(اختياري، يشوفه الموظف)</small><input class="input" id="rj-r" maxlength="200"></label><button class="btn danger block" id="rj-go">ارفض</button></form>`, el => {
    $('#rj', el).onsubmit = e => { e.preventDefault(); busy($('#rj-go', el), () => done($('#rj-r', el).value.trim())); };
  });
  const editing = () => /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '') || !!$('.backdrop');
  let edits = {}; // الكميات اللي غيرها المدير وبعده ما وافق: طلب ← مادة ← كمية

  routes.requests = async id => {
    shell('home', '<div class="empty">لحظة…</div>', { back: '#/home', title: 'طلبات المطبخ' });
    try {
      const [wait, old, one] = await Promise.all([API.requests(rid(), { status: 'pending', limit: 100 }), API.requests(rid(), { status: 'done', limit: 30 }), id ? API.requests(rid(), { id }) : [], loadItems(true)]);
      if (!/^#\/requests/.test(location.hash)) return;
      const w = canWrite(), item = l => S.items.find(i => i.id === l.item_id), val = (q, l) => edits[q.id]?.[l.item_id] ?? +l.qty;
      const sub = (q, l) => { const it = item(l), few = it && +val(q, l) > +it.stock; return `<div class="small ${few ? 'diff-neg' : 'muted'}">طلب <span class="num">${fmt(l.qty)}</span> ${esc(l.unit)} · ${it ? `الموجود <span class="num">${fmt(it.stock)}</span>${few ? ' بس' : ''}` : 'ما بقت بالمخزن'}</div>`; };
      $('#main').innerHTML = `<div class="stack">
        ${wait.map(q => `<section class="card stack" data-q="${q.id}"><div class="banner"><b>${esc(q.actor_name)}</b><span class="small muted">${ago(q.created_at)}</span></div>
          ${q.note ? `<div class="note">${esc(q.note)}</div>` : ''}
          <div class="list">${q.lines.map(l => `<div class="count-row"><div><b>${esc(l.name)}</b><div data-sub="${l.item_id}">${sub(q, l)}</div></div><input class="input num" type="number" inputmode="decimal" min="0" step="any" data-l="${l.item_id}" value="${val(q, l)}" ${w ? '' : 'disabled'} aria-label="كمية ${esc(l.name)}"></div>`).join('')}</div>
          ${w ? '<div class="row2"><button type="button" class="btn" data-yes>موافق</button><button type="button" class="btn ghost" data-no>ارفض</button></div>' : ''}</section>`).join('')}
        ${wait.length && w ? '<p class="small muted" style="margin:0">تگدر تغير الكمية قبل ما توافق. اللي تخليها 0 ما تنطي منها.</p>' : ''}
        ${!wait.length ? `<div class="card empty">ماكو طلبات تنتظرك${old.length ? ' 👌' : ''}</div>` : ''}
        ${!wait.length && !old.length ? '<div class="note">تريد الموظف يطلب منك قبل ما يسحب؟ افتح <b>الموظفين</b>، اضغط على اسمه، وشغّل "يطلب موافقة قبل ما يسحب".</div><a class="btn block" href="#/team">افتح الموظفين</a>' : ''}
        ${old.length ? `<div class="section-h" style="margin:4px 0 0"><h2>الطلبات السابقة</h2></div><div class="list">${old.map(q => `<button class="row" data-old="${q.id}"><div class="main"><b>${esc(q.actor_name)}</b><span>${esc(text(q))}</span></div><div class="end">${pill(q)}<span class="small muted">${ago(q.created_at)}</span></div></button>`).join('')}</div>` : ''}</div>`;
      const again = () => { if (/^#\/requests/.test(location.hash)) routes.requests(); };
      $$('[data-q]').forEach(box => {
        const q = wait.find(x => x.id === box.dataset.q);
        const fail = async e => { toast(e.message, 'danger'); if (/انحسم|غير موجود/.test(e.message)) again(); };
        $$('[data-l]', box).forEach(i => i.oninput = () => { (edits[q.id] ||= {})[i.dataset.l] = i.value; $(`[data-sub="${i.dataset.l}"]`, box).innerHTML = sub(q, q.lines.find(l => l.item_id === i.dataset.l)); });
        $('[data-yes]', box) && ($('[data-yes]', box).onclick = e => {
          const bad = $$('[data-l]', box).find(i => i.validity.badInput || !(+i.value >= 0));
          if (bad) { bad.focus(); return toast('الكمية غير صحيحة', 'danger'); }
          const lines = $$('[data-l]', box).map(i => ({ item_id: i.dataset.l, qty: +i.value }));
          if (!lines.some(l => l.qty > 0)) return toast('اكتب كمية لمادة وحدة على الأقل، أو ارفض الطلب', 'danger');
          const yes = btn => busy(btn, async () => {
            try { await API.decideRequest(q.id, true, lines); } catch (x) { closeSheet(); return fail(x); }
            delete edits[q.id]; S.itemsAt = 0; closeSheet(); toast(`وافقت على طلب ${q.actor_name} ✓ ونقصت المواد من المخزن`, 'ok'); again();
          });
          const over = q.lines.filter(l => { const it = item(l), n = lines.find(x => x.item_id === l.item_id).qty; return it && n > 0 && n > +it.stock; });
          if (!over.length) return yes(e.target);
          sheet(`<h3>الكمية أكثر من الموجود</h3><div class="list">${over.map(l => `<div class="row" style="cursor:default"><div class="main"><b>${esc(l.name)}</b><span>الموجود <span class="num">${fmt(item(l).stock)}</span> ${esc(l.unit)}</span></div><b class="num diff-neg">${fmt(lines.find(x => x.item_id === l.item_id).qty)}</b></div>`).join('')}</div>
            <p class="small muted" style="margin:12px 0">إذا وافقت يصير الرصيد بالسالب. يمكن اكو بضاعة وصلت وما انسجلت.</p>
            <div class="row2"><button type="button" class="btn" data-fix>أعدّل الكمية</button><button type="button" class="btn ghost" data-over>وافق على كلها</button></div>`, el => { $('[data-fix]', el).onclick = closeSheet; $('[data-over]', el).onclick = x => yes(x.target); });
        });
        $('[data-no]', box) && ($('[data-no]', box).onclick = () => refuse(`ترفض طلب ${q.actor_name}؟`, async why => {
          try { await API.decideRequest(q.id, false, null, why); } catch (x) { closeSheet(); return fail(x); }
          delete edits[q.id]; closeSheet(); toast('انرفض الطلب، والموظف يوصله جوابك', 'ok'); again();
        }));
      });
      $$('[data-old]').forEach(b => b.onclick = () => detail(old.find(q => q.id === b.dataset.old)));
      if (one[0] && one[0].status !== 'pending') detail(one[0]);
    } catch (e) { failBox(e); }
  };
  function detail(q) {
    const row = (a, b) => `<div class="row" style="cursor:default"><div class="main"><span>${a}</span></div><b>${b}</b></div>`;
    sheet(`<h3>طلب ${esc(q.actor_name)}</h3><div class="list">${q.lines.map(l => row(esc(l.name), q.status === 'approved' && +l.given !== +l.qty ? (+l.given ? `<span class="num">${fmt(l.given)}</span> من <span class="num">${fmt(l.qty)}</span> ${esc(l.unit)}` : 'ما انطت') : `<span class="num">${fmt(l.qty)}</span> ${esc(l.unit)}`)).join('')}
      ${row('وقت الطلب', `<span class="num">${dateStr(q.created_at)}</span>`)}${row(q.status === 'approved' ? 'وافق' : 'رفض', `${esc(q.decided_by || 'المدير')} · <span class="num">${dateStr(q.decided_at)}</span>`)}${q.note ? row('ملاحظة الموظف', esc(q.note)) : ''}${q.reason ? row('السبب', esc(q.reason)) : ''}</div>
      ${q.status === 'approved' ? '<p class="small muted" style="margin:12px 0 0">إذا اكو غلط، ألغي حركة المادة من السجل.</p>' : ''}`);
  }
  return { asks, basket, put, bar, mine, bind, refresh, redraw, pending, card, editing, nItems, refuse, poll };
};
