/* مخزني — Service Worker لوحة الإدارة */
importScripts('../sw-core.js?v=29');
makhzaniSW({
  prefix: 'mk-panel-v', version: '29',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"panel.js":"4131ef0b3910a5ea","../styles.css":"99554ea0b4e1ac1e","../ui.js":"08329df4511c5a62","../api.js":"661d774ef72ffb16"},
  shell: ['./', 'index.html', 'panel.js', '../styles.css', '../ui.js', '../api.js', '../vendor/supabase.js',
    '../fonts/plex-arabic-400.woff2', '../fonts/plex-arabic-600.woff2', '../fonts/plex-arabic-700.woff2', '../fonts/plex-latin-400.woff2', '../fonts/plex-latin-600.woff2', '../fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
