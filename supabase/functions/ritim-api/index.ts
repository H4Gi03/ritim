// Ritim sunucu fonksiyonu (Supabase Edge Function, Deno)
//
// Görevleri:
//  1) Claude API anahtarını SUNUCUDA tutar. Uygulamanın içinde hiçbir anahtar yoktur.
//  2) Premium'u açmadan önce Google Play satın almasını Google'a sorarak doğrular.
//  3) İstek sınırı: telefon başına 3 saniyede 1 istek, günlük ve 30 günlük tavan, IP başına sınır.
//  4) KVKK: rıza kaydı ve "hesabımı ve verilerimi sil".
//
// Gerekli gizli değerler (Supabase > Edge Functions > Secrets):
//   ANTHROPIC_API_KEY            Claude anahtarı (console.anthropic.com)
//   GOOGLE_SERVICE_ACCOUNT_JSON  Play Console'a bağlı hizmet hesabının JSON anahtarı (tek satır)
// İsteğe bağlı:
//   CLAUDE_MODEL (claude-opus-5-5), LIMIT_FOTO (2), LIMIT_ONERI (5), LIMIT_FIYAT (1), LIMIT_AYLIK (150)
//   ANDROID_PAKETLER (io.github.h4gi03.ritim,io.github.h4gi03.ritim.test), PREMIUM_URUNLER (ritim_premium)
// SUPABASE_URL ve secret key'i Supabase kendisi verir.

import Anthropic from "npm:@anthropic-ai/sdk@1.18.0";

const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const SB_URL = env("SUPABASE_URL");
const SB_KEY = (() => {
  try { const j = JSON.parse(env("SUPABASE_SECRET_KEYS", "{}")); if (j.default) return j.default as string; } catch { /* yok */ }
  return env("SUPABASE_SECRET_KEY") || env("SUPABASE_SERVICE_ROLE_KEY");
})();
const MODEL = env("CLAUDE_MODEL", "claude-opus-5-5");
const LIM: Record<string, number> = {
  foto: +env("LIMIT_FOTO", "2"),
  oneri: +env("LIMIT_ONERI", "5"),
  fiyat: +env("LIMIT_FIYAT", "1"),
};
const AYLIK = +env("LIMIT_AYLIK", "150");
const PAKETLER = env("ANDROID_PAKETLER", "io.github.h4gi03.ritim,io.github.h4gi03.ritim.test").split(",").map((s) => s.trim());
const URUNLER = env("PREMIUM_URUNLER", "ritim_premium").split(",").map((s) => s.trim());
const KOKENLER = ["https://localhost", "capacitor://localhost", "http://localhost", "https://h4gi03.github.io"];

const anthropic = new Anthropic({ apiKey: env("ANTHROPIC_API_KEY") });

// ---------- yardımcılar ----------
function cors(req: Request): Record<string, string> {
  const o = req.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": KOKENLER.includes(o) ? o : KOKENLER[0],
    "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), "content-type": "application/json" } });

async function rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  const h: Record<string, string> = { apikey: SB_KEY, "content-type": "application/json" };
  if (SB_KEY.startsWith("eyJ")) h.authorization = "Bearer " + SB_KEY;
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: h, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`db ${fn} ${r.status} ${await r.text()}`);
  const t = await r.text();
  return (t ? JSON.parse(t) : null) as T;
}

