/* مخزني — Service Worker لوحة الإدارة */
importScripts('../sw-core.js?v=30');
makhzaniSW({
  prefix: 'mk-panel-v', version: '30',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"panel.js":"4b398fb0d7d6558e","../styles.css":"54f1a20b14ec828b","../ui.js":"d68c966170994e6b","../api.js":"61d32a2be93e5082"},
  shell: ['./', 'index.html', 'panel.js', '../styles.css', '../ui.js', '../api.js', '../vendor/supabase.js',
    '../fonts/plex-arabic-400.woff2', '../fonts/plex-arabic-600.woff2', '../fonts/plex-arabic-700.woff2', '../fonts/plex-latin-400.woff2', '../fonts/plex-latin-600.woff2', '../fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
