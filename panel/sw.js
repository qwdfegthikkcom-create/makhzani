/* مخزني — Service Worker لوحة الإدارة */
importScripts('../sw-core.js?v=44');
makhzaniSW({
  prefix: 'mk-panel-v', version: '44',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"panel.js":"af0966302f1fcc3b","../styles.css":"34ba4bcbde1b937b","../ui.js":"12569c168cea6b3a","../api.js":"d4df430916d5ece3","../chat.js":"3487477f2f7d4465"},
  shell: ['./', 'index.html', 'panel.js', '../styles.css', '../ui.js', '../api.js', '../chat.js', '../vendor/supabase.js',
    '../fonts/plex-arabic-400.woff2', '../fonts/plex-arabic-600.woff2', '../fonts/plex-arabic-700.woff2', '../fonts/plex-latin-400.woff2', '../fonts/plex-latin-600.woff2', '../fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
