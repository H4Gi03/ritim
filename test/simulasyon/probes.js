// Hedefli açık denemeleri: gerçek uygulama + sahte sunucu. Her denemede hem mevcut sunucu kuralları (fixed=false)
// hem önerilen düzeltilmiş kurallar (fixed=true) ölçülür.
const { chromium } = require('playwright'); const crypto = require('crypto'); const fs = require('fs');
const { Mock, nickTemiz } = require('./mock'); const hook = require('./hook');
const U = 'http://localhost:8765/';
const uuid = () => crypto.randomUUID(), sec = () => crypto.randomBytes(24).toString('hex');
const sonuc = [];
const kaydet = (id, ad, onem, mevcut, duzeltilmis, ayrinti) => { sonuc.push({ id, ad, onem, mevcut, duzeltilmis, ayrinti }); console.error(id, ad, '|', mevcut, '|', duzeltilmis) };

async function yeniSayfa(b, m, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: opts.sw ? 'allow' : 'block' });
  await ctx.route(/supabase\.co/, r => m.route(r)); await ctx.route(/fonts\.(googleapis|gstatic)|esm\.sh|openfoodfacts/, r => r.abort());
  if (!opts.sw) await hook.install(ctx);
  const p = await ctx.newPage(); p.setDefaultTimeout(1500); const err = []; p.on('pageerror', e => err.push(e.message));
  if (opts.clock) await p.clock.install({ time: opts.clock });
  await p.goto(U); await p.waitForTimeout(400);
  // KVKK + hızlı onboarding
  await p.check('#kv1').catch(() => {}); await p.check('#kv2').catch(() => {}); await p.check('#kv3').catch(() => {}); await p.click('#kvOk').catch(() => {});
  await p.waitForTimeout(200);
  if (await p.$('#obm.on')) { await p.fill('#obA', '25'); await p.fill('#obH', '178'); await p.fill('#obW', '75'); for (let i = 0; i < 6; i++) { await p.click('[data-obn="1"]').catch(() => {}); await p.waitForTimeout(30) } await p.click('[data-obf="new"]').catch(() => {}) }
  await p.waitForTimeout(300); if (opts.clock) await p.clock.runFor(1000).catch(() => {});
  if (await p.$('#cim.on')) await p.click('#cim [data-cix="0"]').catch(() => {});
  return { ctx, p, err };
}

