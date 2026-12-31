/* مخزني — التطبيق */
(function () {
'use strict';
const VERSION = (document.currentScript?.src.match(/[?&]v=(\d+)/) || [])[1] || '';

/* ================= أدوات ================= */
const { FEATURES, featureOn, $, $$, esc, fmt, money, uuid, store, WHATSAPP, daysText, dateStr, timeStr, TYPE, I, toast, beep, sheet, closeSheet, confirmBox, busy, priceDiff, notifRow, moveRow, moveName, isIOS, standalone, installCard, latin, phoneNo, emailError, waLink, swReady, makePush, loadScript, qrSvg, qrPng } = window.UI;
const BASE = location.origin + location.pathname.replace(/index\.html$/, '');

function startOf(period) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (period === 'week') d.setDate(d.getDate() - 6);
  if (period === 'month') d.setDate(1);
  return d.toISOString();
}
const isoDay = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const dayText = s => s ? String(s).slice(0, 10).split('-').join('/') : '—';
const daysTo = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number), t = new Date(); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5); };
// الأيام الباقية من الاشتراك
const daysLeft = r => Math.ceil((new Date(r.subscription_ends_at) - new Date()) / 864e5);
// فترة التقرير أو السجل: f = { period, a, b }
function rangeOf(f) {
  if (f.period === 'all') return {};
  if (f.period !== 'custom') return { from: startOf(f.period) };
  const at = (s, add) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d + add).toISOString(); };
  return { from: at(f.a, 0), to: at(f.b, 1) };
}
const rangeText = f => f.period === 'custom' ? dayText(f.a) + ' - ' + dayText(f.b) : f.period === 'all' ? 'كل الفترة' : f.period === 'today' ? dayText(isoDay()) : dayText(isoDay(new Date(startOf(f.period)))) + ' - ' + dayText(isoDay());
function rangeBar(f, all) {
  return `<div class="seg">${[['today', 'اليوم'], ['week', 'أسبوع'], ['month', 'الشهر'], ...(all ? [['all', 'الكل']] : []), ['custom', 'تاريخ']].map(([k, t]) => `<button class="${f.period === k ? 'on' : ''}" data-p="${k}">${t}</button>`).join('')}</div>
    ${f.period === 'custom' ? `<form class="range" id="rg"><label class="f">من<input class="input" type="date" id="rg-a" value="${f.a}" max="${isoDay()}"></label><label class="f">إلى<input class="input" type="date" id="rg-b" value="${f.b}" max="${isoDay()}"></label><button class="btn sm">عرض</button></form>` : ''}`;
}
function bindRange(f, reload) {
  $$('[data-p]').forEach(b => b.onclick = () => { f.period = b.dataset.p; if (f.period === 'custom' && !f.a) { f.a = isoDay(new Date(startOf('month'))); f.b = isoDay(); } reload(); });
  $('#rg') && ($('#rg').onsubmit = e => {
    e.preventDefault();
    const a = $('#rg-a').value, b = $('#rg-b').value;
    if (!a || !b) return toast('اختار التاريخين', 'danger');
    [f.a, f.b] = a <= b ? [a, b] : [b, a]; reload();
  });
}
// حفظ ملف: بالآيفون عبر قائمة المشاركة، وبالباقي تنزيل عادي
function saveFile(name, blob) {
  const file = new File([blob], name, { type: blob.type });
  if (isIOS && navigator.canShare?.({ files: [file] })) {
    return sheet(`<h3>الملف جاهز</h3><p class="muted small" style="margin-top:-6px">${esc(name)}</p><button class="btn block" id="sf-go">حفظ أو إرسال الملف</button>`, el => {
      $('#sf-go', el).onclick = () => navigator.share({ files: [file] }).then(closeSheet, () => {});
    });
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast('نزل الملف: ' + name, 'ok');
}
const fileName = t => `${MKI18N.tr(t)} - ${S.rest.name} - ${isoDay()}.xlsx`.replace(/[\\/:*?"<>|]/g, ' ');
const moveSheetRows = list => [['التاريخ', 'المادة', 'النوع', 'الكمية', 'الوحدة', 'كلفة الوحدة (د.ع)', 'القيمة (د.ع)', 'السبب', 'ملاحظة', 'منو سجّلها', 'الحالة'],
  ...list.map(m => [new Date(m.created_at), m.items?.name, moveName(m), +m.qty, m.items?.unit, +m.cost_iqd, Math.round(+m.qty * m.cost_iqd), m.reason, m.note, m.actor_name, m.reversed_by ? 'ملغية' : ''])];
const stockRows = () => [['المادة', 'المخزن', 'القسم', 'الموجود', 'الوحدة', 'الحد الأدنى', 'سعر الوحدة', 'العملة', 'القيمة (د.ع)', 'أقرب صلاحية'],
  ...S.items.filter(i => !i.archived).map(i => [i.name, storeName(i.store), i.category, +i.stock, i.unit, +i.min_qty, +i.cost_price, i.cost_currency === 'USD' ? 'دولار' : 'دينار', Math.round(Math.max(+i.stock, 0) * itemCost(i)), window.MKExport.day(i.expiry_date)])];
// طباعة أو حفظ PDF من نافذة الطباعة
function printDoc(title, html) {
  let area = $('#print-area'); if (!area) { area = document.createElement('div'); area.id = 'print-area'; document.body.appendChild(area); }
  area.innerHTML = `<div class="doc"><header><div><h1>${esc(title)}</h1><p>${esc(S.rest?.name || '')}</p></div><p>${dateStr(Date.now())}</p></header>${html}</div>`;
  setTimeout(() => window.print(), 200);
}
const docTable = (head, rows) => `<table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(x => `<tr>${x.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

const SUMMARY_HOURS = [[20, '8 مساءً'], [21, '9 مساءً'], [22, '10 مساءً'], [23, '11 مساءً'], [0, '12 نص الليل'], [1, '1 بعد نص الليل'], [2, '2 بعد نص الليل'], [3, '3 بعد نص الليل'], [4, '4 الفجر']];
const REASONS = {
  out: ['مطبخ', 'تحضير', 'ضيافة', 'وجبة موظفين', 'فرع ثاني'],
  waste: ['منتهي الصلاحية', 'خربان', 'انسكب / انكسر', 'رجّعه زبون'],
  in: ['فاتورة مورد', 'شراء من السوق', 'تحويل من فرع'],
};
const UNITS = ['كيلو', 'غرام', 'لتر', 'قطعة', 'كارتون', 'علبة', 'كيس', 'باكيت', 'قنينة', 'صندوق', 'طبقة'];
/* ================= حالة التطبيق ================= */
const S = {
  mode: null,          // 'owner' | 'staff'
  rests: [], rest: null,
  items: [], itemsAt: 0,
  unread: 0,
  staff: store.get('mk-staff', null), // جلسة الموظف
  sItems: store.get('mk-staff-items', []),
  queue: store.get('mk-queue', []),
  failed: store.get('mk-failed', []),   // حركات بدون نت رفضها السيرفر
  sups: [],
};
const rid = () => S.rest?.id;
// المخازن الثلاثة. اسم كل واحد يكتبه المدير
const STORES = ['المخزن الأول', 'المخزن الثاني', 'المخزن الثالث'];
const storeName = (n, names = S.rest?.store_names) => names?.[(n || 1) - 1] || STORES[(n || 1) - 1];
const nameKey = i => i.name.trim().toLowerCase();
// نفس المادة بمخزنين: label يگول المادة بيا مخزن حتى ما يختار الغلط. other و otherUse: الموجود والسحب بالمخازن الثانية.
// lead: المادة الأساسية منهم، هي اللي تطلع بالنواقص وقائمة الطلب حتى ما تنطلب مرتين
function labels(list, names) {
  const same = {};
  list.forEach(i => { if (!i.archived) (same[nameKey(i)] ||= []).push(i); });
  list.forEach(i => {
    const all = same[nameKey(i)] || [], twins = i.archived || all.length < 2 ? [] : all.filter(x => x !== i && x.unit === i.unit);
    i.label = all.length > 1 ? `${i.name} (${storeName(i.store, names)})` : i.name;
    i.other = twins.reduce((a, x) => a + Math.max(+x.stock, 0), 0); i.otherUse = twins.reduce((a, x) => a + (x.use || 0), 0);
    i.lead = !twins.some(x => +x.min_qty > +i.min_qty || +x.min_qty === +i.min_qty && (x.store || 1) < (i.store || 1));
  });
  return list;
}
const canWrite = () => S.rest && S.rest.is_active && new Date(S.rest.subscription_ends_at) > new Date();
// الميزة شغالة بهذا المطعم؟ صاحب المنصة يوقفها من لوحة الإدارة، والبيانات تبقى محفوظة
const on = k => featureOn(S.rest?.features_off, k);
const pageOff = name => FEATURES.find(f => f.pages.includes(name) && !on(f.k));
// أي رابط لصفحة موقوفة ينخفي، وين ما چان
function hideOff() {
  let el = $('#off-links'); if (!el) { el = document.createElement('style'); el.id = 'off-links'; document.head.appendChild(el); }
  const css = FEATURES.filter(f => !on(f.k)).flatMap(f => f.pages).map(p => `a[href="#/${p}"],a[href^="#/${p}/"]`).join(',');
  el.textContent = css && css + '{display:none!important}';
}
const push = makePush({
  flag: () => 'mk-push-on-' + rid(), save: s => API.savePush(rid(), s), onChange: () => render(),
  text: { app: 'مخزني', why: 'حتى يوصلك كل سحب حتى لو التطبيق مسدود', test: 'هيج راح توصلك تنبيهات المخزن ✓', done: 'تمام! إشعارات المخزن راح توصل لهذا الموبايل' },
});
// آخر قائمة مطاعم تنحفظ بالجهاز، فالتطبيق يفتح مباشرة وبعدها يتأكد من السيرفر
const keepRests = () => store.set('mk-rests', { uid: API.saved()?.user.id, list: S.rests });
const itemCost = it => (it?.cost_currency === 'USD' ? (+it.cost_price) * (+S.rest?.usd_rate || 1500) : +it?.cost_price || 0);

/* ================= عناصر عامة ================= */
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('انتسخ ✓', 'ok'); }
  catch { prompt(MKI18N.tr('انسخ:'), text); }
}

/* ================= الموجّه ================= */
const routes = {};
function go(h) { if (location.hash === h) render(); else location.hash = h; }
window.addEventListener('hashchange', render);
function render() {
  if (S.hold) return; // الدخول بعده يتحمل، و startOwner يعرض الصفحة لما يخلص
  const h = location.hash.replace(/^#\/?/, '');
  const [name, ...args] = h.split('/');
  closeSheet();
  if (name === 'demo') return S.mode ? location.reload() : startDemo();
  if (S.demo && REAL.includes(name)) return location.reload();
  // لوحة الإدارة صارت تطبيق لحالها، والروابط القديمة تروح لها
  if (name === 'admin') return location.replace('panel/' + (args.length ? '#/' + args.join('/') : ''));
  // روابط QR على الرفوف
  if (name === 'q' && args[0]) {
    if (S.staff) return go('#/s/item/' + args[0]);
    if (S.mode === 'owner') return go('#/move/out/' + args[0]);
    store.set('mk-pending-item', args[0]); return go('#/enter');
  }
  if (name === 'about') return LP.page();
  if (name === 'staff-login' && S.mode !== 'staff') return staffLogin(args[0]);
  if (S.mode === 'staff') {
    if (name !== 's') return go('#/s');
    return staffHome(args);
  }
  if (S.mode === 'owner') {
    if (!S.rest) return onboard();
    syncRest();
    if (!S.rest.is_active && name !== 'pay') return blockedScreen();
    // هاي الصفحات تطلع فوراً من المحفوظ. الباقي يحتاج إعدادات المطعم الحالية (بداية الدوام وسعر الدولار)، فينتظر أول تحديث
    if (S.fresh && routes[name] && !['home', 'items', 'alerts', 'more', 'pay'].includes(name)) {
      shell('', '<div class="empty">لحظة…</div>', { back: '#/home' });
      return S.fresh.then(() => { if (location.hash.replace(/^#\/?/, '') === h) render(); });
    }
    hideOff();
    if (pageOff(name)) return stoppedPage(pageOff(name));
    const fn = routes[name] || routes.home;
    return fn(...args);
  }
  // غير مسجّل: إذا أكو جلسة مدير محفوظة ندخل مباشرة
  if (!render.checked && name !== 'staff-login') {
    render.checked = true;
    return API.session().then(s => s ? startOwner().catch(offline) : render(), () => render());
  }
  if (name === 'code' || ((!name || name === 'home') && pendingCode())) return codeScreen();
  if (name === 'login') return ownerAuth('login');
  if (name === 'signup') return ownerAuth('signup');
  if (name === 'staff-login') return staffLogin(args[0]);
  // رابط الموقع من المتصفح: صفحة التعريف للكل، وزر الدخول فوگ. اللي فتح التطبيق من أيقونته، أو داخل من قبل وفتح رابط صفحة: الدخول مباشرة
  if (name !== 'enter' && !standalone() && (!name || !LP.known())) return LP.page();
  return welcome();
}

/* ================= المطعم التجريبي (demo.js): نفس الصفحات ببيانات مثال، بدون سيرفر وبدون حفظ ================= */
const REAL = ['', 'about', 'enter', 'login', 'signup', 'code', 'staff-login', 'pay', 'account']; // تطلع الزائر من المثال، والصفحة تنفتح من جديد نظيفة
async function startDemo() {
  $('#app').innerHTML = '<div class="empty">نجهز المثال…</div>';
  try { await loadScript('demo.js?v=' + VERSION, 'ما انفتح المثال. تأكد من النت وجرب مرة ثانية'); }
  catch (e) { history.replaceState(null, '', location.pathname + '#/about'); render(); return toast(e.message, 'danger'); }
  API.unlisten();
  Object.assign(S, { demo: true, mode: 'owner', hold: false, staff: null, sItems: [], queue: [], failed: [], fresh: null, del: null, rests: [window.MKDemo({ S, API, store, push, isoDay })] });
  S.rest = S.rests[0]; S.unread = 0; $$('.offline-bar').forEach(b => b.remove());
  enterRestaurant();
  history.replaceState(null, '', location.pathname + '#/home'); render();
}
const demoBar = () => S.demo ? '<div class="demo-bar"><span><b>هذا مثال.</b> جرّب كلشي براحتك</span><a class="btn sm" href="#/signup">سجّل مطعمك</a></div>' : '';

/* ================= الترحيب والدخول ================= */
function welcome() {
  $('#app').innerHTML = `<div class="auth">
    <div class="brandline"><div class="logo-mark">م</div><b>مخزني</b></div>
    <div class="welcome-art">
      <h1>كل شي يطلع من مخزنك، يوصلك</h1>
      <div class="notif" data-eg><span>🚨</span><div><b>سحب: لحم غنم</b>علي سحب 4 كيلو لحم غنم (مطبخ) — كمية كبيرة</div></div>
      <div class="notif" data-eg><span>📉</span><div><b>قرب يخلص: زيت</b>باقي 3 لتر — وقت الطلب من المورد</div></div>
    </div>
    <div class="stack">
      <a class="choice" href="#/login"><div class="ic" style="background:var(--accent);color:var(--accent-ink)">${I.shield}</div><div><b>دخول المدير / صاحب المطعم</b><span>إدارة المخزن والتنبيهات والتقارير</span></div></a>
      <a class="choice" href="#/staff-login"><div class="ic" style="background:var(--brand);color:var(--brand-ink)">${I.user}</div><div><b>دخول موظف</b><span>بكود المطعم والرمز السري</span></div></a>
    </div>
    <p class="muted small center" style="margin-top:22px">جديد؟ <a href="#/signup"><b>سجّل مطعمك وجرّبه 14 يوم مجاناً</b></a></p>
    <div class="center">${MKI18N.button()}</div>
    <p class="muted small center" style="margin:10px 0 0"><a href="#/about">شنو هو مخزني؟</a> · <a href="privacy.html">الخصوصية</a> · <a href="terms.html">الشروط</a></p>
  </div>`;
}

/* رمز التأكيد من الإيميل. ينحفظ إنه بالانتظار، لأن الموبايل ممكن يسد التطبيق لما المستخدم يفتح بريده */
const OTP_WAIT = 60; // ثواني بين كل إرسالين
function pendingCode() {
  const p = store.get('mk-otp', null);
  return p && Date.now() - p.at < 3600e3 ? p : null;
}
function askCode(email, kind) {
  store.set('mk-otp', { email, kind, at: Date.now() });
  if (location.hash === '#/code') codeScreen(); else go('#/code');
}
function codeScreen() {
  const p = pendingCode();
  if (!p) return go('#/login');
  const rec = p.kind === 'recovery';
  $('#app').innerHTML = `<div class="auth">
    <a href="#/login" class="icon-btn" id="otp-back" aria-label="رجوع" style="margin-bottom:18px">${I.back}</a>
    <h1>اكتب الرمز 📩</h1>
    <p class="lead">${rec ? 'إذا الإيميل مسجل عدنا، يوصل رمز على' : 'دزينا رمز على'} <b dir="ltr">${esc(p.email)}</b></p>
    <form class="stack" id="otp-f" novalidate>
      <input class="input code-big center" id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="10" aria-label="رمز التأكيد" placeholder="••••••">
      <div id="otp-e"></div>
      <button class="btn block" id="otp-go">تأكيد</button>
      <button type="button" class="btn ghost block" id="resend"></button>
    </form>
    <p class="muted small center" style="margin-top:18px">ما وصل؟ شوف مجلد الرسائل المزعجة (Spam).<br>الإيميل بيه غلط؟ ارجع وصلّحه.${rec ? '' : '<br>إذا عندك حساب من قبل بهذا الإيميل، ارجع واختار "نسيت كلمة السر".'}</p>
  </div>`;
  const inp = $('#otp'), btn = $('#otp-go'), re = $('#resend');
  const err = m => { $('#otp-e').innerHTML = m ? `<div class="err">${esc(m)}</div>` : ''; };
  $('#otp-back').onclick = () => store.del('mk-otp');
  inp.oninput = () => { inp.value = latin(inp.value).replace(/\D/g, ''); err(''); };
  $('#otp-f').onsubmit = async e => {
    e.preventDefault();
    if (inp.value.length < 6) return err('اكتب الرمز كامل، 6 أرقام');
    btn.disabled = true; btn.textContent = 'لحظة…';
    try { await API.verifyCode(p.email, inp.value, p.kind); }
    catch (ex) { err(ex.message); btn.disabled = false; btn.textContent = 'تأكيد'; inp.select(); return; }
    store.del('mk-otp');
    history.replaceState(null, '', location.pathname + '#/home');
    try { await startOwner(); } catch (ex) { toast(ex.message, 'danger'); }
    if (rec) newPassword();
  };
  const count = s => {
    re.disabled = s > 0;
    re.textContent = 'دز رمز جديد' + (s > 0 ? ` (${s})` : '');
    if (s > 0) setTimeout(() => re.isConnected && count(s - 1), 1000);
  };
  re.onclick = async () => {
    re.disabled = true; re.textContent = 'لحظة…'; err('');
    try {
      await (rec ? API.resetPassword(p.email) : API.resendConfirm(p.email));
      p.at = Date.now(); store.set('mk-otp', p); toast('دزينا رمز جديد على إيميلك', 'ok'); count(OTP_WAIT);
    } catch (ex) { err(ex.message); count(+(ex.message.match(/\d+/) || [0])[0]); }
  };
  count(Math.max(0, OTP_WAIT - Math.floor((Date.now() - p.at) / 1000)));
}

const phoneField = v => `<label class="f">رقم موبايلك <small>(واتساب، حتى نتواصل وياك)</small><input class="input num" id="a-phone" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" maxlength="20" placeholder="07XXXXXXXXX" value="${esc(v || '')}"></label>`;
const PHONE_BAD = 'اكتب رقم موبايلك صحيح، مثل 07701234567';
// التسجيل ممكن يكون مباشر، أو ينتظر الموافقة، أو مسدود. السيرفر هو اللي يمنع، وهنا نعرف المستخدم من البداية
function signupNote(el, box) {
  API.signupMode().then(m => {
    if (!el.isConnected) return;
    if (m === 'review') { el.textContent = '14 يوم تجربة مجانية. نراجع طلبك، ويوصلك إيميل أول ما يتفعل.'; return; }
    if (m !== 'closed') return;
    el.textContent = 'التسجيل مسدود هسه.';
    box.innerHTML = `<div class="note">راسلنا واتساب، ونخبرك أول ما يفتح.</div><a class="btn block" target="_blank" rel="noopener" href="${waLink(WHATSAPP, 'هلا، أريد أسجل مطعمي بمخزني')}">واتساب</a>`;
  }, () => {});
}
function ownerAuth(mode) {
  const sign = mode === 'signup';
  const inv = store.get('mk-invite', null);
  $('#app').innerHTML = `<div class="auth">
    <a href="#/enter" class="icon-btn" aria-label="رجوع" style="margin-bottom:18px">${I.back}</a>
    <h1>${inv ? (sign ? 'انضم كمدير' : 'دخول المدير') : sign ? 'سجّل مطعمك' : 'دخول المدير'}</h1>
    <p class="lead" id="a-lead">${inv ? 'عندك دعوة تصير مدير بمطعم. ' + (sign ? 'سوّ حساب بإيميلك.' : 'ادخل بحسابك حتى تقبلها.') : sign ? '14 يوم تجربة مجانية، بدون أي التزام.' : 'أهلاً بيك من جديد'}</p>
    <form class="stack" id="f" novalidate>
      ${sign && !inv ? `<label class="f">اسم المطعم أو الكافيه<input class="input" id="a-rest" required maxlength="80" autocomplete="organization"></label>${phoneField()}` : ''}
      <label class="f">الإيميل<input class="input" id="a-email" type="email" required autocomplete="${sign ? 'email' : 'username'}" inputmode="email" dir="ltr" value="${sign ? '' : esc(store.get('mk-email', ''))}"></label>
      <label class="f">كلمة السر ${sign ? '<small>(8 أحرف أو أكثر)</small>' : ''}<input class="input" id="a-pass" type="password" required minlength="${sign ? 8 : 6}" autocomplete="${sign ? 'new-password' : 'current-password'}" dir="ltr"></label>
      ${sign && !inv ? '<div id="a-gift"></div>' : ''}
      <div id="a-err"></div>
      <button class="btn block" id="a-go">${sign ? 'إنشاء الحساب' : 'دخول'}</button>
      ${sign ? '<p class="muted small center" style="margin:0">بإنشاء الحساب توافق على <a href="terms.html"><b>شروط الاستخدام</b></a> و<a href="privacy.html"><b>سياسة الخصوصية</b></a></p>' : ''}
    </form>
    <p class="muted small center" style="margin-top:18px">
      ${sign ? 'عندك حساب؟ <a href="#/login"><b>سجّل دخول</b></a>' : `ما عندك حساب؟ <a href="#/signup"><b>${inv ? 'سوّ حساب' : 'سجّل مطعمك'}</b></a> · <a href="#" id="forgot">نسيت كلمة السر</a>`}
    </p>
    ${inv ? '' : `<a class="btn ghost block" href="#/staff-login" style="margin-top:14px">${I.user} إنت موظف؟ ادخل من هنا</a>`}
  </div>`;
  if (sign && !inv) { LP.inviteField($('#a-gift')); signupNote($('#a-lead'), $('#f')); }
  const err = m => { $('#a-err').innerHTML = m ? `<div class="err">${esc(m)}</div>` : ''; };
  $('#forgot') && ($('#forgot').onclick = async e => {
    e.preventDefault();
    const email = $('#a-email').value.trim();
    if (!email) return err('اكتب إيميلك أولاً وبعدين اضغط نسيت كلمة السر');
    if (emailError(email)) return err(emailError(email));
    await busy(null, async () => { await API.resetPassword(email); askCode(email, 'recovery'); });
  });
  $('#f').onsubmit = async e => {
    e.preventDefault(); err('');
    const email = $('#a-email').value.trim(), pass = $('#a-pass').value;
    const phone = sign && !inv ? phoneNo($('#a-phone').value) : '';
    if (sign && !inv && $('#a-rest').value.trim().length < 2) return err('اكتب اسم المطعم');
    if (sign && !inv && !phone) return err(PHONE_BAD);
    const badMail = sign ? emailError(email) : /^\S+@\S+\.\S+$/.test(email) ? '' : 'اكتب إيميل صحيح'; // بالدخول ما نمنع حساب قديم
    if (badMail) return err(badMail);
    if (sign && pass.length < 8) return err('كلمة السر لازم 8 أحرف أو أكثر');
    if (!pass) return err('اكتب كلمة السر');
    if (sign && !inv) store.set('mk-pending-rest', { name: $('#a-rest').value.trim(), owner: 'المدير', phone });
    const btn = $('#a-go'); btn.disabled = true; btn.textContent = 'لحظة…';
    try {
      if (sign) {
        const r = await API.signUp(email, pass);
        if (r.needsConfirm) { try { await API.signIn(email, pass); r.needsConfirm = false; } catch { /* يبقى يحتاج تأكيد */ } }
        if (r.needsConfirm) {
          askCode(email, 'signup');
          return;
        }
      } else await API.signIn(email, pass);
      store.set('mk-email', email);
      await startOwner();
    } catch (ex) {
      err(ex.message); btn.disabled = false; btn.textContent = sign ? 'إنشاء الحساب' : 'دخول';
      if (ex.code === 'email_not_confirmed') {
        $('#a-err').insertAdjacentHTML('beforeend', '<button type="button" class="btn ghost block" id="a-code" style="margin-top:10px">دزلي رمز التأكيد</button>');
        // إذا انرسل رمز قبل شوية يرفض يرسل ثاني، بس الرمز الأول بعده يشتغل
        $('#a-code').onclick = e => busy(e.target, async () => { try { await API.resendConfirm(email); } catch (x) { if (!/\d/.test(x.message)) throw x; } askCode(email, 'signup'); });
      }
    }
  };
  if (S.outMsg) { err(S.outMsg); S.outMsg = ''; }
  if (S.linkExpired) { S.linkExpired = false; err(LINK_EXPIRED + ' جرّب تسجّل دخول، وإذا تريد كلمة سر جديدة اكتب إيميلك واضغط "نسيت كلمة السر".'); }
}
const LINK_EXPIRED = 'هذا الرابط منتهي أو مستخدم من قبل.';
// بعد رمز أو رابط "نسيت كلمة السر"
function newPassword() {
  sheet(`<h3>اكتب كلمة سر جديدة</h3><form class="stack" id="pr"><input class="input" type="password" id="np" minlength="8" dir="ltr" autocomplete="new-password" aria-label="كلمة السر الجديدة"><button class="btn block" id="pg">حفظ</button></form>`, el => {
    $('#pr', el).onsubmit = e => {
      e.preventDefault();
      const v = $('#np', el).value;
      if (v.length < 8) return toast('8 أحرف أو أكثر', 'danger');
      busy($('#pg', el), async () => { await API.updatePassword(v); closeSheet(); toast('انحفظت كلمة السر ✓', 'ok'); });
    };
  });
}

function inviteSheet(code) {
  return new Promise(res => {
    sheet(`<h3>${code ? 'دعوة تصير مدير' : 'الانضمام لمطعم بكود دعوة'}</h3><form class="stack" id="ivf">
      ${code ? '' : '<label class="f">كود الدعوة<input class="input code-big center" id="iv-c" maxlength="8" autocomplete="off" autocapitalize="characters"></label>'}
      <label class="f">اسمك <small>(يطلع بالسجل لما تسجل حركة)</small><input class="input" id="iv-n" maxlength="40" autocomplete="name"></label>
      <div id="iv-e"></div><button class="btn block" id="iv-go">قبول الدعوة</button>
      <button type="button" class="btn ghost block" id="iv-x">مو هسه</button></form>`, el => {
      $('#iv-x', el).onclick = () => { closeSheet(); res(null); };
      $('#ivf', el).onsubmit = async e => {
        e.preventDefault();
        const c = code || $('#iv-c', el).value.trim().toUpperCase(), n = $('#iv-n', el).value.trim();
        if (c.length < 6) { $('#iv-e', el).innerHTML = '<div class="err">اكتب كود الدعوة</div>'; return; }
        if (n.length < 2) { $('#iv-e', el).innerHTML = '<div class="err">اكتب اسمك</div>'; return; }
        const b = $('#iv-go', el); b.disabled = true; b.textContent = 'لحظة…';
        try { const r = await API.acceptInvite(c, n); closeSheet(); toast('صرت مدير بالمطعم ✓', 'ok'); res(r); }
        catch (ex) { $('#iv-e', el).innerHTML = `<div class="err">${esc(ex.message)}</div>`; b.disabled = false; b.textContent = 'قبول الدعوة'; }
      };
    });
  });
}
async function startOwner() {
  S.mode = 'owner'; S.hold = true;
  try {
    const inv = store.get('mk-invite', null);
    if (inv) { store.del('mk-invite'); const r = await inviteSheet(inv); if (r) store.set('mk-rid', r); }
    // مرة ثانية بنفس الحساب: يفتح من المحفوظ وما ينتظر السيرفر
    const mem = store.get('mk-rests', null), fast = !inv && mem?.uid === API.saved()?.user.id && mem?.list.length;
    S.rests = fast ? mem.list : await API.myRestaurants();
    if (fast) {
      const fresh = S.fresh = Promise.race([new Promise(ok => setTimeout(() => syncRest(true).finally(ok))), new Promise(ok => setTimeout(ok, 5000))]);
      fresh.then(() => { if (S.fresh === fresh) S.fresh = null; });
    }
    const pending = store.get('mk-pending-rest', null);
    if (!S.rests.length && pending && !inv) {
      try { await API.createRestaurant(pending.name, pending.owner, pending.phone, LP.ref()); S.rests = await API.myRestaurants(); store.del('mk-pending-rest'); LP.done(); }
      catch (e) { toast(e.message, 'danger'); }
    }
    const saved = store.get('mk-rid', null);
    S.rest = S.rests.find(r => r.id === saved) || S.rests[0] || null;
    S.del = null;
    if (!fast) keepRests();
    if (S.rest) {
      enterRestaurant();
      API.accountDeletion().then(d => { S.del = d.delete_at; if (S.del) $('.shell > main')?.insertAdjacentHTML('beforebegin', AC.banner()); }, () => {});
    }
    if (!/Firefox/.test(navigator.userAgent)) navigator.storage?.persist?.().catch(() => {}); // حتى المتصفح ما يمسح جلسة الدخول. فايرفوكس يسأل المستخدم، فما نطلبها منه
  } finally { S.hold = false; }
  const pi = store.get('mk-pending-item', null);
  if (pi && S.rest) { store.del('mk-pending-item'); return go('#/move/out/' + pi); }
  if (/^(#\/?(login|signup|code|home)?)?$/.test(location.hash)) history.replaceState(null, '', location.pathname + '#/home');
  render();
}
function enterRestaurant() {
  store.set('mk-rid', S.rest.id);
  S.items = []; S.itemsAt = 0; S.sups = []; logPeople = new Set();
  restAt = Date.now();
  if (!S.rest.is_active) return;
  API.listen(S.rest.id, onLiveNotification);
  refreshUnread();
  push.sync();
}
// الاشتراك أو الحظر ممكن يتغير والتطبيق مفتوح، فنتأكد كل دقيقة. المنع نفسه بالسيرفر.
let restAt = 0;
async function syncRest(now) {
  if (S.mode !== 'owner' || S.hold || !S.rest || (!now && Date.now() - restAt < 60e3)) return;
  restAt = Date.now();
  const was = S.rest, could = canWrite();
  let list; try { list = await API.myRestaurants(); } catch { return; }
  if (S.rest !== was || S.mode !== 'owner') return;
  const cur = list.find(r => r.id === was.id);
  S.rests = list; keepRests();
  if (!cur) { S.rest = list[0] || null; if (S.rest) enterRestaurant(); return go('#/home'); } // انشال من هذا المطعم
  S.rest = cur;
  if (cur.is_active && !was.is_active) enterRestaurant();
  const moved = cur.subscription_ends_at !== was.subscription_ends_at && /^#\/(home|more)?$/.test(location.hash);
  // ميزة توقفت أو رجعت. الصفحة تنرسم من جديد بس إذا تخصها، حتى ما نقطع كتابته
  const here = location.hash.split('/')[1], swap = String(cur.features_off) !== String(was.features_off);
  if (swap) { S.itemsAt = 0; useOf = {}; hideOff(); PH.load(true); }
  const mine = swap && (/^(home|more|help)?$/.test(here || '') || !!pageOff(here) || !!$('#stopped'));
  if (cur.is_active !== was.is_active || cur.signup_state !== was.signup_state || canWrite() !== could || moved || mine) render();
}
function stoppedPage(f) {
  shell('more', `<div class="stack" id="stopped"><div class="card empty"><b>${f.t}</b><br>هاي الميزة موقوفة لمطعمك هسه.<br>كل اللي سجلته بيها محفوظ، ويرجع مثل ما هو من تشتغل.</div>
    <a class="btn block" target="_blank" rel="noopener" href="${waLink(WHATSAPP, `هلا، أريد أشغّل ${f.t} لمطعم ${S.rest.name} (${S.rest.code})`)}">تريدها؟ راسلنا واتساب</a>
    <a class="btn ghost block" href="#/home">الرئيسية</a></div>`, { back: '#/more', title: f.t });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncRest(); });
function blockedScreen() {
  const r = S.rest, st = r.signup_state, text = st ? `هلا، سجلت مطعم ${r.name} (${r.code}) بمخزني وأريد أفعّله` : `هلا، دخول مطعم ${r.name} (${r.code}) موقوف وأريد أفعّله`;
  $('#app').innerHTML = `<div class="auth">
    <div class="brandline"><div class="logo-mark">م</div><b>مخزني</b></div>
    ${st === 'pending' ? `<h1>وصل طلبك ✓</h1>
    <p class="lead">نراجع طلب ${esc(r.name)} ونفعّله. يوصلك إيميل أول ما يتفعل، وبيومها تبدي الـ14 يوم المجانية.</p>`
    : st ? `<h1>ما انقبل الطلب</h1>
    <p class="lead">ما كدرنا نفعّل ${esc(r.name)}. إذا تشوف اكو غلط، راسلنا واتساب ونراجعه وياك.</p>`
    : `<h1>دخول ${esc(r.name)} موقوف 🔒</h1>
    <p class="lead">${r.block_reason ? 'السبب: ' + esc(r.block_reason) : 'إدارة مخزني أوقفت دخول هذا المطعم.'}</p>
    <div class="note" style="margin-bottom:16px">بياناتكم محفوظة، وترجع مثل ما هي لما يتفعل المطعم.</div>`}
    <div class="stack">
      <a class="btn block" target="_blank" rel="noopener" href="${waLink(WHATSAPP, text)}">${st === 'pending' ? 'مستعجل؟ راسلنا واتساب' : 'تواصل واتساب'}</a>
      ${st ? '' : '<a class="btn dark block" href="#/pay">ادفع الاشتراك</a>'}
      <button class="btn ghost block" id="bl-re">تفعّل؟ جرّب مرة ثانية</button>
      ${S.rests.filter(x => x.id !== r.id).map(x => `<button class="btn ghost block" data-rest="${x.id}">افتح ${esc(x.name)}</button>`).join('')}
      <button class="btn ghost block" id="bl-out">تسجيل خروج</button>
    </div></div>`;
  $('#bl-re').onclick = () => busy($('#bl-re'), async () => { await syncRest(true); if (!S.rest.is_active) toast(S.rest.signup_state === 'pending' ? 'بعده ما تفعّل. ننتظر المراجعة' : 'بعده موقوف', S.rest.signup_state === 'pending' ? '' : 'danger'); });
  if (st === 'pending') { const b = $('#bl-re'), again = () => setTimeout(() => { if (b.isConnected) syncRest(true).finally(again); }, 45e3); again(); } // يفتح لحاله أول ما ينقبل
  $('#bl-out').onclick = ownerLogout;
  $$('[data-rest]').forEach(b => b.onclick = () => switchRest(b.dataset.rest));
}
const PAY_BTN = '<a class="btn dark sm" href="#/pay">اشترك أو جدد</a>';
async function switchRest(id) { S.rest = S.rests.find(r => r.id === id); enterRestaurant(); go('#/home'); }
async function refreshUnread() {
  try { S.unread = await API.unreadCount(rid()); } catch { /* ignore */ }
  $$('[data-unread]').forEach(b => { b.textContent = S.unread > 99 ? '99+' : S.unread; b.classList.toggle('hide', !S.unread); });
}
function onLiveNotification(n) {
  if (n.kind === 'chat' && chat?.open && chat.key === n.restaurant_id) { beep(n.severity); chat.refresh().catch(() => {}); return; } // يشوفها هسه
  if (n.kind === 'chat') $('#m-chat')?.classList.remove('hide');
  S.unread++; refreshUnread();
  toast(n.body, n.severity === 'danger' ? 'danger' : '', n.title);
  beep(n.severity);
  S.itemsAt = 0;
  if (n.kind === 'subscription') syncRest(true).then(() => { if (location.hash === '#/pay') render(); }); // الإدارة حسمت الدفع، فيشتغل هسه بدون إعادة فتح
  const h = location.hash;
  if (h.startsWith('#/alerts') || h.startsWith('#/home') || h === '' || h === '#/' || (h === '#/requests' && n.kind === 'request' && !RQ.editing()) || (h === '#/counted' && n.kind === 'staff_count')) render();
}

// التجربة مرة وحدة لكل حساب، فالمطعم الجديد ممكن يحتاج تفعيل
function trialNote(r) {
  if (new Date(r.subscription_ends_at) <= new Date()) toast('التجربة مرة وحدة لكل حساب. حتى يشتغل ' + r.name + ' افتح: المزيد ← الاشتراك والدفع', 'danger', 'المطعم يحتاج تفعيل');
}
function onboard() {
  const p = store.get('mk-pending-rest', {});
  $('#app').innerHTML = `<div class="auth">
    <div class="brandline"><div class="logo-mark">م</div><b>مخزني</b></div>
    <h1>خلّي نسوي مطعمك</h1><p class="lead">اكتب اسم المطعم ورقمك.</p>
    <form class="stack" id="f">
      <label class="f">اسم المطعم أو الكافيه<input class="input" id="o-rest" required maxlength="80" value="${esc(p.name || '')}"></label>
      ${phoneField(p.phone)}
      <div id="o-gift"></div>
      <button class="btn block" id="o-go">ابدأ</button>
      <button class="btn ghost block" type="button" id="o-inv">عندي كود دعوة كمدير</button>
      <button class="btn ghost block" type="button" id="o-out">تسجيل خروج</button>
    </form></div>`;
  LP.inviteField($('#o-gift'));
  $('#o-out').onclick = ownerLogout;
  $('#o-inv').onclick = async () => { const r = await inviteSheet(null); if (r) { S.rests = await API.myRestaurants(); keepRests(); S.rest = S.rests.find(x => x.id === r) || S.rests[0]; enterRestaurant(); go('#/home'); } };
  $('#f').onsubmit = e => {
    e.preventDefault();
    const phone = phoneNo($('#a-phone').value);
    if (!phone) return toast(PHONE_BAD, 'danger');
    busy($('#o-go'), async () => {
      const r = await API.createRestaurant($('#o-rest').value.trim(), 'المدير', phone, LP.ref());
      store.del('mk-pending-rest'); LP.done();
      S.rests = await API.myRestaurants(); keepRests(); S.rest = S.rests.find(x => x.id === r.id) || S.rests[0];
      enterRestaurant(); go('#/home'); trialNote(r);
    });
  };
}
let leaving = false;
const ownerLogout = e => busy(e.currentTarget, async () => {
  leaving = true;
  try { if (S.rest) await push.off(); await API.signOut(); } finally { leaving = false; }
  forget(); go('#/enter');
});
// يمسح كل بيانات المدير من الجهاز
function forget() {
  PH.clear(); store.del('mk-otp'); store.del('mk-rests'); store.del('mk-views'); store.del('mk-pay'); store.del('mk-rid'); API.unlisten();
  render.checked = true; S.mode = null; S.rest = null; S.rests = []; S.items = []; S.itemsAt = 0;
}
// السيرفر رفض الجلسة (كلمة السر تغيرت أو الحساب انحذف)
function sessionLost() { forget(); S.outMsg = 'انتهت الجلسة. سجّل دخول من جديد.'; }
API.onSignedOut(() => { if (!leaving && S.mode === 'owner') { sessionLost(); go('#/login'); } });

/* ================= هيكل شاشات المدير ================= */
function shell(active, body, { title, sub, back, pay } = {}) {
  const nav = [['home', 'الرئيسية', I.home], ['items', 'المخازن', I.box], ['log', 'السجل', I.log], ['alerts', 'التنبيهات', I.bell], ['more', 'المزيد', I.more]];
  $('#app').innerHTML = `<div class="shell">
    ${demoBar()}
    <header class="topbar">
      ${back ? `<a class="icon-btn" href="${back}" aria-label="رجوع">${I.back}</a>` : active === 'home' ? '' : `<div class="logo-mark">م</div>`}
      <div class="title"><b>${esc(title || S.rest?.name || 'مخزني')}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>
      ${G.button()}
    </header>
    ${S.rest && !canWrite() && !pay ? `<div class="note bad banner" style="margin-bottom:12px"><span><b>الاشتراك منتهي</b><br>تشوف بياناتك بس، وما تگدر تسجل.</span>${PAY_BTN}</div>` : ''}
    ${AC.banner()}
    <main id="main">${body}</main>
  </div>
  <nav class="nav">${nav.map(([k, t, ic]) => `<a href="#/${k}" class="${k === active ? 'on' : ''}">${ic}<span>${t}</span>${k === 'alerts' ? `<span class="badge ${S.unread ? '' : 'hide'}" data-unread>${S.unread}</span>` : ''}</a>`).join('')}</nav>`;
  window.scrollTo(0, 0);
}
async function loadItems(force) {
  if (!force && S.items.length && Date.now() - S.itemsAt < 15000) return S.items;
  const id = rid(), [list, use] = await Promise.all([API.items(id), usage(id)]);
  S.items = labels(list.map(i => ({ ...i, use: +use[i.id] || 0 }))); S.itemsAt = Date.now(); return S.items;
}
// معدل السحب يتغير ببطء، فيكفي كل 10 دقايق. وإذا ما وصل، المواد تطلع بدون توقع
let useOf = {};
async function usage(id) {
  if (useOf.id === id && Date.now() - useOf.at < 6e5) return useOf.map;
  try { useOf = { id, at: Date.now(), map: await API.usage(id) || {} }; return useOf.map; } catch { return useOf.id === id ? useOf.map : {}; }
}
// كم يوم كامل يكفي الموجود، أو null إذا بعده ماكو معدل
const lasts = it => it.use > 0 && +it.stock > 0 ? Math.floor(+it.stock / it.use + 1e-6) : null;
function stockState(it) {
  const s = +it.stock;
  if (s < 0) return ['bad', 'بالسالب'];
  const all = s + (it.other || 0); // إذا أكو منها بمخزن ثاني، ما تحتاج شراء، تحتاج نقل
  if (all === 0) return ['bad', 'خالص'];
  const d = lasts({ stock: all, use: (it.use || 0) + (it.otherUse || 0) });
  if (d !== null && d < 3) return ['warn', d ? 'يكفي ' + daysText(d) : 'يخلص اليوم'];
  if (+it.min_qty > 0 && all <= +it.min_qty) return ['warn', 'قرب يخلص'];
  return s === 0 ? ['', 'خالص هنا'] : ['ok', 'متوفر'];
}
// آخر نسخة من الصفحة تطلع مباشرة، وبعدها تتحدث من السيرفر. load ترجع البيانات و draw يرسمها
async function live(key, load, draw, seed) {
  const id = rid(), box = $('#main'), all = store.get('mk-views', null), views = all?.rid === id ? all : { rid: id }, old = seed ?? views[key];
  const here = () => box.isConnected && rid() === id; // الصفحة بعدها مفتوحة وما تبدلت
  if (old) draw(old);
  let now;
  try { now = await load(); }
  catch (e) {
    if (!here()) return;
    if (!old) return failBox(e);
    return $('#main').insertAdjacentHTML('afterbegin', `<div class="note warn" style="margin-bottom:12px">${e.network ? 'ماكو نت. هاي آخر أرقام محفوظة بموبايلك.' : esc(e.message)}</div>`);
  }
  if (rid() !== id || S.mode !== 'owner') return;
  const cur = store.get('mk-views', null);
  store.set('mk-views', { ...(cur?.rid === id ? cur : { rid: id }), [key]: now });
  if (here() && (!old || JSON.stringify(old) !== JSON.stringify(now))) draw(now);
}
function loading() { const m = $('#main'); if (m) m.innerHTML = '<div class="empty">لحظة…</div>'; }
function failBox(e) { const m = $('#main'); if (m) { m.innerHTML = `<div class="err">${esc(e.message)}</div><button class="btn ghost block" style="margin-top:10px" id="retry">إعادة المحاولة</button>`; $('#retry').onclick = () => location.reload(); } }

/* ---------- الرئيسية: الشعار وزر الدخول إلى المخزن، وجوه بس الشي اللي يحتاجك ---------- */
routes.home = () => {
  shell('home', '<div class="empty">لحظة…</div>');
  return live('home', async () => {
    const [items, notifs, start, asks, counts, plan] = await Promise.all([loadItems(true), API.notifications(rid(), 3), G.load(), RQ.pending(), CN.pending(), CN.plan()]);
    return { items, notifs, start, asks, counts, plan };
  }, ({ items, notifs, start, asks, counts, plan }) => {
    PH.load();
    const active = items.filter(i => !i.archived), low = active.filter(isLow).length;
    const exp = active.filter(i => i.expiry_date && daysTo(i.expiry_date) <= S.rest.expiry_alert_days).length;
    const days = daysLeft(S.rest);
    const sells = on('sales') && items.some(i => i.sale_deduct !== null); // سجّل بيع من قبل، فزر البيع يطلع بالرئيسية
    const path = G.state(start, active), ready = !path || active.some(i => +i.stock > 0); // المطعم الجديد: خطواته بس، وبعد ما يكتب الموجود تطلع الأزرار
    const line = (cls, href, text, go) => `<a class="note ${cls} banner" href="${href}" style="margin-top:12px;text-decoration:none"><span>${text}</span><b>${go}</b></a>`;
    $('#main').innerHTML = `
      <section class="card gate"><div class="logo-mark big">م</div><h1>مخزني</h1>
        <a class="btn block" id="enter" href="#/items">${I.box} دخول إلى المخزن</a>
        <span class="small muted">3 مخازن${active.length ? ` · ${nItems(active.length)}` : ''}</span></section>
      <div class="todo">${RQ.card(asks)}${CN.card(counts)}${CN.dueCard(plan)}
      ${G.party()}
      ${days <= 7 && days > 0 ? `<div class="note warn banner"><span>${S.rest.plan === 'trial' ? 'التجربة المجانية' : 'اشتراكك'}: باقي <b>${daysText(days)}</b></span>${PAY_BTN}</div>` : ''}
      ${path ? G.card(path) : push.banner()}</div>
      ${ready ? `<div class="actions ${['', 'two', '', 'four'][1 + sells + on('count')]}">
        ${sells ? `<a class="action in" href="#/sale">${I.sale}<span>بيع</span></a>` : ''}
        <a class="action in" href="#/move/in">${I.in}<span>استلام</span></a>
        <a class="action out" href="#/move/out">${I.out}<span>سحب</span></a>
        ${on('count') ? `<a class="action cnt" href="#/count">${I.count}<span>جرد</span></a>` : ''}
      </div>` : ''}
      ${exp ? line('bad', '#/expiry', `⏰ <b>${exp}</b> ${exp > 2 && exp < 11 ? 'مواد' : 'مادة'} صلاحيتها منتهية أو قربت`, 'شوفها') : ''}
      ${low && ready ? line('warn', '#/items/low', `⚠️ <b>${low}</b> ${low > 2 && low < 11 ? 'مواد خالصة أو قربت' : 'مادة خالصة أو قربت'} تخلص`, 'شوفها') : ''}
      ${notifs.length ? `<div class="section-h"><h2>آخر التنبيهات</h2><a href="#/alerts">الكل</a></div>
      <div class="list">${notifs.map(notifRow).join('')}</div>` : path ? '' : '<p class="small muted center" style="margin:18px 0 0">ماكو تنبيهات بعد. أول ما أحد يسحب شي راح يوصلك هنا.</p>'}`;
    push.bind();
    G.bind(routes.home);
    bindNotifRows();
  });
};
const isLow = i => +i.stock < 0 || i.lead !== false && ['bad', 'warn'].includes(stockState(i)[0]);
function itemRow(it, where) {
  const [k, t] = stockState(it);
  return `<a class="row" href="#/item/${it.id}">${PH.tag(it)}<div class="main"><b>${esc(it.name)}</b><span>${esc(where ? storeName(it.store) : it.category)}${it.is_critical ? ' · مهمة' : ''}${it.expiry_date ? ' · صلاحية ' + dayText(it.expiry_date) : ''}${it.archived ? ' · مؤرشفة' : ''}</span></div>
    <div class="end"><b class="num">${fmt(it.stock)} <small>${esc(it.unit)}</small></b><span class="pill ${k}">${t}</span></div></a>`;
}
function bindNotifRows() {
  $$('[data-n]').forEach(b => b.onclick = async () => {
    const read = b.classList.contains('unread') && (b.classList.remove('unread'), API.markRead(rid(), b.dataset.n).catch(() => {}).then(refreshUnread));
    if (b.dataset.k === 'request') return go('#/requests');
    if (b.dataset.k === 'staff_count') return go('#/counted');
    if (b.dataset.k === 'staff_in') { Object.assign(logF, { type: 'in', who: '' }); return go('#/log'); }
    if (b.dataset.k === 'count_due') return go('#/count');
    if (b.dataset.k === 'chat') return go('#/chat');
    await read;
  });
}

/* ---------- المخازن الثلاثة، ومواد كل مخزن ---------- */
const PAGE = 60; // المخزن يتحمل آلاف المواد، فالقائمة تطلع جزء جزء
let itemFilter = { q: '', cat: '', archived: false, n: PAGE };
const inStore = (i, n) => (i.store || 1) === n;
const nItems = n => n === 1 ? 'مادة وحدة' : n === 2 ? 'مادتين' : fmt(n) + (n > 2 && n < 11 ? ' مواد' : ' مادة');
routes.items = arg => {
  const st = /^[123]$/.test(arg) ? +arg : 0, low = arg === 'low', key = st || (low ? 'low' : 'all');
  if (itemFilter.key !== key) itemFilter = { key, q: '', cat: '', archived: false, n: PAGE };
  shell('items', '<div class="empty">لحظة…</div>', st || low ? { back: low ? '#/home' : '#/items', title: low ? 'قربت تخلص' : storeName(st) } : { title: 'المخازن', sub: S.rest.name });
  const f = itemFilter, pool = () => S.items.filter(i => (!st || inStore(i, st)) && !!i.archived === f.archived && (!low || isLow(i)));
  const rows = () => {
    const q = f.q.trim(), list = pool().filter(i => (!f.cat || i.category === f.cat) && (!q || i.name.includes(q) || i.category.includes(q)));
    if (!st && !low && !q) return '';
    return list.length ? list.slice(0, f.n).map(i => itemRow(i, !st)).join('') + (list.length > f.n ? `<button type="button" class="row more-rows" id="more">عرض المزيد (باقي ${fmt(list.length - f.n)})</button>` : '') : `<div class="empty">${low ? 'كل المواد متوفرة 👌' : 'ماكو نتائج'}</div>`;
  };
  const paint = () => {
    const h = rows(), box = $('#il'); box.innerHTML = h; box.classList.toggle('hide', !h); $('#stores')?.classList.toggle('hide', !!h);
    $('#more') && ($('#more').onclick = () => { f.n += PAGE * 3; paint(); });
  };
  const find = `<div class="find"><div class="search">${I.search}<input class="input" id="q" placeholder="${st ? 'دوّر على مادة…' : 'دوّر بكل المخازن…'}" value="${esc(f.q)}" autocomplete="off"></div><button class="icon-btn" id="iscan" aria-label="مسح QR">${I.qr}</button></div>`;
  const bind = () => {
    paint();
    $('#q').oninput = e => { f.q = e.target.value; f.n = PAGE; paint(); };
    $('#iscan').onclick = async () => {
      const c = await scanBarcode(); if (!c) return;
      const it = findByCode(S.items, c);
      if (it) go('#/item/' + it.id);
      else toast('هذا الكود مو لمادة من مخزنك', 'danger');
    };
  };
  const add = () => itemForm({ store: st });
  const draw = () => {
    if (low) {
      $('#main').innerHTML = `<div class="stack">${on('order') && pool().length ? '<a class="btn block" href="#/order">سوّي قائمة طلب</a>' : ''}<div class="list" id="il"></div></div>`;
      return paint();
    }
    if (!st) { // الصفحة الأولى: ثلاث مخازن
      const active = pool(), worth = a => a.reduce((t, i) => t + Math.max(+i.stock, 0) * itemCost(i), 0), all = worth(active);
      $('#main').innerHTML = `<div class="stack">${active.length ? find : ''}
        <div class="list hide" id="il"></div>
        <div class="stack" id="stores">${STORES.map((_, x) => {
          const n = x + 1, a = active.filter(i => inStore(i, n)), v = worth(a), few = a.filter(isLow).length;
          return `<a class="card store" href="#/items/${n}"><span class="store-ic">${I.box}<i class="num">${n}</i></span><div class="main"><b>${esc(storeName(n))}</b><span>${a.length ? `${nItems(a.length)}${v ? ` · <span class="num">${money(v)}</span>` : ''}` : canWrite() ? 'ماكو مواد بعد. اضغط وضيف' : 'ماكو مواد بعد'}</span>${few ? `<span class="pill warn">${few === 1 ? 'مادة' : few === 2 ? 'مادتين' : fmt(few)} تحتاج شراء</span>` : ''}</div><span class="go">${I.back}</span></a>`;
        }).join('')}
          ${all ? `<div class="card banner"><span>قيمة كل المخازن تقريباً</span><b class="num">${money(all)}</b></div>` : ''}
          ${active.some(i => +i.stock > 0) && canWrite() ? `<a class="btn ghost sm" href="#/shift">${I.swap} نقل من مخزن لمخزن</a>` : ''}
          ${canWrite() ? '<button type="button" class="btn ghost sm" id="ren">✏️ غيّر أسماء المخازن</button>' : ''}
          ${active.length ? '<a class="btn ghost sm" href="#/labels">🖨️ طباعة ملصقات QR</a>' : ''}</div></div>`;
      if (active.length) bind();
      $('#ren') && ($('#ren').onclick = renameStores);
      return;
    }
    if (!S.items.some(i => inStore(i, st))) { // مخزن فارغ: بس طرق الإضافة
      $('#main').innerHTML = `<div class="card empty">ماكو مواد هنا بعد</div>${canWrite() ? `<div class="stack" style="margin-top:12px"><button class="btn block" id="add">+ ضيف أول مادة</button><a class="btn ghost block" href="#/import/${st}">عندي ملف Excel</a></div>` : ''}`;
      $('#add') && ($('#add').onclick = add); return;
    }
    const cats = [...new Set(S.items.filter(i => !i.archived && inStore(i, st)).map(i => i.category))], old = S.items.some(i => i.archived && inStore(i, st));
    $('#main').innerHTML = `<div class="stack">${find}
        ${cats.length > 1 || old ? `<div class="chips"><button class="chip ${!f.cat && !f.archived ? 'on' : ''}" data-cat="">الكل</button>${cats.map(c => `<button class="chip ${f.cat === c ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}${old ? `<button class="chip ${f.archived ? 'on' : ''}" data-arch="1">المؤرشفة</button>` : ''}</div>` : ''}
        <div class="list" id="il"></div>
      </div>
      ${canWrite() ? `<button class="fab" id="add" aria-label="إضافة مادة">${I.plus}</button>` : ''}`;
    bind();
    $$('[data-cat]').forEach(b => b.onclick = () => { Object.assign(f, { cat: b.dataset.cat, archived: false, n: PAGE }); draw(); });
    $('[data-arch]') && ($('[data-arch]').onclick = () => { Object.assign(f, { archived: !f.archived, cat: '', n: PAGE }); draw(); });
    $('#add') && ($('#add').onclick = add);
  };
  return live('items', () => loadItems(true), list => {
    S.items = list;
    PH.load();
    if (document.activeElement?.id === 'q' && $('#il')) return paint(); // يكتب بالبحث، فما ننزل الكيبورد
    draw();
  }, S.items.length ? S.items : undefined);
};
function renameStores() {
  sheet(`<h3>أسماء المخازن</h3><form class="stack" id="rnf" novalidate>${STORES.map((t, i) => `<label class="f">${t}<input class="input" data-sn maxlength="30" value="${esc(storeName(i + 1))}" placeholder="${['مثلاً: الثلاجة', 'مثلاً: المواد الجافة', 'مثلاً: المشروبات'][i]}"></label>`).join('')}<button class="btn block" id="rn-go">حفظ</button></form>`, el => {
    $('#rnf', el).onsubmit = e => {
      e.preventDefault();
      const names = $$('[data-sn]', el).map((x, i) => x.value.trim() || STORES[i]);
      if (new Set(names).size < 3) return toast('كل مخزن يحتاج اسم مختلف', 'danger');
      busy($('#rn-go', el), async () => { Object.assign(S.rest, await API.updateRestaurant(rid(), { store_names: names })); closeSheet(); S.itemsAt = 0; toast('انحفظت الأسماء ✓', 'ok'); render(); });
    };
  });
}

async function loadSups(force) {
  if (force || !S.sups.length) S.sups = await API.suppliers(rid());
  return S.sups;
}
const supOptions = sel => S.sups.filter(s => !s.archived || s.id === sel).map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
// after: ينفتح من الفاتورة، والكمية تجي منها مو من هنا
async function itemForm(it = {}, after) {
  try { await loadSups(); } catch { /* النموذج يفتح بدون قائمة الموردين */ }
  const cats = [...new Set(S.items.map(i => i.category))];
  const isNew = !it.id, here = it.store || 1;
  sheet(`<h3>${isNew ? 'مادة جديدة' : 'تعديل ' + esc(it.name)}</h3>
    ${isNew && !after ? `<p class="small" style="margin-top:-6px">عندك مواد هواي؟ <a href="#/import/${here}" id="i-imp"><b>استوردها من Excel</b></a></p>` : ''}
    <form class="stack" id="itf" novalidate>
      <label class="f">اسم المادة<input class="input" id="i-name" required maxlength="60" value="${esc(it.name || '')}"></label>
      <div class="row2">
        <label class="f">القسم<input class="input" id="i-cat" list="cats" maxlength="30" value="${esc(MKI18N.val(it.category || ''))}"><datalist id="cats">${cats.map(c => `<option value="${esc(MKI18N.val(c))}">`).join('')}</datalist></label>
        <label class="f">الوحدة<input class="input" id="i-unit" list="units" maxlength="15" value="${esc(MKI18N.val(it.unit || 'كيلو'))}"><datalist id="units">${UNITS.map(u => `<option value="${MKI18N.val(u)}">`).join('')}</datalist></label>
      </div>
      <label class="f">المخزن<select class="input" id="i-store">${STORES.map((_, i) => `<option value="${i + 1}" ${here === i + 1 ? 'selected' : ''}>${esc(storeName(i + 1))}</option>`).join('')}</select></label>
      ${isNew && !after ? '<label class="f">الكمية الموجودة هسه<input class="input" id="i-open" type="number" inputmode="decimal" min="0" step="any" placeholder="0"></label>' : ''}
      <div class="row2">
        <label class="f">سعر الوحدة<input class="input" id="i-cost" type="number" inputmode="decimal" min="0" step="any" value="${it.cost_price ?? ''}" placeholder="0"></label>
        <label class="f">العملة<select class="input" id="i-cur"><option value="IQD">دينار</option><option value="USD" ${it.cost_currency === 'USD' ? 'selected' : ''}>دولار</option></select></label>
      </div>
      <label class="f">نبهني إذا نزل تحت<input class="input" id="i-min" type="number" inputmode="decimal" min="0" step="any" value="${it.min_qty ?? ''}" placeholder="0"></label>
      <div class="list"><details class="fold extra" ${isNew ? '' : 'open'}><summary><b>خيارات أكثر</b></summary><div class="stack">
      ${isNew && !after ? '<label class="f">تنتهي صلاحيتها<small>للكمية الموجودة هسه</small><input class="input" id="i-exp" type="date"></label>' : ''}
      <label class="f">سحب كبير إذا تجاوز<small>كمية بالمرة الوحدة، ويوصلك تنبيه</small><input class="input" id="i-alert" type="number" inputmode="decimal" min="0" step="any" value="${it.alert_qty ?? ''}" placeholder="بدون"></label>
      ${S.sups.length ? `<label class="f">المورد <small>(يفيد بقائمة الطلب)</small><select class="input" id="i-sup"><option value="">بدون</option>${supOptions(it.supplier_id)}</select></label>` : ''}
      <label class="switch"><span><b>مادة مهمة / غالية</b><br><small class="muted">كل سحب منها ينبهك حتى لو طافي تنبيه السحوبات العادية</small></span><input type="checkbox" id="i-crit" ${it.is_critical ? 'checked' : ''}></label>
      ${!isNew ? `<label class="switch"><span><b>أرشفة المادة</b><br><small class="muted">تختفي من القوائم وتبقى بالسجل</small></span><input type="checkbox" id="i-arch" ${it.archived ? 'checked' : ''}></label>` : ''}
      </div></details></div>
      <div id="i-err"></div>
      ${isNew && !after ? '<div class="row2"><button class="btn" id="i-save">إضافة</button><button type="button" class="btn ghost" id="i-next">ضيف وكمّل غيرها</button></div>' : `<button class="btn block" id="i-save">${isNew ? 'إضافة' : 'حفظ'}</button>`}
    </form>`, el => {
    $('#i-imp', el) && ($('#i-imp', el).onclick = () => closeSheet());
    if (isNew && !after && it.again) $('#i-name', el).focus();
    const send = (btn, more) => {
      const name = $('#i-name').value.trim();
      if (!name) { $('#i-err').innerHTML = '<div class="err">اكتب اسم المادة</div>'; return; }
      busy(btn, async () => {
        const to = +$('#i-store').value, saved = await API.saveItem(rid(), {
          id: it.id, name, category: MKI18N.un($('#i-cat').value.trim()), unit: MKI18N.un($('#i-unit').value.trim()), store: to,
          cost_price: $('#i-cost').value, cost_currency: $('#i-cur').value, min_qty: $('#i-min').value,
          alert_qty: $('#i-alert').value, supplier_id: $('#i-sup') ? $('#i-sup').value : it.supplier_id, is_critical: $('#i-crit').checked,
          archived: $('#i-arch')?.checked, barcode: it.barcode,
        });
        const open = +($('#i-open')?.value || 0), next = { store: to, category: saved.category === 'عام' ? '' : saved.category, unit: saved.unit, again: true };
        if (isNew && open > 0) await API.move(rid(), { item_id: saved.id, type: 'in', qty: open, reason: 'رصيد افتتاحي', expiry_date: $('#i-exp').value });
        closeSheet(); toast(isNew ? `انضافت ${name} ✓` : 'انحفظ ✓', 'ok');
        S.itemsAt = 0; after ? after(saved) : render();
        if (more) itemForm(next);
      });
    };
    $('#itf', el).onsubmit = e => { e.preventDefault(); send($('#i-save')); };
    $('#i-next', el) && ($('#i-next', el).onclick = () => send($('#i-next'), true));
  });
}

/* ---------- استيراد المواد من Excel ---------- */
routes.import = async arg => {
  let to = /^[123]$/.test(arg) ? +arg : 1;
  shell('items', '<div class="empty">لحظة…</div>', { back: '#/items' + (arg ? '/' + to : ''), title: 'استيراد من Excel' });
  if (!canWrite()) { $('#main').innerHTML = '<div class="note bad">الاشتراك منتهي، فما تگدر تضيف مواد هسه.</div>'; return; }
  try { await loadItems(true); } catch (e) { return failBox(e); }
  $('#main').innerHTML = `<div class="stack">
    <div class="card stack"><h2 style="font-size:17px">1. جهّز الملف</h2><p class="muted small" style="margin:0">نزّل النموذج واكتب موادك بيه، أو استخدم ملفك إذا بيه عمود اسمه "المادة". بس الاسم ضروري، والباقي اختياري.</p>
      <button class="btn ghost" id="im-tpl">تنزيل النموذج</button></div>
    <div class="card stack"><h2 style="font-size:17px">2. اختار المخزن والملف</h2><label class="f">المواد تنضاف إلى<select class="input" id="im-st">${STORES.map((_, i) => `<option value="${i + 1}" ${to === i + 1 ? 'selected' : ''}>${esc(storeName(i + 1))}</option>`).join('')}</select></label><label class="f">ملف Excel (xlsx) أو CSV<input class="input" style="padding-top:11px" id="im-f" type="file" accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label></div>
    <div id="im-out" aria-live="polite"></div></div>`;
  $('#im-tpl').onclick = () => saveFile(MKI18N.tr('نموذج مواد مخزني') + '.xlsx', window.MKImport.template());
  let got = null;
  $('#im-st').onchange = e => { to = +e.target.value; if (got) importPreview(got, $('#im-out'), to); };
  $('#im-f').onchange = async e => {
    const input = e.target, file = input.files[0], out = $('#im-out'); if (!file) return;
    out.innerHTML = '<div class="empty">نقرا الملف…</div>';
    try { got = await window.MKImport.read(file); importPreview(got, out, to); } catch (x) { out.innerHTML = `<div class="err">${esc(x.message)}</div>`; }
    input.value = ''; // حتى يگدر يختار نفس الملف بعد ما يصلحه
  };
};
function importPreview({ items, bad, cols }, out, to) {
  const have = new Set(S.items.filter(i => inStore(i, to)).map(i => i.name.trim().toLowerCase()));
  const fresh = items.filter(i => !have.has(i.name.toLowerCase())), old = items.length - fresh.length;
  const line = i => [i.category, i.expiry_date && 'صلاحية ' + dayText(i.expiry_date), i.cost_price && `سعر ${fmt(i.cost_price)} ${i.cost_currency === 'USD' ? 'دولار' : 'د.ع'}`].filter(Boolean).join(' · ');
  const more = n => n > 20 ? `<div class="empty">و${fmt(n - 20)} غيرها</div>` : '';
  const badRow = b => `<div class="row" style="cursor:default"><div class="main"><b>${esc(b.name || '—')}</b><span>${esc(b.why)}</span></div><span class="small muted">سطر <span class="num">${b.no}</span></span></div>`;
  const newRow = i => `<div class="row" style="cursor:default"><div class="main"><b>${esc(i.name)}</b><span>${esc(line(i))}</span></div><b class="num">${fmt(i.qty)} <small>${esc(i.unit || 'قطعة')}</small></b></div>`;
  out.innerHTML = `<div class="stack"><div class="card stack"><h2 style="font-size:17px">3. راجع وأضف</h2>
      <div class="banner"><span>مواد جديدة</span><span class="pill ${fresh.length ? 'ok' : ''}">${fmt(fresh.length)}</span></div>
      ${old ? `<div class="banner"><span>موجودة بهذا المخزن من قبل، تبقى مثل ما هي</span><span class="pill">${fmt(old)}</span></div>` : ''}
      ${bad.length ? `<div class="banner"><span>سطور بيها غلط، ما تنضاف</span><span class="pill bad">${fmt(bad.length)}</span></div>` : ''}
      ${cols.qty === undefined && fresh.length ? '<div class="note warn">الملف ما بيه عمود "الموجود"، فالمواد تنضاف برصيد صفر.</div>' : ''}
      ${fresh.length ? `<button class="btn block" id="im-go">إضافة ${nItems(fresh.length)}</button>` : '<div class="note">ماكو مواد جديدة بهذا الملف.</div>'}</div>
    ${bad.length ? `<div class="section-h"><h2>السطور الغلط</h2></div><div class="list">${bad.slice(0, 20).map(badRow).join('')}${more(bad.length)}</div>` : ''}
    ${fresh.length ? `<div class="section-h"><h2>المواد الجديدة</h2></div><div class="list">${fresh.slice(0, 20).map(newRow).join('')}${more(fresh.length)}</div>` : ''}</div>`;
  $('#im-go') && ($('#im-go').onclick = () => busy($('#im-go'), async () => {
    let added = 0;
    // الموجود ينترك بالسيرفر، فإذا انقطع النت بالنص يعيد نفس الملف وما يتكرر شي
    for (let i = 0; i < fresh.length; i += 200) added += (await API.importItems(rid(), fresh.slice(i, i + 200), to)).added;
    toast(`انضافت ${nItems(added)} ✓`, 'ok'); S.itemsAt = 0; itemFilter = {}; go('#/items/' + to);
  }));
}

/* ---------- تفاصيل مادة ---------- */
routes.item = async id => {
  shell('items', '<div class="empty">لحظة…</div>', { back: '#/items', title: 'المادة' });
  try {
    await loadItems(true);
    const it = S.items.find(i => i.id === id);
    if (!it) { $('#main').innerHTML = '<div class="empty">المادة غير موجودة</div>'; return; }
    PH.load();
    const [moves, batches, prices] = await Promise.all([API.movements(rid(), { itemId: id, limit: 60 }), API.batches(rid(), { itemId: id }), API.itemPrices(rid(), id)]);
    const cost = p => p.currency === 'USD' ? '$' + fmt(p.unit_cost) : money(p.unit_cost);
    const undated = +it.stock - batches.reduce((a, b) => a + +b.qty_left, 0);
    const [k, t] = stockState(it), twins = it.archived ? [] : S.items.filter(i => i !== it && !i.archived && nameKey(i) === nameKey(it));
    $('.topbar .title b').textContent = it.name; $('.topbar .icon-btn').href = '#/items/' + (it.store || 1);
    $('#main').innerHTML = `
      <div class="hero">${PH.tag(it, 'lg')}<span class="lbl">${esc(storeName(it.store))} · ${esc(it.category)} · <span class="pill ${k}">${t}</span></span>
        <span class="big"><span class="num">${fmt(it.stock)}</span> ${esc(it.unit)}</span>
        ${it.use > 0 ? `<span class="lbl">${lasts(it) === null ? '' : `<b>${lasts(it) > 60 ? 'يكفيك أكثر من شهرين' : lasts(it) ? 'يكفيك تقريباً ' + daysText(lasts(it)) : 'يخلص اليوم'}</b> · `}تسحب <span class="num">${fmt(+it.use.toFixed(it.use < 1 ? 2 : 1))}</span> ${esc(it.unit)} باليوم</span>` : ''}
        <span class="lbl">${itemCost(it) > 0 ? `القيمة تقريباً <span class="num">${money(Math.max(+it.stock, 0) * itemCost(it))}</span>` : 'سعرها مو مكتوب، اكتبه من تعديل المادة'}${+it.min_qty ? ' · الحد الأدنى ' + fmt(it.min_qty) : ''}${it.alert_qty ? ' · سحب كبير فوق ' + fmt(it.alert_qty) : ''}</span>
      </div>
      ${canWrite() ? `<div class="actions">
        <a class="action in" href="#/move/in/${it.id}">${I.in}<span>استلام</span></a>
        <a class="action out" href="#/move/out/${it.id}">${I.out}<span>سحب</span></a>
        <a class="action" href="#/move/waste/${it.id}" style="color:var(--bad)">${I.trash}<span style="color:var(--ink)">تالف</span></a>
      </div>${+it.stock > 0 && !it.archived ? `<a class="btn ghost block" style="margin-top:10px" href="#/shift/new/${it.id}">${I.swap} انقل كمية لمخزن ثاني</a>` : ''}` : ''}
      ${twins.length ? `<div class="list" style="margin-top:10px">${twins.map(i => `<a class="row" href="#/item/${i.id}"><div class="main"><b>${esc(storeName(i.store))}</b><span>نفس المادة هناك</span></div><b class="num">${fmt(i.stock)} <small>${esc(i.unit)}</small></b></a>`).join('')}</div>` : ''}
      <div class="card" style="margin-top:10px;text-align:center">
        <div class="qr-box" style="padding:0"><div class="qr" style="width:180px">${qrSvg(BASE + '#/q/' + it.id)}</div>
        <p class="small muted" style="margin:0">صوّره بكاميرة أي موبايل، فتنفتح المادة للسحب مباشرة</p></div>
        <div class="row2" style="margin-top:10px"><button class="btn sm" id="bcpr">🖨️ طباعة ملصق</button><button class="btn ghost sm" id="ed">${I.edit} تعديل المادة</button></div>
        ${canWrite() && on('photos') ? '<button class="btn ghost sm block" id="pho" style="margin-top:10px">📷 صورة المادة</button>' : ''}
      </div>
      ${batches.length || (undated > 0 && canWrite()) ? `<div class="section-h"><h2>الصلاحيات</h2>${undated > 0 && canWrite() ? '<button class="btn ghost sm" id="bt-add">+ تاريخ</button>' : ''}</div>
      <div class="list">${batches.map(b => batchRow({ ...b, items: it }, false)).join('')}${undated > 0 ? `<div class="row" style="cursor:default"><div class="main"><b>بدون تاريخ</b></div><b class="num">${fmt(undated)} <small>${esc(it.unit)}</small></b></div>` : ''}</div>` : ''}
      ${prices.length && on('purchases') ? `<div class="section-h"><h2>أسعار الشراء</h2></div><div class="list">${prices.map(p => `<a class="row" href="#/invoice/${p.invoice_id}"><div class="main"><b>${esc(p.purchase_invoices.suppliers.name)}</b><span><span class="num">${dayText(p.purchase_invoices.invoice_date)}</span> · ${fmt(p.qty)} ${esc(it.unit)}</span></div><div class="end"><b class="num">${cost(p)}</b>${priceDiff(p.prev_cost, p.unit_cost)}</div></a>`).join('')}</div>` : ''}
      <div class="section-h"><h2>حركات المادة</h2></div>
      <div class="list">${moves.length ? moves.map(m => moveRow(m, true)).join('') : '<div class="empty">ماكو حركات</div>'}</div>`;
    bindMoveRows(moves);
    bindBatchRows(batches.map(b => ({ ...b, items: it })));
    $('#bt-add') && ($('#bt-add').onclick = () => batchAddSheet(it, undated));
    $('#ed').onclick = () => itemForm(it);
    $('#pho') && ($('#pho').onclick = () => PH.edit(it));
    $('#bcpr').onclick = () => sheet(`<h3>طباعة ملصقات: ${esc(it.name)}</h3><form class="stack" id="lpf"><label class="f">كم ملصق؟<input class="input num" id="lp-n" type="number" min="1" max="200" value="1" inputmode="numeric"></label><button class="btn block">🖨️ طباعة</button></form>`, el => {
      $('#lpf', el).onsubmit = e => { e.preventDefault(); const n = Math.min(200, Math.max(1, parseInt($('#lp-n', el).value) || 1)); closeSheet(); printLabels(Array(n).fill(it)); };
    });
  } catch (e) { failBox(e); }
};
/* ---------- وجبات الصلاحية ---------- */
function expState(d) {
  const n = daysTo(d);
  if (n < 0) return ['bad', 'منتهية من ' + -n + ' يوم'];
  if (n === 0) return ['bad', 'تنتهي اليوم'];
  return [n <= (S.rest?.expiry_alert_days || 3) ? 'warn' : 'ok', 'باقي ' + n + ' يوم'];
}
function batchRow(b, withName) {
  const [k, t] = expState(b.expiry_date);
  return `<button class="row" data-bt="${b.id}"><div class="main"><b>${withName ? esc(b.items.name) : dayText(b.expiry_date)}</b>${withName ? `<span class="num" style="text-align:right">${dayText(b.expiry_date)}</span>` : ''}</div>
    <div class="end"><b class="num">${fmt(b.qty_left)} <small>${esc(b.items.unit)}</small></b><span class="pill ${k}">${t}</span></div></button>`;
}
function bindBatchRows(list) { $$('[data-bt]').forEach(b => b.onclick = () => batchSheet(list.find(x => x.id === b.dataset.bt))); }
function batchSheet(b) {
  if (!canWrite()) return;
  sheet(`<h3>${esc(b.items.name)} · صلاحية ${dayText(b.expiry_date)}</h3>
    <form class="stack" id="bf" novalidate>
      <button type="button" class="btn danger block" id="b-w">سجّل الباقي تالف (${fmt(b.qty_left)} ${esc(b.items.unit)})</button>
      <div class="row2"><label class="f">تاريخ الصلاحية<input class="input" type="date" id="b-d" value="${b.expiry_date}"></label>
        <label class="f">الباقي من هاي الوجبة<input class="input" type="number" inputmode="decimal" min="0" max="${+b.qty_left}" step="any" id="b-q" value="${+b.qty_left}"></label></div>
      <p class="small muted" style="margin:0">تقليل الباقي هنا يصحح التنبيه بس، وما يغيّر رصيد المخزن.</p>
      <button class="btn block" id="b-go">حفظ</button></form>`, el => {
    $('#b-w', el).onclick = async () => {
      if (!await confirmBox(`تسجيل ${fmt(b.qty_left)} ${b.items.unit} ${b.items.name} تالف؟`, 'سجّل تالف', true)) return;
      busy(null, async () => { await API.move(rid(), { item_id: b.item_id, type: 'waste', qty: b.qty_left, reason: 'منتهي الصلاحية', batch_id: b.id, client_id: uuid() }); toast('انسجل تالف ✓', 'ok'); S.itemsAt = 0; render(); });
    };
    $('#bf', el).onsubmit = e => {
      e.preventDefault();
      busy($('#b-go', el), async () => { await API.updateBatch(b.id, $('#b-d', el).value || b.expiry_date, $('#b-q', el).value); closeSheet(); toast('انحفظ ✓', 'ok'); S.itemsAt = 0; render(); });
    };
  });
}
function batchAddSheet(it, max) {
  sheet(`<h3>تاريخ صلاحية: ${esc(it.name)}</h3><form class="stack" id="bf" novalidate>
      <div class="row2"><label class="f">تاريخ الصلاحية<input class="input" type="date" id="b-d"></label>
        <label class="f">الكمية<input class="input" type="number" inputmode="decimal" min="0" max="${max}" step="any" id="b-q" value="${max}"></label></div>
      <button class="btn block" id="b-go">حفظ</button></form>`, el => {
    $('#bf', el).onsubmit = e => {
      e.preventDefault();
      if (!$('#b-d', el).value) return toast('اختار التاريخ', 'danger');
      busy($('#b-go', el), async () => { await API.addBatch(it.id, $('#b-d', el).value, $('#b-q', el).value); closeSheet(); toast('انحفظ ✓', 'ok'); S.itemsAt = 0; render(); });
    };
  });
}

function bindMoveRows(list) {
  $$('[data-mv]').forEach(b => b.onclick = () => moveSheet(list.find(m => m.id === b.dataset.mv)));
}
function moveSheet(m) {
  if (!m) return;
  const fix = m.type === 'adjust' && m.reversal_of;
  const can = canWrite() && !m.reversed_by && !m.reversal_of && !m.invoice_id && !m.sale_id && !m.transfer_id;
  sheet(`<h3>${m.items ? esc(m.items.name) + ' · ' : ''}${moveName(m)}</h3>
    <div class="list" style="margin-bottom:12px">
      <div class="row" style="cursor:default"><div class="main"><span>الكمية</span></div><b class="num">${fmt(Math.abs(+m.qty))} ${m.items ? esc(m.items.unit) : ''}</b></div>
      <div class="row" style="cursor:default"><div class="main"><span>منو سجّلها</span></div><b>${esc(m.actor_name || '—')}</b></div>
      <div class="row" style="cursor:default"><div class="main"><span>الوقت</span></div><b class="num">${dateStr(m.created_at)}</b></div>
      ${m.cost_iqd != null ? `<div class="row" style="cursor:default"><div class="main"><span>القيمة وقتها</span></div><b class="num">${money(Math.abs(+m.qty) * m.cost_iqd)}</b></div>` : ''}
      ${m.expiry_date ? `<div class="row" style="cursor:default"><div class="main"><span>الصلاحية</span></div><b class="num">${dayText(m.expiry_date)}</b></div>` : ''}
      ${m.reason ? `<div class="row" style="cursor:default"><div class="main"><span>السبب</span></div><b>${esc(m.reason)}</b></div>` : ''}
      ${m.note ? `<div class="row" style="cursor:default"><div class="main"><span>ملاحظة</span></div><b>${esc(m.note)}</b></div>` : ''}
    </div>
    ${m.reversed_by ? '<div class="note warn">هاي الحركة مُصححة (ملغية)، وما تأثر على الرصيد.</div>' : ''}
    ${fix ? '<div class="note">هاي حركة تصحيح لحركة ثانية غلط.</div>' : ''}
    ${m.item_id && !location.hash.startsWith('#/item/') ? `<a class="btn ghost block" href="#/item/${m.item_id}" style="margin-bottom:12px">افتح صفحة المادة</a>` : ''}
    ${m.invoice_id ? `<a class="btn ghost block" href="#/invoice/${m.invoice_id}">🧾 شوف الفاتورة</a>` : ''}
    ${m.sale_id ? `<a class="btn ghost block" href="#/sales/${m.sale_id}">🧾 شوف البيع</a>` : ''}
    ${m.transfer_id ? `<a class="btn ghost block" href="#/${m.reason === 'نقل بين المخازن' ? 'shift' : 'transfer'}/${m.transfer_id}">🚚 شوف النقل</a>` : ''}
    ${m.request_id ? `<a class="btn ghost block" href="#/requests/${m.request_id}" style="margin-bottom:12px">🙋 شوف الطلب</a>` : ''}
    ${can ? `<div class="stack"><label class="f">سبب التصحيح <small>(اختياري)</small><input class="input" id="rv-r" maxlength="120"></label>
      <button class="btn danger block" id="rv-go">إلغاء هاي الحركة (تصحيح)</button>
      <p class="small muted" style="margin:0">الحركة ما تنمسح: تنسجل حركة عكسية ترجع الرصيد مثل ما كان، ويبقى الأثر بالسجل.</p></div>` : ''}`, el => {
    $('#rv-go', el) && ($('#rv-go', el).onclick = () => busy($('#rv-go', el), async () => {
      await API.reverseMovement(m.id, $('#rv-r', el).value.trim());
      closeSheet(); toast('انصححت الحركة ✓', 'ok'); S.itemsAt = 0; render();
    }));
  });
}

/* ---------- استلام / سحب / تالف (المدير) ---------- */
routes.move = async (type = 'out', itemId) => {
  if (!REASONS[type]) type = 'out';
  shell('home', '<div class="empty">لحظة…</div>', { back: itemId ? '#/item/' + itemId : '#/home', title: TYPE[type].t });
  if (!canWrite()) { $('#main').innerHTML = '<div class="note bad">الاشتراك منتهي، ما تگدر تسجل حركات.</div>'; return; }
  try {
    await loadItems();
    const items = S.items.filter(i => !i.archived);
    let sel = items.find(i => i.id === itemId) || null;
    const draw = () => {
      $('#main').innerHTML = `<form class="stack" id="mf" novalidate>
        <div class="seg">${['out', 'in', 'waste'].map(t => `<button type="button" class="${t} ${t === type ? 'on' : ''}" data-t="${t}">${TYPE[t].t}</button>`).join('')}</div>
        <button type="button" class="btn ghost sm" id="m-scan">📷 اختار المادة بمسح QR</button>
        <label class="f">المادة
          <select class="input" id="m-item"><option value="">اختار المادة…</option>${items.map(i => `<option value="${i.id}" ${sel?.id === i.id ? 'selected' : ''}>${esc(i.label)} — ${fmt(i.stock)} ${esc(i.unit)}</option>`).join('')}</select>
        </label>
        <label class="f">الكمية ${sel ? `<small>(${esc(sel.unit)} · الموجود ${fmt(sel.stock)})</small>` : ''}<input class="input" id="m-qty" type="number" inputmode="decimal" min="0" step="any" placeholder="0"></label>
        ${type === 'in' ? `<div class="row2"><label class="f">سعر الوحدة<small>اختياري، يصير سعر المادة</small><input class="input" id="m-cost" type="number" inputmode="decimal" min="0" step="any" placeholder="${sel ? fmt(sel.cost_price) : ''}"></label>
          <label class="f">تنتهي صلاحيتها<small>اختياري</small><input class="input" id="m-exp" type="date"></label></div>
          <a class="note banner" href="#/invoice/new" style="text-decoration:none"><span>عندك فاتورة بيها أكثر من مادة؟</span><b>سجّل فاتورة</b></a>` : ''}
        ${type === 'out' && (sel ? +sel.stock > 0 : items.some(i => +i.stock > 0)) ? `<a class="note banner" href="#/shift/new${sel ? '/' + sel.id : ''}" style="text-decoration:none"><span>توديها لمخزن ثاني؟</span><b>سوّي نقل</b></a>` : ''}
        ${type === 'out' && S.rests.length > 1 ? '<a class="note banner" href="#/transfer/new" style="text-decoration:none"><span>توديها لفرعك الثاني؟</span><b>سوّي نقل</b></a>' : ''}
        ${type === 'waste' ? '<a class="note banner" href="#/spoil" style="text-decoration:none"><span>أكلة جاهزة خربت؟</span><b>سجّل الأكلة</b></a>' : ''}
        <div><div class="f" style="margin-bottom:6px;font-weight:600;font-size:14px">السبب</div><div class="chips">${REASONS[type].map(r => `<button type="button" class="chip" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div></div>
        <label class="f">ملاحظة <small>(اختياري)</small><input class="input" id="m-note" maxlength="120"></label>
        <div id="m-err"></div>
        <button class="btn block" id="m-go">تسجيل ${TYPE[type].t}</button>
      </form>`;
      let reason = '';
      $$('[data-t]').forEach(b => b.onclick = () => { type = b.dataset.t; draw(); $('.topbar .title b').textContent = TYPE[type].t; });
      $$('[data-r]').forEach(b => b.onclick = () => { const on = !b.classList.contains('on'); $$('[data-r]').forEach(x => x.classList.remove('on')); if (on) b.classList.add('on'); reason = on ? b.dataset.r : ''; });
      $('#m-scan').onclick = async () => {
        const c = await scanBarcode(); if (!c) return;
        const it = findByCode(items, c);
        if (!it) return toast('هذا الكود مو لمادة من مخزنك', 'danger');
        sel = it; draw(); $('#m-qty').value = 1; $('#m-qty').focus();
      };
      $('#m-item').onchange = () => { sel = items.find(i => i.id === $('#m-item').value) || null; const q = $('#m-qty').value; draw(); $('#m-qty').value = q; };
      $('#mf').onsubmit = e => {
        e.preventDefault();
        const qty = +$('#m-qty').value;
        const err = m => { $('#m-err').innerHTML = `<div class="err">${esc(m)}</div>`; };
        if (!sel) return err('اختار المادة');
        if (!(qty > 0)) return err('اكتب الكمية');
        busy($('#m-go'), async () => {
          await API.move(rid(), { item_id: sel.id, type, qty, reason, note: $('#m-note').value.trim(), unit_cost: $('#m-cost')?.value, expiry_date: $('#m-exp')?.value, client_id: uuid() });
          toast(`انسجل: ${TYPE[type].t} ${fmt(qty)} ${sel.unit} ${sel.name}`, 'ok');
          S.itemsAt = 0; go(itemId ? '#/item/' + sel.id : '#/home');
        });
      };
    };
    draw();
  } catch (e) { failBox(e); }
};

/* ---------- السجل ---------- */
const LOG_PAGE = 200;
let logF = { period: 'today', type: '', who: '' }, logPeople = new Set();
routes.log = async () => {
  shell('log', '<div class="empty">لحظة…</div>');
  try {
    const q = { ...rangeOf(logF), type: logF.type, who: logF.who };
    const [moves, rep] = await Promise.all([API.movements(rid(), { ...q, limit: LOG_PAGE }), API.report(rid(), q.from, q.to)]);
    rep.people.forEach(p => logPeople.add(p.name));
    let more = moves.length === LOG_PAGE;
    const draw = () => {
      moves.forEach(m => m.actor_name && logPeople.add(m.actor_name));
      const y = window.scrollY;
      $('#main').innerHTML = `<div class="stack">
        ${rangeBar(logF, true)}
        <div class="chips">${[['', 'كل الحركات'], ['out', 'سحب'], ['in', 'استلام'], ['waste', 'تالف'], ['adjust', 'جرد وتصحيح']].map(([k, t]) => `<button class="chip ${logF.type === k ? 'on' : ''}" data-ty="${k}">${t}</button>`).join('')}</div>
        ${logPeople.size > 1 ? `<select class="input" id="who" aria-label="الشخص"><option value="">كل الأشخاص</option>${[...logPeople].map(p => `<option value="${esc(p)}" ${logF.who === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>` : ''}
        <div class="banner"><span class="small muted">${more ? 'آخر ' : ''}${moves.length} حركة</span>${moves.length ? '<button class="btn ghost sm" id="xl">تنزيل Excel</button>' : ''}</div>
        <div class="list">${moves.length ? moves.map(m => moveRow(m, true)).join('') : '<div class="empty">ماكو حركات بهاي الفترة</div>'}</div>
        ${more ? '<button class="btn ghost block" id="mr">عرض المزيد</button>' : ''}
      </div>`;
      window.scrollTo(0, y);
      bindRange(logF, routes.log);
      $$('[data-ty]').forEach(b => b.onclick = () => { logF.type = b.dataset.ty; routes.log(); });
      $('#who') && ($('#who').onchange = () => { logF.who = $('#who').value; routes.log(); });
      $('#mr') && ($('#mr').onclick = () => busy($('#mr'), async () => {
        const page = await API.movements(rid(), { ...q, to: q.to, offset: moves.length, limit: LOG_PAGE });
        const seen = new Set(moves.map(m => m.id));
        moves.push(...page.filter(m => !seen.has(m.id))); more = page.length === LOG_PAGE; draw();
      }));
      $('#xl') && ($('#xl').onclick = () => busy($('#xl'), async () => {
        const all = more ? await API.allMovements(rid(), q) : moves;
        saveFile(fileName('سجل الحركات'), window.MKExport.xlsx([{ name: 'الحركات', rows: moveSheetRows(all) }]));
      }));
      bindMoveRows(moves);
    };
    draw();
  } catch (e) { failBox(e); }
};

/* ---------- التنبيهات ---------- */
routes.alerts = () => {
  shell('alerts', '<div class="empty">لحظة…</div>', { title: 'التنبيهات' });
  return live('notes', async () => { const [list, asks, counts] = await Promise.all([API.notifications(rid(), 60), RQ.pending(), CN.pending()]); return { list, asks, counts }; }, ({ list, asks, counts }) => {
    $('#main').innerHTML = `${RQ.card(asks)}${CN.card(counts)}${push.banner(true)}
      <div class="section-h" style="margin-top:6px"><h2>${list.filter(n => !n.is_read).length} غير مقروءة</h2>${list.some(n => !n.is_read) ? '<button class="btn ghost sm" id="all">تعليم الكل كمقروء</button>' : ''}</div>
      <div class="list">${list.length ? list.map(notifRow).join('') : '<div class="empty">ماكو تنبيهات بعد</div>'}</div>`;
    push.bind(); bindNotifRows();
    $('#all') && ($('#all').onclick = () => busy($('#all'), async () => { await API.markRead(rid()); S.unread = 0; refreshUnread(); routes.alerts(); }));
  });
};

/* ---------- المزيد ---------- */
routes.more = () => {
  const days = daysLeft(S.rest);
  shell('more', `<div class="stack"><a class="row card" href="#/help"><span class="icon-btn flat">${I.help}</span><div class="main"><b>شلون أشتغل؟</b><span>شغلك كل يوم، وجواب أسئلتك</span></div></a>
  ${S.demo ? '' : `<a class="row card" href="#/pay"><span class="icon-btn flat">${I.card}</span><div class="main"><b>الاشتراك والدفع</b><span>السعر، والتحويل، وتأكيد الدفع</span></div><span class="pill ${days > 7 ? 'ok' : days > 0 ? 'warn' : 'bad'}">${days > 0 ? 'باقي ' + daysText(days) : 'منتهي'}</span></a>
  <a class="row card" href="#/chat"><span class="icon-btn flat">${I.chat}</span><div class="main"><b>راسل الإدارة</b><span>عندك سؤال أو مشكلة؟ اكتبلنا ونجاوبك هنا</span></div><span class="pill warn hide" id="m-chat">رسالة جديدة</span></a>`}
  ${G.groups()}</div>
  ${S.rests.length > 1 ? `<div class="section-h"><h2>مطاعمي</h2><a href="#/branches"><b>قارن بينهم</b></a></div><div class="list">${S.rests.map(r => `<button class="row" data-rest="${r.id}"><div class="main"><b>${esc(r.name)}</b><span>كود ${esc(r.code)}</span></div>${r.id === rid() ? '<span class="pill ok">الحالي</span>' : r.is_active ? '' : '<span class="pill bad">موقوف</span>'}</button>`).join('')}</div>` : ''}
  ${S.demo ? '<div class="stack" style="margin-top:16px"><a class="btn block" href="#/signup">سجّل مطعمك</a><a class="btn ghost block" href="#/about">طلعني من المثال</a>' + MKI18N.button('wide') + '</div>' : `<div class="stack" style="margin-top:16px">
    <button class="btn ghost block" id="newrest">${I.plus} إضافة مطعم أو فرع ثاني</button>
    <button class="btn ghost block" id="out">${I.logout} تسجيل خروج</button>
    ${MKI18N.button('wide')}
    <a class="small muted center" href="#/account" style="padding:10px">حذف حسابي</a>
  </div>`}`, { title: 'المزيد' });
  G.bindGroups();
  if (S.demo) return;
  if (on('chat')) API.chatUnread(rid()).then(n => $('#m-chat')?.classList.toggle('hide', !n), () => {});
  $$('[data-rest]').forEach(b => b.onclick = () => switchRest(b.dataset.rest));
  $('#out').onclick = ownerLogout;
  $('#newrest').onclick = () => sheet(`<h3>مطعم أو فرع جديد</h3><form class="stack" id="nf"><label class="f">الاسم<input class="input" id="n-name" required maxlength="80"></label><button class="btn block" id="n-go">إنشاء</button></form>`, el => {
    $('#nf', el).onsubmit = e => { e.preventDefault(); busy($('#n-go'), async () => {
      const r = await API.createRestaurant($('#n-name').value.trim(), S.rest.my_name);
      S.rests = await API.myRestaurants(); keepRests(); S.rest = S.rests.find(x => x.id === r.id); enterRestaurant(); closeSheet(); go('#/home'); trialNote(r);
    }); };
  });
};

/* ---------- مراسلة الإدارة (chat.js) ---------- */
const openChat = window.MKChat({ $, $$, esc, uuid, toast, busy });
let chat = null;
routes.chat = async id => {
  // الإشعار ممكن يكون لفرع ثاني
  if (id && id !== rid()) { const r = S.rests.find(x => x.id === id); if (r) { S.rest = r; enterRestaurant(); } return go('#/chat'); }
  const r = rid();
  shell('more', `${push.banner()}<div id="cbox"><div class="empty">لحظة…</div></div>`, { back: '#/more', title: 'راسل الإدارة', sub: S.rests.length > 1 ? S.rest.name : '' });
  push.bind(); chat = null;
  const box = $('#cbox');
  try {
    const c = await openChat(box, { key: r, admin: false, load: before => API.chat(r, before), send: (text, cid) => API.chatSend(r, text, cid), seen: refreshUnread,
      empty: '<b>هلا بيك 👋</b><br>اكتب سؤالك أو مشكلتك جوه.<br>توصلنا مباشرة، وجوابنا يطلعلك هنا ويوصلك تنبيه.' });
    if (c) chat = c;
  } catch (e) { if (box.isConnected) failBox(e); }
};

/* ---------- التقارير ---------- */
let repF = { period: 'month' };
routes.reports = async () => {
  shell('more', '<div class="empty">لحظة…</div>', { back: '#/more', title: 'التقارير' });
  try {
    const { from, to } = rangeOf(repF);
    const [rep] = await Promise.all([API.report(rid(), from, to), loadItems(true)]);
    const t = rep.totals, top = k => rep.items.filter(i => +i[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, 6).map(i => [`${i.name} (${fmt(i[k.replace('_v', '_q')])} ${i.unit})`, +i[k]]);
    const people = rep.people.map(p => [p.name, +p.out_v + +p.waste_v]).filter(p => p[1] > 0).slice(0, 6);
    const stockVal = S.items.filter(i => !i.archived).reduce((a, i) => a + Math.max(+i.stock, 0) * itemCost(i), 0);
    const bars = (rows, cls = '') => { const mx = Math.max(...rows.map(r => r[1]), 1); return rows.length ? `<div class="card bars">${rows.map(([k, v]) => `<div class="bar ${cls}"><div class="t"><span>${esc(k)}</span><b class="num">${money(v)}</b></div><div class="track"><div class="fill" style="width:${(v / mx * 100).toFixed(1)}%"></div></div></div>`).join('')}</div>` : '<div class="card empty">ماكو بيانات</div>'; };
    const sums = [['قيمة المسحوب', +t.out_v], ['قيمة المستلم', +t.in_v], ['قيمة التالف', +t.waste_v], ['فرق الجرد', +t.adjust_v], ['قيمة المخزن هسه', stockVal]];
    $('#main').innerHTML = `<div class="stack">
      ${rangeBar(repF)}
      <div class="grid2">
        <div class="card stat"><b class="num">${money(t.out_v)}</b><span>قيمة المسحوب</span></div>
        <div class="card stat"><b class="num" style="color:var(--ok)">${money(t.in_v)}</b><span>قيمة المستلم</span></div>
        <div class="card stat bad"><b class="num">${money(t.waste_v)}</b><span>قيمة التالف</span></div>
        <div class="card stat"><b class="num ${t.adjust_v < 0 ? 'diff-neg' : ''}">${money(t.adjust_v)}</b><span>فرق الجرد</span></div>
      </div>
      <div class="card banner"><span>قيمة المخزن هسه</span><b class="num">${money(stockVal)}</b></div>
      <div class="row2"><button class="btn ghost" id="xl">تنزيل Excel</button><button class="btn ghost" id="pdf">طباعة / PDF</button></div>
      <div class="section-h"><h2>أكثر المواد صرفاً</h2></div>${bars(top('out_v'))}
      <div class="section-h"><h2>حسب الشخص (سحب وتالف)</h2></div>${bars(people)}
      <div class="section-h"><h2>أكثر التالف</h2></div>${bars(top('waste_v'), 'bad')}
      <p class="small muted">كل حركة محسوبة على سعرها وسعر الصرف وقت تسجيلها، والحركات الملغية ما تنحسب.</p>
    </div>`;
    bindRange(repF, routes.reports);
    $('#xl').onclick = () => busy($('#xl'), async () => {
      const moves = await API.allMovements(rid(), { from, to });
      saveFile(fileName('تقرير'), window.MKExport.xlsx([
        { name: 'الملخص', rows: [['البند', 'القيمة (د.ع)'], ['الفترة', rangeText(repF)], ...sums.map(([k, v]) => [k, Math.round(v)]), ['عدد الحركات', +t.count]] },
        { name: 'حسب المادة', rows: [['المادة', 'القسم', 'الوحدة', 'المستلم', 'قيمة المستلم', 'المسحوب', 'قيمة المسحوب', 'التالف', 'قيمة التالف', 'فرق الجرد', 'قيمة الفرق'],
          ...rep.items.map(i => [i.name, i.category, i.unit, +i.in_q, Math.round(i.in_v), +i.out_q, Math.round(i.out_v), +i.waste_q, Math.round(i.waste_v), +i.adjust_q, Math.round(i.adjust_v)])] },
        { name: 'حسب الشخص', rows: [['الشخص', 'عدد السحوبات', 'قيمة المسحوب', 'عدد التالف', 'قيمة التالف'], ...rep.people.map(p => [p.name, +p.out_n, Math.round(p.out_v), +p.waste_n, Math.round(p.waste_v)])] },
        { name: 'حسب اليوم', rows: [['اليوم', 'المستلم', 'المسحوب', 'التالف', 'فرق الجرد'], ...rep.days.map(d => [window.MKExport.day(d.day), Math.round(d.in_v), Math.round(d.out_v), Math.round(d.waste_v), Math.round(d.adjust_v)])] },
        { name: 'المخزون الحالي', rows: stockRows() },
        { name: 'الحركات', rows: moveSheetRows(moves) },
      ]));
    });
    $('#pdf').onclick = () => printDoc('تقرير المخزن: ' + rangeText(repF), docTable(['البند', 'القيمة'], sums.map(([k, v]) => [k, money(v)]))
      + '<h2>حسب المادة</h2>' + docTable(['المادة', 'المستلم', 'المسحوب', 'قيمة المسحوب', 'التالف', 'قيمة التالف'], rep.items.map(i => [`${i.name} (${i.unit})`, fmt(i.in_q), fmt(i.out_q), money(i.out_v), fmt(i.waste_q), money(i.waste_v)]))
      + '<h2>حسب الشخص</h2>' + docTable(['الشخص', 'قيمة المسحوب', 'قيمة التالف'], rep.people.map(p => [p.name, money(p.out_v), money(p.waste_v)])));
  } catch (e) { failBox(e); }
};

/* ---------- الموظفين ---------- */
routes.team = async () => {
  shell('more', '<div class="empty">لحظة…</div>', { back: '#/more', title: 'الموظفين والمدراء' });
  try {
    const [list, mems] = await Promise.all([API.staff(rid()), API.members(rid())]);
    const link = BASE + '?r=' + S.rest.code;
    const isOwner = S.rest.my_role === 'owner';
    $('#main').innerHTML = `
      ${S.demo ? '<div class="note">الموظف يدخل من موبايله بكود مطعمك ورمزه السري، ويشوف المواد اللي يسحب منها بس. الكود يطلعلك هنا من تسجل مطعمك.</div>' : `<div class="card stack" style="text-align:center">
        <span class="muted small">كود المطعم لدخول الموظفين</span>
        <span class="code-big">${esc(S.rest.code)}</span>
        <div class="row2"><button class="btn ghost sm" id="cp">نسخ رابط الدخول</button><button class="btn ghost sm" id="qr">${I.qr} QR للموظفين</button></div>
        <a class="btn block" href="#/staff-login/${esc(S.rest.code)}">${I.user} افتح صفحة الموظف هنا</a>
        <span class="muted small">جرّبها من موبايلك بدون ما تطلع من حسابك. اكتب رمز الموظف، ومن تضغط خروج ترجع لحسابك.</span>
      </div>`}
      <div class="section-h"><h2>الموظفين (${list.length})</h2></div>
      <div class="list">${list.length ? list.map(s => `<button class="row" data-s="${s.id}"><span class="icon-btn" style="border:0;background:var(--bg)">${I.user}</span><div class="main"><b>${esc(s.name)}</b><span>${s.role === 'storekeeper' ? 'أمين مخزن (سحب واستلام)' : s.can_receive ? 'موظف (سحب واستلام)' : 'موظف (سحب فقط)'}${s.can_receive ? ' · يضيف مواد' : ''}${s.can_sell && on('sales') ? ' · يسجل البيع' : ''}${s.must_ask && on('requests') ? ' · يطلب موافقة' : ''}${s.can_count && on('count') ? ' · يجرد' : ''}${s.stores?.length < 3 ? ' · ' + esc(s.stores.map(n => storeName(n)).join('، ')) + ' بس' : ''}${s.locked_until && new Date(s.locked_until) > new Date() ? ' · مقفول مؤقتاً' : ''}</span></div>${s.active ? '' : '<span class="pill bad">موقوف</span>'}</button>`).join('') : '<div class="empty">ما ضفت موظفين بعد</div>'}</div>
      <div class="section-h"><h2>المدراء (${mems.length})</h2>${isOwner && canWrite() && !S.demo ? '<button class="btn ghost sm" id="inv">+ دعوة مدير</button>' : ''}</div>
      <div class="list">${mems.map(m => `<div class="row" style="cursor:default"><span class="icon-btn" style="border:0;background:var(--bg)">${I.shield}</span><div class="main"><b>${esc(m.display_name)}</b><span dir="ltr" style="text-align:right">${esc(m.email)}</span></div>${m.role === 'owner' ? '<span class="pill ok">صاحب المطعم</span>' : isOwner ? `<button class="btn ghost sm" data-rm="${m.user_id}">شيل</button>` : '<span class="pill">مدير</span>'}</div>`).join('')}</div>
      <p class="small muted">المدير يشوف كلشي ويوصله الإشعارات مثلك، بس ما يگدر يضيف أو يشيل مدراء.</p>
      ${canWrite() ? `<button class="fab" id="add" aria-label="إضافة موظف">${I.plus}</button>` : ''}`;
    $('#inv') && ($('#inv').onclick = () => busy($('#inv'), async () => {
      const code = await API.createInvite(rid());
      const url = BASE + '?invite=' + code;
      sheet(`<h3>دعوة مدير جديد</h3><div class="qr-box"><div class="qr">${qrSvg(url)}</div><span class="code-big">${esc(code)}</span>
        <p class="muted small center" style="margin:0">دز الرابط للمدير. يفتحه ويسجل بإيميله، فيصير مدير بمطعمك. الدعوة تشتغل مرة وحدة وتنتهي بعد 7 أيام.</p>
        <button class="btn block" id="cpi">نسخ رابط الدعوة</button></div>`, el => { $('#cpi', el).onclick = () => copy(url); });
    }));
    $$('[data-rm]').forEach(b => b.onclick = async () => {
      const m = mems.find(x => x.user_id === b.dataset.rm);
      if (!await confirmBox(`تشيل ${m.display_name} من مدراء المطعم؟`, 'شيل', true)) return;
      busy(null, async () => { await API.removeMember(rid(), m.user_id); toast('انشال ✓', 'ok'); routes.team(); });
    });
    $('#cp') && ($('#cp').onclick = () => copy(link));
    $('#qr') && ($('#qr').onclick = () => sheet(`<h3>دخول الموظفين</h3><div class="qr-box"><div class="qr">${qrSvg(link)}</div><span class="code-big">${esc(S.rest.code)}</span><p class="muted small center" style="margin:0">علّقه بالمطبخ أو المخزن. الموظف يصوّره ويكتب رمزه بس.</p></div>`));
    $('#add') && ($('#add').onclick = () => staffForm());
    $$('[data-s]').forEach(b => b.onclick = () => staffForm(list.find(s => s.id === b.dataset.s)));
  } catch (e) { failBox(e); }
};
function staffForm(s = {}) {
  const isNew = !s.id;
  sheet(`<h3>${isNew ? 'موظف جديد' : esc(s.name)}</h3>
    <form class="stack" id="sf" novalidate>
      <label class="f">الاسم<input class="input" id="s-name" required maxlength="40" value="${esc(s.name || '')}"></label>
      <label class="f">الصلاحية<select class="input" id="s-role"><option value="worker">موظف — سحب وتالف</option><option value="storekeeper" ${s.role === 'storekeeper' ? 'selected' : ''}>أمين مخزن — سحب واستلام</option></select></label>
      <fieldset class="pick"><legend>المخازن اللي يشوفها ويشتغل بيها</legend>${STORES.map((_, i) => `<label class="switch"><b>${esc(storeName(i + 1))}</b><input type="checkbox" data-sst="${i + 1}" ${!s.stores || s.stores.includes(i + 1) ? 'checked' : ''}></label>`).join('')}</fieldset>
      <label class="switch"><span><b>يستلم البضاعة ويضيف مواد</b><br><small class="muted">من يجي المندوب وإنت مو موجود: يسجل اللي وصل، ويضيف المادة إذا ما موجودة بالقائمة. يوصلك تنبيه، وما يشوف الأسعار</small></span><input type="checkbox" id="s-in" ${s.can_receive ? 'checked' : ''}></label>
      ${on('sales') ? `<label class="switch"><span><b>يسجل البيع</b><br><small class="muted">يكتب شكد انباع من كل أكلة. يشوف سعر البيع بس، وما يشوف الكلفة والربح</small></span><input type="checkbox" id="s-sell" ${s.can_sell ? 'checked' : ''}></label>` : ''}
      ${on('requests') ? `<label class="switch"><span><b>يطلب موافقة قبل ما يسحب</b><br><small class="muted">يدزلك طلب بالمواد، وتوافق أو ترفض من موبايلك. وما تنقص من المخزن إلا بعد موافقتك</small></span><input type="checkbox" id="s-ask" ${s.must_ask ? 'checked' : ''}></label>` : ''}
      ${on('count') ? `<label class="switch"><span><b>يجرد المخزن</b><br><small class="muted">يعد المواد ويكتبها من موبايله. وما يتغير شي بالمخزن إلا بعد موافقتك</small></span><input type="checkbox" id="s-cnt" ${s.can_count ? 'checked' : ''}></label>` : ''}
      <label class="f">${isNew ? 'الرمز السري' : 'رمز سري جديد'} <small>(4 إلى 6 أرقام، مو سهل مثل 1234${isNew ? '' : '، اتركه فارغ إذا ما تريد تغيره'})</small><input class="input num" id="s-pin" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="••••"></label>
      ${!isNew ? `<label class="switch"><span><b>الحساب فعّال</b><br><small class="muted">إذا طفيته الموظف ما يگدر يدخل</small></span><input type="checkbox" id="s-act" ${s.active ? 'checked' : ''}></label>` : ''}
      <div id="s-err"></div>
      <button class="btn block" id="s-go">${isNew ? 'إضافة' : 'حفظ'}</button>
    </form>`, el => {
    $('#sf', el).onsubmit = e => {
      e.preventDefault();
      const name = $('#s-name').value.trim(), pin = latin($('#s-pin').value).trim();
      const err = m => { $('#s-err').innerHTML = `<div class="err">${esc(m)}</div>`; };
      if (name.length < 2) return err('اكتب اسم الموظف');
      if ((isNew || pin) && !/^\d{4,6}$/.test(pin)) return err('الرمز لازم 4 إلى 6 أرقام');
      const stores = $$('[data-sst]', el).filter(x => x.checked).map(x => +x.dataset.sst);
      if (!stores.length) return err('اختار مخزن واحد على الأقل');
      // الميزة الموقوفة ما يطلع زرها، فاختياره القديم يبقى
      const sell = $('#s-sell')?.checked ?? !!s.can_sell, ask = $('#s-ask')?.checked ?? !!s.must_ask, count = $('#s-cnt')?.checked ?? !!s.can_count;
      busy($('#s-go'), async () => {
        await API.saveStaff(rid(), { id: s.id, name, role: $('#s-role').value, pin: pin || null, active: isNew ? true : $('#s-act').checked, can_sell: sell, must_ask: ask, can_count: count, can_receive: $('#s-in').checked, stores });
        closeSheet(); toast(isNew ? `انضاف ${name}. بلّغه برمزه وكود المطعم ${S.rest.code}` : 'انحفظ ✓', 'ok');
        // أول ما تنفتح الصلاحية، المدير يحدد المواد اللي تنقص ويه بيع الموظف
        if (sell && !s.can_sell && on('sales')) go('#/deduct'); else routes.team();
      });
    };
  });
}

/* ---------- الإعدادات ---------- */
routes.settings = () => {
  const r = S.rest, days = daysLeft(r);
  shell('more', `<form class="stack" id="stf" novalidate>
      <div class="card stack">
        <h2 style="font-size:17px">المطعم</h2>
        <label class="f">الاسم<input class="input" id="st-name" maxlength="80" value="${esc(r.name)}"></label>
        <div class="row2">
          <label class="f">بداية الدوام<input class="input" id="st-ws" type="time" value="${esc(String(r.work_start).slice(0, 5))}"></label>
          <label class="f">نهاية الدوام<input class="input" id="st-we" type="time" value="${esc(String(r.work_end).slice(0, 5))}"></label>
        </div>
        <p class="small muted" style="margin:0">أي سحب خارج هذا الوقت يوصلك كتنبيه خطر 🚨</p>
        <label class="f">سعر صرف الدولار <small>(دينار لكل دولار، للمواد المسعّرة بالدولار)</small><input class="input num" id="st-usd" type="number" inputmode="decimal" min="1" step="any" value="${esc(r.usd_rate)}"></label>
      </div>
      <div class="card stack">
        <h2 style="font-size:17px">التنبيهات</h2>
        <label class="switch"><span><b>نبهني على كل سحب، وكل بيع يسجله موظف</b><br><small class="muted">إذا طفيته: يوصلك بس السحب الكبير، وخارج الدوام، والمواد المهمة، والتالف، والنواقص، والملخص اليومي</small></span><input type="checkbox" id="st-all" ${r.notify_all_withdrawals ? 'checked' : ''}></label>
        <label class="f">وقت ملخص اليوم <small>(اختار وقت بعد ما تسد وتسجل البيع)</small><select class="input" id="st-sum">${SUMMARY_HOURS.map(([h, t]) => `<option value="${h}" ${h === +r.summary_hour ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="f">نبهني قبل انتهاء الصلاحية بكم يوم<input class="input num" id="st-exp" type="number" inputmode="numeric" min="1" max="90" value="${esc(r.expiry_alert_days)}"></label>
        ${push.banner('set')}
      </div>
      <button class="btn block" id="st-go">حفظ الإعدادات</button>
      ${S.demo ? '' : `<div class="card stack">
        <h2 style="font-size:17px">الاشتراك</h2>
        <div class="banner"><span>${r.plan === 'trial' ? 'فترة تجريبية' : 'اشتراك فعّال'} <span class="pill ${days > 7 ? 'ok' : days > 0 ? 'warn' : 'bad'}">${days > 0 ? 'باقي ' + daysText(days) : 'منتهي'}</span></span>${PAY_BTN}</div>
        <p class="small muted" style="margin:0">كود المطعم: <b class="num">${esc(r.code)}</b></p>
      </div>
      ${installCard()}`}
      <p class="small muted center" style="margin:0"><a href="privacy.html">سياسة الخصوصية</a> · <a href="terms.html">شروط الاستخدام</a></p>
    </form>`, { back: '#/more', title: 'الإعدادات' });
  push.bind();
  $('#stf').onsubmit = e => {
    e.preventDefault();
    busy($('#st-go'), async () => {
      const u = await API.updateRestaurant(r.id, {
        name: $('#st-name').value.trim() || r.name, work_start: $('#st-ws').value || '08:00', work_end: $('#st-we').value || '02:00',
        notify_all_withdrawals: $('#st-all').checked, usd_rate: +$('#st-usd').value || r.usd_rate, summary_hour: +$('#st-sum').value,
        expiry_alert_days: Math.min(90, Math.max(1, Math.round(+$('#st-exp').value) || r.expiry_alert_days)),
      });
      Object.assign(S.rest, u); toast('انحفظت الإعدادات ✓', 'ok'); routes.settings();
    });
  };
};

/* ================= الباركود ================= */
function ean13() {
  let b = '2'; for (let i = 0; i < 11; i++) b += Math.floor(Math.random() * 10);
  let s = 0; for (let i = 0; i < 12; i++) s += +b[i] * (i % 2 ? 3 : 1);
  return b + ((10 - s % 10) % 10);
}
async function barcodeSvg(code, opts = {}) {
  await loadScript('vendor/jsbarcode.min.js');
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const fmt = /^\d{13}$/.test(code) ? 'EAN13' : 'CODE128';
  try { window.JsBarcode(el, code, { format: fmt, width: 2, height: 60, fontSize: 16, margin: 6, marginLeft: 16, background: '#ffffff', ...opts }); }
  catch { window.JsBarcode(el, code, { format: 'CODE128', width: 2, height: 60, fontSize: 16, margin: 6, marginLeft: 16, background: '#ffffff', ...opts }); }
  return el.outerHTML;
}
// مسح بكاميرة الموبايل: يرجع الرقم أو null
function scanBarcode(title = 'وجّه الكاميرة على الـQR') {
  return new Promise(resolve => {
    const root = document.createElement('div');
    root.className = 'scan-overlay';
    root.innerHTML = `<div class="scan-top"><b>${esc(title)}</b><button class="icon-btn" id="sc-x" aria-label="سد">✕</button></div>
      <div id="sc-reader"></div>
      <div class="scan-bottom"><div id="sc-msg" class="small">لحظة، دنشغّل الكاميرة…</div>
      <form id="sc-f" class="row2" style="margin-top:10px"><input class="input num" id="sc-in" inputmode="numeric" placeholder="أو اكتب الكود" autocomplete="off"><button class="btn">تمام</button></form></div>`;
    document.body.appendChild(root);
    let qr = null, done = false;
    const finish = async code => {
      if (done) return; done = true;
      try { if (qr) { await qr.stop(); qr.clear(); } } catch { /* ignore */ }
      root.remove(); resolve(code);
    };
    $('#sc-x', root).onclick = () => finish(null);
    $('#sc-f', root).onsubmit = e => { e.preventDefault(); const v = $('#sc-in', root).value.trim(); if (v) finish(v); };
    loadScript('vendor/html5-qrcode.min.js').then(async () => {
      if (done) return;
      const F = window.Html5QrcodeSupportedFormats;
      qr = new window.Html5Qrcode('sc-reader', { formatsToSupport: [F.EAN_13, F.EAN_8, F.CODE_128, F.UPC_A, F.UPC_E, F.CODE_39, F.ITF, F.QR_CODE], verbose: false });
      const box = Math.min(window.innerWidth - 40, 320);
      await qr.start({ facingMode: 'environment' }, { fps: 12, qrbox: { width: Math.round(box * 0.8), height: Math.round(box * 0.8) }, aspectRatio: 1.0 },
        text => { beep('ok'); finish(text.trim()); }, () => {});
      $('#sc-msg', root).textContent = 'حط الباركود داخل المربع';
    }).catch(err => {
      const m = String(err?.message || err);
      $('#sc-msg', root).innerHTML = /Permission|NotAllowed/i.test(m)
        ? '<b>الكاميرة مقفولة.</b> اسمح للموقع يستخدم الكاميرة من إعدادات المتصفح، أو اكتب الرقم تحت.'
        : 'ما اشتغلت الكاميرة. اكتب رقم الباركود تحت.';
    });
  });
}
// أجهزة مسح الباركود (السكانر): تكتب الرقم بسرعة وتضغط Enter
let wedgeBuf = '', wedgeAt = 0, wedgeFn = null;
document.addEventListener('keydown', e => {
  if (!wedgeFn) return;
  const t = e.target; if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
  const now = Date.now();
  if (now - wedgeAt > 80) wedgeBuf = '';
  wedgeAt = now;
  if (e.key === 'Enter') { if (wedgeBuf.length >= 4) { const c = wedgeBuf; wedgeBuf = ''; e.preventDefault(); wedgeFn(c); } return; }
  if (e.key.length === 1) wedgeBuf += e.key;
});
const findByCode = (list, code) => {
  const c = String(code).trim();
  const m = c.match(/#\/q\/([0-9a-f-]{36})/i);
  if (m) return list.find(i => i.id === m[1]);
  return list.find(i => i.barcode && i.barcode === c);
};

/* ---------- طباعة ملصقات الباركود ---------- */
routes.labels = async () => {
  shell('items', '<div class="empty">لحظة…</div>', { back: '#/items', title: 'طباعة ملصقات QR' });
  try {
    await loadItems(true);
    const items = S.items.filter(i => !i.archived);
    const counts = store.get('mk-label-counts', {});
    $('#main').innerHTML = `<div class="stack">
      <div class="note">كل ملصق بيه <b>QR</b> ينقرا بكاميرة أي موبايل (آيفون أو أندرويد) ويفتح المادة مباشرة للسحب. اطبعهن على ورق ملصقات A4 (24 بالورقة) أو ورق عادي وقصهن، والصقهن على <b>رف المادة</b>.</div>
      <div class="banner"><button class="btn ghost sm" id="all1">كل مادة 1</button><button class="btn ghost sm" id="none">صفّر الكل</button></div>
      <div class="list">${items.map(i => `<div class="count-row"><div><b>${esc(i.name)}</b><div class="small muted">${esc(storeName(i.store))} · ${esc(i.unit)}</div></div>
        <input class="input num" type="number" min="0" max="200" inputmode="numeric" data-lc="${i.id}" value="${counts[i.id] ?? 1}" aria-label="عدد ملصقات ${esc(i.name)}"></div>`).join('') || '<div class="empty">ضيف مواد أولاً</div>'}</div>
      <button class="btn block" id="pr">🖨️ طباعة</button>
    </div>`;
    $('#all1').onclick = () => $$('[data-lc]').forEach(i => i.value = 1);
    $('#none').onclick = () => $$('[data-lc]').forEach(i => i.value = 0);
    $('#pr').onclick = () => busy($('#pr'), async () => {
      const c = {}; const jobs = [];
      $$('[data-lc]').forEach(inp => { const n = Math.min(200, Math.max(0, parseInt(inp.value) || 0)); c[inp.dataset.lc] = n; const it = items.find(x => x.id === inp.dataset.lc); for (let k = 0; k < n; k++) jobs.push(it); });
      store.set('mk-label-counts', c);
      if (!jobs.length) return toast('اختار عدد ملصقات لمادة وحدة على الأقل', 'danger');
      await printLabels(jobs);
    });
  } catch (e) { failBox(e); }
};
async function printLabels(list) {
  const qrs = {};
  for (const it of list) if (!qrs[it.id]) qrs[it.id] = qrSvg(BASE + '#/q/' + it.id);
  let area = $('#print-area'); if (!area) { area = document.createElement('div'); area.id = 'print-area'; document.body.appendChild(area); }
  area.innerHTML = `<div class="labels">${list.map(it => `<div class="label"><div class="lq">${qrs[it.id]}</div><div class="lt"><b>${esc(it.name)}</b><span>${esc(it.unit)}</span><small>${esc(S.rest?.name || '')}</small></div></div>`).join('')}</div>`;
  setTimeout(() => window.print(), 300);
}

/* ================= وضع الموظف ================= */
// كود المطعم ورمز الموظف بصفحة وحدة. الرمز هو اللي يعرفنا منو الموظف
function staffLogin(codeArg) {
  const saved = codeArg || new URLSearchParams(location.search).get('r') || store.get('mk-code', '') || '';
  $('#app').innerHTML = `<div class="auth">
    <a href="#/enter" class="icon-btn" aria-label="رجوع" style="margin-bottom:18px">${I.back}</a>
    <h1>دخول موظف</h1><p class="lead">المدير ينطيك الكود والرمز.</p>
    <form class="stack" id="cf" novalidate autocomplete="off">
      <label class="f">1. كود المطعم <small>(6 أحرف وأرقام إنگليزية)</small><input class="input code-big center" id="code" maxlength="8" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" value="${esc(saved.toUpperCase())}" placeholder="------"></label>
      <label class="f">2. رمزك السري <small>(4 إلى 6 أرقام)</small><input class="input code-big center pin" id="pin" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="••••"></label>
      <div id="c-err" role="alert"></div>
      <button class="btn block" id="c-go">دخول</button>
    </form>
    <p class="muted small center" style="margin-top:18px">ما عندك كود؟ المدير يلگاه بـ <b>المزيد ← الموظفين</b>. نسيت رمزك؟ يحطلك رمز جديد من هناك.</p>
    <p class="muted small center">إنت صاحب المطعم؟ <a href="#/login"><b>دخول المدير</b></a></p>
    <div class="center">${MKI18N.button()}</div></div>`;
  const inC = $('#code'), inP = $('#pin'), btn = $('#c-go');
  const err = (m, el) => { $('#c-err').innerHTML = m ? `<div class="err">${esc(m)}</div>` : ''; if (m && el) { el.focus(); el.select(); if (navigator.vibrate) navigator.vibrate(150); } };
  inC.oninput = () => { inC.value = latin(inC.value).replace(/\s/g, '').toUpperCase(); err(''); };
  inP.oninput = () => { inP.value = latin(inP.value).replace(/\D/g, ''); err(''); };
  (inC.value ? inP : inC).focus();
  const enter = r => {
    S.staff = { token: r.token, sid: r.staff_id, name: r.name, role: r.role, restaurant: r.restaurant_name, code: r.code || inC.value };
    sType = 'out'; sCat = ''; sQ = ''; sStore = 0; // ما يرث اختيارات الموظف اللي قبله
    store.set('mk-code', S.staff.code); store.set('mk-staff', S.staff); S.mode = 'staff'; API.unlisten();
    const pi = store.get('mk-pending-item', null);
    if (pi) { store.del('mk-pending-item'); return go('#/s/item/' + pi); }
    go('#/s');
  };
  const send = async (fn, b, t) => {
    b.disabled = true; b.textContent = 'لحظة…'; err('');
    try {
      const r = await fn();
      if (!b.isConnected) return;
      if (r.ok) return enter(r);
      if (r.choose) return choose(r.choose, r.code);
      if (r.field === 'code' && /^\d+$/.test(inC.value)) err('هذا مو كود المطعم. رمزك السري اكتبه بالخانة الثانية', inC);
      else err(r.error, r.field === 'code' ? inC : inP);
    } catch (e) { err(e.message); }
    b.disabled = false; b.textContent = t;
  };
  // موظفين إلهم نفس الرمز من قبل: يختار اسمه
  const choose = (list, code) => sheet(`<h3>منو إنت؟</h3><div class="list">${list.map(s => `<button class="row" data-id="${s.id}"><span class="icon-btn" style="border:0;background:var(--bg)">${I.user}</span><div class="main"><b>${esc(s.name)}</b></div></button>`).join('')}</div>`, el => {
    btn.disabled = false; btn.textContent = 'دخول';
    $$('[data-id]', el).forEach(b => b.onclick = () => { closeSheet(); send(async () => ({ ...await API.staffLogin(code, b.dataset.id, inP.value), code }), btn, 'دخول'); });
  });
  $('#cf').onsubmit = e => {
    e.preventDefault();
    const c = inC.value, p = inP.value;
    if (!c) return err('اكتب كود المطعم. تاخذه من المدير', inC);
    if (/[\u0600-\u06FF]/.test(c)) return err('الكود حروفه إنگليزية. غيّر لغة الكيبورد', inC);
    if (/^\d{1,5}$/.test(c)) return err('هذا مو كود المطعم. رمزك السري اكتبه بالخانة الثانية', inC);
    if (c.length !== 6) return err('كود المطعم 6 أحرف وأرقام', inC);
    if (p.length < 4) return err('اكتب رمزك السري، 4 أرقام على الأقل', inP);
    send(() => API.staffEnter(c, p), btn, 'دخول');
  };
}
// السيرفر يمسح جهاز الموظف من الإشعارات ويه جلسته، فهنا ننسى حالته بس
function staffLeft() { PH.clear(); store.del('mk-push-on-s-' + S.staff.sid); lastMove = inNote = null; }
function staffExpired() {
  if (!S.staff) return;
  staffLeft(); store.del('mk-staff'); store.del('mk-staff-sales'); S.staff = null; S.mode = null;
  toast('انتهت الجلسة أو انوقف حسابك، سجّل دخول من جديد', 'danger');
  go('#/staff-login');
}
let sType = 'out', sCat = '', sQ = '', sStore = 0, lastMove = null, inNote = null;
const staffPush = makePush({
  flag: () => 'mk-push-on-s-' + S.staff.sid, save: s => API.staffPushOn(S.staff.token, s), onChange: () => redrawStaff(),
  text: { app: 'مخزني', why: 'حتى يوصلك جواب المدير على طلبك وجردك', test: 'هيج راح يوصلك جواب المدير ✓', done: 'تمام! جواب المدير راح يوصل لهذا الموبايل' },
});
const canHear = () => { const x = MKS.staffInfo(); return !!(x?.ask || x?.count); }; // اللي ما يدز شي للمدير ما يجيه جواب
const redrawStaff = () => { if (S.staff && ($('.tiles') || $('#sc-mine')) && document.activeElement?.id !== 'q') staffHome.redraw?.(); };
// تحضير المطبخ: الموظف يختار الأكلة ويكتب وزن الأساس. اللي ما يگدر يحضر بدون موافقة يصير طلبه للمدير
async function staffPrep() {
  const wrap = call => (...a) => call(...a).catch(e => { if (e.expired) staffExpired(); throw e; });
  let list;
  try { list = await wrap(() => API.staffPrepList(S.staff.token))(); } catch (e) { if (!S.staff) return; $('#main').innerHTML = `<div class="err">${esc(e.message)}</div>`; return; }
  if (!S.staff || location.hash !== '#/s/prep') return;
  if (!list.length) { $('#main').innerHTML = '<div class="card empty">المدير بعده ما كاتب أكلات. بلّغه يكتبها بصفحة الوصفات.</div>'; return; }
  $('#main').innerHTML = `<div class="stack"><p class="muted" style="margin:0">اختار الأكلة، واكتب وزن المادة الأساسية اللي استعملتها. الباقي ينحسب لحاله وينقص من المخزن.</p>
    <div class="list">${list.map(r => `<button class="row" data-pr="${r.id}" style="cursor:pointer"><div class="main"><b>${esc(r.name)}</b></div></button>`).join('')}</div></div>`;
  $$('[data-pr]').forEach(b => b.onclick = () => {
    const r = list.find(x => x.id === b.dataset.pr);
    MKP.open(r.name, {
      plan: wrap(bs => API.staffPrep(S.staff.token, r.id, bs, false)),
      commit: wrap((bs, cid) => API.staffPrep(S.staff.token, r.id, bs, true, cid)),
    });
  });
}
async function staffHome(args) {
  const sub = args[0];
  // canAdd: المدير فتحله يستلم ويضيف مواد جديدة
  const roleIn = S.staff.role === 'storekeeper', canAdd = () => !!MKS.staffInfo()?.receive, mine = () => MKS.staffInfo()?.my_stores || [];
  if (sub === 'prep') {
    $('#app').innerHTML = `<div class="shell" style="padding-bottom:calc(30px + var(--safe-b))"><header class="topbar"><a class="icon-btn" href="#/s" aria-label="رجوع">${I.back}</a><div class="title"><b>تحضير المطبخ</b><span>${esc(S.staff.name)}</span></div></header><main id="main"><div class="empty">لحظة…</div></main></div>`;
    window.scrollTo(0, 0);
    return staffPrep();
  }
  if (['sale', 'waste', 'count'].includes(sub)) {
    const w = sub === 'waste', count = sub === 'count';
    wedgeFn = count ? c => { if (S.mode === 'staff' && !$('.backdrop')) CN.find(c); } : null; staffHome.redraw = count ? CN.drawMine : null;
    $('#app').innerHTML = `<div class="shell" style="padding-bottom:calc(30px + var(--safe-b))">
      <header class="topbar"><a class="icon-btn" href="#/s" aria-label="رجوع">${I.back}</a><div class="title"><b>${count ? 'الجرد' : w ? 'أكل خربان' : 'تسجيل البيع'}</b><span>${esc(S.staff.name)}</span></div></header>
      <div id="qbar"></div><main id="main"><div class="empty">لحظة…</div></main></div>`;
    window.scrollTo(0, 0); queueBar();
    await flushQueue();
    if (!S.staff) return;
    if (count) return CN.staffPage();
    return MKS.staffPage(() => myQueue().filter(m => m.type === 'sale' && !!m.waste === w), sendOrQueue, w, undo);
  }
  $('#app').innerHTML = `<div class="shell" style="padding-bottom:calc(30px + var(--safe-b))">
    <header class="topbar"><div class="logo-mark">م</div><div class="title"><b>${esc(S.staff.restaurant)}</b><span>${esc(S.staff.name)} · ${roleIn ? 'أمين مخزن' : 'موظف'}</span></div>
      <button class="icon-btn" id="recent" aria-label="حركاتي">${I.log}</button><button class="icon-btn" id="lo" aria-label="خروج">${I.logout}</button></header>
    <div id="qbar"></div>
    <main id="main"><div class="empty">لحظة…</div></main><div class="center">${MKI18N.button()}</div></div>`;
  $('#lo').onclick = async () => {
    await flushQueue();
    if (!S.staff) return;
    const n = myQueue().length;
    if (!await confirmBox(n ? `عندك ${n} حركة بعدها ما انرسلت. تبقى محفوظة بهذا الموبايل وتنرسل لما تدخل إنت من جديد. تطلع؟` : 'تسجيل خروج؟', 'خروج', !!n)) return;
    staffLeft(); API.staffLogout(S.staff.token); ['mk-staff', 'mk-staff-items', 'mk-staff-sales'].forEach(store.del); S.staff = null; S.mode = null;
    try { if (await API.session()) { history.replaceState(null, '', location.pathname + '#/home'); return await startOwner(); } } catch { /* ignore */ }
    go('#/staff-login');
  };
  $('#recent').onclick = staffRecent;
  queueBar();
  // نجيب المواد (أو نستخدم المحفوظة إذا ماكو نت)
  try { await Promise.all([syncStaffItems(), RQ.refresh().catch(() => {})]); if (!S.staff || /^#\/s\/(sale|waste|count)$/.test(location.hash)) return; }
  catch (e) { if (e.expired) return staffExpired(); if (!store.get('mk-staff-items', []).length) { $('#main').innerHTML = `<div class="err">${esc(e.message)}</div>`; return; } }
  refreshStaffStock();
  if (canHear() && staffPush.token !== S.staff.token) { staffPush.token = S.staff.token; staffPush.sync().then(redrawStaff); }
  const drawGrid = () => {
    const types = ['out', 'waste', ...(roleIn || canAdd() ? ['in'] : []), ...(roleIn && mine().length > 1 ? ['shift'] : [])];
    if (!types.includes(sType)) sType = 'out';
    $('.topbar .title span').textContent = [S.staff.name, roleIn ? 'أمين مخزن' : 'موظف', mine().length === 1 && storeName(mine()[0], MKS.staffInfo().stores)].filter(Boolean).join(' · ');
    // أكثر من مخزن بيه مواد: يختار المخزن أول
    const depots = [...new Set(S.sItems.map(i => i.store || 1))].sort(), names = MKS.staffInfo()?.stores;
    if (depots.length < 2 || !depots.includes(sStore)) sStore = 0;
    const cats = [...new Set(S.sItems.filter(i => !sStore || inStore(i, sStore)).map(i => i.category))];
    if (!cats.includes(sCat)) sCat = '';
    const q = sQ.trim();
    const list = S.sItems.filter(i => (!sStore || inStore(i, sStore)) && (!sCat || i.category === sCat) && (!q || i.name.includes(q)));
    const info = MKS.staffInfo(), ask = sType === 'out' && RQ.asks(), box = ask ? RQ.basket() : {};
    const hide = 'mk-push-no-' + S.staff.sid, bell = canHear() && !G.staffTip() && ['off', 'install'].includes(staffPush.state()) && !store.get(hide, false), left = lastMove ? lastMove.at + 6e5 - Date.now() : 0;
    const top = [info?.can ? `<a class="btn dark block" href="#/s/sale">${I.sale} تسجيل البيع</a>` : '', CN.button()].filter(Boolean);
    $('#main').innerHTML = `<div class="stack">
      ${G.staffTip()}
      ${left > 0 ? `<div class="note ok banner" id="ub"><span>آخر شي سجلته:<br><b>${esc(lastMove.text)}</b></span><button type="button" class="btn ghost sm">الغيه</button></div>` : ''}
      ${bell ? `<div id="sp">${staffPush.banner().replace('margin-bottom:12px', '')}<button type="button" class="link" id="sp-no">مو هسه</button></div>` : ''}
      ${top.length > 1 ? `<div class="row2">${top.join('')}</div>` : top.join('')}
      ${info ? '<a class="btn ghost block" href="#/s/prep">تحضير المطبخ</a>' : ''}
      <button class="btn block scan-big" id="sscan">📷 مسح QR</button>
      <div class="seg">${types.map(t => `<button class="${t} ${sType === t ? 'on' : ''}" data-t="${t}">${t === 'out' && RQ.asks() ? 'طلب' : typeName(t)}</button>`).join('')}</div>
      ${ask ? RQ.mine() : ''}
      ${sType === 'waste' && info?.dishes.length && info.spoil !== false ? '<a class="note banner" href="#/s/waste" style="text-decoration:none"><span>أكلة جاهزة خربت؟</span><b>سجّل الأكلة</b></a>' : ''}
      ${sType === 'in' && canAdd() ? `<button type="button" class="btn ghost block" id="s-new">${I.plus} مادة جديدة ما موجودة بالقائمة</button>` : ''}
      <div class="search">${I.search}<input class="input" id="q" placeholder="دوّر على مادة…" value="${esc(sQ)}" autocomplete="off"></div>
      ${depots.length > 1 ? `<div class="seg depots">${[0, ...depots].map(n => `<button type="button" class="${sStore === n ? 'on' : ''}" data-st="${n}">${n ? esc(storeName(n, names)) : 'الكل'}</button>`).join('')}</div>` : ''}
      ${cats.length > 1 ? `<div class="chips"><button class="chip ${!sCat ? 'on' : ''}" data-c="">الكل</button>${cats.map(c => `<button class="chip ${sCat === c ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
      <div class="tiles">${list.map(i => { const st = +i.stock <= 0 ? 'zero' : (+i.min_qty > 0 && +i.stock <= +i.min_qty ? 'low' : ''); return `<button class="tile ${st} ${box[i.id] ? 'picked' : ''}" data-i="${i.id}">${PH.tag(i)}<b>${esc(sStore ? i.name : i.label)}</b><span><span class="num">${fmt(i.stock)}</span> ${esc(i.unit)}</span>${box[i.id] ? `<span class="pill">تطلب <span class="num">${fmt(box[i.id])}</span></span>` : ''}</button>`; }).join('') || '<div class="empty">ماكو مواد</div>'}</div>
      ${ask ? RQ.bar() : ''}
    </div>`;
    RQ.bind();
    if (left > 0) { const u = $('#ub'); $('button', u).onclick = () => undo(lastMove.id, lastMove.text); setTimeout(() => u.remove(), left); }
    if (bell) { staffPush.bind($('#sp')); $('#sp-no').onclick = () => { store.set(hide, true); $('#sp').remove(); }; }
    $$('[data-t]').forEach(b => b.onclick = () => { sType = b.dataset.t; drawGrid(); });
    $$('[data-c]').forEach(b => b.onclick = () => { sCat = b.dataset.c; drawGrid(); });
    $$('[data-st]').forEach(b => b.onclick = () => { sStore = +b.dataset.st; sCat = ''; drawGrid(); });
    const qi = $('#q'); qi.oninput = () => { sQ = qi.value; const p = qi.selectionStart; drawGrid(); const n = $('#q'); n.focus(); n.setSelectionRange(p, p); };
    $$('[data-i]').forEach(b => b.onclick = () => qtySheet(S.sItems.find(i => i.id === b.dataset.i)));
    $('#s-new') && ($('#s-new').onclick = () => newItemSheet({ name: list.length ? '' : q }));
    $('#sscan').onclick = async () => { const c = await scanBarcode(); if (c) staffCode(c); };
    G.bindStaffTip();
  };
  const staffCode = c => {
    const it = findByCode(S.sItems, c);
    if (it) qtySheet(it, '1');
    else if (canAdd() && /^[\w.-]{4,40}$/.test(c)) newItemSheet({ barcode: c });
    else { toast('هذا الكود مو لمادة من هذا المخزن. بلّغ المدير', 'danger'); if (navigator.vibrate) navigator.vibrate([100, 60, 100]); }
  };
  wedgeFn = c => { if (S.mode === 'staff' && !$('.backdrop')) staffCode(c); };
  drawGrid();
  PH.load();
  staffHome.redraw = drawGrid;
  if (sub === 'item' && args[1]) {
    const it = S.sItems.find(i => i.id === args[1]);
    history.replaceState(null, '', '#/s');
    if (it) qtySheet(it, '1'); else toast('المادة غير موجودة', 'danger');
  }
}
const typeName = t => t === 'shift' ? 'نقل' : TYPE[t === 'new' ? 'in' : t].t;
// المندوب يجيب مواد هواي: اللي انكتب عنه يبقى نص ساعة للمواد الباقية
const noteField = (style = '') => `<label class="f"${style}>اسم المندوب أو رقم الفاتورة <small>(اختياري)</small><input class="input" id="qn" maxlength="100" value="${esc(inNote && Date.now() - inNote.at < 18e5 ? inNote.text : '')}"></label>`;
function readNote(el) { const f = $('#qn', el), text = f?.value.trim() || ''; if (f) inNote = { text, at: Date.now() }; return text || null; }
// يسجل الحركة ويگول للموظف شصار. إذا انرفضت يرجع الزر مثل ما چان
async function recordMove(m, btn) {
  const label = btn.textContent; btn.disabled = true; btn.textContent = 'لحظة…';
  try {
    const r = await sendOrQueue(m);
    closeSheet();
    if (r !== 'asked') lastMove = { id: m.client_id, text: mText(m), at: Date.now() };
    if (r === 'sent') { toast(`انسجل ✓ ${mText(m)}`, 'ok'); if (navigator.vibrate) navigator.vibrate(60); }
    else if (r === 'asked') toast('المدير خلى سحبك بموافقته. وصله طلبك، انتظر جوابه', '');
    else toast(r === 'busy' ? 'السيرفر مشغول — انحفظت وراح تنرسل تلقائياً' : 'ماكو إنترنت — انحفظت وراح تنرسل أول ما يرجع النت', '');
    staffHome.redraw && staffHome.redraw();
  } catch (e) {
    if (e.expired) { closeSheet(); return staffExpired(); }
    btn.disabled = false; btn.textContent = label; toast(e.message, 'danger');
  }
}
// مادة ما موجودة بالقائمة، ويه الكمية اللي وصلت. رقمها هو رقم الحركة، فيگدر يسحب منها حتى قبل ما توصل للسيرفر
function newItemSheet(init = {}) {
  const x = MKS.staffInfo(), mine = x.my_stores, here = mine.includes(sStore) ? sStore : mine[0];
  const cats = [...new Set(S.sItems.map(i => i.category))], opts = list => list.map(v => `<option value="${esc(MKI18N.val(v))}">`).join('');
  sheet(`<h3>مادة جديدة</h3>
    ${init.barcode ? '<p class="muted small" style="margin-top:-6px">هذا الكود مو مسجل. اكتب اسم المادة، والمرة الجاية من تمسحه تطلعلك.</p>' : ''}
    <form class="stack" id="nf" novalidate>
      <label class="f">اسم المادة<input class="input" id="n-name" maxlength="60" autocomplete="off" value="${esc(init.name || '')}"></label>
      <div id="n-old"></div>
      <div class="row2"><label class="f">الكمية اللي وصلت<input class="input" id="n-qty" type="number" inputmode="decimal" min="0" step="any" placeholder="0"></label>
        <label class="f">الوحدة<input class="input" id="n-unit" list="n-units" maxlength="15" value="${esc(MKI18N.val('كيلو'))}"><datalist id="n-units">${opts(UNITS)}</datalist></label></div>
      ${mine.length > 1 ? `<label class="f">المخزن<select class="input" id="n-store">${mine.map(n => `<option value="${n}" ${n === here ? 'selected' : ''}>${esc(storeName(n, x.stores))}</option>`).join('')}</select></label>` : ''}
      ${noteField()}
      <div class="list"><details class="fold extra"><summary><b>خيارات أكثر</b></summary><div class="stack">
        <label class="f">القسم<input class="input" id="n-cat" list="n-cats" maxlength="30"><datalist id="n-cats">${opts(cats)}</datalist></label>
        <label class="f">تاريخ انتهاء الصلاحية<input class="input" id="n-exp" type="date"></label></div></details></div>
      <div id="n-err"></div>
      <button class="btn block" id="n-go">ضيفها واستلم الكمية</button>
      <p class="small muted center" style="margin:0">السعر يكتبه المدير. يوصله تنبيه بيها.</p>
    </form>`, el => {
    const name = () => $('#n-name', el).value.trim().replace(/\s+/g, ' '), at = () => +($('#n-store', el)?.value || here);
    const old = () => S.sItems.find(i => (i.store || 1) === at() && nameKey(i) === name().toLowerCase());
    const look = () => {
      const it = old();
      $('#n-old', el).innerHTML = it ? `<div class="note banner"><span>موجودة بالقائمة. الموجود: <b class="num">${fmt(it.stock)}</b> ${esc(it.unit)}</span><button type="button" class="btn sm" id="n-use">استلم عليها</button></div>` : '';
      $('#n-use', el) && ($('#n-use', el).onclick = () => { sType = 'in'; closeSheet(); staffHome.redraw?.(); qtySheet(it, $('#n-qty', el).value); });
    };
    $('#n-name', el).oninput = look; $('#n-store', el) && ($('#n-store', el).onchange = look); look();
    if (!init.name) $('#n-name', el).focus();
    $('#nf', el).onsubmit = e => {
      e.preventDefault();
      const err = t => { $('#n-err', el).innerHTML = `<div class="err">${esc(t)}</div>`; };
      const qty = +$('#n-qty', el).value, unit = MKI18N.un($('#n-unit', el).value.trim()), it = old();
      if (!name()) return err('اكتب اسم المادة');
      if (!(qty > 0)) return err('اكتب الكمية اللي وصلت');
      if (!unit) return err('اكتب الوحدة');
      if (it && it.unit !== unit) return err(`${it.name} موجودة بالقائمة ووحدتها ${it.unit}. اضغط "استلم عليها"`);
      const id = uuid(), m = { client_id: id, item_id: it ? it.id : id, type: it ? 'in' : 'new', qty, reason: 'فاتورة مورد', note: readNote(el), expiry_date: $('#n-exp', el).value || null, at: Date.now(), name: it ? it.name : name(), unit, sid: S.staff.sid, who: S.staff.name };
      if (!it) Object.assign(m, { store: at(), category: MKI18N.un($('#n-cat', el).value.trim()), barcode: init.barcode || null });
      sType = 'in'; sQ = ''; recordMove(m, $('#n-go', el));
    };
  });
}
function qtySheet(it, init) {
  const names = MKS.staffInfo()?.stores, targets = sType === 'shift' ? MKS.staffInfo().my_stores.filter(n => n !== (it.store || 1)) : [];
  let to = targets.length === 1 ? targets[0] : 0;
  const type = sType, ask = type === 'out' && RQ.asks(), had = ask ? RQ.basket()[it.id] : 0;
  let v = had ? String(had) : init || '', reason = '';
  sheet(`${PH.has(it) ? `<div class="center">${PH.tag(it, 'lg')}</div>` : ''}<h3>${ask ? 'طلب' : typeName(type)}: ${esc(it.name)}</h3>
    <p class="muted small center" style="margin:-8px 0 0">${type === 'shift' ? `الموجود ب${esc(storeName(it.store, names))}: ` : 'الموجود: '}<span class="num">${fmt(it.stock)}</span> ${esc(it.unit)}</p>
    <div class="qty-display"><b class="num" id="qv">0</b><span>${esc(it.unit)}</span></div>
    <div class="chips" style="justify-content:center;margin-bottom:10px">${[0.5, 1, 2, 5, 10].map(n => `<button class="chip" data-add="${n}">${n}</button>`).join('')}</div>
    <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="${n}">${n}</button>`).join('')}<button data-k=".">.</button><button data-k="0">0</button><button data-k="del" aria-label="مسح">⌫</button></div>
    ${type === 'in' ? '<label class="f" style="margin-top:12px">تاريخ انتهاء الصلاحية <small>(اختياري)</small><input class="input" id="qx" type="date"></label>' + noteField(' style="margin-top:12px"') : ''}
    ${type === 'shift' ? `<div style="margin:14px 0 6px;font-weight:600;font-size:14px">تنقلها إلى</div>
    <div class="seg depots">${targets.map(n => `<button type="button" class="${n === to ? 'on' : ''}" data-to="${n}">${esc(storeName(n, names))}</button>`).join('')}</div>` : ask ? '' : `<div style="margin:14px 0 6px;font-weight:600;font-size:14px">السبب</div>
    <div class="chips">${REASONS[type].map(r => `<button class="chip" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>`}
    <button class="btn block" id="go" style="margin-top:16px;min-height:56px;font-size:18px">${ask ? (had ? 'عدّل الطلب' : 'ضيفها للطلب') : 'تأكيد ' + typeName(type)}</button>
    ${had ? '<button class="btn ghost block" id="q-rm" style="margin-top:10px">شيلها من الطلب</button>' : ''}`, el => {
    const show = () => { $('#qv', el).textContent = v || '0'; };
    show();
    $$('[data-k]', el).forEach(b => b.onclick = () => {
      const k = b.dataset.k;
      if (k === 'del') v = v.slice(0, -1);
      else if (k === '.') { if (!v.includes('.')) v = (v || '0') + '.'; }
      else if (v.length < 7) v = (v === '0' ? '' : v) + k;
      show();
    });
    $$('[data-add]', el).forEach(b => b.onclick = () => { v = String(Math.round((+v || 0) * 1000 + +b.dataset.add * 1000) / 1000); show(); });
    $$('[data-r]', el).forEach(b => b.onclick = () => { const on = !b.classList.contains('on'); $$('[data-r]', el).forEach(x => x.classList.remove('on')); if (on) b.classList.add('on'); reason = on ? b.dataset.r : ''; });
    $$('[data-to]', el).forEach(b => b.onclick = () => { to = +b.dataset.to; $$('[data-to]', el).forEach(x => x.classList.toggle('on', x === b)); });
    $('#q-rm', el) && ($('#q-rm', el).onclick = () => { RQ.put(it.id, 0); closeSheet(); staffHome.redraw?.(); });
    $('#go', el).onclick = async () => {
      const qty = +v;
      if (!(qty > 0)) { toast('اكتب الكمية', 'danger'); return; }
      if (type === 'shift' && !to) { toast('اختار المخزن اللي تنقل إله', 'danger'); return; }
      if (ask) { RQ.put(it.id, qty); closeSheet(); return staffHome.redraw?.(); }
      const m = { client_id: uuid(), item_id: it.id, type, qty, reason, note: readNote(el), expiry_date: $('#qx', el)?.value || null, at: Date.now(), name: it.name, unit: it.unit, sid: S.staff.sid, who: S.staff.name, ...(to ? { to, where: storeName(to, names) } : {}) };
      recordMove(m, $('#go', el));
    };
  });
}
const mText = m => m.type === 'count' ? m.name : m.type === 'new' ? `استلام ${fmt(m.qty)} ${m.unit} ${m.name} (مادة جديدة)` : m.type === 'sale' ? `${m.waste ? 'أكل خربان' : 'بيع'} ${m.name}` : m.type === 'ask' ? MKI18N.tr(`طلب ${m.name}`, true) : `${typeName(m.type)} ${fmt(m.qty)} ${m.unit} ${m.name}${m.type === 'shift' ? ' إلى ' + m.where : ''}`;
const lateNote = (m, late) => late ? [m.note, 'انسجلت بدون إنترنت ' + dateStr(m.at)].filter(Boolean).join(' · ') : m.note;
const sendMove = (token, m, late) => m.type === 'new' ? API.staffAddItem(token, { ...m, note: lateNote(m, late) }) : m.type === 'shift' ? API.staffStoreMove(token, m, lateNote(m, late)) : m.type === 'sale' ? API.staffSale(token, m, late) : m.type === 'ask' ? API.staffRequest(token, m) : m.type === 'count' ? API.staffCount(token, m) : API.staffMove(token, { ...m, note: lateNote(m, late) });
// ترسل الحركة أو تحفظها إذا ماكو نت. ترجع sent أو asked (صارت طلب موافقة) أو busy أو offline، وترمي الخطأ إذا السيرفر رفضها
async function sendOrQueue(m) {
  let r = 'sent';
  // الرصيد المحفوظ هو رصيد السيرفر، والحركات المنتظرة تنضاف عليه بالعرض فقط
  try {
    const x = await sendMove(S.staff.token, m);
    if (x?.request) { r = 'asked'; RQ.refresh().then(() => staffHome.redraw?.()).catch(() => {}); } else { landed(m, x); if (m.type === 'shift' || m.type === 'new') resync(); }
  }
  catch (e) {
    if (e.expired || !(e.network || e.server || !navigator.onLine)) throw e;
    m.maybe = navigator.onLine; S.queue.push(m); store.set('mk-queue', S.queue); queueBar(); r = e.server ? 'busy' : 'offline';
  }
  refreshStaffStock();
  return r;
}
// الموظف يلغي شي سجله: المحفوظ بالموبايل ينشال، والواصل يرجعه السيرفر (staff_undo). id: رقم السيرفر أو client_id
// maybe: النت انقطع وقت الإرسال، فممكن السيرفر سجلها وما وصلنا جوابه. ترجع true إذا انلغى
async function undo(id, what, { more, then, no } = {}) {
  const held = () => S.queue.find(m => m.client_id === id), tied = (x, m) => x === m || m.type === 'new' && x.item_id === id, keep = q => { S.queue = q; store.set('mk-queue', q); queueBar(); };
  if (!await confirmBox(`تلغي ${what}؟`, 'إي، الغيه', true, held() ? 'بعده محفوظ بموبايلك وما وصل للسيرفر.' : more || 'الكمية ترجع للمخزن، والمدير يوصله خبر.', 'لا')) { no?.(); return false; }
  let ok = false;
  try {
    await flushing;
    if (!S.staff) return false;
    const m = held();
    const gone = m ? S.queue.filter(x => tied(x, m)) : []; // المادة الجديدة تروح وياها حركاتها المنتظرة
    if (m) keep(S.queue.filter(x => !tied(x, m)));
    if (!m || m.maybe) {
      try { await API.staffUndo(S.staff.token, id); }
      catch (e) {
        if (m && (e.network || e.server)) keep([...S.queue, ...gone]);
        if (!(m && /ما لگينا/.test(e.message))) throw e;
      }
    }
    ok = true; if (lastMove?.id === id) lastMove = null;
    toast('انلغى ✓', 'ok');
  } catch (e) {
    if (e.expired) { staffExpired(); return false; }
    toast(e.network ? 'ماكو إنترنت. الغيه من يرجع النت' : e.message, 'danger');
  }
  await Promise.all([syncStaffItems(), RQ.refresh()]).catch(() => {});
  if (!S.staff) return ok;
  refreshStaffStock(); redrawStaff(); then?.();
  return ok;
}
async function staffRecent() {
  sheet(`<h3>آخر حركاتي</h3>${canHear() ? `<div id="rp">${staffPush.banner(true)}</div>` : ''}<div id="fl"></div><div id="rl"><div class="empty">لحظة…</div></div>`);
  $('#rp') && staffPush.bind($('#rp'));
  const mineF = S.failed.filter(isMine);
  if (mineF.length) {
    $('#fl').innerHTML = `<div class="note bad" style="margin-bottom:10px"><b>حركات ما انقبلت.</b> صححها وسجلها من جديد أو بلّغ المدير.</div><div class="list" style="margin-bottom:14px">${mineF.map(m => `<div class="row" style="cursor:default"><div class="main"><b>${esc(mText(m))}</b><span>${dateStr(m.at)} · ${esc(m.error)}</span></div><button class="btn ghost sm" data-retry="${m.client_id}">أعد</button><button class="btn ghost sm" data-drop="${m.client_id}" aria-label="حذف">✕</button></div>`).join('')}</div>`;
    const take = id => { const m = S.failed.find(f => f.client_id === id); S.failed = S.failed.filter(f => f !== m); store.set('mk-failed', S.failed); return m; };
    $$('[data-retry]').forEach(b => b.onclick = async () => { const { error, ...m } = take(b.dataset.retry); S.queue.push(m); store.set('mk-queue', S.queue); closeSheet(); await flushQueue(); refreshStaffStock(); staffHome.redraw && staffHome.redraw(); });
    $$('[data-drop]').forEach(b => b.onclick = async () => { if (await confirmBox('تحذف هاي الحركة؟ ما راح تنسجل بالمخزن.', 'حذف', true)) { take(b.dataset.drop); queueBar(); } });
  }
  try {
    // بدون نت: على الأقل يشوف المنتظرة ويگدر يلغيها
    const list = await API.staffRecent(S.staff.token).catch(e => { if (e.expired || !myQueue().length) throw e; return []; });
    const own = m => ['sale', 'ask', 'count'].includes(m.type), wait = myQueue(), sales = wait.filter(own), un = id => `<button type="button" class="btn ghost sm" data-un="${id}">الغيه</button>`;
    const q = wait.filter(m => !own(m)).map(m => ({ item_name: m.name, unit: m.unit, type: m.type === 'new' ? 'in' : m.type, qty: ['in', 'new'].includes(m.type) ? m.qty : -m.qty, reason: (m.type === 'shift' ? `نقل إلى ${m.where} · ` : m.reason ? m.reason + ' · ' : '') + 'بانتظار الإنترنت', created_at: m.at, undo: true, id: m.client_id }));
    const rows = [...q, ...list];
    $('#rl') && ($('#rl').innerHTML = `<div class="list">${sales.map(m => `<div class="row" style="cursor:default"><div class="main"><b>${esc(mText(m))}</b><span>${dateStr(m.at)} · بانتظار الإنترنت</span></div>${un(m.client_id)}</div>`).join('')}${rows.length || sales.length ? rows.map(m => moveRow({ ...m, items: { name: m.item_name, unit: m.unit }, actor_name: '' }, false, m.undo ? un(m.id) : '')).join('') : '<div class="empty">ماكو حركات بعد</div>'}</div>${list.length ? '<p class="small muted" style="margin:10px 0 0">إذا سجلت غلط، تگدر تلغيه خلال 10 دقايق. وبعدها بلّغ المدير.</p>' : ''}`);
    $$('#rl [data-un]').forEach(b => b.onclick = () => { const m = rows.find(x => x.id === b.dataset.un) || sales.find(x => x.client_id === b.dataset.un); undo(b.dataset.un, m.item_name ? `${moveName(m)} ${fmt(Math.abs(m.qty))} ${m.unit} ${m.item_name}` : mText(m), { then: staffRecent, no: staffRecent }); });
  } catch (e) { $('#rl') && ($('#rl').innerHTML = `<div class="err">${esc(e.message)}</div>`); }
}
// كل حركة محفوظة تنرسل بجلسة الموظف اللي سجّلها فقط
const isMine = m => !!S.staff && (m.sid && S.staff.sid ? m.sid === S.staff.sid : !m.who || m.who === S.staff.name);
const myQueue = () => S.queue.filter(isMine);
function queueBar() {
  const el = $('#qbar'); if (!el) return;
  const mine = myQueue().length, others = [...new Set(S.queue.filter(m => !isMine(m)).map(m => m.who))], bad = S.failed.filter(isMine).length;
  const bar = t => `<div class="offline-bar">${t}</div>`;
  el.innerHTML = (bad ? bar(`⚠️ ${bad} حركة ما انقبلت — افتح "حركاتي" فوگ`) : '')
    + (mine ? bar(`⏳ ${mine} حركة بانتظار الإنترنت — راح تنرسل تلقائياً`) : !navigator.onLine ? bar('ماكو إنترنت — تگدر تكمل والحركات تنحفظ') : '')
    + (others.length ? bar(`حركات محفوظة لـ ${esc(others.join('، '))} — تنرسل لما يدخل بحسابه`) : '');
}
function refreshStaffStock() {
  S.sItems = labels(S.queue.reduce(moved, store.get('mk-staff-items', [])), MKS.staffInfo()?.stores);
}
// الأرصدة بعد الحركة. النقل ينقص من مخزن ويزيد نفس المادة بالمخزن الثاني
function moved(list, m) {
  if (m.type === 'new') return list.some(i => i.id === m.client_id) ? list : [...list, { id: m.client_id, name: m.name, category: m.category || 'عام', unit: m.unit, stock: +m.qty, min_qty: 0, barcode: m.barcode, store: m.store }];
  const it = list.find(i => i.id === m.item_id); if (!it) return list;
  const add = (i, n) => ({ ...i, stock: Math.round((+i.stock + n) * 1e6) / 1e6 });
  return list.map(i => i === it ? add(i, m.type === 'in' ? m.qty : -m.qty) : m.type === 'shift' && (i.store || 1) === m.to && nameKey(i) === nameKey(it) && i.unit === it.unit ? add(i, m.qty) : i);
}
// حركة وصلت للسيرفر: نعدل الرصيد المحفوظ مثله
let stockRev = 0;
function bumpStock(m) {
  stockRev++;
  store.set('mk-staff-items', moved(store.get('mk-staff-items', []), m));
}
// المادة الجديدة إذا السيرفر لگاها موجودة من قبل: الحركات المنتظرة تتحول على رقمها الصحيح
function landed(m, x) {
  if (m.type !== 'new' || !x?.item_id || x.item_id === m.client_id) return bumpStock(m);
  S.queue.forEach(q => [q, ...(q.lines || [])].forEach(l => { if (l !== m && l.item_id === m.client_id) l.item_id = x.item_id; }));
  store.set('mk-queue', S.queue); bumpStock({ ...m, type: 'in', item_id: x.item_id });
}
// الأرصدة من السيرفر: بعد البيع لأن الموبايل ما يعرف مكوناته، وبعد النقل لأن المادة ممكن انضافت جديدة للمخزن الثاني
const resync = () => setTimeout(() => S.staff && syncStaffItems().then(() => { refreshStaffStock(); redrawStaff(); }).catch(() => {}));
// نرسل المحفوظ أول وبعدها نجيب الأرصدة. إذا وصلت حركة بنص الطلب، الجواب قديم ونعيده
async function syncStaffItems() {
  for (let n = 1; ; n++) {
    await flushQueue();
    if (!S.staff) return;
    const rev = stockRev, fresh = await API.staffItems(S.staff.token);
    if (rev === stockRev || n === 3) { store.set('mk-staff-items', fresh); return; }
  }
}
let flushing = null;
const flushQueue = () => flushing || (flushing = sendQueue().finally(() => { flushing = null; queueBar(); }));
async function sendQueue() {
  if (!S.staff || !navigator.onLine || !myQueue().length) return;
  const token = S.staff.token; let done = 0, bad = 0, sold = false, asked = false;
  for (const m of myQueue()) {
    const late = Date.now() - m.at > 120000;
    try {
      const x = await sendMove(token, m, late);
      done++; if (x?.request || m.type === 'ask' || m.type === 'count') asked = true; else landed(m, x);
      sold ||= ['sale', 'shift', 'new'].includes(m.type);
    } catch (e) {
      if (e.network || e.server) { m.maybe = true; store.set('mk-queue', S.queue); } // تبقى بالانتظار ونحاول بعدين
      if (e.network) break;
      if (e.server) continue;
      if (e.expired) { staffExpired(); break; }
      bad++; S.failed.push({ ...m, error: e.message }); store.set('mk-failed', S.failed);
      toast(`ما انقبلت حركة ${m.name}: ${e.message}`, 'danger');
    }
    S.queue = S.queue.filter(x => x.client_id !== m.client_id); store.set('mk-queue', S.queue);
  }
  if (done && !myQueue().length) toast('انرسلت كل الحركات المحفوظة ✓', 'ok');
  if (asked) RQ.refresh().then(RQ.redraw).catch(() => {});
  if (sold) resync();
  // الحركة المرفوضة ترجع كميتها للشاشة
  if (bad && S.staff) { refreshStaffStock(); redrawStaff(); }
}
window.addEventListener('online', () => { queueBar(); flushQueue(); });
window.addEventListener('offline', queueBar);
setInterval(flushQueue, 30000);

/* ================= الموردين والفواتير والطلب والصلاحيات (purchases.js) ================= */
window.MKPurchases({ on, $, $$, S, API, routes, I, esc, fmt, money, uuid, store, rid, go, shell, sheet, closeSheet, confirmBox, busy, toast, copy, failBox, canWrite, itemCost, loadItems, loadSups, itemForm,
  isoDay, dayText, daysTo, dateStr, batchRow, bindBatchRows, scanBarcode, findByCode, saveFile, fileName, printDoc, docTable, stockState, isLow, priceDiff });

/* ================= الوصفات وكلفة الأكل (recipes.js) ================= */
window.MKRecipes({ on, $, $$, S, API, routes, I, esc, fmt, money, uuid, store, rid, go, shell, sheet, closeSheet, confirmBox, busy, toast, failBox, canWrite, itemCost, loadItems, itemForm, saveFile, fileName, UNITS });
const MKP = window.MKPrep({ esc, fmt, sheet, closeSheet, toast, uuid });

/* ================= المبيعات (sales.js) ================= */
const MKS = window.MKSales({ $, $$, S, API, routes, I, esc, fmt, money, uuid, store, rid, go, shell, sheet, closeSheet, confirmBox, busy, toast, failBox, canWrite, itemCost, loadItems, saveFile, fileName,
  isoDay, dayText, dateStr, timeStr, rangeBar, bindRange, rangeOf });

/* ================= طلبات المطبخ (requests.js) ================= */
const RQ = window.MKRequests({ on, $, $$, S, API, routes, esc, fmt, uuid, store, rid, go, shell, sheet, closeSheet, busy, toast, beep, failBox, canWrite, loadItems, dateStr, ago: UI.ago,
  MKS, send: sendOrQueue, waiting: () => myQueue().filter(m => m.type === 'ask'),
  sync: () => syncStaffItems().then(refreshStaffStock), redraw: redrawStaff, undo });

/* ================= الجرد وكشف النقص (count.js) ================= */
const CN = window.MKCounts({ on, $, $$, S, API, routes, I, esc, fmt, money, uuid, store, rid, go, shell, sheet, closeSheet, confirmBox, busy, toast, failBox, canWrite, itemCost, loadItems, saveFile, fileName, isoDay, dayText, dateStr, ago: UI.ago, storeName, inStore, nItems, STORES,
  MKS, RQ, send: sendOrQueue, waiting: () => myQueue().filter(m => m.type === 'count'), sync: () => syncStaffItems().then(refreshStaffStock), undo, scanBarcode, findByCode });

/* ================= المصاريف والربح الصافي (profit.js) ================= */
window.MKProfit({ $, $$, S, API, routes, I, esc, money, uuid, rid, shell, sheet, closeSheet, confirmBox, busy, toast, failBox, canWrite, saveFile, fileName, isoDay, dayText });

/* ================= الفروع (branches.js) وصور المواد (photos.js) والدفع (pay.js) والشرح (guide.js) وحذف الحساب (account.js) ================= */
window.MKBranches({ featureOn, switchRest, STORES, storeName, inStore, nameKey, $, $$, S, API, routes, I, esc, fmt, money, uuid, store, rid, go, shell, confirmBox, busy, toast, failBox, canWrite, itemCost, loadItems, dateStr, isoDay, dayText, saveFile, fileName });
const PH = window.MKPhotos({ $, $$, S, API, esc, rid, sheet, closeSheet, confirmBox, busy, toast });
window.MKPay({ $, $$, S, API, routes, I, esc, money, store, rid, shell, confirmBox, busy, toast, failBox, copy, saveFile, qrSvg, qrPng, WHATSAPP, dayText, isoDay, dateStr, daysLeft, daysText });
const G = window.MKGuide({ on, pageOff, RQ, $, $$, S, API, routes, I, esc, fmt, uuid, store, rid, go, shell, sheet, closeSheet, busy, toast, failBox, canWrite, loadItems, push, waLink, WHATSAPP, SUMMARY_HOURS });
const AC = window.MKAccount({ $, S, API, routes, esc, shell, confirmBox, busy, toast, failBox, dayText, isoDay });

/* ================= صفحة التعريف والدعوات (landing.js) ================= */
const LP = window.MKLanding({ $, API, I, esc, money, store, waLink, WHATSAPP, daysText });

/* ================= التشغيل ================= */
// أول فتحة بدون نت: ماكو شي محفوظ نعرضه، بس المستخدم يبقى داخل
function offline(e) {
  $('#app').innerHTML = `<div class="auth"><div class="brandline"><div class="logo-mark">م</div><b>مخزني</b></div><h1>ما كدرنا نفتح مطعمك</h1><p class="lead">${esc(e.message)}. دخولك محفوظ، بس نحتاج النت.</p><button class="btn block" id="of-go">جرّب مرة ثانية</button></div>`;
  $('#of-go').onclick = () => location.reload();
}
async function boot() {
  await MKI18N.ready; // الكردي: القاموس يوصل قبل أول رسم
  if ('serviceWorker' in navigator) swReady().catch(() => {});
  const qInv = new URLSearchParams(location.search).get('invite');
  if (qInv) { store.set('mk-invite', qInv.toUpperCase()); history.replaceState(null, '', location.pathname + '#/signup'); }
  const qRef = new URLSearchParams(location.search).get('i');
  if (qRef) { LP.keep(qRef); history.replaceState(null, '', location.pathname + location.hash); }
  const qCode = new URLSearchParams(location.search).get('r');
  if (qCode) { store.set('mk-code', qCode.toUpperCase()); history.replaceState(null, '', location.pathname + '#/staff-login'); }
  if (/^#\/demo$/.test(location.hash)) return startDemo();
  if (S.staff) { S.mode = 'staff'; return render(); }
  let started = false;
  // روابط الإيميل ترجع للموقع ونتيجتها بعد علامة #
  const back = new URLSearchParams(API.landingHash);
  const fromLink = back.has('access_token'), badLink = back.has('error_code') || back.has('error_description');
  S.hold = fromLink || badLink; // مكتبة الدخول تنظف الرابط بنفسها، وهذا ما لازم يشغّل الدخول مرتين
  try {
    if (fromLink || badLink) await new Promise(r => setTimeout(r, 400));
    // الجلسة محفوظة بالجهاز: ندخل مباشرة، وتتجدد ويه أول طلب للسيرفر
    if ((!fromLink && API.saved()) || await API.session()) {
      started = true;
      if (fromLink || badLink) history.replaceState(null, '', location.pathname + '#/home');
      await startOwner();
      if (badLink) toast(LINK_EXPIRED, 'danger');
      if (fromLink && back.get('type') === 'recovery') newPassword();
      return;
    }
  } catch (e) { if (started) return offline(e); }
  S.hold = false;
  if (badLink && !started) { S.linkExpired = true; history.replaceState(null, '', location.pathname + '#/login'); }
  // كان داخل والسيرفر رفض جلسته قبل ما يفتح التطبيق
  else if (!started && store.get('mk-rests', null)) { sessionLost(); history.replaceState(null, '', location.pathname + '#/login'); }
  if (!started) render();
}
navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.type === 'open' && e.data.url) location.hash = e.data.url.split('#')[1] || '/alerts'; else if (e.data?.type === 'push') RQ.poll(); });
UI.onExpired = staffExpired;
boot();
})();
