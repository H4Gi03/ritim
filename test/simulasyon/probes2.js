// Ek denemeler: içe aktarma hilesi, premium kilidini aşma (localStorage, kendi API anahtarı), ücretsiz sürümde besin listesi
const { chromium } = require('playwright'); const crypto = require('crypto'); const fs = require('fs');
const { Mock } = require('./mock'); const hook = require('./hook');
const U = 'http://localhost:8765/'; const out = [];
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==', 'base64');
const kaydet = (id, ad, onem, mevcut, duzeltilmis, ayrinti) => { out.push({ id, ad, onem, mevcut, duzeltilmis, ayrinti }); console.error(id, ad, '|', mevcut) };
(async () => {
  const b = await chromium.launch(); const m = new Mock();
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' });
  let anth = 0; await ctx.route(/anthropic\.com/, r => { anth++; return r.fulfill({ status: 401, contentType: 'application/json', body: '{"type":"error","error":{"type":"authentication_error","message":"x"}}' }) });
  await ctx.route(/supabase\.co/, r => m.route(r)); await ctx.route(/fonts\.(googleapis|gstatic)|esm\.sh|openfoodfacts/, r => r.abort()); await hook.install(ctx);
  const p = await ctx.newPage(); p.setDefaultTimeout(1500);
  await p.goto(U); await p.waitForTimeout(400);
  await p.check('#kv1'); await p.check('#kv2'); await p.check('#kv3'); await p.click('#kvOk'); await p.waitForTimeout(300);
  if (await p.$('#obm.on')) { await p.fill('#obA', '25'); await p.fill('#obH', '178'); await p.fill('#obW', '75'); for (let i = 0; i < 6; i++) { await p.click('[data-obn="1"]').catch(() => {}); await p.waitForTimeout(30) } await p.click('[data-obf="new"]').catch(() => {}) }
  await p.waitForTimeout(1200); if (await p.$('#cim.on')) await p.click('#cim [data-cix="0"]').catch(() => {});
  // P5 içe aktarma
  const once = await p.evaluate(() => { __R.bump(); return xpCalc().tot });
  const msg = await p.evaluate(() => { const days = {}; const t = new Date(); const EX = ['Bench press', 'Barbell squat', 'Lat pulldown', 'Ayakta askeri press', 'Barbell curl', 'Triceps pushdown'];
    for (let i = 1; i <= 365; i++) { const d = new Date(t); d.setDate(d.getDate() - i); const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); const ex = EX.map((n, e) => ({ done: [true, true, true, true, true], tm: [0, 1, 2, 3, 4].map(j => d.getTime() + (e * 5 + j) * 60000), kg: 60 + (365 - i) * 0.2 })); days[k] = { meals: [{ name: 'x', kcal: 2300, p: 220, c: 0, f: 0 }], su3: true, ci: { m: 3, e: 3, s: 0 }, weight: 75, steps: 20000, stepsA: true, prog: { day: 1, names: EX, reps: EX.map(() => [10, 10, 10, 10, 10]), ex } } }
    document.getElementById('imp').value = JSON.stringify({ days }); document.getElementById('doImp').click(); return document.getElementById('dmsg').innerText });
  const sonra = await p.evaluate(() => { __R.bump(); const x = xpCalc(); return { tot: x.tot, rank: rankOf(x.tot).name } });
  const r0 = m.submit_score({ p_id: crypto.randomUUID(), p_secret: crypto.randomBytes(24).toString('hex'), p_nick: 'Efsane Ben', p_xp: sonra.tot, p_week_xp: 1500, p_week: '2026-12-07' });
  const r1 = new Mock({ fixed: true }).submit_score({ p_id: crypto.randomUUID(), p_secret: crypto.randomBytes(24).toString('hex'), p_nick: 'Efsane Ben', p_xp: sonra.tot, p_week_xp: 1500, p_week: '2026-12-07' });
  kaydet('P5', 'Yedekten içe aktar ile 365 günlük uydurma geçmiş', 'kritik', `${once} → ${sonra.tot} puan, rank ${sonra.rank}; sıralamaya ilk gönderim: ${r0}`, `ilk gönderim: ${r1}`, msg + ' İçe aktarılan günlerin set saatleri ve öğünleri uydurulabiliyor; puan hepsinden hesaplanıyor.');
  // P19 localStorage premium taklidi
  await p.evaluate(() => { localStorage.setItem('ritim.prem', JSON.stringify({ aktif: true, bitis: '2030-01-01T00:00:00Z' })) }); await p.reload(); await p.waitForTimeout(600);
  if (await p.$('#cim.on')) await p.click('#cim [data-cix="0"]').catch(() => {});
  const ui = await p.evaluate(() => __R.premAktif());
  await p.evaluate(() => location.hash = '#ogunler'); const c0 = m.claudeCalls, l0 = m.log.length;
  await p.setInputFiles('#ph', { name: 'y.jpg', mimeType: 'image/jpeg', buffer: JPG }); await p.waitForTimeout(1500);
  const srv = m.log.slice(l0).map(x => x[0] + '=' + x[1]).join(', '), pst = await p.evaluate(() => document.getElementById('pstat').innerText);
  kaydet('P19', 'Telefondaki kayda "premium: evet" yazmak', m.claudeCalls > c0 ? 'kritik' : 'düşük', `arayüz premium sanıyor: ${ui ? 'evet' : 'hayır'}; fotoğraf: ${m.claudeCalls > c0 ? 'ÇALIŞTI' : 'sunucu reddetti'} (${srv}); ekranda: "${pst.slice(0, 80)}"`, '-', 'Sunucu her istekte aboneliği kendisi kontrol ettiği için yapay zekâ açılmıyor. Ama reklamsızlık ve besin listesi gibi telefonda çalışan kilitler bu kayda bakarsa aşılır: bu kilitler de sunucudan gelen imzalı duruma bağlanmalı.');
  await p.evaluate(() => localStorage.setItem('ritim.prem', '{}'));
  // P20 kendi API anahtarı
  await p.evaluate(() => localStorage.setItem('ritim.key', 'sk-ant-api03-sahte-anahtar-1234567890')); await p.reload(); await p.waitForTimeout(600);
  if (await p.$('#cim.on')) await p.click('#cim [data-cix="0"]').catch(() => {});
  await p.evaluate(() => location.hash = '#ogunler'); anth = 0; await p.setInputFiles('#ph', { name: 'y.jpg', mimeType: 'image/jpeg', buffer: JPG }); await p.waitForTimeout(1500);
  kaydet('P20', 'Ücretsiz kullanıcının "Gelişmiş > kendi API anahtarı" ile fotoğraf özelliğini açması', anth ? 'orta' : 'bilgi', anth ? `premium olmadan Anthropic'e ${anth} istek gitti` : 'istek gitmedi', 'Ücretsiz sürümde bu seçenek gizlenmeli ya da premium şartı eklenmeli', 'Yeni kurala göre fotoğraf premium özelliği; bu yol kuralı deliyor (maliyet kullanıcıda olsa da).');
  await p.evaluate(() => localStorage.setItem('ritim.key', '')); await p.reload(); await p.waitForTimeout(500);
  // P21 besin listesi ücretsizde
  await p.evaluate(() => location.hash = '#ogunler'); await p.waitForTimeout(200);
  const liste = await p.evaluate(() => { const t = document.querySelector('#budP table.bud'); return { tablo: !!t, satir: t ? t.querySelectorAll('tr').length : 0, kopya: !!document.getElementById('budCopy'), prem: __R.premAktif() } });
  kaydet('P21', 'Ücretsiz kullanıcı besin/alışveriş listesi oluşturabiliyor mu?', liste.tablo ? 'orta' : 'bilgi', liste.tablo ? `evet: ${liste.satir} satırlık liste ve "Listeyi kopyala" açık` : 'hayır', 'Premium kilidi eklenmeli', 'Senin kuralına göre liste premium; uygulamada henüz kilit yok.');
  // P22 reklam altyapısı var mı
  const reklam = await p.evaluate(() => /admob|reklam|interstitial/i.test(document.documentElement.innerHTML));
  kaydet('P22', 'Ücretsiz sürümde antrenmanda 3 reklam', 'bilgi', reklam ? 'kodda reklam izi var' : 'uygulamada reklam altyapısı yok; simülasyonda modellendi', 'AdMob + premiumda kapatma', 'Reklamlar uygulamaya eklenince internet kapatılarak atlanabilir: bu modelde hilecilerin %70\'i böyle yaptı.');
  await b.close(); fs.writeFileSync('probe2-sonuc.json', JSON.stringify(out, null, 1));
})();
