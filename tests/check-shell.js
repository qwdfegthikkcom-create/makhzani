// يتأكد إن ملفات الـService Worker موجودة، ونسخة الملفات متطابقة بين index.html و sw.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

const sw = read('sw.js');
const html = read('index.html');
const shell = [...sw.match(/const SHELL = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
const missing = shell.filter(f => f !== './' && !fs.existsSync(path.join(root, f)));
const swV = sw.match(/'mk-v(\d+)'/)[1];
const htmlV = [...new Set([...html.matchAll(/\?v=(\d+)/g)].map(m => m[1]))];
const inline = ['app.js', 'index.html'].filter(f => /\son(click|error|load|input|change|submit)="/.test(read(f)));

const errors = [];
if (missing.length) errors.push('ملفات ناقصة: ' + missing.join(', '));
if (htmlV.length !== 1 || htmlV[0] !== swV) errors.push(`النسخة مختلفة: index.html=${htmlV} و sw.js=${swV}`);
if (inline.length) errors.push('أكواد inline تمنعها CSP: ' + inline.join(', '));
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`OK: ${shell.length} ملف، النسخة ${swV}`);
