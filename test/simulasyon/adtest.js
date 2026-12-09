const { chromium } = require('playwright'); const { Mock } = require('./mock'); const hook = require('./hook');
(async () => { const b = await chromium.launch(); const m = new Mock();
 for (const prem of [false, true]) {
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, serviceWorkers: 'block' }); await ctx.route(/supabase\.co/, r => m.route(r)); await ctx.route(/fonts|esm\.sh/, r => r.abort()); await hook.install(ctx);
  const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message)); await p.goto('http://localhost:8765/'); await p.waitForTimeout(300);
  await p.check('#kv1'); await p.check('#kv2'); await p.check('#kv3'); await p.click('#kvOk'); await p.waitForTimeout(300);
  await p.fill('#obA', '25'); await p.fill('#obH', '178'); await p.fill('#obW', '75');
  for (let i = 0; i < 6; i++) await p.evaluate(() => document.querySelector('[data-obn="1"]') && document.querySelector('[data-obn="1"]').click());
  await p.evaluate(() => document.querySelector('[data-obf="new"]').click()); await p.waitForTimeout(800);
  if (prem) { const r = await p.evaluate(async () => { const k = __R.kimlik(); await __R.api('satin_al', { platform: 'google', paket: 'io.github.h4gi03.ritim.test', token: 'gp-ok-' + k.id.slice(0, 8) + 'xxxxxxxxxxxxxxxxxxxx' }); await __R.premYenile(true); return __R.premAktif() }); console.log('prem', r) }
  await p.evaluate(() => { document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')); location.hash = '#antrenman' });
  let ads = 0; const n = await p.evaluate(() => document.querySelectorAll('#pex [data-set]').length);
  for (let i = 0; i < n; i++) { await p.evaluate(i => document.querySelectorAll('#pex [data-set]')[i].click(), i); await p.waitForTimeout(800); if (await p.$('#adm.on')) { ads++; if (ads === 1) await p.screenshot({ path: 'ad.png' }); await p.evaluate(() => document.getElementById('adm').classList.remove('on')) } await p.evaluate(() => document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on'))) }
  console.log(prem ? 'premium' : 'ücretsiz', 'set', n, 'reklam', ads, err); await ctx.close() }
 await b.close() })();
