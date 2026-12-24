/* مخزني — Service Worker لوحة الإدارة */
importScripts('../sw-core.js?v=22');
makhzaniSW({
  prefix: 'mk-panel-v', version: '22',
  shell: ['./', 'index.html', 'panel.js', '../styles.css', '../ui.js', '../api.js', '../vendor/supabase.js',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'],
});
