/* مخزني — قراءة قائمة مواد من ملف Excel (xlsx) أو CSV، بدون مكتبات */
(function () {
  'use strict';
  const MAX_FILE = 5e6, MAX_XML = 4e7, MAX_ROWS = 3000, EXAMPLE = ['مثال', 'نموونە'];
  const err = m => { throw new Error(m); };

  /* ===== الأرقام والنصوص ===== */
  const digits = s => String(s).replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x6F0);
  const clean = v => String(v ?? '').replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
  // 1,250 و ١٢٥٠ و 2.5 كلها أرقام. يرجع null للفارغ، و NaN للغلط
  function num(v) {
    if (typeof v === 'number') return Math.round(v * 1e6) / 1e6;
    let s = digits(clean(v)).replace(/د\.ع\.?|دينار|دینار|دولار|دۆلار|iqd|usd|\$/gi, '').replace(/[٬\s]/g, '').replace(/٫/g, '.');
    if (!s || s === '-') return null;
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    else if (/^-?\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
    return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? +s : NaN;
  }
  const iso = (y, m, d) => {
    const t = new Date(Date.UTC(y, m - 1, d));
    return y >= 2020 && y < 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : NaN;
  };
  // Excel يحفظ التاريخ رقم أيام من 1899-12-30. والمكتوب نص نقراه يوم/شهر/سنة
  function date(v) {
    if (typeof v === 'number') { const t = new Date(Math.round((v - 25569) * 864e5)); return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); }
    const s = digits(clean(v)); if (!s || s === '-') return null;
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(\D|$)/); if (m) return iso(+m[1], +m[2], +m[3]);
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(\D|$)/); if (m) return +m[2] > 12 ? iso(+m[3], +m[1], +m[2]) : iso(+m[3], +m[2], +m[1]);
    return NaN;
  }

  /* ===== xlsx ===== */
  async function inflate(bytes) {
    if (typeof DecompressionStream === 'undefined') err('متصفحك قديم. حدّثه، أو احفظ الملف بصيغة CSV وجرب');
    const rd = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const parts = []; let n = 0;
    for (;;) {
      const { done, value } = await rd.read(); if (done) break;
      n += value.length; if (n > MAX_XML) { rd.cancel(); err('الملف كبير هواي'); }
      parts.push(value);
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  }
  function unzip(buf) {
    const b = new Uint8Array(buf), d = new DataView(buf); let e = b.length - 22;
    while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) err('الملف خربان أو مو ملف Excel');
    const files = new Map(); let p = d.getUint32(e + 16, true);
    for (let i = d.getUint16(e + 10, true); i > 0 && d.getUint32(p, true) === 0x02014b50; i--) {
      const nl = d.getUint16(p + 28, true);
      files.set(new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)), { method: d.getUint16(p + 10, true), size: d.getUint32(p + 20, true), at: d.getUint32(p + 42, true) });
      p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    }
    return async name => {
      const f = files.get(name); if (!f) return '';
      const from = f.at + 30 + d.getUint16(f.at + 26, true) + d.getUint16(f.at + 28, true), raw = b.subarray(from, from + f.size);
      return new TextDecoder().decode(f.method === 0 ? raw : await inflate(raw));
    };
  }
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const dec = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (a, e) => {
    if (e[0] !== '#') return ENT[e] ?? a;
    const c = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1); return c <= 0x10FFFF ? String.fromCodePoint(c) : '';
  });
  const attr = (tag, n) => { const m = tag.match(new RegExp(`(?:^|\\s)${n}="([^"]*)"`)); return m ? dec(m[1]) : ''; };
  // كل عناصر الـtag: [الخصائص، المحتوى]. الملف يطلع من برنامج، فبنيته ثابتة
  const tags = (xml, n) => xml.matchAll(new RegExp(`<(?:\\w+:)?${n}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${n}>)`, 'g'));
  // النص ممكن يكون مقسم بأجزاء، وأجزاء اللفظ (rPh) مو جزء منه
  const text = xml => [...tags(xml.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, ''), 't')].map(m => dec(m[2] || '')).join('');
  const colNo = ref => [...ref.replace(/\d/g, '')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;

  async function* xlsxSheets(buf) {
    const get = unzip(buf), book = await get('xl/workbook.xml');
    if (!book) err('هذا مو ملف Excel. احفظه بصيغة xlsx وجرب');
    const rels = new Map([...tags(await get('xl/_rels/workbook.xml.rels'), 'Relationship')].map(m => [attr(m[1], 'Id'), attr(m[1], 'Target')]));
    const shared = [...tags(await get('xl/sharedStrings.xml'), 'si')].map(m => text(m[2] || ''));
    const shift = /<(?:\w+:)?workbookPr[^>]*date1904="(1|true)"/.test(book) ? 1462 : 0;
    for (const s of [...tags(book, 'sheet')].slice(0, 10)) {
      const target = rels.get(attr(s[1], '(?:\\w+:)?id')) || ''; if (!target || EXAMPLE.includes(attr(s[1], 'name'))) continue;
      const xml = await get(target.startsWith('/') ? target.slice(1) : 'xl/' + target), rows = [];
      for (const r of tags(xml, 'row')) {
        const row = []; row.no = +attr(r[1] || '', 'r') || rows.length + 1; let next = 0;
        for (const c of tags(r[2] || '', 'c')) {
          const at = c[1] || '', ref = attr(at, 'r'), i = ref ? colNo(ref) : next; next = i + 1;
          if (i > 200) continue;
          const t = attr(at, 't'), body = c[2] || '', v = [...tags(body, 'v')][0]?.[2] ?? '';
          row[i] = t === 's' ? shared[+v] ?? '' : t === 'inlineStr' ? text(body) : t === 'str' || t === 'd' ? dec(v) : t === 'b' || t === 'e' || v === '' ? '' : +v;
        }
        rows.push(row); if (rows.length > MAX_ROWS + 50) break;
      }
      yield { rows, shift };
    }
  }

  /* ===== CSV ===== */
  function csvRows(buf) {
    const b = new Uint8Array(buf); let s;
    if (b[0] === 0xFF && b[1] === 0xFE) s = new TextDecoder('utf-16le').decode(b);
    else try { s = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { s = new TextDecoder('windows-1256').decode(b); } // Excel العربي القديم
    if (s.includes('\u0000')) err('هذا مو ملف Excel ولا CSV');
    const head = s.split(/\r?\n/).slice(0, 5).join('\n'), sep = ['\t', ';', ','].map(c => [head.split(c).length, c]).sort((x, y) => y[0] - x[0])[0][1];
    const rows = []; let row = [], cell = '', q = false, line = 1; row.no = 1;
    const endRow = () => { row.push(cell); cell = ''; rows.push(row); row = []; row.no = line; };
    for (let i = 0; i < s.length && rows.length <= MAX_ROWS + 50; i++) {
      const c = s[i];
      if (c === '\n') line++;
      if (q) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += c; i++; } else q = false; }
      else if (c === '"' && cell === '') q = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n') endRow();
      else if (c !== '\r') cell += c;
    }
    if (cell || row.length) endRow();
    return rows;
  }

  /* ===== الأعمدة ===== */
  const COLS = {
    name: ['ماده', 'اسم ماده', 'اسم', 'صنف', 'اسم صنف', 'منتج', 'اسم منتج', 'item', 'item name', 'name', 'product', 'product name', 'کەرەستە', 'ناوی کەرەستە', 'ناو'],
    category: ['قسم', 'تصنيف', 'فئه', 'مجموعه', 'نوع', 'category', 'group', 'بەش'],
    unit: ['وحده', 'وحده قياس', 'unit', 'uom', 'یەکە'],
    qty: ['موجود', 'كميه', 'رصيد', 'عدد', 'مخزون', 'كميه موجوده', 'رصيد افتتاحي', 'رصيد حالي', 'qty', 'quantity', 'stock', 'balance', 'on hand', 'بڕی بەردەست', 'بەردەست', 'بڕ'],
    cost_price: ['سعر وحده', 'سعر', 'كلفه', 'تكلفه', 'كلفه وحده', 'سعر شراء', 'سعر كلفه', 'cost', 'price', 'unit cost', 'unit price', 'نرخی یەکە', 'نرخ'],
    cost_currency: ['عمله', 'currency', 'دراو'],
    min_qty: ['حد ادني', 'حد ادني للطلب', 'اقل كميه', 'min', 'min qty', 'minimum', 'reorder level', 'لانیکەم'],
    expiry_date: ['صلاحيه', 'تاريخ صلاحيه', 'انتهاء صلاحيه', 'تاريخ انتهاء', 'تاريخ انتهاء صلاحيه', 'اقرب صلاحيه', 'expiry', 'expiry date', 'exp', 'exp date', 'بەرواری بەسەرچوون', 'نزیکترین بەسەرچوون', 'بەسەرچوون'],
  };
  const norm = s => clean(s).toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').map(w => w.replace(/^ال(?=..)/, '')).join(' ');
  function header(row) {
    const names = Array.from(row, norm), map = {};
    for (const [k, list] of Object.entries(COLS)) {
      const i = list.map(n => names.indexOf(n)).find(x => x >= 0);
      if (i !== undefined) map[k] = i;
    }
    return map.name === undefined ? null : map;
  }
  const TOTAL = new Set(['مجموع', 'اجمالي', 'مجموع كلي', 'total', 'grand total', 'کۆی گشتی', 'کۆ']);

  // الوحدات المكتوبة بالكردي تنحفظ مثل باقي التطبيق
  const home = v => window.MKI18N ? window.MKI18N.un(v) : v;

  // يرجع { items, bad: [{ no, name, why }], cols } أو null إذا ماكو عمود لاسم المادة
  function parse({ rows, shift = 0 }) {
    let at = -1, cols;
    for (let i = 0; i < Math.min(rows.length, 15) && !cols; i++) { cols = header(rows[i]); at = i; }
    if (!cols) return null;
    const items = [], bad = [], seen = new Set();
    for (const row of rows.slice(at + 1)) {
      const cell = k => cols[k] === undefined ? '' : row[cols[k]] ?? '';
      if (!Object.keys(cols).some(k => clean(cell(k)))) continue;
      const name = clean(cell('name')), key = name.toLowerCase(), no = row.no;
      if (TOTAL.has(norm(name))) continue;
      const it = { name, category: home(clean(cell('category')).slice(0, 30)), unit: home(clean(cell('unit')).slice(0, 15)) };
      let why = !name ? 'بدون اسم' : name.length > 60 ? 'الاسم أطول من 60 حرف' : seen.has(key) ? 'مكررة بالملف' : '';
      for (const [k, t] of [['qty', 'الكمية'], ['cost_price', 'السعر'], ['min_qty', 'الحد الأدنى']]) {
        const n = num(cell(k)); it[k] = n || 0;
        if (!why && n !== null && !(n >= 0 && n < 1e12)) why = `${t} غلط: ${clean(cell(k)).slice(0, 20)}`;
      }
      const cur = clean(cell('cost_currency')) + (typeof cell('cost_price') === 'string' ? cell('cost_price') : '');
      it.cost_currency = /دولار|دۆلار|usd|\$/i.test(cur) ? 'USD' : 'IQD';
      const raw = cell('expiry_date'), d = date(typeof raw === 'number' ? raw + shift : raw);
      if (!why && Number.isNaN(d)) why = `التاريخ غلط: ${clean(raw).slice(0, 20)}`;
      it.expiry_date = d || null;
      if (why) { bad.push({ no, name, why }); continue; }
      seen.add(key); items.push(it);
    }
    if (items.length + bad.length > MAX_ROWS) err(`الملف بيه أكثر من ${MAX_ROWS} مادة. قسمه على ملفين`);
    return { items, bad, cols };
  }

  async function read(file) {
    if (file.size > MAX_FILE) err('الملف أكبر من 5 ميگا');
    const buf = await file.arrayBuffer(), b = new Uint8Array(buf);
    if (!b.length) err('الملف فارغ');
    if (b[0] === 0xD0 && b[1] === 0xCF) err('هذا ملف Excel قديم أو عليه كلمة سر. احفظه بصيغة xlsx وبدون كلمة سر');
    let out = null;
    if (b[0] === 0x50 && b[1] === 0x4B) {
      try { for await (const s of xlsxSheets(buf)) { const r = parse(s); if (r && (!out || r.items.length + r.bad.length)) out = r; if (out?.items.length) break; } }
      catch (e) { throw e instanceof RangeError || e instanceof TypeError ? new Error('الملف خربان أو مو ملف Excel') : e; }
    } else out = parse({ rows: csvRows(buf) });
    if (!out) err('ما لكينا عمود لاسم المادة. نزّل النموذج واكتب المواد بيه');
    if (!out.items.length && !out.bad.length) err('الملف ما بيه مواد');
    return out;
  }
  const HEAD = ['المادة', 'القسم', 'الوحدة', 'الموجود', 'سعر الوحدة', 'العملة', 'الحد الأدنى', 'تاريخ الصلاحية'];
  const template = () => window.MKExport.xlsx([{ name: 'المواد', rows: [HEAD] },
    { name: EXAMPLE[0], rows: [HEAD, ['رز عنبر', 'مواد جافة', 'كيلو', 50, 2500, 'دينار', 10, null], ['حليب', 'ألبان', 'لتر', 24, 1500, 'دينار', 6, window.MKExport.day(`${new Date().getFullYear() + 1}-03-01`)], ['بن', 'قهوة', 'كيلو', 5, 12, 'دولار', 2, null]] }]);

  window.MKImport = { read, template };
})();
