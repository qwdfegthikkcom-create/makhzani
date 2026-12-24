/* مخزني — صور المواد: تتصغر بالموبايل قبل ما تنرسل، وتنحفظ بيه حتى تطلع بسرعة وبدون نت */
window.MKPhotos = function (ctx) {
  'use strict';
  const { $, $$, S, API, esc, rid, sheet, closeSheet, confirmBox, busy, toast } = ctx;
  const CACHE = 'mk-photos', SIZE = 240, MAX = 45000, FRESH = 10 * 60e3;
  const empty = id => ({ id, v: {}, img: {}, at: 0, read: false });
  let mem = empty(null);
  const current = () => S.mode === 'staff' ? 'staff-' + S.staff?.sid : rid();
  const url = id => 'photos/' + id;
  // بدون صورة يطلع أول حرف، حتى الأسماء تبقى بصف واحد. وإذا ماكو ولا صورة ما يطلع شي
  const fill = (id, name) => mem.img[id] ? `<img alt="" src="${mem.img[id]}">` : Object.keys(mem.img).length ? esc(name.trim().charAt(0)) : '';
  const tag = (it, cls = '') => `<span class="ph ${cls}" data-ph="${it.id}" data-nm="${esc(it.name)}" aria-hidden="true">${fill(it.id, it.name)}</span>`;
  const paint = () => $$('[data-ph]').forEach(e => { e.innerHTML = fill(e.dataset.ph, e.dataset.nm); });

  async function load(force) {
    const id = current();
    if (!id) return;
    if (mem.id !== id) mem = empty(id);
    const m = mem;
    if (!force && Date.now() - m.at < FRESH) return;
    m.at = Date.now();
    try {
      if (!m.read) {
        m.read = true;
        try { const r = await (await caches.open(CACHE)).match(url(id)); if (r) { const d = await r.json(); m.v = d.v; m.img = d.img; if (m === mem) paint(); } } catch { /* المتصفح مانع التخزين */ }
      }
      let changed = false;
      for (let more = true; more;) {
        const r = await (S.mode === 'staff' ? API.staffPhotos(S.staff.token, m.v) : API.photos(id, m.v)), got = Object.keys(r.img);
        for (const k of Object.keys(m.v)) if (!r.v[k]) { delete m.v[k]; delete m.img[k]; changed = true; }
        got.forEach(k => { m.v[k] = r.v[k]; m.img[k] = r.img[k]; });
        changed ||= got.length > 0;
        more = got.length === 50;
      }
      if (!changed) return;
      if (m === mem) paint();
      try { await (await caches.open(CACHE)).put(url(id), new Response(JSON.stringify({ v: m.v, img: m.img }))); } catch { /* المساحة خلصت: تنزل من جديد بالمرة الجاية */ }
    } catch { m.at = 0; } // ماكو نت: الصور المحفوظة تكفي
  }
  function clear() { mem = empty(null); try { caches.delete(CACHE).catch(() => {}); } catch { /* ignore */ } }

  // مربع من نص الصورة. الرسم من جديد يشيل مكان التصوير وباقي المعلومات المخفية
  const shrink = file => new Promise((ok, no) => {
    const src = URL.createObjectURL(file), im = new Image(), bad = () => { URL.revokeObjectURL(src); no(new Error('الصورة ما تنفتح. جرب صورة ثانية')); };
    im.onerror = bad;
    im.onload = () => {
      const w = im.naturalWidth, h = im.naturalHeight, s = Math.min(w, h), c = document.createElement('canvas'), x = c.getContext('2d');
      if (!s) return bad();
      c.width = c.height = SIZE; x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, SIZE, SIZE);
      x.drawImage(im, (w - s) / 2, (h - s) / 2, s, s, 0, 0, SIZE, SIZE);
      const out = [0.8, 0.65, 0.5, 0.3].map(q => c.toDataURL('image/jpeg', q)).find(d => d.length <= MAX);
      if (!out) return bad();
      URL.revokeObjectURL(src); ok(out);
    };
    im.src = src;
  });

  const has = it => !!mem.img[it.id];
  function edit(it, done) {
    sheet(`<h3>صورة: ${esc(it.name)}</h3><div class="stack">
      ${has(it) ? `<img class="ph-big" alt="${esc(it.name)}" src="${mem.img[it.id]}">` : '<p class="small muted center" style="margin:0">الصورة تساعد الموظف يعرف المادة بسرعة. يشوفها مدراء هذا المطعم وموظفينه بس.</p>'}
      <label class="btn block file" id="ph-l">📷 ${has(it) ? 'بدّل الصورة' : 'صوّر أو اختار صورة'}<input type="file" accept="image/*"></label>
      ${has(it) ? '<button class="btn ghost block" id="ph-d">احذف الصورة</button>' : ''}</div>`, el => {
      const save = (btn, get, text) => busy(btn, async () => { const img = await get(); await API.setPhoto(it.id, img); await load(true); closeSheet(); toast(text, 'ok'); done && done(); });
      // على الزر نفسه، لأن busy يبدّل اللي داخله
      $('#ph-l', el).onchange = e => { const f = e.target.files[0]; if (f) save($('#ph-l', el), () => shrink(f), 'انحفظت الصورة ✓'); };
      $('#ph-d', el) && ($('#ph-d', el).onclick = async () => { if (await confirmBox('تحذف صورة ' + it.name + '؟', 'حذف', true)) save(null, () => null, 'انحذفت الصورة ✓'); });
    });
  }
  return { tag, load, clear, edit, has };
};
