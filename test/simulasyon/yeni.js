// 9 Ara fiyat/öneri sürümü testi: ilk ay reklamsız, 3 reklam, antrenman sonu ekranı, seri kurtarma,
// seviye atlama, deneme fotoğrafı, teklif yazısı, haftalık bildirim metni.
const { chromium } = require('playwright'); const { Mock } = require('./mock'); const hook = require('./hook');
const U = 'http://localhost:8765/';
const ok = (ad, v, x) => console.log((v ? 'GEÇTİ ' : 'KALDI ') + ad + (x !== undefined ? ' → ' + JSON.stringify(x) : ''));
async function yeni(b, m, gun) {
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, serviceWorkers: 'block' });
  await ctx.route(/supabase\.co/, r => m.route(r)); await ctx.route(/fonts|esm\.sh/, r => r.abort()); await hook.install(ctx);
  const p = await ctx.newPage(); p.err = []; p.on('pageerror', e => p.err.push(e.message));
  await p.clock.install({ time: new Date(gun + 'T10:00:00+03:00') });
  await p.goto(U); await p.waitForTimeout(300);
  await p.check('#kv1'); await p.check('#kv2'); await p.check('#kv3'); await p.click('#kvOk'); await p.waitForTimeout(300);
  await p.fill('#obA', '25'); await p.fill('#obH', '178'); await p.fill('#obW', '75');
  for (let i = 0; i < 6; i++) await p.evaluate(() => document.querySelector('[data-obn="1"]') && document.querySelector('[data-obn="1"]').click());
  await p.evaluate(() => document.querySelector('[data-obf="new"]').click()); await p.waitForTimeout(800);
  await p.evaluate(() => { document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')); location.hash = '#antrenman' });
  return { ctx, p };
}
async function setler(p) {
  let ads = 0; const n = await p.evaluate(() => document.querySelectorAll('#pex [data-set]').length);
  for (let i = 0; i < n; i++) { await p.evaluate(i => document.querySelectorAll('#pex [data-set]')[i].click(), i); await p.clock.runFor(900);
    if (await p.evaluate(() => document.getElementById('adm').classList.contains('on'))) { ads++; await p.evaluate(() => document.getElementById('adm').classList.remove('on')) }
    await p.evaluate(() => document.querySelectorAll('.sheet.on:not(#adm)').forEach(x => x.classList.remove('on'))) }
  return { n, ads };
}
(async () => {
  const b = await chromium.launch(); const m = new Mock({ fixed: true });
  // Pazartesi 2026-12-14: yeni kullanıcı (ilk ay) → 0 reklam
  let { ctx, p } = await yeni(b, m, '2026-12-14');
  let r = await setler(p); ok('ilk ay reklamsız', r.ads === 0, r);
  await p.evaluate(() => { __R.S.profile.bas = '2026-11-01'; __R.bump() });
  await p.evaluate(() => { const d = __R.S.days[__R.TODAY()]; d.prog.ex.forEach(x => x && (x.done = [])); d.rk = []; __R.bump(); render() });
  r = await setler(p); ok('31. gün: 3 reklam', r.ads === 3, r);
  await p.evaluate(() => document.getElementById('psave').click()); await p.waitForTimeout(200);
  const bit = await p.evaluate(() => document.getElementById('adm').classList.contains('on') && document.getElementById('adBox').innerText);
  ok('antrenman sonu ekranı', !!bit && /Eline sağlık/.test(bit), (bit || '').replace(/\s+/g, ' ').slice(0, 160));
  await p.screenshot({ path: '/tmp/bitis.png' });
  ok('haftalık bildirim metni', true, await p.evaluate(() => haftaOzet()));
  ok('teklif yazısı', true, await p.evaluate(() => [teklifYazi({ plan: 'aylik', fazlar: [{ fiyat: '₺0', mikro: 0, donem: 'P3D', tekrar: 1, para: 'TRY' }, { fiyat: '₺59,00', mikro: 59e6, donem: 'P1M', tekrar: 1, para: 'TRY' }, { fiyat: '₺99,00', mikro: 99e6, donem: 'P1M', tekrar: 0, para: 'TRY' }] }),
    teklifYazi({ plan: 'yillik', fazlar: [{ fiyat: '₺0', mikro: 0, donem: 'P3D', tekrar: 1, para: 'TRY' }, { fiyat: '₺948,00', mikro: 948e6, donem: 'P1Y', tekrar: 0, para: 'TRY' }] })].map(s => s.replace(/<[^>]+>/g, ' '))));
  await p.evaluate(() => { location.hash = '#profil' }); await p.waitForTimeout(200);
  ok('premium kartı', true, (await p.evaluate(() => document.getElementById('premP').innerText)).replace(/\s+/g, ' ').slice(0, 400));
  // deneme fotoğrafı
  await p.evaluate(() => { location.hash = '#beslenme' }); await p.waitForTimeout(200);
  const jpg = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
  const foto = async () => { await p.setInputFiles('#ph', { name: 'y.jpg', mimeType: 'image/jpeg', buffer: jpg }); await p.clock.runFor(3000); await p.waitForTimeout(300);
    return p.evaluate(() => ({ hash: location.hash, stat: (document.getElementById('pstat') || {}).textContent, deneme: JSON.parse(localStorage.getItem('ritim.prem') || '{}').denemeFoto })) };
  const f1 = await foto(); ok('1. fotoğraf ücretsiz', /^#beslenme/.test(f1.hash) && f1.deneme === true, f1);
  await p.evaluate(() => { location.hash = '#beslenme' }); await p.clock.runFor(4000);
  const f2 = await foto(); ok('2. fotoğraf premium ister', /profil/.test(f2.hash), f2);
  ok('JS hatası yok', p.err.length === 0, p.err); await ctx.close();

  // Salı 2026-12-15: dün (Pzt) antrenman günüydü, yapılmadı → seri kurtarma bandı
  ({ ctx, p } = await yeni(b, m, '2026-12-15'));
  const wd = await p.evaluate(() => __R.TRAIN_WD);
  await p.evaluate(() => { __R.bump(); render() });
  const kb = await p.evaluate(() => !!document.querySelector('#tban [data-dl="kurtar"]'));
  ok('seri kurtarma bandı (dün planlı: ' + (wd[1] != null) + ')', kb === (wd[1] != null), wd);
  if (kb) { await p.evaluate(() => document.querySelector('#tban [data-dl="kurtar"]').click()); await p.waitForTimeout(200);
    ok('kurtarma sayıldı', await p.evaluate(() => __R.S.days[__R.TODAY()].workouts.some(w => w.type === 'Ev antrenmanı') && !document.querySelector('#tban [data-dl="kurtar"]'))) }
  // seviye atlama: 5 hafta, haftada 2 antrenman
  await p.evaluate(() => { const S = __R.S; S.profile.ob.lvl = 1; S.profile.lvlAt = null; let t = new Date(__R.TODAY() + 'T12:00:00');
    for (let w = 1; w <= 5; w++) for (const off of [0, 1]) { const d = new Date(t); d.setDate(d.getDate() - 7 * w - off + 0); const k = d.toISOString().slice(0, 10);
      S.days[k] = { meals: [], workouts: [{ id: 'x' + k, type: 'Ağırlık', min: 50, kcal: 300 }], ...(S.days[k] || {}), workouts: [{ id: 'x' + k, type: 'Ağırlık', min: 50, kcal: 300 }] } }
    __R.bump(); render() });
  const lb = await p.evaluate(() => !!document.querySelector('#tban [data-dl="lvl"]'));
  ok('seviye bandı', lb);
  if (lb) { const pid0 = await p.evaluate(() => __R.S.profile.plan.id); await p.clock.runFor(10); await p.evaluate(() => document.querySelector('#tban [data-dl="lvl"]').click()); await p.waitForTimeout(200);
    ok('seviye yükseldi', await p.evaluate(p0 => __R.S.profile.ob.lvl === 2 && __R.S.profile.plan.id !== p0 && !document.querySelector('#tban [data-dl="lvl"]'), pid0)) }
  // ilk rank artık 250 puan
  ok('ilk rank 250', await p.evaluate(() => rankOf(260).base === 'Demir'));
  ok('JS hatası yok', p.err.length === 0, p.err); await ctx.close();
  console.log('deneme foto (sunucu):', m.denemeFoto || 0, 'Claude çağrısı:', m.claudeCalls);
  await b.close();
})();
