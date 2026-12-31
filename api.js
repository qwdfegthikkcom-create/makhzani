/* مخزني — طبقة البيانات (كل الاتصال بقاعدة البيانات من هنا) */
(function () {
  const SB_URL = 'https://pbprckkajrschcvxdhvw.supabase.co';
  const SB_KEY = 'sb_publishable_BbnLtDykVlqLMHCwVUdzIw_QQ7a1rKS';
  // نقراه قبل ما تشتغل المكتبة، لأنها تمسح الرابط بعد الدخول
  const landingHash = location.hash.slice(1);
  // لوحة الإدارة إلها جلسة دخول لحالها (data-session)، فالدخول والخروج منها ما يأثر على تطبيق المطعم
  const KEY = document.currentScript.dataset.session || 'mk-auth';
  const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: KEY } });
  // الجلسة المحفوظة بالجهاز بدون انتظار النت. المكتبة تمسحها بنفسها إذا السيرفر رفضها أو صار تسجيل خروج
  function saved() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); return s?.refresh_token && s.user?.id ? s : null; } catch { return null; }
  }

  const MSG = {
    'Invalid login credentials': 'الإيميل أو كلمة السر غلط',
    'Email not confirmed': 'لازم تأكد الإيميل أولاً بالرمز اللي وصلك',
    'User already registered': 'هذا الإيميل مسجل من قبل، سوّ تسجيل دخول',
    'Password should be at least 6 characters.': 'كلمة السر لازم 6 أحرف أو أكثر',
  };
  const MAIL_BUSY = 'طلبات الإيميل هواية هسه. انتظر شوية وجرب مرة ثانية';
  const CODES = {
    email_address_not_authorized: 'خدمة الإيميل بعدها ما مفعلة عدنا، فما كدرنا ندز الرمز',
    email_address_invalid: 'اكتب إيميل صحيح',
    over_email_send_rate_limit: MAIL_BUSY,
    over_request_rate_limit: MAIL_BUSY,
    otp_expired: 'الرمز غلط أو انتهى وقته. تأكد منه أو اطلب رمز جديد',
    same_password: 'الكلمة الجديدة لازم تختلف عن القديمة',
    weak_password: 'كلمة السر ضعيفة. اكتب كلمة أطول',
  };
  // أعطال بخدمة الإيميل نفسها: المستخدم ما يگدر يحلها، فتوصل لصاحب المنصة
  const MAIL_FAULT = /not authorized|email rate limit exceeded|error sending .*email/i;
  function authMsg(raw, code) {
    const wait = raw.match(/after (\d+) seconds?/);
    if (wait) return `انتظر ${wait[1]} ثانية وجرب مرة ثانية`;
    if (/error sending .*email/i.test(raw)) return 'ما كدرنا ندز الإيميل هسه. جرب بعد شوية';
    return CODES[code];
  }
  const VERSION = (document.currentScript?.src.match(/[?&]v=(\d+)/) || [])[1] || '';
  function fail(error, status) {
    if (!error) return;
    const raw = error.message || String(error);
    const network = /failed to fetch|networkerror|load failed|network request failed/i.test(raw);
    let m = network ? 'ماكو اتصال بالإنترنت' : MSG[raw] || (error.__isAuthError && authMsg(raw, error.code)) || raw;
    if (/items_barcode_per_restaurant/.test(raw)) m = 'هذا الباركود مستخدم لمادة ثانية بالمخزن';
    else if (/recipes_name_once/.test(raw)) m = 'عندك أكلة بهذا الاسم';
    else if (/items_barcode_check/.test(raw)) m = 'الباركود لازم يكون أرقام أو حروف إنگليزية (4 لـ40)';
    const e = new Error(m);
    e.raw = raw;
    e.code = error.code;
    e.network = network;
    e.server = status >= 500;
    e.expired = raw.includes('SESSION_EXPIRED');
    // رسائل التطبيق بالعربي. الباقي عطل ما متوقع، فيوصل لصاحب المنصة
    if (!e.network && !e.expired && !MSG[raw] && !/[\u0600-\u06FF]/.test(m) && !error.__isAuthError) logError('DB: ' + raw, error.code || '');
    if (error.__isAuthError && MAIL_FAULT.test(raw)) logError('MAIL: ' + raw, error.code || '');
    throw e;
  }
  const ok = ({ data, error, status }) => { fail(error, status); return data; };
  // كل السطور: السيرفر يرجع 1000 بالمرة بس
  const pages = async (query, all = []) => { const part = ok(await query().range(all.length, all.length + 999)); all.push(...part); return part.length < 1000 ? all : pages(query, all); };
  // الدالة ترجع سبب المشكلة مكتوب بالعربي. الباقي: ماكو نت، أو القراءة طولت وانقطعت
  async function readInvoice(body) {
    const { data, error } = await sb.functions.invoke('read-invoice', { body });
    if (error?.name === 'FunctionsFetchError') fail(new Error('Failed to fetch'));
    if (error) logError('SCAN: ' + error.message, String(error.context?.status || ''));
    if (error || !data) throw new Error('ما كدرنا نقرا الفاتورة. جرب مرة ثانية، أو اكتبها بإيدك');
    if (data.error) throw new Error(data.error);
    return data;
  }

  // عطل بالتطبيق: ينرسل بدون أي بيانات شخصية، و10 أعطال كحد أعلى بالجلسة
  const sent = new Set();
  const clean = t => String(t || '').replace(/eyJ[\w.-]+/g, '[token]').replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, '[id]').replace(/\S+@\S+/g, '[email]').replace(/\+?\d{7,}/g, '[num]');
  function logError(message, source) {
    const msg = clean(message).slice(0, 300), src = clean(source).split('/').pop().slice(0, 200);
    if (!msg || sent.size >= 10 || sent.has(msg + src)) return;
    sent.add(msg + src);
    const ua = navigator.userAgent, os = (ua.match(/iPhone|iPad|Android|Windows|Mac OS|Linux/) || ['?'])[0], br = (ua.match(/(Edg|CriOS|Chrome|Firefox|Version)\/\d+/) || ['?'])[0];
    sb.rpc('log_client_error', { p_message: msg, p_source: src, p_route: location.hash.split('/')[1] || '', p_version: VERSION, p_agent: os + ' ' + br }).then(() => {}, () => {});
  }
  window.addEventListener('error', e => { if (e.message) logError(e.message, (e.filename || '') + ':' + (e.lineno || 0)); });
  window.addEventListener('unhandledrejection', e => { const r = e.reason; if (r && !r.raw && !r.network) logError(r.message || r, (String(r.stack || '').match(/[\w.-]+\.js[^\s)]*/) || [''])[0]); });
  const uid = async () => (await API.session())?.user.id;

  const API = {
    /* ===== المدير ===== */
    landingHash,
    saved,
    // النت الضعيف يفشّل تجديد الجلسة، فالمكتبة ترجع "ماكو جلسة" وهي بعدها محفوظة. هذا مو تسجيل خروج
    async session() { return (await sb.auth.getSession()).data.session || saved(); },
    async signIn(email, password) { return ok(await sb.auth.signInWithPassword({ email, password })); },
    async signUp(email, password) {
      const d = ok(await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } }));
      return { session: d.session, needsConfirm: !d.session };
    },
    async resendConfirm(email) { ok(await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: location.origin + location.pathname } })); },
    // رمز من الإيميل: 'signup' يأكد الحساب، و'recovery' يفتحه حتى تتغير كلمة السر
    async verifyCode(email, token, kind) { return ok(await sb.auth.verifyOtp({ email, token, type: kind === 'recovery' ? 'recovery' : 'email' })); },
    async signOut() { await sb.auth.signOut({ scope: 'local' }); },
    onSignedOut(fn) { sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') fn(); }); },
    async updatePassword(password) { ok(await sb.auth.updateUser({ password })); },
    async resetPassword(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); },

    async myRestaurants() {
      const id = await uid();
      const rows = ok(await sb.from('members').select('role, display_name, restaurants(*)').eq('user_id', id));
      return rows.filter(r => r.restaurants).map(r => ({ ...r.restaurants, my_role: r.role, my_name: r.display_name }));
    },
    async createRestaurant(name, ownerName, phone, invite) { return ok(await sb.rpc('create_restaurant', { p_name: name, p_owner_name: ownerName, p_phone: phone || null, p_invite: invite || null })); },
    async landingInfo(invite) { return ok(await sb.rpc('landing_info', { p_invite: invite || null })); }, // الأسعار، وحالة التسجيل، ومنو دعاه
    async myInvite(rid) { return ok(await sb.rpc('owner_invite', { p_restaurant_id: rid })); },
    async signupMode() { return ok(await sb.rpc('signup_mode')); }, // review | open | closed
    async updateRestaurant(id, patch) { return ok(await sb.from('restaurants').update(patch).eq('id', id).select().single()); },

    async items(rid) { return pages(() => sb.from('item_stock').select('*').eq('restaurant_id', rid).order('category').order('name').order('id')); },
    // معدل السحب باليوم لكل مادة، من آخر أسبوعين
    async usage(rid) { return ok(await sb.rpc('owner_usage', { p_restaurant_id: rid })); },
    async saveItem(rid, it) {
      const row = {
        name: it.name, category: it.category || 'عام', unit: it.unit || 'قطعة',
        min_qty: +it.min_qty || 0, alert_qty: it.alert_qty ? +it.alert_qty : null, is_critical: !!it.is_critical,
        cost_price: +it.cost_price || 0, cost_currency: it.cost_currency || 'IQD',
        supplier_id: it.supplier_id || null, archived: !!it.archived,
        barcode: (it.barcode || '').trim() || null, store: +it.store || 1,
      };
      if (it.id) return ok(await sb.from('items').update(row).eq('id', it.id).eq('restaurant_id', rid).select().single());
      return ok(await sb.from('items').insert({ ...row, restaurant_id: rid }).select().single());
    },
    async generateBarcodes(rid, ids) { return ok(await sb.rpc('owner_generate_barcodes', { p_restaurant_id: rid, p_item_ids: ids || null })); },
    async importItems(rid, rows, store) { return ok(await sb.rpc('owner_import_items', { p_restaurant_id: rid, p_rows: rows, p_store: store })); },
    async move(rid, m) {
      const qty = Math.abs(+m.qty);
      const signed = m.type === 'in' ? qty : m.type === 'adjust' ? +m.qty : -qty;
      return ok(await sb.from('movements').insert({
        restaurant_id: rid, item_id: m.item_id, type: m.type, qty: signed,
        reason: m.reason || null, note: m.note || null,
        unit_cost: m.unit_cost ? +m.unit_cost : null, client_id: m.client_id || null,
        expiry_date: m.expiry_date || null, batch_id: m.batch_id || null,
      }).select().single());
    },
    async setPrice(rid, id, price) { ok(await sb.from('items').update({ cost_price: +price }).eq('id', id).eq('restaurant_id', rid).select('id').single()); },
    // رصيد البداية لكل المواد مرة وحدة. إذا انعاد نفس الطلب (النت انقطع) الموجود ينترك
    async openStock(rid, lines) {
      ok(await sb.from('movements').upsert(lines.map(l => ({ restaurant_id: rid, item_id: l.item_id, type: 'in', qty: l.qty, reason: 'رصيد افتتاحي', client_id: l.client_id })), { onConflict: 'client_id', ignoreDuplicates: true }));
    },
    async movements(rid, { from, to, itemId, type, who, offset = 0, limit = 300 } = {}) {
      let q = sb.from('movements').select('*, items(name, unit)')
        .eq('restaurant_id', rid).order('created_at', { ascending: false }).order('id').range(offset, offset + limit - 1);
      if (from) q = q.gte('created_at', from);
      if (to) q = q.lt('created_at', to);
      if (itemId) q = q.eq('item_id', itemId);
      if (type) q = q.eq('type', type);
      if (who) q = q.eq('actor_name', who);
      return ok(await q);
    },
    // كل الحركات للتصدير: السيرفر يرجع صفحة محدودة كل مرة، فنكمل لحد ما تخلص
    async allMovements(rid, opts, max = 50000) {
      const all = [];
      while (all.length < max) {
        const page = await API.movements(rid, { ...opts, offset: all.length, limit: 1000 });
        all.push(...page);
        if (!page.length) break;
      }
      return all;
    },
    async report(rid, from, to) { return ok(await sb.rpc('owner_report', { p_restaurant_id: rid, p_from: from || null, p_to: to || null })); },

    /* ===== الموردين والفواتير والصلاحيات ===== */
    async suppliers(rid) { return ok(await sb.from('supplier_balances').select('*').eq('restaurant_id', rid).order('name')); },
    async saveSupplier(rid, s) {
      const row = { name: s.name, phone: s.phone || null, note: s.note || null };
      if (s.id) return ok(await sb.from('suppliers').update({ ...row, archived: !!s.archived }).eq('id', s.id).eq('restaurant_id', rid).select().single());
      return ok(await sb.from('suppliers').insert({ ...row, restaurant_id: rid }).select().single());
    },
    async invoices(rid, { supplierId, offset = 0, limit = 50 } = {}) {
      let q = sb.from('purchase_invoices').select('*, suppliers(name)').eq('restaurant_id', rid)
        .order('invoice_date', { ascending: false }).order('created_at', { ascending: false }).range(offset, offset + limit - 1);
      if (supplierId) q = q.eq('supplier_id', supplierId);
      return ok(await q);
    },
    async invoice(rid, id) {
      return ok(await sb.from('purchase_invoices').select('*, suppliers(name), purchase_lines(*, items(name, unit)), supplier_payments(amount_iqd, voided_at)').eq('restaurant_id', rid).eq('id', id).maybeSingle());
    },
    async payments(rid, supplierId) {
      return ok(await sb.from('supplier_payments').select('*').eq('restaurant_id', rid).eq('supplier_id', supplierId)
        .order('paid_on', { ascending: false }).order('created_at', { ascending: false }).limit(100));
    },
    // received: حركات استلام سجلها موظف لنفس البضاعة، والفاتورة تحل محلها
    async saveInvoice(rid, v) {
      return ok(await sb.rpc(v.received?.length ? 'owner_save_received_invoice' : 'owner_save_invoice', { ...(v.received?.length ? { p_received: v.received } : {}), p_restaurant_id: rid, p_supplier_id: v.supplier_id, p_lines: v.lines, p_invoice_no: v.no || null,
        p_invoice_date: v.date || null, p_due_date: v.due || null, p_paid: +v.paid || 0, p_note: v.note || null, p_client_id: v.client_id }));
    },
    async scanInfo(rid) { return ok(await sb.rpc('owner_scan_info', { p_restaurant_id: rid })); }, // {on, left}
    async scanInvoice(rid, image) { return readInvoice({ restaurant_id: rid, image }); }, // {supplier_id, supplier, no, date, currency, total, lines, left}
    async voidInvoice(id, reason) { ok(await sb.rpc('owner_void_invoice', { p_invoice_id: id, p_reason: reason || null })); },
    async addPayment(rid, supplierId, p) {
      return ok(await sb.rpc('owner_add_payment', { p_restaurant_id: rid, p_supplier_id: supplierId, p_amount: +p.amount, p_paid_on: p.date || null, p_note: p.note || null, p_client_id: p.client_id }));
    },
    async voidPayment(id) { ok(await sb.rpc('owner_void_payment', { p_payment_id: id })); },
    async batches(rid, { itemId, until } = {}) {
      let q = sb.from('item_batches').select('*, items(name, unit, archived)').eq('restaurant_id', rid).gt('qty_left', 0).order('expiry_date').limit(500);
      if (itemId) q = q.eq('item_id', itemId);
      if (until) q = q.lte('expiry_date', until);
      return ok(await q);
    },
    async addBatch(itemId, date, qty) { ok(await sb.rpc('owner_add_batch', { p_item_id: itemId, p_expiry_date: date, p_qty: +qty })); },
    async updateBatch(id, date, left) { ok(await sb.rpc('owner_update_batch', { p_batch_id: id, p_expiry_date: date, p_qty_left: +left })); },

    /* ===== الوصفات ===== */
    async recipes(rid, id) {
      let q = sb.from('recipes').select('*, recipe_lines(pos, item_id, qty, unit, name, cost_iqd)').eq('restaurant_id', rid).order('name');
      if (id) q = q.eq('id', id);
      return ok(await q).map(({ recipe_lines: l, ...r }) => ({ ...r, lines: l.sort((a, b) => a.pos - b.pos) }));
    },
    async saveRecipe(rid, r) {
      return ok(await sb.rpc('owner_save_recipe', { p_restaurant_id: rid, p_id: r.id, p_name: r.name, p_sell_price: r.sell_price, p_portions: r.portions, p_lines: r.lines, p_note: r.note || '' }));
    },
    async deleteRecipe(rid, id) { ok(await sb.from('recipes').delete().eq('restaurant_id', rid).eq('id', id)); },
    // تحضير المطبخ: المعاينة ما تكتب، والحفظ ينقص المكونات بنفس النسبة
    async prepPlan(rid, recipeId, base) { return ok(await sb.rpc('owner_prep', { p_restaurant_id: rid, p_recipe_id: recipeId, p_base: base, p_commit: false })); },
    async prepSave(rid, recipeId, base, clientId) { return ok(await sb.rpc('owner_prep', { p_restaurant_id: rid, p_recipe_id: recipeId, p_base: base, p_commit: true, p_client_id: clientId })); },
    // آخر أسعار شراء المادة، من الأحدث
    async itemPrices(rid, itemId, limit = 8) {
      return ok(await sb.from('purchase_lines').select('invoice_id, qty, unit_cost, prev_cost, currency, purchase_invoices!inner(invoice_date, created_at, suppliers(name))')
        .eq('restaurant_id', rid).eq('item_id', itemId).is('purchase_invoices.voided_at', null)
        .order('purchase_invoices(invoice_date)', { ascending: false }).order('purchase_invoices(created_at)', { ascending: false }).limit(limit));
    },
    async setPack(rid, itemId, qty, unit) {
      ok(await sb.from('items').update({ pack_qty: qty, pack_unit: unit }).eq('restaurant_id', rid).eq('id', itemId).select('id').single());
    },

    /* ===== المبيعات ===== */
    async sales(rid, { from, to, id, clientId } = {}) {
      const all = [];
      for (;;) {
        let q = sb.from('sales').select('*, sale_lines(pos, name, qty, sell_price, cost_iqd)').eq('restaurant_id', rid)
          .order('sold_on', { ascending: false }).order('created_at', { ascending: false }).order('id').range(all.length, all.length + 999);
        if (from) q = q.gte('sold_on', from);
        if (to) q = q.lte('sold_on', to);
        if (id) q = q.eq('id', id);
        if (clientId) q = q.eq('client_id', clientId);
        const page = ok(await q);
        all.push(...page.map(({ sale_lines: l, ...s }) => ({ ...s, lines: l.sort((a, b) => a.pos - b.pos) })));
        if (page.length < 1000 || all.length >= 20000) return all;
      }
    },
    async recordSale(rid, v) {
      return ok(await sb.rpc('owner_record_sales', { p_restaurant_id: rid, p_lines: v.lines, p_sold_on: v.day, p_skip: v.skip, p_client_id: v.client_id, p_counted: !!v.counted, p_waste: v.waste || null }));
    },
    // الأيام اللي مسجل بيها بيع
    async soldDays(rid, from, to) {
      const rows = ok(await sb.from('sales').select('sold_on').eq('restaurant_id', rid).is('voided_at', null).is('waste_reason', null).gte('sold_on', from).lte('sold_on', to).order('sold_on', { ascending: false }).limit(1000));
      return [...new Set(rows.map(r => r.sold_on))];
    },
    // المادة تنقص ويه البيع لو لا
    async setDeduct(rid, itemId, on) { ok(await sb.from('items').update({ sale_deduct: on }).eq('restaurant_id', rid).eq('id', itemId).select('id').single()); },
    async voidSale(id) { ok(await sb.rpc('owner_void_sale', { p_sale_id: id })); },

    /* ===== طلبات المطبخ: الموظف يطلب والمدير يوافق ===== */
    async requests(rid, { status, id, limit = 40 } = {}) {
      let q = sb.from('item_requests').select('*').eq('restaurant_id', rid).order('created_at', { ascending: false }).limit(limit);
      if (id) q = q.eq('id', id); else if (status === 'pending') q = q.eq('status', status); else if (status) q = q.neq('status', 'pending');
      return ok(await q);
    },
    async decideRequest(id, yes, lines, reason) { ok(await sb.rpc('owner_decide_request', { p_id: id, p_ok: yes, p_lines: lines || null, p_reason: reason || null })); },

    /* ===== جرد الموظف: ينتظر موافقة المدير ===== */
    async staffCounts(rid) { return ok(await sb.from('staff_counts').select('id, actor_name, created_at').eq('restaurant_id', rid).eq('status', 'pending').order('created_at').limit(50)); },
    async staffCountOf(id) { return ok(await sb.rpc('owner_staff_count', { p_id: id })); }, // كل مادة: actual, stock, moved, sold, skip
    async decideCount(id, yes, lines, reason, soldBefore) { return ok(await sb.rpc('owner_decide_count', { p_id: id, p_ok: yes, p_lines: lines || null, p_reason: reason || null, p_sold_before: !!soldBefore })); },

    /* ===== الفروع ===== */
    async branches(from, to) { return ok(await sb.rpc('owner_branches', { p_from: from, p_to: to })); }, // الفترة بنفس الشهر
    // stores: النقل بين مخازن نفس المطعم، وبدونها النقل بين الفروع
    async transfers(rid, stores, limit = 60) {
      const q = sb.from('transfers').select('*').or(`from_id.eq.${rid},to_id.eq.${rid}`);
      return ok(await (stores ? q.not('from_store', 'is', null) : q.is('from_store', null)).order('created_at', { ascending: false }).limit(limit));
    },
    async transferBy(clientId, id) { return ok(await sb.from('transfers').select('*').eq(id ? 'id' : 'client_id', id || clientId).maybeSingle()); },
    async transfer(from, to, lines, note, clientId) { return ok(await sb.rpc('owner_transfer', { p_from: from, p_to: to, p_lines: lines, p_note: note || null, p_client_id: clientId })); },
    async storeMove(rid, to, lines, note, clientId) { return ok(await sb.rpc('owner_store_move', { p_restaurant_id: rid, p_to: to, p_lines: lines, p_note: note || null, p_client_id: clientId })); },
    async voidTransfer(id) { ok(await sb.rpc('owner_void_transfer', { p_id: id })); },

    /* ===== صور المواد. known: نسخ الصور المحفوظة بالموبايل، ويرجع الجديد بس ===== */
    async photos(rid, known) { return ok(await sb.rpc('owner_photos', { p_restaurant_id: rid, p_known: known })); },
    async staffPhotos(token, known) { return ok(await sb.rpc('staff_photos', { p_token: token, p_known: known })); },
    async setPhoto(itemId, img) { ok(await sb.rpc('owner_set_photo', { p_item_id: itemId, p_img: img })); },

    /* ===== حذف الحساب: { delete_at, restaurants } ===== */
    async accountDeletion() { return ok(await sb.rpc('my_account_deletion')); },
    async requestDeletion() { return ok(await sb.rpc('request_account_deletion')); },
    async cancelDeletion() { ok(await sb.rpc('cancel_account_deletion')); },

    /* ===== المصاريف والربح الصافي (لصاحب المطعم بس) ===== */
    async profit(rid, month) { return ok(await sb.rpc('owner_profit', { p_restaurant_id: rid, p_month: month })); },
    async saveExpense(rid, v) {
      ok(await sb.rpc('owner_save_expense', { p_restaurant_id: rid, p_id: v.id, p_name: v.name, p_amount: v.amount, p_month: v.month, p_spent_on: v.spent_on || null }));
    },
    async deleteExpense(id, month) { ok(await sb.rpc('owner_delete_expense', { p_id: id, p_month: month })); },

    async staff(rid) {
      return ok(await sb.from('staff').select('id, name, role, active, can_sell, must_ask, can_count, can_receive, stores, locked_until, created_at').eq('restaurant_id', rid).order('created_at'));
    },
    async saveStaff(rid, s) {
      return ok(await sb.rpc('owner_save_staff', {
        p_restaurant_id: rid, p_staff_id: s.id || null, p_name: s.name, p_role: s.role,
        p_pin: s.pin || null, p_active: s.active !== false, p_can_sell: !!s.can_sell, p_must_ask: !!s.must_ask, p_can_count: !!s.can_count, p_can_receive: !!s.can_receive, p_stores: s.stores || null,
      }));
    },
    async stockCount(rid, lines, note, clientId) { return ok(await sb.rpc('owner_stock_count', { p_restaurant_id: rid, p_lines: lines, p_note: note || null, p_client_id: clientId })); },
    async countPlan(rid) { return ok(await sb.rpc('owner_count_plan', { p_restaurant_id: rid })); }, // موعد جرد كل مخزن
    async counts(rid, limit = 20) {
      return ok(await sb.from('stock_counts').select('*').eq('restaurant_id', rid).order('created_at', { ascending: false }).limit(limit));
    },
    async notifications(rid, limit = 100) {
      return ok(await sb.from('notifications').select('*').eq('restaurant_id', rid).order('created_at', { ascending: false }).limit(limit));
    },
    async unreadCount(rid) {
      const { count, error } = await sb.from('notifications').select('id', { count: 'exact', head: true }).eq('restaurant_id', rid).eq('is_read', false);
      fail(error); return count || 0;
    },
    async markRead(rid, id) {
      let q = sb.from('notifications').update({ is_read: true }).eq('restaurant_id', rid).eq('is_read', false);
      if (id) q = q.eq('id', id);
      ok(await q);
    },
    /* ===== مراسلة الإدارة ===== */
    async chat(rid, before) { return ok(await sb.rpc('owner_chat', { p_restaurant_id: rid, p_before: before || null })); }, // {msgs, more}. بدون before تصير مقروءة
    async chatSend(rid, body, cid) { ok(await sb.rpc('owner_chat_send', { p_restaurant_id: rid, p_body: body, p_client_id: cid })); },
    async chatUnread(rid) {
      const { count, error } = await sb.from('notifications').select('id', { count: 'exact', head: true }).eq('restaurant_id', rid).eq('is_read', false).eq('kind', 'chat');
      fail(error); return count || 0;
    },
    _ch: null,
    listen(rid, onNotif) {
      if (API._ch) sb.removeChannel(API._ch);
      API._ch = sb.channel('n-' + rid)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'restaurant_id=eq.' + rid },
          p => onNotif(p.new))
        .subscribe();
    },
    unlisten() { for (const k of ['_ch', '_adm']) if (API[k]) { sb.removeChannel(API[k]); API[k] = null; } },
    async vapidKey() { return ok(await sb.rpc('get_vapid_public_key')); },
    async savePush(rid, s) {
      const id = await uid();
      await sb.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
      ok(await sb.from('push_subscriptions').insert({ user_id: id, restaurant_id: rid || null, endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }));
    },
    async removePush(endpoint) { await sb.from('push_subscriptions').delete().eq('endpoint', endpoint); },

    /* ===== تصحيح الحركات والمدراء ===== */
    async reverseMovement(id, reason) { return ok(await sb.rpc('owner_reverse_movement', { p_movement_id: id, p_reason: reason || null })); },
    async members(rid) { return ok(await sb.rpc('owner_members', { p_restaurant_id: rid })); },
    async createInvite(rid) { return ok(await sb.rpc('owner_create_invite', { p_restaurant_id: rid })); },
    async acceptInvite(code, name) { return ok(await sb.rpc('accept_invite', { p_code: code, p_name: name })); },
    async removeMember(rid, uid) { ok(await sb.rpc('owner_remove_member', { p_restaurant_id: rid, p_user_id: uid })); },
    async setMyName(rid, name) { ok(await sb.rpc('my_display_name_set', { p_restaurant_id: rid, p_name: name })); },

    async billing() { return ok(await sb.rpc('billing_info')); }, // {monthly, yearly, yearly_max?, first?, method, account, qr?} أو null
    async myPayments(rid) { return ok(await sb.rpc('owner_payments', { p_restaurant_id: rid })); }, // { billing, sub, requests }
    async reportPayment(rid, plan, ref, receipt) { ok(await sb.rpc('owner_report_payment', { p_restaurant_id: rid, p_plan: plan, p_ref: ref || null, p_receipt: receipt || null })); },
    async cancelPayment(id) { ok(await sb.rpc('owner_cancel_payment', { p_id: id })); },

    /* ===== لوحة الإدارة (panel) ===== */
    async adminGate() { return ok(await sb.rpc('admin_gate')); }, // no: مو إدارة، code: يحتاج رمز، on: داخل ويه رمز، off: الرمز مو مفعّل
    async admin2faStart() { return ok(await sb.rpc('admin_2fa_start')); },
    async admin2faEnable(code) { return ok(await sb.rpc('admin_2fa_enable', { p_code: code })); }, // يرجع رمز الطوارئ
    async admin2faVerify(code) { return ok(await sb.rpc('admin_2fa_verify', { p_code: code })); }, // ok | bad | locked
    async admin2faDisable(code) { return ok(await sb.rpc('admin_2fa_disable', { p_code: code })); },
    async adminFollowups() { return ok(await sb.rpc('admin_followups')); },
    async adminInviteDays(days) { return ok(await sb.rpc('admin_invite_days', { p_days: days ?? null })); },
    async adminStats() { return ok(await sb.rpc('admin_stats')); },
    async adminRestaurants() { return ok(await sb.rpc('admin_restaurants')); },
    async adminProblems() { return ok(await sb.rpc('admin_problems')); },
    async adminDetail(rid) { return ok(await sb.rpc('admin_restaurant_detail', { p_restaurant_id: rid })); },
    async adminSetBilling(b) { return ok(await sb.rpc('admin_set_billing', { p_monthly: b.monthly, p_yearly: b.yearly, p_method: b.method, p_account: b.account, p_qr: b.qr ?? '', p_first: b.first || 0, p_yearly_max: b.yearly_max || 0 })); },
    async adminSetSub(rid, p) {
      return ok(await sb.rpc('admin_set_subscription', { p_restaurant_id: rid, p_plan: p.plan ?? null, p_add_days: p.add_days ?? null, p_days: p.days ?? null, p_ends_at: p.ends_at ?? null, p_is_active: p.is_active ?? null, p_block_reason: p.block_reason ?? null }));
    },
    async adminDecidePayment(id, yes, reason) { return ok(await sb.rpc('admin_decide_payment', { p_id: id, p_ok: yes, p_reason: reason || null })); },
    async adminBackupNow() { return ok(await sb.rpc('admin_backup_now')); },
    async adminErrors() { return ok(await sb.rpc('admin_errors')); },
    async adminSignups() { return ok(await sb.rpc('admin_signups')); }, // المطاعم اللي تنتظر الموافقة أو انرفضت
    async adminDecideSignup(id, yes) { return ok(await sb.rpc('admin_decide_signup', { p_id: id, p_ok: yes })); },
    async adminSetSignupMode(mode) { ok(await sb.rpc('admin_set_signup_mode', { p_mode: mode })); },
    async adminTestAlert() { return ok(await sb.rpc('admin_test_alert')); }, // push | mail
    async adminAccounts() { return ok(await sb.rpc('admin_accounts')); },
    async adminSend(title, body, target, rid) { return ok(await sb.rpc('admin_send_message', { p_title: title, p_body: body, p_target: target, p_restaurant_id: rid || null })); },
    async adminMessages() { return ok(await sb.rpc('admin_messages')); },
    async adminChats() { return ok(await sb.rpc('admin_chats')); },
    async adminChat(rid, before) { return ok(await sb.rpc('admin_chat', { p_restaurant_id: rid, p_before: before || null })); }, // {msgs, more, name, code, phone, stop, push}
    async adminChatSend(rid, body, cid) { ok(await sb.rpc('admin_chat_send', { p_restaurant_id: rid, p_body: body, p_client_id: cid })); },
    async adminChatUnread() { return ok(await sb.rpc('admin_chat_unread')); },
    // رسائل المطاعم إلها صفحتها وعدّادها، فما تطلع بالتنبيهات
    async adminAlerts() { return ok(await sb.from('admin_notifications').select('*').neq('kind', 'chat').order('created_at', { ascending: false }).limit(100)); },
    async adminUnread() {
      const { count, error } = await sb.from('admin_notifications').select('id', { count: 'exact', head: true }).eq('is_read', false).neq('kind', 'chat');
      fail(error); return count || 0;
    },
    async adminMarkRead(id) {
      const q = sb.from('admin_notifications').update({ is_read: true }).eq('is_read', false).neq('kind', 'chat');
      ok(await (id ? q.eq('id', id) : q));
    },
    listenAdmin(onNotif) {
      API._adm ??= sb.channel('admin').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'admin_notifications' }, p => onNotif(p.new)).subscribe();
    },
    async adminUnlock(staffId) { ok(await sb.rpc('admin_unlock_staff', { p_staff_id: staffId })); },
    async adminScan(o = {}) { return ok(await sb.rpc('admin_scan', { p_daily: o.daily ?? null, p_budget: o.budget ?? null })); }, // {daily, budget, n, usd}
    async adminFeatures() { return ok(await sb.rpc('admin_features')); }, // {off: {مطعم: [ميزات موقوفة]}, new_off: [...]}
    async adminSetFeature(key, rests, fresh) { ok(await sb.rpc('admin_set_feature', { p_key: key, p_rests: rests, p_new: fresh })); }, // rests: null للكل
    async adminSetRestFeatures(rid, off) { ok(await sb.rpc('admin_set_rest_features', { p_restaurant_id: rid, p_off: off })); },
    async adminScanKey() { return (await readInvoice({ check: true })).key; }, // ok | missing | bad | unknown
    async aiChat(messages) {
      const { data, error } = await sb.functions.invoke('admin-ai', { body: { messages } });
      if (error) {
        let msg = error.message;
        try { const b = await error.context.json(); msg = b.reply || b.error || msg; } catch { /* ignore */ }
        throw new Error(msg);
      }
      return data;
    },

    /* ===== الموظف (برمز PIN) ===== */
    async staffEnter(code, pin) { return ok(await sb.rpc('staff_enter', { p_code: code, p_pin: pin })); },
    async staffLogin(code, staffId, pin) { return ok(await sb.rpc('staff_login', { p_code: code, p_staff_id: staffId, p_pin: pin })); },
    async staffItems(token) { return pages(() => sb.rpc('staff_items', { p_token: token })); },
    async staffMove(token, m) {
      return ok(await sb.rpc('staff_move', {
        p_token: token, p_item_id: m.item_id, p_type: m.type, p_qty: +m.qty,
        p_reason: m.reason || null, p_note: m.note || null, p_client_id: m.client_id,
        ...(m.expiry_date ? { p_expiry_date: m.expiry_date } : {}),
      }));
    },
    async staffAddItem(token, m) {
      return ok(await sb.rpc('staff_add_item', { p_token: token, p_name: m.name, p_unit: m.unit, p_qty: +m.qty, p_client_id: m.client_id, p_store: m.store, p_category: m.category || null,
        p_barcode: m.barcode || null, p_note: m.note || null, p_expiry_date: m.expiry_date || null }));
    },
    async staffStoreMove(token, m, note) { return ok(await sb.rpc('staff_store_move', { p_token: token, p_item_id: m.item_id, p_to: m.to, p_qty: +m.qty, p_note: note || null, p_client_id: m.client_id })); },
    async staffSales(token) { return ok(await sb.rpc('staff_sales', { p_token: token })); },
    // تحضير المطبخ: المعاينة ما تكتب، والحفظ ينقص المكونات. الموظف اللي لازم يسأل يصير طلب
    async staffPrepList(token) { return ok(await sb.rpc('staff_prep_list', { p_token: token })); },
    async staffPrep(token, recipeId, base, commit, clientId) { return ok(await sb.rpc('staff_prep', { p_token: token, p_recipe_id: recipeId, p_base: base, p_commit: !!commit, p_client_id: clientId || null })); },
    async staffSale(token, m, late) {
      return ok(await sb.rpc('staff_record_sale', {
        p_token: token, p_lines: m.lines, p_sold_on: m.day, p_client_id: m.client_id, p_counted: !!m.counted, p_waste: m.waste || null,
        ...(late ? { p_at: new Date(m.at).toISOString() } : {}),
      }));
    },
    async staffRequest(token, m) { return ok(await sb.rpc('staff_request', { p_token: token, p_lines: m.lines, p_note: m.note || null, p_client_id: m.client_id })); },
    // ago: كم ثانية مرت من عد كل مادة، فساعة الموبايل الغلط ما تأثر
    async staffCount(token, m) {
      return ok(await sb.rpc('staff_count', { p_token: token, p_lines: m.lines.map(l => ({ item_id: l.item_id, actual: l.actual, ago: Math.max(0, Math.round((Date.now() - l.at) / 1000)) })), p_note: m.note || null, p_client_id: m.client_id }));
    },
    async staffUndo(token, id) { ok(await sb.rpc('staff_undo', { p_token: token, p_id: id })); },
    async staffPushOn(token, s) { ok(await sb.rpc('staff_push_on', { p_token: token, p_endpoint: s.endpoint, p_p256dh: s.p256dh, p_auth: s.auth })); },
    async staffRecent(token) { return ok(await sb.rpc('staff_recent', { p_token: token })); },
    async staffLogout(token) { try { await sb.rpc('staff_logout', { p_token: token }); } catch (e) { /* ignore */ } },
  };
  API.logError = logError;
  window.API = API;
})();
