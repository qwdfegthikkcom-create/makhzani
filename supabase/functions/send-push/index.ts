// مخزني — إرسال الإشعارات لموبايل المدير (Web Push) بدون أي تطبيق خارجي
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

let vapidReady = false;
async function ensureVapid() {
  if (vapidReady) return;
  let { data: cfg } = await admin.rpc("push_config_get");
  if (!cfg?.vapid_public || !cfg?.vapid_private) {
    // أول تشغيل: نولد مفاتيح خاصة بالنظام وتنحفظ بقاعدة البيانات (ما تطلع لأحد)
    const keys = webpush.generateVAPIDKeys();
    await admin.rpc("push_config_set", { p_public: keys.publicKey, p_private: keys.privateKey });
    ({ data: cfg } = await admin.rpc("push_config_get"));
  }
  webpush.setVapidDetails("mailto:support@makhzani.app", cfg.vapid_public, cfg.vapid_private);
  vapidReady = true;
}

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let body: { notification_id?: string; action?: string } = {};
  try { body = await req.json(); } catch { /* ignore */ }

  try {
    await ensureVapid();
    if (body.action === "init") return json({ ok: true });

    const id = body.notification_id;
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "bad id" }, 400);

    // نحجز الإشعار حتى ما ينرسل مرتين
    const { data: claimed } = await admin.from("notifications")
      .update({ pushed_at: new Date().toISOString() })
      .eq("id", id).is("pushed_at", null)
      .select("id, restaurant_id, kind, severity, title, body").maybeSingle();
    if (!claimed) return json({ ok: true, skipped: true });

    const { data: subs } = await admin.from("push_subscriptions")
      .select("id, endpoint, p256dh, auth").eq("restaurant_id", claimed.restaurant_id);

    const payload = JSON.stringify({
      title: claimed.title,
      body: claimed.body,
      tag: claimed.kind === "summary" ? "summary" : claimed.id,
      severity: claimed.severity,
      url: "./#/alerts",
    });

    let sent = 0, removed = 0;
    await Promise.all((subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          { TTL: 86400, urgency: claimed.severity === "danger" ? "high" : "normal" },
        );
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) {
          await admin.from("push_subscriptions").delete().eq("id", s.id);
          removed++;
        } else console.error("push error", code, (e as Error).message);
      }
    }));
    return json({ ok: true, sent, removed });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});
