/* مخزني — التطبيق */
(function () {
'use strict';

/* ================= أدوات ================= */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 3 });
const money = n => Math.round(Number(n || 0)).toLocaleString('en-US') + ' د.ع';
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
const WHATSAPP = '+964 774 780 0611';
const BASE = location.origin + location.pathname.replace(/index\.html$/, '');

function ago(ts) {
  const d = (Date.now() - new Date(ts).getTime()) / 1000;
  if (d < 60) return 'هسه';
  if (d < 3600) return 'قبل ' + Math.floor(d / 60) + ' دقيقة';
  if (d < 86400) return 'قبل ' + Math.floor(d / 3600) + ' ساعة';
  return dateStr(ts);
}
function dateStr(ts) {
  const d = new Date(ts);
  return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + timeStr(ts);
}
function timeStr(ts) {
  const d = new Date(ts); let h = d.getHours(); const m = String(d.getMinutes()).padStart(2, '0');
  const p = h < 12 ? 'ص' : 'م'; h = h % 12 || 12; return h + ':' + m + ' ' + p;
}
function startOf(period) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (period === 'week') d.setDate(d.getDate() - 6);
  if (period === 'month') d.setDate(1);
  return d.toISOString();
}
const TYPE = {
  in: { t: 'استلام', verb: 'استلم', cls: 'mv-in', sign: '+' },
  out: { t: 'سحب', verb: 'سحب', cls: 'mv-out', sign: '−' },
  waste: { t: 'تالف', verb: 'سجّل تالف', cls: 'mv-waste', sign: '−' },
  adjust: { t: 'تسوية جرد', verb: 'تسوية', cls: 'mv-adjust', sign: '' },
};
const REASONS = {
  out: ['مطبخ', 'تحضير', 'ضيافة', 'وجبة موظفين', 'فرع ثاني'],
  waste: ['منتهي الصلاحية', 'خربان', 'انسكب / انكسر', 'رجّعه زبون'],
  in: ['فاتورة مورد', 'شراء من السوق', 'تحويل من فرع'],
};
const UNITS = ['كيلو', 'غرام', 'لتر', 'قطعة', 'كارتون', 'علبة', 'كيس', 'باكيت', 'قنينة', 'صندوق', 'طبقة'];
const TEMPLATES = {
  'مطعم': [
    ['لحم غنم', 'لحوم', 'كيلو', 5, 18000, true], ['لحم بقر', 'لحوم', 'كيلو', 5, 15000, true], ['دجاج', 'لحوم', 'كيلو', 10, 5000, true],
    ['رز', 'مواد جافة', 'كيلو', 20, 2000], ['زيت', 'مواد جافة', 'لتر', 10, 2500], ['طحين', 'مواد جافة', 'كيلو', 10, 1000],
    ['طماطة', 'خضار', 'كيلو', 5, 1000], ['بصل', 'خضار', 'كيلو', 5, 750], ['خيار', 'خضار', 'كيلو', 3, 1000],
    ['خبز صمون', 'مخبوزات', 'قطعة', 50, 250], ['ملح', 'بهارات', 'كيلو', 2, 1000], ['غاز', 'تشغيل', 'قنينة', 2, 10000],
  ],
  'كافيه': [
    ['حليب', 'ألبان', 'لتر', 10, 2000, true], ['بن إسبريسو', 'قهوة', 'كيلو', 2, 40000, true], ['شاي', 'مشروبات', 'كيلو', 2, 8000],
    ['سكر', 'مواد جافة', 'كيلو', 10, 1500], ['شراب نكهات', 'مشروبات', 'قنينة', 3, 12000], ['شوكولاتة', 'مشروبات', 'كيلو', 2, 15000],
    ['أكواب ورق صغيرة', 'تغليف', 'كارتون', 2, 25000], ['أكواب ورق كبيرة', 'تغليف', 'كارتون', 2, 30000], ['أغطية أكواب', 'تغليف', 'كارتون', 2, 15000],
    ['ثلج', 'مشروبات', 'كيس', 5, 1000], ['ماء معدني', 'مشروبات', 'كارتون', 3, 4000], ['مناديل', 'تغليف', 'باكيت', 10, 1500],
  ],
};

/* ================= أيقونات ================= */
const svg = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const I = {
  home: svg('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>'),
  box: svg('<path d="M21 8 12 3 3 8v8l9 5 9-5Z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>'),
  log: svg('<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/>'),
  bell: svg('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>'),
  more: svg('<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>'),
  in: svg('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>'),
  out: svg('<path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M5 3h14"/>'),
  count: svg('<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m9 14 2 2 4-4"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>'),
  back: svg('<path d="m9 18 6-6-6-6"/>'),
  team: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>'),
  chart: svg('<path d="M3 3v18h18"/><path d="M7 15v3M12 10v8M17 6v12"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  shield: svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/>'),
  qr: svg('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>'),
  logout: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>'),
  trash: svg('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>'),
  edit: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z"/>'),
  phone: svg('<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>'),
};

/* ================= حالة التطبيق ================= */
const S = {
  mode: null,          // 'owner' | 'staff'
  rests: [], rest: null,
  items: [], itemsAt: 0,
  unread: 0,
  staff: store.get('mk-staff', null), // جلسة الموظف
  sItems: store.get('mk-staff-items', []),
  queue: store.get('mk-queue', []),
};
const rid = () => S.rest?.id;
const canWrite = () => S.rest && S.rest.is_active && new Date(S.rest.subscription_ends_at) > new Date();
const itemCost = it => (it?.cost_currency === 'USD' ? (+it.cost_price) * (+S.rest?.usd_rate || 1500) : +it?.cost_price || 0);

/* ================= عناصر عامة ================= */
function toast(msg, kind = '', title = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.innerHTML = (title ? `<b>${esc(title)}</b>` : '') + esc(msg).replace(/\n/g, '<br>');
  $('#toasts').prepend(el);
  $$('#toasts .toast').slice(3).forEach(t => t.remove());
  setTimeout(() => el.remove(), kind === 'danger' ? 7000 : 3800);
  el.onclick = () => el.remove();
}
function beep(sev) {
  try {
    const ctx = beep.ctx || (beep.ctx = new (window.AudioContext || window.webkitAudioContext)());
    const tones = sev === 'danger' ? [880, 660, 880] : [740, 990];
    tones.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      const t = ctx.currentTime + i * 0.16;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.start(t); o.stop(t + 0.15);
    });
  } catch { /* ignore */ }
  if (navigator.vibrate) navigator.vibrate(sev === 'danger' ? [200, 100, 200] : 120);
}
function sheet(html, onMount) {
  closeSheet();
  const root = $('#sheet-root');
  root.innerHTML = `<div class="backdrop"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div></div>`;
  const bd = $('.backdrop', root);
  bd.addEventListener('click', e => { if (e.target === bd) closeSheet(); });
  const first = $('input:not([type=hidden]),select,textarea', root);
  if (first && !('ontouchstart' in window)) setTimeout(() => first.focus(), 60);
  onMount && onMount($('.sheet', root));
}
function closeSheet() { $('#sheet-root').innerHTML = ''; }
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

function confirmBox(text, yes = 'تأكيد', danger = false) {
  return new Promise(res => {
    sheet(`<h3>${esc(text)}</h3><div class="row2"><button class="btn ghost" data-v="0">إلغاء</button><button class="btn ${danger ? 'danger' : 'dark'}" data-v="1">${esc(yes)}</button></div>`,
      el => $$('button', el).forEach(b => b.onclick = () => { closeSheet(); res(b.dataset.v === '1'); }));
  });
}
async function busy(btn, fn) {
  const t = btn?.innerHTML; if (btn) { btn.disabled = true; btn.innerHTML = 'لحظة…'; }
  try { return await fn(); }
  catch (e) {
    if (e.expired) { staffExpired(); return; }
    toast(e.message || 'صار خطأ', 'danger');
  }
  finally { if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = t; } }
}
function qrSvg(text) {
  const q = window.qrcode(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('انتسخ ✓', 'ok'); }
  catch { prompt('انسخ:', text); }
}

/* ================= الموجّه ================= */
const routes = {};
function go(h) { if (location.hash === h) render(); else location.hash = h; }
window.addEventListener('hashchange', render);
function render() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name, ...args] = h.split('/');
  closeSheet();
  // روابط QR على الرفوف
  if (name === 'q' && args[0]) {
    if (S.staff) return go('#/s/item/' + args[0]);
    if (S.mode === 'owner') return go('#/move/out/' + args[0]);
    store.set('mk-pending-item', args[0]); return go('#/');
  }
  if (name === 'staff-login' && S.mode !== 'staff') return staffLogin(args[0]);
  if (S.mode === 'staff') {
    if (name !== 's') return go('#/s');
    return staffHome(args);
  }
  if (S.mode === 'owner') {
    if (name === 'admin' && S.isAdmin) return routes.admin(...args);
    if (!S.rest) return onboard();
    const fn = routes[name] || routes.home;
    return fn(...args);
  }
  // غير مسجّل: إذا أكو جلسة مدير محفوظة ندخل مباشرة
  if (!render.checked && name !== 'staff-login') {
    render.checked = true;
    return API.session().then(s => s ? startOwner() : render()).catch(() => render());
  }
  if (name === 'login') return ownerAuth('login');
  if (name === 'signup') return ownerAuth('signup');
  if (name === 'staff-login') return staffLogin(args[0]);
  return welcome();
}

/* ================= الترحيب والدخول ================= */
function welcome() {
  $('#app').innerHTML = `<div class="auth">
    <div class="brandline"><div class="logo-mark">م</div><b>مخزني</b></div>
    <div class="welcome-art">
      <h1>كل شي يطلع من مخزنك، يوصلك</h1>
      <div class="notif"><span>🚨</span><div><b>سحب: لحم غنم</b>علي سحب 4 كيلو لحم غنم (مطبخ) — كمية كبيرة</div></div>
      <div class="notif"><span>📉</span><div><b>قرب يخلص: زيت</b>باقي 3 لتر — وقت الطلب من المورد</div></div>
    </div>
    <div class="stack">
      <a class="choice" href="#/login"><div class="ic" style="background:var(--accent);color:var(--accent-ink)">${I.shield}</div><div><b>دخول المدير / صاحب المطعم</b><span>إدارة المخزن والتنبيهات والتقارير</span></div></a>
      <a class="choice" href="#/staff-login"><div class="ic" style="background:var(--brand);color:var(--brand-ink)">${I.user}</div><div><b>دخول موظف</b><span>بكود المطعم والرمز السري</span></div></a>
    </div>
    <p class="muted small center" style="margin-top:22px">جديد؟ <a href="#/signup"><b>سجّل مطعمك مجاناً شهر كامل</b></a></p>
  </div>`;
}

