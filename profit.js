/* مخزني — المصاريف والربح الصافي بالشهر، لصاحب المطعم بس. الحساب بالسيرفر (owner_profit) */
(function () {
  'use strict';
  const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
  // الشهر دائماً نص مثل 2026-12-01
  const addMonth = (m, n) => { const [y, k] = m.split('-').map(Number); return new Date(Date.UTC(y, k - 1 + n, 1)).toISOString().slice(0, 10); };
  const monthText = m => MONTHS[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
  const few = t => { const a = String(t || '').split('، '); return a.length > 4 ? a.slice(0, 4).join('، ') + ' وغيرها' : a.join('، '); };
  // أسطر الحساب بالترتيب، ومجموعها يساوي الصافي بالضبط
  const lines = p => [
    ['المبيعات', p.sales], ['كلفة المكونات', -p.cost],
    ['بيع كلفته ناقصة', -p.part, few(p.part_names)], ['التالف', -p.waste, p.dish > 0 ? `منه أكل خربان بـ ${window.UI.money(p.dish)}` : ''], ['سحب خارج البيع', -p.other, few(p.other_names)],
    ['المصاريف الثابتة', -p.fixed, p.days < p.month_days ? `حصة ${p.days} يوم من ${p.month_days}` : ''], ['مصاريف مرة وحدة', -p.once],
  ].filter(([, v], i) => i < 2 || v);
  window.MKNet = { addMonth, monthText, lines };

  window.MKProfit = function (ctx) {
    const { $, $$, S, API, routes, I, esc, money, uuid, rid, shell, sheet, closeSheet, confirmBox, busy, toast, failBox, canWrite, saveFile, fileName, isoDay, dayText } = ctx;
    const thisMonth = () => isoDay().slice(0, 8) + '01', num = v => `<span class="num">${money(v)}</span>`;
    let month = null, of = null; // الشهر المعروض، ولأي مطعم

    routes.profit = async () => {
      shell('more', '<div class="empty">لحظة…</div>', { back: '#/more', title: 'الربح الصافي' });
      if (S.rest.my_role !== 'owner') { $('#main').innerHTML = '<div class="note">الربح الصافي والمصاريف لصاحب المطعم بس.</div>'; return; }
      if (of !== rid() || !month || month > thisMonth()) { of = rid(); month = thisMonth(); }
      const m = month;
      try {
        const p = await API.profit(rid(), m);
        if (location.hash !== '#/profit' || m !== month) return; // طلع أو غيّر الشهر قبل ما تكمل
        const live = p.days < p.month_days, rows = lines(p), ex = p.expenses, w = canWrite();
        const names = p.unpriced ? few(p.unpriced) : '';
        $('#main').innerHTML = `<div class="stack">
          <div class="banner" style="flex-wrap:nowrap"><button class="btn ghost sm" id="m-prev">السابق</button><b>${monthText(m)}</b><button class="btn ghost sm" id="m-next" ${m >= thisMonth() ? 'disabled' : ''}>التالي</button></div>
          ${p.sold ? `<div class="hero"><span class="lbl">${p.net < 0 ? 'الخسارة' : 'الربح الصافي'}${live ? ' لحد اليوم' : ''}</span><span class="big">${num(Math.abs(p.net))}</span>
              <span class="lbl">بعد كلفة المكونات وكل المصاريف</span></div>
            <div class="list">${rows.map(([t, v, sub]) => `<div class="row" style="cursor:default"><div class="main"><b>${t}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div><b>${num(v)}</b></div>`).join('')}
              <div class="row" style="cursor:default"><div class="main"><b>${p.net < 0 ? 'الخسارة' : 'الصافي'}</b></div><b class="${p.net < 0 ? 'diff-neg' : ''}">${num(p.net)}</b></div></div>
            ${p.part > 0 ? `<div class="note warn">${esc(few(p.part_names))}: سعر البيع أو سعر المكونات ناقص، فما دخل ربحها بالحساب.</div>` : ''}
            ${names ? `<div class="note warn">اكتب سعر ${esc(names)}، حتى ينحسب التالف والسحب صحيح.</div>` : ''}`
          : `<div class="card empty">ماكو بيع مسجل بهذا الشهر، فما نگدر نحسب الربح.</div>${w && m === thisMonth() ? '<a class="btn block" href="#/sale">+ سجّل بيع</a>' : ''}`}
          <div class="section-h" style="margin:4px 0 0"><h2>المصاريف</h2>${w ? '<button class="btn sm" id="x-add">+ مصروف</button>' : ''}</div>
          <div class="list">${ex.map(x => `<button class="row" data-x="${x.id}"><div class="main"><b>${esc(x.name)}</b><span>${x.spent_on ? `<span class="day">${dayText(x.spent_on)}</span>` : 'كل شهر'}</span></div><b>${num(x.amount)}</b></button>`).join('')
            || '<div class="empty">اكتب الإيجار والرواتب مرة وحدة، وينحسبون كل شهر لحالهم.</div>'}</div>
          ${ex.length || p.sold ? '<button class="btn ghost block" id="px">تنزيل Excel</button>' : ''}
          <p class="small muted" style="margin:0">شراء المواد لا تكتبه هنا، لأن كلفتها تنحسب لما تنباع. وفرق الجرد مو محسوب هنا، تلگاه بالتقارير.</p></div>`;
        $('#m-prev').onclick = () => { month = addMonth(m, -1); routes.profit(); };
        $('#m-next').onclick = () => { month = addMonth(m, 1); routes.profit(); };
        $('#x-add') && ($('#x-add').onclick = () => form(null));
        $$('[data-x]').forEach(b => b.onclick = () => { if (w) form(ex.find(x => x.id === b.dataset.x)); });
        $('#px') && ($('#px').onclick = () => saveFile(fileName('الربح الصافي'), window.MKExport.xlsx([
          { name: 'الربح الصافي', rows: [['البند', 'المبلغ (د.ع)', 'ملاحظة'], ['الشهر', null, monthText(m)], ...(p.sold ? [...rows.map(([t, v, sub]) => [t, v, sub || null]), ['الصافي', p.net, live ? 'لحد اليوم' : null]] : [])] },
          { name: 'المصاريف', rows: [['المصروف', 'المبلغ (د.ع)', 'النوع', 'التاريخ'], ...ex.map(x => [x.name, +x.amount, x.spent_on ? 'مرة وحدة' : 'كل شهر', x.spent_on ? window.MKExport.day(x.spent_on) : null])] }])));
      } catch (e) { failBox(e); }
    };

    function form(x) {
      const m = month, id = x ? x.id : uuid(), old = x && !x.spent_on && x.since < m; // مصروف ثابت بدا قبل هذا الشهر
      const last = addMonth(m, 1) > isoDay() ? isoDay() : new Date(Date.parse(addMonth(m, 1)) - 864e5).toISOString().slice(0, 10);
      let once = !!x?.spent_on;
      sheet(`<h3>${x ? 'تعديل ' + esc(x.name) : 'مصروف جديد'}</h3><form class="stack" id="xf" novalidate>
          ${x ? '' : `<div class="seg"><button type="button" class="on" data-o="0">كل شهر</button><button type="button" data-o="1">مرة وحدة</button></div>
          <div class="chips" style="flex-wrap:wrap">${['الإيجار', 'الرواتب', 'الكهرباء', 'المولدة', 'الغاز', 'الماي', 'الإنترنت', 'الضريبة', 'صيانة'].map(n => `<button type="button" class="chip" data-nm="${MKI18N.tr(n)}">${n}</button>`).join('')}</div>`}
          <label class="f">الاسم<input class="input" id="x-n" maxlength="60" value="${esc(x?.name || '')}"></label>
          <label class="f"><span>المبلغ بالدينار <small id="x-h"></small></span><input class="input num" id="x-a" type="number" inputmode="numeric" min="0" step="any" value="${x ? +x.amount : ''}"></label>
          <label class="f" id="x-dl">التاريخ<input class="input" id="x-d" type="date" value="${x?.spent_on || last}" min="2020-01-01" max="${isoDay()}"></label>
          ${old ? `<p class="small muted" style="margin:0">المبلغ الجديد يبدي من ${monthText(m)}. الشهور القبله تبقى على المبلغ القديم.</p>` : ''}
          <button class="btn block" id="x-go">حفظ</button>
          ${x ? `<button type="button" class="btn danger block" id="x-del">${old ? 'وقّفه من ' + monthText(m) : 'حذف المصروف'}</button>` : ''}</form>`, el => {
        const kind = () => {
          $('#x-dl', el).hidden = !once; $('#x-h', el).textContent = once ? '' : '(للشهر الكامل)';
          $$('[data-o]', el).forEach(b => b.classList.toggle('on', (b.dataset.o === '1') === once));
        };
        $$('[data-o]', el).forEach(b => b.onclick = () => { once = b.dataset.o === '1'; kind(); });
        $$('[data-nm]', el).forEach(b => b.onclick = () => { $('#x-n', el).value = b.dataset.nm; $('#x-a', el).focus(); });
        kind();
        $('#xf', el).onsubmit = e => {
          e.preventDefault();
          const v = { id, month: m, name: $('#x-n', el).value.trim(), amount: +$('#x-a', el).value, spent_on: once ? $('#x-d', el).value : null };
          if (!v.name) return toast('اكتب اسم المصروف', 'danger');
          if (!(v.amount > 0)) return toast('اكتب المبلغ', 'danger');
          if (once && (!v.spent_on || v.spent_on > isoDay())) return toast('التاريخ غير صحيح', 'danger');
          busy($('#x-go', el), async () => {
            await API.saveExpense(rid(), v);
            if (once) month = v.spent_on.slice(0, 8) + '01'; // الصفحة تفتح على شهر المصروف
            closeSheet(); toast('انحفظ المصروف ✓', 'ok'); routes.profit();
          });
        };
        $('#x-del', el) && ($('#x-del', el).onclick = async () => {
          if (!await confirmBox(old ? `توقّف ${x.name} من ${monthText(m)}؟` : `تحذف ${x.name}؟`, old ? 'وقّفه' : 'حذف', true, old ? 'الشهور القبله تبقى محسوبة مثل ما هي.' : '')) return;
          busy(null, async () => { await API.deleteExpense(id, m); toast(old ? 'توقف المصروف ✓' : 'انحذف المصروف ✓', 'ok'); routes.profit(); });
        });
      });
    }
  };
})();
