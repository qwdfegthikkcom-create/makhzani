/* مخزني — Service Worker لوحة الإدارة */
importScripts('../sw-core.js?v=48');
makhzaniSW({
  prefix: 'mk-panel-v', version: '48',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"panel.js":"4467110cffceec3c","../styles.css":"f00066e7336f200d","../ui.js":"7f2a7edd143836b4","../api.js":"037567b7d9492164","../chat.js":"fd5f068df57b4a31"},
  shell: ['./', 'index.html', 'panel.js', '../styles.css', '../ui.js', '../api.js', '../chat.js', '../vendor/supabase.js',
    '../fonts/plex-arabic-400.woff2', '../fonts/plex-arabic-600.woff2', '../fonts/plex-arabic-700.woff2', '../fonts/plex-latin-400.woff2', '../fonts/plex-latin-600.woff2', '../fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
