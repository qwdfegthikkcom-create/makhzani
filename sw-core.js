/* مخزني — أساس الـService Worker المشترك بين تطبيق المطاعم (sw.js) ولوحة الإدارة (panel/sw.js): يشتغل بدون نت + يستقبل الإشعارات */
// prefix: كاش هذا التطبيق بس، لأن الاثنين على نفس الموقع وما لازم واحد يمسح كاش الثاني. other: مجلد مو تابع لهذا التطبيق.
self.makhzaniSW = ({ prefix, version, shell, other }) => {
  const CACHE = prefix + version, scope = self.registration.scope, SLOW = 1500;
  // ملفات الكود برقم النسخة، فما تتغير أبد وتطلع من الذاكرة مباشرة
  const versioned = f => /\.(js|css)$/.test(f) && !f.includes('vendor/') ? f + '?v=' + version : f;
  const fixed = url => url.searchParams.get('v') === version || /\/(vendor|fonts|icons)\//.test(url.pathname);
  // الاستضافة تحوّل index.html إلى /، والمتصفح يرفض يعرض صفحة محفوظة جاية من تحويل، فنحفظ المحتوى لحاله
  const plain = async res => res.redirected ? new Response(await res.blob(), { headers: { 'content-type': res.headers.get('content-type') } }) : res;
  const put = (req, res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(async c => c.put(req, await plain(copy))); } return res; };
  const mine = url => url.startsWith(scope) && !(other && url.startsWith(scope + other));

  self.addEventListener('install', e => {
    // no-cache: يتأكد من السيرفر، حتى ما تنحفظ نسخة قديمة موجودة بذاكرة المتصفح
    e.waitUntil(caches.open(CACHE).then(c => Promise.all(shell.map(async f => {
      const req = new Request(versioned(f), { cache: 'no-cache' }), res = await fetch(req);
      if (!res.ok) throw new Error(f + ' ' + res.status);
      return c.put(req, await plain(res));
    }))).then(() => self.skipWaiting()));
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

  self.addEventListener('push', e => {
    let d = {};
    try { d = e.data.json(); } catch { d = { title: 'مخزني', body: e.data ? e.data.text() : '' }; }
    e.waitUntil(self.registration.showNotification(d.title || 'مخزني', {
      body: d.body || '',
      tag: d.tag,
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      dir: 'rtl', lang: 'ar',
      renotify: !!d.tag, silent: false,
      requireInteraction: d.severity === 'danger',
      vibrate: d.severity === 'danger' ? [300, 120, 300, 120, 300] : [150],
      data: { url: d.url || './#/alerts' },
    }));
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
