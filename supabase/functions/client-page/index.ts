// صفحة العميل — الدالة الوحيدة على السيرفر.
// مسؤوليتها حاجتين بس:
//   1) mint: صاحب العيادة (بجلسة مسجّلة) يطلب لينك لعميل → الدالة توقّعه وترجّعه.
//   2) view: أي حد معاه اللينك يفتحه → الدالة تتأكد من التوقيع والصلاحية والنسخة،
//      وترجّع نصيب العميل ده لوحده (قايمة حقول محددة)، ومش بترجّع صف العيادة أبداً.
//
// الإعدادات المطلوبة في Supabase (بيانات سرية، مش في الكود):
//   CLIENT_LINK_SECRET  = سر طويل عشوائي (32 بايت على الأقل) للتوقيع
//   SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY = بيوفرهم Supabase تلقائياً للدالة
// الدالة لازم تتنشر بـ --no-verify-jwt لأن صفحة العميل عامة؛ وهي اللي بتتحقق بنفسها.

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlDecode(s: string): Uint8Array {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  const pad = t.length % 4 ? "=".repeat(4 - (t.length % 4)) : "";
  const bin = atob(t + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return b64url(new Uint8Array(sig));
}
async function sign(payload: object, secret: string): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  return body + "." + (await hmac(secret, body));
}
async function verify(token: string, secret: string): Promise<any | null> {
  const parts = String(token || "").split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const want = await hmac(secret, parts[0]);
  // مقارنة بزمن ثابت
  if (want.length !== parts[1].length) return null;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ parts[1].charCodeAt(i);
  if (diff !== 0) return null;
  try {
    return JSON.parse(new TextDecoder().decode(b64urlDecode(parts[0])));
  } catch {
    return null;
  }
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS },
  });
}

function sb(path: string, key: string) {
  return fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/${path}`, {
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
  });
}

/** يقرا صف العيادة (المشترك) بالسيرفر، ويرجّع الـpayload بس. */
async function clinicPayload(clinicId: string): Promise<any | null> {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const q = `vetora_state?workspace_id=eq.${encodeURIComponent(clinicId)}&branch_id=eq.shared&select=payload`;
  const r = await sb(q, key);
  if (!r.ok) return null;
  const rows = await r.json();
  return Array.isArray(rows) && rows[0] ? rows[0].payload : null;
}

/** نصيب العميل: قايمة حقول محددة بالاسم — أي حقل جديد مش هنا مش هيطلع. */
function slice(client: any, clinicName: string) {
  const pets = (Array.isArray(client.pets) ? client.pets : []).map((p: any) => ({
    name: String(p?.name || ""),
    type: String(p?.type || ""),
    nextVaccineDate: String(p?.nextVaccineDate || ""),
  }));
  const visits = (Array.isArray(client.visits) ? client.visits : [])
    .slice()
    .sort((a: any, b: any) => String(b?.date || "").localeCompare(String(a?.date || "")))
    .slice(0, 3)
    .map((v: any) => ({
      date: String(v?.date || ""),
      type: String(v?.visitType || ""),
      diagnosis: String(v?.diagnosis || "").slice(0, 300),
      nextVaccineDate: String(v?.nextVaccineDate || ""),
    }));
  const invoices = (Array.isArray(client.visits) ? client.visits : [])
    .slice()
    .sort((a: any, b: any) => String(b?.date || "").localeCompare(String(a?.date || "")))
    .slice(0, 10)
    .map((v: any) => ({
      date: String(v?.date || ""),
      type: String(v?.visitType || ""),
      cost: Number(v?.serviceCost || 0),
      paid: Number(v?.paidAmount || 0),
      remaining: Number(v?.remainingAmount || 0),
    }));
  return {
    clinic: clinicName,
    name: String(client.name || ""),
    balanceDue: Number(client.balanceDue || 0),
    pets,
    visits,
    invoices,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const secret = Deno.env.get("CLIENT_LINK_SECRET") || "";
  if (!secret) return json({ error: "not_configured" }, 500);

  const url = new URL(req.url);

  // ---------- عرض ----------
  if (req.method === "GET") {
    const token = url.searchParams.get("t") || "";
    const p = await verify(token, secret);
    if (!p || !p.c || !p.k) return json({ error: "bad_link" }, 400);
    /* لينك من غير صلاحية مرفوض: التوكن لازم يكون فيه e > 0 */
    if (!(Number(p.e || 0) > 0)) return json({ error: "bad_link" }, 400);
    if (Date.now() > Number(p.e)) return json({ error: "expired" }, 410);
    const payload = await clinicPayload(String(p.c));
    if (!payload) return json({ error: "not_found" }, 404);
    const clients = Array.isArray(payload.clients) ? payload.clients : [];
    const client = clients.find((c: any) => String(c?.id) === String(p.k));
    if (!client) return json({ error: "not_found" }, 404);
    // النسخة: لو العيادة عملت لينك جديد، النسخة القديمة بتموت فوراً
    const links = (payload.clinicProfile && payload.clinicProfile.clientLinks) || payload.clientLinks || {};
    const linksMap = links && typeof links === "object" ? links : {};
    /* النسخة الافتراضية "1" — نفس versionOf في ui/client-link.js */
    if (String(linksMap[String(p.k)] || "1") !== String(p.v || "1")) return json({ error: "revoked" }, 410);
    const clinicName = String((payload.clinicProfile && (payload.clinicProfile.branchName || payload.clinicProfile.name)) || "");
    return json(slice(client, clinicName));
  }

  // ---------- إنشاء لينك ----------
  if (req.method === "POST") {
    const auth = req.headers.get("authorization") || "";
    const jwt = auth.replace(/^Bearer\s+/i, "");
    if (!jwt) return json({ error: "no_session" }, 401);
    let body: any = {};
    try {
      body = await req.json();
    } catch {
      return json({ error: "bad_body" }, 400);
    }
    if (String(body.action || "") !== "mint") return json({ error: "bad_action" }, 400);
    const clinicId = String(body.clinicId || "");
    const clientId = String(body.clientId || "");
    const version = String(body.version || "1");
    if (!clinicId || !clientId) return json({ error: "bad_request" }, 400);

    // الجلسة لازم تكون مستخدم حقيقي، وعضو في نفس العيادة
    const projectKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY") || "";
    const userRes = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, {
      headers: { apikey: projectKey, authorization: `Bearer ${jwt}` },
    });
    if (!userRes.ok) return json({ error: "bad_session" }, 401);
    const user = await userRes.json();
    const uid = String(user?.id || "");
    if (!uid) return json({ error: "bad_session" }, 401);
    const memKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const memRes = await sb(
      `clinic_members?user_id=eq.${encodeURIComponent(uid)}&clinic_id=eq.${encodeURIComponent(clinicId)}&select=clinic_id`,
      memKey,
    );
    if (!memRes.ok) return json({ error: "not_member" }, 403);
    const mem = await memRes.json();
    if (!Array.isArray(mem) || !mem.length) return json({ error: "not_member" }, 403);

    const days = Math.max(1, Math.min(365, Number(body.days || 90)));
    const token = await sign(
      { c: clinicId, k: clientId, v: version, e: Date.now() + days * 24 * 3600 * 1000 },
      secret,
    );
    return json({ token, expiresInDays: days });
  }

  return json({ error: "method" }, 405);
});
