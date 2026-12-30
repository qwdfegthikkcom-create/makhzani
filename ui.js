/* مخزني — أدوات الواجهة المشتركة بين تطبيق المطاعم (app.js) ولوحة الإدارة (panel/panel.js) */
(function () {
'use strict';
// ما يشتغل داخل إطار بموقع ثاني، حتى محد يخدع المستخدم بأزرار مخفية (احتياط ويه X-Frame-Options بملف _headers)
if (window.top !== window.self) {
  document.body.innerHTML = '<p style="padding:24px;text-align:center"><a href="./" target="_blank" rel="noopener">افتح مخزني بصفحة لحاله</a></p>';
  throw new Error('مخزني ما يشتغل داخل إطار');
}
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
// الأرقام العربية والفارسية تنقبل، لأن كيبورد الموبايل يكتبها
const latin = s => String(s ?? '').replace(/[٠-٩۰-۹]/g, d => d.charCodeAt(0) & 15);
// رقم الموبايل بشكل واحد: 07xxxxxxxxx، أو الدولي مثل ما هو. فارغ إذا غلط
function phoneNo(s) {
  const d = latin(s).replace(/[^\d+]/g, '').replace(/^(\+|00)?9640?/, '0').replace(/^(7\d{9})$/, '0$1');
  return /^07\d{9}$/.test(d) || (!/^07/.test(d) && /^\+?\d{10,15}$/.test(d)) ? d : '';
}
// الإيميل الغلط يرجّعه Google لإيميل مخزني، وصاحبه ما يوصله الرمز. فنگوله قبل الإرسال. فارغ إذا الإيميل زين
const MAIL_TYPOS = {
  'gmail.com': /^((gmial|gmai|gmil|gmal|gamil|gnail|gmaill|gmaii|ggmail|gemail)\.com|gmail\.(co|con|cm|cmo|om|comm|vom|cim))$/,
  'hotmail.com': /^((hotmial|hotmai|hotmil|hotmal|hotmaill|homail)\.com|hotmail\.(co|con|cm|cmo|comm))$/,
  'yahoo.com': /^((yaho|yahooo|yhoo|yahho)\.com|yahoo\.(con|cm|cmo|comm))$/,
  'outlook.com': /^((outlok|outloo|oulook|outllok)\.com|outlook\.(co|con|cm|cmo|comm))$/,
  'icloud.com': /^((iclod|icoud|icluod|iclould)\.com|icloud\.(co|con|cm|cmo|comm))$/,
};
function emailError(v) {
  if (!v) return 'اكتب إيميلك';
  const [, name, host] = String(v).toLowerCase().match(/^([a-z0-9._%+'-]+)@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/) || [];
  if (!host || /^\.|\.\.|\.$/.test(name)) return 'الإيميل مكتوب غلط. اكتبه بدون فراغات ولا رموز، مثل name@gmail.com';
  const right = Object.keys(MAIL_TYPOS).find(k => MAIL_TYPOS[k].test(host));
  if (right) return `تقصد \u2068${name}@${right}\u2069؟ صلّح الإيميل`;
  if (host === 'gmail.com' && !/^[a-z0-9.]+(\+.*)?$/.test(name)) return 'هذا مو إيميل Gmail صحيح. إيميلات Gmail بيها أحرف إنگليزية وأرقام ونقاط بس';
  return '';
}
const waLink = (phone, text) => `https://wa.me/${phone.replace(/^0(?=7\d{9}$)/, '964').replace(/\D/g, '')}${text ? '?text=' + encodeURIComponent(text) : ''}`;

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

const daysText = n => n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : `${n} ${n > 2 && n < 11 ? 'أيام' : 'يوم'}`;
const TYPE = {
  in: { t: 'استلام', verb: 'استلم', cls: 'mv-in', sign: '+' },
  out: { t: 'سحب', verb: 'سحب', cls: 'mv-out', sign: '−' },
  waste: { t: 'تالف', verb: 'سجّل تالف', cls: 'mv-waste', sign: '−' },
  adjust: { t: 'تسوية جرد', verb: 'تسوية', cls: 'mv-adjust', sign: '' },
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
  truck: svg('<path d="M3 6h11v10H3zM14 9h4l3 4v3h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>'),
  cart: svg('<path d="M3 4h2l2.5 11h10L20 7H6"/><circle cx="9" cy="19.5" r="1.5"/><circle cx="16.5" cy="19.5" r="1.5"/>'),
  pot: svg('<path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M2 10h20M9 3v3M15 3v3"/>'),
  swap: svg('<path d="M4 8h14M14 4l4 4-4 4"/><path d="M20 16H6M10 12l-4 4 4 4"/>'),
  card: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>'),
  hand: svg('<path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5v-6a1.5 1.5 0 0 1 3 0V11M14 10.5v-4a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7c-2.6 0-4-1.2-5.3-3.4L2.9 14a1.5 1.5 0 0 1 2.6-1.5L8 15"/>'),
  net: svg('<path d="M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 7l12-4v4M16 13.5h.01"/>'),
  sale: svg('<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
  gift: svg('<path d="M4 11v10h16V11M2 7h20v4H2zM12 7v14"/><path d="M12 7S10.5 2 7.5 2.5 6.5 7 12 7ZM12 7s1.5-5 4.5-4.5S17.5 7 12 7Z"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  shield: svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/>'),
  qr: svg('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>'),
  logout: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>'),
  trash: svg('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>'),
  edit: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z"/>'),
  send: svg('<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4Z"/>'),
  warn: svg('<path d="M12 3 2 20h20Z"/><path d="M12 10v4M12 17v.01"/>'),
  chat: svg('<path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5Z"/>'),
  mail: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 8 8 6 8-6"/>'),
  share: svg('<path d="M12 15V3M8 7l4-4 4 4"/><path d="M7 11H5v10h14V11h-2"/>'),
  help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 16.7v.1"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  dots: svg('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
  dotsV: svg('<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>'),
  lines: svg('<path d="M4 7h16M4 12h16M9 17h11"/>'),
  addbox: svg('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>'),
  phone: svg('<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>'),
};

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
// المتصفح (وخصوصاً الآيفون) ما يسمح بالصوت إلا بعد أول لمسة، فنجهزه وياها. وبين رنة ورنة نوقفه حتى ما يصرف بطارية
let audio = null, armed = false;
const quiet = () => { clearTimeout(quiet.t); quiet.t = setTimeout(() => audio.suspend().catch(() => {}), 2500); };
function wakeAudio() {
  if (armed && audio.state !== 'interrupted') return; // interrupted: الآيفون قطعه بمكالمة أو قفل شاشة
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume().then(() => { armed = true; quiet(); }, () => {});
  } catch { /* ignore */ }
}
['click', 'touchend', 'keydown'].forEach(ev => addEventListener(ev, wakeAudio, { capture: true, passive: true }));
async function beep(sev) {
  if (navigator.vibrate) navigator.vibrate(sev === 'danger' ? [200, 100, 200] : 120);
  try {
    if (!audio) return; // بعده ما لمس الشاشة
    await Promise.race([audio.resume(), new Promise(ok => setTimeout(ok, 800))]);
    if (audio.state !== 'running') return;
    quiet();
    (sev === 'danger' ? [880, 660, 880, 660, 880] : [784, 1047, 1319]).forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'triangle'; o.frequency.value = f; o.connect(g); g.connect(audio.destination);
      const t = audio.currentTime + 0.03 + i * 0.18;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.start(t); o.stop(t + 0.32);
    });
  } catch { /* ignore */ }
}
function sheet(html, onMount) {
  closeSheet();
  const root = $('#sheet-root');
  root.innerHTML = `<div class="backdrop"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div></div>`;
  const bd = $('.backdrop', root);
  bd.addEventListener('click', e => { if (e.target === bd) closeSheet(); });
  const first = $('input:not([type=hidden]),select,textarea', root);
  if (first && !('ontouchstart' in window)) setTimeout(() => { if (!root.contains(document.activeElement)) first.focus(); }, 60);
  onMount && onMount($('.sheet', root));
}
const loaded = {};
function loadScript(src, bad = 'ما انحملت أداة الباركود، تأكد من النت') {
  return loaded[src] || (loaded[src] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.onload = res;
    s.onerror = () => { delete loaded[src]; rej(new Error(bad)); };
    document.head.appendChild(s);
  }));
}
// رمز QR: رسم للشاشة، أو صورة PNG للحفظ
const qrMake = text => { const q = window.qrcode(0, 'M'); q.addData(text); q.make(); return q; };
const qrSvg = text => qrMake(text).createSvgTag({ cellSize: 6, margin: 2, scalable: true });
function qrPng(text) {
  const q = qrMake(text), n = q.getModuleCount(), k = Math.ceil(800 / (n + 8)), c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = c.height = (n + 8) * k;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect((j + 4) * k, (i + 4) * k, k, k);
  return new Promise(res => c.toBlob(res, 'image/png'));
}
function closeSheet() { $('#sheet-root').innerHTML = ''; }
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

function confirmBox(text, yes = 'تأكيد', danger = false, more = '', no = 'إلغاء') {
  return new Promise(res => {
    sheet(`<h3>${esc(text)}</h3>${more ? `<p class="muted" style="margin-top:-4px">${esc(more)}</p>` : ''}<div class="row2"><button class="btn ghost" data-v="0">${esc(no)}</button><button class="btn ${danger ? 'danger' : 'dark'}" data-v="1">${esc(yes)}</button></div>`,
      el => $$('button', el).forEach(b => b.onclick = () => { closeSheet(); res(b.dataset.v === '1'); }));
  });
}
async function busy(btn, fn) {
  const t = btn?.innerHTML; if (btn) { btn.disabled = true; btn.innerHTML = 'لحظة…'; }
  try { return await fn(); }
  catch (e) {
    if (e.expired && UI.onExpired) return UI.onExpired();
    toast(e.message || 'صار خطأ', 'danger');
  }
  finally { if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = t; } }
}
// فرق السعر عن قبله: ▲ 20%. أقل من 1% ما ينحسب
function priceDiff(old, now) {
  const d = +old > 0 && +now > 0 ? (now / old - 1) * 100 : 0;
  return Math.abs(d) < 1 ? '' : `<b class="num ${d > 0 ? 'diff-neg' : 'diff-pos'}">${d > 0 ? '▲' : '▼'} ${Math.round(Math.abs(d))}%</b>`;
}
function notifRow(n) {
  return `<button class="row ${n.is_read ? '' : 'unread'}" data-n="${n.id}" data-k="${esc(n.kind)}"><span class="dot ${n.severity}"></span><div class="main"><b>${esc(n.title)}</b><span style="white-space:pre-line">${esc(n.body)}</span></div><div class="end"><span class="small muted">${ago(n.created_at)}</span></div></button>`;
}
// act: زر يطلع بآخر السطر
// النقل ينسجل سحب من مخزن واستلام بالثاني، بس يطلع باسمه
const isShift = m => !!m.transfer_id || /^نقل /.test(m.reason || '');
const moveName = m => m.type === 'adjust' && m.reversal_of ? 'تصحيح' : isShift(m) ? 'نقل' : (TYPE[m.type] || TYPE.out).t;
function moveRow(m, clickable, act = '') {
  const fix = m.type === 'adjust' && m.reversal_of;
  const ty = fix ? { cls: 'mv-adjust' } : (TYPE[m.type] || TYPE.out);
  const q = Math.abs(+m.qty);
  const sign = m.type === 'adjust' ? (+m.qty > 0 ? '+' : '−') : ty.sign;
  const tag = m.reversed_by ? ' <span class="pill warn">مُصححة</span>' : '';
  const open = clickable ? `<button class="row" data-mv="${m.id}">` : '<div class="row" style="cursor:default">';
  const close = clickable ? '</button>' : '</div>';
  return `${open}<div class="main"><b>${m.items ? esc(m.items.name) + ' · ' : ''}<span class="${ty.cls}">${moveName(m)}</span>${tag}</b>
    <span>${esc(m.actor_name || '—')}${!fix && isShift(m) ? ' · ' + esc((m.note || m.reason).replace(/^نقل /, '')) : `${m.reason && !fix ? ' · ' + esc(m.reason) : ''}${m.note ? ' · ' + esc(m.note) : ''}`}</span></div>
    <div class="end"><b class="num ${ty.cls}" ${m.reversed_by ? 'style="text-decoration:line-through;opacity:.6"' : ''}>${sign}${fmt(q)} ${m.items ? `<small>${esc(m.items.unit)}</small>` : ''}</b><span class="small muted">${ago(m.created_at)}</span></div>${act}${close}`;
}

