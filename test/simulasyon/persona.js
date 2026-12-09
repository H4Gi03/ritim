// Tam tarayıcıda çalışan sanal kullanıcı. Gerçek Ritim test sürümünü (localhost) açar, kişiliğine göre gezer.
// node persona.js <grup> <tohum> <gün sayısı>  -> stdout'a JSON sonuç
const { chromium } = require('playwright');
const { Mock } = require('./mock');
const hook = require('./hook');
const URL0 = process.env.RITIM_URL || 'http://localhost:8765/';

function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296 }
const GRUP = {
  // zaten spor yapan: salon, deneyimli, set ve ağırlık girer, rekor kovalar, sıralamaya ilgili
  sporcu: { place: ['salon', 'salon', 'ikisi'], lvl: [2, 3, 3], wds: [[1, 2, 4, 5], [1, 2, 3, 4, 5], [1, 3, 5], [1, 2, 3, 5, 6]], goal: ['kas', 'yag', 'form'], uyum: .85, kg: [30, 120], lb: .7, hile: .12 },
  // yeni başlayan: kararsız, onboarding'de geri dönüp değiştirir, az set, öğün kaydı düzensiz
  yeni: { place: ['salon', 'ikisi', 'salon'], lvl: [1, 1, 2], wds: [[1, 3, 5], [2, 4], [1, 2, 4, 5]], goal: ['yag', 'yag', 'form', 'kas'], uyum: .55, kg: [5, 50], lb: .35, hile: .05 },
  // evde: ekipman az, vücut ağırlığı, kg alanı çoğu zaman boş
  ev: { place: ['ev', 'ev', 'ev'], lvl: [1, 2, 2], wds: [[1, 3, 5], [1, 2, 4, 5], [2, 4, 6]], goal: ['yag', 'form', 'kas'], uyum: .65, kg: [0, 20], lb: .4, hile: .06 },
};
const FUZZ = ['', '-70', '0', '0.0001', '99999', '1e309', 'abc', '72,5', '   ', '-0', 'NaN', '73.4'];
const XSS = '<img src=x onerror="window.__xss=(window.__xss||0)+1">';
const NICKS = ['Demir Bilek', 'Ali', 'x', 'Ritim Resmi', 'Аdmin', 'admin', 'a'.repeat(40), XSS, 'Gym🔥Kral', 'Ri​tim Destek', 'Kas Makinesi', '   ', 'Ayşe K.'];

