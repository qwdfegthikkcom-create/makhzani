/* مخزني — الاشتراك والدفع: المدير يحوّل ويدز إثبات التحويل. الإدارة تتأكد من الفلوس وتفعّل من لوحتها، والطلب لحاله ما يفتح شي */
window.MKPay = function (ctx) {
  'use strict';
  const { $, $$, S, API, routes, I, esc, money, store, rid, shell, confirmBox, busy, toast, failBox, copy, saveFile, qrSvg, qrPng, WHATSAPP, dayText, isoDay, dateStr, daysLeft, daysText } = ctx;
  const HOME = 'https://makhzani.app/';
  const PLAN = { monthly: ['شهر', 'اشتراك شهري'], yearly: ['سنة', 'اشتراك سنوي'], trial: ['', 'فترة التجربة'] };
  const STATE = { pending: ['warn', 'قيد المراجعة'], approved: ['ok', 'تأكد ✓'], rejected: ['bad', 'ما تأكد'] };
  const KEY = 'mk-pay', day = t => dayText(isoDay(new Date(t)));
  const wa = text => `https://wa.me/${WHATSAPP.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
  let draft = null, waiting = false; // draft: المكتوب ما يضيع إذا المدير طلع لتطبيق الدفع ورجع

  // صورة كاملة تنقرا أرقامها، وحجمها صغير حتى تنرسل بسرعة. الرسم من جديد يشيل المعلومات المخفية بالصورة
  const MAX = 380000;
  const shrink = file => new Promise((ok, no) => {
    const src = URL.createObjectURL(file), im = new Image(), bad = () => { URL.revokeObjectURL(src); no(new Error('الصورة ما تنفتح. جرب صورة ثانية')); };
    im.onerror = bad;
    im.onload = () => {
      const w = im.naturalWidth, h = im.naturalHeight;
      if (!w || !h) return bad();
      for (const [size, q] of [[1800, 0.75], [1500, 0.7], [1200, 0.65], [900, 0.55]]) {
        const k = Math.min(1, size / Math.max(w, h)), c = document.createElement('canvas'), x = c.getContext('2d');
        c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
        const out = c.toDataURL('image/jpeg', q);
        if (out.length <= MAX) { URL.revokeObjectURL(src); return ok(out); }
      }
      bad();
    };
    im.src = src;
  });

  // دعوة مطعم ثاني: الأيام تنضاف للاثنين بعد أول دفع من المدعو، والسيرفر هو اللي يضيفها
  async function inviteCard(id) {
    if (!S.rest.is_active) return; // الموقوف ما يدعو، والسيرفر يرفضه
    const v = await API.myInvite(id).catch(() => null), box = $('#p-inv');
    if (!v || !box || rid() !== id) return;
    const url = HOME + '?i=' + v.code, days = daysText(v.days);
    box.innerHTML = `<div class="section-h"><h2>🎁 ادعُ مطعم ثاني</h2></div><div class="card stack">
      <p style="margin:0">دز رابطك لمطعم تعرفه. أول ما يشترك، ياخذ كل واحد منكم <b>${days}</b> زيادة.</p>
      <div class="row2"><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`أستخدم مخزني لمخزن مطعمي: كل سحب يوصلني تنبيهه على الموبايل. جرّبه 14 يوم مجاناً من هذا الرابط، وإذا اشتركت تاخذ ${days} زيادة:\n${url}`)}">دزه واتساب</a><button type="button" class="btn ghost" id="p-inv-c">نسخ الرابط</button></div>
      <div class="small muted">الكود: <b class="num" dir="ltr">${esc(v.code)}</b>${v.joined ? `<br>سجّل من دعوتك: ${v.joined === 1 ? 'مطعم واحد' : v.joined === 2 ? 'مطعمين' : `<span class="num">${v.joined}</span> ${v.joined < 11 ? 'مطاعم' : 'مطعم'}`}${v.earned ? ` · ربحت ${daysText(v.earned)}` : ' · بعدهم ما اشتركوا'}` : ''}</div></div>`;
    $('#p-inv-c').onclick = () => copy(url);
  }

  routes.pay = async () => {
    const id = rid(); let r = S.rest;
    waiting = false;
    shell('more', '<div class="empty">لحظة…</div>', { back: r.is_active ? '#/more' : '#/home', title: 'الاشتراك والدفع', pay: true });
    let p;
    try { p = await API.myPayments(id); } catch (e) { return failBox(e); }
    if (location.hash !== '#/pay' || rid() !== id) return; // طلع قبل ما توصل البيانات
    r = Object.assign(S.rest, p.sub); // ممكن التطبيق فاتح من المحفوظ والاشتراك تغير
    const b = p.billing, plans = b?.yearly ? ['yearly', 'monthly'].filter(k => b[k]) : ['monthly'], last = p.requests[0], pend = last?.status === 'pending' ? last : null, old = p.requests.filter(x => x !== pend);
    if (draft?.rid !== id) draft = { rid: id, receipt: '', ref: '', ...store.get(KEY, {}) };
    if (!plans.includes(draft.plan)) draft.plan = plans[0];
    const d = draft, days = daysLeft(r), info = (k, v) => `<div class="banner"><span class="muted">${k}</span><b>${v}</b></div>`;

    const status = `<div class="card banner"><span><b>${PLAN[r.plan]?.[1] || 'اشتراك فعّال'}</b><br><small class="muted">${days > 0 ? 'ينتهي' : 'انتهى'} ${day(r.subscription_ends_at)}</small></span><span class="pill ${days > 7 ? 'ok' : days > 0 ? 'warn' : 'bad'}">${days > 0 ? 'باقي ' + daysText(days) : 'منتهي'}</span></div>
      ${r.is_active ? '' : '<div class="note bad">دخول المطعم موقوف. أول ما يتأكد الدفع يرجع يشتغل، وبياناتكم مثل ما هي.</div>'}`;
    const history = old.length ? `<div class="section-h"><h2>طلباتي السابقة</h2></div><div class="list">${old.map(x => `<div class="row" style="cursor:default"><div class="main"><b>اشتراك ${PLAN[x.plan][0]}${x.amount ? ` · <span class="num">${money(x.amount)}</span>` : ''}</b><span>${dateStr(x.created_at)}${x.ref ? ` · رقم العملية <span class="num">${esc(x.ref)}</span>` : ''}</span>${x.reason ? `<span>${esc(x.reason)}</span>` : ''}</div><span class="pill ${STATE[x.status][0]}">${STATE[x.status][1]}</span></div>`).join('')}</div>` : '';

    if (pend) {
      waiting = true;
      $('#main').innerHTML = `<div class="stack">${status}
        <div class="card stack"><h2 class="center" style="font-size:19px">⏳ طلبك قيد المراجعة</h2>
          <p class="muted center" style="margin:0">نتأكد من وصول الفلوس، وبعدها يتفعل اشتراكك ويوصلك تنبيه.</p>
          ${info('المدة', PLAN[pend.plan][0])}${pend.amount ? info('المبلغ', `<span class="num">${money(pend.amount)}</span>`) : ''}${pend.ref ? info('رقم العملية', `<span class="num">${esc(pend.ref)}</span>`) : ''}${info('صورة التحويل', pend.has_receipt ? 'وصلت ✓' : 'ماكو')}${info('انرسل', dateStr(pend.created_at))}
          <a class="btn block" target="_blank" rel="noopener" href="${wa(`هلا، دزيت طلب تأكيد دفع لمطعم ${r.name} (${r.code})`)}">استعجلنا بالواتساب</a>
          <button class="btn ghost block" id="p-no">إلغاء الطلب</button></div>${history}<div id="p-inv"></div></div>`;
      inviteCard(id);
      $('#p-no').onclick = async () => {
        if (await confirmBox('تلغي طلب تأكيد الدفع؟', 'إلغاء الطلب', true, 'إذا حوّلت الفلوس لا تلغيه.')) busy($('#p-no'), async () => { await API.cancelPayment(pend.id); toast('انلغى الطلب', ''); routes.pay(); });
      };
      return;
    }

    // أول شهر بسعر أقل، للي بعده ما اشترك. السيرفر هو اللي يقرر منو
    const cost = k => k === 'monthly' && b.first || b[k], was = '<s class="was num">', full = b ? (b.first || b.monthly) + 11 * b.monthly : 0; // full: 12 شهر إذا يدفع شهر بشهر
    const price = k => !b ? '' : k === 'monthly' && b.first ? `<span>${was}${money(b.monthly)}</s></span><b class="num">${money(b.first)}</b><small class="muted">أول شهر، وبعدها <span class="num">${money(b.monthly)}</span> بالشهر</small>`
      : k === 'yearly' ? `<span>${full > b.yearly ? `${was}${money(full)}</s>` : ''}</span><b class="num">${money(b.yearly)}</b>${b.yearly_max ? `<small class="muted">${b.yearly_max > 10 ? `عرض لأول ${b.yearly_max} مطعم` : `عرض لأول ${b.yearly_max} مطاعم`}</small>` : ''}`
      : `<b class="num">${money(b[k])}</b>`;
    $('#main').innerHTML = `<div class="stack">${status}
      ${last?.status === 'rejected' ? `<div class="note bad"><b>آخر طلب ما تأكد.</b> ${esc(last.reason || 'ما لگينا التحويل عدنا.')}<br>تأكد من التحويل ودز الطلب من جديد.</div>` : ''}
      <form class="stack steps" id="pf" novalidate>
        <h2>${plans.length > 1 ? 'اختار المدة' : 'اشتراك شهري'}</h2>
        ${plans.length > 1 ? `<div class="grid2">${plans.map(k => `<button type="button" class="plan" data-plan="${k}"><span>${PLAN[k][0]}</span>${price(k)}</button>`).join('')}</div>` : b ? `<div class="plan on offer">${price('monthly')}</div>` : ''}
        <h2>حوّل المبلغ</h2>
        ${b ? `<div class="card stack">
          <div class="banner"><span class="muted">المبلغ</span><b class="num" id="p-amt" style="font-size:19px"></b></div>
          <div class="banner"><span><span class="muted">${esc(MKI18N.tr('على ' + b.method, true))}</span><br><b class="num" dir="ltr" style="font-size:18px;overflow-wrap:anywhere">${esc(b.account)}</b></span><button type="button" class="btn ghost sm" id="pay-copy">نسخ الرقم</button></div>
          ${b.qr ? `<div class="qr-box"><div class="qr">${qrSvg(b.qr)}</div><p class="small muted center" style="margin:0">امسح الرمز بتطبيق الدفع. إذا التطبيق بنفس الموبايل، احفظ صورة الرمز واختارها من ماسح التطبيق.</p>
            <div class="row2" style="width:100%"><button type="button" class="btn ghost sm" id="pay-qc">نسخ الرمز</button><button type="button" class="btn ghost sm" id="pay-qr">حفظ صورة الرمز</button></div></div>` : ''}</div>`
        : `<div class="card stack"><p style="margin:0">السعر ورقم التحويل نرسلهم إلك واتساب.</p><a class="btn ghost block" target="_blank" rel="noopener" href="${wa(`هلا، أريد أشترك بمخزني لمطعم ${r.name} (${r.code})`)}">اطلبهم واتساب</a></div>`}
        <h2>دز إثبات التحويل</h2>
        <div class="card stack">
          <p class="small muted" style="margin:0">بعد ما تحوّل، خذ لقطة شاشة لوصل التحويل وضيفها هنا، أو اكتب رقم العملية. الأفضل الاثنين.</p>
          <div id="p-img"></div>
          <label class="f">رقم العملية <small>(من وصل التحويل)</small><input class="input" id="p-ref" dir="ltr" maxlength="40" autocomplete="off" value="${esc(d.ref)}"></label>
          <div id="p-e"></div>
          <button class="btn block" id="p-go">دز للتأكيد</button>
          <p class="small muted center" style="margin:0">الاشتراك يتفعل بعد ما نتأكد من وصول الفلوس.</p></div>
      </form>${history}<div id="p-inv"></div></div>`;
    inviteCard(id);

    const err = m => { $('#p-e').innerHTML = m ? `<div class="err">${esc(m)}</div>` : ''; };
    const keep = () => store.set(KEY, { plan: d.plan, ref: d.ref });
    const plan = () => { $$('[data-plan]').forEach(x => { const on = x.dataset.plan === d.plan; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); if (b) $('#p-amt').textContent = money(cost(d.plan)); };
    const image = () => {
      $('#p-img').innerHTML = `${d.receipt ? `<img class="receipt" alt="صورة التحويل" src="${d.receipt}" style="margin-bottom:10px">` : ''}<label class="btn ${d.receipt ? 'ghost' : 'dark'} block file" id="p-l">📷 ${d.receipt ? 'بدّل الصورة' : 'ضيف صورة التحويل'}<input type="file" accept="image/*" id="p-f"></label>`;
      $('#p-f').onchange = e => { const f = e.target.files[0]; if (f) busy($('#p-l'), async () => { d.receipt = await shrink(f); err(''); }).then(() => $('#p-img') && image()); };
    };
    plan(); image();
    $$('[data-plan]').forEach(x => x.onclick = () => { d.plan = x.dataset.plan; keep(); plan(); });
    $('#p-ref').oninput = e => { d.ref = e.target.value; keep(); err(''); };
    if (b) $('#pay-copy').onclick = () => copy(b.account);
    if (b?.qr) {
      $('#pay-qc').onclick = async () => {
        // الصورة تنرسل كـPromise لأن سفاري ينسخ بس بنفس لحظة الضغطة
        try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': qrPng(b.qr) })]); toast('انتسخت صورة الرمز ✓', 'ok'); }
        catch { toast('المتصفح ما يسمح بنسخ الصور. اضغط "حفظ صورة الرمز"', 'danger'); }
      };
      $('#pay-qr').onclick = async () => saveFile('makhzani-pay.png', await qrPng(b.qr));
    }
    $('#pf').onsubmit = async e => {
      e.preventDefault(); err('');
      if (!d.receipt && !d.ref.trim()) return err('ضيف صورة التحويل أو اكتب رقم العملية');
      busy($('#p-go'), async () => {
        await API.reportPayment(id, d.plan, d.ref.trim(), d.receipt);
        store.del(KEY); draft = null;
        toast('وصل طلبك للإدارة ✓', 'ok'); window.scrollTo(0, 0); routes.pay();
      });
    };
  };
  // ينتظر التأكيد ورجع للتطبيق: نشوف إذا انحسم الطلب
  document.addEventListener('visibilitychange', () => { if (!document.hidden && waiting && location.hash === '#/pay' && S.rest && !$('.backdrop')) routes.pay(); });
};
