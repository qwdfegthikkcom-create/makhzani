/* مخزني — Service Worker تطبيق المطاعم */
importScripts('sw-core.js?v=33');
makhzaniSW({
  prefix: 'mk-v', version: '33', other: 'panel/',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"styles.css":"0e0c0445a137b0a4","ui.js":"21dd3f3cea24d850","api.js":"0e756f1a605c7776","export.js":"116f3e24d4641191","import.js":"a719cb5a69df5a64","recipes.js":"1390129589b9419d","scan.js":"313faeed7034b03d","purchases.js":"efba471379e96f67","sales.js":"f5e0a360aca293d1","profit.js":"fe83252d25bd992a","requests.js":"d8c6f9812c0d7cb4","count.js":"b238e74fa9e99e38","branches.js":"8a8a2eccae12ce91","photos.js":"d59190bce98dce4b","account.js":"6a7640753f48606e","pay.js":"0d89003fac59b461","chat.js":"3487477f2f7d4465","guide.js":"fa97496000fa2dd4","landing.js":"9995ab05e0b2268c","app.js":"3cb689fd47a8d44c"},
  shell: ['./', 'index.html', 'styles.css', 'ui.js', 'api.js', 'export.js', 'import.js', 'recipes.js', 'scan.js', 'purchases.js', 'sales.js', 'profit.js', 'requests.js', 'count.js', 'branches.js', 'photos.js', 'account.js', 'pay.js', 'chat.js', 'guide.js', 'landing.js', 'app.js', 'privacy.html', 'terms.html',
    'vendor/supabase.js', 'vendor/qrcode.js', 'vendor/html5-qrcode.min.js', 'vendor/jsbarcode.min.js',
    'fonts/plex-arabic-400.woff2', 'fonts/plex-arabic-600.woff2', 'fonts/plex-arabic-700.woff2', 'fonts/plex-latin-400.woff2', 'fonts/plex-latin-600.woff2', 'fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
