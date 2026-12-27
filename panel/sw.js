/* مخزني — Service Worker لوحة الإدارة */
importScripts('../sw-core.js?v=46');
makhzaniSW({
  prefix: 'mk-panel-v', version: '46',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"panel.js":"af0966302f1fcc3b","../styles.css":"f00066e7336f200d","../ui.js":"9e6f30b0cb608668","../api.js":"d4df430916d5ece3","../chat.js":"fd5f068df57b4a31"},
  shell: ['./', 'index.html', 'panel.js', '../styles.css', '../ui.js', '../api.js', '../chat.js', '../vendor/supabase.js',
    '../fonts/plex-arabic-400.woff2', '../fonts/plex-arabic-600.woff2', '../fonts/plex-arabic-700.woff2', '../fonts/plex-latin-400.woff2', '../fonts/plex-latin-600.woff2', '../fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
