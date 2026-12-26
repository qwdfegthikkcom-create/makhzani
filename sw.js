/* مخزني — Service Worker تطبيق المطاعم */
importScripts('sw-core.js?v=44');
makhzaniSW({
  prefix: 'mk-v', version: '44', other: 'panel/',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"styles.css":"34ba4bcbde1b937b","ui.js":"12569c168cea6b3a","api.js":"d4df430916d5ece3","export.js":"116f3e24d4641191","import.js":"a719cb5a69df5a64","recipes.js":"8d731725b0314e09","scan.js":"313faeed7034b03d","purchases.js":"5daf3b372c6e94bf","sales.js":"b8a7a5cf77fd4ab8","profit.js":"fe83252d25bd992a","requests.js":"a3fa8b76ca7097e5","count.js":"7a9ac5a419e91684","branches.js":"1b2b287ed64fb1c8","photos.js":"d59190bce98dce4b","account.js":"6a7640753f48606e","pay.js":"a0687dd02bdee7e5","chat.js":"3487477f2f7d4465","guide.js":"41bf86277e272edb","landing.js":"4e4e9dd0f5f85858","demo.js":"ceacc13fd6fa3ebc","app.js":"3c7e76340d541d49"},
  shell: ['./', 'index.html', 'styles.css', 'ui.js', 'api.js', 'export.js', 'import.js', 'recipes.js', 'scan.js', 'purchases.js', 'sales.js', 'profit.js', 'requests.js', 'count.js', 'branches.js', 'photos.js', 'account.js', 'pay.js', 'chat.js', 'guide.js', 'landing.js', 'demo.js', 'app.js', 'privacy.html', 'terms.html',
    'vendor/supabase.js', 'vendor/qrcode.js', 'vendor/html5-qrcode.min.js', 'vendor/jsbarcode.min.js',
    'fonts/plex-arabic-400.woff2', 'fonts/plex-arabic-600.woff2', 'fonts/plex-arabic-700.woff2', 'fonts/plex-latin-400.woff2', 'fonts/plex-latin-600.woff2', 'fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
