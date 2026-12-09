// Sahte Supabase: siralama.sql + premium.sql + ritim-api mantığının birebir JS kopyası.
// Gerçek sunucuya hiçbir şey yazılmaz. Saat dışarıdan verilebilir (simülasyon günü ilerletmek için).
const crypto = require('crypto');

function nickTemiz(p) {
  let n = String(p || '').toLowerCase();
  const from = 'ıİşŞğĞüÜöÖçÇâîû013457@$!|', to = 'iisSggUUooccaiuoieastasii';
  n = [...n].map(c => { const i = from.indexOf(c); return i >= 0 ? to[i] : c }).join('');
  n = n.toLowerCase().replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');
  if (/(https?|www|com|net|org|tme|telegram|whatsap|instagram|onlyfans)/.test(n)) return false;
  if (/^(admin|yonetici|moderator|destek|ritim|ritimtest|sistem|resmi|official)/.test(n)) return false;
  const K = ['amk','amq','aminako','amina','amcik','amck','orospu','orosbu','orspu','pic','pezevenk','gavat','yavsak','yarak','yarrak',
    'sik','sikt','sikerim','siktir','sokuk','got','gotveren','ibne','ipne','kahpe','kaltak','surtuk','fahise','dalyarak','tasak','tassak',
    'ananiz','anani','bacini','yavsag','serefsiz','haysiyetsiz','pust','kevase','gerizekal','salak','aptal','dangalak',
    'fuck','shit','bitch','cunt','dick','pussy','nigger','nigga','fag','whore','slut','porn','sex','nazi','hitler','isis','pkk','teror'];
  for (const k of K) if ((k.length <= 3 && (n === k || n.startsWith(k))) || (k.length > 3 && n.includes(k))) return false;
  return true;
}

