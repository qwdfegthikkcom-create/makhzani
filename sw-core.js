/* مخزني — أساس الـService Worker المشترك بين تطبيق المطاعم (sw.js) ولوحة الإدارة (panel/sw.js): يشتغل بدون نت + يستقبل الإشعارات */
// prefix: كاش هذا التطبيق بس، لأن الاثنين على نفس الموقع وما لازم واحد يمسح كاش الثاني. other: مجلد مو تابع لهذا التطبيق.
// sums: بصمة كل ملف كود بهاي النسخة.
// dict: قاموس الكردي، حتى الإشعار يوصل بلغة التطبيق
self.makhzaniSW = ({ prefix, version, shell, other, dict, sums = {} }) => {
  const CACHE = prefix + version, scope = self.registration.scope, SLOW = 1500;
  // ملفات الكود برقم النسخة، فما تتغير أبد وتطلع من الذاكرة مباشرة
  const versioned = f => /\.(js|css)$/.test(f) && !f.includes('vendor/') ? f + '?v=' + version : f;
  const fixed = url => url.searchParams.get('v') === version || /\/(vendor|fonts|icons)\//.test(url.pathname);
  // الاستضافة تحوّل index.html إلى /، والمتصفح يرفض يعرض صفحة محفوظة جاية من تحويل، فنحفظ المحتوى لحاله
  const plain = async res => res.redirected ? new Response(await res.blob(), { headers: { 'content-type': res.headers.get('content-type') } }) : res;
  const put = (req, res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(async c => c.put(req, await plain(copy))); } return res; };
  // وقت النشر تبقى الاستضافة ترجع ملفات قديمة لثواني. الملف لازم يكون من نفس النسخة، وإلا ننتظر ونعيد
  const ours = async (f, res) => {
    if (sums[f]) return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await res.arrayBuffer()))].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('') === sums[f];
    return !/(^\.\/|\.html)$/.test(f) || (await res.text()).includes('?v=' + version);
  };
  async function grab(f, wait = [1, 3, 6, 10]) {
    // no-cache: يتأكد من السيرفر، حتى ما تنحفظ نسخة قديمة موجودة بذاكرة المتصفح
    const req = new Request(versioned(f), { cache: 'no-cache' }), res = await fetch(req).catch(() => null);
    if (res?.ok && await ours(f, res.clone())) return [req, await plain(res)];
    if (!wait.length) throw new Error(f + ' ' + (res ? res.ok ? 'نسخة ثانية' : res.status : 'ماكو نت'));
    await new Promise(r => setTimeout(r, wait[0] * 1000));
    return grab(f, wait.slice(1));
  }
  const mine = url => url.startsWith(scope) && !(other && url.startsWith(scope + other));

  self.addEventListener('install', e => {
    // كل الملفات أو ولا واحد: ما ينحفظ شي إلا بعد ما تكمل كلها من نفس النسخة
    e.waitUntil(Promise.all(shell.map(f => grab(f))).then(async all => {
      const c = await caches.open(CACHE);
      await Promise.all(all.map(([req, res]) => c.put(req, res)));
      return self.skipWaiting();
    }));
  });
  self.addEventListener('activate', e => {
    e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(prefix) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
  });
  self.addEventListener('fetch', e => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.hostname.endsWith('supabase.co')) return; // البيانات دائماً من السيرفر
    if (other && url.href.startsWith(scope + other)) return;
    if (url.origin !== location.origin) return;
    if (fixed(url)) {
      e.respondWith(caches.open(CACHE).then(c => c.match(req)).then(r => r || fetch(req).then(res => put(req, res)).catch(() => caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true })).then(r => r || Response.error()))));
      return;
    }
    // الصفحة نفسها: من الشبكة حتى يوصل التحديث، وإذا النت بطيء أو ماكو تطلع المحفوظة
    const saved = () => caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? c.match('index.html') : undefined)));
    const net = fetch(req).then(res => put(req, res));
    e.waitUntil(net.catch(() => {}));
    e.respondWith(Promise.race([net.catch(() => null), new Promise(r => setTimeout(r, SLOW, null))]).then(async r => r || await saved() || net));
  });

  // الإشعار يجي بالعربي. إذا التطبيق بهذا الجهاز كردي نترجمه، وأي مشكلة بالقاموس يطلع بالعربي
  async function local(d) {
    try {
      if (!dict || !await (await caches.open('mk-lang')).match('lang')) return 'ar';
      const file = await (await (await caches.open(CACHE)).match(versioned(dict))).text();
      self.MKI18N.words(JSON.parse(file.slice(file.indexOf('({') + 1, file.lastIndexOf('})') + 1)));
      d.title = self.MKI18N.tr(d.title); d.body = self.MKI18N.tr(d.body);
      return 'ckb';
    } catch { return 'ar'; }
  }
  self.addEventListener('push', e => {
    let d = {};
    try { d = e.data.json(); } catch { d = { title: 'مخزني', body: e.data ? e.data.text() : '' }; }
    e.waitUntil(local(d).then(lang => self.registration.showNotification(d.title || 'مخزني', {
      body: d.body || '',
      tag: d.tag,
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      dir: 'rtl', lang,
      renotify: !!d.tag, silent: false,
      requireInteraction: d.severity === 'danger',
      vibrate: d.severity === 'danger' ? [300, 120, 300, 120, 300] : [150],
      data: { url: d.url || './#/alerts' },
    })).then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true })).then(list => list.filter(c => mine(c.url)).forEach(c => c.postMessage({ type: 'push' }))));
  });

  self.addEventListener('notificationclick', e => {
    e.notification.close();
    const target = new URL(e.notification.data?.url || './#/alerts', scope).href;
    e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      const open = list.find(c => mine(c.url));
      if (!open) return self.clients.openWindow(target);
      open.postMessage({ type: 'open', url: target });
      return open.focus();
    }));
  });
};
