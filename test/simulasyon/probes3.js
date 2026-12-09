// Bozuk yedek, dev not, HTML takma ad, sahte arkadaş kodu, çevrimdışı açılış
const { chromium } = require('playwright'); const fs = require('fs'); const crypto = require('crypto'); const { Mock } = require('./mock'); const hook = require('./hook');
const out = []; const kaydet = (id, ad, onem, mevcut, duzeltilmis, ayrinti) => { out.push({ id, ad, onem, mevcut, duzeltilmis, ayrinti }); console.error(id, ad, '|', mevcut) };
(async () => {
  const b = await chromium.launch(); const m = new Mock();
  const yeni = async () => {
    const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' });
    await ctx.route(/supabase\.co/, r => m.route(r)); await ctx.route(/fonts|esm\.sh/, r => r.abort()); await hook.install(ctx);
    const p = await ctx.newPage(); p.setDefaultTimeout(2000); const err = []; p.on('pageerror', e => err.push(e.message));
    await p.goto('http://localhost:8765/'); await p.waitForTimeout(300);
    await p.check('#kv1'); await p.check('#kv2'); await p.click('#kvOk'); await p.waitForTimeout(200);
    await p.fill('#obA', '25'); await p.fill('#obH', '178'); await p.fill('#obW', '75');
    for (let i = 0; i < 6; i++) await p.evaluate(() => document.querySelector('[data-obn="1"]') && document.querySelector('[data-obn="1"]').click());
    await p.evaluate(() => document.querySelector('[data-obf="new"]').click()); await p.waitForTimeout(600);
    await p.evaluate(() => document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')));
    return { ctx, p, err };
  };
  try { // P9
    const { ctx, p, err } = await yeni(); const e0 = err.length;
    const msg = await p.evaluate(() => { document.getElementById('imp').value = JSON.stringify({ days: { '2026-12-08': { meals: 'bozuk', workouts: null } } }); document.getElementById('doImp').click(); return document.getElementById('dmsg').innerText });
    await p.waitForTimeout(300); await p.reload(); await p.waitForTimeout(800);
    const durum = await p.evaluate(() => { const r = {}; try { __R.bump(); xpCalc(); r.puan = 'çalışıyor' } catch (e) { r.puan = e.message } r.bugun = (document.getElementById('v-bugun') || {}).innerText ? 'açılıyor' : 'boş'; return r });
    kaydet('P9', 'Bozuk yedeği içe aktarmak (öğünler metin, antrenman boş)', err.length > e0 ? 'yüksek' : 'bilgi', `"${msg}"; yeniden açılınca ${err.length - e0} JS hatası; puan hesabı: ${durum.puan}`, 'Gün alanları türüne göre doğrulanmalı', err.slice(e0, e0 + 2).join(' | '));
    await ctx.close();
  } catch (e) { console.error('P9', e.message) }
  try { // P10
    const { ctx, p, err } = await yeni(); const e0 = err.length;
    await p.evaluate(() => location.hash = '#bugun');
    await p.evaluate(() => { const n = document.getElementById('note'); n.value = 'x'.repeat(6e6); n.dispatchEvent(new Event('change', { bubbles: true })); n.dispatchEvent(new Event('input', { bubbles: true })) });
    await p.waitForTimeout(1500);
    const r = await p.evaluate(() => { let n = 0; for (let i = 0; i < localStorage.length; i++)n += (localStorage.getItem(localStorage.key(i)) || '').length; return { ls: n, sync: document.getElementById('sync').innerText, not: ((__R.S.days[__R.TODAY()] || {}).note || '').length } });
    await p.reload(); await p.waitForTimeout(500); const kalici = await p.evaluate(() => ((__R.S.days[__R.TODAY()] || {}).note || '').length);
    kaydet('P10', '6 milyon karakterlik günlük not yapıştırmak', 'orta', `bellekte ${r.not} karakter, depoda ${Math.round(r.ls / 1e3)} KB, yeniden açılınca not ${kalici} karakter; ekrandaki uyarı: "${r.sync.slice(0, 90)}"; ${err.length - e0} JS hatası`, 'Not alanına üst sınır (ör. 2.000 karakter) ve depo dolunca açık uyarı', err.slice(e0, e0 + 2).join(' | '));
    await ctx.close();
  } catch (e) { console.error('P10', e.message) }
  try { // P18
    const { ctx, p } = await yeni();
    m.siralama.set(crypto.randomUUID(), { id: crypto.randomUUID(), nick: '<img src=x onerror="window.__xss=1">', xp: 999, week_xp: 999, week: '2026-12-07', sec: 'x', at: 0, created: 0 });
    await p.evaluate(() => { localStorage.setItem('ritim.lb', JSON.stringify({ on: true, id: crypto.randomUUID(), sec: 'a'.repeat(48) })) }); await p.reload(); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')));
    await p.evaluate(() => location.hash = '#ilerleme'); await p.waitForTimeout(2500);
    const r = await p.evaluate(() => ({ xss: window.__xss || 0, gorunur: /onerror/.test((document.getElementById('rankP') || {}).innerText || '') }));
    kaydet('P18', 'Sıralamada HTML kodu içeren takma ad', r.xss ? 'kritik' : 'düşük', r.xss ? 'HTML ÇALIŞTI' : `çalışmadı${r.gorunur ? ', düz metin olarak listede görünüyor' : ''}`, 'Sunucu filtresi harf dışı karakter içeren adları reddetmeli', 'Uygulama ekrana basarken kaçışlıyor; ama sunucu bu adı kabul ediyor, başka bir istemci (web sitesi, yönetim paneli) dikkatsizse çalışır.');
    await ctx.close();
  } catch (e) { console.error('P18', e.message) }
  try { // P8
    const { ctx, p } = await yeni();
    const kod = await p.evaluate(() => { const b64u = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); const chk = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(36).slice(-4) }; const body = b64u(JSON.stringify({ n: 'Sahte Efsane', x: 999999, w: 99999, ws: '2026-12-07', t: '2026-12-09' })); return 'RTM1.' + body + '.' + chk(body) });
    await p.evaluate(() => location.hash = '#ilerleme'); await p.waitForTimeout(200);
    await p.evaluate(k => { document.getElementById('rkCode').value = k; document.getElementById('rkAdd').click() }, kod); await p.waitForTimeout(200);
    const f = await p.evaluate(() => (__R.S.profile.friends || []).find(f => f.n === 'Sahte Efsane'));
    kaydet('P8', 'Arkadaş kodunu elle üretip 999.999 puan göstermek', 'düşük', f ? `kabul edildi, listede ${f.x} puanla görünüyor` : 'reddedildi', 'Kodu sunucu imzalasın ya da puan sıralama sunucusundan okunsun', 'Kontrol toplamı herkesin hesaplayabileceği basit bir özet. Sadece kodu ekleyenin ekranını etkiler.');
    await ctx.close();
  } catch (e) { console.error('P8', e.message) }
  try { // P17
    const ctx = await b.newContext({ serviceWorkers: 'allow' }); await ctx.route(/fonts|esm\.sh/, r => r.abort()); await ctx.route(/supabase\.co/, r => m.route(r));
    const p = await ctx.newPage(); await p.goto('http://localhost:8765/'); await p.waitForTimeout(3000); await p.reload(); await p.waitForTimeout(1500);
    await ctx.setOffline(true); let ok = 'açılmadı', lib = false;
    try { await p.reload({ timeout: 8000 }); await p.waitForTimeout(800); ok = await p.evaluate(() => document.getElementById('v-bugun') ? 'açıldı' : 'boş sayfa'); lib = await p.evaluate(() => document.querySelectorAll('#libList li, #lib li, .lib li').length || (typeof exOf === 'function')) } catch (e) { ok = 'açılmadı: ' + e.message.slice(0, 60) }
    const vid = await p.evaluate(async () => { try { const r = await fetch('hareket/' + 'x.mp4'); return r.status } catch (e) { return 'yok' } });
    kaydet('P17', 'İnternet yokken uygulamayı açmak (PWA)', /açıldı/.test(ok) ? 'bilgi' : 'orta', `${ok}${lib ? ', hareket listesi yüklü' : ''}`, '-', 'Hareket videoları önbelleğe alınmıyor, internetsiz izlenemez.');
    await ctx.close();
  } catch (e) { console.error('P17', e.message) }
  await b.close(); fs.writeFileSync('probe3-sonuc.json', JSON.stringify(out, null, 1));
})();
