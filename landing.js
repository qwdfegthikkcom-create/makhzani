/* مخزني — صفحة التعريف: يشوفها اللي يفتح الموقع أول مرة. الصور من التطبيق نفسه ببيانات تجربة (مجلد landing) */
window.MKLanding = function (ctx) {
  'use strict';
  const { $, API, I, esc, money, store, waLink, WHATSAPP, daysText } = ctx;
  const REF = 'mk-ref'; // كود المطعم اللي دعاه، يبقى محفوظ لحد ما يسجل
  const ref = () => store.get(REF, '');
  const ask = 'هلا، أريد أعرف أكثر عن مخزني';

  const shot = (name, alt, eager) => `<div class="phone"><img src="landing/${name}.webp" width="780" height="1240" alt="${alt}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></div>`;
  const PARTS = [
    ['staff', 'الموظف يسجل السحب من موبايله', 'يختار المادة، يكتب الكمية، ويأكد. يدخل برمز سري بدون إيميل، ويشتغل حتى إذا انقطع النت.', 'شاشة الموظف بيها المواد والكمية الباقية من كل وحدة'],
    ['alerts', 'يوصلك التنبيه باللحظة', 'سحب كبير، أو سحب خارج الدوام، أو مادة قربت تخلص. تعرف منو سحب وشكد وبيا وقت، وإنت بالبيت.', 'شاشة التنبيهات بيها سحب كبير ومادة قربت تخلص'],
    ['recipe', 'تعرف شكد تكلفك كل أكلة', 'اكتب مكونات الأكلة، ويطلعلك كلفتها وربحها. وإذا المورد رفع السعر، يگلك ياهي الأكلات اللي نزل ربحها.', 'شاشة الوصفات بيها كلفة كل أكلة وربحها'],
    ['profit', 'تشوف ربحك الصافي', 'البيع، ناقص كلفة الأكل، ناقص الإيجار والرواتب والغاز. رقم واحد واضح لكل شهر.', 'شاشة الربح الصافي بيها البيع والمصاريف'],
  ];
  const MORE = ['ديون الموردين والفواتير', 'قائمة طلب تندز بالواتساب', 'تواريخ الصلاحية', 'جرد يكشف الناقص وقيمته', 'أكثر من فرع بحساب واحد', 'تقارير Excel وطباعة'];
  const STEPS = [['سجّل مطعمك', 'اسم المطعم ورقمك وإيميلك. دقيقة وحدة.'], ['ضيف موادك', 'اختار من القائمة الجاهزة، أو جيبها من ملف Excel.'], ['انطي الموظف رمزه', 'يفتح الرابط من موبايله ويبدي يسجل.']];
  const FAQ = [
    ['أحتاج جهاز خاص؟', 'لا. يشتغل على أي موبايل أو حاسبة، آيفون أو أندرويد، وتگدر تضيفه أيقونة على الشاشة.'],
    ['شنو يصير من تخلص التجربة؟', 'بياناتك تبقى محفوظة وتشوفها. حتى ترجع تسجل حركات، تشترك.'],
    ['شلون أدفع؟', 'تحوّل المبلغ وتدز صورة التحويل من داخل التطبيق. نتأكد ونفعّل اشتراكك.'],
    ['منو يشوف بيانات مطعمي؟', 'إنت والمدراء اللي تضيفهم. الموظف يشوف المواد اللي يسحب منها بس، وما يشوف الأسعار ولا الأرباح.'],
  ];

  function page() {
    const cta = (cls = '') => `<a class="btn ${cls}" data-cta href="#/signup">جرّبه 5 أيام مجاناً</a>`;
    $('#app').innerHTML = `<div class="land">
      <header class="land-top"><div class="brandline"><div class="logo-mark">م</div><b>مخزني</b></div><a class="btn ghost sm" href="#/enter">دخول</a></header>
      <section class="land-hero"><div>
        <div id="l-inv"></div>
        <h1>كل شي يطلع من مخزنك، يوصلك</h1>
        <p>مخزني يسجل كل سحب واستلام بمطعمك أو الكافيه، وينبهك بموبايلك أول ما تطلع مادة أو تقرب تخلص.</p>
        ${cta()}<small id="l-note">ما تحتاج بطاقة ولا جهاز خاص</small></div>
        <div class="land-pic">${shot('home', 'الشاشة الرئيسية بمخزني: قيمة المخزن والمواد اللي قربت تخلص', true)}
          <div class="land-notif"><div class="logo-mark">م</div><div><b>سحب: لحم غنم</b>علي سحب 4 كيلو (مطبخ). كمية كبيرة</div></div></div></section>
      ${PARTS.map(([img, h, p, alt]) => `<section class="land-part"><div><h2>${h}</h2><p>${p}</p></div>${shot(img, alt)}</section>`).join('')}
      <section class="land-box"><h2>وبيه هم</h2><ul class="land-more">${MORE.map(x => `<li>${x}</li>`).join('')}</ul></section>
      <section class="land-box"><h2>شلون تبدي</h2><ol class="land-steps">${STEPS.map(([t, d]) => `<li><b>${t}</b><span>${d}</span></li>`).join('')}</ol></section>
      <section class="land-box" id="l-price" hidden></section>
      <section class="land-box"><h2>أسئلة تتكرر</h2><div class="list">${FAQ.map(([q, a]) => `<details class="fold"><summary><b>${q}</b></summary><p>${a}</p></details>`).join('')}</div></section>
      <section class="land-end"><h2>جرّبه بمطعمك</h2><p>5 أيام مجاناً، وإذا ما عجبك تتركه.</p>${cta('block')}<a class="btn ghost block" target="_blank" rel="noopener" href="${waLink(WHATSAPP, ask)}">اسألنا واتساب</a></section>
      <footer class="small muted center"><a href="privacy.html">الخصوصية</a> · <a href="terms.html">الشروط</a></footer></div>`;
    window.scrollTo(0, 0);
    const box = $('.land');
    API.landingInfo(ref()).then(d => {
      if (!box.isConnected) return;
      const plans = [['monthly', 'بالشهر'], ['yearly', 'بالسنة']].filter(([k]) => d[k]), save = d.monthly && d.yearly ? d.monthly * 12 - d.yearly : 0;
      if (plans.length) {
        $('#l-price').hidden = false;
        $('#l-price').innerHTML = `<h2>السعر</h2><div class="land-price">${plans.map(([k, t]) => `<div class="card"><b class="num">${money(d[k])}</b><span>${t}${k === 'yearly' && save > 0 ? `، توفّر ${money(save)}` : ''}</span></div>`).join('')}</div><p class="muted small">كلشي داخل بالسعر: كل المميزات، وبدون حد لعدد الموظفين والمواد.</p>`;
      }
      if (d.invite) $('#l-inv').innerHTML = gift(d.invite);
      if (d.mode === 'review') $('#l-note').textContent = 'نراجع طلبك، ويوصلك إيميل أول ما يتفعل';
      if (d.mode === 'closed') {
        $('#l-note').textContent = 'التسجيل مسدود هسه. راسلنا ونخبرك أول ما يفتح';
        box.querySelectorAll('[data-cta]').forEach(a => { a.textContent = 'راسلنا واتساب'; a.href = waLink(WHATSAPP, 'هلا، أريد أسجل مطعمي بمخزني'); a.target = '_blank'; a.rel = 'noopener'; });
      }
    }, () => {});
  }
  const gift = v => `<div class="land-gift">${I.gift}<span><b>${esc(v.name)}</b> دعاك: تاخذ ${daysText(v.days)} زيادة ويه أول اشتراك</span></div>`;
  // بصفحة التسجيل: يبيّن الهدية، أو خانة صغيرة للي وصله الكود بدون رابط
  function inviteField(el) {
    const show = v => { el.innerHTML = `<div class="note">🎁 <b>${esc(v.name)}</b> دعاك: تاخذ ${daysText(v.days)} زيادة ويه أول اشتراك</div>`; };
    const field = () => {
      el.innerHTML = '<button type="button" class="linkish small" id="iv-open">عندي كود هدية من مطعم ثاني</button>';
      $('#iv-open').onclick = () => {
        el.innerHTML = '<label class="f">كود الهدية<input class="input center num" id="iv-code" maxlength="8" dir="ltr" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><div class="small" id="iv-msg" role="status"></div>';
        const inp = $('#iv-code'); inp.focus();
        inp.oninput = async () => {
          const c = inp.value.trim().toUpperCase(); store.del(REF); $('#iv-msg').textContent = '';
          if (c.length !== 8) return;
          const d = await API.landingInfo(c).catch(() => null);
          if (!inp.isConnected || inp.value.trim().toUpperCase() !== c) return;
          if (d?.invite) { store.set(REF, c); show(d.invite); } else if (d) $('#iv-msg').innerHTML = '<span style="color:var(--bad)">هذا الكود غلط</span>';
        };
      };
    };
    if (!ref()) return field();
    API.landingInfo(ref()).then(d => { if (!el.isConnected) return; if (d.invite) show(d.invite); else { store.del(REF); field(); } }, () => {});
  }
  return { page, inviteField, ref, done: () => store.del(REF), keep: code => store.set(REF, code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)) };
};
