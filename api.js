/* مخزني — طبقة البيانات (كل الاتصال بقاعدة البيانات من هنا) */
(function () {
  const SB_URL = 'https://pbprckkajrschcvxdhvw.supabase.co';
  const SB_KEY = 'sb_publishable_BbnLtDykVlqLMHCwVUdzIw_QQ7a1rKS';
  const sb = window.supabase.createClient(SB_URL, SB_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'mk-auth' },
  });

  const MSG = {
    'Invalid login credentials': 'الإيميل أو كلمة السر غلط',
    'Email not confirmed': 'لازم تأكد الإيميل أولاً من الرابط اللي وصلك',
    'User already registered': 'هذا الإيميل مسجل من قبل، سوّ تسجيل دخول',
    'Password should be at least 6 characters.': 'كلمة السر لازم 6 أحرف أو أكثر',
    'Failed to fetch': 'ماكو اتصال بالإنترنت',
    'Load failed': 'ماكو اتصال بالإنترنت',
    'NetworkError when attempting to fetch resource.': 'ماكو اتصال بالإنترنت',
  };
  function fail(error) {
    if (!error) return;
    const raw = error.message || String(error);
    let m = MSG[raw] || raw;
    if (/items_barcode_per_restaurant/.test(raw)) m = 'هذا الباركود مستخدم لمادة ثانية بالمخزن';
    else if (/items_barcode_check/.test(raw)) m = 'الباركود لازم يكون أرقام أو حروف إنگليزية (4 لـ40)';
    const e = new Error(m);
    e.raw = raw;
    e.network = /failed to fetch|networkerror|load failed|network request failed/i.test(raw);
    e.expired = raw.includes('SESSION_EXPIRED');
    throw e;
  }
  const ok = ({ data, error }) => { fail(error); return data; };
  const uid = async () => (await sb.auth.getUser()).data.user?.id;

  const API = {
    /* ===== المدير ===== */
    async session() { return (await sb.auth.getSession()).data.session; },
    onAuth(cb) { sb.auth.onAuthStateChange((ev, s) => cb(ev, s)); },
    async signIn(email, password) { return ok(await sb.auth.signInWithPassword({ email, password })); },
    async signUp(email, password) {
      const d = ok(await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } }));
      return { session: d.session, needsConfirm: !d.session };
    },
    async signOut() { await sb.auth.signOut(); },
    async updatePassword(password) { ok(await sb.auth.updateUser({ password })); },
    async resetPassword(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); },

    async myRestaurants() {
      const id = await uid();
      const rows = ok(await sb.from('members').select('role, display_name, restaurants(*)').eq('user_id', id));
      return rows.filter(r => r.restaurants).map(r => ({ ...r.restaurants, my_role: r.role, my_name: r.display_name }));
    },
    async createRestaurant(name, ownerName) { return ok(await sb.rpc('create_restaurant', { p_name: name, p_owner_name: ownerName })); },
    async updateRestaurant(id, patch) { return ok(await sb.from('restaurants').update(patch).eq('id', id).select().single()); },

    async items(rid) {
      return ok(await sb.from('item_stock').select('*').eq('restaurant_id', rid).order('category').order('name'));
    },
    async saveItem(rid, it) {
      const row = {
        name: it.name, category: it.category || 'عام', unit: it.unit || 'قطعة',
        min_qty: +it.min_qty || 0, alert_qty: it.alert_qty ? +it.alert_qty : null, is_critical: !!it.is_critical,
        cost_price: +it.cost_price || 0, cost_currency: it.cost_currency || 'IQD',
        expiry_date: it.expiry_date || null, archived: !!it.archived,
        barcode: (it.barcode || '').trim() || null,
      };
      if (it.id) return ok(await sb.from('items').update(row).eq('id', it.id).eq('restaurant_id', rid).select().single());
      return ok(await sb.from('items').insert({ ...row, restaurant_id: rid }).select().single());
    },
    async generateBarcodes(rid, ids) { return ok(await sb.rpc('owner_generate_barcodes', { p_restaurant_id: rid, p_item_ids: ids || null })); },
    async addItems(rid, list) {
      return ok(await sb.from('items').insert(list.map(x => ({ ...x, restaurant_id: rid }))).select());
    },
    async move(rid, m) {
      const qty = Math.abs(+m.qty);
      const signed = m.type === 'in' ? qty : m.type === 'adjust' ? +m.qty : -qty;
      return ok(await sb.from('movements').insert({
        restaurant_id: rid, item_id: m.item_id, type: m.type, qty: signed,
        reason: m.reason || null, note: m.note || null,
        unit_cost: m.unit_cost ? +m.unit_cost : null, client_id: m.client_id || null,
      }).select().single());
    },
    async movements(rid, { from, itemId, limit = 300 } = {}) {
      let q = sb.from('movements').select('*, items(name, unit, cost_price, cost_currency)')
        .eq('restaurant_id', rid).order('created_at', { ascending: false }).limit(limit);
      if (from) q = q.gte('created_at', from);
      if (itemId) q = q.eq('item_id', itemId);
      return ok(await q);
    },
    async staff(rid) {
      return ok(await sb.from('staff').select('id, name, role, active, locked_until, created_at').eq('restaurant_id', rid).order('created_at'));
    },
    async saveStaff(rid, s) {
      return ok(await sb.rpc('owner_save_staff', {
        p_restaurant_id: rid, p_staff_id: s.id || null, p_name: s.name, p_role: s.role,
        p_pin: s.pin || null, p_active: s.active !== false,
      }));
    },
    async stockCount(rid, lines, note) { return ok(await sb.rpc('owner_stock_count', { p_restaurant_id: rid, p_lines: lines, p_note: note || null })); },
    async counts(rid) {
      return ok(await sb.from('stock_counts').select('*').eq('restaurant_id', rid).order('created_at', { ascending: false }).limit(20));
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
    _ch: null,
    listen(rid, onNotif) {
      if (API._ch) sb.removeChannel(API._ch);
      API._ch = sb.channel('n-' + rid)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'restaurant_id=eq.' + rid },
          p => onNotif(p.new))
        .subscribe();
    },
    unlisten() { if (API._ch) { sb.removeChannel(API._ch); API._ch = null; } },
    async vapidKey() { return ok(await sb.rpc('get_vapid_public_key')); },
    async savePush(rid, s) {
      const id = await uid();
      await sb.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
      ok(await sb.from('push_subscriptions').insert({ user_id: id, restaurant_id: rid, endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }));
    },
    async removePush(endpoint) { await sb.from('push_subscriptions').delete().eq('endpoint', endpoint); },

    /* ===== تصحيح الحركات والمدراء ===== */
    async reverseMovement(id, reason) { return ok(await sb.rpc('owner_reverse_movement', { p_movement_id: id, p_reason: reason || null })); },
    async members(rid) { return ok(await sb.rpc('owner_members', { p_restaurant_id: rid })); },
    async createInvite(rid) { return ok(await sb.rpc('owner_create_invite', { p_restaurant_id: rid })); },
    async acceptInvite(code, name) { return ok(await sb.rpc('accept_invite', { p_code: code, p_name: name })); },
    async removeMember(rid, uid) { ok(await sb.rpc('owner_remove_member', { p_restaurant_id: rid, p_user_id: uid })); },
    async setMyName(rid, name) { ok(await sb.rpc('my_display_name_set', { p_restaurant_id: rid, p_name: name })); },

    /* ===== لوحة صاحب المنصة ===== */
    async amIAdmin() { try { return !!ok(await sb.rpc('am_i_admin')); } catch { return false; } },
    async adminStats() { return ok(await sb.rpc('admin_stats')); },
    async adminRestaurants() { return ok(await sb.rpc('admin_restaurants')); },
    async adminProblems() { return ok(await sb.rpc('admin_problems')); },
    async adminDetail(rid) { return ok(await sb.rpc('admin_restaurant_detail', { p_restaurant_id: rid })); },
    async adminSetSub(rid, p) {
      return ok(await sb.rpc('admin_set_subscription', { p_restaurant_id: rid, p_plan: p.plan ?? null, p_add_days: p.add_days ?? null, p_ends_at: p.ends_at ?? null, p_is_active: p.is_active ?? null }));
    },
    async adminUnlock(staffId) { ok(await sb.rpc('admin_unlock_staff', { p_staff_id: staffId })); },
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
    async staffDirectory(code) { return ok(await sb.rpc('staff_directory', { p_code: code })); },
    async staffLogin(code, staffId, pin) { return ok(await sb.rpc('staff_login', { p_code: code, p_staff_id: staffId, p_pin: pin })); },
    async staffItems(token) { return ok(await sb.rpc('staff_items', { p_token: token })); },
    async staffMove(token, m) {
      return ok(await sb.rpc('staff_move', {
        p_token: token, p_item_id: m.item_id, p_type: m.type, p_qty: +m.qty,
        p_reason: m.reason || null, p_note: m.note || null, p_client_id: m.client_id,
      }));
    },
    async staffRecent(token) { return ok(await sb.rpc('staff_recent', { p_token: token })); },
    async staffLogout(token) { try { await sb.rpc('staff_logout', { p_token: token }); } catch (e) { /* ignore */ } },
  };
  window.API = API;
})();
