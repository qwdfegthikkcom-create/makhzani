/* مخزني — صفحة التعريف: يشوفها كل من يفتح رابط الموقع من المتصفح. الصور مرسومة هنا بأرقام مثال، وصورة مشاركة الرابط بمجلد landing */
window.MKLanding = function (ctx) {
  'use strict';
  const { $, API, I, esc, money, store, waLink, WHATSAPP, daysText } = ctx;
  const REF = 'mk-ref'; // كود المطعم اللي دعاه، يبقى محفوظ لحد ما يسجل
  const ref = () => store.get(REF, '');
  const ask = 'هلا، أريد أعرف أكثر عن مخزني';
  const known = () => !!(store.get('mk-email') || store.get('mk-code')); // دخل من هذا الجهاز قبل

  // الصور مرسومة هنا مو لقطات شاشة: كل صورة تگول شي واحد، وبخط كبير ينقرا من الموبايل
  const pic = (cls, alt, html) => `<div class="${cls}" role="img" aria-label="${alt}"><div aria-hidden="true">${html}</div></div>`;
  const NOTIF = `<div class="land-notif" data-eg><div class="logo-mark">م</div><div><b>سحب: لحم غنم</b>علي سحب 4 كيلو</div></div>`;
  const PARTS = [
    ['الموظف يكتب شكد سحب', 'من موبايله، وبرمز سري. يختار المادة ويكتب الكمية ويأكد.', 'شاشة الموظف: سحب 4 كيلو لحم غنم',
      '<b class="t" data-eg>سحب: لحم غنم</b><div class="q"><b class="num">4</b> كيلو</div><span class="btn block">تأكيد سحب</span>'],
    ['وإنت تعرف ربحك الصافي', 'البيع، ناقص كلفة الأكل، ناقص المصاريف. رقم واحد واضح لكل شهر.', 'شاشة الربح الصافي: البيع ناقص كلفة الأكل والمصاريف',
      `<span class="t">ربحك هذا الشهر</span><b class="p num">${money(1250000)}</b>${[['البيع', 9000000], ['كلفة الأكل', -4500000], ['الإيجار والرواتب', -3250000]].map(([k, v]) => `<div class="r"><span>${k}</span><b class="num">${money(v)}</b></div>`).join('')}`],
  ];
  const IDEA = [['بدون مخزني', 'x', ['ما تدري منو أخذ المادة وشكد', 'المادة تخلص وقت الزحمة', 'الناقص تكتشفه متأخر']],
    ['ويه مخزني', 'check', ['كل سحب مكتوب باسم الموظف ووقته', 'يوصلك تنبيه قبل ما تخلص', 'الجرد يكشفلك الناقص وقيمته']]];
  const MORE = ['3 مخازن، وكل واحد يتحمل آلاف المواد', 'جرد أسبوعي أو نصف شهري أو شهري', 'تنبيه قبل ما تخلص المادة', 'كلفة وربح كل أكلة', 'المبيعات والمصاريف', 'ديون الموردين والفواتير', 'قائمة طلب تندز بالواتساب', 'المطبخ يطلب وإنت توافق', 'تواريخ الصلاحية', 'هدر الأكل', 'أكثر من فرع بحساب واحد', 'تقارير Excel وطباعة', 'السحب ينحفظ حتى بدون نت', 'مراسلة الدعم من التطبيق'];
  const STEPS = [['سجّل مطعمك', 'اسم المطعم ورقمك وإيميلك. دقيقة وحدة.'], ['ضيف موادك', 'عندك 3 مخازن. اكتب موادك وأسعارها، أو جيبها من ملف Excel.'], ['انطي الموظف رمزه', 'يفتح الرابط من موبايله ويبدي يسجل.']];
  const FAQ = [
    ['أحتاج جهاز خاص؟', 'لا. يشتغل على أي موبايل أو حاسبة، آيفون أو أندرويد، وتگدر تضيفه أيقونة على الشاشة.'],
    ['شنو يصير من تخلص التجربة؟', 'بياناتك تبقى محفوظة وتشوفها. حتى ترجع تسجل حركات، تشترك.'],
    ['شلون أدفع؟', 'تحوّل المبلغ وتدز صورة التحويل من داخل التطبيق. نتأكد ونفعّل اشتراكك.'],
    ['منو يشوف بيانات مطعمي؟', 'إنت والمدراء اللي تضيفهم. الموظف يشوف المواد اللي يسحب منها بس، وما يشوف الأسعار ولا الأرباح.'],
  ];

  function page() {
    const cta = (cls = '') => `<a class="btn ${cls}" data-cta href="#/signup">جرّبه 5 أيام مجاناً</a>`;
    $('#app').innerHTML = `<div class="land">
      <header class="land-top"><div class="brandline"><div class="logo-mark">م</div><b>مخزني</b></div><div class="land-in">${MKI18N.button()}<a class="btn ${known() ? '' : 'ghost '}sm" href="#/enter">دخول</a></div></header>
      <section class="land-hero"><div>
        <div id="l-inv"></div>
        <h1>كل شي يطلع من مخزنك، يوصلك</h1>
        <p>مخزني يسجل كل سحب واستلام بمطعمك أو الكافيه، وينبهك بموبايلك أول ما تطلع مادة أو تقرب تخلص.</p>
        <div class="land-go">${cta()}<a class="btn line" href="#/demo">شوف مثال</a></div><small id="l-note">ما تحتاج بطاقة ولا جهاز خاص</small></div>
        ${pic('land-pic', 'موبايل المدير وصله إشعار: علي سحب 4 كيلو لحم غنم', `<b class="num">9:14</b>${NOTIF}`)}</section>
      <section class="land-box"><h2>شنو فكرة مخزني؟</h2><div class="land-idea">${IDEA.map(([h, ic, li]) => `<div class="${ic}"><b>${h}</b><ul>${li.map(t => `<li>${I[ic]}<span>${t}</span></li>`).join('')}</ul></div>`).join('')}</div></section>
      ${PARTS.map(([h, p, alt, html]) => `<section class="land-part"><div><h2>${h}</h2><p>${p}</p></div>${pic('land-card', alt, html)}</section>`).join('')}
      <section class="land-box"><h2>كل شي بيه</h2><ul class="land-more">${MORE.map(x => `<li>${x}</li>`).join('')}</ul></section>
      <section class="land-box"><h2>شلون تبدي</h2><ol class="land-steps">${STEPS.map(([t, d]) => `<li><b>${t}</b><span>${d}</span></li>`).join('')}</ol></section>
      <section class="land-box" id="l-price" hidden></section>
      <section class="land-box"><h2>أسئلة تتكرر</h2><div class="list">${FAQ.map(([q, a]) => `<details class="fold"><summary><b>${q}</b></summary><p>${a}</p></details>`).join('')}</div></section>
      <section class="land-end"><h2>جرّبه بمطعمك</h2><p>5 أيام مجاناً، وإذا ما عجبك تتركه.</p>${cta('block')}<a class="btn ghost block" href="#/demo">شوف مثال قبل ما تسجل</a><a class="btn ghost block" target="_blank" rel="noopener" href="${waLink(WHATSAPP, ask)}">اسألنا واتساب</a></section>
      <footer class="small muted center"><a href="privacy.html">الخصوصية</a> · <a href="terms.html">الشروط</a></footer></div>`;
    window.scrollTo(0, 0);
    const box = $('.land');
    API.landingInfo(ref()).then(d => {
      if (!box.isConnected) return;
      if (d.monthly) {
        $('#l-price').hidden = false;
        $('#l-price').innerHTML = `<h2>السعر</h2><div class="card offer">${d.first ? `<span class="tag">خصم أول شهر</span><s class="was num">${money(d.monthly)}</s><b class="num">${money(d.first)}</b><span>أول شهر، وبعدها <b class="num">${money(d.monthly)}</b> بالشهر</span>` : `<b class="num">${money(d.monthly)}</b><span>بالشهر</span>`}</div><p class="muted small">كلشي داخل بالسعر: كل المميزات، والمخازن الثلاثة، وبدون حد لعدد الموظفين.</p>`;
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
  return { page, known, inviteField, ref, done: () => store.del(REF), keep: code => store.set(REF, code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)) };
};
