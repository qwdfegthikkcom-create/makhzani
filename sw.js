/* مخزني — Service Worker تطبيق المطاعم */
importScripts('sw-core.js?v=29');
makhzaniSW({
  prefix: 'mk-v', version: '29', other: 'panel/',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"styles.css":"99554ea0b4e1ac1e","ui.js":"08329df4511c5a62","api.js":"661d774ef72ffb16","export.js":"116f3e24d4641191","import.js":"a719cb5a69df5a64","purchases.js":"c8759432943e5b5b","recipes.js":"e75bef2025ad9fe2","sales.js":"b91f72b46f53a0db","profit.js":"4827aa5cce52c504","count.js":"a70121e9d44638dc","branches.js":"9abec7760355e038","photos.js":"d59190bce98dce4b","account.js":"6a7640753f48606e","pay.js":"1edb346480354e51","guide.js":"6e0ab810c6e3e1a1","app.js":"75e24395dd4088d8"},
  shell: ['./', 'index.html', 'styles.css', 'ui.js', 'api.js', 'export.js', 'import.js', 'purchases.js', 'recipes.js', 'sales.js', 'profit.js', 'count.js', 'branches.js', 'photos.js', 'account.js', 'pay.js', 'guide.js', 'app.js', 'privacy.html', 'terms.html',
    'vendor/supabase.js', 'vendor/qrcode.js', 'vendor/html5-qrcode.min.js', 'vendor/jsbarcode.min.js',
    'fonts/plex-arabic-400.woff2', 'fonts/plex-arabic-600.woff2', 'fonts/plex-arabic-700.woff2', 'fonts/plex-latin-400.woff2', 'fonts/plex-latin-600.woff2', 'fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
