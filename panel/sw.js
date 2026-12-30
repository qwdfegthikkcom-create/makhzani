/* مخزني — Service Worker لوحة الإدارة */
importScripts('../sw-core.js?v=50');
makhzaniSW({
  prefix: 'mk-panel-v', version: '50',
  // بصمات ملفات الكود، يكتبها scripts/bump.js
  sums: {"panel.js":"9936ae0d67d340ce","../styles.css":"b6fba6a76e56e2c9","../ui.js":"7f2a7edd143836b4","../api.js":"67d90140724028ac","../chat.js":"fd5f068df57b4a31"},
  shell: ['./', 'index.html', 'panel.js', '../styles.css', '../ui.js', '../api.js', '../chat.js', '../vendor/supabase.js',
    '../fonts/plex-arabic-400.woff2', '../fonts/plex-arabic-600.woff2', '../fonts/plex-arabic-700.woff2', '../fonts/plex-latin-400.woff2', '../fonts/plex-latin-600.woff2', '../fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
