/* مخزني — تصدير Excel (ملف xlsx حقيقي من اليمين لليسار، بدون مكتبات) */
(function () {
  const enc = new TextEncoder();
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = b => { let c = 0xFFFFFFFF; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

  // ZIP بدون ضغط
  function zip(files) {
    const parts = [], central = []; let off = 0;
    for (const [name, text] of files) {
      const n = enc.encode(name), d = enc.encode(text), crc = crc32(d);
      const head = (sig, extra) => {
        const h = new DataView(new ArrayBuffer(extra ? 46 : 30)); let p = 0;
        const w16 = v => { h.setUint16(p, v, true); p += 2; }, w32 = v => { h.setUint32(p, v, true); p += 4; };
        w32(sig); if (extra) w16(20);
        w16(20); w16(0x0800); w16(0); w16(0); w16(0x21); w32(crc); w32(d.length); w32(d.length); w16(n.length); w16(0);
        if (extra) { w16(0); w16(0); w16(0); w32(0); w32(off); }
        return new Uint8Array(h.buffer);
      };
      const local = head(0x04034b50, false);
      central.push(head(0x02014b50, true), n);
      parts.push(local, n, d); off += local.length + n.length + d.length;
    }
    const size = central.reduce((a, x) => a + x.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  const x = v => String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const col = i => { let s = ''; for (i++; i; i = (i - 1) / 26 | 0) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  // تاريخ Excel: عدد الأيام من 1899-12-30 بتوقيت الجهاز
  const serial = d => (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()) - Date.UTC(1899, 11, 30)) / 864e5;
  // الأنماط: 0 عادي، 1 عنوان، 2 رقم، 3 تاريخ ووقت، 4 تاريخ
  function cell(v, r, c) {
    const ref = col(c) + r;
    if (v == null || v === '') return '';
    if (v instanceof Date) return `<c r="${ref}" s="${v.dayOnly ? 4 : 3}"><v>${serial(v)}</v></c>`;
    if (typeof v === 'number') return Number.isFinite(v) ? `<c r="${ref}" s="2"><v>${v}</v></c>` : '';
    return `<c r="${ref}"${r === 1 ? ' s="1"' : ''} t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  }
  const width = rows => rows[0].map((_, c) => Math.min(40, Math.max(10, ...rows.slice(0, 200).map(r => (r[c] instanceof Date ? 17 : String(r[c] ?? '').length + 3)))));

  // sheets: [{ name, rows: [[عناوين], [قيم]…] }]. الملف يطلع بلغة التطبيق
  function xlsx(sheets) {
    const say = v => typeof v === 'string' && window.MKI18N ? window.MKI18N.tr(v) : v;
    sheets = sheets.map(s => ({ name: say(s.name), rows: s.rows.map(r => r.map(say)) }));
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006';
    const used = new Set();
    const names = sheets.map(s => { const b = String(s.name).replace(/[\\/?*[\]:']/g, ' ').slice(0, 28) || 'ورقة'; let n = b, i = 2; while (used.has(n)) n = b + ' ' + i++; used.add(n); return n; });
    return zip([
      ['[Content_Types].xml', `${X}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${X}<workbook xmlns="${M}" xmlns:r="${R}"><bookViews><workbookView/></bookViews><sheets>${names.map((n, i) => `<sheet name="${x(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${P}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `${X}<styleSheet xmlns="${M}"><numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.###"/><numFmt numFmtId="165" formatCode="yyyy/mm/dd hh:mm"/><numFmt numFmtId="166" formatCode="yyyy/mm/dd"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF14213D"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf xfId="0" numFmtId="164" applyNumberFormat="1"/><xf xfId="0" numFmtId="165" applyNumberFormat="1"/><xf xfId="0" numFmtId="166" applyNumberFormat="1"/></cellXfs></styleSheet>`],
      ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, `${X}<worksheet xmlns="${M}"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${width(s.rows).map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${s.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, c) => cell(v, ri + 1, c)).join('')}</row>`).join('')}</sheetData></worksheet>`]),
    ]);
  }
  const day = s => { if (!s) return null; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); const v = new Date(y, m - 1, d); v.dayOnly = true; return v; };

  window.MKExport = { xlsx, day };
})();
