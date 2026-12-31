/* مخزني — Service Worker تطبيق المطاعم */
importScripts('sw-core.js?v=51', 'i18n.js?v=51');
makhzaniSW({
  prefix: 'mk-v', version: '51', other: 'panel/',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"styles.css":"b6fba6a76e56e2c9","i18n.js":"0a9def1a52d3de0a","ku.js":"837a4ad17b8025d7","ui.js":"7f2a7edd143836b4","api.js":"31fae0dc146a5d00","export.js":"608fc37ad34a68eb","import.js":"61b4676f7bb7bbe6","recipes.js":"4944d2d4e9062a37","scan.js":"313faeed7034b03d","purchases.js":"6dea8f7133da92f2","sales.js":"b8a7a5cf77fd4ab8","profit.js":"d63c0944eda52acf","requests.js":"a3fa8b76ca7097e5","count.js":"ade7c2969ec255d7","branches.js":"a0519e185868a38f","photos.js":"d59190bce98dce4b","account.js":"6a7640753f48606e","pay.js":"9a326b90bb9c3086","chat.js":"fd5f068df57b4a31","guide.js":"8e1694756b4ee956","landing.js":"dcb39ca5ecaca24f","demo.js":"e4dfc823ccc69f5e","app.js":"f14cca057f616c18"},
  dict: 'ku.js',
  shell: ['./', 'index.html', 'styles.css', 'i18n.js', 'ku.js', 'ui.js', 'api.js', 'export.js', 'import.js', 'recipes.js', 'scan.js', 'purchases.js', 'sales.js', 'profit.js', 'requests.js', 'count.js', 'branches.js', 'photos.js', 'account.js', 'pay.js', 'chat.js', 'guide.js', 'landing.js', 'demo.js', 'app.js', 'privacy.html', 'terms.html',
    'vendor/supabase.js', 'vendor/qrcode.js', 'vendor/html5-qrcode.min.js', 'vendor/jsbarcode.min.js',
    'fonts/plex-arabic-400.woff2', 'fonts/plex-arabic-600.woff2', 'fonts/plex-arabic-700.woff2', 'fonts/plex-latin-400.woff2', 'fonts/plex-latin-600.woff2', 'fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
