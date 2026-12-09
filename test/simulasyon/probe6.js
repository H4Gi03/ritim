// Geçmiş güne set işaretleme ve tarih ileri alma: arayüz düğmelerine doğrudan tıklayarak
const { chromium } = require('playwright'); const fs = require('fs'); const { Mock } = require('./mock'); const hook = require('./hook');
(async () => {
  const b = await chromium.launch(); const m = new Mock(); const out = {};
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' });
  await ctx.route(/supabase\.co/, r => m.route(r)); await ctx.route(/fonts|esm\.sh/, r => r.abort()); await hook.install(ctx);
  const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
  const base = Date.parse('2026-12-09T10:00:00+03:00'); await p.clock.install({ time: base });
  await p.goto('http://localhost:8765/'); await p.waitForTimeout(300);
  await p.check('#kv1'); await p.check('#kv2'); await p.click('#kvOk'); await p.waitForTimeout(200);
  await p.fill('#obA', '25'); await p.fill('#obH', '178'); await p.fill('#obW', '75');
  for (let i = 0; i < 6; i++) await p.evaluate(() => document.querySelector('[data-obn="1"]') && document.querySelector('[data-obn="1"]').click());
  await p.evaluate(() => document.querySelector('[data-obf="new"]').click());
  const kapat = () => p.evaluate(() => document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')));
  await kapat(); await p.evaluate(() => location.hash = '#antrenman');
  let t = base; const xp = () => p.evaluate(() => { __R.bump(); return xpCalc().tot });
  const isaretle = async (n) => { let c = 0; for (let i = 0; i < n; i++) { const ok = await p.evaluate(i => { const s = document.querySelectorAll('#pex [data-set]')[i]; if (!s) return false; s.click(); return true }, i); if (!ok) break; c++; t += 41000; await p.clock.setSystemTime(t); await kapat() } return c };
  // geçmiş 5 gün
  const x0 = await xp(); const gunler = [];
  for (let g = 1; g <= 5; g++) {
    await p.evaluate(() => document.getElementById('prev').click()); await p.waitForTimeout(50);
    const a = await xp(); const n = await isaretle(30); const z = await xp(); gunler.push({ gun: await p.evaluate(() => __R.sel), set: n, puan: z - a });
  }
  out.gecmis = { toplam: (await xp()) - x0, gunler };
  // hızlı tıklama: bugün, 30 set 0,5 sn arayla
  await p.evaluate(() => { for (let i = 0; i < 5; i++) document.getElementById('next').click() });
  const h0 = await xp(); let c = 0; for (let i = 0; i < 30; i++) { const ok = await p.evaluate(i => { const s = document.querySelectorAll('#pex [data-set]')[i]; if (!s) return false; s.click(); return true }, i); if (ok) c++; t += 500; await p.clock.setSystemTime(t); await kapat() }
  out.hizli = { set: c, puan: (await xp()) - h0, sayilan: await p.evaluate(() => { const d = __R.S.days[__R.TODAY()]; return d && d.prog ? d.prog.ex.reduce((s, e) => s + (e && e.done ? e.done.filter(Boolean).length : 0), 0) : 0 }) };
  // tarih ileri: 40 gün sonrası, set gir, sonra geri dön
  t = base + 40 * 864e5; await p.clock.setSystemTime(t); await p.reload(); await p.waitForTimeout(200); await kapat(); await p.evaluate(() => location.hash = '#antrenman');
  const f0 = await xp(); const fn = await isaretle(20); const f1 = await xp(); const fk = await p.evaluate(() => __R.TODAY());
  t = base + 3600e3; await p.clock.setSystemTime(t); await p.reload(); await p.waitForTimeout(200); await kapat();
  const f2 = await xp(); const gelecek = await p.evaluate(() => Object.keys(__R.S.days).filter(k => k > __R.TODAY()));
  out.ileri = { set: fn, ileriPuan: f1 - f0, gun: fk, geriDonunce: f2 - f0, gelecekKayit: gelecek, hata: err.slice(0, 3) };
  console.log(JSON.stringify(out, null, 1)); fs.writeFileSync('probe6-sonuc.json', JSON.stringify(out)); await b.close();
})();
