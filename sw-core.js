/* مخزني — أساس الـService Worker المشترك بين تطبيق المطاعم (sw.js) ولوحة الإدارة (panel/sw.js): يشتغل بدون نت + يستقبل الإشعارات */
// prefix: كاش هذا التطبيق بس، لأن الاثنين على نفس الموقع وما لازم واحد يمسح كاش الثاني. other: مجلد مو تابع لهذا التطبيق.
self.makhzaniSW = ({ prefix, version, shell, other }) => {
  const CACHE = prefix + version, scope = self.registration.scope;
  const mine = url => url.startsWith(scope) && !(other && url.startsWith(scope + other));

  self.addEventListener('install', e => {
    e.waitUntil(caches.open(CACHE).then(c => c.addAll(shell)).then(() => self.skipWaiting()));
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
    // ملفات التطبيق: من الشبكة أولاً، وإذا ماكو نت من الذاكرة
    if (url.origin === location.origin) {
      e.respondWith(fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true }).then(r => r || c.match('index.html')))));
      return;
    }
    // الخطوط
    if (url.hostname.includes('fonts.g')) {
      e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { const c = res.clone(); caches.open(CACHE).then(x => x.put(req, c)); return res; })));
    }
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
      renotify: !!d.tag,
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