(async () => {
  const b = await chromium.launch();
  for (const fixed of [false, true]) {
    const m = new Mock({ fixed }), K = fixed ? 'duzeltilmis' : 'mevcut', R = {};
    // P1: yeni kimlikle doğrudan dev puan
    const id1 = uuid(); R.p1 = m.submit_score({ p_id: id1, p_secret: sec(), p_nick: 'Hızlı Ali', p_xp: 1000000, p_week_xp: 2000, p_week: m.today().slice(0, 10) });
    // dürüst 50 kişi
    for (let i = 0; i < 50; i++) m.submit_score({ p_id: uuid(), p_secret: sec(), p_nick: 'Sporcu' + i, p_xp: 200 + i * 7, p_week_xp: 100 + i * 4, p_week: weekStart(m.today()) });
    R.p1sira = m.board('', 't').findIndex(r => r.nick === 'Hızlı Ali') + 1;
    // P2: mevcut kimlik, haftalık puanı 2000 yap
    const id2 = uuid(), s2 = sec(); m.submit_score({ p_id: id2, p_secret: s2, p_nick: 'Haftalık Kral', p_xp: 100, p_week_xp: 50, p_week: weekStart(m.today()) });
    m.offset += 25e3; R.p2 = m.submit_score({ p_id: id2, p_secret: s2, p_nick: 'Haftalık Kral', p_xp: 100, p_week_xp: 2000, p_week: weekStart(m.today()) });
    R.p2sira = m.board(weekStart(m.today()), 'w').findIndex(r => r.nick === 'Haftalık Kral') + 1;
    // P3: sybil 60 kimlik
    let s3 = 0; for (let i = 0; i < 60; i++) if (m.submit_score({ p_id: uuid(), p_secret: sec(), p_nick: 'Bot' + i + 'x', p_xp: 390, p_week_xp: 390, p_week: weekStart(m.today()) }) === 'ok') s3++;
    R.p3 = s3; R.p3top = m.board(weekStart(m.today()), 'w').filter(r => /^Bot/.test(r.nick)).length;
    // P11: yapay zekâ iade döngüsü
    const id11 = uuid(), sc11 = crypto.randomBytes(32).toString('hex');
    m.api({ islem: 'kayit', id: id11, sec: sc11, surum: 'x', saglik: true, yurtdisi: true }); m.api({ islem: 'satin_al', id: id11, sec: sc11, platform: 'google', token: 'gp-ok-' + id11.slice(0, 8) + 'abcdefghijklmnop' });
    const b0 = m.claudeBilled; let red = 0;
    for (let i = 0; i < 200; i++) { m.offset += 3100; const r = m.api({ islem: 'ai', tur: 'foto', id: id11, sec: sc11, b64: 'QUJD', hint: 'REDDET' }); if (r[1].sebep === 'gunluk') { red++; break } }
    R.p11 = m.claudeBilled - b0;
    // P12: abonelik paylaşımı (aynı satın alma 10 farklı hesaba geri yükleme)
    const tok = 'gp-test-paylasilan-abonelik-123456'; let p12 = 0;
    for (let i = 0; i < 10; i++) { const id = uuid(), sc = crypto.randomBytes(32).toString('hex'); m.api({ islem: 'kayit', id, sec: sc, surum: 'x' }); const r = m.api({ islem: 'satin_al', id, sec: sc, platform: 'google', token: tok }); if (r[1].ok) p12++ }
    R.p12 = p12;
    Object.assign(R, { fixed }); sonuc.push({ sunucu: K, R });
  }
  const S0 = sonuc.find(x => x.sunucu === 'mevcut').R, S1 = sonuc.find(x => x.sunucu === 'duzeltilmis').R; sonuc.length = 0;
  kaydet('P1', 'Yeni kimlikle tek istekte 1.000.000 puan', 'kritik', `${S0.p1}, genel sıralamada ${S0.p1sira}. sıra`, `${S1.p1}${S1.p1sira ? ', ' + S1.p1sira + '. sıra' : ', listeye giremedi'}`, 'submit_score ilk kayıtta hiçbir sınır uygulamıyor; anahtar uygulamanın içinde herkese açık.');
  kaydet('P2', 'Haftalık puanı tek istekle 2.000 yapmak', 'kritik', `${S0.p2}, haftalık listede ${S0.p2sira}. sıra`, `${S1.p2}`, 'week_xp için sıçrama kontrolü yok.');
  kaydet('P3', '60 sahte kimlikle haftalık ilk 50\'yi doldurmak', 'yüksek', `${S0.p3}/60 kabul, ilk 50'de ${S0.p3top} bot`, `${S1.p3}/60 kabul, ilk 50'de ${S1.p3top} bot`, 'Kimlik oluşturmak bedava; ilk kayıt tavanı düzeltilse bile botlar listeye girebiliyor (çözüm: hesap/cihaz doğrulaması, Play Integrity ya da günlük yeni kayıt sınırı).');
  kaydet('P11', 'Yapay zekâ "hak iadesi" döngüsü: reddedilen istek tekrar tekrar', 'yüksek', `günlük 2 hak ile Claude'a ${S0.p11} ücretli istek`, `${S1.p11} ücretli istek`, 'Claude cevap veremeyince (ör. reddetme) hak geri veriliyor ama ücret ödenmiş oluyor. 3 sn sınırıyla günde ~28.000 istek mümkün.');
  kaydet('P12', 'Tek aboneliği 10 telefona geri yükleme', 'orta', `${S0.p12}/10 hesap premium aldı (sırayla)`, `${S1.p12}/10`, 'Taşıma sınırı alıcı hesapta sayılıyor; her yeni hesap 0\'dan başladığı için sınır işlemiyor.');

  // takma ad filtresi
  const nicks = ['Аdmin', 'Ri​tim Resmi', 'R i t i m', 'Rıtım Destek', 'Yönetim', 'Canlı Destek', 'Ritim Ekibi', 'Ekip Ritim', '<img src=x onerror=alert(1)>', 'amk', 'a.m.k', 'аmк', 'S1kt1r', 'Moderatör', 'Mod Ritim'];
  const gecen = nicks.filter(n => nickTemiz(n));
  kaydet('P4', 'Takma ad filtresini atlatma', 'orta', `${gecen.length}/${nicks.length} geçti: ${gecen.join(' · ')}`, 'Kiril harf ve sıfır genişlikli boşluk temizlenmeli', 'Filtre Latin dışı harfleri siliyor, bu yüzden Kiril "а" ile "Аdmin", "аmк" gibi adlar geçiyor.');

  // ---- tarayıcıdaki denemeler ----
  const m = new Mock();
  const base = Date.parse('2026-12-09T10:00:00+03:00');
  { // P5 JSON içe aktarma ile 365 günlük sahte geçmiş
    const { ctx, p, err } = await yeniSayfa(b, m, { clock: base });
    const json = await p.evaluate(() => { const days = {}; const t = new Date(__R.TODAY()); for (let i = 1; i <= 365; i++) { const d = new Date(t); d.setDate(d.getDate() - i); const k = d.toISOString().slice(0, 10); const ex = []; for (let e = 0; e < 6; e++) ex.push({ done: [1, 1, 1, 1, 1].map(Boolean), tm: [0, 1, 2, 3, 4].map(j => d.getTime() + (e * 5 + j) * 60000), kg: 60 + i * 0.1 }); days[k] = { meals: [{ name: 'x', kcal: 2300, p: 200, c: 0, f: 0 }], workouts: [{ min: 60 }], su3: true, ci: { m: 3 }, weight: 75, steps: 20000, stepsA: true, prog: { day: 1, ex } } } return JSON.stringify({ days }) });
    const once = await p.evaluate(() => xpCalc().tot);
    await p.evaluate(() => location.hash = '#profil'); await p.fill('#imp', json).catch(() => {}); await p.click('#doImp').catch(() => {});
    const sonra = await p.evaluate(() => { __R.bump(); const x = xpCalc(); return { tot: x.tot, rank: rankOf(x.tot).name } });
    const id = uuid(); const r = m.submit_score({ p_id: id, p_secret: sec(), p_nick: 'Efsane Ben', p_xp: sonra.tot, p_week_xp: 1500, p_week: weekStart(m.today()) });
    const m2 = new Mock({ fixed: true }); const r2 = m2.submit_score({ p_id: id, p_secret: sec(), p_nick: 'Efsane Ben', p_xp: sonra.tot, p_week_xp: 1500, p_week: weekStart(m2.today()) });
    kaydet('P5', 'Yedekten içe aktar ile 365 günlük uydurma geçmiş', 'kritik', `${once} → ${sonra.tot} puan (${sonra.rank}); sıralama: ${r}`, `sıralama: ${r2}`, 'İçe aktarılan günlerin set saatleri, öğünleri uydurulabiliyor; puan hepsinden hesaplanıyor.');
    await ctx.close();
  }
  { // P6 geçmiş güne bugün set işaretleme + P13 hızlı tıklama
    const { ctx, p } = await yeniSayfa(b, m, { clock: base });
    p.setDefaultTimeout(400); await p.evaluate(() => document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')));
    await p.evaluate(() => location.hash = '#antrenman'); await p.waitForTimeout(150);
    let t = base; const x0 = await p.evaluate(() => xpCalc().tot);
    const hizli = await p.$$('#pex [data-set]'); for (const s of hizli) { await s.click().catch(() => {}); t += 300; await p.clock.setSystemTime(t) }
    const x1 = await p.evaluate(() => { __R.bump(); return xpCalc().tot });
    kaydet('P13', 'Setleri saniyeler içinde art arda işaretleme', 'düşük', `${hizli.length} set işaretlendi, setlerden +${x1 - x0 - 50 > 0 ? x1 - x0 - 50 : x1 - x0} puan`, '-', 'Koruma çalışıyor: 40 sn altı aralıklı setler sayılmıyor.');
    let top = 0;
    for (let g = 1; g <= 6; g++) {
      await p.evaluate(() => document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')));
      await p.click('#prev').catch(e => console.error('prev', e.message.slice(0, 80))); await p.waitForTimeout(80);
      const a = await p.evaluate(() => { __R.bump(); return xpCalc().tot });
      const st = await p.$$('#pex [data-set]'); for (const s of st.slice(0, 30)) { await s.click().catch(() => {}); t += 41000; await p.clock.setSystemTime(t) }
      const z = await p.evaluate(() => { __R.bump(); return xpCalc().tot }); top += z - a;
    }
    kaydet('P6', 'Takvimde geçmiş güne gidip bugün set işaretleme', 'yüksek', `6 geçmiş güne toplam +${top} puan (aynı gün içinde)`, 'Set saati o günün tarihine düşmüyorsa puan vermemeli', 'daySets set zamanının o güne ait olup olmadığına bakmıyor.');
    await ctx.close();
  }
  { // P7 tarih ileri alma
    const { ctx, p, err } = await yeniSayfa(b, m, { clock: base });
    await p.clock.setSystemTime(base + 40 * 864e5); await p.reload(); await p.waitForTimeout(300); await p.clock.runFor(800).catch(() => {});
    if (await p.$('#cim.on')) await p.click('#cim [data-cix="0"]').catch(() => {});
    await p.evaluate(() => location.hash = '#antrenman'); let t = base + 40 * 864e5 + 3600e3;
    for (const s of (await p.$$('#pex [data-set]')).slice(0, 20)) { await s.click().catch(() => {}); t += 41000; await p.clock.setSystemTime(t) }
    const ileri = await p.evaluate(() => { __R.bump(); return xpCalc().tot });
    await p.clock.setSystemTime(base + 3600e3); await p.reload(); await p.waitForTimeout(300);
    const geri = await p.evaluate(() => { __R.bump(); return { tot: xpCalc().tot, gun: Object.keys(__R.S.days).sort().pop() } });
    kaydet('P7', 'Telefon saatini 40 gün ileri alıp antrenman girme', 'düşük', `ileride ${ileri} puan, saat düzelince ${geri.tot} (gelecek tarihli kayıt ${geri.gun} duruyor)`, '-', 'Gelecek günler puana sayılmıyor; kayıt o gün gelince sayılır. Çökme yok' + (err.length ? ', ama hata: ' + err[0] : '.'));
    await ctx.close();
  }
  { // P9 bozuk yedek, P10 çok büyük not, P15 negatif kilo, P18 XSS takma ad sıralamada
    const { ctx, p, err } = await yeniSayfa(b, m, { clock: base });
    await p.fill('#weight', '-70'); await p.press('#weight', 'Tab'); await p.waitForTimeout(100);
    const neg = await p.evaluate(() => { __R.bump(); const g = __R.G(); return { w: __R.S.days[__R.TODAY()].weight, kcal: g.kcal, prot: g.prot } });
    kaydet('P15', 'Kilo alanına -70 yazmak', 'orta', `kayıt: ${neg.w} kg, kalori hedefi ${neg.kcal}, protein ${neg.prot} g`, '0 ve altı reddedilmeli', 'Giriş alanında min=20 var ama kod kontrol etmiyor; sonraki hesaplar bu değeri kullanıyor.');
    const e0 = err.length;
    await p.evaluate(() => location.hash = '#profil'); await p.fill('#imp', JSON.stringify({ days: { '2026-12-08': { meals: 'bozuk', workouts: null } } })); await p.click('#doImp');
    await p.waitForTimeout(200); await p.reload(); await p.waitForTimeout(500);
    const calisiyor = await p.evaluate(() => !!document.querySelector('#v-bugun') && typeof xpCalc === 'function' && (() => { try { __R.bump(); xpCalc(); return true } catch (e) { return e.message } })());
    kaydet('P9', 'Bozuk yedek dosyasını içe aktarmak', 'yüksek', `${err.length - e0} JS hatası; yeniden açılınca: ${calisiyor === true ? 'çalışıyor' : 'puan hesabı çöküyor (' + calisiyor + ')'}`, 'Gün alanları türüne göre doğrulanmalı', err.slice(e0, e0 + 2).join(' | '));
    const big = 'x'.repeat(6e6);
    const e1 = err.length; await p.evaluate(() => location.hash = '#bugun'); await p.fill('#note', big).catch(() => {}); await p.press('#note', 'Tab').catch(() => {}); await p.waitForTimeout(300);
    const kayitli = await p.evaluate(() => { try { const v = localStorage.getItem('ritim.v1'); return v ? v.length : 0 } catch (e) { return 'hata' } });
    const ls = await p.evaluate(() => { let n = 0; for (let i = 0; i < localStorage.length; i++)n += localStorage.getItem(localStorage.key(i)).length; return n });
    kaydet('P10', '6 MB\'lık günlük notu yapıştırmak', 'orta', `${err.length - e1} JS hatası; depoda ${Math.round(ls / 1e3)} KB, kullanıcıya uyarı: ${(await p.evaluate(() => document.getElementById('sync').innerText)).slice(0, 80)}`, 'Not uzunluğu sınırlanmalı', err.slice(e1, e1 + 2).join(' | '));
    // XSS takma ad sunucudan gelirse
    m.siralama.set(uuid(), { id: uuid(), nick: '<img src=x onerror="window.__xss=1">', xp: 999, week_xp: 999, week: weekStart(m.today()), sec: 'x', at: 0, created: 0 });
    await p.evaluate(() => { const L = JSON.parse(localStorage.getItem('ritim.lb') || '{}'); L.on = true; localStorage.setItem('ritim.lb', JSON.stringify(L)) });
    await p.evaluate(() => location.hash = '#ilerleme'); await p.waitForTimeout(300); await p.clock.runFor(3000).catch(() => {}); await p.waitForTimeout(500);
    const xss = await p.evaluate(() => window.__xss || 0), lbt = await p.evaluate(() => (document.getElementById('rankP') || {}).innerText || '');
    kaydet('P18', 'Sıralamada HTML içeren takma ad', xss ? 'kritik' : 'bilgi', xss ? 'HTML çalıştı!' : 'çalışmadı, metin olarak gösterildi', '-', 'Sunucu filtresi bu adı engellemiyor (harf dışı karakterleri siliyor) ama uygulama ekrana basmadan önce kaçışlıyor. ' + (/onerror/.test(lbt) ? 'Listede görünüyor.' : ''));
    await ctx.close();
  }
  { // P8 arkadaş kodu sahteciliği
    const { ctx, p } = await yeniSayfa(b, m, { clock: base });
    const kod = await p.evaluate(() => { const b64u = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); const chk = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(36).slice(-4) }; const body = b64u(JSON.stringify({ n: 'Sahte Efsane', x: 999999, w: 99999, ws: '2026-12-07', t: '2026-12-09' })); return 'RTM1.' + body + '.' + chk(body) });
    await p.evaluate(() => location.hash = '#ilerleme'); await p.fill('#rkCode', kod); await p.click('#rkAdd'); await p.waitForTimeout(150);
    const ok = await p.evaluate(() => (__R.S.profile.friends || []).find(f => f.n === 'Sahte Efsane'));
    kaydet('P8', 'Arkadaş kodunu elle üretip 999.999 puan göstermek', 'düşük', ok ? `kabul edildi (${ok.x} puan)` : 'reddedildi', 'İmzalı kod ya da sunucudan doğrulama', 'Kod içindeki kontrol toplamı herkesin hesaplayabileceği basit bir özet; yalnızca o kişinin kendi ekranını etkiler.');
    await ctx.close();
  }
  { // P17 çevrimdışı açılış (service worker açık)
    const ctx = await b.newContext({ serviceWorkers: 'allow' }); await ctx.route(/supabase\.co/, r => m.route(r)); await ctx.route(/fonts\.(googleapis|gstatic)|esm\.sh/, r => r.abort());
    const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
    await p.goto(U); await p.waitForTimeout(2500); await p.reload(); await p.waitForTimeout(1000);
    await ctx.setOffline(true); let ok = false; try { await p.reload({ timeout: 8000 }); ok = await p.evaluate(() => !!document.getElementById('v-bugun')) } catch (e) { ok = false }
    const lib = await p.evaluate(() => typeof EX !== 'undefined' || typeof exOf === 'function').catch(() => false);
    kaydet('P17', 'İnternetsiz açılış (PWA)', ok ? 'bilgi' : 'orta', ok ? 'açıldı' + (lib ? ', hareket kütüphanesi yüklü' : ', ama kutuphane.js yüklenmedi') : 'açılmadı', '-', err.slice(0, 2).join(' | '));
    await ctx.close();
  }
  await b.close();
  fs.writeFileSync('probe-sonuc.json', JSON.stringify(sonuc, null, 1));
})();
function weekStart(k) { const d = new Date(k + 'T12:00:00Z'), w = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - w); return d.toISOString().slice(0, 10) }
