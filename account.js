/* مخزني — حذف الحساب من داخل التطبيق: طلب بكلمة السر، وبعد 7 أيام ينمسح كلشي بالسيرفر */
window.MKAccount = function (ctx) {
  'use strict';
  const { $, S, API, routes, esc, shell, confirmBox, busy, toast, failBox, dayText, isoDay } = ctx;
  const day = t => dayText(isoDay(new Date(t)));

  routes.account = async () => {
    shell('more', '<div class="empty">لحظة…</div>', { back: '#/more', title: 'حذف حسابي' });
    try {
      const st = await API.accountDeletion(), own = st.restaurants, names = own.length ? `<b>${own.map(esc).join('، ')}</b>` : '';
      S.del = st.delete_at;
      if (st.delete_at) {
        $('#main').innerHTML = `<div class="stack"><div class="note bad">حسابك${own.length ? ` و${names}` : ''} ينحذف يوم <b class="num">${day(st.delete_at)}</b>. بعدها ما يرجع شي.</div>
          <button class="btn block" id="a-no">لا تحذف حسابي</button></div>`;
        $('#a-no').onclick = () => busy($('#a-no'), async () => { await API.cancelDeletion(); S.del = null; toast('انلغى الحذف، وكلشي باقي مثل ما هو ✓', 'ok'); routes.account(); });
        return;
      }
      $('#main').innerHTML = `<div class="stack">
        <div class="card stack"><h2 style="font-size:17px">شنو ينحذف؟</h2><ul class="points">
          <li>حسابك وإيميلك.</li>
          ${own.length ? `<li>${names} بكل موادها وحركاتها وفواتيرها ومبيعاتها وصورها وموظفينها.</li>` : ''}
          ${S.rests.length > own.length ? '<li>المطاعم اللي إلها صاحب ثاني تبقى لصاحبها، وإنت تطلع منها.</li>' : ''}</ul>
          <p class="small muted" style="margin:0">الحذف يصير بعد 7 أيام. قبلها تگدر تلغيه من هنا بأي وقت، وبعدها ما يرجع شي.</p></div>
        ${own.length ? '<a class="note banner" href="#/reports" style="text-decoration:none"><span>تحتاج أرقامك بعدين؟ نزّلها ملف Excel أول.</span><b>التقارير</b></a>' : ''}
        <form class="card stack" id="af" novalidate><label class="f">كلمة السر مالتك<input class="input" type="password" id="a-p" autocomplete="current-password" dir="ltr"></label>
          <div id="a-e"></div><button class="btn danger block" id="a-go">احذف حسابي</button></form></div>`;
      $('#af').onsubmit = async e => {
        e.preventDefault();
        const err = m => { $('#a-e').innerHTML = `<div class="err">${esc(m)}</div>`; }, pass = $('#a-p').value;
        if (!pass) return err('اكتب كلمة السر');
        $('#a-e').innerHTML = '';
        if (!await confirmBox('متأكد تحذف حسابك؟', 'احذف حسابي', true, `بعد 7 أيام ينمسح حسابك${own.length ? ' و' + own.join('، ') : ''} وما يرجع.`)) return;
        busy($('#a-go'), async () => {
          try { await API.signIn((await API.session()).user.email, pass); }
          catch (x) { if (x.code === 'invalid_credentials' || x.raw === 'Invalid login credentials') return err('كلمة السر غلط'); throw x; }
          const r = await API.requestDeletion(); S.del = r.delete_at;
          toast('انسجل الطلب. تگدر تلغيه قبل ' + day(r.delete_at), ''); routes.account();
        });
      };
    } catch (e) { failBox(e); }
  };

  const banner = () => S.del && location.hash !== '#/account' ? `<a class="note bad banner" href="#/account" style="margin-bottom:12px;text-decoration:none"><span>حسابك ينحذف يوم <b class="num">${day(S.del)}</b></span><b>إلغاء الحذف</b></a>` : '';
  return { banner };
};