function ownerAuth(mode) {
  const sign = mode === 'signup';
  const inv = store.get('mk-invite', null);
  $('#app').innerHTML = `<div class="auth">
    <a href="#/" class="icon-btn" aria-label="رجوع" style="margin-bottom:18px">${I.back}</a>
    <h1>${inv ? (sign ? 'انضم كمدير' : 'دخول المدير') : sign ? 'سجّل مطعمك' : 'دخول المدير'}</h1>
    <p class="lead">${inv ? 'عندك دعوة تصير مدير بمطعم. ' + (sign ? 'سوّ حساب بإيميلك.' : 'ادخل بحسابك حتى تقبلها.') : sign ? 'شهر تجربة مجاني، بدون أي التزام.' : 'أهلاً بيك من جديد'}</p>
    <form class="stack" id="f" novalidate>
      ${sign && !inv ? `<label class="f">اسم المطعم أو الكافيه<input class="input" id="a-rest" required maxlength="80" autocomplete="organization"></label>` : ''}
      <label class="f">الإيميل<input class="input" id="a-email" type="email" required autocomplete="email" inputmode="email" dir="ltr"></label>
      <label class="f">كلمة السر ${sign ? '<small>(6 أحرف أو أكثر)</small>' : ''}<input class="input" id="a-pass" type="password" required minlength="6" autocomplete="${sign ? 'new-password' : 'current-password'}" dir="ltr"></label>
      <div id="a-err"></div>
      <button class="btn block" id="a-go">${sign ? 'إنشاء الحساب' : 'دخول'}</button>
    </form>
    <p class="muted small center" style="margin-top:18px">
      ${sign ? 'عندك حساب؟ <a href="#/login"><b>سجّل دخول</b></a>' : `ما عندك حساب؟ <a href="#/signup"><b>${inv ? 'سوّ حساب' : 'سجّل مطعمك'}</b></a> · <a href="#" id="forgot">نسيت كلمة السر</a>`}
    </p>
  </div>`;
  const err = m => { $('#a-err').innerHTML = m ? `<div class="err">${esc(m)}</div>` : ''; };
  $('#forgot') && ($('#forgot').onclick = async e => {
    e.preventDefault();
    const email = $('#a-email').value.trim();
    if (!email) return err('اكتب إيميلك أولاً وبعدين اضغط نسيت كلمة السر');
    await busy(null, async () => { await API.resetPassword(email); toast('دزينا رابط تغيير كلمة السر على إيميلك', 'ok'); });
  });
  $('#f').onsubmit = async e => {
    e.preventDefault(); err('');
    const email = $('#a-email').value.trim(), pass = $('#a-pass').value;
    if (!/^\S+@\S+\.\S+$/.test(email)) return err('اكتب إيميل صحيح');
    if (pass.length < 6) return err('كلمة السر لازم 6 أحرف أو أكثر');
    if (sign && !inv) {
      const rn = $('#a-rest').value.trim();
      if (rn.length < 2) return err('اكتب اسم المطعم');
      store.set('mk-pending-rest', { name: rn, owner: 'المدير' });
    }
    const btn = $('#a-go'); btn.disabled = true; btn.textContent = 'لحظة…';
    try {
      if (sign) {
        const r = await API.signUp(email, pass);
        if (r.needsConfirm) { try { await API.signIn(email, pass); r.needsConfirm = false; } catch { /* يبقى يحتاج تأكيد */ } }
        if (r.needsConfirm) {
          $('#app').innerHTML = `<div class="auth"><h1>تأكد من إيميلك 📩</h1><p class="lead">دزينا رابط تأكيد على <b dir="ltr">${esc(email)}</b>. افتحه وبعدين ارجع سجّل دخول.</p><a class="btn block" href="#/login">تسجيل الدخول</a></div>`;
          return;
        }
      } else await API.signIn(email, pass);
      await startOwner();
    } catch (ex) { err(ex.message); btn.disabled = false; btn.textContent = sign ? 'إنشاء الحساب' : 'دخول'; }
  };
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
  S.mode = 'owner';
  S.isAdmin = await API.amIAdmin();
  const inv = store.get('mk-invite', null);
  if (inv) { store.del('mk-invite'); const r = await inviteSheet(inv); if (r) store.set('mk-rid', r); }
  S.rests = await API.myRestaurants();
  const pending = store.get('mk-pending-rest', null);
  if (!S.rests.length && pending && !inv) {
    try { await API.createRestaurant(pending.name, pending.owner); S.rests = await API.myRestaurants(); store.del('mk-pending-rest'); }
    catch (e) { toast(e.message, 'danger'); }
  }
  const saved = store.get('mk-rid', null);
  S.rest = S.rests.find(r => r.id === saved) || S.rests[0] || null;
  if (S.rest) await enterRestaurant();
  const pi = store.get('mk-pending-item', null);
  if (pi && S.rest) { store.del('mk-pending-item'); return go('#/move/out/' + pi); }
  if (!location.hash || /^#\/?(login|signup)?$/.test(location.hash)) go('#/home'); else render();
}
async function enterRestaurant() {
  store.set('mk-rid', S.rest.id);
  S.items = []; S.itemsAt = 0;
  API.listen(S.rest.id, onLiveNotification);
  refreshUnread();
  syncPushSilently();
}
async function refreshUnread() {
  try { S.unread = await API.unreadCount(rid()); } catch { /* ignore */ }
  $$('[data-unread]').forEach(b => { b.textContent = S.unread > 99 ? '99+' : S.unread; b.classList.toggle('hide', !S.unread); });
}
function onLiveNotification(n) {
  S.unread++; refreshUnread();
  toast(n.body, n.severity === 'danger' ? 'danger' : '', n.title);
  beep(n.severity);
  S.itemsAt = 0;
  const h = location.hash;
  if (h.startsWith('#/alerts') || h.startsWith('#/home') || h === '' || h === '#/') render();
}

function onboard() {
  const p = store.get('mk-pending-rest', {});
  $('#app').innerHTML = `<div class="auth">
    <div class="brandline"><div class="logo-mark">م</div><b>مخزني</b></div>
    <h1>خلّي نسوي مطعمك</h1><p class="lead">خطوة وحدة وتبدي.</p>
    <form class="stack" id="f">
      <label class="f">اسم المطعم أو الكافيه<input class="input" id="o-rest" required maxlength="80" value="${esc(p.name || '')}"></label>
      <button class="btn block" id="o-go">ابدأ</button>
      <button class="btn ghost block" type="button" id="o-inv">عندي كود دعوة كمدير</button>
      ${S.isAdmin ? '<a class="btn dark block" href="#/admin">لوحة تحكم المنصة</a>' : ''}
      <button class="btn ghost block" type="button" id="o-out">تسجيل خروج</button>
    </form></div>`;
  $('#o-out').onclick = ownerLogout;
  $('#o-inv').onclick = async () => { const r = await inviteSheet(null); if (r) { S.rests = await API.myRestaurants(); S.rest = S.rests.find(x => x.id === r) || S.rests[0]; await enterRestaurant(); go('#/home'); } };
  $('#f').onsubmit = e => {
    e.preventDefault();
    busy($('#o-go'), async () => {
      const r = await API.createRestaurant($('#o-rest').value.trim(), 'المدير');
      store.del('mk-pending-rest');
      S.rests = await API.myRestaurants(); S.rest = S.rests.find(x => x.id === r.id) || S.rests[0];
      await enterRestaurant(); go('#/items');
    });
  };
}
async function ownerLogout() {
  if (S.rest) { try { const reg = await navigator.serviceWorker?.getRegistration(); const sub = await reg?.pushManager?.getSubscription(); if (sub) await API.removePush(sub.endpoint); } catch { /* ignore */ } }
  API.unlisten(); await API.signOut(); render.checked = true; S.mode = null; S.rest = null; S.rests = []; store.del('mk-rid'); go('#/');
}

/* ================= هيكل شاشات المدير ================= */
function shell(active, body, { title, sub, back } = {}) {
  const nav = [['home', 'الرئيسية', I.home], ['items', 'المواد', I.box], ['log', 'السجل', I.log], ['alerts', 'التنبيهات', I.bell], ['more', 'المزيد', I.more]];
  $('#app').innerHTML = `<div class="shell">
    <header class="topbar">
      ${back ? `<a class="icon-btn" href="${back}" aria-label="رجوع">${I.back}</a>` : `<div class="logo-mark">م</div>`}
      <div class="title"><b>${esc(title || S.rest?.name || 'مخزني')}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>
      <a class="icon-btn" href="#/alerts" aria-label="التنبيهات">${I.bell}<span class="badge ${S.unread ? '' : 'hide'}" data-unread>${S.unread}</span></a>
    </header>
    ${S.rest && !canWrite() ? `<div class="note bad" style="margin-bottom:12px"><b>الاشتراك منتهي</b> — النظام بوضع القراءة فقط. للتجديد تواصل واتساب: <span class="num">${WHATSAPP}</span></div>` : ''}
    <main id="main">${body}</main>
  </div>
  <nav class="nav">${nav.map(([k, t, ic]) => `<a href="#/${k}" class="${k === active ? 'on' : ''}">${ic}<span>${t}</span>${k === 'alerts' ? `<span class="badge ${S.unread ? '' : 'hide'}" data-unread>${S.unread}</span>` : ''}</a>`).join('')}</nav>`;
  window.scrollTo(0, 0);
}
async function loadItems(force) {
  if (!force && S.items.length && Date.now() - S.itemsAt < 15000) return S.items;
  S.items = await API.items(rid()); S.itemsAt = Date.now(); return S.items;
}
function stockState(it) {
  const s = +it.stock;
  if (s < 0) return ['bad', 'بالسالب'];
  if (s === 0) return ['bad', 'خالص'];
  if (+it.min_qty > 0 && s <= +it.min_qty) return ['warn', 'قرب يخلص'];
  return ['ok', 'متوفر'];
}
function loading() { const m = $('#main'); if (m) m.innerHTML = '<div class="empty">لحظة…</div>'; }
function failBox(e) { const m = $('#main'); if (m) m.innerHTML = `<div class="err">${esc(e.message)}</div><button class="btn ghost block" style="margin-top:10px" onclick="location.reload()">إعادة المحاولة</button>`; }

/* ---------- الرئيسية ---------- */
routes.home = async () => {
  shell('home', '<div class="empty">لحظة…</div>');
  try {
    const [items, moves, notifs] = await Promise.all([loadItems(true), API.movements(rid(), { from: startOf('today'), limit: 200 }), API.notifications(rid(), 6)]);
    const active = items.filter(i => !i.archived);
    const value = active.reduce((a, i) => a + Math.max(+i.stock, 0) * itemCost(i), 0);
    const low = active.filter(i => ['bad', 'warn'].includes(stockState(i)[0]));
    const outs = moves.filter(m => m.type === 'out'), wastes = moves.filter(m => m.type === 'waste');
    const outVal = [...outs, ...wastes].reduce((a, m) => a + Math.abs(+m.qty) * itemCost(m.items), 0);
    const days = Math.ceil((new Date(S.rest.subscription_ends_at) - new Date()) / 864e5);
    $('#main').innerHTML = `
      ${pushBanner()}
      ${S.rest.plan === 'trial' && days <= 7 && days > 0 ? `<div class="note warn" style="margin-bottom:12px">باقي <b>${days}</b> يوم على الفترة التجريبية. للاشتراك تواصل واتساب: <span class="num">${WHATSAPP}</span></div>` : ''}
      ${!active.length ? `<div class="card stack"><h2>ابدأ بإضافة مواد مخزنك</h2><p class="muted" style="margin:0">ضيف المواد بإيدك أو اختار قائمة جاهزة وعدّلها.</p><div class="row2"><button class="btn" data-tpl="مطعم">قائمة مطعم جاهزة</button><button class="btn dark" data-tpl="كافيه">قائمة كافيه جاهزة</button></div><a class="btn ghost" href="#/items">أضيفها بإيدي</a></div>` : ''}
      <div class="hero">
        <span class="lbl">قيمة المخزن الحالية تقريباً</span>
        <span class="big num">${money(value)}</span>
        <span class="lbl">${active.length} مادة بالمخزن</span>
      </div>
      <div class="actions">
        <a class="action in" href="#/move/in">${I.in}<span>استلام</span></a>
        <a class="action out" href="#/move/out">${I.out}<span>سحب</span></a>
        <a class="action cnt" href="#/count">${I.count}<span>جرد</span></a>
      </div>
      <div class="grid2" style="margin-top:12px">
        <div class="card stat"><b class="num">${outs.length}</b><span>عملية سحب اليوم</span></div>
        <div class="card stat"><b class="num">${money(outVal)}</b><span>قيمة المصروف اليوم</span></div>
        <div class="card stat ${low.length ? 'warn' : ''}"><b class="num">${low.length}</b><span>مواد قربت تخلص</span></div>
        <div class="card stat ${wastes.length ? 'bad' : ''}"><b class="num">${wastes.length}</b><span>تالف اليوم</span></div>
      </div>
      ${low.length ? `<div class="section-h"><h2>تحتاج طلب من المورد</h2><a href="#/items">الكل</a></div>
      <div class="list">${low.slice(0, 6).map(itemRow).join('')}</div>` : ''}
      <div class="section-h"><h2>آخر التنبيهات</h2><a href="#/alerts">الكل</a></div>
      <div class="list">${notifs.length ? notifs.map(notifRow).join('') : '<div class="empty">ماكو تنبيهات بعد. أول ما أحد يسحب شي راح يوصلك هنا.</div>'}</div>`;
    bindPushBanner();
    $$('[data-tpl]').forEach(b => b.onclick = () => busy(b, async () => {
      const list = TEMPLATES[b.dataset.tpl].map(([name, category, unit, min_qty, cost_price, is_critical]) => ({ name, category, unit, min_qty, cost_price, is_critical: !!is_critical }));
      await API.addItems(rid(), list); toast('انضافت ' + list.length + ' مادة. عدّل الأسعار والكميات حسب مطعمك', 'ok');
      S.itemsAt = 0; go('#/items');
    }));
    bindNotifRows();
  } catch (e) { failBox(e); }
};
function itemRow(it) {
  const [k, t] = stockState(it);
  return `<a class="row" href="#/item/${it.id}"><div class="main"><b>${esc(it.name)}</b><span>${esc(it.category)}${it.is_critical ? ' · مهمة' : ''}${it.archived ? ' · مؤرشفة' : ''}</span></div>
    <div class="end"><b class="num">${fmt(it.stock)} <small>${esc(it.unit)}</small></b><span class="pill ${k}">${t}</span></div></a>`;
}
function notifRow(n) {
  return `<button class="row ${n.is_read ? '' : 'unread'}" data-n="${n.id}"><span class="dot ${n.severity}"></span><div class="main"><b>${esc(n.title)}</b><span style="white-space:pre-line">${esc(n.body)}</span></div><div class="end"><span class="small muted">${ago(n.created_at)}</span></div></button>`;
}
function bindNotifRows() {
  $$('[data-n]').forEach(b => b.onclick = async () => {
    if (b.classList.contains('unread')) { b.classList.remove('unread'); try { await API.markRead(rid(), b.dataset.n); } catch { /* ignore */ } refreshUnread(); }
  });
}

/* ---------- المواد ---------- */
let itemFilter = { q: '', cat: '', archived: false };
routes.items = async () => {
  shell('items', '<div class="empty">لحظة…</div>');
  try {
    await loadItems(true);
    const draw = () => {
      const cats = [...new Set(S.items.filter(i => !i.archived).map(i => i.category))];
      const q = itemFilter.q.trim();
      const list = S.items.filter(i => !!i.archived === itemFilter.archived && (!itemFilter.cat || i.category === itemFilter.cat) && (!q || i.name.includes(q) || i.category.includes(q)));
      $('#main').innerHTML = `
        <div class="stack">
          <div class="row2"><button class="btn ghost sm" id="iscan">📷 مسح باركود</button><a class="btn ghost sm" href="#/labels">🖨️ طباعة الباركودات</a></div>
          <div class="search">${I.search}<input class="input" id="q" placeholder="دوّر على مادة…" value="${esc(itemFilter.q)}" autocomplete="off"></div>
          <div class="chips"><button class="chip ${!itemFilter.cat && !itemFilter.archived ? 'on' : ''}" data-cat="">الكل</button>${cats.map(c => `<button class="chip ${itemFilter.cat === c ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}<button class="chip ${itemFilter.archived ? 'on' : ''}" data-arch="1">المؤرشفة</button></div>
          <div class="list">${list.length ? list.map(itemRow).join('') : `<div class="empty">${S.items.length ? 'ماكو نتائج' : 'ما ضفت مواد بعد. اضغط + حتى تضيف أول مادة.'}</div>`}</div>
        </div>
        ${canWrite() ? `<button class="fab" id="add" aria-label="إضافة مادة">${I.plus}</button>` : ''}`;
      const qi = $('#q'); qi.oninput = () => { itemFilter.q = qi.value; const pos = qi.selectionStart; draw(); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); };
      $$('[data-cat]').forEach(b => b.onclick = () => { itemFilter.cat = b.dataset.cat; itemFilter.archived = false; draw(); });
      $('[data-arch]').onclick = () => { itemFilter.archived = !itemFilter.archived; itemFilter.cat = ''; draw(); };
      $('#add') && ($('#add').onclick = () => itemForm());
      $('#iscan').onclick = async () => {
        const c = await scanBarcode(); if (!c) return;
        const it = findByCode(S.items, c);
        if (it) go('#/item/' + it.id);
        else if (canWrite() && await confirmBox(`الباركود ${c} مو مربوط بأي مادة. تضيفه لمادة جديدة؟`, 'مادة جديدة')) itemForm({ barcode: c });
      };
    };
    draw();
  } catch (e) { failBox(e); }
};

function itemForm(it = {}) {
  const cats = [...new Set(S.items.map(i => i.category))];
  const isNew = !it.id;
  sheet(`<h3>${isNew ? 'مادة جديدة' : 'تعديل ' + esc(it.name)}</h3>
    <form class="stack" id="itf" novalidate>
      <label class="f">اسم المادة<input class="input" id="i-name" required maxlength="60" value="${esc(it.name || '')}"></label>
      <div class="row2">
        <label class="f">القسم<input class="input" id="i-cat" list="cats" maxlength="30" value="${esc(it.category || '')}"><datalist id="cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
        <label class="f">الوحدة<input class="input" id="i-unit" list="units" maxlength="15" value="${esc(it.unit || 'كيلو')}"><datalist id="units">${UNITS.map(u => `<option value="${u}">`).join('')}</datalist></label>
      </div>
      ${isNew ? `<label class="f">الكمية الموجودة هسه <small>(رصيد افتتاحي)</small><input class="input" id="i-open" type="number" inputmode="decimal" min="0" step="any" placeholder="0"></label>` : ''}
      <div class="row2">
        <label class="f">سعر الوحدة<input class="input" id="i-cost" type="number" inputmode="decimal" min="0" step="any" value="${it.cost_price ?? ''}" placeholder="0"></label>
        <label class="f">العملة<select class="input" id="i-cur"><option value="IQD">دينار</option><option value="USD" ${it.cost_currency === 'USD' ? 'selected' : ''}>دولار</option></select></label>
      </div>
      <div class="row2">
        <label class="f">نبهني إذا نزل تحت<small>الحد الأدنى للطلب</small><input class="input" id="i-min" type="number" inputmode="decimal" min="0" step="any" value="${it.min_qty ?? ''}" placeholder="0"></label>
        <label class="f">سحب كبير إذا تجاوز<small>كمية بالمرة الوحدة</small><input class="input" id="i-alert" type="number" inputmode="decimal" min="0" step="any" value="${it.alert_qty ?? ''}" placeholder="بدون"></label>
      </div>
      <label class="f">الباركود <small>(امسح باركود المنتج، أو خلي النظام ينشئ واحد)</small>
        <div class="row2"><input class="input num" id="i-bc" maxlength="40" value="${esc(it.barcode || '')}" autocomplete="off" inputmode="numeric">
        <div class="row2"><button type="button" class="btn ghost sm" id="i-scan">📷 مسح</button><button type="button" class="btn ghost sm" id="i-gen">إنشاء</button></div></div></label>
      <label class="f">تاريخ انتهاء الصلاحية <small>(اختياري)</small><input class="input" id="i-exp" type="date" value="${esc(it.expiry_date || '')}"></label>
      <label class="switch"><span><b>مادة مهمة / غالية</b><br><small class="muted">كل سحب منها ينبهك حتى لو طافي تنبيه السحوبات العادية</small></span><input type="checkbox" id="i-crit" ${it.is_critical ? 'checked' : ''}></label>
      ${!isNew ? `<label class="switch"><span><b>أرشفة المادة</b><br><small class="muted">تختفي من القوائم وتبقى بالسجل</small></span><input type="checkbox" id="i-arch" ${it.archived ? 'checked' : ''}></label>` : ''}
      <div id="i-err"></div>
      <button class="btn block" id="i-save">${isNew ? 'إضافة' : 'حفظ'}</button>
    </form>`, el => {
    $('#i-gen', el).onclick = () => { $('#i-bc', el).value = ean13(); };
    $('#i-scan', el).onclick = async () => { const c = await scanBarcode('امسح باركود المنتج'); if (c) $('#i-bc', el).value = c; };
    $('#itf', el).onsubmit = e => {
      e.preventDefault();
      const name = $('#i-name').value.trim();
      if (!name) { $('#i-err').innerHTML = '<div class="err">اكتب اسم المادة</div>'; return; }
      busy($('#i-save'), async () => {
        const saved = await API.saveItem(rid(), {
          id: it.id, name, category: $('#i-cat').value.trim(), unit: $('#i-unit').value.trim(),
          cost_price: $('#i-cost').value, cost_currency: $('#i-cur').value, min_qty: $('#i-min').value,
          alert_qty: $('#i-alert').value, expiry_date: $('#i-exp').value, is_critical: $('#i-crit').checked,
          archived: $('#i-arch')?.checked, barcode: $('#i-bc').value,
        });
        const open = +($('#i-open')?.value || 0);
        if (isNew && open > 0) await API.move(rid(), { item_id: saved.id, type: 'in', qty: open, reason: 'رصيد افتتاحي' });
        closeSheet(); toast(isNew ? 'انضافت المادة ✓' : 'انحفظ ✓', 'ok');
        S.itemsAt = 0; render();
      });
    };
  });
}

/* ---------- تفاصيل مادة ---------- */
routes.item = async id => {
  shell('items', '<div class="empty">لحظة…</div>', { back: '#/items', title: 'المادة' });
  try {
    await loadItems(true);
    const it = S.items.find(i => i.id === id);
    if (!it) { $('#main').innerHTML = '<div class="empty">المادة غير موجودة</div>'; return; }
    const moves = await API.movements(rid(), { itemId: id, limit: 60 });
    const [k, t] = stockState(it);
    $('.topbar .title b').textContent = it.name;
    $('#main').innerHTML = `
      <div class="hero"><span class="lbl">${esc(it.category)} · <span class="pill ${k}">${t}</span></span>
        <span class="big"><span class="num">${fmt(it.stock)}</span> ${esc(it.unit)}</span>
        <span class="lbl">القيمة تقريباً <span class="num">${money(Math.max(+it.stock, 0) * itemCost(it))}</span>${+it.min_qty ? ' · الحد الأدنى ' + fmt(it.min_qty) : ''}${it.alert_qty ? ' · سحب كبير فوق ' + fmt(it.alert_qty) : ''}</span>
        ${it.expiry_date ? `<span class="lbl">الصلاحية: ${esc(it.expiry_date)}</span>` : ''}
      </div>
      ${canWrite() ? `<div class="actions">
        <a class="action in" href="#/move/in/${it.id}">${I.in}<span>استلام</span></a>
        <a class="action out" href="#/move/out/${it.id}">${I.out}<span>سحب</span></a>
        <a class="action" href="#/move/waste/${it.id}" style="color:var(--bad)">${I.trash}<span style="color:var(--ink)">تالف</span></a>
      </div>` : ''}
      <div class="card" style="margin-top:10px;text-align:center">${it.barcode
        ? `<div id="bcimg" class="bc-img"></div><div class="row2" style="margin-top:8px"><button class="btn ghost sm" id="bcpr">🖨️ طباعة ملصقات</button><button class="btn ghost sm" id="ed2">${I.edit} تغيير الباركود</button></div>`
        : `<p class="muted" style="margin:0 0 10px">هاي المادة ما عدها باركود</p><div class="row2"><button class="btn sm" id="bcgen">إنشاء باركود</button><button class="btn ghost sm" id="bcscan">📷 ربط باركود المنتج</button></div>`}</div>
      <div class="row2" style="margin-top:10px">
        <button class="btn ghost" id="ed">${I.edit} تعديل</button>
        <button class="btn ghost" id="qrb">${I.qr} كود الرف</button>
      </div>
      <div class="section-h"><h2>حركات المادة</h2></div>
      <div class="list">${moves.length ? moves.map(m => moveRow(m, true)).join('') : '<div class="empty">ماكو حركات</div>'}</div>`;
    bindMoveRows(moves);
    $('#ed').onclick = () => itemForm(it);
    if (it.barcode) {
      barcodeSvg(it.barcode).then(h => { const b = $('#bcimg'); if (b) b.innerHTML = h; }).catch(() => {});
      $('#ed2').onclick = () => itemForm(it);
      $('#bcpr').onclick = () => sheet(`<h3>طباعة ملصقات: ${esc(it.name)}</h3><form class="stack" id="lpf"><label class="f">كم ملصق؟<input class="input num" id="lp-n" type="number" min="1" max="200" value="1" inputmode="numeric"></label><button class="btn block">🖨️ طباعة</button></form>`, el => {
        $('#lpf', el).onsubmit = e => { e.preventDefault(); const n = Math.min(200, Math.max(1, parseInt($('#lp-n', el).value) || 1)); closeSheet(); printLabels(Array(n).fill(it)); };
      });
    } else {
      $('#bcgen').onclick = () => busy($('#bcgen'), async () => { await API.generateBarcodes(rid(), [it.id]); toast('انعمل الباركود ✓', 'ok'); S.itemsAt = 0; routes.item(it.id); });
      $('#bcscan').onclick = async () => { const c = await scanBarcode('امسح باركود المنتج'); if (!c) return; busy(null, async () => { await API.saveItem(rid(), { ...it, barcode: c }); toast('انربط الباركود ✓', 'ok'); S.itemsAt = 0; routes.item(it.id); }); };
    }
    $('#qrb').onclick = () => {
      const url = BASE + '#/q/' + it.id;
      sheet(`<h3>كود الرف: ${esc(it.name)}</h3><div class="qr-box"><div class="qr">${qrSvg(url)}</div>
        <p class="muted small center" style="margin:0">اطبعه والصقه على رف المادة. الموظف يصوّره بكاميرة الموبايل فتنفتح المادة مباشرة للسحب.</p>
        <button class="btn ghost" id="cp">نسخ الرابط</button></div>`, el => { $('#cp', el).onclick = () => copy(url); });
    };
  } catch (e) { failBox(e); }
};
function moveRow(m, clickable) {
  const fix = m.type === 'adjust' && m.reversal_of;
  const ty = fix ? { t: 'تصحيح', cls: 'mv-adjust' } : (TYPE[m.type] || TYPE.out);
  const q = Math.abs(+m.qty);
  const sign = m.type === 'adjust' ? (+m.qty > 0 ? '+' : '−') : ty.sign;
  const tag = m.reversed_by ? ' <span class="pill warn">مُصححة</span>' : '';
  const open = clickable ? `<button class="row" data-mv="${m.id}">` : '<div class="row" style="cursor:default">';
  const close = clickable ? '</button>' : '</div>';
  return `${open}<div class="main"><b>${m.items ? esc(m.items.name) + ' · ' : ''}<span class="${ty.cls}">${ty.t}</span>${tag}</b>
    <span>${esc(m.actor_name || '—')}${m.reason && !fix ? ' · ' + esc(m.reason) : ''}${m.note ? ' · ' + esc(m.note) : ''}</span></div>
    <div class="end"><b class="num ${ty.cls}" ${m.reversed_by ? 'style="text-decoration:line-through;opacity:.6"' : ''}>${sign}${fmt(q)} ${m.items ? `<small>${esc(m.items.unit)}</small>` : ''}</b><span class="small muted">${ago(m.created_at)}</span></div>${close}`;
}
function bindMoveRows(list) {
  $$('[data-mv]').forEach(b => b.onclick = () => moveSheet(list.find(m => m.id === b.dataset.mv)));
}
function moveSheet(m) {
  if (!m) return;
  const fix = m.type === 'adjust' && m.reversal_of;
  const ty = fix ? { t: 'تصحيح' } : (TYPE[m.type] || TYPE.out);
  const can = canWrite() && !m.reversed_by && !m.reversal_of;
  sheet(`<h3>${m.items ? esc(m.items.name) + ' · ' : ''}${ty.t}</h3>
    <div class="list" style="margin-bottom:12px">
      <div class="row" style="cursor:default"><div class="main"><span>الكمية</span></div><b class="num">${fmt(Math.abs(+m.qty))} ${m.items ? esc(m.items.unit) : ''}</b></div>
      <div class="row" style="cursor:default"><div class="main"><span>منو سجّلها</span></div><b>${esc(m.actor_name || '—')}</b></div>
      <div class="row" style="cursor:default"><div class="main"><span>الوقت</span></div><b class="num">${dateStr(m.created_at)}</b></div>
      ${m.reason ? `<div class="row" style="cursor:default"><div class="main"><span>السبب</span></div><b>${esc(m.reason)}</b></div>` : ''}
      ${m.note ? `<div class="row" style="cursor:default"><div class="main"><span>ملاحظة</span></div><b>${esc(m.note)}</b></div>` : ''}
    </div>
    ${m.reversed_by ? '<div class="note warn">هاي الحركة مُصححة (ملغية)، وما تأثر على الرصيد.</div>' : ''}
    ${fix ? '<div class="note">هاي حركة تصحيح لحركة ثانية غلط.</div>' : ''}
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
  if (!TYPE[type] || type === 'adjust') type = 'out';
  shell('home', '<div class="empty">لحظة…</div>', { back: itemId ? '#/item/' + itemId : '#/home', title: TYPE[type].t });
  if (!canWrite()) { $('#main').innerHTML = '<div class="note bad">الاشتراك منتهي، ما تگدر تسجل حركات.</div>'; return; }
  try {
    await loadItems();
    const items = S.items.filter(i => !i.archived);
    let sel = items.find(i => i.id === itemId) || null;
    const draw = () => {
      $('#main').innerHTML = `<form class="stack" id="mf" novalidate>
        <div class="seg">${['out', 'in', 'waste'].map(t => `<button type="button" class="${t} ${t === type ? 'on' : ''}" data-t="${t}">${TYPE[t].t}</button>`).join('')}</div>
        <button type="button" class="btn ghost sm" id="m-scan">📷 اختار المادة بمسح الباركود</button>
        <label class="f">المادة
          <select class="input" id="m-item"><option value="">اختار المادة…</option>${items.map(i => `<option value="${i.id}" ${sel?.id === i.id ? 'selected' : ''}>${esc(i.name)} — ${fmt(i.stock)} ${esc(i.unit)}</option>`).join('')}</select>
        </label>
        <label class="f">الكمية ${sel ? `<small>(${esc(sel.unit)} · الموجود ${fmt(sel.stock)})</small>` : ''}<input class="input" id="m-qty" type="number" inputmode="decimal" min="0" step="any" placeholder="0"></label>
        ${type === 'in' ? `<label class="f">سعر الوحدة بهاي الفاتورة <small>(اختياري)</small><input class="input" id="m-cost" type="number" inputmode="decimal" min="0" step="any" placeholder="${sel ? fmt(sel.cost_price) : ''}"></label>` : ''}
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
        if (!it) return toast('هذا الباركود مو مربوط بأي مادة', 'danger');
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
          await API.move(rid(), { item_id: sel.id, type, qty, reason, note: $('#m-note').value.trim(), unit_cost: $('#m-cost')?.value, client_id: uuid() });
          toast(`انسجل: ${TYPE[type].t} ${fmt(qty)} ${sel.unit} ${sel.name}`, 'ok');
          S.itemsAt = 0; go(itemId ? '#/item/' + sel.id : '#/home');
        });
      };
    };
    draw();
  } catch (e) { failBox(e); }
};

/* ---------- السجل ---------- */
let logF = { period: 'today', type: '', who: '' };
routes.log = async () => {
  shell('log', '<div class="empty">لحظة…</div>');
  try {
    const moves = await API.movements(rid(), { from: logF.period === 'all' ? null : startOf(logF.period), limit: 500 });
    const people = [...new Set(moves.map(m => m.actor_name).filter(Boolean))];
    const draw = () => {
      const list = moves.filter(m => (!logF.type || m.type === logF.type) && (!logF.who || m.actor_name === logF.who));
      $('#main').innerHTML = `<div class="stack">
        <div class="seg">${[['today', 'اليوم'], ['week', 'أسبوع'], ['month', 'الشهر'], ['all', 'الكل']].map(([k, t]) => `<button class="${logF.period === k ? 'on' : ''}" data-p="${k}">${t}</button>`).join('')}</div>
        <div class="chips">${[['', 'كل الحركات'], ['out', 'سحب'], ['in', 'استلام'], ['waste', 'تالف'], ['adjust', 'جرد']].map(([k, t]) => `<button class="chip ${logF.type === k ? 'on' : ''}" data-ty="${k}">${t}</button>`).join('')}</div>
        ${people.length > 1 ? `<select class="input" id="who"><option value="">كل الأشخاص</option>${people.map(p => `<option ${logF.who === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>` : ''}
        <p class="small muted" style="margin:0">${list.length} حركة</p>
        <div class="list">${list.length ? list.map(m => moveRow(m, true)).join('') : '<div class="empty">ماكو حركات بهاي الفترة</div>'}</div>
      </div>`;
      $$('[data-p]').forEach(b => b.onclick = () => { logF.period = b.dataset.p; routes.log(); });
      $$('[data-ty]').forEach(b => b.onclick = () => { logF.type = b.dataset.ty; draw(); });
      $('#who') && ($('#who').onchange = () => { logF.who = $('#who').value; draw(); });
      bindMoveRows(list);
    };
    draw();
  } catch (e) { failBox(e); }
};

/* ---------- التنبيهات ---------- */
routes.alerts = async () => {
  shell('alerts', '<div class="empty">لحظة…</div>', { title: 'التنبيهات' });
  try {
    const list = await API.notifications(rid(), 150);
    $('#main').innerHTML = `${pushBanner(true)}
      <div class="section-h" style="margin-top:6px"><h2>${list.filter(n => !n.is_read).length} غير مقروءة</h2>${list.some(n => !n.is_read) ? '<button class="btn ghost sm" id="all">تعليم الكل كمقروء</button>' : ''}</div>
      <div class="list">${list.length ? list.map(notifRow).join('') : '<div class="empty">ماكو تنبيهات بعد</div>'}</div>`;
    bindPushBanner(); bindNotifRows();
    $('#all') && ($('#all').onclick = () => busy($('#all'), async () => { await API.markRead(rid()); S.unread = 0; refreshUnread(); routes.alerts(); }));
  } catch (e) { failBox(e); }
};

/* ---------- المزيد ---------- */
routes.more = () => {
  shell('more', `${S.isAdmin ? `<a class="row card" href="#/admin" style="margin-bottom:12px;background:var(--brand);color:var(--brand-ink);border:0"><span class="icon-btn" style="border:0;background:var(--accent);color:var(--accent-ink)">${I.chart}</span><div class="main"><b>لوحة تحكم المنصة</b><span style="color:inherit;opacity:.8">كل المطاعم، المشاكل، والمساعد الذكي</span></div></a>` : ''}<div class="list">
    ${[['count', 'جرد المخزن', 'طابق الموجود فعلاً ويه النظام', I.count], ['reports', 'التقارير', 'المصروف والتالف وأكثر المواد', I.chart],
      ['team', 'الموظفين والمدراء', 'الموظفين ورموزهم، ودعوة مدراء', I.team], ['settings', 'الإعدادات', 'الدوام والتنبيهات والاشتراك', I.gear]]
      .map(([k, t, d, ic]) => `<a class="row" href="#/${k}"><span class="icon-btn" style="border:0;background:var(--bg)">${ic}</span><div class="main"><b>${t}</b><span>${d}</span></div></a>`).join('')}
  </div>
  ${S.rests.length > 1 ? `<div class="section-h"><h2>مطاعمي</h2></div><div class="list">${S.rests.map(r => `<button class="row" data-rest="${r.id}"><div class="main"><b>${esc(r.name)}</b><span>كود ${esc(r.code)}</span></div>${r.id === rid() ? '<span class="pill ok">الحالي</span>' : ''}</button>`).join('')}</div>` : ''}
  <div class="stack" style="margin-top:16px">
    <button class="btn ghost block" id="newrest">${I.plus} إضافة مطعم أو فرع ثاني</button>
    <button class="btn ghost block" id="out">${I.logout} تسجيل خروج</button>
  </div>`, { title: 'المزيد' });
  $$('[data-rest]').forEach(b => b.onclick = async () => { S.rest = S.rests.find(r => r.id === b.dataset.rest); await enterRestaurant(); go('#/home'); });
  $('#out').onclick = ownerLogout;
  $('#newrest').onclick = () => sheet(`<h3>مطعم أو فرع جديد</h3><form class="stack" id="nf"><label class="f">الاسم<input class="input" id="n-name" required maxlength="80"></label><button class="btn block" id="n-go">إنشاء</button></form>`, el => {
    $('#nf', el).onsubmit = e => { e.preventDefault(); busy($('#n-go'), async () => {
      const r = await API.createRestaurant($('#n-name').value.trim(), S.rest.my_name);
      S.rests = await API.myRestaurants(); S.rest = S.rests.find(x => x.id === r.id); await enterRestaurant(); closeSheet(); go('#/home');
    }); };
  });
};

/* ---------- الجرد ---------- */
routes.count = async () => {
  shell('more', '<div class="empty">لحظة…</div>', { back: '#/more', title: 'جرد المخزن' });
  try {
    await loadItems(true);
    const items = S.items.filter(i => !i.archived);
    const past = await API.counts(rid());
    const groups = {}; items.forEach(i => (groups[i.category] = groups[i.category] || []).push(i));
    const draft = store.get('mk-count-' + rid(), {});
    $('#main').innerHTML = `<div class="note" style="margin-bottom:12px">عدّ الموجود فعلاً بالمخزن واكتبه. المواد اللي تتركها فارغة ما تنحسب. النظام يطلعلك الفرق وقيمته.</div>
      <form id="cf">${Object.entries(groups).map(([g, list]) => `<div class="section-h"><h2>${esc(g)}</h2></div><div class="list">${list.map(i => `
        <div class="count-row"><div><b>${esc(i.name)}</b><div class="small muted">بالنظام: <span class="num">${fmt(i.stock)}</span> ${esc(i.unit)}</div></div>
        <input class="input num" type="number" inputmode="decimal" min="0" step="any" data-c="${i.id}" value="${draft[i.id] ?? ''}" placeholder="الموجود" aria-label="الموجود من ${esc(i.name)}"></div>`).join('')}</div>`).join('') || '<div class="empty">ضيف مواد أولاً</div>'}
      ${items.length && canWrite() ? `<label class="f" style="margin-top:14px">ملاحظة <small>(اختياري)</small><input class="input" id="c-note" maxlength="120"></label><button class="btn block" style="margin-top:14px" id="c-go">حفظ الجرد</button>` : ''}
      </form>
      ${past.length ? `<div class="section-h"><h2>جرودات سابقة</h2></div><div class="list">${past.map(c => `<button class="row" data-cnt="${c.id}"><div class="main"><b>${dateStr(c.created_at)}</b><span>${esc(c.actor_name)} · ${c.lines.filter(l => +l.diff !== 0).length} فرق</span></div><b class="num ${c.diff_value < 0 ? 'diff-neg' : c.diff_value > 0 ? 'diff-pos' : ''}">${money(c.diff_value)}</b></button>`).join('')}</div>` : ''}`;
    $$('[data-c]').forEach(inp => inp.oninput = () => { const d = store.get('mk-count-' + rid(), {}); if (inp.value === '') delete d[inp.dataset.c]; else d[inp.dataset.c] = inp.value; store.set('mk-count-' + rid(), d); });
    $$('[data-cnt]').forEach(b => b.onclick = () => showCount(past.find(c => c.id === b.dataset.cnt)));
    $('#cf').onsubmit = async e => {
      e.preventDefault();
      const lines = $$('[data-c]').filter(i => i.value !== '').map(i => ({ item_id: i.dataset.c, actual: +i.value }));
      if (!lines.length) return toast('اكتب الموجود لمادة وحدة على الأقل', 'danger');
      if (!await confirmBox(`حفظ الجرد لـ ${lines.length} مادة؟ الفرق راح ينسجل كتسوية.`, 'حفظ')) return;
      busy($('#c-go'), async () => {
        const res = await API.stockCount(rid(), lines, $('#c-note').value.trim());
        store.del('mk-count-' + rid()); S.itemsAt = 0; showCount(res); routes.count();
      });
    };
  } catch (e) { failBox(e); }
};
function showCount(c) {
  const diffs = c.lines.filter(l => +l.diff !== 0);
  sheet(`<h3>نتيجة الجرد</h3>
    <div class="hero" style="margin-bottom:12px"><span class="lbl">قيمة الفرق</span><span class="big num">${money(c.diff_value)}</span><span class="lbl">${c.lines.length} مادة · ${diffs.length} بيها فرق</span></div>
    <div class="list">${(diffs.length ? diffs : c.lines).map(l => `<div class="row" style="cursor:default"><div class="main"><b>${esc(l.name)}</b><span>بالنظام ${fmt(l.system)} · الموجود ${fmt(l.actual)} ${esc(l.unit)}</span></div><div class="end"><b class="num ${+l.diff < 0 ? 'diff-neg' : +l.diff > 0 ? 'diff-pos' : ''}">${+l.diff > 0 ? '+' : ''}${fmt(l.diff)}</b><span class="small muted num">${money(l.value)}</span></div></div>`).join('')}</div>
    <button class="btn block dark" style="margin-top:14px" onclick="document.getElementById('sheet-root').innerHTML=''">تمام</button>`);
}

/* ---------- التقارير ---------- */
let repP = 'month';
routes.reports = async () => {
  shell('more', '<div class="empty">لحظة…</div>', { back: '#/more', title: 'التقارير' });
  try {
    const [moves] = await Promise.all([API.movements(rid(), { from: startOf(repP), limit: 5000 }), loadItems(true)]);
    const val = m => Math.abs(+m.qty) * (m.type === 'in' && m.unit_cost != null ? +m.unit_cost * (m.items?.cost_currency === 'USD' ? +S.rest.usd_rate : 1) : itemCost(m.items));
    const sum = t => moves.filter(m => m.type === t).reduce((a, m) => a + val(m), 0);
    const by = (filter, key) => { const o = {}; moves.filter(filter).forEach(m => { const k = key(m); o[k] = (o[k] || 0) + val(m); }); return Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 6); };
    const topItems = by(m => m.type === 'out', m => m.items?.name || '—');
    const topWaste = by(m => m.type === 'waste', m => m.items?.name || '—');
    const byPerson = by(m => m.type === 'out' || m.type === 'waste', m => m.actor_name || '—');
    const stockVal = S.items.filter(i => !i.archived).reduce((a, i) => a + Math.max(+i.stock, 0) * itemCost(i), 0);
    const bars = (rows, cls = '') => { const mx = Math.max(...rows.map(r => r[1]), 1); return rows.length ? `<div class="card bars">${rows.map(([k, v]) => `<div class="bar ${cls}"><div class="t"><span>${esc(k)}</span><b class="num">${money(v)}</b></div><div class="track"><div class="fill" style="width:${(v / mx * 100).toFixed(1)}%"></div></div></div>`).join('')}</div>` : '<div class="card empty">ماكو بيانات</div>'; };
    $('#main').innerHTML = `<div class="stack">
      <div class="seg">${[['today', 'اليوم'], ['week', 'أسبوع'], ['month', 'هذا الشهر']].map(([k, t]) => `<button class="${repP === k ? 'on' : ''}" data-p="${k}">${t}</button>`).join('')}</div>
      <div class="grid2">
        <div class="card stat"><b class="num">${money(sum('out'))}</b><span>قيمة المسحوب</span></div>
        <div class="card stat"><b class="num" style="color:var(--ok)">${money(sum('in'))}</b><span>قيمة المستلم</span></div>
        <div class="card stat bad"><b class="num">${money(sum('waste'))}</b><span>قيمة التالف</span></div>
        <div class="card stat"><b class="num">${money(stockVal)}</b><span>قيمة المخزن هسه</span></div>
      </div>
      <div class="section-h"><h2>أكثر المواد صرفاً</h2></div>${bars(topItems)}
      <div class="section-h"><h2>مين سحب أكثر (بالقيمة)</h2></div>${bars(byPerson)}
      <div class="section-h"><h2>أكثر التالف</h2></div>${bars(topWaste, 'bad')}
      <p class="small muted">القيم محسوبة على سعر الوحدة المسجل لكل مادة، والدولار على سعر الصرف بالإعدادات.</p>
    </div>`;
    $$('[data-p]').forEach(b => b.onclick = () => { repP = b.dataset.p; routes.reports(); });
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
      <div class="card stack" style="text-align:center">
        <span class="muted small">كود المطعم لدخول الموظفين</span>
        <span class="code-big">${esc(S.rest.code)}</span>
        <div class="row2"><button class="btn ghost sm" id="cp">نسخ رابط الدخول</button><button class="btn ghost sm" id="qr">${I.qr} QR للموظفين</button></div>
      </div>
      <div class="section-h"><h2>الموظفين (${list.length})</h2></div>
      <div class="list">${list.length ? list.map(s => `<button class="row" data-s="${s.id}"><span class="icon-btn" style="border:0;background:var(--bg)">${I.user}</span><div class="main"><b>${esc(s.name)}</b><span>${s.role === 'storekeeper' ? 'أمين مخزن (سحب واستلام)' : 'موظف (سحب فقط)'}${s.locked_until && new Date(s.locked_until) > new Date() ? ' · مقفول مؤقتاً' : ''}</span></div>${s.active ? '' : '<span class="pill bad">موقوف</span>'}</button>`).join('') : '<div class="empty">ما ضفت موظفين بعد</div>'}</div>
      <div class="section-h"><h2>المدراء (${mems.length})</h2>${isOwner && canWrite() ? '<button class="btn ghost sm" id="inv">+ دعوة مدير</button>' : ''}</div>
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
    $('#cp').onclick = () => copy(link);
    $('#qr').onclick = () => sheet(`<h3>دخول الموظفين</h3><div class="qr-box"><div class="qr">${qrSvg(link)}</div><span class="code-big">${esc(S.rest.code)}</span><p class="muted small center" style="margin:0">علّقه بالمطبخ أو المخزن. الموظف يصوّره، يختار اسمه ويكتب رمزه.</p></div>`);
    $('#add') && ($('#add').onclick = () => staffForm());
    $$('[data-s]').forEach(b => b.onclick = () => staffForm(list.find(s => s.id === b.dataset.s)));
  } catch (e) { failBox(e); }
};
function staffForm(s = {}) {
  const isNew = !s.id;
  sheet(`<h3>${isNew ? 'موظف جديد' : esc(s.name)}</h3>
    <form class="stack" id="sf" novalidate>
      <label class="f">الاسم<input class="input" id="s-name" required maxlength="40" value="${esc(s.name || '')}"></label>
      <label class="f">الصلاحية<select class="input" id="s-role"><option value="worker">موظف — سحب وتالف فقط</option><option value="storekeeper" ${s.role === 'storekeeper' ? 'selected' : ''}>أمين مخزن — سحب واستلام</option></select></label>
      <label class="f">${isNew ? 'الرمز السري' : 'رمز سري جديد'} <small>(4 إلى 6 أرقام${isNew ? '' : '، اتركه فارغ إذا ما تريد تغيره'})</small><input class="input num" id="s-pin" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="••••"></label>
      ${!isNew ? `<label class="switch"><span><b>الحساب فعّال</b><br><small class="muted">إذا طفيته الموظف ما يگدر يدخل</small></span><input type="checkbox" id="s-act" ${s.active ? 'checked' : ''}></label>` : ''}
      <div id="s-err"></div>
      <button class="btn block" id="s-go">${isNew ? 'إضافة' : 'حفظ'}</button>
    </form>`, el => {
    $('#sf', el).onsubmit = e => {
      e.preventDefault();
      const name = $('#s-name').value.trim(), pin = $('#s-pin').value.trim();
      const err = m => { $('#s-err').innerHTML = `<div class="err">${esc(m)}</div>`; };
      if (name.length < 2) return err('اكتب اسم الموظف');
      if ((isNew || pin) && !/^\d{4,6}$/.test(pin)) return err('الرمز لازم 4 إلى 6 أرقام');
      busy($('#s-go'), async () => {
        await API.saveStaff(rid(), { id: s.id, name, role: $('#s-role').value, pin: pin || null, active: isNew ? true : $('#s-act').checked });
        closeSheet(); toast(isNew ? `انضاف ${name}. بلّغه برمزه وكود المطعم ${S.rest.code}` : 'انحفظ ✓', 'ok'); routes.team();
      });
    };
  });
}

/* ---------- الإعدادات ---------- */
routes.settings = () => {
  const r = S.rest;
  const days = Math.ceil((new Date(r.subscription_ends_at) - new Date()) / 864e5);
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
        <label class="switch"><span><b>نبهني على كل سحب</b><br><small class="muted">إذا طفيته: يوصلك بس السحب الكبير، وخارج الدوام، والمواد المهمة، والتالف، والنواقص، والملخص اليومي</small></span><input type="checkbox" id="st-all" ${r.notify_all_withdrawals ? 'checked' : ''}></label>
        ${pushBanner(true, true)}
      </div>
      <button class="btn block" id="st-go">حفظ الإعدادات</button>
      <div class="card stack">
        <h2 style="font-size:17px">الاشتراك</h2>
        <div class="banner"><span>${r.plan === 'trial' ? 'فترة تجريبية' : 'اشتراك فعّال'}</span><span class="pill ${days > 7 ? 'ok' : days > 0 ? 'warn' : 'bad'}">${days > 0 ? 'باقي ' + days + ' يوم' : 'منتهي'}</span></div>
        <p class="small muted" style="margin:0">ينتهي بتاريخ ${new Date(r.subscription_ends_at).toLocaleDateString('en-GB')}. للتجديد تواصل واتساب: <span class="num">${WHATSAPP}</span></p>
        <p class="small muted" style="margin:0">كود المطعم: <b class="num">${esc(r.code)}</b></p>
      </div>
      ${installCard()}
    </form>`, { back: '#/more', title: 'الإعدادات' });
  bindPushBanner();
  $('#stf').onsubmit = e => {
    e.preventDefault();
    busy($('#st-go'), async () => {
      const u = await API.updateRestaurant(r.id, {
        name: $('#st-name').value.trim() || r.name, work_start: $('#st-ws').value || '08:00', work_end: $('#st-we').value || '02:00',
        notify_all_withdrawals: $('#st-all').checked, usd_rate: +$('#st-usd').value || r.usd_rate,
      });
      Object.assign(S.rest, u); toast('انحفظت الإعدادات ✓', 'ok'); routes.settings();
    });
  };
};

/* ================= الباركود ================= */
const loaded = {};
function loadScript(src) {
  return loaded[src] || (loaded[src] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.onload = res;
    s.onerror = () => { delete loaded[src]; rej(new Error('ما انحملت أداة الباركود، تأكد من النت')); };
    document.head.appendChild(s);
  }));
}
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
function scanBarcode(title = 'وجّه الكاميرة على الباركود') {
  return new Promise(resolve => {
    const root = document.createElement('div');
    root.className = 'scan-overlay';
    root.innerHTML = `<div class="scan-top"><b>${esc(title)}</b><button class="icon-btn" id="sc-x" aria-label="سد">✕</button></div>
      <div id="sc-reader"></div>
      <div class="scan-bottom"><div id="sc-msg" class="small">لحظة، دنشغّل الكاميرة…</div>
      <form id="sc-f" class="row2" style="margin-top:10px"><input class="input num" id="sc-in" inputmode="numeric" placeholder="أو اكتب رقم الباركود" autocomplete="off"><button class="btn">تمام</button></form></div>`;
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
      await qr.start({ facingMode: 'environment' }, { fps: 12, qrbox: { width: box, height: Math.round(box * 0.6) }, aspectRatio: 1.0 },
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
  shell('items', '<div class="empty">لحظة…</div>', { back: '#/items', title: 'طباعة الباركودات' });
  try {
    await loadItems(true);
    const items = S.items.filter(i => !i.archived);
    const missing = items.filter(i => !i.barcode).length;
    const counts = store.get('mk-label-counts', {});
    $('#main').innerHTML = `<div class="stack">
      <div class="note">كل ملصق بيه <b>QR</b> ينقرا بكاميرة أي موبايل (آيفون أو أندرويد) ويفتح المادة مباشرة، و<b>باركود</b> لأجهزة السكانر. اطبعهن على ورق ملصقات A4 (24 بالورقة) أو ورق عادي وقصهن، والصقهن على رف المادة أو الكارتون.</div>
      ${missing ? `<div class="note warn banner"><span>${missing} مادة ما عدها باركود</span><button class="btn sm" id="gen">إنشاء باركود إلهن</button></div>` : ''}
      <div class="banner"><button class="btn ghost sm" id="all1">كل وحدة 1</button><button class="btn ghost sm" id="none">صفّر الكل</button></div>
      <div class="list">${items.map(i => `<div class="count-row"><div><b>${esc(i.name)}</b><div class="small muted num">${i.barcode ? esc(i.barcode) : 'ماكو باركود'}</div></div>
        <input class="input num" type="number" min="0" max="200" inputmode="numeric" data-lc="${i.id}" value="${i.barcode ? (counts[i.id] ?? 1) : 0}" ${i.barcode ? '' : 'disabled'} aria-label="عدد ملصقات ${esc(i.name)}"></div>`).join('') || '<div class="empty">ضيف مواد أولاً</div>'}</div>
      <button class="btn block" id="pr">🖨️ طباعة</button>
    </div>`;
    $('#gen') && ($('#gen').onclick = () => busy($('#gen'), async () => { const n = await API.generateBarcodes(rid()); toast(`انعمل باركود لـ ${n} مادة ✓`, 'ok'); S.itemsAt = 0; routes.labels(); }));
    $('#all1').onclick = () => $$('[data-lc]:not([disabled])').forEach(i => i.value = 1);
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
  const svgs = {};
  for (const it of list) if (it.barcode && !svgs[it.id]) svgs[it.id] = await barcodeSvg(it.barcode, { height: 46, width: 1.8, fontSize: 13, margin: 2, marginLeft: 14, marginRight: 6 });
  let area = $('#print-area'); if (!area) { area = document.createElement('div'); area.id = 'print-area'; document.body.appendChild(area); }
  const qrs = {};
  for (const it of list) if (!qrs[it.id]) qrs[it.id] = qrSvg(BASE + '#/q/' + it.id);
  area.innerHTML = `<div class="labels">${list.map(it => `<div class="label"><div class="lq">${qrs[it.id]}</div><div class="lt"><b>${esc(it.name)}</b>${it.barcode ? svgs[it.id] : ''}<span>${esc(S.rest?.name || '')} · ${esc(it.unit)}</span></div></div>`).join('')}</div>`;
  setTimeout(() => window.print(), 300);
}

/* ================= لوحة تحكم صاحب المنصة ================= */
const PLANS = { trial: 'تجريبي', monthly: 'شهري', yearly: 'سنوي', lifetime: 'مدى الحياة', founder: 'عرض المؤسسين' };
let A = { st: null, list: [], probs: [] }, adminQ = '', adminF = 'all';
function subState(r) {
  const days = Math.ceil((new Date(r.subscription_ends_at) - new Date()) / 864e5);
  if (!r.is_active) return ['bad', 'موقوف', days];
  if (days <= 0) return ['bad', 'منتهي', days];
  if (r.plan === 'trial') return [days <= 7 ? 'warn' : '', 'تجريبي · ' + days + ' يوم', days];
  return [days <= 7 ? 'warn' : 'ok', (PLANS[r.plan] || r.plan) + ' · ' + days + ' يوم', days];
}
async function adminLoad() {
  const [st, list, probs] = await Promise.all([API.adminStats(), API.adminRestaurants(), API.adminProblems()]);
  A = { st, list, probs };
}
routes.admin = async (tab = 'list') => {
  shell('more', '<div class="empty">لحظة…</div>', { back: S.rest ? '#/more' : null, title: 'لوحة تحكم المنصة' });
  try {
    await adminLoad();
    const st = A.st;
    const cards = [['restaurants', 'مطعم مسجّل', ''], ['active_paid', 'مشترك يدفع', 'ok'], ['trial', 'بالتجربة', ''], ['expired', 'منتهي أو موقوف', 'bad'],
      ['expiring_7d', 'ينتهي خلال أسبوع', 'warn'], ['new_30d', 'جديد هذا الشهر', ''], ['staff', 'موظف', ''], ['moves_today', 'حركة اليوم', '']];
    const probCount = A.probs.filter(p => p.severity !== 'info').length;
    $('#main').innerHTML = `
      <div class="grid2 grid4">${cards.map(([k, t, c]) => `<div class="card stat ${c}"><b class="num">${fmt(st[k])}</b><span>${t}</span></div>`).join('')}</div>
      <p class="small muted" style="margin:8px 0 14px">حجم قاعدة البيانات: <span class="num">${st.db_size_mb} MB</span> · أجهزة الإشعارات: <span class="num">${st.push_devices}</span> · المدراء: <span class="num">${st.managers}</span></p>
      <div class="seg" style="margin-bottom:14px">
        <button class="${tab === 'list' ? 'on' : ''}" data-tab="list">المطاعم (${A.list.length})</button>
        <button class="${tab === 'problems' ? 'on' : ''}" data-tab="problems">المشاكل${probCount ? ' (' + probCount + ')' : ''}</button>
        <button class="${tab === 'ai' ? 'on' : ''}" data-tab="ai">المساعد الذكي</button>
      </div>
      <div id="atab"></div>`;
    $$('[data-tab]').forEach(b => b.onclick = () => go('#/admin/' + b.dataset.tab));
    if (tab === 'problems') adminProblems(); else if (tab === 'ai') adminAI(); else adminList();
  } catch (e) { failBox(e); }
};
function adminList() {
  const draw = () => {
    const q = adminQ.trim().toLowerCase();
    const now = Date.now();
    const list = A.list.filter(r => {
      const [, , days] = subState(r);
      if (adminF === 'trial' && !(r.plan === 'trial' && days > 0 && r.is_active)) return false;
      if (adminF === 'paid' && !(r.plan !== 'trial' && days > 0 && r.is_active)) return false;
      if (adminF === 'expired' && !(days <= 0 || !r.is_active)) return false;
      if (adminF === 'soon' && !(days > 0 && days <= 7)) return false;
      if (adminF === 'idle' && !(!r.last_move_at || now - new Date(r.last_move_at) > 7 * 864e5)) return false;
      return !q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q) || (r.owner_email || '').toLowerCase().includes(q);
    });
    $('#atab').innerHTML = `<div class="stack">
      <div class="search">${I.search}<input class="input" id="aq" placeholder="دوّر بالاسم أو الكود أو الإيميل" value="${esc(adminQ)}" autocomplete="off"></div>
      <div class="chips">${[['all', 'الكل'], ['paid', 'مشتركين'], ['trial', 'تجريبي'], ['soon', 'ينتهي قريباً'], ['expired', 'منتهي'], ['idle', 'بدون نشاط']].map(([k, t]) => `<button class="chip ${adminF === k ? 'on' : ''}" data-f="${k}">${t}</button>`).join('')}</div>
      <div class="list">${list.length ? list.map(r => { const [c, t] = subState(r); return `<button class="row" data-ar="${r.id}"><div class="main"><b>${esc(r.name)} <small class="muted num">${esc(r.code)}</small></b>
        <span>${esc(r.owner_email || '—')}</span><span>${r.staff} موظف · ${r.items} مادة · ${r.moves_7d} حركة بالأسبوع · ${r.last_move_at ? 'آخر نشاط ' + ago(r.last_move_at) : 'ماكو نشاط'}</span></div>
        <div class="end"><span class="pill ${c}">${t}</span>${r.push_devices ? '' : '<span class="small muted">🔕 بدون إشعارات</span>'}</div></button>`; }).join('') : '<div class="empty">ماكو مطاعم</div>'}</div></div>`;
    const qi = $('#aq'); qi.oninput = () => { adminQ = qi.value; const p = qi.selectionStart; draw(); const n = $('#aq'); n.focus(); n.setSelectionRange(p, p); };
    $$('[data-f]').forEach(b => b.onclick = () => { adminF = b.dataset.f; draw(); });
    $$('[data-ar]').forEach(b => b.onclick = () => adminDetail(b.dataset.ar));
  };
  draw();
}
async function adminDetail(id) {
  sheet('<div class="empty">لحظة…</div>');
  try {
    const d = await API.adminDetail(id);
    const r = d.restaurant; const [c, t] = subState(r);
    sheet(`<h3>${esc(r.name)} <small class="muted num">${esc(r.code)}</small></h3>
      <div class="banner" style="margin-bottom:10px"><span class="pill ${c}">${t}</span><span class="small muted">ينتهي ${new Date(r.subscription_ends_at).toLocaleDateString('en-GB')} · سجّل ${new Date(r.created_at).toLocaleDateString('en-GB')}</span></div>
      <div class="grid2" style="margin-bottom:10px">
        <button class="btn sm" data-sub='{"plan":"monthly","add_days":30}'>تفعيل شهري +30 يوم</button>
        <button class="btn sm dark" data-sub='{"plan":"yearly","add_days":365}'>تفعيل سنوي +365 يوم</button>
        <button class="btn ghost sm" data-sub='{"add_days":7}'>+7 أيام</button>
        ${r.is_active ? `<button class="btn ghost sm" data-sub='{"is_active":false}' style="color:var(--bad)">إيقاف المطعم</button>` : `<button class="btn ghost sm" data-sub='{"is_active":true}'>تفعيل المطعم</button>`}
      </div>
      <div class="row2" style="margin-bottom:14px"><select class="input" id="pl">${Object.entries(PLANS).map(([k, v]) => `<option value="${k}" ${r.plan === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="btn ghost" id="plgo">تغيير الخطة فقط</button></div>
      <h3 style="font-size:16px">المدراء</h3>
      <div class="list" style="margin-bottom:12px">${d.members.map(m => `<div class="row" style="cursor:default"><div class="main"><b>${esc(m.name)}</b><span dir="ltr" style="text-align:right">${esc(m.email)}</span></div><span class="pill">${m.role === 'owner' ? 'صاحب المطعم' : 'مدير'}</span></div>`).join('') || '<div class="empty">—</div>'}</div>
      <h3 style="font-size:16px">الموظفين</h3>
      <div class="list" style="margin-bottom:12px">${d.staff.map(s => `<div class="row" style="cursor:default"><div class="main"><b>${esc(s.name)}</b><span>${s.role === 'storekeeper' ? 'أمين مخزن' : 'موظف'}${s.active ? '' : ' · موقوف'}${s.failed_attempts ? ' · محاولات غلط ' + s.failed_attempts : ''}</span></div>${s.locked ? `<button class="btn sm" data-unl="${s.id}">فك القفل</button>` : ''}</div>`).join('') || '<div class="empty">ماكو موظفين</div>'}</div>
      <h3 style="font-size:16px">آخر الحركات</h3>
      <div class="list" style="margin-bottom:12px">${d.recent_moves.map(m => moveRow({ ...m, items: { name: m.item, unit: m.unit }, reversed_by: m.reversed ? 1 : null })).join('') || '<div class="empty">ماكو حركات</div>'}</div>
      <h3 style="font-size:16px">آخر الإشعارات</h3>
      <div class="list">${d.recent_notifications.map(n => `<div class="row" style="cursor:default"><span class="dot ${n.severity}"></span><div class="main"><b>${esc(n.title)}</b><span style="white-space:pre-line">${esc(n.body)}</span></div><div class="end"><span class="small muted">${ago(n.created_at)}</span><span class="small">${n.pushed ? '📲' : ''}</span></div></div>`).join('') || '<div class="empty">ماكو إشعارات</div>'}</div>`, el => {
      $$('[data-sub]', el).forEach(b => b.onclick = () => busy(b, async () => { await API.adminSetSub(id, JSON.parse(b.dataset.sub)); toast('انحفظ ✓', 'ok'); await adminLoad(); adminDetail(id); }));
      $('#plgo', el).onclick = () => busy($('#plgo', el), async () => { await API.adminSetSub(id, { plan: $('#pl', el).value }); toast('تغيرت الخطة ✓', 'ok'); await adminLoad(); adminDetail(id); });
      $$('[data-unl]', el).forEach(b => b.onclick = () => busy(b, async () => { await API.adminUnlock(b.dataset.unl); toast('انفك القفل ✓', 'ok'); adminDetail(id); }));
    });
    const bd = $('.backdrop'); if (bd) bd.addEventListener('click', e => { if (e.target === bd) render(); });
  } catch (e) { closeSheet(); toast(e.message, 'danger'); }
}
function adminProblems() {
  const order = { danger: 0, warning: 1, info: 2 };
  const list = [...A.probs].sort((a, b) => order[a.severity] - order[b.severity]);
  const fix = p => p.kind === 'expired' || p.kind === 'expiring' ? `<button class="btn sm" data-px='${JSON.stringify({ r: p.restaurant_id, add: 30 })}'>+30 يوم</button>`
    : p.kind === 'locked_staff' ? `<button class="btn sm" data-pu="${p.ref_id}">فك القفل</button>`
    : p.kind === 'disabled' ? `<button class="btn sm" data-pa="${p.restaurant_id}">تفعيل</button>` : '';
  $('#atab').innerHTML = list.length ? `<div class="list">${list.map(p => `<div class="row" style="cursor:default"><span class="dot ${p.severity}"></span><div class="main"><b>${esc(p.restaurant_name)}</b><span>${esc(p.message)}</span></div><div class="end" style="flex-direction:row;gap:6px;display:flex">${fix(p)}<button class="btn ghost sm" data-pd="${p.restaurant_id}">تفاصيل</button></div></div>`).join('')}</div>`
    : '<div class="card empty">ماكو أي مشكلة هسه 👌</div>';
  $$('[data-px]').forEach(b => b.onclick = () => busy(b, async () => { const x = JSON.parse(b.dataset.px); await API.adminSetSub(x.r, { add_days: x.add }); toast('انمدد ✓', 'ok'); render(); }));
  $$('[data-pu]').forEach(b => b.onclick = () => busy(b, async () => { await API.adminUnlock(b.dataset.pu); toast('انفك القفل ✓', 'ok'); render(); }));
  $$('[data-pa]').forEach(b => b.onclick = () => busy(b, async () => { await API.adminSetSub(b.dataset.pa, { is_active: true }); toast('انفعّل ✓', 'ok'); render(); }));
  $$('[data-pd]').forEach(b => b.onclick = () => adminDetail(b.dataset.pd));
}
const TOOL_T = { set_subscription: 'تعديل اشتراك', unlock_staff: 'فك قفل موظف', reverse_movement: 'تصحيح حركة', sql_query: 'قرا من قاعدة البيانات' };
function mdLite(t) { return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
function adminAI() {
  let chat = store.get('mk-ai-chat', []);
  const sugg = ['شنو المشاكل اللي تحتاج انتباه اليوم؟', 'منو اشتراكه قرب يخلص؟', 'أكثر مطعم نشط هذا الأسبوع', 'شكد مطعم سجّل هذا الشهر؟'];
  const draw = (busyNow) => {
    $('#atab').innerHTML = `<div class="chat" id="chat">
      ${chat.length ? '' : `<div class="card"><b>هلا عبد 👋</b><p class="muted" style="margin:6px 0 0">اسألني أي شي عن المطاعم، أو گلي شنو أصلّح. أگدر أقرا كل البيانات، وأمدد الاشتراكات، وأفك قفل الموظفين، وأصحح الحركات الغلط.</p></div>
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
      if ((r.actions || []).some(a => a.tool !== 'sql_query' && a.ok)) { try { await adminLoad(); } catch { /* ignore */ } }
    } catch (e) { chat.push({ role: 'assistant', content: '⚠️ ' + e.message }); }
    store.set('mk-ai-chat', chat.slice(-40)); draw();
  };
  draw();
}

/* ================= إشعارات الموبايل (Push) ================= */
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function pushState() {
  if (!('serviceWorker' in navigator)) return 'unsupported';
  if (isIOS && !standalone()) return 'ios-install';
  if (!('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission === 'granted' && store.get('mk-push-on-' + rid(), false)) return 'on';
  return 'off';
}
function pushBanner(always, compact) {
  const st = pushState();
  if (st === 'on') return always ? `<div class="note" style="margin-bottom:12px">✅ إشعارات الموبايل شغالة على هذا الجهاز <button type="button" class="btn ghost sm" id="push-test" style="margin-top:8px">جرّب إشعار</button></div>` : '';
  const box = (cls, html) => `<div class="note ${cls}" style="margin-bottom:12px">${html}</div>`;
  if (st === 'ios-install') return box('warn', `<b>حتى توصلك الإشعارات على الآيفون:</b><br>اضغط زر المشاركة <b>⎋</b> بالسفاري ← <b>إضافة إلى الشاشة الرئيسية</b>، وبعدين افتح مخزني من الأيقونة وشغّل الإشعارات.`);
  if (st === 'denied') return box('bad', `الإشعارات مقفولة لهذا الموقع. افتح إعدادات المتصفح ← الإشعارات ← اسمح لـ مخزني.`);
  if (st === 'unsupported') return always ? box('', 'هذا المتصفح ما يدعم الإشعارات. استخدم كروم على الأندرويد أو سفاري على الآيفون (بعد الإضافة للشاشة الرئيسية).') : '';
  return box('warn', `<div class="banner"><span><b>شغّل إشعارات الموبايل</b><br><span class="small">حتى يوصلك كل سحب حتى لو التطبيق مسدود</span></span><button type="button" class="btn sm" id="push-on">${I.bell} تشغيل</button></div>`);
}
function bindPushBanner() {
  $('#push-on') && ($('#push-on').onclick = () => busy($('#push-on'), async () => { await enablePush(); render(); }));
  $('#push-test') && ($('#push-test').onclick = async () => {
    const reg = await navigator.serviceWorker.ready;
    reg.showNotification('📦 تجربة: مخزني', { body: 'هيج راح توصلك تنبيهات المخزن ✓', icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', dir: 'rtl', lang: 'ar', tag: 'test' });
  });
}
function b64ToU8(b64) {
  const pad = '='.repeat((4 - b64.length % 4) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
async function enablePush() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('لازم توافق على الإشعارات حتى توصلك');
  const reg = await navigator.serviceWorker.ready;
  const key = await API.vapidKey();
  if (!key) throw new Error('الإشعارات مو جاهزة بعد، حاول بعد دقيقة');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(key) });
  const j = sub.toJSON();
  await API.savePush(rid(), { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth });
  store.set('mk-push-on-' + rid(), true);
  toast('تمام! إشعارات المخزن راح توصل لهذا الموبايل', 'ok');
}
async function syncPushSilently() {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription();
    if (!sub) { store.del('mk-push-on-' + rid()); return; }
    const j = sub.toJSON(); await API.savePush(rid(), { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth });
    store.set('mk-push-on-' + rid(), true);
  } catch { /* ignore */ }
}
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });
function installCard() {
  if (standalone()) return '';
  setTimeout(() => { $('#inst') && ($('#inst').onclick = async () => { if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; } }); });
  return `<div class="card stack"><h2 style="font-size:17px">${I.phone} نزّل مخزني على الموبايل</h2>
    ${isIOS ? '<p class="small muted" style="margin:0">بالسفاري: زر المشاركة ← إضافة إلى الشاشة الرئيسية.</p>'
      : deferredInstall ? '<button type="button" class="btn dark" id="inst">تثبيت التطبيق</button>' : '<p class="small muted" style="margin:0">من قائمة المتصفح (⋮) اختار "تثبيت التطبيق" أو "إضافة إلى الشاشة الرئيسية".</p>'}</div>`;
}

/* ================= وضع الموظف ================= */
async function staffLogin(codeArg) {
  let code = (codeArg || new URLSearchParams(location.search).get('r') || store.get('mk-code', '') || '').toUpperCase();
  const drawCode = (err = '') => {
    $('#app').innerHTML = `<div class="auth">
      <a href="#/" class="icon-btn" aria-label="رجوع" style="margin-bottom:18px">${I.back}</a>
      <h1>دخول موظف</h1><p class="lead">اكتب كود المطعم (تلگاه عند المدير)</p>
      <form class="stack" id="cf"><input class="input code-big center" id="code" maxlength="6" autocomplete="off" autocapitalize="characters" value="${esc(code)}" placeholder="------" style="min-height:70px">
      ${err ? `<div class="err">${esc(err)}</div>` : ''}<button class="btn block" id="c-go">التالي</button></form></div>`;
    $('#cf').onsubmit = e => { e.preventDefault(); code = $('#code').value.trim().toUpperCase(); pickName(); };
  };
  const pickName = async () => {
    if (code.length !== 6) return drawCode('الكود 6 أحرف');
    try {
      const dir = await API.staffDirectory(code);
      if (!dir.length) return drawCode('الكود غلط أو ماكو موظفين مضافين لهذا المطعم');
      store.set('mk-code', code);
      $('#app').innerHTML = `<div class="auth">
        <button class="icon-btn" id="bk" aria-label="رجوع" style="margin-bottom:18px">${I.back}</button>
        <h1>${esc(dir[0].restaurant_name)}</h1><p class="lead">اختار اسمك</p>
        <div class="list">${dir.map(s => `<button class="row" data-id="${s.staff_id}"><span class="icon-btn" style="border:0;background:var(--bg)">${I.user}</span><div class="main"><b>${esc(s.staff_name)}</b><span>${s.role === 'storekeeper' ? 'أمين مخزن' : 'موظف'}</span></div></button>`).join('')}</div></div>`;
      $('#bk').onclick = () => drawCode();
      $$('[data-id]').forEach(b => b.onclick = () => pinPad(dir.find(s => s.staff_id === b.dataset.id)));
    } catch (e) { drawCode(e.message); }
  };
  const pinPad = s => {
    let pin = '';
    $('#app').innerHTML = `<div class="auth">
      <button class="icon-btn" id="bk" aria-label="رجوع" style="margin-bottom:18px">${I.back}</button>
      <h1 class="center">${esc(s.staff_name)}</h1><p class="lead center">اكتب رمزك السري</p>
      <div class="pin-dots" id="dots"></div><div id="perr" class="center" style="min-height:24px"></div>
      <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="${n}">${n}</button>`).join('')}<button data-k="del" aria-label="مسح">⌫</button><button data-k="0">0</button><button data-k="ok" style="background:var(--accent);color:var(--accent-ink)" aria-label="دخول">✓</button></div></div>`;
    const dots = () => { $('#dots').innerHTML = Array.from({ length: Math.max(4, pin.length) }, (_, i) => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join(''); };
    dots();
    $('#bk').onclick = pickName;
    const submit = async () => {
      if (pin.length < 4) { $('#perr').innerHTML = '<span style="color:var(--bad)">الرمز 4 أرقام على الأقل</span>'; return; }
      $('#perr').innerHTML = '<span class="muted">لحظة…</span>';
      try {
        const r = await API.staffLogin(code, s.staff_id, pin);
        if (!r.ok) { pin = ''; dots(); $('#perr').innerHTML = `<span style="color:var(--bad)">${esc(r.error)}</span>`; if (navigator.vibrate) navigator.vibrate(150); return; }
        S.staff = { token: r.token, name: r.name, role: r.role, restaurant: r.restaurant_name, code };
        store.set('mk-staff', S.staff); S.mode = 'staff'; API.unlisten();
        const pi = store.get('mk-pending-item', null);
        if (pi) { store.del('mk-pending-item'); return go('#/s/item/' + pi); }
        go('#/s');
      } catch (e) { pin = ''; dots(); $('#perr').innerHTML = `<span style="color:var(--bad)">${esc(e.message)}</span>`; }
    };
    $$('[data-k]').forEach(b => b.onclick = () => {
      const k = b.dataset.k;
      if (k === 'del') pin = pin.slice(0, -1); else if (k === 'ok') return submit(); else if (pin.length < 6) pin += k;
      dots(); $('#perr').innerHTML = '';
      if (pin.length === 6) submit();
    });
    document.onkeydown = e => { if (S.mode === 'staff' || !$('#dots')) { document.onkeydown = null; return; } if (/^\d$/.test(e.key)) $(`[data-k="${e.key}"]`).click(); if (e.key === 'Backspace') $('[data-k=del]').click(); if (e.key === 'Enter') submit(); };
  };
  if (code.length === 6) pickName(); else drawCode();
}
function staffExpired() {
  store.del('mk-staff'); S.staff = null; S.mode = null;
  toast('انتهت الجلسة أو انوقف حسابك، سجّل دخول من جديد', 'danger');
  go('#/staff-login');
}
let sType = 'out', sCat = '', sQ = '';
async function staffHome(args) {
  const sub = args[0];
  const roleIn = S.staff.role === 'storekeeper';
  $('#app').innerHTML = `<div class="shell" style="padding-bottom:calc(30px + var(--safe-b))">
    <header class="topbar"><div class="logo-mark">م</div><div class="title"><b>${esc(S.staff.restaurant)}</b><span>${esc(S.staff.name)} · ${roleIn ? 'أمين مخزن' : 'موظف'}</span></div>
      <button class="icon-btn" id="recent" aria-label="حركاتي">${I.log}</button><button class="icon-btn" id="lo" aria-label="خروج">${I.logout}</button></header>
    <div id="qbar"></div>
    <main id="main"><div class="empty">لحظة…</div></main></div>`;
  $('#lo').onclick = async () => {
    if (!await confirmBox('تسجيل خروج؟', 'خروج')) return;
    API.staffLogout(S.staff.token); store.del('mk-staff'); store.del('mk-staff-items'); S.staff = null; S.mode = null;
    try { if (await API.session()) { history.replaceState(null, '', location.pathname + '#/home'); return await startOwner(); } } catch { /* ignore */ }
    go('#/staff-login');
  };
  $('#recent').onclick = staffRecent;
  queueBar();
  // نجيب المواد (أو نستخدم المحفوظة إذا ماكو نت)
  try { S.sItems = await API.staffItems(S.staff.token); store.set('mk-staff-items', S.sItems); }
  catch (e) { if (e.expired) return staffExpired(); if (!S.sItems.length) { $('#main').innerHTML = `<div class="err">${esc(e.message)}</div>`; return; } }
  applyQueueToStock();
  const drawGrid = () => {
    const cats = [...new Set(S.sItems.map(i => i.category))];
    const q = sQ.trim();
    const list = S.sItems.filter(i => (!sCat || i.category === sCat) && (!q || i.name.includes(q)));
    $('#main').innerHTML = `<div class="stack">
      <button class="btn block scan-big" id="sscan">📷 مسح باركود</button>
      <div class="seg">${['out', 'waste', ...(roleIn ? ['in'] : [])].map(t => `<button class="${t} ${sType === t ? 'on' : ''}" data-t="${t}">${TYPE[t].t}</button>`).join('')}</div>
      <div class="search">${I.search}<input class="input" id="q" placeholder="دوّر على مادة…" value="${esc(sQ)}" autocomplete="off"></div>
      ${cats.length > 1 ? `<div class="chips"><button class="chip ${!sCat ? 'on' : ''}" data-c="">الكل</button>${cats.map(c => `<button class="chip ${sCat === c ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
      <div class="tiles">${list.map(i => { const st = +i.stock <= 0 ? 'zero' : (+i.min_qty > 0 && +i.stock <= +i.min_qty ? 'low' : ''); return `<button class="tile ${st}" data-i="${i.id}"><b>${esc(i.name)}</b><span><span class="num">${fmt(i.stock)}</span> ${esc(i.unit)}</span></button>`; }).join('') || '<div class="empty">ماكو مواد</div>'}</div>
    </div>`;
    $$('[data-t]').forEach(b => b.onclick = () => { sType = b.dataset.t; drawGrid(); });
    $$('[data-c]').forEach(b => b.onclick = () => { sCat = b.dataset.c; drawGrid(); });
    const qi = $('#q'); qi.oninput = () => { sQ = qi.value; const p = qi.selectionStart; drawGrid(); const n = $('#q'); n.focus(); n.setSelectionRange(p, p); };
    $$('[data-i]').forEach(b => b.onclick = () => qtySheet(S.sItems.find(i => i.id === b.dataset.i)));
    $('#sscan').onclick = async () => { const c = await scanBarcode(); if (c) staffCode(c); };
  };
  const staffCode = c => {
    const it = findByCode(S.sItems, c);
    if (it) qtySheet(it, '1'); else { toast(`الباركود ${c} مو مربوط بأي مادة. بلّغ المدير`, 'danger'); if (navigator.vibrate) navigator.vibrate([100, 60, 100]); }
  };
  wedgeFn = c => { if (S.mode === 'staff' && !$('.backdrop')) staffCode(c); };
  drawGrid();
  staffHome.redraw = drawGrid;
  if (sub === 'item' && args[1]) {
    const it = S.sItems.find(i => i.id === args[1]);
    history.replaceState(null, '', '#/s');
    if (it) qtySheet(it, '1'); else toast('المادة غير موجودة', 'danger');
  }
}
function qtySheet(it, init) {
  let v = init || '', reason = '';
  const type = sType;
  sheet(`<h3>${TYPE[type].t}: ${esc(it.name)}</h3>
    <p class="muted small center" style="margin:-8px 0 0">الموجود: <span class="num">${fmt(it.stock)}</span> ${esc(it.unit)}</p>
    <div class="qty-display"><b class="num" id="qv">0</b><span>${esc(it.unit)}</span></div>
    <div class="chips" style="justify-content:center;margin-bottom:10px">${[0.5, 1, 2, 5, 10].map(n => `<button class="chip" data-add="${n}">${n}</button>`).join('')}</div>
    <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="${n}">${n}</button>`).join('')}<button data-k=".">.</button><button data-k="0">0</button><button data-k="del" aria-label="مسح">⌫</button></div>
    <div style="margin:14px 0 6px;font-weight:600;font-size:14px">السبب</div>
    <div class="chips">${REASONS[type].map(r => `<button class="chip" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>
    <button class="btn block" id="go" style="margin-top:16px;min-height:56px;font-size:18px">تأكيد ${TYPE[type].t}</button>`, el => {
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
    $('#go', el).onclick = async () => {
      const qty = +v;
      if (!(qty > 0)) { toast('اكتب الكمية', 'danger'); return; }
      const btn = $('#go', el); btn.disabled = true; btn.textContent = 'لحظة…';
      const m = { client_id: uuid(), item_id: it.id, type, qty, reason, at: Date.now(), name: it.name, unit: it.unit };
      try {
        await API.staffMove(S.staff.token, m);
        it.stock = +it.stock + (type === 'in' ? qty : -qty);
        store.set('mk-staff-items', S.sItems);
        closeSheet(); toast(`انسجل ✓ ${TYPE[type].t} ${fmt(qty)} ${it.unit} ${it.name}`, 'ok');
        if (navigator.vibrate) navigator.vibrate(60);
        staffHome.redraw && staffHome.redraw();
      } catch (e) {
        if (e.expired) { closeSheet(); return staffExpired(); }
        if (e.network || !navigator.onLine) {
          S.queue.push(m); store.set('mk-queue', S.queue);
          it.stock = +it.stock + (type === 'in' ? qty : -qty);
          closeSheet(); toast('ماكو إنترنت — انحفظت وراح تنرسل أول ما يرجع النت', '');
          queueBar(); staffHome.redraw && staffHome.redraw();
        } else { btn.disabled = false; btn.textContent = 'تأكيد ' + TYPE[type].t; toast(e.message, 'danger'); }
      }
    };
  });
}
async function staffRecent() {
  sheet(`<h3>آخر حركاتي</h3><div id="rl"><div class="empty">لحظة…</div></div>`);
  try {
    const list = await API.staffRecent(S.staff.token);
    const q = S.queue.map(m => ({ item_name: m.name, unit: m.unit, type: m.type, qty: m.type === 'in' ? m.qty : -m.qty, reason: (m.reason ? m.reason + ' · ' : '') + 'بانتظار الإنترنت', created_at: m.at }));
    const rows = [...q, ...list];
    $('#rl') && ($('#rl').innerHTML = `<div class="list">${rows.length ? rows.map(m => moveRow({ ...m, items: { name: m.item_name, unit: m.unit }, actor_name: '' })).join('') : '<div class="empty">ماكو حركات بعد</div>'}</div>`);
  } catch (e) { $('#rl') && ($('#rl').innerHTML = `<div class="err">${esc(e.message)}</div>`); }
}
function queueBar() {
  const el = $('#qbar'); if (!el) return;
  el.innerHTML = S.queue.length ? `<div class="offline-bar">⏳ ${S.queue.length} حركة بانتظار الإنترنت — راح تنرسل تلقائياً</div>` : (!navigator.onLine ? '<div class="offline-bar">ماكو إنترنت — تگدر تكمل والحركات تنحفظ</div>' : '');
}
function applyQueueToStock() {
  S.queue.forEach(m => { const it = S.sItems.find(i => i.id === m.item_id); if (it) it.stock = +it.stock + (m.type === 'in' ? m.qty : -m.qty); });
}
let flushing = false;
async function flushQueue() {
  if (flushing || !S.queue.length || !S.staff || !navigator.onLine) return;
  flushing = true;
  try {
    while (S.queue.length) {
      const m = S.queue[0];
      const late = Date.now() - m.at > 120000;
      try {
        await API.staffMove(S.staff.token, { ...m, note: late ? 'انسجلت بدون إنترنت الساعة ' + timeStr(m.at) : null });
      } catch (e) {
        if (e.network) break;
        if (e.expired) { staffExpired(); break; }
        toast(`ما انسجلت حركة ${m.name}: ${e.message}`, 'danger');
      }
      S.queue.shift(); store.set('mk-queue', S.queue);
    }
    if (!S.queue.length) toast('انرسلت كل الحركات المحفوظة ✓', 'ok');
  } finally { flushing = false; queueBar(); }
}
window.addEventListener('online', () => { queueBar(); flushQueue(); });
window.addEventListener('offline', queueBar);
setInterval(flushQueue, 30000);

/* ================= التشغيل ================= */
async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const qInv = new URLSearchParams(location.search).get('invite');
  if (qInv) { store.set('mk-invite', qInv.toUpperCase()); history.replaceState(null, '', location.pathname + '#/signup'); }
  const qCode = new URLSearchParams(location.search).get('r');
  if (qCode) { store.set('mk-code', qCode.toUpperCase()); history.replaceState(null, '', location.pathname + '#/staff-login'); }
  if (S.staff) { S.mode = 'staff'; flushQueue(); return render(); }
  let started = false;
  API.onAuth((ev) => {
    if (ev === 'PASSWORD_RECOVERY') {
      setTimeout(() => sheet(`<h3>اكتب كلمة سر جديدة</h3><form class="stack" id="pr"><input class="input" type="password" id="np" minlength="6" dir="ltr" autocomplete="new-password"><button class="btn block" id="pg">حفظ</button></form>`, el => {
        $('#pr', el).onsubmit = e => { e.preventDefault(); if ($('#np').value.length < 6) return toast('6 أحرف أو أكثر', 'danger'); busy($('#pg'), async () => { await API.updatePassword($('#np').value); closeSheet(); toast('انحفظت كلمة السر ✓', 'ok'); }); };
      }), 600);
    }
  });
  try {
    if (/access_token=|error_description=/.test(location.hash)) await new Promise(r => setTimeout(r, 400));
    const s = await API.session();
    if (s) { started = true; if (/access_token=/.test(location.hash)) history.replaceState(null, '', location.pathname + '#/home'); return await startOwner(); }
  } catch (e) { /* ignore */ }
  if (!started) render();
}
navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.type === 'open' && e.data.url) location.hash = e.data.url.split('#')[1] || '/alerts'; });
boot();
})();
