/* مخزني — Service Worker لوحة الإدارة */
importScripts('../sw-core.js?v=33');
makhzaniSW({
  prefix: 'mk-panel-v', version: '33',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"panel.js":"68e02577b624c61b","../styles.css":"0e0c0445a137b0a4","../ui.js":"21dd3f3cea24d850","../api.js":"0e756f1a605c7776","../chat.js":"3487477f2f7d4465"},
  shell: ['./', 'index.html', 'panel.js', '../styles.css', '../ui.js', '../api.js', '../chat.js', '../vendor/supabase.js',
    '../fonts/plex-arabic-400.woff2', '../fonts/plex-arabic-600.woff2', '../fonts/plex-arabic-700.woff2', '../fonts/plex-latin-400.woff2', '../fonts/plex-latin-600.woff2', '../fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