/* ================= التثبيت وإشعارات الموبايل (Push) ================= */
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), isAndroid = /android/i.test(navigator.userAgent);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// الموقع انتقل لدومين خاص. الرابط القديم وwww يحوّلون لحالهم، وإذا بعده بيه دخول أو حركات ما انرسلت يبقى يشتغل ويطلع شريط بس
const moved = location.hostname.endsWith('.github.io') || location.hostname === 'www.makhzani.app', inPanel = location.pathname.includes('/panel/');
const newUrl = () => 'https://makhzani.app/' + (inPanel ? 'panel/' : '') + location.search + location.hash;
if (moved) {
  const waiting = () => !inPanel && ['mk-queue', 'mk-failed'].some(k => store.get(k, []).length);
  const inUse = (inPanel ? ['mk-panel-auth'] : ['mk-auth', 'mk-staff', 'mk-otp']).some(k => store.get(k)) || waiting();
  if (!inUse && !standalone() && navigator.onLine) location.replace(newUrl());
  else {
    document.body.insertAdjacentHTML('afterbegin', `<div class="note warn moved" id="moved"><div class="banner"><span><b>مخزني صار على رابط جديد: makhzani.app</b><br>
      <span class="small">سجّل دخول هناك مرة وحدة، وضيفه لشاشة الموبايل من جديد.</span></span><button type="button" class="btn sm" id="moved-go">افتحه</button></div></div>`);
    $('#moved-go').onclick = () => !inPanel && store.get('mk-queue', []).length ? toast('اكو حركات بعدها ما انرسلت من هذا الجهاز. خليها تنرسل أول، وبعدها انتقل.', 'danger') : location.assign(newUrl());
  }
}
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });
function installCard(name = 'مخزني') {
  if (standalone()) return '';
  return `<div class="card stack"><h2 style="font-size:17px">${I.phone} نزّل ${name} على الموبايل</h2>
    <p class="small muted" style="margin:0">يصير أيقونة بالشاشة مثل أي تطبيق، وتوصلك الإشعارات بصوت.</p>
    <button type="button" class="btn dark" data-install="${esc(name)}">${deferredInstall ? 'تثبيت التطبيق' : 'وريني الخطوات'}</button></div>`;
}
// متصفح داخل إنستغرام أو فيسبوك أو تيك توك: ما بيه لا تثبيت ولا إشعارات
const inApp = /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Bytedance|Snapchat|; wv\)/i.test(navigator.userAgent);
function installSheet(name) {
  const step = (icon, t, more) => `<li><span class="step-ic">${icon}</span><div><b>${t}</b>${more ? `<span>${more}</span>` : ''}</div></li>`, ic = i => `<span class="ic-in">${i}</span>`;
  const done = '<button type="button" class="btn ghost block" id="in-x" style="margin-top:10px">تمام</button>';
  if (inApp) {
    const real = isIOS ? 'سفاري' : 'كروم';
    return sheet(`<h3>افتحه ب${real} أول</h3><p class="muted" style="margin-top:-4px">إنت فاتح الموقع من داخل تطبيق ثاني، وهنا ما تشتغل الإشعارات.</p>
      <ol class="how">${step(I.share, 'انسخ الرابط', 'بالزر الجوه.')}${step(I.box, `افتح ${real} والصقه بمكان العنوان`)}${step(I.phone, 'ارجع لهاي الصفحة هناك', 'وامشي على باقي الخطوات.')}</ol>
      <button type="button" class="btn block" id="in-copy" style="margin-top:14px">نسخ الرابط</button>${done}`, el => {
      $('#in-x', el).onclick = closeSheet;
      $('#in-copy', el).onclick = async () => {
        const ref = !inPanel && store.get('mk-ref', ''), url = location.origin + location.pathname + (ref ? '?i=' + ref : '');
        try { await navigator.clipboard.writeText(url); toast('انتسخ الرابط ✓', 'ok'); } catch { prompt((window.MKI18N?.tr || String)('انسخ الرابط:'), url); }
      };
    });
  }
  const last = step(I.box, `افتح ${esc(name)} من الأيقونة الجديدة`, 'مو من المتصفح. إذا طلب منك، سجّل دخول مرة ثانية.')
    + step(I.bell, 'اضغط "تشغيل" وبعدها "سماح"', 'تلگاه بالشريط الأصفر فوگ.');
  // مكان "مشاركة" بسفاري الآيفون يتغير: 27 الثلاث خطوط، 26 النقاط الثلاث، وقبلهم زر ظاهر
  const ver = +(/iPhone.*Version\/(\d+)/.exec(navigator.userAgent) || [])[1] || 0, visible = `إذا زر المشاركة ${ic(I.share)} ظاهر عندك، اضغطه مباشرة.`;
  const ios = () => `<ol class="how">${ver >= 27 ? step(I.lines, 'اضغط الثلاث خطوط يم العنوان، وبعدها "مشاركة"', visible)
    : ver === 26 ? step(I.dots, 'اضغط النقاط الثلاث يم العنوان، وبعدها "مشاركة"', visible)
    : step(I.share, 'بسفاري، اضغط زر المشاركة', `هذا شكله، وتلگاه جوه أو يم العنوان. إذا ما تشوفه، اضغط الثلاث خطوط ${ic(I.lines)} أو النقاط الثلاث ${ic(I.dots)} يم العنوان، وتلگاه بيها.`)}
    ${step(I.addbox, 'اختار "إضافة إلى الصفحة الرئيسية"', 'انزل بالقائمة لجوه حتى تلگاها. إذا ما طلعت، اضغط "عرض المزيد". ممكن اسمها عندك "إضافة إلى الشاشة الرئيسية".')}
    ${step(I.check, 'اضغط "إضافة" فوگ', 'إذا شفت خيار "فتح كتطبيق ويب"، خليه شغال.')}${last}</ol>`;
  const android = () => isAndroid && deferredInstall ? `<button type="button" class="btn block" id="in-go" style="margin-bottom:14px">${I.phone} تثبيت التطبيق</button><ol class="how">${last}</ol>`
    : `<ol class="how">${step(I.dotsV, 'بكروم، اضغط النقاط الثلاث فوگ', 'إذا فاتحه بمتصفح ثاني، افتحه بكروم أول.')}
    ${step(I.addbox, 'اختار "إضافة إلى الشاشة الرئيسية"', 'أو "تثبيت التطبيق"، نفس الشي.')}${step(I.check, 'اضغط "تثبيت"', 'إذا طلعلك خيار "اختصار"، لا تختاره.')}${last}</ol>`;
  let dev = isIOS ? 'ios' : isAndroid ? 'android' : '';
  sheet(`<h3>ضيف ${esc(name)} لشاشة الموبايل</h3><p style="margin:-4px 0 8px" id="in-q"><b>شنو نوع جهازك؟</b></p>
    <div class="seg" role="group" aria-labelledby="in-q" style="margin-bottom:16px"><button type="button" data-dev="ios">آيفون</button><button type="button" data-dev="android">أندرويد</button></div>
    <div id="in-steps"></div>${done}`, el => {
    const draw = () => {
      $$('[data-dev]', el).forEach(b => { b.classList.toggle('on', b.dataset.dev === dev); b.setAttribute('aria-pressed', b.dataset.dev === dev); });
      $('#in-steps', el).innerHTML = dev ? (dev === 'ios' ? ios() : android()) : '';
      $('#in-go', el) && ($('#in-go', el).onclick = () => { const d = deferredInstall; deferredInstall = null; closeSheet(); d?.prompt(); });
    };
    $$('[data-dev]', el).forEach(b => b.onclick = () => { dev = b.dataset.dev; draw(); });
    $('#in-x', el).onclick = closeSheet; draw();
  });
}
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-install]'); if (!b) return;
  if (moved) return $('#moved-go')?.click(); // التثبيت يصير على الرابط الجديد
  if (deferredInstall && !isAndroid) { deferredInstall.prompt(); deferredInstall = null; } else installSheet(b.dataset.install); // الحاسبة تثبّت مباشرة
});
function b64ToU8(b64) {
  const pad = '='.repeat((4 - b64.length % 4) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
// الـService Worker مال هذا التطبيق بالذات: serviceWorker.ready ممكن يرجع مال التطبيق الثاني، لأن اللوحة داخل مجلد الموقع
async function swReady() {
  const r = await navigator.serviceWorker.register('sw.js'), w = r.installing || r.waiting;
  if (!r.active && w) await new Promise(res => w.addEventListener('statechange', () => /^(activated|redundant)$/.test(w.state) && res()));
  return r;
}
// flag: مفتاح "الإشعارات شغالة" لهذا المستخدم، save: يحفظ الجهاز بالسيرفر، text: نصوص التطبيق، test: تجربة من السيرفر بدل المحلية
function makePush({ flag, save, text, onChange, test }) {
  // تجربة الإشعار تطلع مرة وحدة على كل جهاز وتختفي: من يضغطها، أو بالفتحة الجاية للتطبيق. 1 انعرضت، 2 انضغطت
  const TRIED = 'mk-push-tried' + location.pathname; let showing = false;
  function state() {
    if (inApp || (isIOS && !standalone())) return 'install';
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    if (Notification.permission === 'granted' && store.get(flag(), false)) return 'on';
    return 'off';
  }
  // always: true بصفحة التنبيهات، و'set' بالإعدادات: هناك تبقى الحالة وشرح الصوت حتى بعد التجربة
  function banner(always) {
    const st = state(), tried = store.get(TRIED, 0);
    if (st === 'on' && always && !tried) { showing = true; store.set(TRIED, 1); }
    if (st === 'on') return always === 'set' || always && tried < 2 && showing ? `<div class="note" style="margin-bottom:12px">✅ إشعارات الموبايل شغالة على هذا الجهاز ${tried < 2 ? `<button type="button" class="btn ghost sm" id="push-test" ${always === 'set' ? 'data-only' : ''} style="margin-top:8px">جرّب إشعار</button>` : ''}
      <details class="small" style="margin-top:8px"><summary>توصل بدون صوت؟</summary>${isIOS ? `إعدادات الآيفون ← الإشعارات ← ${text.app} ← شغّل "الأصوات". وتأكد الموبايل مو على الصامت.` : `اضغط ضغطة طويلة على أيقونة ${text.app} ← معلومات التطبيق ← الإشعارات، واختار مع صوت. وتأكد الموبايل مو على الصامت.`}</details></div>` : '';
    const box = (cls, html) => `<div class="note ${cls}" style="margin-bottom:12px">${html}</div>`;
    if (st === 'install') return box('warn', `<div class="banner"><span><b>خلي التنبيهات توصلك بصوت</b><br><span class="small">ضيف ${text.app} لشاشة الموبايل أول.${text.alt || ''}</span></span><button type="button" class="btn sm" data-install="${text.app}">وريني</button></div>`);
    if (st === 'denied') return box('bad', isIOS ? `الإشعارات مقفولة. افتح إعدادات الآيفون ← الإشعارات ← ${text.app} ← شغّل "السماح بالإشعارات".` : 'الإشعارات مقفولة لهذا الموقع. افتح إعدادات المتصفح ← الإشعارات ← اسمح لـ مخزني.');
    if (st === 'unsupported') return always ? box('', 'هذا المتصفح ما يدعم الإشعارات. استخدم كروم على الأندرويد أو سفاري على الآيفون (بعد الإضافة للشاشة الرئيسية).') : '';
    return box('warn', `<div class="banner"><span><b>شغّل إشعارات الموبايل</b><br><span class="small">${text.why}</span></span><button type="button" class="btn sm" id="push-on">${I.bell} تشغيل</button></div>`);
  }
  function bind(el = document) {
    const go = $('#push-on', el), tryIt = $('#push-test', el);
    go && (go.onclick = () => busy(go, async () => { await enable(); onChange(); }));
    tryIt && (tryIt.onclick = () => busy(tryIt, async () => {
      if (test) await test();
      else await (await swReady()).showNotification('📦 تجربة: ' + text.app, { body: text.test, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', dir: 'rtl', lang: 'ar', tag: 'test' });
      store.set(TRIED, 2); (tryIt.matches('[data-only]') ? tryIt : tryIt.closest('.note')).remove();
    }));
  }
  async function keep(sub) {
    const j = sub.toJSON();
    await save({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth });
    store.set(flag(), true);
  }
  async function enable() {
    if (await Notification.requestPermission() !== 'granted') throw new Error('لازم توافق على الإشعارات حتى توصلك');
    const r = await swReady(), key = await API.vapidKey();
    if (!key) throw new Error('الإشعارات مو جاهزة بعد، حاول بعد دقيقة');
    store.del(TRIED); // شغّلها من جديد، فيگدر يجربها مرة ثانية
    await keep(await r.pushManager.getSubscription() || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(key) }));
    toast(text.done, 'ok');
  }
  // كل ما ينفتح التطبيق نتأكد إن الجهاز بعده مسجل
  async function sync() {
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || Notification.permission !== 'granted') return;
      const sub = await (await swReady()).pushManager.getSubscription();
      if (sub) await keep(sub); else store.del(flag());
    } catch { /* ignore */ }
  }
  async function off() {
    try { const sub = 'serviceWorker' in navigator && await (await swReady()).pushManager?.getSubscription(); if (sub) await API.removePush(sub.endpoint); } catch { /* ignore */ }
    store.del(flag());
  }
  return { banner, bind, sync, off, state };
}

