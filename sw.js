/* مخزني — Service Worker تطبيق المطاعم */
importScripts('sw-core.js?v=36');
makhzaniSW({
  prefix: 'mk-v', version: '36', other: 'panel/',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"styles.css":"6558f1f08470a946","ui.js":"19376aa3e3b5db69","api.js":"627347a069ee5afd","export.js":"116f3e24d4641191","import.js":"a719cb5a69df5a64","recipes.js":"1390129589b9419d","scan.js":"313faeed7034b03d","purchases.js":"efba471379e96f67","sales.js":"7e17b2197891ff26","profit.js":"fe83252d25bd992a","requests.js":"a3fa8b76ca7097e5","count.js":"82b6dc64442eece9","branches.js":"8a8a2eccae12ce91","photos.js":"d59190bce98dce4b","account.js":"6a7640753f48606e","pay.js":"0d89003fac59b461","chat.js":"3487477f2f7d4465","guide.js":"f287968c27f62279","landing.js":"1e20f017e03a2d19","app.js":"d84660c2f34c2e6e"},
  shell: ['./', 'index.html', 'styles.css', 'ui.js', 'api.js', 'export.js', 'import.js', 'recipes.js', 'scan.js', 'purchases.js', 'sales.js', 'profit.js', 'requests.js', 'count.js', 'branches.js', 'photos.js', 'account.js', 'pay.js', 'chat.js', 'guide.js', 'landing.js', 'app.js', 'privacy.html', 'terms.html',
    'vendor/supabase.js', 'vendor/qrcode.js', 'vendor/html5-qrcode.min.js', 'vendor/jsbarcode.min.js',
    'fonts/plex-arabic-400.woff2', 'fonts/plex-arabic-600.woff2', 'fonts/plex-arabic-700.woff2', 'fonts/plex-latin-400.woff2', 'fonts/plex-latin-600.woff2', 'fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
