/* مخزني — شاشة المراسلة بين المطعم والإدارة. نفسها بتطبيق المطاعم (#/chat) وبلوحة الإدارة. الصلاحيات والحدود بالسيرفر */
window.MKChat = function ({ $, $$, esc, uuid, toast, busy }) {
  const drafts = {}; // اللي انكتب وبعده ما انرسل، يبقى إذا طلع من الصفحة ورجع
  const dayOf = at => new Date(at).toLocaleDateString('en-CA');
  const dayName = at => { const d = dayOf(at), ago = n => dayOf(Date.now() - n * 864e5); return d === ago(0) ? 'اليوم' : d === ago(1) ? 'أمس' : new Date(at).toLocaleDateString('ar-IQ-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' }); };
  const timeOf = at => new Date(at).toLocaleTimeString('ar-IQ-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
  /* admin: إحنا بلوحة الإدارة؟ load(before) ترجع {msgs, more}، و send(text, cid). seen: وصل شي جديد وانقرا
     empty: نص المحادثة الفارغة. stop: ليش ما ينكتب هنا. quick: [[زر، نص]] */
  return async function open(box, { key, admin, load, send, first, seen, empty, stop, quick = [] }) {
    const all = new Map(); // cid ← الرسالة
    let more = false, at = Date.now(), loading = null, last = {};
    const take = p => p.msgs.forEach(m => all.set(m.cid, m));
    const page = first || await load();
    if (!box.isConnected) return null;
    take(page); more = page.more;
    box.innerHTML = `<div class="chat talk" id="ct" role="log" aria-label="الرسائل"></div>
      ${stop ? `<div class="note warn">${esc(stop)}</div>` : `${quick.length ? `<div class="chips" id="cq">${quick.map(([t], i) => `<button type="button" class="chip" data-cq="${i}">${t}</button>`).join('')}</div>` : ''}
      <form class="chat-form" id="cf"><textarea class="input" id="cx" rows="1" maxlength="1000" placeholder="اكتب رسالتك…" aria-label="رسالتك"></textarea><button class="btn" id="cs">إرسال</button></form>`}`;
    const log = $('#ct', box), list = () => [...all.values()].sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
    const mine = m => m.admin === admin;

    function draw() {
      let day = '', who = '';
      const readTo = list().filter(m => mine(m) && m.read).pop(); // "انقرت" تطلع على آخر وحدة بس
      log.innerHTML = (more ? '<button type="button" class="btn ghost sm" id="co">رسائل أقدم</button>' : '') + (list().map(m => {
        const d = dayOf(m.at), sep = d !== day ? `<div class="chat-day">${dayName(m.at)}</div>` : '';
        if (sep) who = '';
        // الاسم يطلع مرة وحدة لكل واحد: الطرف الثاني، أو مدير ثاني من نفس المطعم
        const name = !m.me && m.name + m.admin !== who ? `<b class="who">${esc(m.name)}</b>` : '';
        day = d; who = m.name + m.admin;
        return `${sep}<div class="msg ${mine(m) ? 'u' : 'a'}">${name}<span data-raw>${esc(m.body)}</span><span class="at">${timeOf(m.at)}${m === readTo ? ' · انقرت' : mine(m) && m.read === false ? ' · بعدها ما انقرت' : ''}</span></div>`;
      }).join('') || `<div class="card empty">${empty}</div>`);
      $('#co', box) && ($('#co', box).onclick = older);
      $('#cq', box)?.classList.toggle('hide', !!$('#cx', box)?.value);
    }
    const bottom = () => scrollTo(0, document.documentElement.scrollHeight);
    const nearEnd = () => document.documentElement.scrollHeight - scrollY - innerHeight < 160;

    function older() {
      busy($('#co', box), async () => {
        const p = await load(list()[0].at), h = document.documentElement.scrollHeight, y = scrollY;
        take(p); more = p.more; draw();
        scrollTo(0, y + document.documentElement.scrollHeight - h); // يبقى واگف بنفس الرسالة
      });
    }
    // يجيب الجديد. طلب واحد بنفس الوقت
    const refresh = () => loading ||= (async () => {
      try {
        const p = await load(), before = list(), fresh = p.msgs.filter(m => !all.has(m.cid)), end = nearEnd();
        at = Date.now();
        if (!box.isConnected) return;
        // غاب هواي وفاتته أكثر من صفحة: نبدي من آخر صفحة حتى ما تطلع المحادثة ناقصة بالنص
        if (before.length && p.msgs.length && fresh.length === p.msgs.length) { all.clear(); more = p.more; }
        const was = JSON.stringify(before.slice(-p.msgs.length)); take(p);
        if (JSON.stringify(list().slice(-p.msgs.length)) === was) return;
        draw(); if (fresh.length && end) bottom();
        if (fresh.some(m => !mine(m))) seen?.();
      } finally { loading = null; }
    })();

    const box2 = $('#cx', box);
    if (box2) {
      const fit = () => { box2.style.height = 'auto'; box2.style.height = Math.min(box2.scrollHeight + 2, 140) + 'px'; drafts[key] = box2.value; $('#cq', box)?.classList.toggle('hide', !!box2.value); };
      box2.value = drafts[key] || ''; box2.oninput = fit;
      // بالحاسبة Enter يرسل، وبالموبايل ينزل سطر
      box2.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover: hover) and (pointer: fine)').matches) { e.preventDefault(); $('#cf', box).requestSubmit(); } };
      $('#cs', box).onmousedown = e => e.preventDefault(); // الكيبورد يبقى مفتوح
      $$('[data-cq]', box).forEach(b => b.onclick = () => { box2.value = quick[b.dataset.cq][1]; fit(); box2.focus(); });
      $('#cf', box).onsubmit = e => {
        e.preventDefault();
        const text = box2.value.trim(); if (!text || box2.readOnly) return;
        if (last.text !== text) last = { text, cid: uuid() }; // إعادة نفس الرسالة بعد انقطاع: ما تنكتب مرتين
        box2.readOnly = true;
        busy($('#cs', box), async () => {
          await send(text, last.cid);
          all.set(last.cid, { cid: last.cid, admin, me: true, name: '', body: text, at: new Date().toISOString(), read: admin ? false : null });
          last = {}; box2.value = ''; fit(); draw(); bottom();
          refresh().catch(() => {});
        }).finally(() => { box2.readOnly = false; });
      };
      fit();
    }
    // المحادثة القصيرة تترس الشاشة بالضبط، حتى خانة الكتابة تبقى جوه بدون ما يختفي الراس
    log.style.minHeight = innerHeight + 'px'; draw();
    log.style.minHeight = Math.max(160, innerHeight * 2 - document.documentElement.scrollHeight) + 'px';
    requestAnimationFrame(bottom);
    // احتياط إذا ما وصل التنبيه المباشر، وحتى يتحدث من يرجع للتطبيق
    const tick = setInterval(() => {
      if (!box.isConnected) return clearInterval(tick);
      if (!document.hidden && Date.now() - at > 15e3) { at = Date.now(); refresh().catch(() => {}); }
    }, 2000);
    seen?.();
    return { key, page, refresh, get open() { return box.isConnected && !document.hidden; } };
  };
};
