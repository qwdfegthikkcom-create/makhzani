/* مخزني — لغة التطبيق. التطبيق كله مكتوب بالعربي، والكردي طبقة ترجمة فوقه: تترجم اللي ينعرض بالشاشة بس.
   اللي ينحفظ بقاعدة البيانات (الأسباب والوحدات) يبقى عربي، والعربي ما يمر من هنا أبداً.
   يشتغل بالصفحة وبالـService Worker (حتى تنترجم الإشعارات). القاموس بملف ku.js وما ينقرا إلا للي مختار الكردي. */
(root => {
  'use strict';
  const AR = /[\u0621-\u064A]/;
  const UNITS = ['كيلو', 'غرام', 'لتر', 'مل', 'قطعة', 'حبة', 'شريحة', 'كارتون', 'علبة', 'كيس', 'باكيت', 'قنينة', 'صندوق', 'طبقة'];
  const SEP = / · | — | • /;
  const squash = s => s.replace(/\s+/g, ' ').trim();
  let dict = null, back, byWord, cache, done;

  /* ===== القاموس =====
     المفتاح: النص العربي، و{0} {1} مكان الأسماء والأرقام. "الموجود من {0} غير صحيح" */
  // المطابقة بدون regex: كل جزء ثابت ندوّر عليه مرة وحدة من اليسار، فالنص الطويل أو المتكرر ما يعلّق الصفحة.
  // المكان ممكن يكون فارغ، وتروح وياه المسافة اللي يمه. وإذا لازق بكلمة ("دفعة{0}") لازم يبدي بغير حرف، حتى ما يتلخبط بكلمة ثانية
  function match({ lit }, s) {
    const t = ' ' + s + ' ', n = lit.length - 1, got = [];
    if (!t.startsWith(lit[0]) || !t.endsWith(lit[n])) return null;
    let at = lit[0].length;
    for (let i = 1; i <= n; i++) {
      const from = lit[i][0] === ' ' && t[at - 1] === ' ' ? at - 1 : at;
      let to = i === n ? t.length - lit[i].length : t.indexOf(lit[i], at);
      if (to < 0 && t.startsWith(lit[i], from)) to = from;
      if (to < from) return null;
      const x = t.slice(at, Math.max(at, to));
      if (/^\p{L}/u.test(x) && /[\u0621-\u064A]{4,}$|\d$/.test(lit[i - 1])) return null;
      got.push(x); at = to + lit[i].length;
    }
    return got;
  }
  function words(d) {
    dict = d; byWord = new Map(); cache = new Map();
    done = new Set(Object.values(d).filter(v => !Object.hasOwn(d, v))); // نص مترجم انقرا مرة ثانية
    back = new Map([...UNITS, 'عام'].map(u => [d[u], u]));
    for (const key of Object.keys(d)) {
      if (!/\{\d\}/.test(key)) continue;
      // كل قالب مربوط بأطول كلمة كاملة بيه، فما نجرب إلا القوالب اللي كلمتها موجودة بالنص
      const list = key.split(/\{\d\}/).flatMap((p, i, all) => (i ? p.replace(/^[\p{L}\p{N}]+/u, '') : p).replace(i < all.length - 1 ? /[\p{L}\p{N}]+$/u : /$^/, '').match(/[\p{L}\p{N}]+/gu) || []);
      const w = list.sort((a, b) => b.length - a.length)[0] || '', p = { lit: (' ' + key + ' ').split(/\{\d\}/), nth: key.match(/\{\d\}/g), size: key.replace(/\{\d\}|\s/g, '').length - key.match(/\{\d\}/g).length / 10, weak: key.match(/[\u0621-\u064A]/g).length < 4 && !/[^\p{L}\s]/u.test(key.replace(/\{\d\}/g, '')), out: d[key] };
      byWord.has(w) ? byWord.get(w).push(p) : byWord.set(w, [p]);
    }
  }

  /* ===== الترجمة ===== */
  // يرجع الترجمة، أو null إذا النص مو من كلام التطبيق (اسم مادة، ملاحظة)
  // sure: النص أكيد من كلام التطبيق، فتنقبل القوالب القصيرة مثل "من {0}" حتى ويه اسم ما نعرفه
  let deep = 0, seen = new Map();
  function find(s, sure) {
    if (Object.hasOwn(dict, s)) return dict[s];
    if (seen.has(s)) return seen.get(s);
    if (deep > 4 || s.length > 600) return null;
    deep++;
    try { const t = look(s, sure); seen.set(s, t); return t; } finally { if (!--deep) seen = new Map(); }
  }
  function look(s, sure) {
    const list = [...new Set(s.match(/[\p{L}\p{N}]+/gu)), ''].flatMap(w => byWord.get(w) || []).sort((a, b) => b.size - a.size);
    const fits = all => {
      for (const p of list) {
        const got = match(p, s);
        if (!got || got.some(x => x && (!all && SEP.test(x) || p.weak && /، |[()]/.test(x)))) continue;
        if (!p.weak || sure || got.some(x => x && (!AR.test(x) || /^\d/.test(x) || find(squash(x)) !== null))) return p.out.replace(/\{\d\}/g, x => piece(got[p.nth.indexOf(x)])).replace(/ {2,}/g, ' ').trim();
      }
      return null;
    };
    // المكان بالقالب لازم ما يبلع جملة ثانية، فنجرب نقسم قبل ما نسمح بيها
    const whole = fits(false) ?? (SEP.test(s) ? cut(s, /( · | — | • )/) : null) ?? fits(true);
    if (whole !== null) return whole;
    // "4 كيلو لحم غنم"، "لحم غنم 4 كيلو"، "كانون الثاني 2026"، "⚠️ النص"
    let m = s.match(/^([^\p{L}]+?)( ?)(\p{L}[\s\S]*)$/u);
    if (m && /\d/.test(m[1])) {
      const unit = UNITS.find(u => m[3] === u || m[3].startsWith(u + ' ')), rest = unit ? dict[unit] + (m[3] === unit ? '' : ' ' + piece(m[3].slice(unit.length + 1))) : find(m[3]);
      if (rest !== null) return m[1] + m[2] + rest;
    }
    m = s.length < 160 && s.match(/^([\s\S]+?) ([^\p{L}]*\d[^\p{L}]*)(?: ([\p{L}]+))?$/u);
    if (m && (!m[3] || UNITS.includes(m[3]))) {
      const name = find(m[1]);
      if (name !== null || m[3]) return `${name ?? m[1]} ${m[2]}${m[3] ? ' ' + dict[m[3]] : ''}`;
    }
    m = s.match(/^([^\p{L}\d]*)([\s\S]*?)([^\p{L}\d]*)$/u);
    if (m[2] && m[1] + m[3]) { const x = find(m[2]); if (x !== null) return m[1] + x + m[3]; }
    return cut(s, /( - |، | ← |: | \(|\)|\. )/);
  }
  // جمل مركبة: نترجم كل جزء لحاله. بعض الأجزاء مكتوبة بالقاموس ويه النقطة: "· مؤرشفة"
  function cut(s, sep) {
    const parts = s.split(sep); let hit = false;
    if (parts.length < 2) return null;
    const out = parts.map((x, i) => {
      if (i % 2 || !AR.test(x)) return x;
      const t = (parts[i - 1] === ' · ' ? find('· ' + x)?.replace(/^· /, '') : null) ?? find(x) ?? (parts[i + 1] === '. ' ? find(x + '.')?.replace(/\.$/, '') : null) ?? null;
      if (t !== null) hit = true;
      return t ?? x;
    });
    return hit ? out.join('') : null;
  }
  const piece = (s, sure) => { const t = squash(s); return AR.test(t) ? find(t, sure) ?? s : s; };
  const TIME = /(\d{1,2}:\d{2}) ([صم])(?!\p{L})/gu;
  function tr(text, sure) {
    if (!dict || typeof text !== 'string' || !AR.test(text)) return text;
    const [, a, s, b] = text.match(/^(\s*)([\s\S]*?)(\s*)$/);
    let t = done.has(s) ? s : sure ? undefined : cache.get(s);
    if (t === undefined) {
      const x = s.replace(TIME, (_, h, p) => h + (p === 'ص' ? ' پ.ن' : ' د.ن'));
      // إشعار من كم سطر: كل سطر لحاله. والسطر الجديد اللي بعده مسافات جاي من ترتيب الكود، فينقرا مثل المسافة
      t = x.includes('\n') && !/\n {2}/.test(x) ? x.split('\n').map(l => piece(l)).join('\n') : piece(x, sure);
      if (cache.size > 2e4) cache.clear();
      cache.set(s, t).set(t, t);
    }
    return a + t + b;
  }
  // مربعات الكتابة: الوحدة الجاهزة تنعرض بالكردي (val) وترجع بالعربي قبل ما تنحفظ (un)، حتى يعرفها حساب الوصفات.
  // والوحدة اللي كاتبها المستخدم بإيده تبقى مثل ما هي
  const un = text => (dict && back.get(squash(String(text ?? '')))) || text;
  const val = text => dict && back.get(dict[text]) === text ? dict[text] : text;

  const more = d => { if (dict) words({ ...dict, ...d }); };

  const api = root.MKI18N = { tr, un, val, words, more, lang: 'ar', ready: Promise.resolve() };
  if (typeof document === 'undefined') return;

  /* ===== الصفحة ===== */
  const KEY = 'mk-lang', NAMES = { ar: 'العربية', ku: 'کوردی' };
  const get = () => { try { return localStorage.getItem(KEY) === 'ku' ? 'ku' : 'ar'; } catch { return 'ar'; } };
  // نسخة بالكاش، لأن الـService Worker ما يگدر يقرا localStorage
  const note = l => root.caches ? caches.open(KEY).then(c => l === 'ku' ? c.put('lang', new Response(l)) : c.delete('lang')).catch(() => {}) : Promise.resolve();
  async function set(l) {
    try { localStorage.setItem(KEY, l); } catch { return; }
    await Promise.race([note(l), new Promise(r => setTimeout(r, 800))]);
    location.reload();
  }
  // رابط يفتح التطبيق بلغة محددة: makhzani.app/#/ku
  const LINK = /^#\/(ku|ar)$/, link = location.hash.match(LINK);
  if (link) { try { localStorage.setItem(KEY, link[1]); } catch { /* ignore */ } note(link[1]); history.replaceState(null, '', location.pathname + '#/'); }
  api.names = NAMES;
  // اللغتين جنب بعض، والمختارة ملونة. نفس الرابط للاثنين
  api.button = (cls = '') => `<div class="langs ${cls}" role="group" aria-label="العربية / کوردی" data-raw>${Object.keys(NAMES).map(l => `<button type="button" data-lang="${l}" lang="${l === 'ku' ? 'ckb' : 'ar'}" aria-pressed="${l === api.lang}">${NAMES[l]}</button>`).join('')}</div>`;
  document.addEventListener('click', e => { const b = e.target.closest?.('[data-lang]'); if (b && b.dataset.lang !== api.lang) set(b.dataset.lang); });
  addEventListener('hashchange', () => { const m = location.hash.match(LINK); if (m) { history.replaceState(null, '', location.pathname + '#/'); set(m[1]); } });
  if (get() !== 'ku') return;

  // data-raw: كلام كاتبه المستخدم، ما ينترجم. وبمربع الكتابة نترجم التلميح بس
  const ATTR = ['placeholder', 'title', 'aria-label', 'alt'], RAW = '[data-raw],script,style';
  // data-eg: إشعار مثال للزائر. ترجمته بالقاموس تبدي بـ@، حتى ما تنترجم مادة حقيقية بنفس الاسم
  const eg = n => { const t = dict['@' + n.data.trim()]; return t && n.parentElement.closest('[data-eg]') ? t : null; };
  const node = n => { if (n.parentNode?.nodeName === 'TEXTAREA') return; const t = eg(n) ?? tr(n.data); if (t !== n.data) n.data = t; };
  const attrs = el => { for (const a of ATTR) { const v = el.getAttribute(a); if (v) { const t = tr(v, true); if (t !== v) el.setAttribute(a, t); } } };
  function walk(top) {
    if (top.nodeType === 3) return node(top);
    if (top.nodeType !== 1 || top.matches(RAW)) return;
    attrs(top);
    const w = document.createTreeWalker(top, 5, { acceptNode: n => n.nodeType === 1 && n.matches(RAW) ? 2 : 1 });
    while (w.nextNode()) w.currentNode.nodeType === 3 ? node(w.currentNode) : attrs(w.currentNode);
  }
  const free = n => !(n.nodeType === 1 ? n : n.parentElement)?.closest(RAW);
  api.ready = new Promise(done => {
    const s = document.createElement('script');
    s.src = 'ku.js' + (document.currentScript.src.match(/\?.*$/) || [''])[0];
    s.onload = () => {
      api.lang = 'ku'; note('ku');
      document.documentElement.lang = 'ckb'; document.title = tr(document.title);
      walk(document.body);
      // يشتغل قبل ما يرسم المتصفح، فما يبين العربي أول
      new MutationObserver(list => {
        for (const m of list) {
          if (m.type === 'childList') { for (const n of m.addedNodes) if (n.isConnected && free(n)) walk(n); }
          else if (free(m.target)) m.type === 'attributes' ? attrs(m.target) : node(m.target);
        }
      }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR });
      done();
    };
    s.onerror = done; // بدون القاموس يبقى عربي
    document.head.append(s);
  });
})(self);
