/* مخزني — لوحة الإدارة: تطبيق لحاله لصاحب المنصة، بجلسة دخول منفصلة عن تطبيق المطاعم.
   الصلاحية يفحصها السيرفر بكل طلب (private.is_platform_admin)، وهذا الملف واجهة بس. */
(function () {
'use strict';
const { FEATURES, featureOn, $, $$, esc, fmt, money, uuid, store, WHATSAPP, ago, I, toast, beep, sheet, closeSheet, confirmBox, busy, notifRow, moveRow, installCard, latin, waLink, swReady, makePush, loadScript, qrSvg, daysText } = window.UI;
const PLANS = { trial: 'تجريبي', monthly: 'شهري', yearly: 'سنوي', lifetime: 'مدى الحياة', founder: 'عرض المؤسسين' };
const PAID = { monthly: ['شهر', 30], yearly: ['سنة', 365] };
const PRICE = [['monthly', 'سعر الشهر'], ['first', 'أول شهر للمشترك الجديد'], ['yearly', 'سعر السنة']];
const day = d => new Date(d).toLocaleDateString('en-GB');
const subText = s => `${s.is_active ? '' : '🔒 محظور · '}${PLANS[s.plan] || s.plan} لحد ${day(s.subscription_ends_at)}`;
let on = false, email = '', unread = 0, unreadChat = 0, run = 0, loadedAt = 0, gate = 'off'; // on: داخل كإدارة، gate: 'on' إذا الرمز الثاني مفعّل
let A = { st: null, list: [], probs: [], errs: [], accounts: [], bill: null, signups: [], mode: 'review', follow: [], gift: 0, feat: { off: {}, new_off: [] } }, query = '', filter = 'all';
const push = makePush({
  flag: () => 'mk-panel-push', save: s => API.savePush(null, s), onChange: () => render(),
  text: { app: 'إدارة مخزني', why: 'حتى يوصلك كل مطعم جديد وكل بلاغ دفع حتى لو اللوحة مسدودة', alt: ' لحد ما تضيفها، المهم يوصلك بالإيميل.', done: 'تمام! تنبيهات المطاعم راح توصل لهذا الموبايل' },
  // تجربة حقيقية من السيرفر، حتى يتأكد إن التنبيه يوصل واللوحة مسدودة
  test: async () => { const to = await API.adminTestAlert(); toast(to === 'push' ? 'انرسل. لازم يوصلك خلال ثواني' : 'انرسل على إيميلك', 'ok'); },
});

/* ================= الدخول ================= */
function login(err = '') {
  on = false; closeSheet();
  $('#app').innerHTML = `<div class="auth">
    <div class="brandline"><img src="icons/icon-192.png" width="48" height="48" alt=""><b>إدارة مخزني</b></div>
    <h1>دخول الإدارة</h1><p class="lead">هاي لوحة صاحب المنصة بس. المطاعم يدخلون من موقع مخزني.</p>
    <form class="stack" id="lf"><label class="f">الإيميل<input class="input" id="l-e" type="email" required autocomplete="username" dir="ltr" value="${esc(email)}"></label>
      <label class="f">كلمة السر<input class="input" id="l-p" type="password" required autocomplete="current-password" dir="ltr"></label>
      ${err ? `<div class="err">${esc(err)}</div>` : ''}<button class="btn block" id="l-go">دخول</button>
      <a class="small muted center" href="../#/login">نسيت كلمة السر؟ غيّرها من موقع مخزني</a></form></div>`;
  $('#lf').onsubmit = e => {
    e.preventDefault(); email = $('#l-e').value.trim();
    busy($('#l-go'), async () => { await API.signIn(email, $('#l-p').value); await start(); });
  };
}
async function start() {
  let s;
  try {
    s = await API.session();
    if (!s) return login();
    gate = await API.adminGate();
    if (gate === 'no') { await API.signOut(); return login('هذا الحساب مو حساب الإدارة.'); }
    if (gate === 'code') { email = s.user.email || ''; return codeStep(); }
  } catch (e) {
    $('#app').innerHTML = `<div class="auth"><div class="err">${esc(e.message)}</div><button class="btn block" style="margin-top:12px" id="re">جرّب مرة ثانية</button></div>`;
    $('#re').onclick = () => busy($('#re'), start); return;
  }
  on = true; email = s.user.email || '';
  API.listenAdmin(onAlert); refreshUnread(); push.sync(); render();
}
/* ================= الرمز الثاني ================= */
const CODE_IN = '<input class="input code-big center" id="cd" inputmode="numeric" autocomplete="one-time-code" maxlength="24" aria-label="الرمز" placeholder="••••••">';
const LOCKED = 'كتبت الرمز غلط هواي مرات. انتظر ربع ساعة وجرب مرة ثانية';
// كلمة السر صحيحة، وباقي الرمز من موبايله
function codeStep() {
  on = false; closeSheet();
  $('#app').innerHTML = `<div class="auth">
    <div class="brandline"><img src="icons/icon-192.png" width="48" height="48" alt=""><b>إدارة مخزني</b></div>
    <h1>اكتب الرمز 🔐</h1><p class="lead" id="cd-t">افتح تطبيق كلمات السر بموبايلك، واكتب الـ6 أرقام مال مخزني.</p>
    <form class="stack" id="cdf" novalidate>${CODE_IN}<div id="cd-e"></div><button class="btn block" id="cd-go">تأكيد</button>
      <button type="button" class="link" id="cd-r">ضاع الموبايل؟ عندي رمز الطوارئ</button><button type="button" class="btn ghost block" id="cd-x">تسجيل خروج</button></form></div>`;
  const inp = $('#cd'); let rescue = false; inp.focus();
  const err = m => { $('#cd-e').innerHTML = m ? `<div class="err">${esc(m)}</div>` : ''; };
  inp.oninput = () => { err(''); if (!rescue) { inp.value = latin(inp.value).replace(/\D/g, '').slice(0, 6); if (inp.value.length === 6) $('#cdf').requestSubmit(); } };
  $('#cd-r').onclick = () => { rescue = true; inp.value = ''; inp.inputMode = 'text'; inp.autocapitalize = 'characters'; inp.placeholder = 'XXXX-XXXX-XXXX-XXXX'; inp.classList.remove('code-big'); inp.dir = 'ltr'; $('#cd-t').textContent = 'اكتب رمز الطوارئ اللي حفظته. ينفتح مرة وحدة، وبعدها ينطفي الرمز الثاني وتفعّله من جديد.'; $('#cd-r').remove(); inp.focus(); };
  $('#cd-x').onclick = () => busy($('#cd-x'), async () => { await API.signOut(); login(); });
  $('#cdf').onsubmit = e => {
    e.preventDefault();
    if (inp.value.length < 6 || $('#cd-go').disabled) return;
    busy($('#cd-go'), async () => {
      const r = await API.admin2faVerify(inp.value);
      if (r === 'ok') return start();
      err(r === 'locked' ? LOCKED : rescue ? 'رمز الطوارئ غلط' : 'الرمز غلط أو تغيّر. اكتب الرمز اللي يطلع هسه'); inp.value = '';
    });
  };
}
const tfaCard = () => gate === 'on' ? `<div class="card banner"><span><b>${I.shield} رمز الدخول مفعّل</b></span><button class="btn ghost sm" id="tf-off">أطفيه</button></div>`
  : '<div class="card stack"><b>🔐 احمي اللوحة برمز ثاني</b><p class="small muted" style="margin:0">حتى لو أحد عرف كلمة السر، ما يدخل بدون رمز من موبايلك.</p><button class="btn dark sm" id="tf-on">فعّل الرمز</button></div>';
function bindTfa() {
  $('#tf-on') && ($('#tf-on').onclick = () => busy($('#tf-on'), tfaSetup));
  $('#tf-off') && ($('#tf-off').onclick = tfaOff);
}
async function tfaSetup() {
  const key = await API.admin2faStart();
  const url = `otpauth://totp/${encodeURIComponent('makhzani.app:' + email)}?secret=${key}&issuer=makhzani.app`;
  sheet(`<h3>فعّل الرمز الثاني</h3><form class="stack steps" id="tff" novalidate>
    <h2>ضيف مخزني لتطبيق كلمات السر</h2>
    <a class="btn dark block" href="${esc(url)}">افتح التطبيق وضيفه</a>
    <details class="fold card" style="padding:0"><summary><b>ما انفتح شي؟</b></summary><div class="stack" style="padding:0 14px 14px">
      <p style="padding:0">نزّل تطبيق Google Authenticator، واضغط + واختار "أدخل مفتاح الإعداد"، والصق هذا المفتاح:</p>
      <b class="num" dir="ltr" style="overflow-wrap:anywhere;text-align:center">${key.replace(/(.{4})(?=.)/g, '$1 ')}</b><button type="button" class="btn ghost sm" id="tf-c">نسخ المفتاح</button>
      <p style="padding:0">أو صوّر هذا الرمز من موبايل ثاني:</p><div class="qr-box"><div class="qr" id="tf-q" style="width:170px"></div></div></div></details>
    <h2>اكتب الـ6 أرقام اللي طلعت</h2>${CODE_IN}<div id="tf-e"></div><button class="btn block" id="tf-go">فعّله</button></form>`, el => {
    const inp = $('#cd', el), err = m => { $('#tf-e', el).innerHTML = m ? `<div class="err">${m}</div>` : ''; };
    loadScript('../vendor/qrcode.js').then(() => { $('#tf-q', el).innerHTML = qrSvg(url); }, () => {});
    $('#tf-c', el).onclick = async () => { try { await navigator.clipboard.writeText(key); toast('انتسخ ✓', 'ok'); } catch { prompt('انسخ:', key); } };
    inp.oninput = () => { inp.value = latin(inp.value).replace(/\D/g, '').slice(0, 6); err(''); };
    $('#tff', el).onsubmit = e => {
      e.preventDefault();
      if (inp.value.length < 6) return err('اكتب الـ6 أرقام');
      busy($('#tf-go', el), async () => {
        const rescue = await API.admin2faEnable(inp.value);
        if (!rescue) { inp.value = ''; return err('الرمز غلط أو تغيّر. اكتب الرمز اللي يطلع هسه'); }
        gate = 'on'; rescueScreen(rescue);
      });
    };
  });
}
// صفحة كاملة مو نافذة، حتى ما تنسد بالغلط قبل ما يحفظ الرمز
function rescueScreen(code) {
  closeSheet(); run++;
  $('#app').innerHTML = `<div class="auth"><h1>تفعّل ✓ وباقي شي مهم</h1>
    <p class="lead">هذا رمز الطوارئ. إذا ضاع موبايلك، ما تدخل للوحة إلا بيه. <b>صوّر هاي الشاشة هسه</b>، لأنه ما يطلع مرة ثانية.</p>
    <div class="stack"><div class="rescue">${esc(code)}</div><button class="btn ghost block" id="rs-c">نسخ الرمز</button><button class="btn block" id="rs-ok">صورتها وحفظتها</button></div></div>`;
  $('#rs-c').onclick = async () => { try { await navigator.clipboard.writeText(code); toast('انتسخ ✓', 'ok'); } catch { prompt('انسخ:', code); } };
  $('#rs-ok').onclick = render;
}
function tfaOff() {
  sheet(`<h3>تطفي رمز الدخول؟</h3><p class="muted" style="margin-top:0">بعدها كلمة السر وحدها تفتح اللوحة. اكتب الرمز من موبايلك حتى تأكد.</p>
    <form class="stack" id="tox" novalidate>${CODE_IN}<div id="to-e"></div><button class="btn danger block" id="to-go">أطفيه</button></form>`, el => {
    $('#tox', el).onsubmit = e => {
      e.preventDefault();
      busy($('#to-go', el), async () => {
        const r = await API.admin2faDisable($('#cd', el).value);
        if (r !== 'ok') { $('#to-e', el).innerHTML = `<div class="err">${r === 'locked' ? LOCKED : 'الرمز غلط'}</div>`; return; }
        gate = 'off'; closeSheet(); toast('انطفى الرمز الثاني', ''); render();
      });
    };
  });
}
async function logout() {
  on = false; await push.off(); store.del('mk-ai-chat'); API.unlisten(); await API.signOut(); login();
}
function account() {
  sheet(`<h3>حساب الإدارة</h3><div class="stack"><div class="card"><b dir="ltr" style="display:block;text-align:right;overflow-wrap:anywhere">${esc(email)}</b></div>
    ${push.banner('set')}${tfaCard()}${installCard('لوحة الإدارة')}<button class="btn ghost block" id="out">${I.logout} تسجيل خروج</button></div>`, el => { push.bind(); bindTfa(); $('#out', el).onclick = () => busy($('#out', el), logout); });
}

/* ================= الهيكل والتنقل ================= */
const TABS = [['list', 'المطاعم', I.box], ['messages', 'الرسائل', I.mail], ['alerts', 'التنبيهات', I.bell], ['problems', 'المشاكل', I.warn], ['ai', 'المساعد', I.chat]];
const tabNow = () => { const t = location.hash.split('/')[1]; return TABS.some(x => x[0] === t) ? t : 'list'; };
function go(h) { if (location.hash === h) render(); else location.hash = h; }
const badge = (k, n) => `<span class="badge ${n ? '' : 'hide'}" data-${k}>${n > 99 ? '99+' : n}</span>`;
function shell(tab) {
  $('#app').innerHTML = `<div class="shell">
    <header class="topbar"><img src="icons/icon-192.png" width="40" height="40" alt=""><div class="title"><b>إدارة مخزني</b><span>${TABS.find(t => t[0] === tab)[1]}</span></div>
      <button class="icon-btn" id="acc" aria-label="حسابي">${I.user}</button></header>
    <main id="main"><div class="empty">لحظة…</div></main></div>
  <nav class="nav">${TABS.map(([k, t, ic]) => `<a href="#/${k}" class="${k === tab ? 'on' : ''}">${ic}<span>${t}</span>${{ alerts: badge('unread', unread), messages: badge('chats', unreadChat) }[k] || ''}</a>`).join('')}</nav>`;
  $('#acc').onclick = account;
  window.scrollTo(0, 0);
}
async function load() {
  const [st, all, probs, errs, accounts, bill, signups, mode, follow, gift, scan, feat] = await Promise.all([API.adminStats(), API.adminRestaurants(), API.adminProblems(), API.adminErrors(), API.adminAccounts(), API.billing(), API.adminSignups(), API.signupMode(), API.adminFollowups(), API.adminInviteDays(), API.adminScan(), API.adminFeatures()]);
  // المحظور إنت حظرته، فمو مشكلة تحتاج انتباه
  const blocked = new Set(all.filter(r => !r.is_active).map(r => r.id));
  // طلب التسجيل بعده مو مطعم، فما ينحسب ويه المطاعم ولا ويه المحظورين
  const asks = new Set(signups.map(r => r.id)), list = all.filter(r => !asks.has(r.id));
  st.restaurants -= asks.size; st.blocked -= asks.size;
  A = { st, list, probs: probs.filter(p => !blocked.has(p.restaurant_id)), errs, accounts, bill, signups, mode, follow, gift, scan, feat }; loadedAt = Date.now();
}
// بعد أي تغيير: الصفحة اللي ورا النافذة تتحدث وياها
async function reload() { await load(); ({ list: drawHome, problems: drawProblems })[tabNow()]?.(); }
async function render() {
  if (!on) return;
  closeSheet();
  const tab = tabNow(), arg = location.hash.split('/')[2], me = ++run;
  shell(tab);
  try {
    const [extra] = await Promise.all([tab === 'alerts' ? API.adminAlerts() : tab !== 'messages' ? null : !arg ? API.adminChats() : arg === 'all' ? API.adminMessages() : API.adminChat(arg), ['alerts', 'ai'].includes(tab) || (tab === 'messages' && arg && arg !== 'all') ? null : load()]);
    if (me !== run || !on) return; // انتقل لصفحة ثانية قبل ما توصل البيانات
    ({ list: drawHome, messages: drawMessages, alerts: drawAlerts, problems: drawProblems, ai: drawAI })[tab](extra, arg);
  } catch (e) {
    if (me !== run || !on) return;
    if (e.message === 'غير مسموح') return start(); // مضى وقت على آخر رمز، فينطلب من جديد
    $('#main').innerHTML = `<div class="err">${esc(e.message)}</div><button class="btn ghost block" style="margin-top:10px" id="retry">إعادة المحاولة</button>`; $('#retry').onclick = render;
  }
}
async function refreshUnread() {
  try { [unread, unreadChat] = await Promise.all([API.adminUnread(), API.adminChatUnread()]); } catch { /* ignore */ }
  for (const [k, n] of [['unread', unread], ['chats', unreadChat]]) $$(`[data-${k}]`).forEach(b => { b.textContent = n > 99 ? '99+' : n; b.classList.toggle('hide', !n); });
}
// نحدّث الصفحة لحالها بس إذا ما راح نقطع شغله
const idle = () => on && (['list', 'alerts'].includes(tabNow()) || location.hash === '#/messages') && !$('.backdrop') && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
function onAlert(n) {
  if (n.kind === 'chat' && chat?.open && chat.key === n.restaurant_id) { beep(n.severity); chat.refresh().catch(() => {}); return; } // المحادثة مفتوحة گدامه
  refreshUnread(); toast(n.body, n.severity === 'danger' ? 'danger' : 'ok', n.title); beep(n.severity);
  if (idle()) render();
}

/* ================= المطاعم ================= */
function subState(r) {
  const days = Math.ceil((new Date(r.subscription_ends_at) - new Date()) / 864e5);
  if (!r.is_active) return ['bad', '🔒 محظور', days];
  if (days <= 0) return ['bad', 'منتهي', days];
  const word = days === 1 ? 'يوم واحد' : days === 2 ? 'يومين' : `${days} ${days < 11 ? 'أيام' : 'يوم'}`;
  if (r.plan === 'trial') return [days <= 7 ? 'warn' : '', 'تجريبي · ' + word, days];
  return [days <= 7 ? 'warn' : 'ok', (PLANS[r.plan] || r.plan) + ' · ' + word, days];
}
function drawHome() {
  const st = A.st, claims = A.list.filter(r => r.claim_at), waiting = A.signups.filter(r => r.state === 'pending'), refused = A.signups.filter(r => r.state === 'rejected');
  const cards = list => `<div class="grid2 grid4">${list.map(([k, t, c]) => `<div class="card stat ${c || ''}"><b class="num">${fmt(st[k])}</b><span>${t}</span></div>`).join('')}</div>`;
  const backup = backupBar(st.last_backup), late = !backupOk(st.last_backup);
  const sold = A.list.filter(r => r.plan === 'yearly').length;
  const b = A.bill, bill = `<div class="section-h"><h2>السعر وطريقة الدفع</h2><button class="btn ghost sm" id="bill">${b ? 'تغيير' : 'اكتبهم'}</button></div>
    ${b ? `<div class="card stack">${PRICE.filter(([k]) => b[k]).map(([k, t]) => `<div class="banner"><span>${t}</span><b class="num">${money(b[k])}</b></div>`).join('')}${b.yearly && b.yearly_max ? `<div class="banner"><span>عرض السنة</span><b>${sold < b.yearly_max ? `انباع ${sold} من ${b.yearly_max}` : `خلص، انباع ${sold}`}</b></div>` : ''}<div class="banner"><span>التحويل على ${esc(b.method)}</span><b class="num" dir="ltr" style="overflow-wrap:anywhere">${esc(b.account)}</b></div><div class="banner"><span>رمز QR للدفع</span><b>${b.qr ? 'موجود ✓' : 'ماكو'}</b></div></div>`
    : '<div class="note warn">المطاعم ما تعرف السعر ولا وين تحوّل الفلوس. اكتبهم حتى يطلعون بتطبيقهم.</div>'}`;
  $('#main').innerHTML = `${late ? backup : ''}${push.banner()}
    ${waiting.length ? `<div class="section-h" style="margin-top:0"><h2>🆕 تنتظر موافقتك (${waiting.length})</h2></div><div class="stack" style="margin-bottom:14px">${waiting.map(signupCard).join('')}</div>` : ''}
    ${claims.length ? `<div class="section-h" style="margin-top:0"><h2>💰 طلبات تأكيد دفع (${claims.length})</h2></div><div class="list" style="margin-bottom:14px">${claims.map(r => `<button class="row" data-r="${r.id}"><span class="dot warning"></span><div class="main"><b>${esc(r.name)}</b><span>يگول دفع ${PAID[r.claim_plan][0]} · ${ago(r.claim_at)}</span></div><span class="btn sm">راجعه</span></button>`).join('')}</div>` : ''}
    ${A.follow.length ? `<div class="section-h" style="margin-top:0"><h2>👋 يحتاجون متابعة (${A.follow.length})</h2></div><div class="list" style="margin-bottom:14px">${A.follow.map(followRow).join('')}</div>` : ''}
    ${cards([['restaurants', 'مطعم مسجّل'], ['expiring_7d', 'ينتهي خلال أسبوع', 'warn'], ['expired', 'منتهي', 'bad'], ['blocked', 'محظور', 'bad']])}
    <div id="rlist" style="margin-top:14px"></div>
    ${A.accounts.length ? `<div class="section-h"><h2>سجلوا وما فتحوا مطعم (${A.accounts.length})</h2></div><div class="list">${A.accounts.map(a => `<div class="row" style="cursor:default"><div class="main"><b dir="ltr" style="text-align:right;overflow-wrap:anywhere">${esc(a.email)}</b><span>سجّل ${ago(a.created_at)}</span></div>${a.confirmed ? '' : '<span class="pill warn">ما أكد الإيميل</span>'}</div>`).join('')}</div>` : ''}
    ${refused.length ? `<details style="margin-top:14px"><summary class="small muted">طلبات مرفوضة (${refused.length})، تنمسح بعد 7 أيام</summary><div class="stack" style="margin-top:10px">${refused.map(signupCard).join('')}</div></details>` : ''}
    <div class="section-h"><h2>الميزات</h2></div>
    <div class="list"><details class="fold" id="feats" ${featOpen ? 'open' : ''}><summary><div class="main"><b>شغّل أو وقّف أي ميزة</b><span>${featSum()}</span></div></summary>
      ${FEATURES.map(f => { const [c, t] = featState(f.k); return `<button class="row sub" data-ft="${f.k}"><div class="main"><b>${f.t}</b><span>${f.d}</span></div><span class="pill ${c}">${t}</span></button>`; }).join('')}</details></div>
    <div class="section-h"><h2>المطاعم الجديدة</h2></div>
    <div class="card stack"><div class="chips" style="flex-wrap:wrap">${Object.entries(MODES).map(([k, m]) => `<button class="chip ${A.mode === k ? 'on' : ''}" data-mode="${k}">${m[0]}</button>`).join('')}</div><p class="small muted" style="margin:0">${MODES[A.mode][1]}</p>
      <div class="banner"><span>🎁 هدية الدعوة<br><small class="muted">${A.gift ? `${daysText(A.gift)} للمطعم اللي يدعو وللي ينضم، بعد أول دفع` : 'مطفية'}</small></span><button class="btn ghost sm" id="gift">تغيير</button></div></div>
    ${gate === 'off' ? `<div class="section-h"><h2>الأمان</h2></div>${tfaCard()}` : ''}
    ${bill}
    <div class="section-h"><h2>أرقام المنصة</h2></div>
    ${cards([['active_paid', 'مشترك يدفع', 'ok'], ['trial', 'بالتجربة'], ['new_30d', 'جديد هذا الشهر'], ['moves_today', 'حركة اليوم']])}
    <p class="small muted" style="margin:8px 0 14px">حجم قاعدة البيانات: <span class="num">${st.db_size_mb} MB</span> · أجهزة الإشعارات: <span class="num">${st.push_devices}</span> · المدراء: <span class="num">${st.managers}</span> · الموظفين: <span class="num">${st.staff}</span></p>
    ${late ? '' : backup}`;
  $('#bk-go').onclick = () => busy($('#bk-go'), async () => { await API.adminBackupNow(); toast('النسخة بالطريق لإيميلك', 'ok'); });
  $('#bill').onclick = () => billSheet(b);
  $('#gift').onclick = giftSheet; bindTfa();
  $('#feats').addEventListener('toggle', e => { featOpen = e.target.open; });
  $$('[data-ft]').forEach(x => x.onclick = () => featSheet(FEATURES.find(f => f.k === x.dataset.ft)));
  $$('[data-mode]').forEach(x => x.onclick = () => { if (x.dataset.mode !== A.mode) busy(x, async () => { await API.adminSetSignupMode(x.dataset.mode); toast('انحفظ ✓', 'ok'); await reload(); }); });
  push.bind(); bindSignups(reload);
  drawList();
}

/* ================= متابعة التجربة وهدية الدعوة ================= */
const STUCK = {
  items: ['بعده ما ضاف مواد', 'شفتك سجلت وبعدك ما ضفت مواد. تريد أساعدك؟ دزلي قائمة موادك وأضيفها إلك'],
  open: ['ضاف المواد وما كتب الموجود', 'شفتك ضفت موادك. باقي بس تكتب شكد عندك من كل مادة. تحتاج مساعدة؟'],
  out: ['بعده ما سجل ولا سحب', 'مخزنك جاهز. باقي بس تنطي الموظف رمزه ويسجل أول سحب. تحتاج مساعدة؟'],
};
const followRow = r => `<div class="row" style="cursor:default"><button class="linkish main" data-r="${r.id}" style="color:inherit"><b>${esc(r.name)}</b><span>${STUCK[r.step][0]} · من ${daysText(Math.max(1, Math.round((Date.now() - new Date(r.since)) / 864e5)))}</span></button>${r.phone ? `<a class="btn sm" target="_blank" rel="noopener" href="${waLink(r.phone, `هلا، وياك مخزني 👋 ${STUCK[r.step][1]}`)}">راسله</a>` : '<span class="small muted">ما كتب رقم</span>'}</div>`;
function giftSheet() {
  sheet(`<h3>هدية الدعوة</h3><p class="muted" style="margin-top:0">كل مطعم عنده رابط يدز بيه دعوة، تلگاه بصفحة الاشتراك والدفع. من يدفع المدعو أول مرة، تنضاف الأيام للاثنين لحالها.</p>
    <form class="stack" id="gf"><label class="f">كم يوم هدية؟ <small>(0 يطفيها)</small><input class="input" id="gf-d" type="number" inputmode="numeric" min="0" max="90" required value="${A.gift}"></label>
    <div class="chips">${[0, 7, 10, 15, 30].map(n => `<button type="button" class="chip" data-gd="${n}">${n ? daysText(n) : 'بدون هدية'}</button>`).join('')}</div><button class="btn block" id="gf-go">حفظ</button></form>`, el => {
    $$('[data-gd]', el).forEach(b => b.onclick = () => { $('#gf-d', el).value = b.dataset.gd; });
    $('#gf', el).onsubmit = e => { e.preventDefault(); busy($('#gf-go', el), async () => { await API.adminInviteDays(+$('#gf-d', el).value); toast('انحفظ ✓', 'ok'); closeSheet(); await reload(); }); };
  });
}

/* ================= الميزات: تشغيل وإيقاف ================= */
let featOpen = false;
const restsText = n => n === 1 ? 'مطعم واحد' : n === 2 ? 'مطعمين' : `${fmt(n)} ${n < 11 ? 'مطاعم' : 'مطعم'}`;
const offOf = id => A.feat.off[id] || [];
// all شغالة للكل، some لمطاعم مختارة، none موقوفة
function featMode(k) {
  const n = A.list.filter(r => !offOf(r.id).includes(k)).length, fresh = !A.feat.new_off.includes(k);
  return [n === A.list.length && fresh ? 'all' : n || fresh ? 'some' : 'none', n];
}
const featState = k => { const [m, n] = featMode(k); return m === 'all' ? ['ok', 'للكل'] : m === 'none' ? ['bad', 'موقوفة'] : ['warn', n ? restsText(n) : 'للجديد بس']; };
const featSum = () => { const n = FEATURES.filter(f => featMode(f.k)[0] === 'none').length, some = FEATURES.filter(f => featMode(f.k)[0] === 'some').length; return [n ? `موقوفة: ${fmt(n)}` : '', some ? `لمطاعم مختارة: ${fmt(some)}` : ''].filter(Boolean).join(' · ') || 'كلها شغالة للكل'; };
const nameOf = k => FEATURES.find(f => f.k === k).t;
const KEYS = {
  missing: 'المفتاح مو موجود. لازم تضيف مفتاح Claude بإعدادات Supabase أول، وبعدها ارجع شغّلها.',
  bad: 'المفتاح الموجود ما يشتغل. سوّي مفتاح جديد وبدّله بإعدادات Supabase.',
  unknown: 'ما كدرنا نتأكد من المفتاح هسه. جرب بعد دقيقة.',
};
function featSheet(f) {
  const c = A.scan, scan = f.k === 'scan', stops = FEATURES.filter(x => x.needs?.includes(f.k)).map(x => x.t);
  const pick = new Set(A.list.filter(r => !offOf(r.id).includes(f.k)).map(r => r.id)); const was = featMode(f.k)[0]; let mode = was, fresh = !A.feat.new_off.includes(f.k);
  // المختارين أول، حتى يشوفهم بدون ما يدوّر
  const rests = [...A.list].sort((a, b) => pick.has(b.id) - pick.has(a.id));
  sheet(`<h3>${f.t}</h3><p class="muted" style="margin-top:0">${f.d}.${stops.length ? ` إذا وقفتها توقف وياها: ${stops.join('، ')}.` : ''}${f.needs ? ` تحتاج تكون شغالة: ${f.needs.map(nameOf).join('، ')}.` : ''}</p>
    <form class="stack" id="ff" novalidate><div class="seg">${[['all', 'لكل المطاعم'], ['some', 'أختارهم'], ['none', 'موقوفة']].map(([k, t]) => `<button type="button" data-fm="${k}">${t}</button>`).join('')}</div>
    <div id="ff-w" class="stack">${rests.length > 8 ? `<div class="search">${I.search}<input class="input" id="ff-q" placeholder="دوّر على مطعم" autocomplete="off"></div>` : ''}
      <div class="list" id="ff-l" style="max-height:290px;overflow:auto">${rests.map(r => `<label class="row switch"><div class="main"><b>${esc(r.name)} <small class="muted num">${esc(r.code)}</small></b><span>${esc(r.owner_email || '—')}</span></div><input type="checkbox" value="${r.id}" ${pick.has(r.id) ? 'checked' : ''}></label>`).join('') || '<div class="empty">ماكو مطاعم</div>'}</div>
      <label class="switch"><span><b>المطاعم الجديدة هم</b><br><small class="muted">أي مطعم يسجل بعدين تطلعله</small></span><input type="checkbox" id="ff-n" ${fresh ? 'checked' : ''}></label></div>
    ${scan ? `<div id="ff-s" class="stack"><p class="small muted" style="margin:0">كل فاتورة تنقرا تكلفك 5 إلى 10 سنت تقريباً، تنسحب من رصيدك بـClaude. حطينا حدين حتى الكلفة ما تزيد عليك.</p>
      ${c.n || c.usd > 0 ? `<div class="banner"><span>هذا الشهر: <span class="num">${fmt(c.n)}</span> فاتورة</span><b class="num" dir="ltr">$${fmt(c.usd)} / $${fmt(c.budget)}</b></div>` : ''}
      <label class="f">كم فاتورة باليوم لكل مطعم؟ <small>(التجريبي 3 بس)</small><input class="input" id="sc-d" type="number" inputmode="numeric" min="1" max="50" required value="${c.daily}"></label>
      <label class="f">أقصى كلفة بالشهر لكل المطاعم <small>(دولار)</small><input class="input" id="sc-b" type="number" inputmode="numeric" min="1" max="500" required value="${c.budget}"></label>
      <p class="small muted" style="margin:0">إذا وصلت الحد، توقف لحد بداية الشهر الجاي ويوصلك تنبيه. والمطاعم تكمل تكتب فواتيرها باليد.</p></div>` : ''}
    <p class="note" id="ff-t" style="margin:0"></p><div id="ff-e"></div><button class="btn block" id="ff-go">حفظ</button></form>`, el => {
    const draw = () => {
      $$('[data-fm]', el).forEach(b => { b.classList.toggle('on', b.dataset.fm === mode); b.setAttribute('aria-pressed', b.dataset.fm === mode); });
      $('#ff-w', el).classList.toggle('hide', mode !== 'some'); $('#ff-s', el)?.classList.toggle('hide', mode === 'none');
      $('#ff-t', el).textContent = mode === 'all' ? 'تطلع لكل المطاعم، الموجودين والجداد.' : mode === 'none' ? 'تختفي من كل المطاعم. اللي سجلوه يبقى محفوظ، ويرجع مثل ما هو من تشغلها.' : 'تطلع للي تختارهم بس. الباقين تختفي من عندهم، وبياناتهم تبقى محفوظة.';
      $('#ff-e', el).innerHTML = '';
    };
    $$('[data-fm]', el).forEach(b => b.onclick = () => { mode = b.dataset.fm; draw(); }); draw();
    $$('#ff-l input', el).forEach(x => x.onchange = () => { x.checked ? pick.add(x.value) : pick.delete(x.value); $('#ff-e', el).innerHTML = ''; });
    $('#ff-q', el) && ($('#ff-q', el).oninput = e => { const q = e.target.value.trim().toLowerCase(); $$('#ff-l label', el).forEach(l => l.classList.toggle('hide', !l.textContent.toLowerCase().includes(q))); });
    $('#ff', el).onsubmit = e => {
      e.preventDefault();
      const err = m => { $('#ff-e', el).innerHTML = `<div class="err">${m}</div>`; };
      fresh = mode === 'all' || mode === 'some' && $('#ff-n', el).checked;
      if (mode === 'some' && !pick.size && !fresh) return err('اختار مطعم واحد على الأقل، أو اضغط "موقوفة".');
      busy($('#ff-go', el), async () => {
        if (scan && was === 'none' && mode !== 'none') { const k = await API.adminScanKey(); if (k !== 'ok') return err(KEYS[k] || KEYS.unknown); }
        if (scan && mode !== 'none') await API.adminScan({ daily: +$('#sc-d', el).value, budget: +$('#sc-b', el).value });
        await API.adminSetFeature(f.k, mode === 'all' ? null : mode === 'some' ? [...pick] : [], fresh);
        toast(mode === 'none' ? 'توقفت ✓' : 'انحفظ ✓', 'ok'); closeSheet(); await reload();
      });
    };
  });
}
// ميزات مطعم واحد، داخل صفحته باللوحة
const restSum = off => { const n = FEATURES.filter(f => !featureOn(off, f.k)).length; return n ? `شغالة ${fmt(FEATURES.length - n)} · موقوفة ${fmt(n)}` : 'كلها شغالة'; };
const restFeats = off => FEATURES.map(f => { const no = f.needs?.find(k => !featureOn(off, k)); return `<label class="row switch sub"><div class="main"><b>${f.t}</b>${no ? `<span>ما تشتغل بدون ${nameOf(no)}</span>` : ''}</div><input type="checkbox" data-rf="${f.k}" ${off.includes(f.k) || no ? '' : 'checked'} ${no ? 'disabled' : ''}></label>`; }).join('');
function bindRestFeats(r, el) {
  const bind = () => $$('[data-rf]', el).forEach(x => x.onchange = async () => {
    const k = x.dataset.rf, off = r.features_off.filter(y => y !== k); if (!x.checked) off.push(k);
    $$('[data-rf]', el).forEach(y => { y.disabled = true; }); // وحدة وحدة، حتى ما تلغي وحدة الثانية
    try {
      if (k === 'scan' && x.checked) { const s = await API.adminScanKey(); if (s !== 'ok') throw new Error(KEYS[s] || KEYS.unknown); }
      await API.adminSetRestFeatures(r.id, off); r.features_off = A.feat.off[r.id] = off;
      $('#toasts').innerHTML = ''; // آخر رسالة بس، حتى ما تغطي القائمة
      toast(x.checked ? `اشتغلت: ${nameOf(k)} ✓` : `توقفت: ${nameOf(k)}. البيانات محفوظة`, 'ok');
      if (tabNow() === 'list') drawHome();
    } catch (e) { toast(e.message, 'danger'); }
    $('#rf-l', el).innerHTML = restFeats(r.features_off); $('#rf-s', el).textContent = restSum(r.features_off); bind();
  });
  bind();
}

/* ================= طلبات التسجيل ================= */
const MODES = {
  review: ['ينتظر موافقتي', 'أي مطعم جديد ما يدخل إلا بعد ما تقبله. أيام التجربة تبدي من تقبله.'],
  open: ['يدخل مباشرة', 'أي واحد يسجل يدخل ويجرب 5 أيام بدون ما ينتظرك. إذا سجلوا 20 مطعم بيوم واحد، الباقي ينتظر موافقتك.'],
  closed: ['التسجيل مسدود', 'محد يگدر يسجل مطعم جديد. المطاعم الموجودة ما تتأثر.'],
};
function signupCard(r) {
  return `<div class="card stack"><div class="banner"><b style="font-size:17px;overflow-wrap:anywhere">${esc(r.name)}</b><span class="small muted">${ago(r.created_at)}</span></div>
    <div class="small" style="overflow-wrap:anywhere"><span dir="ltr">${esc(r.email || '—')}</span><br>${r.phone ? `<span class="num" dir="ltr">${esc(r.phone)}</span>` : '<span class="muted">ما كتب رقم</span>'}</div>
    ${r.dup ? `<div class="note warn">نفس الرقم مسجل بـ: ${esc(r.dup)}. ممكن يريد يجدد التجربة المجانية.</div>` : ''}
    ${r.phone ? `<a class="btn ghost sm" target="_blank" rel="noopener" href="${waLink(r.phone, `هلا، وصلنا طلب تسجيل ${r.name} بمخزني`)}">${I.chat} اسأله واتساب</a>` : ''}
    <div class="${r.state === 'pending' ? 'row2' : 'stack'}"><button class="btn sm" data-yes="${r.id}">اقبله</button>${r.state === 'pending' ? `<button class="btn ghost sm" data-no="${r.id}" data-name="${esc(r.name)}">ارفضه</button>` : ''}</div></div>`;
}
function bindSignups(done) {
  $$('[data-yes]').forEach(b => b.onclick = () => busy(b, async () => { const r = await API.adminDecideSignup(b.dataset.yes, true); toast(`${r.name} يدخل لحد ${day(r.subscription_ends_at)} ✓`, 'ok'); await done(); }));
  $$('[data-no]').forEach(b => b.onclick = async () => {
    if (!await confirmBox(`ترفض ${b.dataset.name}؟`, 'ارفضه', true, 'ما يگدر يدخل. تگدر تقبله خلال 7 أيام، وبعدها ينمسح الطلب ويه حسابه.')) return;
    try { await API.adminDecideSignup(b.dataset.no, false); toast('انرفض الطلب', 'ok'); await done(); } catch (e) { toast(e.message, 'danger'); }
  });
}
const price = s => +latin(s).replace(/[^0-9]/g, '') || null;
// صورة الرمز تنقرا هنا بالمتصفح، وينحفظ محتوى الرمز بس مو الصورة
async function readQr(file) {
  await loadScript('../vendor/html5-qrcode.min.js');
  const box = document.createElement('div'); box.id = 'qr-read'; box.hidden = true; document.body.appendChild(box);
  try { return (await new window.Html5Qrcode('qr-read', { formatsToSupport: [window.Html5QrcodeSupportedFormats.QR_CODE], verbose: false }).scanFile(file, false)).trim(); }
  catch { throw new Error('ما لكيت رمز QR بالصورة. اختار صورة أوضح'); }
  finally { box.remove(); }
}
function billSheet(b) {
  sheet(`<h3>السعر وطريقة الدفع</h3><p class="muted" style="margin-top:-4px">يطلعون لكل مدير مطعم مسجل من يضغط "السعر وطريقة الدفع".</p>
    <form class="stack" id="blf"><div class="row2"><label class="f">سعر الشهر (د.ع)<input class="input num" id="bl-m" inputmode="numeric" maxlength="15" placeholder="75000" value="${b?.monthly ? fmt(b.monthly) : ''}"></label>
      <label class="f">سعر أول شهر (د.ع)<input class="input num" id="bl-f" inputmode="numeric" maxlength="15" placeholder="فارغ إذا ماكو خصم" value="${b?.first ? fmt(b.first) : ''}"></label></div>
      <div class="row2"><label class="f">سعر السنة (د.ع)<input class="input num" id="bl-y" inputmode="numeric" maxlength="15" placeholder="فارغ إذا ماكو سنوي" value="${b?.yearly ? fmt(b.yearly) : ''}"></label>
      <label class="f">لأول كم مطعم؟<input class="input num" id="bl-n" inputmode="numeric" maxlength="6" placeholder="فارغ يعني للكل" value="${b?.yearly_max || ''}"></label></div>
      <label class="f">طريقة الدفع<input class="input" id="bl-w" required minlength="2" maxlength="40" placeholder="كي كارد" value="${esc(b?.method || '')}"></label>
      <label class="f">رقم التحويل<input class="input num" id="bl-a" dir="ltr" required maxlength="40" autocomplete="off" value="${esc(b?.account || '')}"></label>
      <div class="f"><b class="small">رمز QR (اختياري)</b><div id="bl-q"></div></div>
      <button class="btn block">حفظ</button></form>`, el => {
    let qr = b?.qr || '';
    const drawQr = async () => {
      $('#bl-q', el).innerHTML = `${qr ? '<div class="qr-box"><div class="qr" id="bl-qi" style="width:150px"></div></div>' : ''}
        <div class="${qr ? 'row2' : 'stack'}"><label class="btn ghost sm file">${qr ? 'بدّل الصورة' : '📷 اختار صورة الرمز'}<input type="file" accept="image/*" id="bl-qf"></label>${qr ? '<button type="button" class="btn ghost sm" id="bl-qx">شيل الرمز</button>' : ''}</div>`;
      $('#bl-qf', el).onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        try { qr = await readQr(f); toast('انقرا الرمز ✓ اضغط حفظ', 'ok'); } catch (x) { toast(x.message, 'danger'); }
        drawQr();
      };
      if (!qr) return;
      $('#bl-qx', el).onclick = () => { qr = ''; drawQr(); };
      await loadScript('../vendor/qrcode.js').then(() => { $('#bl-qi', el).innerHTML = qrSvg(qr); }, () => {});
    };
    drawQr();
    $('#blf', el).onsubmit = async e => {
      e.preventDefault();
      const v = { monthly: price($('#bl-m', el).value), yearly: price($('#bl-y', el).value), yearly_max: price($('#bl-n', el).value), first: price($('#bl-f', el).value), method: $('#bl-w', el).value.trim(), account: latin($('#bl-a', el).value).trim(), qr };
      const prices = PRICE.filter(([k]) => v[k]).map(([k, t]) => `${t} ${money(v[k])}`).join('، ');
      if (!await confirmBox(`المطاعم يحوّلون على ${v.account}؟`, 'إي، صحيح', false, `${v.method} · ${prices || 'بدون سعر'} · ${qr ? 'ويه رمز QR' : 'بدون رمز QR'}. تأكد من الرقم زين، لأن الفلوس تروحله.`)) return billSheet(v);
      try { await API.adminSetBilling(v); toast('انحفظ ✓', 'ok'); await reload(); } catch (x) { toast(x.message, 'danger'); billSheet(v); }
    };
  });
}
function drawList() {
  const draw = () => {
    const q = query.trim().toLowerCase();
    const now = Date.now();
    const list = A.list.filter(r => {
      const [, , days] = subState(r);
      if (filter === 'trial' && !(r.plan === 'trial' && days > 0 && r.is_active)) return false;
      if (filter === 'paid' && !(r.plan !== 'trial' && days > 0 && r.is_active)) return false;
      if (filter === 'expired' && !(days <= 0 && r.is_active)) return false;
      if (filter === 'blocked' && r.is_active) return false;
      if (filter === 'new' && now - new Date(r.created_at) > 7 * 864e5) return false;
      if (filter === 'soon' && !(days > 0 && days <= 7)) return false;
      if (filter === 'idle' && !(!r.last_move_at || now - new Date(r.last_move_at) > 7 * 864e5)) return false;
      return !q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q) || (r.owner_email || '').toLowerCase().includes(q);
    });
    $('#rlist').innerHTML = `<div class="stack">
      <div class="search">${I.search}<input class="input" id="aq" placeholder="دوّر بالاسم أو الكود أو الإيميل" value="${esc(query)}" autocomplete="off"></div>
      <div class="chips">${[['all', 'الكل'], ['paid', 'مشتركين'], ['trial', 'تجريبي'], ['soon', 'ينتهي قريباً'], ['expired', 'منتهي'], ['blocked', 'محظور'], ['new', 'جديد'], ['idle', 'بدون نشاط']].map(([k, t]) => `<button class="chip ${filter === k ? 'on' : ''}" data-f="${k}">${t}</button>`).join('')}</div>
      <div class="list">${list.length ? list.map(r => { const [c, t] = subState(r); return `<button class="row" data-r="${r.id}"><div class="main"><b>${esc(r.name)} <small class="muted num">${esc(r.code)}</small></b>
        <span>${esc(r.owner_email || '—')}</span><span>${r.last_login_at ? 'آخر دخول ' + ago(r.last_login_at) : 'بعده ما دخل'}</span><span>${r.staff} موظف · ${r.items} مادة · ${r.moves_7d} حركة بالأسبوع · ${r.last_move_at ? 'آخر نشاط ' + ago(r.last_move_at) : 'ماكو نشاط'}</span></div>
        <div class="end"><span class="pill ${c}">${t}</span>${r.claim_at ? '<span class="pill warn">💰 طلب دفع</span>' : ''}${r.push_devices ? '' : '<span class="small muted">🔕 بدون إشعارات</span>'}</div></button>`; }).join('') : '<div class="empty">ماكو مطاعم</div>'}</div></div>`;
    const qi = $('#aq'); qi.oninput = () => { query = qi.value; const p = qi.selectionStart; draw(); const n = $('#aq'); n.focus(); n.setSelectionRange(p, p); };
    $$('[data-f]').forEach(b => b.onclick = () => { filter = b.dataset.f; draw(); });
    $$('[data-r]').forEach(b => b.onclick = () => openRest(b.dataset.r));
  };
  draw();
}
// كل تغيير بالاشتراك ينسأل عنه قبل، لأن الضغطة تغير دخول المطعم فوراً
async function openRest(id) {
  sheet('<div class="empty" id="rload">لحظة…</div>');
  try {
    const d = await API.adminDetail(id);
    if (!$('#rload')) return; // سد النافذة قبل ما توصل البيانات
    const r = d.restaurant; const [c, t, days] = subState(r);
    if (r.signup_state) {
      sheet(`<h3>${r.signup_state === 'pending' ? 'طلب تسجيل جديد' : 'طلب مرفوض'}</h3>${signupCard({ ...r, state: r.signup_state, email: d.members[0]?.email, dup: A.signups.find(x => x.id === id)?.dup })}`);
      return bindSignups(async () => { closeSheet(); await render(); });
    }
    sheet(`<h3>${esc(r.name)} <small class="muted num">${esc(r.code)}</small></h3>
      <div class="banner" style="margin-bottom:10px"><span class="pill ${c}">${t}</span><span class="small muted">ينتهي ${day(r.subscription_ends_at)} · سجّل ${day(r.created_at)}</span></div>
      ${d.invited_by ? `<div class="note" style="margin-bottom:10px">🎁 جابه بدعوة: <b>${esc(d.invited_by.name)}</b><br>${d.invited_by.rewarded_at ? `انضافت ${daysText(d.invited_by.days)} للاثنين` : d.invited_by.days ? `من يدفع أول مرة، تنضاف ${daysText(d.invited_by.days)} للاثنين لحالها` : 'الهدية مطفية'}</div>` : ''}
      ${r.is_active ? '' : `<div class="note bad" style="margin-bottom:10px"><b>محظور:</b> لا المدير ولا الموظفين يگدرون يدخلون.${r.block_reason ? '<br>السبب: ' + esc(r.block_reason) : ''}</div>`}
      ${d.claim ? `<div class="card stack" style="margin-bottom:10px;border:2px solid var(--accent)"><b style="font-size:17px">💰 طلب تأكيد دفع ${PAID[d.claim.plan][0]}</b>
        ${[['المبلغ المطلوب', d.claim.amount ? `<span class="num">${money(d.claim.amount)}</span>` : '—'], ['رقم العملية', d.claim.ref ? `<span class="num" style="overflow-wrap:anywhere">${esc(d.claim.ref)}</span>` : 'ما كتبه'], ['انرسل', `${ago(d.claim.claimed_at)} · ${esc(d.claim.by_name)}`]].map(([k, v]) => `<div class="banner"><span class="muted">${k}</span><b>${v}</b></div>`).join('')}
        ${d.claim.dup ? `<div class="note bad">⚠️ رقم العملية هذا انقبل من قبل: ${esc(d.claim.dup)}. ممكن وصل قديم.</div>` : ''}
        ${d.claim.receipt ? `<img class="receipt" id="cl-img" alt="صورة التحويل" src="${esc(d.claim.receipt)}">` : '<p class="small muted" style="margin:0">ما ضاف صورة للتحويل.</p>'}
        <p class="small muted" style="margin:0">الصورة لحالها ما تكفي. افتح تطبيق الدفع وتأكد إن الفلوس دخلت حسابك.</p>
        <div class="row2"><button class="btn" id="cl-ok">وصلت، فعّله</button><button class="btn ghost" id="cl-no">ما وصلت</button></div></div>` : ''}
      <div class="grid2" style="margin-bottom:10px">
        <a class="btn ghost sm" href="#/messages/${r.id}">${I.mail} مراسلة</a>
        ${r.phone ? `<a class="btn ghost sm" target="_blank" rel="noopener" href="${waLink(r.phone)}">${I.chat} واتساب</a>` : ''}
        ${r.is_active ? '<button class="btn danger sm" id="ban">🔒 حظر المطعم</button>' : '<button class="btn sm" id="unban">🔓 فك الحظر</button>'}
      </div>
      ${d.claim ? '' : `<div class="card stack" style="margin-bottom:10px"><b>وصلتك فلوس من هذا المطعم؟</b>
        ${A.bill?.yearly || r.plan === 'yearly' ? '<div class="row2"><button class="btn sm" data-paid="monthly">استلمت شهر</button><button class="btn sm" data-paid="yearly">استلمت سنة</button></div>' : '<button class="btn sm" data-paid="monthly">استلمت شهر</button>'}
        <p class="small muted" style="margin:0">اضغط بس بعد ما تستلم الفلوس. نسألك قبل ما يتفعل.</p></div>`}
      <form class="card stack" id="dyf" style="margin-bottom:10px"><label class="f">كم يوم يدخل من اليوم؟<input class="input" id="dy" type="number" inputmode="numeric" min="0" max="3650" required placeholder="مثلاً 15"></label>
        <div class="chips">${[3, 7, 15, 30].map(n => `<button type="button" class="chip" data-dy="${n}">${n} يوم</button>`).join('')}</div>
        <button class="btn dark" id="dygo">حدد الأيام</button><p class="small muted" style="margin:0">بعد ما تخلص الأيام يشوف بياناته بس وما يسجل. حتى تمنعه من الدخول نهائياً احظره.</p></form>
      <div class="row2" style="margin-bottom:14px"><select class="input" id="pl" aria-label="الخطة">${Object.entries(PLANS).filter(([k]) => k !== 'yearly' || r.plan === k || A.bill?.yearly).map(([k, v]) => `<option value="${k}" ${r.plan === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="btn ghost" id="plgo">تغيير الخطة فقط</button></div>
      <div class="list" style="margin-bottom:14px"><details class="fold" id="rf"><summary><div class="main"><b>الميزات</b><span id="rf-s">${restSum(r.features_off)}</span></div></summary><div id="rf-l">${restFeats(r.features_off)}</div></details></div>
      ${d.history.length ? `<h3 style="font-size:16px">تغييرات الاشتراك</h3>
      <div class="list" style="margin-bottom:12px">${d.history.map((h, i) => `<div class="row" style="cursor:default"><div class="main"><b>${esc(subText(h.after))}</b><span>كان: ${esc(subText(h.before))}</span><span>${ago(h.created_at)}</span></div><button class="btn ghost sm" data-undo="${i}">رجّعه</button></div>`).join('')}</div>` : ''}
      <h3 style="font-size:16px">المدراء</h3>
      <div class="list" style="margin-bottom:12px">${d.members.map(m => `<div class="row" style="cursor:default"><div class="main"><b>${esc(m.name)}</b><span dir="ltr" style="text-align:right">${esc(m.email)}</span>${m.last_sign_in_at ? `<span>آخر تسجيل دخول ${ago(m.last_sign_in_at)}</span>` : ''}</div><span class="pill">${m.role === 'owner' ? 'صاحب المطعم' : 'مدير'}</span></div>`).join('') || '<div class="empty">—</div>'}</div>
      <h3 style="font-size:16px">الموظفين</h3>
      <div class="list" style="margin-bottom:12px">${d.staff.map(s => `<div class="row" style="cursor:default"><div class="main"><b>${esc(s.name)}</b><span>${s.role === 'storekeeper' ? 'أمين مخزن' : 'موظف'}${s.active ? '' : ' · موقوف'}${s.failed_attempts ? ' · محاولات غلط ' + s.failed_attempts : ''}</span></div>${s.locked ? `<button class="btn sm" data-unl="${s.id}">فك القفل</button>` : ''}</div>`).join('') || '<div class="empty">ماكو موظفين</div>'}</div>
      <h3 style="font-size:16px">آخر الحركات</h3>
      <div class="list" style="margin-bottom:12px">${d.recent_moves.map(m => moveRow({ ...m, items: { name: m.item, unit: m.unit }, reversed_by: m.reversed ? 1 : null })).join('') || '<div class="empty">ماكو حركات</div>'}</div>
      <h3 style="font-size:16px">آخر الإشعارات</h3>
      <div class="list">${d.recent_notifications.map(n => `<div class="row" style="cursor:default"><span class="dot ${n.severity}"></span><div class="main"><b>${esc(n.title)}</b><span style="white-space:pre-line">${esc(n.body)}</span></div><div class="end"><span class="small muted">${ago(n.created_at)}</span><span class="small">${n.pushed ? '📲' : ''}</span></div></div>`).join('') || '<div class="empty">ماكو إشعارات</div>'}</div>`, el => {
      const save = (btn, patch, msg) => busy(btn, async () => { const x = await API.adminSetSub(id, patch); toast(msg(x), 'ok'); await reload(); openRest(id); });
      const ask = async (patch, msg, ...q) => { if (await confirmBox(...q)) { sheet('<div class="empty">لحظة…</div>'); try { toast(msg(await (typeof patch === 'function' ? patch() : API.adminSetSub(id, patch))), 'ok'); await reload(); } catch (e) { toast(e.message, 'danger'); } } openRest(id); };
      const until = x => day(x.subscription_ends_at);
      // دفع: استلام مباشر، أو قبول طلب المدير
      const paid = (plan, act, price = A.bill?.[plan]) => {
        const [word, days] = PAID[plan], g = d.invited_by && !d.invited_by.rewarded_at ? d.invited_by.days : 0, end = new Date(Math.max(Date.now(), new Date(r.subscription_ends_at)) + (days + g) * 864e5);
        ask(act, x => `تفعّل لحد ${until(x)} ✓`, `استلمت فلوس ${word} من ${r.name}؟`, 'إي، فعّله', false, `${price ? `السعر ${money(price)}. ` : ''}ينضاف ${days} يوم${g ? ` و${daysText(g)} هدية الدعوة` : ''}، ويشتغل لحد ${day(end)}.`);
      };
      $$('[data-paid]', el).forEach(b => b.onclick = () => paid(b.dataset.paid, { plan: b.dataset.paid, add_days: PAID[b.dataset.paid][1], is_active: true }));
      if (d.claim) {
        $('#cl-ok', el).focus({ preventScroll: true }); // حتى يبقى الطلب بأول الشاشة وما تنزل لخانة الأيام
        $('#cl-ok', el).onclick = () => paid(d.claim.plan, () => API.adminDecidePayment(d.claim.id, true), d.claim.amount);
        $('#cl-no', el).onclick = () => rejectSheet(r, d.claim);
        $('#cl-img', el) && ($('#cl-img', el).onclick = e => e.target.classList.toggle('full'));
      }
      $('#unban', el) && ($('#unban', el).onclick = () => ask({ is_active: true }, () => 'انفك الحظر ✓', `تفك الحظر عن ${r.name}؟`, 'فك الحظر', false, days > 0 ? `باقيله ${days} يوم، ويرجع يشتغل عادي.` : 'أيامه خلصانة، فيشوف بياناته بس. حتى يسجل حددله أيام.'));
      $$('[data-undo]', el).forEach(b => b.onclick = () => {
        const w = d.history[b.dataset.undo].before;
        ask({ plan: w.plan, ends_at: w.subscription_ends_at, is_active: w.is_active, block_reason: w.block_reason }, () => 'رجع مثل ما كان ✓', `ترجّع اشتراك ${r.name} مثل ما كان؟`, 'رجّعه', false, subText(w));
      });
      bindRestFeats(r, el);
      $$('[data-dy]', el).forEach(b => b.onclick = () => { $('#dy', el).value = b.dataset.dy; });
      $('#dyf', el).onsubmit = e => { e.preventDefault(); save($('#dygo', el), { days: +$('#dy', el).value }, x => `يدخل لحد ${until(x)} ✓`); };
      $('#ban', el) && ($('#ban', el).onclick = () => blockSheet(r));
      $('#plgo', el).onclick = () => save($('#plgo', el), { plan: $('#pl', el).value }, () => 'تغيرت الخطة ✓');
      $$('[data-unl]', el).forEach(b => b.onclick = () => busy(b, async () => { await API.adminUnlock(b.dataset.unl); toast('انفك القفل ✓', 'ok'); await reload(); openRest(id); }));
    });
  } catch (e) { closeSheet(); toast(e.message, 'danger'); }
}
function rejectSheet(r, claim) {
  sheet(`<h3>فلوس ${esc(r.name)} ما وصلت؟</h3><p class="muted" style="margin-top:0">الطلب ينرفض ويوصل للمدير السبب، ويگدر يدز طلب جديد. اشتراكه ما يتغير.</p>
    <form class="stack" id="rjf"><label class="f">السبب <small>(يطلع للمدير)</small><input class="input" id="rj-r" maxlength="200" value="ما لگينا التحويل عدنا"></label>
      <div class="row2"><button type="button" class="btn ghost" id="rj-no">رجوع</button><button class="btn danger" id="rj-go">ارفض الطلب</button></div></form>`, el => {
    $('#rj-no', el).onclick = () => openRest(r.id);
    $('#rjf', el).onsubmit = e => { e.preventDefault(); busy($('#rj-go', el), async () => { await API.adminDecidePayment(claim.id, false, $('#rj-r', el).value); toast('انرفض الطلب ووصل خبر للمدير ✓', 'ok'); await reload(); openRest(r.id); }); };
  });
}
function blockSheet(r) {
  sheet(`<h3>تحظر ${esc(r.name)}؟</h3><p class="muted" style="margin-top:0">المدراء والموظفين ينمنعون من الدخول هسه. البيانات تبقى محفوظة وترجع لما تفك الحظر.</p>
    <form class="stack" id="bf"><label class="f">السبب <small>(يطلع للمدير)</small><input class="input" id="b-r" maxlength="200" value="ما اندفع الاشتراك"></label>
      <div class="row2"><button type="button" class="btn ghost" id="b-no">إلغاء</button><button class="btn danger" id="b-go">حظر</button></div></form>`, el => {
    $('#b-no', el).onclick = () => openRest(r.id);
    $('#bf', el).onsubmit = e => { e.preventDefault(); busy($('#b-go', el), async () => { await API.adminSetSub(r.id, { is_active: false, block_reason: $('#b-r', el).value }); toast('انحظر ✓', 'ok'); closeSheet(); render(); }); };
  });
}

/* ================= التنبيهات ================= */
function drawAlerts(list) {
  const fresh = list.filter(n => !n.is_read).length;
  $('#main').innerHTML = `${push.banner(true)}
    <div class="section-h" style="margin-top:6px"><h2>${fresh} غير مقروءة</h2>${fresh ? '<button class="btn ghost sm" id="all">تعليم الكل كمقروء</button>' : ''}</div>
    <div class="list">${list.length ? list.map(notifRow).join('') : '<div class="empty">ماكو تنبيهات بعد. أول ما يسجل مطعم جديد أو يدفع واحد يوصلك هنا.</div>'}</div>`;
  push.bind();
  $$('[data-n]').forEach(b => b.onclick = async () => {
    const n = list.find(x => x.id === b.dataset.n);
    if (!n.is_read) { n.is_read = true; b.classList.remove('unread'); API.adminMarkRead(n.id).then(refreshUnread, () => {}); }
    if (n.restaurant_id) openRest(n.restaurant_id);
  });
  $('#all') && ($('#all').onclick = () => busy($('#all'), async () => { await API.adminMarkRead(); await refreshUnread(); render(); }));
}

/* ================= الرسائل ================= */
const TARGETS = { all: 'كل المطاعم', paid: 'المشتركين', trial: 'التجريبي', expired: 'المنتهي اشتراكهم' };
const MSG_TPL = [['تحديث جديد', 'تحديث جديد بمخزني', 'نزل تحديث جديد. سد التطبيق وافتحه من جديد حتى يوصلك.\nالجديد: '], ['تذكير بالدفع', 'تذكير بالاشتراك', 'اشتراككم قرب يخلص. افتحوا الإعدادات واضغطوا "السعر وطريقة الدفع"، أو تواصلوا ويانا واتساب: ' + WHATSAPP],
  ['صيانة', 'صيانة قصيرة', 'التطبيق راح يتوقف شوية للصيانة. بياناتكم محفوظة.']];
const openChat = window.MKChat({ $, $$, esc, uuid, toast, busy });
let chat = null;
// #/messages المحادثات، و #/messages/all رسالة جماعية، و #/messages/رقم المطعم محادثته
const drawMessages = (data, arg) => arg === 'all' ? drawBroadcast(data) : arg ? drawThread(data, arg) : drawChats(data);
function drawChats(list) {
  $('#main').innerHTML = `${push.banner()}<div class="row2" style="margin-bottom:14px"><button class="btn" id="c-new">${I.edit} محادثة جديدة</button><a class="btn ghost" href="#/messages/all">${I.send} رسالة جماعية</a></div>
    <div class="list">${list.map(c => `<a class="row ${c.unread ? 'unread' : ''}" href="#/messages/${c.id}"><div class="main" style="min-width:0"><b>${esc(c.name)}</b><span class="cut">${c.admin ? 'إنت: ' : ''}${esc(c.body)}</span></div><div class="end"><span class="small muted">${ago(c.at)}</span>${c.unread ? `<span class="pill bad num">${fmt(c.unread)}</span>` : ''}</div></a>`).join('')
      || '<div class="empty">ماكو محادثات بعد.<br>أول ما يكتبلك مطعم تطلع رسالته هنا، وتگدر إنت تبدي ويا أي مطعم.</div>'}</div>`;
  push.bind();
  $('#c-new').onclick = () => {
    const all = A.list.filter(r => r.is_active);
    sheet(`<h3>ويا أي مطعم؟</h3><input class="input" id="c-q" type="search" placeholder="اسم المطعم أو الكود" aria-label="بحث"><div class="list" id="c-l" style="margin-top:10px"></div>`, el => {
      const draw = () => { const q = $('#c-q', el).value.trim().toLowerCase(); $('#c-l', el).innerHTML = all.filter(r => !q || (r.name + ' ' + r.code).toLowerCase().includes(q)).slice(0, 50).map(r => `<a class="row" href="#/messages/${r.id}"><div class="main"><b>${esc(r.name)}</b><span class="num">${esc(r.code)}</span></div></a>`).join('') || '<div class="empty">ماكو مطعم بهذا الاسم</div>'; };
      $('#c-q', el).oninput = draw; draw();
    });
  };
}
async function drawThread(p, id) {
  $('#main').innerHTML = `<div class="talk-head"><a class="icon-btn" href="#/messages" aria-label="رجوع">${I.back}</a><div class="main"><b>${esc(p.name)}</b><span class="small muted">${p.push ? 'توصله رسالتك إشعار على الموبايل' : 'ما مشغّل إشعارات الموبايل، فيشوف رسالتك من يفتح التطبيق'}</span></div><button class="btn ghost sm" id="c-rest">تفاصيل</button></div><div id="cbox"></div>`;
  $('#c-rest').onclick = () => openRest(id);
  chat = await openChat($('#cbox'), { key: id, admin: true, first: p, stop: p.stop, load: before => API.adminChat(id, before), send: (text, cid) => API.adminChatSend(id, text, cid), seen: refreshUnread,
    quick: [['شلون أساعدك؟', 'هلا بيك، شلون أگدر أساعدك؟'], ['تم الحل', 'تم حل المشكلة ✓ إذا بعدها موجودة اكتبلي.'], ['شلون التجربة؟', 'هلا، شلون وياكم مخزني؟ إذا أكو شي صعب عليكم اكتبولي وأساعدكم.']],
    empty: 'ماكو رسائل بعد. اكتب أول رسالة وتوصل لمدير المطعم.' });
}
function drawBroadcast(log) {
  const active = A.list.filter(r => r.is_active), left = r => new Date(r.subscription_ends_at) > new Date();
  const count = t => active.filter(r => t === 'all' || (t === 'expired' ? !left(r) : left(r) && (r.plan === 'trial') === (t === 'trial'))).length;
  $('#main').innerHTML = `<div class="talk-head"><a class="icon-btn" href="#/messages" aria-label="رجوع">${I.back}</a><div class="main"><b>رسالة جماعية</b><span class="small muted">توصل لتنبيهات المدراء، ولموبايلهم إذا مشغّلين الإشعارات</span></div></div>
    <form class="card stack" id="mf">
      <label class="f">لمن؟<select class="input" id="m-to">${Object.entries(TARGETS).map(([k, t]) => `<option value="${k}">${t} (${count(k)})</option>`).join('')}</select></label>
      <div class="chips">${MSG_TPL.map(([t], i) => `<button type="button" class="chip" data-mt="${i}">${t}</button>`).join('')}</div>
      <label class="f">العنوان<input class="input" id="m-t" required minlength="2" maxlength="80"></label>
      <label class="f">الرسالة<textarea class="input" id="m-b" rows="4" required minlength="2" maxlength="600"></textarea></label>
      <button class="btn block" id="m-go">${I.send} إرسال</button></form>
    <div class="section-h"><h2>رسائلك السابقة</h2></div>
    <div class="list">${log.map(m => `<div class="row" style="cursor:default"><div class="main"><b>${esc(m.title)}</b><span style="white-space:pre-line">${esc(m.body)}</span><span>${esc(m.target === 'one' ? m.restaurant_name || 'مطعم انحذف' : TARGETS[m.target])} · انقرت من ${m.seen} من ${m.sent}</span></div><div class="end"><span class="small muted">${ago(m.created_at)}</span></div></div>`).join('') || '<div class="empty">بعدك ما دزيت رسالة</div>'}</div>`;
  $$('[data-mt]').forEach(b => b.onclick = () => { const [, t, x] = MSG_TPL[b.dataset.mt]; $('#m-t').value = t; $('#m-b').value = x; $('#m-b').focus(); });
  $('#mf').onsubmit = async e => {
    e.preventDefault();
    const to = $('#m-to').value, title = $('#m-t').value, body = $('#m-b').value;
    if (!await confirmBox(`ترسل "${title.trim()}" لـ${TARGETS[to]} (${count(to)})؟`, 'إرسال')) return;
    busy($('#m-go'), async () => { const n = await API.adminSend(title, body, to, null); toast(`وصلت لـ${n === 1 ? 'مطعم واحد' : fmt(n) + (n < 11 ? ' مطاعم' : ' مطعم')} ✓`, 'ok'); go('#/messages/all'); });
  };
}

/* ================= المشاكل والنسخة الاحتياطية ================= */
// النسخة تشتغل كل يوم، فإذا مرت 36 ساعة بدونها معناها اكو عطل
const backupOk = at => at && Date.now() - new Date(at) < 36 * 36e5;
function backupBar(at) {
  const ok = backupOk(at);
  return `<div class="note ${ok ? '' : 'bad'} banner" style="margin-bottom:14px"><span><b>النسخة الاحتياطية</b><br><span class="small">${at ? 'آخر وحدة: ' + ago(at) : 'ما انرسلت ولا وحدة بعد'}</span></span><button class="btn ghost sm" id="bk-go">أرسل نسخة هسه</button></div>`;
}
function drawProblems() {
  const order = { danger: 0, warning: 1, info: 2 };
  const list = [...A.probs].sort((a, b) => order[a.severity] - order[b.severity]);
  const fix = p => p.kind === 'locked_staff' ? `<button class="btn sm" data-pu="${p.ref_id}">فك القفل</button>` : '';
  $('#main').innerHTML = list.length ? `<div class="list">${list.map(p => `<div class="row" style="cursor:default"><span class="dot ${p.severity}"></span><div class="main"><b>${esc(p.restaurant_name)}</b><span>${esc(p.message)}</span></div><div class="end" style="flex-direction:row;gap:6px;display:flex">${fix(p)}<button class="btn ghost sm" data-pd="${p.restaurant_id}">تفاصيل</button></div></div>`).join('')}</div>`
    : A.errs.length ? '' : '<div class="card empty">ماكو أي مشكلة هسه 👌</div>';
  if (A.errs.length) $('#main').insertAdjacentHTML('beforeend', `<div class="section-h"><h2>أعطال التطبيق (آخر 7 أيام)</h2></div><div class="list">${A.errs.map(x => `<div class="row" style="cursor:default"><span class="dot danger"></span><div class="main"><b dir="auto" style="overflow-wrap:anywhere">${esc(x.message)}</b><span dir="ltr" style="text-align:right;overflow-wrap:anywhere">${esc([x.source, x.route && '#/' + x.route, x.agent, x.version && 'v' + x.version].filter(Boolean).join(' · '))}</span></div><div class="end"><span class="pill">${fmt(x.hits)} مرة</span><span class="small muted">${ago(x.last_at)}</span></div></div>`).join('')}</div>`);
  $$('[data-pu]').forEach(b => b.onclick = () => busy(b, async () => { await API.adminUnlock(b.dataset.pu); toast('انفك القفل ✓', 'ok'); render(); }));
  $$('[data-pd]').forEach(b => b.onclick = () => openRest(b.dataset.pd));
}

/* ================= المساعد الذكي ================= */
const TOOL_T = { set_subscription: 'تعديل اشتراك', unlock_staff: 'فك قفل موظف', reverse_movement: 'تصحيح حركة', sql_query: 'قرا من قاعدة البيانات' };
function mdLite(t) { return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
function drawAI() {
  let chat = store.get('mk-ai-chat', []);
  const sugg = ['شنو المشاكل اللي تحتاج انتباه اليوم؟', 'منو اشتراكه قرب يخلص؟', 'أكثر مطعم نشط هذا الأسبوع', 'شكد مطعم سجّل هذا الشهر؟'];
  const draw = (busyNow) => {
    if (tabNow() !== 'ai') return;
    $('#main').innerHTML = `<div class="chat" id="chat">
      ${chat.length ? '' : `<div class="card"><b>هلا 👋</b><p class="muted" style="margin:6px 0 0">اسألني أي شي عن المطاعم، أو گلي شنو أصلّح. أگدر أقرا كل البيانات، وأمدد الاشتراكات، وأفك قفل الموظفين، وأصحح الحركات الغلط.</p></div>
        <div class="chips" style="flex-wrap:wrap">${sugg.map(q => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>`}
      ${chat.map(m => `<div class="msg ${m.role === 'user' ? 'u' : 'a'}">${mdLite(m.content)}${(m.actions || []).length ? `<div class="acts">${m.actions.map(a => `<span class="pill ${a.ok ? 'ok' : 'bad'}">${a.ok ? '✓' : '✗'} ${TOOL_T[a.tool] || a.tool}</span>`).join('')}</div>` : ''}</div>`).join('')}
      ${busyNow ? '<div class="msg a muted">يفكر…</div>' : ''}
    </div>
    <form class="chat-form" id="cfm"><textarea class="input" id="cin" rows="1" placeholder="اكتب رسالتك…" ${busyNow ? 'disabled' : ''}></textarea><button class="btn" id="csend" ${busyNow ? 'disabled' : ''}>إرسال</button></form>
    ${chat.length ? '<button class="btn ghost sm" id="cclr" style="margin-top:8px">محادثة جديدة</button>' : ''}`;
    const box = $('#chat'); box.lastElementChild && box.lastElementChild.scrollIntoView({ block: 'end' });
    $$('[data-q]').forEach(b => b.onclick = () => send(b.dataset.q));
    $('#cclr') && ($('#cclr').onclick = () => { chat = []; store.del('mk-ai-chat'); draw(); });
    const inp = $('#cin');
    inp.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#cfm').requestSubmit(); } };
    $('#cfm').onsubmit = e => { e.preventDefault(); const v = inp.value.trim(); if (v) send(v); };
  };
  const send = async (text) => {
    chat.push({ role: 'user', content: text }); store.set('mk-ai-chat', chat.slice(-40)); draw(true);
    try {
      const r = await API.aiChat(chat.map(m => ({ role: m.role, content: m.content })));
      chat.push({ role: 'assistant', content: r.reply || '—', actions: (r.actions || []).filter(a => a.tool !== 'sql_query') });
      if ((r.actions || []).some(a => a.tool !== 'sql_query' && a.ok)) { try { await load(); } catch { /* ignore */ } }
    } catch (e) { chat.push({ role: 'assistant', content: '⚠️ ' + e.message }); }
    store.set('mk-ai-chat', chat.slice(-40)); draw();
  };
  draw();
}

/* ================= التشغيل ================= */
window.addEventListener('hashchange', render);
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - loadedAt > 60e3 && idle()) { refreshUnread(); render(); } });
navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.type === 'open' && e.data.url) go('#' + (e.data.url.split('#')[1] || '/alerts')); });
if ('serviceWorker' in navigator) swReady().catch(() => {});
API.onSignedOut(() => { if (on) login('انتهت الجلسة، سجّل دخول من جديد.'); });
start();
})();
