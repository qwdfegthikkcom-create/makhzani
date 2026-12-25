/* مخزني — Service Worker لوحة الإدارة */
importScripts('../sw-core.js?v=32');
makhzaniSW({
  prefix: 'mk-panel-v', version: '32',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"panel.js":"cf738040d8ea40c2","../styles.css":"9d868c8d24d9aa3c","../ui.js":"80085b360311dd37","../api.js":"1692855f2f943c5c"},
  shell: ['./', 'index.html', 'panel.js', '../styles.css', '../ui.js', '../api.js', '../vendor/supabase.js',
    '../fonts/plex-arabic-400.woff2', '../fonts/plex-arabic-600.woff2', '../fonts/plex-arabic-700.woff2', '../fonts/plex-latin-400.woff2', '../fonts/plex-latin-600.woff2', '../fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
