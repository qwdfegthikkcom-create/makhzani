/* مخزني — Service Worker لوحة الإدارة */
importScripts('../sw-core.js?v=31');
makhzaniSW({
  prefix: 'mk-panel-v', version: '31',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"panel.js":"4b398fb0d7d6558e","../styles.css":"7433d46c68a76c38","../ui.js":"9c840f0fb4d74baf","../api.js":"e4582da95a6f2156"},
  shell: ['./', 'index.html', 'panel.js', '../styles.css', '../ui.js', '../api.js', '../vendor/supabase.js',
    '../fonts/plex-arabic-400.woff2', '../fonts/plex-arabic-600.woff2', '../fonts/plex-arabic-700.woff2', '../fonts/plex-latin-400.woff2', '../fonts/plex-latin-600.woff2', '../fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
