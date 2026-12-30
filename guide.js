/* مخزني — طريق المطعم الجديد، والشرح داخل الصفحات (زر "؟")، وترتيب صفحة المزيد. كل شرح مكتوب هنا بس */
(function () {
  'use strict';
  /* ---------- النصوص ---------- */
  // بالمزيد: أربع مجموعات بدل قائمة طويلة. show: متى تطلع
  const GROUPS = [
    { id: 'buy', t: 'الشراء والموردين', ic: 'truck', k: [['suppliers', 'الموردين والفواتير', 'الفواتير والدفعات والديون', 'truck'], ['order', 'قائمة الطلب', 'النواقص جاهزة تندز للمورد بالواتساب', 'cart'], ['expiry', 'الصلاحيات', 'شنو منتهي وشنو قرب ينتهي', 'clock']] },
    { id: 'sell', t: 'البيع والربح', ic: 'sale', k: [['sales', 'المبيعات', 'سجّل شكد بعت، والمكونات تنقص من المخزن', 'sale'], ['recipes', 'الوصفات وكلفة الأكل', 'شكد تكلفك كل أكلة وشكد تربح منها', 'pot'], ['profit', 'الربح الصافي', 'ربحك بعد الإيجار والرواتب والغاز', 'net', r => r.my_role === 'owner']] },
    { id: 'check', t: 'الجرد والتقارير', ic: 'chart', k: [['count', 'الجرد وكشف النقص', 'شكد لازم يبقى، وشكد موجود فعلاً', 'count'], ['reports', 'التقارير', 'المصروف والتالف وأكثر المواد', 'chart'], ['branches', 'كل الفروع', 'بيع وربح كل فرع بصفحة وحدة', 'net', (r, all) => all.length > 1], ['transfer', 'النقل بين الفروع', 'تنقص من فرع وتنضاف للثاني سوية', 'swap', (r, all) => all.length > 1], ['import', 'استيراد من Excel', 'ضيف كل موادك من ملف واحد', 'in']] },
    { id: 'set', t: 'الموظفين والإعدادات', ic: 'team', k: [['team', 'الموظفين والمدراء', 'الموظفين ورموزهم، ودعوة مدراء', 'team'], ['requests', 'طلبات المطبخ', 'الموظف يطلب، وإنت توافق أو ترفض', 'hand'], ['settings', 'الإعدادات', 'اسم المطعم والدوام والتنبيهات', 'gear']] },
  ];
  // شرح كل صفحة: العنوان، وبعدها خطوات قصيرة. الصفحات الفرعية تاخذ شرح الصفحة الأم.
  // [ميزة، خطوة]: تطلع بس إذا الميزة شغالة
  const HELP = {
    home: ['الرئيسية', 'اضغط <b>دخول إلى المخزن</b>، وتطلعلك مخازنك الثلاثة.', 'من الأزرار: <b>استلام</b> للبضاعة الداخلة، و<b>سحب</b> للطالعة، و<b>جرد</b> حتى تعد الموجود.', 'الشي اللي يحتاجك يطلع هنا: مواد قربت تخلص، أو موعد جرد، أو طلب من موظف.'],
    items: ['المخازن', 'عندك 3 مخازن. افتح واحد وضيف مواده بنفسك من زر <b>+</b>.', 'تگدر تغير أسماء المخازن، مثلاً: الثلاجة، المواد الجافة، المشروبات.', 'اضغط على أي مادة حتى تشوف حركاتها أو تعدلها أو تنقل منها لمخزن ثاني.', 'اطبع ملصقات QR والصقها على الرفوف، فالموظف يصورها بدل ما يدوّر بالقائمة.'],
    item: ['صفحة المادة', 'تشوف الباقي من المادة، ومنو سحب منها ومتى.', ['forecast', '<b>يكفيك تقريباً</b>: نحسبها من سحبك بآخر أسبوعين، وتطلع بعد 3 أيام شغل.'], '<b>تعديل المادة</b> يغير السعر والحد الأدنى. من ينزل الباقي تحت الحد الأدنى يوصلك تنبيه.', 'حركة مسجلة غلط؟ اضغط عليها جوه وألغيها.'],
    open: ['الموجود عندك هسه', 'اكتب شكد عندك من كل مادة اليوم. هاي بداية الحساب.', 'المادة اللي ما عندك منها، اتركها فارغة.', '<b>السعر</b> إنت تحدده: شكد تشتري الوحدة. منه تنحسب قيمة مخزنك وكلفة أكلاتك.', 'تسويها مرة وحدة بس. بعدها الاستلام والسحب يغيرون الرقم لحالهم.'],
    import: ['استيراد من Excel', 'إذا عندك مواد هواي بملف، ضيفها كلها مرة وحدة.', 'نزّل النموذج، اكتب موادك، وبعدها اختار المخزن والملف. تراجعها قبل ما تنضاف.'],
    move: ['تسجيل حركة', '<b>استلام</b>: بضاعة دخلت. <b>سحب</b>: مادة طلعت للمطبخ. <b>تالف</b>: مادة خربت.', ['spoil', 'أكلة جاهزة خربت؟ من <b>تالف</b> اضغط <b>سجّل الأكلة</b>، وتنقص مكوناتها لحالها.'], 'اختار المادة، اكتب الكمية، واضغط حفظ.', 'غلطت؟ من <b>السجل</b> اضغط على الحركة وألغيها.'],
    log: ['السجل', 'كل حركة بالمخزن: منو سواها، وشكد، وبيا وقت.', 'اضغط على أي حركة حتى تشوف تفاصيلها أو تلغيها.'],
    alerts: ['التنبيهات', 'كل سحب كبير، أو خارج الدوام، أو مادة قربت تخلص، يطلع هنا.', 'التنبيهات هواي؟ من <b>الإعدادات</b> طفّي "نبهني على كل سحب"، ويبقى المهم بس.'],
    suppliers: ['الموردين والفواتير', 'ضيف المورد مرة وحدة، وبعدها سجّل فواتيره.', 'الفاتورة تزيد المخزن لحالها، فلا تسجلها استلام مرة ثانية.', 'من تدفع للمورد سجّل الدفعة، ويطلعلك شكد باقي عليك.'],
    order: ['قائمة الطلب', 'كل مادة نزلت تحت الحد الأدنى، أو ما تكفي 3 أيام على سحبك، تطلع هنا جاهزة.', 'عدّل الكمية، ودزها للمورد بالواتساب.'],
    expiry: ['الصلاحيات', 'المواد المنتهية والقريبة تنتهي.', 'التاريخ تكتبه وقت الاستلام أو بالفاتورة.'],
    sales: ['المبيعات', 'اكتب شكد بعت من كل أكلة باليوم.', 'المكونات تنقص من المخزن لحالها حسب الوصفة.', 'تحتاج وصفات أول. إذا ما عندك، ابدي من <b>الوصفات</b>.'],
    spoil: ['أكل خربان', 'أكلة جاهزة احترقت أو رجّعها الزبون؟ اكتب عددها هنا.', 'مكوناتها تنقص من المخزن، وكلفتها تنحسب خسارة، وما تنحسب بيع.', 'الموظف يگدر يسجلها هم من موبايله، من <b>تالف</b>، ويوصلك تنبيه.'],
    requests: ['طلبات المطبخ', 'الموظف يجمع المواد اللي يحتاجها ويدزلك طلب. يوصلك تنبيه، وتوافق أو ترفض.', 'تگدر تنقص الكمية قبل ما توافق. المخزن ما ينقص إلا بعد موافقتك.', 'تشغلها لكل موظف وحده: افتح <b>الموظفين</b>، اضغط على اسمه، وشغّل <b>يطلب موافقة قبل ما يسحب</b>.'],
    recipes: ['الوصفات وكلفة الأكل', 'اكتب مكونات كل أكلة وكمياتها، ويطلعلك شكد تكلفك وشكد تربح.', 'مو ضرورية بالبداية. سويها بعد ما يتعود فريقك على السحب.'],
    profit: ['الربح الصافي', 'البيع ناقص كلفة الأكل وناقص مصاريفك: الإيجار والرواتب والغاز.', 'ضيف مصاريفك مرة وحدة بالشهر.'],
    count: ['الجرد وكشف النقص', 'اختار كل شكد تجرد: <b>أسبوعي</b>، <b>نصف شهري</b>، أو <b>شهري</b>. من يجي الموعد يوصلك تنبيه.', 'اختار المخزن، عدّ الموجود فعلاً واكتبه. مو لازم كل المواد مرة وحدة.', 'النظام يقارنه بالمفروض يبقى، ويطلعلك الناقص وقيمته.', 'تريد الموظف يعد بدالك؟ افتح <b>الموظفين</b>، اضغط على اسمه، وشغّل <b>يجرد المخزن</b>. يعد من موبايله، وإنت تراجع وتوافق.'],
    branches: ['كل الفروع', 'بيع وربح وتالف كل فرع، بصفحة وحدة. اختار اليوم أو الشهر.', 'اضغط <b>افتح هذا الفرع</b> حتى تدخل عليه وتشوف تفاصيله.'],
    shift: ['النقل بين المخازن', 'اختار من يا مخزن وإلى يا مخزن، واكتب الكمية.', 'تنقص من الأول وتنضاف للثاني سوية، ويه تاريخ صلاحيتها. وما تنحسب مصروف.', 'نقلت غلط؟ افتح النقل واضغط <b>إلغاء النقل</b>.', 'أمين المخزن يگدر ينقل من موبايله، من زر <b>نقل</b>.'],
    transfer: ['النقل بين الفروع', 'اختار الفرع والمواد. تنقص من هذا الفرع وتنضاف للثاني سوية.'],
    reports: ['التقارير', 'اختار الفترة، وشوف شكد صرفت وشكد تلف ومنو أكثر واحد سحب.', 'تگدر تنزلها Excel أو تطبعها.'],
    team: ['الموظفين والمدراء', 'زر <b>+</b> يضيف موظف. اختارله رمز سري من 4 أرقام أو أكثر.', 'دزله رابط الدخول، أو علّق الـQR بالمطبخ. يفتحه ويكتب رمزه بس. وإذا دخل بدون الرابط، يكتب <b>كود المطعم</b> ورمزه. تريد تشوف صفحته؟ اضغط <b>افتح صفحة الموظف هنا</b>.', ['requests', 'تريد توافق على كل سحب؟ اضغط على اسم الموظف، وشغّل <b>يطلب موافقة قبل ما يسحب</b>.'], ['count', 'وتريده يجرد المخزن من موبايله؟ شغّل <b>يجرد المخزن</b>.'], 'المندوب يجي وإنت مو موجود؟ شغّل <b>يستلم البضاعة ويضيف مواد</b>. الموظف يسجل اللي وصل، ويوصلك تنبيه.', 'تريده يشتغل بمخزن واحد بس؟ اضغط على اسمه وطفّي المخازن الباقية، وما يشوف موادها.', 'المدير غير الموظف: يدخل بإيميله ويشوف كلشي.'],
    settings: ['الإعدادات', 'اكتب وقت دوامك صح، لأن أي سحب خارجه يوصلك كتنبيه خطر.', 'من هنا تختار شنو يوصلك من تنبيهات، ووقت ملخص اليوم.'],
    chat: ['راسل الإدارة', 'اكتب سؤالك أو مشكلتك، وتوصلنا مباشرة.', 'جوابنا يطلع هنا، ويوصلك تنبيه. شغّل إشعارات الموبايل حتى ما يفوتك.', 'كل مدراء مطعمك يشوفون هاي المحادثة. الموظفين ما يشوفوها.'],
    pay: ['الاشتراك والدفع', 'حوّل مبلغ الشهر، وبعدها اضغط <b>دز للتأكيد</b>.', 'من نتأكد من التحويل يتفعل حسابك، ويوصلك تنبيه.', 'جوه بالصفحة رابط <b>ادعُ مطعم ثاني</b>: إذا اشترك، تاخذون إنت وهو أيام زيادة.'],
  };
  const PARENT = { labels: 'items', invoice: 'suppliers', supplier: 'suppliers', recipe: 'recipes', sale: 'sales', deduct: 'sales', counted: 'count' };
  const FAQ = [
    ['الموظف ما يگدر يدخل', 'الموظف ما عنده إيميل. يدخل من زر <b>دخول موظف</b>، مو من صفحة المدير. يكتب <b>كود المطعم</b> بالخانة الأولى، ورمزه السري بالثانية. إذا كتب الرمز غلط هواي مرات ينقفل مؤقتاً. تگدر تغيرله الرمز من <a href="#/team">الموظفين</a>.'],
    ['سجلت حركة غلط', 'افتح <a href="#/log">السجل</a>، اضغط على الحركة، واختار إلغاء. الكمية ترجع مثل ما چانت. والموظف يگدر يلغي غلطه بنفسه خلال 10 دقايق، من زر حركاتي فوگ بصفحته.'],
    ['ما توصلني التنبيهات بالموبايل', 'لازم تضيف مخزني لشاشة الموبايل وتفتحه من أيقونته، وبعدها تضغط "تشغيل" و"سماح". <button type="button" class="link" data-install="مخزني">وريني الخطوات</button>'],
    ['الأرقام بالتطبيق غير الموجود بالمخزن', 'سوّي <a href="#/count">جرد</a>. تكتب الموجود فعلاً، والنظام يصلح الرقم ويگلك شكد الناقص.', 'count'],
    ['أريد أوافق قبل ما ينسحب أي شي', 'من <a href="#/team">الموظفين</a> اضغط على اسم الموظف وشغّل "يطلب موافقة قبل ما يسحب". يدزلك طلب، ويطلعلك بالرئيسية وبالتنبيهات.', 'requests'],
    ['المندوب جاب بضاعة وآني مو موجود', 'من <a href="#/team">الموظفين</a> اضغط على اسم الموظف وشغّل "يستلم البضاعة ويضيف مواد". يفتح <b>استلام</b> بصفحته، يختار المادة أو يضيفها جديدة، ويكتب الكمية. ومن تكتب الفاتورة بعدين، النظام يسألك إذا هي نفس البضاعة، حتى ما تنحسب مرتين.'],
    ['النت انقطع', 'الموظف يكمل شغله عادي. الحركات تنحفظ بموبايله وتنرسل أول ما يرجع النت.'],
    ['عندي فرع ثاني', ['من <a href="#/more">المزيد</a> جوه اضغط "إضافة مطعم أو فرع ثاني". كل فرع مخزنه لحاله.', ['transfer', 'تگدر تنقل المواد بينهم من <a href="#/transfer">النقل بين الفروع</a>.'], ['branches', 'وتشوف أرقامهم سوية من <a href="#/branches">كل الفروع</a>.']]],
  ];
  // الصفحة المفتوحة ← اسم شرحها. يرجع null إذا ما إلها شرح
  const topic = name => { const k = PARENT[name] || name || 'home'; return Object.hasOwn(HELP, k) ? k : null; };
  // خطوات البداية. d: مواد، برصيد، موظفين، سحب مسجل، الإشعارات ('on'، 'none' إذا الجهاز ما يدعمها)، skip: خطوات تخطاها
  function path(d) {
    const s = [{ k: 'items', ok: d.items > 0 }, { k: 'open', ok: d.stocked > 0 || d.out }, { k: 'team', ok: d.staff > 0, opt: true }, { k: 'push', ok: d.push === 'on', opt: true }, { k: 'out', ok: d.out }]
      .filter(x => x.k !== 'push' || d.push !== 'none').map(x => ({ ...x, skip: !x.ok && !!x.opt && !!d.skip?.includes(x.k) }));
    return { steps: s, now: s.find(x => !x.ok && !x.skip)?.k || null, n: s.filter(x => x.ok || x.skip).length, done: d.items > 0 && !!d.out };
  }
  window.MKGuidePath = { path, topic, HELP, GROUPS, PARENT };

  /* ---------- الواجهة ---------- */
  window.MKGuide = function (ctx) {
    const { on, pageOff, RQ, $, $$, S, API, routes, I, esc, fmt, uuid, store, rid, go, shell, sheet, closeSheet, busy, toast, failBox, canWrite, loadItems, push, waLink, WHATSAPP, SUMMARY_HOURS } = ctx;
    // حالة البداية محفوظة لكل مطعم: done خلصها، skip الخطوات اللي تخطاها، party رسالة "خلصت" بعدها تطلع
    const all = () => store.get('mk-start', {}), mine = () => all()[rid()] || {}, keep = patch => store.set('mk-start', { ...all(), [rid()]: { ...mine(), ...patch } });

    /* ----- زر "؟": شرح الصفحة المفتوحة، بدون ما يطلع منها ----- */
    const steps = list => `<ol class="how num-how">${list.map((t, i) => `<li><span class="step-ic">${i + 1}</span><div>${t}</div></li>`).join('')}</ol>`;
    const here = () => location.hash.replace(/^#\/?/, '').split('/')[0];
    // يشيل السطور اللي ميزتها موقوفة
    const shown = list => list.filter(x => !Array.isArray(x) || on(x[0])).map(x => Array.isArray(x) ? x[1] : x);
    function help() {
      const k = topic(here()); if (!k) return go('#/help');
      const [t, ...list] = shown(HELP[k]);
      sheet(`<h3>${t}</h3>${steps(list)}<div class="row2" style="margin-top:18px"><button type="button" class="btn" id="h-ok">فهمت</button><a class="btn ghost" href="#/help">كل الشرح</a></div>`, el => { $('#h-ok', el).onclick = closeSheet; });
    }
    document.addEventListener('click', e => { if (e.target.closest?.('#help-btn')) help(); });
    const button = () => here() === 'help' ? '' : `<button type="button" class="icon-btn help-btn" id="help-btn" aria-label="شرح هاي الصفحة">؟</button>`;

    /* ----- طريق المطعم الجديد ----- */
    const need = () => !mine().done && canWrite();
    // يرجع null إذا المطعم خلص البداية. الطلبات الزايدة للمطعم الجديد بس
    async function load() {
      if (!need()) return null;
      const [staff, out] = await Promise.all([API.staff(rid()), API.movements(rid(), { type: 'out', limit: 1 })]);
      return { staff: staff.length, out: out.length > 0 };
    }
    function state(start, items) {
      if (!start || !need()) return null;
      const p = push.state(), r = path({ items: items.length, stocked: items.filter(i => +i.stock > 0).length, staff: start.staff, out: start.out, push: p === 'unsupported' ? 'none' : p, skip: mine().skip });
      if (r.done) { keep({ done: true, party: mine().seen ? Date.now() : 0 }); return null; }
      if (!mine().seen) keep({ seen: true });
      return r;
    }
    const STEP = {
      items: ['ضيف مواد مخزنك', 'افتح مخزن من الثلاثة، واكتب موادك وأسعارها.', () => '<a class="btn block" href="#/items">افتح المخازن</a><a class="btn ghost block" href="#/import">عندي ملف Excel</a>'],
      open: ['اكتب الموجود عندك هسه', 'شكد عندك اليوم من كل مادة، وشكد سعرها؟ تسويها مرة وحدة.', () => '<a class="btn block" href="#/open">اكتب الكميات</a>'],
      team: ['ضيف موظفينك', 'كل موظف يدخل برمزه من موبايله، وكل سحب يطلع باسمه.', () => '<a class="btn block" href="#/team">ضيف موظف</a><button type="button" class="link" data-skip="team">أشتغل وحدي، بعدين</button>'],
      push: ['خلي التنبيه يوصل موبايلك', 'حتى تعرف بكل سحب وإنت مو بالمطعم.', () => push.banner().replace('margin-bottom:12px', '') + '<button type="button" class="link" data-skip="push">بعدين</button>'],
      out: ['سجّل أول سحب', 'اختار مادة واكتب كمية طلعت للمطبخ. بعدها مخزنك جاهز.', () => '<a class="btn block" href="#/move/out">سجّل سحب</a>'],
    };
    const card = r => `<section class="card path" aria-labelledby="path-t">
      <div class="banner"><h2 id="path-t">جهّز مخزنك</h2><span class="small muted"><span class="num">${r.n}</span> من <span class="num">${r.steps.length}</span></span></div>
      <div class="track"><div class="fill" style="width:${Math.max(4, r.n / r.steps.length * 100).toFixed(0)}%"></div></div>
      <ol>${r.steps.map((s, i) => { const [t, d, act] = STEP[s.k], cur = s.k === r.now; return `<li class="${s.ok || s.skip ? 'ok' : cur ? 'cur' : ''}" ${cur ? 'aria-current="step"' : ''}><span class="n">${s.ok ? I.check : i + 1}</span><div><b>${t}</b>${s.skip ? '<span class="small muted">لبعدين</span>' : ''}${cur ? `<p class="small muted">${d}</p><div class="stack">${act()}</div>` : ''}</div></li>`; }).join('')}</ol>
      <button type="button" class="link" id="path-x">أعرف الشغل، ما أحتاج الخطوات</button></section>`;
    // رسالة ليوم واحد بعد ما يخلص البداية
    const party = () => Date.now() - (mine().party || 0) < 864e5 ? `<div class="note ok banner" style="margin-bottom:12px"><span><b>🎉 مخزنك صار يشتغل</b><br>شوف شنو تسوي كل يوم.</span><a class="btn sm" href="#/help">وريني</a></div>` : '';
    function bind(redraw) {
      $$('[data-skip]').forEach(b => b.onclick = () => { keep({ skip: [...(mine().skip || []), b.dataset.skip] }); redraw(); });
      $('#path-x') && ($('#path-x').onclick = () => { keep({ done: true }); redraw(); });
    }

    /* ----- الموجود عندك هسه: رصيد البداية لكل المواد بصفحة وحدة ----- */
    routes.open = async () => {
      shell('items', '<div class="empty">لحظة…</div>', { back: '#/home', title: 'الموجود عندك هسه' });
      if (!canWrite()) { $('#main').innerHTML = '<div class="note bad">الاشتراك منتهي، فما تگدر تسجل هسه.</div>'; return; }
      try {
        await loadItems(true);
        if (here() !== 'open') return;
        const items = S.items.filter(i => !i.archived && +i.stock === 0), groups = {}, key = 'mk-open-' + rid(), draft = store.get(key, {});
        items.forEach(i => (groups[i.category] = groups[i.category] || []).push(i));
        if (!items.length) { $('#main').innerHTML = S.items.length ? '<div class="card empty">كل موادك إلها رصيد ✓<br>إذا الرقم غلط، صلّحه من الجرد.</div><a class="btn block" style="margin-top:12px" href="#/count">افتح الجرد</a>' : '<div class="card empty">ضيف مواد أول</div><a class="btn block" style="margin-top:12px" href="#/items">المخازن</a>'; return; }
        $('#main').innerHTML = `<div class="note" style="margin-bottom:4px">اكتب شكد عندك من كل مادة، وسعر الوحدة اللي تشتري بيه. اللي ما عندك منها اتركها فارغة.<br><span class="small">السعر إنت تحدده، وتگدر تكتبه أو تغيره بعدين من صفحة المادة.</span></div>
          <form id="of" novalidate>${Object.entries(groups).map(([g, list]) => `<div class="section-h"><h2>${esc(g)}</h2></div><div class="list"><div class="count-row two small muted" aria-hidden="true"><span></span><span>الكمية</span><span>السعر</span></div>${list.map(i => `<div class="count-row two"><div><b>${esc(i.label)}</b><div class="small muted">${esc(i.unit)}</div></div>
            <input class="input num" type="number" inputmode="decimal" min="0" step="any" data-o="${i.id}" value="${esc(draft[i.id] ?? '')}" placeholder="0" aria-label="الموجود من ${esc(i.name)} بالـ${esc(i.unit)}">
            <input class="input num" type="number" inputmode="decimal" min="0" step="any" data-pr="${i.id}" value="${esc(draft['pr-' + i.id] ?? (+i.cost_price || ''))}" placeholder="${i.cost_currency === 'USD' ? 'دولار' : 'دينار'}" aria-label="سعر ${esc(i.unit)} ${esc(i.name)} بال${i.cost_currency === 'USD' ? 'دولار' : 'دينار'}"></div>`).join('')}</div>`).join('')}
          <div class="save-bar"><button class="btn block" id="o-go">حفظ</button></div></form>`;
        const remember = (inp, k) => inp.oninput = () => { const d = store.get(key, {}); if (inp.value === '') delete d[k]; else d[k] = inp.value; store.set(key, d); };
        $$('[data-o]').forEach(inp => remember(inp, inp.dataset.o)); $$('[data-pr]').forEach(inp => remember(inp, 'pr-' + inp.dataset.pr));
        const ids = {}; // نفس الرقم لنفس المادة، حتى إذا انقطع النت وعادها ما تنحسب مرتين
        $('#of').onsubmit = e => {
          e.preventDefault();
          const nameOf = id => S.items.find(i => i.id === id).name;
          const bad = $$('[data-o], [data-pr]').find(i => i.validity.badInput || (i.value !== '' && !(+i.value >= 0)));
          if (bad) { bad.focus(); return toast(`${bad.dataset.o ? 'الموجود من ' + nameOf(bad.dataset.o) : 'سعر ' + nameOf(bad.dataset.pr)} غير صحيح`, 'danger'); }
          const lines = $$('[data-o]').filter(i => +i.value > 0).map(i => ({ item_id: i.dataset.o, qty: +i.value, client_id: ids[i.dataset.o] = ids[i.dataset.o] || uuid() }));
          const prices = $$('[data-pr]').filter(i => +i.value !== +items.find(x => x.id === i.dataset.pr).cost_price);
          if (!lines.length && !prices.length) return toast('اكتب الموجود لمادة وحدة على الأقل', 'danger');
          busy($('#o-go'), async () => {
            // الأسعار أول، حتى قيمة المخزن تنحسب صح من أول حركة
            await Promise.all(prices.map(i => API.setPrice(rid(), i.dataset.pr, i.value || 0)));
            if (lines.length) await API.openStock(rid(), lines);
            store.del(key); S.itemsAt = 0;
            toast(lines.length ? `انحفظ الموجود لـ ${fmt(lines.length)} مادة ✓` : 'انحفظت الأسعار ✓', 'ok'); go('#/home');
          });
        };
      } catch (e) { failBox(e); }
    };

    /* ----- صفحة الشرح ----- */
    routes.help = () => {
      if (mine().party) keep({ party: 0 });
      const hour = SUMMARY_HOURS.find(([h]) => h === +S.rest.summary_hour)?.[1];
      const line = (href, ic, t, d) => `<a class="row" href="${href}"><span class="icon-btn flat">${I[ic]}</span><div class="main"><b>${t}</b><span>${d}</span></div></a>`;
      shell('more', `<div class="stack">
        ${need() ? `<a class="note warn banner" href="#/home" style="text-decoration:none"><span><b>بعدك ما خلصت تجهيز مخزنك</b><br>كمّل الخطوات من الرئيسية.</span><b>كمّل</b></a>` : ''}
        <div class="section-h" style="margin:4px 0 0"><h2>شغلك كل يوم</h2></div>
        <div class="list">
          ${line('#/move/in', 'in', 'وصلت بضاعة؟', 'سجّلها استلام' + (on('purchases') ? '. وإذا وياها فاتورة، سجّلها من الموردين بدل الاستلام' : ''))}
          ${line('#/move/out', 'out', 'طلعت مادة للمطبخ؟', 'الموظف يسجلها سحب من موبايله، وإنت يوصلك تنبيه')}
          ${line('#/move/waste', 'trash', 'خربت مادة؟', 'سجّلها تالف حتى ما تنحسب ناقصة' + (on('spoil') ? '. والأكلة الجاهزة هم' : ''))}
          ${line('#/alerts', 'bell', 'بآخر اليوم', `شوف التنبيهات${hour ? `. الملخص يوصلك الساعة ${hour}` : ''}`)}
        </div>
        ${on('count') || on('order') ? `<div class="section-h" style="margin:4px 0 0"><h2>كل فترة</h2></div>
        <div class="list">
          ${line('#/count', 'count', 'جرد كل مخزن', 'أسبوعي أو نصف شهري أو شهري، ونذكّرك بموعده')}
          ${line('#/order', 'cart', 'قائمة الطلب', 'النواقص جاهزة تندز للمورد')}
        </div>` : ''}
        <div class="note">بأي صفحة، اضغط <b class="help-mini">؟</b> فوگ ويطلعلك شرحها.</div>
        <div class="section-h" style="margin:4px 0 0"><h2>أسئلة تتكرر</h2></div>
        <div class="list">${FAQ.filter(x => !x[2] || on(x[2])).map(([q, a]) => `<details class="fold"><summary><b>${q}</b></summary><p>${shown([].concat(a)).map(t => `<span>${t}</span>`).join(' ')}</p></details>`).join('')}</div>
        ${on('chat') ? '<a class="btn block" href="#/chat">ما لگيت جوابك؟ راسل الإدارة</a>' : ''}
        <a class="btn ghost block" target="_blank" rel="noopener" href="${waLink(WHATSAPP, `هلا، أحتاج مساعدة بمخزني. مطعم ${S.rest.name} (كود ${S.rest.code})`)}">${on('chat') ? 'أو واتساب' : 'ما لگيت جوابك؟ راسلنا واتساب'}</a>
      </div>`, { back: '#/more', title: 'شلون أشتغل؟' });
    };

    /* ----- قائمة المزيد: مجموعات تنفتح وحدة وحدة ----- */
    let open = store.get('mk-more', null);
    const groups = () => `<div class="list">${GROUPS.map(g => { const list = g.k.filter(x => (!x[4] || x[4](S.rest, S.rests)) && !pageOff(x[0])); return !list.length ? '' : `<details class="fold" data-g="${g.id}" ${open === g.id ? 'open' : ''}><summary><span class="icon-btn flat">${I[g.ic]}</span><div class="main"><b>${g.t}</b><span>${list.map(x => x[1].replace(' وكلفة الأكل', '').replace(' وكشف النقص', '')).join('، ')}</span></div></summary>
      ${list.map(([k, t, d, ic]) => `<a class="row sub" href="#/${k}"><span class="icon-btn flat">${I[ic]}</span><div class="main"><b>${t}</b><span>${d}</span></div></a>`).join('')}</details>`; }).join('')}</div>`;
    function bindGroups() {
      $$('[data-g]').forEach(d => d.addEventListener('toggle', () => {
        if (!d.open) { if (open === d.dataset.g) store.set('mk-more', open = null); return; }
        store.set('mk-more', open = d.dataset.g); $$('[data-g]').forEach(x => { if (x !== d) x.open = false; });
      }));
    }

    /* ----- الموظف: ثلاث خطوات أول مرة بس ----- */
    const staffKey = () => (S.staff?.code || '') + ':' + (S.staff?.sid || '');
    const staffTip = () => store.get('mk-staff-tip', []).includes(staffKey()) ? '' : `<div class="note" id="stip"><b>شلون تسجل؟</b>${steps(RQ.asks() ? ['اختار المواد اللي تحتاجها، واكتب كمية كل وحدة.', 'اضغط <b>دز الطلب للمدير</b> جوه.', 'انتظر جوابه. يطلعلك هنا بـ<b>طلباتي</b>.'] : ['اختار المادة، أو صوّر الـQR مالها.', 'اكتب الكمية اللي أخذتها.', 'اضغط تأكيد. وبس.'])}<button type="button" class="btn sm" id="stip-ok">فهمت</button></div>`;
    const bindStaffTip = () => { $('#stip-ok') && ($('#stip-ok').onclick = () => { store.set('mk-staff-tip', [...store.get('mk-staff-tip', []).slice(-20), staffKey()]); $('#stip').remove(); }); };

    return { button, load, state, card, party, bind, groups, bindGroups, staffTip, bindStaffTip };
  };
})();
