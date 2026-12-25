/* مخزني — Service Worker تطبيق المطاعم */
importScripts('sw-core.js?v=31');
makhzaniSW({
  prefix: 'mk-v', version: '31', other: 'panel/',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"styles.css":"7433d46c68a76c38","ui.js":"9c840f0fb4d74baf","api.js":"e4582da95a6f2156","export.js":"116f3e24d4641191","import.js":"a719cb5a69df5a64","purchases.js":"e8b939da4e5d8a6e","recipes.js":"e75bef2025ad9fe2","sales.js":"f5e0a360aca293d1","profit.js":"fe83252d25bd992a","requests.js":"16be6d62c820dcce","count.js":"a70121e9d44638dc","branches.js":"c840481dd935ec57","photos.js":"d59190bce98dce4b","account.js":"6a7640753f48606e","pay.js":"0d89003fac59b461","guide.js":"bdd0b2fc8df5dcac","landing.js":"9995ab05e0b2268c","app.js":"9a942f3ecc234149"},
  shell: ['./', 'index.html', 'styles.css', 'ui.js', 'api.js', 'export.js', 'import.js', 'purchases.js', 'recipes.js', 'sales.js', 'profit.js', 'requests.js', 'count.js', 'branches.js', 'photos.js', 'account.js', 'pay.js', 'guide.js', 'landing.js', 'app.js', 'privacy.html', 'terms.html',
    'vendor/supabase.js', 'vendor/qrcode.js', 'vendor/html5-qrcode.min.js', 'vendor/jsbarcode.min.js',
    'fonts/plex-arabic-400.woff2', 'fonts/plex-arabic-600.woff2', 'fonts/plex-arabic-700.woff2', 'fonts/plex-latin-400.woff2', 'fonts/plex-latin-600.woff2', 'fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