/* ---------- الميزات اللي يشغلها ويوقفها صاحب المنصة ----------
   pages: صفحاتها بتطبيق المطاعم. needs: ما تشتغل بدونها (نفس private.has_feature). المنع نفسه بالسيرفر */
const FEATURES = [
  { k: 'recipes', t: 'الوصفات وكلفة الأكل', d: 'شكد تكلف كل أكلة', pages: ['recipes', 'recipe'] },
  { k: 'sales', t: 'المبيعات', d: 'تسجيل البيع، من المدير ومن الموظف', pages: ['sales', 'sale', 'deduct'], needs: ['recipes'] },
  { k: 'profit', t: 'الربح الصافي', d: 'الإيجار والرواتب والمصاريف', pages: ['profit'], needs: ['recipes', 'sales'] },
  { k: 'spoil', t: 'أكل خربان', d: 'الأكلة الجاهزة اللي تخرب', pages: ['spoil'], needs: ['recipes', 'sales'] },
  { k: 'purchases', t: 'الموردين والفواتير', d: 'الفواتير والدفعات والديون', pages: ['suppliers', 'supplier', 'invoice'] },
  { k: 'scan', t: 'قراءة الفاتورة من الصورة', d: 'تكلفك فلوس عن كل فاتورة', pages: [], needs: ['purchases'] },
  { k: 'order', t: 'قائمة الطلب', d: 'النواقص تندز للمورد بالواتساب', pages: ['order'] },
  { k: 'count', t: 'الجرد وكشف النقص', d: 'مقارنة الموجود بالمفروض', pages: ['count', 'counted'] },
  { k: 'forecast', t: 'توقع كم يوم تكفي المادة', d: 'يطلع بصفحة المادة وبملخص اليوم', pages: [] },
  { k: 'requests', t: 'طلبات المطبخ', d: 'الموظف يطلب والمدير يوافق', pages: ['requests'] },
  { k: 'photos', t: 'صور المواد', d: 'صورة لكل مادة', pages: [] },
  { k: 'reports', t: 'التقارير', d: 'المصروف والتالف وأكثر المواد', pages: ['reports'] },
  { k: 'branches', t: 'كل الفروع', d: 'مقارنة الفروع بصفحة وحدة', pages: ['branches'] },
  { k: 'transfer', t: 'النقل بين الفروع', d: 'مواد من فرع لفرع', pages: ['transfer'] },
  { k: 'chat', t: 'مراسلة الإدارة', d: 'المطعم يكتبلك من التطبيق، وتجاوبه من الرسائل', pages: ['chat'] },
];
const featureOn = (off, k) => ![k, ...(FEATURES.find(f => f.k === k).needs || [])].some(x => off?.includes(x));

const UI = { FEATURES, featureOn, $, $$, esc, fmt, money, uuid, store, WHATSAPP, ago, dateStr, timeStr, daysText, TYPE, I, toast, beep, sheet, closeSheet, confirmBox, busy, priceDiff, notifRow, moveRow, moveName, latin, phoneNo, emailError, waLink, isIOS, standalone, installCard, swReady, makePush, loadScript, qrSvg, qrPng, onExpired: null };
window.UI = UI;
})();
