/* مخزني — Service Worker تطبيق المطاعم */
importScripts('sw-core.js?v=49', 'i18n.js?v=49');
makhzaniSW({
  prefix: 'mk-v', version: '49', other: 'panel/',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"styles.css":"cb80b50ceca725a3","i18n.js":"0a9def1a52d3de0a","ku.js":"d5c9ad5a7c196a9a","ui.js":"7f2a7edd143836b4","api.js":"67d90140724028ac","export.js":"608fc37ad34a68eb","import.js":"61b4676f7bb7bbe6","recipes.js":"8e563c28dba381a9","scan.js":"313faeed7034b03d","purchases.js":"6dea8f7133da92f2","sales.js":"b8a7a5cf77fd4ab8","profit.js":"d63c0944eda52acf","requests.js":"a3fa8b76ca7097e5","count.js":"ade7c2969ec255d7","branches.js":"a0519e185868a38f","photos.js":"d59190bce98dce4b","account.js":"6a7640753f48606e","pay.js":"19344f017d83852f","chat.js":"fd5f068df57b4a31","guide.js":"8e1694756b4ee956","landing.js":"89cf4860d47a5fa7","demo.js":"e4dfc823ccc69f5e","app.js":"1c0b27ba57866ebd"},
  dict: 'ku.js',
  shell: ['./', 'index.html', 'styles.css', 'i18n.js', 'ku.js', 'ui.js', 'api.js', 'export.js', 'import.js', 'recipes.js', 'scan.js', 'purchases.js', 'sales.js', 'profit.js', 'requests.js', 'count.js', 'branches.js', 'photos.js', 'account.js', 'pay.js', 'chat.js', 'guide.js', 'landing.js', 'demo.js', 'app.js', 'privacy.html', 'terms.html',
    'vendor/supabase.js', 'vendor/qrcode.js', 'vendor/html5-qrcode.min.js', 'vendor/jsbarcode.min.js',
    'fonts/plex-arabic-400.woff2', 'fonts/plex-arabic-600.woff2', 'fonts/plex-arabic-700.woff2', 'fonts/plex-latin-400.woff2', 'fonts/plex-latin-600.woff2', 'fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