class Mock {
  constructor(opts = {}) {
    this.fixed = opts.fixed || false;   // true: kodu düzeltilmiş sürüm (öneri) ile çalıştır
    this.now = () => Date.now() + (this.offset || 0);
    this.offset = 0;
    this.siralama = new Map(); this.hesap = new Map(); this.satin = new Map(); this.kullanim = new Map();
    this.claudeCalls = 0; this.claudeBilled = 0; this.claudeFail = 0; // maliyet sayacı
    this.log = [];
  }
  today() { return new Date(this.now() + 3 * 3600e3).toISOString().slice(0, 10) }
  dayDiff(a, b) { return Math.round((Date.parse(a) - Date.parse(b)) / 864e5) }
  hash(s) { return crypto.createHash('sha256').update(String(s)).digest('hex') }
  // --- siralama ---
  submit_score({ p_id, p_secret, p_nick, p_xp, p_week_xp, p_week }) {
    if (String(p_secret || '').length < 16) return 'secret';
    p_nick = String(p_nick || '').replace(/[\x00-\x1f\x7f]/g, '').trim();
    if (p_nick.length < 2 || p_nick.length > 20) return 'nick';
    if (!nickTemiz(p_nick)) return 'nick_yasak';
    const t = this.today();
    if (this.dayDiff(p_week, t) > 1 || this.dayDiff(t, p_week) > 14) return 'week';
    if (!Number.isInteger(p_xp) || !Number.isInteger(p_week_xp)) return 'tip';
    if (p_xp < 0 || p_week_xp < 0) return 'check'; // tablo CHECK kısıtı hata verir
    const r = this.siralama.get(p_id);
    if (this.fixed) {
      // ÖNERİLEN KURAL: reddetmek yerine kırp. Sunucu puanı kendi tuttuğu değerden en çok günde 250 artırır;
      // haftalık puan, sunucunun bu hafta gördüğü gerçek artışı geçemez. Yeni kimlik 0'dan başlar (ilk gün en çok 400).
      if (p_week > t) return 'week';
      if (!r) {
        const xp = Math.min(p_xp, 400);
        this.siralama.set(p_id, { id: p_id, nick: p_nick, xp, week_xp: Math.min(p_week_xp, xp), week: p_week, wbase: 0, sec: this.hash(p_secret), at: this.now(), created: this.now() });
        return p_xp > 400 ? 'kirpildi' : 'ok';
      }
      if (r.sec !== this.hash(p_secret)) return 'auth';
      if (r.at > this.now() - 20e3) return 'wait';
      const izin = 250 * Math.max(1, Math.ceil((this.now() - r.at) / 864e5));
      const xp = Math.max(r.xp, Math.min(p_xp, r.xp + izin));
      const wbase = p_week !== r.week ? r.xp : r.wbase;
      const wx = Math.min(p_week_xp, xp - wbase);
      Object.assign(r, { nick: p_nick, xp, week_xp: Math.max(0, wx), week: p_week, wbase, at: this.now() });
      return xp < p_xp || wx < p_week_xp ? 'kirpildi' : 'ok';
    }
    if (!r) {
      this.siralama.set(p_id, { id: p_id, nick: p_nick, xp: Math.min(p_xp, 1e6), week_xp: Math.min(p_week_xp, 2000), week: p_week, sec: this.hash(p_secret), at: this.now(), created: this.now() });
      return 'ok';
    }
    if (r.sec !== this.hash(p_secret)) return 'auth';
    if (r.at > this.now() - 20e3) return 'wait';
    const days = Math.ceil((this.now() - r.at) / 864e5);
    if (p_xp - r.xp > 400 + 250 * days) return 'jump';
    Object.assign(r, { nick: p_nick, xp: Math.min(p_xp, 1e6), week_xp: Math.min(p_week_xp, 2000), week: p_week, at: this.now() });
    return 'ok';
  }
  board(week, tab) {
    let rows = [...this.siralama.values()].filter(r => nickTemiz(r.nick));
    if (tab === 'w') rows = rows.filter(r => r.week === week).sort((a, b) => b.week_xp - a.week_xp || b.xp - a.xp);
    else rows.sort((a, b) => b.xp - a.xp);
    return rows.slice(0, 50).map(r => ({ kid: r.id.slice(0, 8), nick: r.nick, xp: r.xp, week_xp: r.week_xp, week: r.week }));
  }
  // --- premium ---
  premium(id) {
    const now = this.now(); let best = null;
    for (const s of this.satin.values()) if (s.hesap_id === id && s.bitis > now && ['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED'].includes(s.durum)) if (!best || s.bitis > best.bitis) best = s;
    return best ? { aktif: true, bitis: new Date(best.bitis).toISOString(), plan: best.plan } : { aktif: false };
  }
  api(b) {
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!(typeof b.id === 'string' && UUID.test(b.id) && typeof b.sec === 'string' && /^[0-9a-f]{32,128}$/.test(b.sec))) return [400, { ok: false, sebep: 'kimlik' }];
    const id = b.id, sec = this.hash(b.sec), h = this.hesap.get(id), auth = h && h.sec === sec;
    switch (b.islem) {
      case 'kayit':
        if (!h) { this.hesap.set(id, { sec, riza: b.surum, saglik: !!b.saglik, yd: !!b.yurtdisi, son: 0, tas: 0, tasAt: 0 }); return [200, { ok: true, sebep: 'ok' }] }
        if (!auth) return [200, { ok: false, sebep: 'auth' }];
        Object.assign(h, { riza: b.surum, saglik: !!b.saglik, yd: !!b.yurtdisi }); return [200, { ok: true, sebep: 'ok' }];
      case 'durum':
        if (!auth) return [401, { ok: false, sebep: 'auth' }];
        return [200, { ok: true, premium: this.premium(id), kullanim: this.kullanimBugun(id), limit: { foto: 2, oneri: 5, fiyat: 1 } }];
      case 'satin_al': {
        if (!auth) return [401, { ok: false, sebep: 'auth' }];
        const tok = String(b.token || '');
        if (!/^gp-(ok|test)-/.test(tok)) return [200, { ok: false, sebep: 'gecersiz' }]; // sahte Google Play
        const th = this.hash(tok), s = this.satin.get(th), obfOk = tok.startsWith('gp-ok-' + id.slice(0, 8));
        if (s && s.hesap_id && s.hesap_id !== id && !obfOk) {
          if (this.fixed) { if (s.tasAt && s.tasAt > this.now() - 90 * 864e5) return [200, { ok: false, sebep: 'tasima_limit' }]; s.tas = (s.tas || 0) + 1; s.tasAt = this.now() }
          else { if (h.tasAt > this.now() - 30 * 864e5 && h.tas >= 3) return [200, { ok: false, sebep: 'tasima_limit' }]; h.tas++; h.tasAt = h.tasAt || this.now() }
        }
        this.satin.set(th, { ...(s || {}), hesap_id: id, durum: 'SUBSCRIPTION_STATE_ACTIVE', bitis: this.now() + 30 * 864e5, plan: 'aylik' });
        return [200, { ok: true, sebep: 'ok', premium: this.premium(id) }];
      }
      case 'ai': {
        const tur = String(b.tur || ''), LIM = { foto: 2, oneri: 5, fiyat: 1 };
        if (!(tur in LIM)) return [400, { ok: false, sebep: 'tur' }];
        if (!auth) return [401, { ok: false, sebep: 'auth' }];
        let deneme = false;
        if (!this.premium(id).aktif) {
          if (!this.fixed || tur !== 'foto' || h.denemeFoto) return [403, { ok: false, sebep: 'premium' }];
          if (!h.yd) return [403, { ok: false, sebep: 'riza' }];
          h.denemeFoto = true; deneme = true; this.denemeFoto = (this.denemeFoto || 0) + 1;
        }
        if (tur === 'foto' && !h.yd) return [403, { ok: false, sebep: 'riza' }];
        if (h.son > this.now() - 3000) return [403, { ok: false, sebep: 'hiz' }];
        const k = id + '|' + this.today() + '|' + tur, g = this.kullanim.get(k) || 0;
        if (g >= LIM[tur]) return [403, { ok: false, sebep: 'gunluk', limit: LIM[tur] }];
        let ay = 0; for (const [kk, v] of this.kullanim) if (kk.startsWith(id + '|') && this.dayDiff(this.today(), kk.split('|')[1]) < 30) ay += v;
        if (ay >= 150) return [403, { ok: false, sebep: 'aylik' }];
        this.kullanim.set(k, g + 1); h.son = this.now();
        // sahte Claude
        const data = String(b.b64 || '');
        if (tur === 'foto' && (!/^[A-Za-z0-9+/=]+$/.test(data) || data.length > 2e6)) { this.kullanim.set(k, Math.max(0, this.kullanim.get(k) - 1)); return [502, { ok: false, sebep: 'ai' }] }
        this.claudeCalls++; this.claudeBilled++;
        if (b.hint && /REDDET|refus/i.test(b.hint) || b.prompt && /REDDET/.test(b.prompt)) {
          this.claudeFail++;
          if (!this.fixed) this.kullanim.set(k, Math.max(0, this.kullanim.get(k) - 1)); // r_ai_iade: hak geri verilir ama Claude ücreti ödendi
          return [502, { ok: false, sebep: 'refused' }];
        }
        const text = tur === 'foto' ? JSON.stringify({ items: [{ name: 'Tavuk pilav', amount: '1 tabak', kcal: 520, p: 38, c: 62, f: 12 }], confidence: 'orta', note: 'sahte cevap' }) : JSON.stringify({ items: [] });
        return [200, { ok: true, text, kalan: deneme ? 0 : LIM[tur] - g - 1, deneme }];
      }
      case 'sil':
        if (!auth) { const r = this.siralama.get(id); if (r && r.sec === sec) this.siralama.delete(id); return [200, { ok: true, sebep: 'yok' }] }
        this.siralama.delete(id); for (const s of this.satin.values()) if (s.hesap_id === id) s.hesap_id = null; this.hesap.delete(id);
        return [200, { ok: true, sebep: 'ok' }];
      default: return [400, { ok: false, sebep: 'islem' }];
    }
  }
  kullanimBugun(id) { const o = {}; for (const [k, v] of this.kullanim) { const [a, g, t] = k.split('|'); if (a === id && g === this.today()) o[t] = v } return o }
  // Playwright route'u
  async route(route) {
    const req = route.request(), u = new URL(req.url());
    let st = 200, body;
    try {
      if (u.pathname.startsWith('/rest/v1/rpc/')) {
        const fn = u.pathname.split('/').pop(), a = JSON.parse(req.postData() || '{}');
        if (fn === 'submit_score') body = this.submit_score(a);
        else if (fn === 'leave_board') { const r = this.siralama.get(a.p_id); if (r && r.sec === this.hash(a.p_secret)) this.siralama.delete(a.p_id); body = 'ok' }
        else { st = 404; body = { message: 'yok' } }
        this.log.push([fn, body]);
      } else if (u.pathname === '/rest/v1/siralama_acik') {
        const w = (u.searchParams.get('week') || '').replace('eq.', ''); body = this.board(w, w ? 'w' : 't');
      } else if (u.pathname === '/functions/v1/ritim-api') {
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
        const r = this.api(JSON.parse(req.postData() || '{}')); st = r[0]; body = r[1]; this.log.push(['api:' + (JSON.parse(req.postData() || '{}').islem), body.sebep || 'ok']);
      } else { st = 404; body = {} }
    } catch (e) { st = 500; body = { error: String(e) } }
    return route.fulfill({ status: st, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  }
}
module.exports = { Mock, nickTemiz };
