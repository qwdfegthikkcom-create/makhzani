/* مخزني — Service Worker تطبيق المطاعم */
importScripts('sw-core.js?v=28');
makhzaniSW({
  prefix: 'mk-v', version: '28', other: 'panel/',
  shell: ['./', 'index.html', 'styles.css', 'ui.js', 'api.js', 'export.js', 'import.js', 'purchases.js', 'recipes.js', 'sales.js', 'profit.js', 'count.js', 'branches.js', 'photos.js', 'account.js', 'pay.js', 'app.js', 'privacy.html', 'terms.html',
    'vendor/supabase.js', 'vendor/qrcode.js', 'vendor/html5-qrcode.min.js', 'vendor/jsbarcode.min.js',
    'fonts/plex-arabic-400.woff2', 'fonts/plex-arabic-600.woff2', 'fonts/plex-arabic-700.woff2', 'fonts/plex-latin-400.woff2', 'fonts/plex-latin-600.woff2', 'fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
