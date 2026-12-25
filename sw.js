/* مخزني — Service Worker تطبيق المطاعم */
importScripts('sw-core.js?v=30');
makhzaniSW({
  prefix: 'mk-v', version: '30', other: 'panel/',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"styles.css":"54f1a20b14ec828b","ui.js":"d68c966170994e6b","api.js":"61d32a2be93e5082","export.js":"116f3e24d4641191","import.js":"a719cb5a69df5a64","purchases.js":"c8759432943e5b5b","recipes.js":"e75bef2025ad9fe2","sales.js":"b91f72b46f53a0db","profit.js":"4827aa5cce52c504","count.js":"a70121e9d44638dc","branches.js":"9abec7760355e038","photos.js":"d59190bce98dce4b","account.js":"6a7640753f48606e","pay.js":"0d89003fac59b461","guide.js":"010c7242c8c50921","landing.js":"9995ab05e0b2268c","app.js":"9870d26fce73ebdd"},
  shell: ['./', 'index.html', 'styles.css', 'ui.js', 'api.js', 'export.js', 'import.js', 'purchases.js', 'recipes.js', 'sales.js', 'profit.js', 'count.js', 'branches.js', 'photos.js', 'account.js', 'pay.js', 'guide.js', 'landing.js', 'app.js', 'privacy.html', 'terms.html',
    'vendor/supabase.js', 'vendor/qrcode.js', 'vendor/html5-qrcode.min.js', 'vendor/jsbarcode.min.js',
    'fonts/plex-arabic-400.woff2', 'fonts/plex-arabic-600.woff2', 'fonts/plex-arabic-700.woff2', 'fonts/plex-latin-400.woff2', 'fonts/plex-latin-600.woff2', 'fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