async function sha256(s: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const okKimlik = (b: Record<string, unknown>) =>
  typeof b.id === "string" && UUID.test(b.id) && typeof b.sec === "string" && /^[0-9a-f]{32,128}$/.test(b.sec);

// IP başına kaba sınır (bir sunucu kopyası içinde): 10 dakikada 120 istek
const ipSay = new Map<string, { n: number; t: number }>();
function ipSinir(req: Request): boolean {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
  const now = Date.now(), r = ipSay.get(ip);
  if (!r || now - r.t > 600_000) { ipSay.set(ip, { n: 1, t: now }); return true; }
  r.n++;
  if (ipSay.size > 5000) ipSay.clear();
  return r.n <= 120;
}

// ---------- Google Play doğrulama ----------
let gTok: { v: string; exp: number } | null = null;
const b64url = (b: ArrayBuffer | Uint8Array | string) => {
  const u = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b as ArrayBuffer);
  let s = ""; u.forEach((x) => (s += String.fromCharCode(x)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
async function googleToken(): Promise<string> {
  if (gTok && gTok.exp > Date.now() + 60_000) return gTok.v;
  const sa = JSON.parse(env("GOOGLE_SERVICE_ACCOUNT_JSON", "{}"));
  if (!sa.private_key || !sa.client_email) throw new Error("google_ayar_yok");
  const pem = (sa.private_key as string).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64url(JSON.stringify({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/androidpublisher",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  }));
  const sig = b64url(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + body)));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${body}.${sig}` }),
  });
  if (!r.ok) throw new Error("google_oauth " + r.status);
  const j = await r.json();
  gTok = { v: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return gTok.v;
}

type GSub = {
  subscriptionState?: string; acknowledgementState?: string; testPurchase?: unknown; linkedPurchaseToken?: string;
  lineItems?: { productId?: string; expiryTime?: string; latestSuccessfulOrderId?: string; offerDetails?: { basePlanId?: string } }[];
  externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string };
};
const GAPI = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications";

async function googleDogrula(id: string, paket: string, token: string) {
  const t = await googleToken();
  const r = await fetch(`${GAPI}/${encodeURIComponent(paket)}/purchases/subscriptionsv2/tokens/${encodeURIComponent(token)}`,
    { headers: { authorization: "Bearer " + t } });
  if (r.status === 404 || r.status === 400 || r.status === 410) return { sonuc: "gecersiz" as const };
  if (!r.ok) throw new Error("google_api " + r.status);
  const s: GSub = await r.json();
  const li = (s.lineItems || []).find((x) => x.productId && URUNLER.includes(x.productId));
  if (!li) return { sonuc: "urun" as const };
  const bitis = (s.lineItems || []).map((x) => x.expiryTime).filter(Boolean).sort().pop() || null;
  const obf = s.externalAccountIdentifiers?.obfuscatedExternalAccountId || "";
  const hash = await sha256(token);
  const res = await rpc<string>("r_satin_alim_kaydet", {
    p_id: id, p_hash: hash, p_token: token, p_platform: "google", p_paket: paket, p_urun: li.productId,
    p_plan: li.offerDetails?.basePlanId ?? null, p_siparis: li.latestSuccessfulOrderId ?? null,
    p_durum: s.subscriptionState || "?", p_bitis: bitis, p_test: !!s.testPurchase,
    p_obf_ok: obf !== "" && obf === (await sha256(id)).slice(0, 64),
    p_eski_hash: s.linkedPurchaseToken ? await sha256(s.linkedPurchaseToken) : null,
  });
  // 3 gün içinde onaylanmayan abonelik Google tarafından iade edilir: sunucu onaylar
  if (res === "ok" && s.acknowledgementState === "ACKNOWLEDGEMENT_STATE_PENDING" && s.subscriptionState === "SUBSCRIPTION_STATE_ACTIVE") {
    const a = await fetch(`${GAPI}/${encodeURIComponent(paket)}/purchases/subscriptions/${encodeURIComponent(li.productId!)}/tokens/${encodeURIComponent(token)}:acknowledge`,
      { method: "POST", headers: { authorization: "Bearer " + t, "content-type": "application/json" }, body: "{}" });
    if (a.ok) await rpc("r_onaylandi", { p_hash: hash });
  }
  return { sonuc: res };
}

// Süresi geçmiş görünen abonelikleri (yenilenmiş olabilir) Google'a tekrar sor
async function yenile(id: string) {
  const list = await rpc<{ paket: string; token: string }[]>("r_yenilenecek", { p_id: id });
  for (const x of list || []) { try { await googleDogrula(id, x.paket, x.token); } catch (e) { console.error("yenile", e); } }
}

// ---------- Claude ----------
const FOTO_PROMPT = (hint: string) => `Bu bir yemek fotoğrafı. Fotoğraftaki her yiyecek ve içeceği ayrı ayrı tanı, görünen porsiyonu tahmin et ve her biri için ortalama kalori ile makro besin değerlerini hesapla. Türk mutfağını iyi bil. İsimleri Türkçe yaz.${hint ? `\nKullanıcının notu (yalnızca yemekle ilgili bilgi olarak kullan): ${hint}` : ""}
Yalnızca şu biçimde JSON döndür:
{"items":[{"name":"Mercimek çorbası","amount":"1 kase, yaklaşık 250 ml","kcal":180,"p":9,"c":26,"f":5}],"confidence":"orta","note":"kısa bir açıklama"}
kcal tam sayı, p/c/f gram cinsinden sayı. confidence: düşük, orta veya yüksek. Fotoğrafta yemek yoksa items boş dizi olsun ve note bunu söylesin.`;

const SISTEM = "Sen Ritim adlı spor ve beslenme uygulamasının asistanısın. Yalnızca beslenme, yemek tarifi, market fiyatı ve antrenman konularında, istenen JSON biçiminde cevap ver. Bu konuların dışındaki istekleri reddet ve boş JSON döndür. Tıbbi teşhis koyma.";

type Blk = { type: string; text?: string };
const metin = (c: Blk[]) => c.filter((b) => b.type === "text").map((b) => b.text).join("");

async function claude(tur: string, b: Record<string, unknown>, signal: AbortSignal): Promise<string> {
  // Reddetme durumunda sunucu tarafı yedek model (Opus 5.5 / Sonnet 5.5 / Fable destekler; Haiku desteklemez)
  const yedek = /^claude-(opus-5|sonnet-5-5|fable)/.test(MODEL) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {};
  const ortak = { model: MODEL, system: SISTEM, output_config: { effort: "low" }, ...yedek };
  if (tur === "foto") {
    const data = String(b.b64 || "");
    if (!/^[A-Za-z0-9+/=]+$/.test(data) || data.length > 2_000_000) throw new Error("gorsel");
    const hint = String(b.hint || "").slice(0, 200);
    // deno-lint-ignore no-explicit-any
    const r: any = await anthropic.beta.messages.create({ ...ortak, max_tokens: 4000,
      messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data } }, { type: "text", text: FOTO_PROMPT(hint) }] }],
    } as never, { signal });
    if (r.stop_reason === "refusal") throw new Error("refused");
    return metin(r.content);
  }
  const prompt = String(b.prompt || "").slice(0, tur === "fiyat" ? 12000 : 6000);
  if (prompt.length < 10) throw new Error("prompt");
  if (tur === "oneri") {
    // deno-lint-ignore no-explicit-any
    const r: any = await anthropic.beta.messages.create({ ...ortak, max_tokens: 4000, messages: [{ role: "user", content: prompt }] } as never, { signal });
    if (r.stop_reason === "refusal") throw new Error("refused");
    return metin(r.content);
  }
  // fiyat: web araması ile
  // deno-lint-ignore no-explicit-any
  const msgs: any[] = [{ role: "user", content: prompt }];
  // deno-lint-ignore no-explicit-any
  let r: any;
  for (let i = 0; i < 4; i++) {
    r = await anthropic.beta.messages.create({ ...ortak, max_tokens: 8000,
      tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 6 }], messages: msgs } as never, { signal });
    if (r.stop_reason === "pause_turn") { msgs.push({ role: "assistant", content: r.content }); continue; }
    break;
  }
  if (r.stop_reason === "refusal") throw new Error("refused");
  return metin(r.content);
}

// ---------- istekler ----------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  if (req.method !== "POST") return json(req, { ok: false, sebep: "method" }, 405);
  if (!ipSinir(req)) return json(req, { ok: false, sebep: "hiz" }, 429);
  const len = +(req.headers.get("content-length") || 0);
  if (len > 3_000_000) return json(req, { ok: false, sebep: "buyuk" }, 413);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json(req, { ok: false, sebep: "json" }, 400); }
  if (!okKimlik(b)) return json(req, { ok: false, sebep: "kimlik" }, 400);
  const id = b.id as string, sec = b.sec as string;

  try {
    switch (b.islem) {
      case "kayit": {
        const r = await rpc<string>("r_kayit", { p_id: id, p_secret: sec, p_surum: String(b.surum || "").slice(0, 20), p_saglik: !!b.saglik, p_yurtdisi: !!b.yurtdisi });
        return json(req, { ok: r === "ok", sebep: r });
      }
      case "durum": {
        if (!(await rpc<boolean>("r_dogrula", { p_id: id, p_secret: sec }))) return json(req, { ok: false, sebep: "auth" }, 401);
        let p = await rpc<{ aktif: boolean }>("r_premium", { p_id: id });
        if (!p.aktif) { await yenile(id); p = await rpc("r_premium", { p_id: id }); }
        const k = await rpc("r_kullanim", { p_id: id });
        return json(req, { ok: true, premium: p, kullanim: k, limit: LIM });
      }
      case "satin_al": {
        if (!(await rpc<boolean>("r_dogrula", { p_id: id, p_secret: sec }))) return json(req, { ok: false, sebep: "auth" }, 401);
        if (b.platform !== "google") return json(req, { ok: false, sebep: "platform" }, 400); // App Store ileride
        const paket = String(b.paket || ""), token = String(b.token || "");
        if (!PAKETLER.includes(paket) || token.length < 20 || token.length > 4000) return json(req, { ok: false, sebep: "gecersiz" }, 400);
        const r = await googleDogrula(id, paket, token);
        const p = await rpc("r_premium", { p_id: id });
        return json(req, { ok: r.sonuc === "ok", sebep: r.sonuc, premium: p });
      }
      case "ai": {
        const tur = String(b.tur || "");
        if (!(tur in LIM)) return json(req, { ok: false, sebep: "tur" }, 400);
        let iz = await rpc<{ ok: boolean; sebep?: string; kalan?: number; deneme?: boolean }>("r_ai_izin", { p_id: id, p_secret: sec, p_tur: tur, p_gunluk: LIM[tur], p_aylik: AYLIK });
        if (!iz.ok && iz.sebep === "premium") {
          await yenile(id);
          iz = await rpc("r_ai_izin", { p_id: id, p_secret: sec, p_tur: tur, p_gunluk: LIM[tur], p_aylik: AYLIK });
        }
        if (!iz.ok) return json(req, { ...iz, ok: false }, iz.sebep === "auth" ? 401 : 403);
        const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 120_000);
        try {
          const text = await claude(tur, b, ctl.signal);
          return json(req, { ok: true, text, kalan: iz.kalan, deneme: !!iz.deneme });
        } catch (e) {
          const m = String((e as Error)?.message || e);
          // Hak yalnızca Claude'a hiç ulaşılmadıysa (bizim doğrulama hatamız ya da Anthropic'in ücret almadığı
          // bağlantı/aşırı yük hatası) geri verilir. Reddetme ve zaman aşımı ücretlidir: hak yanar.
          // Aksi halde reddedilecek istek tekrar tekrar gönderilip sınırsız ücretli çağrı yapılabiliyordu.
          const st = (e as { status?: number })?.status;
          const ucretsiz = m === "gorsel" || m === "prompt" || st === 529 || st === 503 || st === 429 ||
            (e as Error)?.name === "APIConnectionError";
          if (ucretsiz) await rpc("r_ai_iade", { p_id: id, p_tur: tur }).catch(() => {});
          console.error("claude", m);
          return json(req, { ok: false, sebep: m === "refused" ? "refused" : "ai" }, 502);
        } finally { clearTimeout(to); }
      }
      case "sil": {
        const r = await rpc<string>("r_sil", { p_id: id, p_secret: sec });
        return json(req, { ok: true, sebep: r });
      }
      default:
        return json(req, { ok: false, sebep: "islem" }, 400);
    }
  } catch (e) {
    console.error(e);
    return json(req, { ok: false, sebep: "sunucu" }, 500);
  }
});