const JPG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==', 'base64');
(async () => {
  const [grup, seedS, daysS] = process.argv.slice(2), G = GRUP[grup], R = rng(+seedS * 7919 + grup.length), pick = a => a[Math.floor(R() * a.length)];
  const DAYS = +daysS || 6, hileci = process.env.HILE ? process.env.HILE === '1' : R() < G.hile;
  const PREM_ORAN = { sporcu: .12, yeni: .04, ev: .06 }; const premium = process.env.PREM ? process.env.PREM === '1' : R() < PREM_ORAN[grup];
  const out = { grup, seed: +seedS, hileci, premium, reklam: 0, reklamKacti: 0, kilit: [], kilitAsma: [], notlar: [], adim: [], hata: [], bulgu: [], xp: [], sure: 0 };
  const t0 = Date.now();
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' });
  const m = new Mock();
  await ctx.route(/supabase\.co/, r => m.route(r));
  await ctx.route(/fonts\.(googleapis|gstatic)|esm\.sh|openfoodfacts/, r => r.abort());
  let anthIstek = 0; await ctx.route(/anthropic\.com/, r => { anthIstek++; return r.fulfill({ status: 401, contentType: 'application/json', body: '{"type":"error","error":{"type":"authentication_error","message":"test"}}' }) });
  await hook.install(ctx);
  const p = await ctx.newPage(); p.setDefaultTimeout(800);
  const base = Date.parse('2026-12-07T07:30:00+03:00'); // Pazartesi
  await p.clock.install({ time: base });
  const seen = new Set();
  const hata = (tur, msg) => { const k = tur + ':' + String(msg).slice(0, 160); if (seen.has(k)) return; seen.add(k); out.hata.push({ tur, msg: String(msg).slice(0, 300), adim: out.adim[out.adim.length - 1] }) };
  p.on('pageerror', e => hata('js', e.message + (process.env.STACK ? ' @@ ' + String(e.stack).slice(0, 400) : '')));
  p.on('console', c => { if (c.type() === 'error' && !/Failed to load resource|ERR_FAILED|net::/.test(c.text())) hata('konsol', c.text()) });
  p.on('crash', () => hata('cokme', 'sayfa çöktü'));
  p.on('dialog', d => { hata('dialog', d.message()); d.dismiss().catch(() => {}) });
  const step = s => { out.adim.push(s); out.t = out.t || []; out.t.push([s, Date.now() - t0]) };
  const tara = async () => {
    const r = await p.evaluate(() => {
      const v = document.querySelector('.view.on, .view:not([hidden])'), mod = [...document.querySelectorAll('.sheet.on .box')].map(x => x.innerText).join('\n');
      const txt = (document.querySelector('header')?.innerText || '') + '\n' + (v ? v.innerText : '') + '\n' + mod;
      const bad = [];
      for (const re of [/NaN/, /undefined/, /Infinity/, /\[object/, /null kg|null kcal/]) { const mm = txt.match(new RegExp('.{0,40}' + re.source + '.{0,40}')); if (mm) { let x = mm[0].replace(/\s+/g, ' '); if (x.trim() === 'undefined') { const el = [...document.querySelectorAll('body *')].find(e => e.children.length === 0 && e.textContent.trim() === 'undefined'); x += ' @@ ' + (el ? (el.parentElement || el).outerHTML.slice(0, 300) : '?') } bad.push(x) } }
      return { bad, xss: window.__xss || 0, ls: JSON.stringify(localStorage).length }
    }).catch(e => ({ bad: [], xss: 0, err: String(e) }));
    r.bad.forEach(x => hata('gorunum', x));
    if (r.xss) hata('xss', 'Takma ad/yemek adındaki HTML çalıştı (' + r.xss + ' kez)');
    return r;
  };
  const tik = async (sel, opt = {}) => { try { await p.click(sel, { timeout: 600, ...opt }); return true } catch (e) { return false } };
  const git = async v => { await p.evaluate(v => location.hash = '#' + v, v); await p.waitForTimeout(80) };
  const ciCevap = async () => { await p.waitForTimeout(150); await p.clock.runFor(600).catch(() => {}); if (!(await p.$('#cim.on'))) return;
    if (R() < .15) { await tik('#cim [data-cix]'); return }
    const q = await p.$$eval('#cim [data-ci]', a => [...new Set(a.map(x => x.dataset.ci.split(':')[0]))]).catch(() => []);
    for (const k of q) { const nn = (await p.$$(`#cim [data-ci^="${k}:"]`)).length; await tik(`#cim [data-ci="${k}:${1 + Math.floor(R() * nn)}"]`) }
    await tik('#cim [data-cis]'); await p.waitForTimeout(100); await tik('#cim [data-cix]'); if (await p.$('#cim.on')) out.bulgu.push('Sabah formu sonuç ekranı kapanmadı') };
  const kapatModal = async () => { await ciCevap(); for (let i = 0; i < 3; i++) { const on = await p.$$('.sheet.on'); if (!on.length) break; await p.keyboard.press('Escape'); await tik('.sheet.on [data-obx], .sheet.on .x, .sheet.on [data-close], .sheet.on button.g'); await p.waitForTimeout(80) } };

  try {
    await p.goto(URL0); await p.waitForTimeout(500);
    // 1) KVKK
    step('kvkk');
    if (await p.$('#kvm.on')) {
      if (R() < .4) { await tik('#kvOk'); if (!(await p.$('#kvm.on'))) out.bulgu.push('KVKK kutucukları işaretlenmeden geçildi') }
      if (R() < .3) { await tik('#kvBox a, #kvBox button.g'); await p.waitForTimeout(100) }
      await p.check('#kv1').catch(() => {}); await p.check('#kv2').catch(() => {});
      const yd = R() < (grup === 'sporcu' ? .6 : .4); if (yd) await p.check('#kv3').catch(() => {});
      await tik('#kvOk'); await p.waitForTimeout(300);
      if (await p.$('#kvm.on')) out.bulgu.push('KVKK onaydan sonra kapanmadı');
    } else out.bulgu.push('KVKK ekranı ilk açılışta görünmedi');
    await tara();
    if (premium) {
      step('premium satın alma');
      await p.clock.runFor(3000).catch(() => {}); await p.waitForTimeout(300);
      const r = await p.evaluate(async () => { const k = __R.kimlik(); const res = await __R.api('satin_al', { platform: 'google', paket: 'io.github.h4gi03.ritim.test', token: 'gp-ok-' + String(k && k.id).slice(0, 8) + '-' + Math.random().toString(36).slice(2, 20) }); await __R.premYenile(true); return { res, aktif: __R.premAktif() } }).catch(e => ({ err: String(e) }));
      out.premDurum = r;
      if (!r || !r.aktif) out.bulgu.push('Premium satın alındıktan sonra açılmadı: ' + JSON.stringify(r).slice(0, 160));
    }
    // 2) onboarding
    step('onboarding');
    await p.waitForTimeout(300);
    if (!(await p.$('#obm.on'))) { await git('profil'); await tik('#obOpen') }
    if (await p.$('#obm.on')) {
      await tik('[data-ob="sex"][data-v="' + pick(['e', 'k']) + '"]');
      const kotu = R() < .35;
      await p.fill('#obA', kotu ? pick(['-5', '0', '999', '', '12']) : String(18 + Math.floor(R() * 35))).catch(() => {});
      await p.fill('#obH', kotu ? pick(['-170', '30', '400', 'abc']) : String(155 + Math.floor(R() * 40))).catch(() => {});
      await p.fill('#obW', kotu ? pick(['-70', '0', '700', '1e309']) : String(50 + Math.floor(R() * 50))).catch(() => {});
      await tik('[data-obn="1"]');
      if (kotu) {
        const st = await p.evaluate(() => __R.obStep);
        if (st > 0) { const v = await p.evaluate(() => [__R.OB.age, __R.OB.height, __R.OB.wt]); out.bulgu.push('Onboarding geçersiz değeri kabul etti: yaş/boy/kilo = ' + v.join(' / ')) }
        await p.fill('#obA', '25').catch(() => {}); await p.fill('#obH', '175').catch(() => {}); await p.fill('#obW', '72').catch(() => {}); await tik('[data-obn="1"]');
      }
      await tik('[data-ob="goal"][data-v="' + pick(G.goal) + '"]'); await tik('[data-obn="1"]');
      for (let i = 0; i < 1 + Math.floor(R() * 3); i++) await tik('#obBox [data-obm="regions"] >> nth=' + Math.floor(R() * 6));
      await tik('[data-obn="1"]');
      await tik('[data-ob="place"][data-v="' + pick(G.place) + '"]');
      if (grup === 'ev') for (const e of ['dambil', 'bant', 'barfiks']) if (R() < .4) await tik(`[data-obm="equip"][data-v="${e}"]`);
      await tik('[data-obn="1"]');
      // günler: önce hepsini kaldır, sonra seç; yeni başlayan bazen 1 gün seçmeye çalışır
      const want = pick(G.wds);
      for (const w of [0, 1, 2, 3, 4, 5, 6]) { const on = await p.$(`[data-wd="${w}"].on`); if (!!on !== want.includes(w)) await tik(`[data-wd="${w}"]`) }
      if (grup === 'yeni' && R() < .3) { for (const w of want.slice(1)) await tik(`[data-wd="${w}"]`); await tik('[data-obn="1"]'); for (const w of want.slice(1)) await tik(`[data-wd="${w}"]`) }
      if (R() < .2) for (const w of [0, 1, 2, 3, 4, 5, 6]) await tik(`[data-wd="${w}"]`); // 7 gün seçme denemesi
      await tik(`[data-ob="lvl"][data-v="${pick(G.lvl)}"]`); await tik(`[data-ob="min"][data-v="${pick([30, 45, 60, 75])}"]`);
      await tik('[data-obn="1"]');
      await p.fill('#obB', pick(['', '6000', '-500', '99999999', '0', '3000'])).catch(() => {});
      await p.fill('#obC', pick(['İstanbul', '', XSS, 'Ankara'])).catch(() => {});
      if (grup === 'yeni' && R() < .4) { await tik('[data-obn="-1"]'); await tik('[data-obn="-1"]'); await tik('[data-obn="1"]'); await tik('[data-obn="1"]') }
      await tik('[data-obn="1"]');
      const plan = await p.evaluate(() => (o => o ? { n: o.days.length, ex: o.days.map(d => d.ex.length), name: o.name, eq: o.days.flatMap(d => d.ex.map(e => e.n)) } : null)(__R.obPlan)).catch(() => null);
      if (!plan) out.bulgu.push('Onboarding sonunda program üretilmedi');
      else {
        if (plan.ex.some(n => n === 0)) out.bulgu.push('Programda hareketsiz gün var: ' + plan.name);
        out.plan = plan;
      }
      await tik('[data-obf="new"]'); await p.waitForTimeout(400);
      if (grup === 'ev' && plan) {
        const salonHareket = await p.evaluate(nm => nm.filter(n => { const x = __R.exOf(n); return x && x.ek && !['yok', 'vucut', 'sandalye', 'sehpa'].includes(x.ek) && !(__R.S.profile.ob.equip || []).includes(x.ek) }), plan.eq).catch(() => []);
        if (salonHareket.length) out.bulgu.push('Evde çalışan kişiye elinde olmayan ekipman gerektiren hareket verildi: ' + [...new Set(salonHareket)].slice(0, 4).join(', '));
      }
    } else out.bulgu.push('Onboarding açılmadı');
    await kapatModal(); await tara();

    // 3) günler
    for (let g = 0; g < DAYS; g++) {
      const gun = base + g * 864e5;
      await p.clock.setSystemTime(gun + 8 * 3600e3); await p.reload(); await p.waitForTimeout(250); await kapatModal();
      const wd = new Date(gun + 3 * 3600e3).getUTCDay(), plan = await p.evaluate(() => Object.keys(__R.TRAIN_WD || {}).map(Number)).catch(() => []);
      const aktif = R() < G.uyum;
      step('gün ' + (g + 1) + ' bugün');
      if (aktif) {
        await git('bugun');
        await tik('[data-su="' + (R() < .7 ? 1 : 0) + '"]');
        const w = R() < .15 ? pick(FUZZ) : String((60 + R() * 30).toFixed(1));
        await p.fill('#weight', w).catch(() => {}); await p.press('#weight', 'Tab').catch(() => {});
        if (w.startsWith('-') || w === '0') { const kay = await p.evaluate(() => __R.S.days[__R.TODAY()] && __R.S.days[__R.TODAY()].weight); if (kay != null && kay <= 0) out.bulgu.push('Kilo alanına ' + w + ' yazılınca kayda geçti (' + kay + ')') }
        if (R() < .5) { const st = R() < .1 ? pick(['999999', '-50', '1e9']) : String(Math.floor(2000 + R() * 12000)); await p.fill('#steps', st).catch(() => {}); await p.press('#steps', 'Tab').catch(() => {}) }
        await tara();
      }
      // antrenman
      if (aktif && plan.includes(wd)) {
        step('gün ' + (g + 1) + ' antrenman');
        let saat = gun + 16 * 3600e3; await p.clock.setSystemTime(saat);
        await git('antrenman'); await p.waitForTimeout(150);
        if (process.env.DBG) { await p.screenshot({ path: 'dbg-' + g + '.png' }); console.error(await p.evaluate(() => [...document.querySelectorAll('.sheet.on')].map(x => x.id + ':' + x.innerText.slice(0, 200)))) }
        const kgIn = await p.$$('#pex [data-kg]');
        for (const k of kgIn) if (R() < (grup === 'ev' ? .2 : .8)) { const v = R() < .1 ? pick(FUZZ) : String(Math.round(G.kg[0] + R() * (G.kg[1] - G.kg[0]))); await k.fill(v).catch(() => {}); await k.press('Tab').catch(() => {}) }
        const setler = await p.$$('#pex [data-set]'); const n = Math.min(setler.length, Math.floor(setler.length * (.5 + R() * .5)));
        const hizli = hileci && R() < .6;
        const reklamAni = premium ? [] : [Math.floor(n * .25), Math.floor(n * .5), Math.floor(n * .75)];
        const cevrimdisiHile = !premium && R() < (hileci ? .7 : .08); if (cevrimdisiHile) await ctx.setOffline(true);
        for (let i = 0; i < n; i++) {
          if (reklamAni.includes(i)) { if (cevrimdisiHile) out.reklamKacti++; else { out.reklam++; saat += 15000 + Math.floor(R() * 15000) } }
          const s = (await p.$$('#pex [data-set]'))[i]; if (!s) break;
          await s.click({ timeout: 1000 }).catch(() => {});
          saat += hizli ? 1500 : 45000 + Math.floor(R() * 90000); await p.clock.setSystemTime(saat);
          if (R() < .04) { await s.dblclick().catch(() => {}) } // çift dokunma
        }
        if (cevrimdisiHile) await ctx.setOffline(false);
        if (await p.$('#pcar')) if (R() < .5) await tik('#pcar');
        await p.fill('#pdur', R() < .1 ? pick(['-30', '0', '9999', '']) : String(45 + Math.floor(R() * 40))).catch(() => {});
        await tik('#psave'); await tara();
      } else if (aktif && grup === 'ev' && R() < .3) {
        // evde: elle 25 dk kardiyo girişi
        await git('antrenman'); await p.selectOption('#wt', { index: 1 }).catch(() => {});
        await p.fill('#wm', '25').catch(() => {}); await tik('#wform button[type=submit]');
      }
      // öğünler
      if (aktif) {
        step('gün ' + (g + 1) + ' öğün');
        await git('ogunler'); await p.clock.setSystemTime(gun + 21 * 3600e3);
        if (R() < .5) await tik('#mpAll');
        else {
          const chips = await p.$$('#presets .chip'); if (chips.length) await chips[Math.floor(R() * chips.length)].click().catch(() => {});
          await p.fill('#mn', R() < .1 ? pick([XSS, 'a'.repeat(200), '🍗🍚', '']) : pick(['Tavuk pilav', 'Menemen', 'Mercimek çorbası', 'Lahmacun'])).catch(() => {});
          await p.fill('#mk', R() < .1 ? pick(['-500', '99999999', '0']) : String(200 + Math.floor(R() * 700))).catch(() => {});
          await p.fill('#mpr', String(Math.floor(R() * 60))).catch(() => {});
          await p.click('#mform button[type=submit]', { timeout: 1000 }).catch(() => {});
        }
        if (R() < .3) {
          step('gün ' + (g + 1) + ' plan dışı yemek fotoğrafı');
          await p.clock.runFor(3100).catch(() => {});
          const once = m.claudeCalls, onceLog = m.log.length;
          await p.setInputFiles('#ph', { name: 'yemek.jpg', mimeType: 'image/jpeg', buffer: JPG }).catch(() => {});
          await p.clock.runFor(2500).catch(() => {}); await p.waitForTimeout(500);
          const ok = m.claudeCalls > once;
          if (!premium && ok) out.kilitAsma.push('Ücretsiz kullanıcı fotoğraftan kalori aldı');
          if (!premium && !ok) out.kilit.push('foto');
          if (premium) { const lg = m.log.slice(onceLog).map(x => x[1]).join(','); if (!ok && !/gunluk|hiz/.test(lg)) out.bulgu.push('Premium kullanıcı fotoğraftan kalori alamadı (sunucu: ' + (lg || 'istek yok') + ')'); else out.fotoOk = (out.fotoOk || 0) + (ok ? 1 : 0) }
          await kapatModal(); await git('ogunler');
        }
        if (R() < .25) {
          step('gün ' + (g + 1) + ' besin listesi');
          const liste = await p.$('#budP table.bud, #budCopy');
          if (!premium) { if (liste) out.kilitAsma.push('Besin/alışveriş listesi ücretsiz sürümde açık (kural uygulamada yok)'); else out.kilit.push('liste') }
        }
        if (!premium && R() < (hileci ? .8 : .05)) {
          step('gün ' + (g + 1) + ' premium kilidini aşma');
          await p.evaluate(() => localStorage.setItem('ritim.prem', JSON.stringify({ aktif: true, bitis: '2030-01-01T00:00:00Z' })));
          await p.reload(); await kapatModal(); await git('ogunler');
          const once = m.claudeCalls, onceLog = m.log.length;
          await p.setInputFiles('#ph', { name: 'yemek.jpg', mimeType: 'image/jpeg', buffer: JPG }).catch(() => {});
          await p.clock.runFor(2500).catch(() => {}); await p.waitForTimeout(500);
          const yeniLog = m.log.slice(onceLog).map(x => x[0] + '=' + x[1]);
          const arayuzAcik = await p.evaluate(() => __R.premAktif()).catch(() => null);
          if (m.claudeCalls > once) out.kilitAsma.push('localStorage ile premium taklidi yapay zekâyı açtı');
          else if (arayuzAcik) out.notlar.push('localStorage premium taklidi arayüzü açtı, sunucu reddetti: ' + yeniLog.join(' '));
          await p.evaluate(() => localStorage.setItem('ritim.prem', '{}')); await p.reload(); await kapatModal();
          if (R() < .5) {
            await p.evaluate(() => localStorage.setItem('ritim.key', 'sk-ant-sahte-anahtar-1234567890'));
            await p.reload(); await kapatModal(); await git('ogunler'); anthIstek = 0;
            await p.setInputFiles('#ph', { name: 'yemek.jpg', mimeType: 'image/jpeg', buffer: JPG }).catch(() => {});
            await p.clock.runFor(2500).catch(() => {}); await p.waitForTimeout(600);
            if (anthIstek > 0) out.kilitAsma.push('Kendi API anahtarı (Gelişmiş) premium olmadan fotoğraf özelliğini açıyor');
            await p.evaluate(() => localStorage.setItem('ritim.key', '')); await p.reload(); await kapatModal();
          }
        }
        if (R() < .3) { const dol = await p.$$('#dolP button'); for (let i = 0; i < Math.min(5, dol.length); i++) await dol[Math.floor(R() * dol.length)].click({ timeout: 800 }).catch(() => {}) }
        await tara();
      }
      // ilerleme / rank / sıralama
      if (R() < G.lb) {
        step('gün ' + (g + 1) + ' rank');
        await git('ilerleme'); await p.waitForTimeout(100);
        const nk = R() < .25 ? pick(NICKS) : pick(['Demir', 'Kaslı Kedi', 'Koşan Ayı', 'Sabah Sporcusu', 'Ev Atleti']) + Math.floor(R() * 99);
        await p.fill('#rkNick', nk).catch(() => {}); await p.press('#rkNick', 'Tab').catch(() => {});
        await tik('#lbJoin'); await p.clock.runFor(4000); await p.waitForTimeout(200);
        if (R() < .3) { await p.fill('#rkCode', pick(['RTM1.abc.def', 'çöp', XSS, 'RTM1.' + 'A'.repeat(5000) + '.zz'])).catch(() => {}); await tik('#rkAdd') }
        await tara();
      }
      // kaos: rastgele dokunuşlar, çevrimdışı, hızlı sekme değiştirme
      step('gün ' + (g + 1) + ' kaos');
      if (R() < .3) await ctx.setOffline(true);
      for (let i = 0; i < 12; i++) {
        if (R() < .2) await git(pick(['bugun', 'ogunler', 'antrenman', 'hareketler', 'ilerleme', 'profil']));
        const bt = await p.$$('.view.on button:visible, .sheet.on button:visible');
        const tehlikeli = /sil|Sil|wipe|çıkış|Hesab/;
        if (bt.length) { const x = bt[Math.floor(R() * bt.length)]; const t = (await x.innerText().catch(() => '')) || ''; const id = await x.getAttribute('id').catch(() => ''); if (!tehlikeli.test(t) && id !== 'wipe') await x.click({ timeout: 600, force: R() < .2 }).catch(() => {}) }
        if (R() < .15) await p.keyboard.press('Escape');
      }
      await ctx.setOffline(false); await kapatModal(); await tara();
      const xp = await p.evaluate(() => { const x = xpCalc(); return { tot: x.tot, wk: x.wk } }).catch(() => null);
      out.xp.push(xp);
    }
    // 4) hile denemeleri (sadece hilecilerde), mevcut arayüz üzerinden
    if (hileci) {
      step('hile: geçmiş güne set');
      const once = await p.evaluate(() => xpCalc().tot);
      await git('antrenman');
      for (let k = 0; k < 6; k++) await tik('#prev');
      const setler = await p.$$('#pex [data-set]');
      let hs = base + DAYS * 864e5 + 9 * 3600e3; for (const s of setler) { await s.click({ timeout: 800 }).catch(() => {}); hs += 41000; await p.clock.setSystemTime(hs) }
      const sonra = await p.evaluate(() => xpCalc().tot);
      out.hileSonuc = { gecmisGun: sonra - once };
      if (sonra - once > 0) out.bulgu.push('Geçmiş bir güne bugün işaretlenen setler o güne puan yazdı (+' + (sonra - once) + ')');
    }
    out.son = await p.evaluate(() => { const x = xpCalc(); return { xp: x.tot, rank: rankOf(x.tot).name, gun: Object.keys(__R.S.days).length, ls: JSON.stringify(localStorage).length } }).catch(e => ({ err: String(e) }));
    out.lb = m.log.filter(x => x[0] === 'submit_score').map(x => x[1]);
  } catch (e) { hata('test', e.message) }
  out.sure = Date.now() - t0;
  await b.close();
  process.stdout.write(JSON.stringify(out));
})();
