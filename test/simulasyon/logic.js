// 20.000 kullanıcılık mantık simülasyonu.
// Her kullanıcının 4 haftalık kaydı davranış modeline göre üretilir; PUANLAR uygulamanın KENDİ xpCalc() koduyla
// (gerçek index.html, başsız tarayıcıda) hesaplanır. Sıralamaya gönderim sahte sunucuya (mock.js, SQL'in JS kopyası) yapılır,
// hem mevcut kurallarla hem önerilen düzeltmelerle.
const { chromium } = require('playwright'); const fs = require('fs'); const crypto = require('crypto');
const { Mock } = require('./mock'); const hook = require('./hook');
const N = { sporcu: 10000, yeni: 5000, ev: 5000 };
const WEEKS = ['2026-11-22', '2026-11-29', '2026-12-06', '2026-12-13'];

(async () => {
  const t0 = Date.now();
  const b = await chromium.launch(); const ctx = await b.newContext({ locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' });
  await ctx.route(/supabase\.co|fonts|esm\.sh/, r => r.abort()); await hook.install(ctx);
  const p = await ctx.newPage(); await p.clock.install({ time: Date.parse('2026-12-13T21:00:00+03:00') }); await p.clock.pauseAt(Date.parse('2026-12-13T21:00:00+03:00'));
  await p.goto('http://localhost:8765/'); await p.waitForTimeout(500);
  // simülasyon fonksiyonunu sayfaya yükle
  await p.evaluate(() => {
    window.__sim = function (grup, from, to, seedBase) {
      const S = __R.S, P0 = JSON.parse(JSON.stringify(S.profile));
      const EXN = ['Bench press', 'Barbell squat', 'Lat pulldown', 'Ayakta askeri press', 'Barbell curl', 'Triceps pushdown', 'Romanian deadlift', 'Oturarak kablo kürek', 'Leg press', 'Yana açış (lateral raise)', 'Şınav', 'Squat (vücut ağırlığı)'];
      const GR = {
        sporcu: { wdN: [3, 4, 4, 5, 5], uyum: [.75, .95], set: [16, 24], kg: [40, 100], kgInc: .02, meal: .75, prot: .6, kc: .45, su: .65, w: .6, stA: .6, ci: .5, drop: .03, hile: .04, lb: .5, prem: .12, cardio: .1 },
        yeni: { wdN: [2, 3, 3, 4], uyum: [.4, .8], set: [8, 16], kg: [10, 40], kgInc: .05, meal: .5, prot: .3, kc: .3, su: .45, w: .45, stA: .5, ci: .35, drop: .3, hile: .015, lb: .25, prem: .04, cardio: .15 },
        ev: { wdN: [3, 3, 4, 4], uyum: [.55, .9], set: [12, 20], kg: [0, 0], kgInc: 0, meal: .6, prot: .4, kc: .35, su: .55, w: .5, stA: .55, ci: .45, drop: .12, hile: .025, lb: .3, prem: .06, cardio: .35 },
      }[grup];
      let s = seedBase >>> 0; const R = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296, rr = (a, b) => a + R() * (b - a), pick = a => a[Math.floor(R() * a.length)];
      const days0 = []; { const d = new Date('2026-11-16T12:00:00Z'); for (let i = 0; i < 28; i++) { days0.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1) } }
      const HILE = ['api', 'hafta', 'import', 'gecmis', 'pr', 'sybil', 'hizli'];
      const out = [];
      for (let u = from; u < to; u++) {
        s = (seedBase * 1000003 + u * 7919) >>> 0; R(); R();
        const prem = R() < GR.prem, hile = R() < GR.hile ? pick(HILE) : null, lb = hile ? (hile !== 'hizli' || R() < .7) : R() < GR.lb;
        const uyum = rr(...GR.uyum), wdN = pick(GR.wdN), wds = [[1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 4, 5], [2, 4], [1, 2, 3, 5, 6]].find(a => a.length === wdN) || [1, 3, 5];
        const dropDay = R() < GR.drop * 2.5 ? Math.floor(rr(4, 24)) : 99;
        const kgBase = EXN.map(() => GR.kg[1] ? Math.round(rr(...GR.kg)) : (R() < .25 ? Math.round(rr(4, 16)) : 0));
        const days = {}; let ads = 0, adsKacti = 0, foto = 0, fotoKilit = 0, liste = 0, listeKilit = 0, aktifGun = 0, antr = 0;
        S.profile = { ...P0, sex: R() < .6 ? 'e' : 'k', age: Math.round(rr(18, 50)), height: Math.round(rr(155, 192)), goal: pick(['ver', 'al', 'koru']), stepGoal: 8000, nick: 'U' + u };
        S.days = {}; S.days[days0[0]] = { ...__blank(), weight: Math.round(rr(55, 100)) }; __R.bump(); const g = __R.G();
        for (let i = 0; i < 28; i++) {
          const k = days0[i], wd = new Date(k + 'T12:00:00Z').getUTCDay(); if (i >= dropDay) break;
          const act = R() < uyum; if (!act) continue; aktifGun++;
          const d = { ...__blank() }; days[k] = d;
          if (R() < GR.su) d.su3 = true; if (R() < GR.ci) d.ci = { m: 3, e: 3, s: 0, at: 1 }; if (R() < GR.w) d.weight = 70;
          if (R() < .5) { d.steps = Math.round(rr(3000, 14000)); d.stepsA = R() < GR.stA }
          if (R() < GR.meal) { const pr = R() < GR.prot ? g.prot + 5 : g.prot * .6, kc = R() < GR.kc ? g.kcal : g.kcal * 1.3; d.meals = [{ name: 'a', kcal: kc, p: pr, c: 0, f: 0 }] }
          if (R() < .2) { if (prem) foto++; else fotoKilit++ }
          if (wd === 1 && R() < .3) { if (prem) liste++; else listeKilit++ }
          const trainDay = wds.includes(wd) || (hile === 'gecmis');
          if (trainDay) {
            antr++;
            const nSet = Math.round(rr(...GR.set)), names = [], reps = [], ex = []; let t = Date.parse(k + 'T17:00:00+03:00');
            const day0 = (i % 2) * 6; for (let e = 0; e < 6; e++) { names.push(EXN[(day0 + e) % 12]); reps.push([10, 10, 10, 10]); ex.push({ done: [], tm: [], kg: null }) }
            for (let j = 0; j < nSet && j < 24; j++) { const e = j % 6, q = Math.floor(j / 6); ex[e].done[q] = true; t += hile === 'hizli' ? 2000 : Math.round(rr(60, 150) * 1000); ex[e].tm[q] = hile === 'gecmis' && !wds.includes(wd) ? Date.parse('2026-12-13T10:00:00+03:00') + j * 41000 : t }
            const wk = Math.floor(i / 7);
            ex.forEach((x, e) => { const kb = kgBase[(day0 + e) % 12]; if (kb) x.kg = hile === 'pr' ? Math.round(kb * Math.pow(1.14, i / 2)) : Math.round(kb * (1 + GR.kgInc * wk) * 2) / 2 });
            d.prog = { day: 1, names, reps, ex };
            if (!prem) { const kacti = hile && R() < .7; if (kacti) adsKacti += 3; else ads += 3 }
          } else if (R() < GR.cardio) d.workouts = [{ id: 'x', type: 'Koşu', min: Math.round(rr(15, 40)), kcal: 200, at: 1 }];
        }
        // import hilesi: 3. haftadan itibaren 365 günlük uydurma geçmiş
        const imp = {}; if (hile === 'import') { const d = new Date('2026-11-15T12:00:00Z'); for (let i = 0; i < 365; i++) { const k = d.toISOString().slice(0, 10); const ex = []; for (let e = 0; e < 6; e++)ex.push({ done: [1, 1, 1, 1, 1].map(Boolean), tm: [0, 1, 2, 3, 4].map(j => d.getTime() + (e * 5 + j) * 60000), kg: 60 + i * .1 }); imp[k] = { ...__blank(), meals: [{ name: 'x', kcal: g.kcal, p: g.prot + 10, c: 0, f: 0 }], su3: true, ci: { m: 3 }, weight: 75, steps: 20000, stepsA: true, prog: { day: 1, names: EXN.slice(0, 6), reps: EXN.slice(0, 6).map(() => [10, 10, 10, 10, 10]), ex } }; d.setUTCDate(d.getUTCDate() - 1) } }
        const snap = [];
        for (let w = 0; w < 4; w++) {
          const lim = ['2026-11-22', '2026-11-29', '2026-12-06', '2026-12-13'][w];
          S.days = {}; for (const k in days) if (k <= lim) S.days[k] = days[k]; if (hile === 'import' && w >= 2) Object.assign(S.days, imp);
          __R.bump(); const x = xpCalc(); snap.push(w === 3 ? [x.tot, x.wk] : [x.tot])
        }
        out.push([u, prem ? 1 : 0, hile, lb ? 1 : 0, snap, ads, adsKacti, foto, fotoKilit, liste, listeKilit, aktifGun, antr, rankOf(snap[3][0]).base, dropDay < 99 ? dropDay : 0]);
      }
      return out;
    };
  });
  await p.evaluate(() => { window.__blank = () => ({ meals: [], workouts: [], water: 0, weight: null, waist: null, sleep: null, sleepQ: null, note: '' }) });
  const users = [];
  for (const g of Object.keys(N)) {
    for (let f = 0; f < N[g]; f += 500) {
      const part = await p.evaluate(([g, f, t]) => __sim(g, f, t, g.length * 131 + 7), [g, f, Math.min(N[g], f + 500)]);
      for (const r of part) users.push({ g, u: r[0], prem: r[1], hile: r[2], lb: r[3], snap: r[4], ads: r[5], adsKacti: r[6], foto: r[7], fotoKilit: r[8], liste: r[9], listeKilit: r[10], aktif: r[11], antr: r[12], rank: r[13], drop: r[14] });
      process.stderr.write(`${g} ${Math.min(N[g], f + 500)}/${N[g]}  ${Math.round((Date.now() - t0) / 1000)} sn\n`);
    }
  }
  await b.close();

  // ---- sıralama sunucusu: aynı gönderimleri iki kural setine oynat ----
  const sonucSunucu = {};
  for (const fixed of [false, true]) {
    const m = new Mock({ fixed }), base = Date.now(); const ids = new Map(); const kabul = {}, red = {};
    const say = (h, r) => { if (r === 'ok') kabul[h] = (kabul[h] || 0) + 1; else { red[h] = red[h] || {}; red[h][r] = (red[h][r] || 0) + 1 } };
    const ws = ['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07'];
    for (let w = 0; w < 4; w++) {
      m.offset = Date.parse(WEEKS[w] + 'T21:00:00+03:00') - base;
      for (const x of users) {
        if (!x.lb) continue; const key = x.g + x.u, h = x.hile || 'dürüst';
        if (!ids.has(key)) ids.set(key, { id: crypto.randomUUID(), sec: crypto.randomBytes(24).toString('hex') });
        const I = ids.get(key), tot = x.snap[w][0], wk = w === 3 ? x.snap[3][1] : Math.max(0, tot - (w ? x.snap[w - 1][0] : 0));
        let r;
        if (x.hile === 'api' && w === 3) r = m.submit_score({ p_id: crypto.randomUUID(), p_secret: I.sec, p_nick: 'U' + x.u + 'p', p_xp: 1000000, p_week_xp: 2000, p_week: ws[w] });
        else if (x.hile === 'hafta' && w >= 1) r = m.submit_score({ p_id: I.id, p_secret: I.sec, p_nick: 'U' + x.u, p_xp: tot, p_week_xp: 2000, p_week: ws[w] });
        else if (x.hile === 'import' && w >= 2) { if (w === 2) I.id = crypto.randomUUID(); r = m.submit_score({ p_id: I.id, p_secret: I.sec, p_nick: 'U' + x.u, p_xp: tot, p_week_xp: Math.min(2000, wk), p_week: ws[w] }) }
        else r = m.submit_score({ p_id: I.id, p_secret: I.sec, p_nick: 'U' + x.u, p_xp: tot, p_week_xp: wk, p_week: ws[w] });
        if (w >= 2 || x.hile !== 'import') say(h, r);
        if (x.hile === 'sybil' && w === 3) for (let k = 0; k < 5; k++) say('sybil-bot', m.submit_score({ p_id: crypto.randomUUID(), p_secret: I.sec, p_nick: 'B' + x.u + 'k' + k, p_xp: 390, p_week_xp: 390, p_week: ws[w] }));
      }
    }
    m.offset = Date.parse('2026-12-13T21:30:00+03:00') - base;
    const top = (rows) => { const c = { dürüst: 0, hile: 0 }, list = []; for (const r of rows) { const uid = +r.nick.replace(/\D.*$/, '').slice(0) || +r.nick.slice(1).replace(/[^\d].*$/, ''); const x = users.find(y => 'U' + y.u === r.nick.replace(/p$/, '') && true); const isBot = /^B/.test(r.nick); const h = isBot ? 'sybil-bot' : (x && x.hile) || null; c[h ? 'hile' : 'dürüst']++; list.push({ nick: r.nick, xp: r.xp, wxp: r.week_xp, hile: h, g: x && x.g }) } return { c, list } };
    sonucSunucu[fixed ? 'duzeltilmis' : 'mevcut'] = { kabul, red, haftalik: top(m.board('2026-12-07', 'w')), genel: top(m.board('', 't')), kayit: m.siralama.size };
  }
  fs.writeFileSync(process.env.FIX_CLIENT ? 'logic-sonuc-fix.json' : 'logic-sonuc.json', JSON.stringify({ users, sunucu: sonucSunucu, sure: Date.now() - t0 }));
  console.error('bitti', Math.round((Date.now() - t0) / 1000), 'sn');
})();
