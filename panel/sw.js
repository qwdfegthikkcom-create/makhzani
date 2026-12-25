/* مخزني — Service Worker لوحة الإدارة */
importScripts('../sw-core.js?v=28');
makhzaniSW({
  prefix: 'mk-panel-v', version: '28',
  shell: ['./', 'index.html', 'panel.js', '../styles.css', '../ui.js', '../api.js', '../vendor/supabase.js',
    '../fonts/plex-arabic-400.woff2', '../fonts/plex-arabic-600.woff2', '../fonts/plex-arabic-700.woff2', '../fonts/plex-latin-400.woff2', '../fonts/plex-latin-600.woff2', '../fonts/plex-latin-700.woff2',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
