/* مخزني — Service Worker تطبيق المطاعم */
importScripts('sw-core.js?v=23');
makhzaniSW({
  prefix: 'mk-v', version: '23', other: 'panel/',
  shell: ['./', 'index.html', 'styles.css', 'ui.js', 'api.js', 'export.js', 'import.js', 'purchases.js', 'recipes.js', 'sales.js', 'profit.js', 'count.js', 'branches.js', 'photos.js', 'account.js', 'app.js', 'privacy.html', 'terms.html',
    'vendor/supabase.js', 'vendor/qrcode.js', 'vendor/html5-qrcode.min.js', 'vendor/jsbarcode.min.js',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
