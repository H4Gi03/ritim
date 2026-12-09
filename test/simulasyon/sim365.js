// 3 aylık (90 gün) simülasyon: aynı 20.000 kişi, eski sürüm ile 9 Ara sürümü yan yana.
// Bu bir DAVRANIŞ MODELİDİR: bırakma ve satın alma oranları varsayımdır (aşağıda VARSAYIM), ölçüm değildir.
// Uygulama kurallarından gelenler: rank eşiği (400 → 250), reklam kuralı (antrenmanda 3; yeni sürümde ilk 30 gün yok),
// fiyatlar (49/449 → 99, ilk ay 59, yıllık 948), deneme (yıllıkta 7 gün → her planda 3 gün), ilk fotoğraf ücretsiz.
// node sim90.js -> sim90-sonuc.json
const fs = require('fs');
const N = { sporcu: 10000, yeni: 5000, ev: 5000 }, GUN = +process.env.GUN || 360, AY = GUN / 30, YERINE = process.env.YERINE === '1';
// 4 haftalık simülasyondan: aktif gün başına ortalama puan (xpOrt / aktifOrt)
const XPG = { sporcu: 2401 / 22.9, yeni: 681 / 10.4, ev: 1254 / 17.0 };
const VARSAYIM = {
  // bırakma tehlikesi: a*e^(-t/14) + c (eski sürümün 4 haftalık sonucuna oturtuldu: kalan %93 / %27 / %70)
  tehlike: { sporcu: [0.004, 0.001], yeni: [0.10, 0.004], ev: [0.02, 0.004] },
  aktifGun: { sporcu: .82, yeni: .55, ev: .65 }, antrGun: { sporcu: .70, yeni: .65, ev: .75 }, planUyum: { sporcu: .85, yeni: .55, ev: .65 },
  reklamEtkisi: 1.12,        // reklam gören ücretsiz kullanıcının bırakma tehlikesi %12 fazla
  rankYok: 1.25,             // ilk rankı göremeyen (hâlâ Çaylak) %25 fazla
  durgunluk: 1.15,           // 4. haftadan sonra seviyesi değişmeyen yeni/evde %15 fazla
  seriKirilma: 1.30,         // planlı antrenmanı kaçırdığı gün; kurtarma kullanılırsa 1.10
  kurtarmaKullanim: .5, seviyeKabul: .6,
  etkilesim: .92,            // antrenman sonu ekranı + sayılı haftalık bildirim (yeni sürüm)
  premiumTehlike: .6,
  satin: { sporcu: .0056, yeni: .0038, ev: .0035 },   // eski sürümde aktif ücretsiz gün başına satın alma (4 haftada %12/%4/%6)
  yeniDenemeCarpan: 1.5 * .85,  // 3 gün ücretsiz + ilk foto ücretsiz denemeyi artırır, 99 TL fiyat biraz azaltır
  denemeOdeme: { eski: .60, yeni: .55 }, yillikPay: { eski: .2, yeni: .3 },
  yenileme: { eski: [.82, .82, .82], yeni: [.70, .85, .85] }, // aylık abonelikte 1., 2., 3. yenileme
  fotoAy: 4, fotoTL: .33, reklamTL: .04, reklamAntr: 2.6, ucretsizFotoKullanan: .35, sabit: 5350,
};
const V = VARSAYIM;
const FIYAT = { eski: { ay: [49, 49, 49], yil: 449, deneme: { aylik: 0, yillik: 7 } }, yeni: { ay: [59, 99, 99], yil: 948, deneme: { aylik: 3, yillik: 3 } } };

function run(surum) {
  let s = 20261209; const R = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const yeni = surum === 'yeni', esik = yeni ? 250 : 400;
  const users = [];
  const yeniKisi = (g, bas) => { const z = Math.sqrt(-2 * Math.log(R() || 1e-9)) * Math.cos(2 * Math.PI * R());
    return { g, bas, xp: 0, xpR: XPG[g] * Math.exp(.4 * z - .08), rank: false, out: -1, neden: '', prem: null, lvl: false, kacirdi: false, foto0: false } };
  for (const g in N) for (let i = 0; i < N[g]; i++) users.push(yeniKisi(g, 0));
  let gelen = [], gelenSay = 0;
  const gunluk = [], ay = Array.from({ length: AY }, (_, i) => i).map(() => ({ satis: 0, satisN: 0, yayil: 0, reklam: 0, foto: 0, deneme0: 0, kdv: 0, play: 0 }));
  const say = { deneme: 0, denemeOdedi: 0, yillik: 0, aylik: 0, iptal: 0, kurtarma: 0, seviye: 0, ucretsizFoto: 0, bitenSatis: 0 };
  for (let t = 0; t < GUN; t++) {
    const m = Math.floor(t / 30); let akt = { sporcu: 0, yeni: 0, ev: 0 }, prem = 0, kalan = { sporcu: 0, yeni: 0, ev: 0 };
    for (const u of users) {
      if (u.out >= 0) continue; const a0 = t - u.bas; kalan[u.g]++;
      const P = u.prem;
      // abonelik akışı
      if (P) {
        if (P.durum === 'deneme' && t >= P.bas + P.deneme) {
          if (R() < V.denemeOdeme[surum]) { P.durum = 'aktif'; P.donem = 0; P.son = t; odeme(P, u, t); say.denemeOdedi++ } else { u.prem = null; say.iptal++ }
        } else if (P.durum === 'aktif' && P.plan === 'yillik' && t - P.son >= 365) { P.son = t; odeme(P, u, t) } else if (P.durum === 'aktif' && P.plan === 'aylik' && t - P.son >= 30) {
          if (R() < V.yenileme[surum][Math.min(2, P.donem)]) { P.donem++; P.son = t; odeme(P, u, t) } else { u.prem = null; say.iptal++ }
        }
      }
      const premOn = !!u.prem;
      if (premOn) prem++;
      const aktif = R() < V.aktifGun[u.g];
      // bırakma tehlikesi
      const [a, c] = V.tehlike[u.g]; const taban = a * Math.exp(-a0 / 14) + c; const k = [];
      const reklamVar = !premOn && (!yeni || a0 >= 30);
      if (reklamVar) k.push(['Antrenman arasındaki reklamlar', V.reklamEtkisi]);
      if (!u.rank && u.g !== 'sporcu') k.push(['İlerleme görmedi (hâlâ Çaylak)', V.rankYok]);
      if (a0 >= 28 && u.g !== 'sporcu' && !u.lvl) k.push(['Program aynı kaldı, sıkıldı', V.durgunluk]);
      if (u.kacirdi) k.push(['Antrenman kaçırınca seri bozuldu', u.kurtardi ? 1.10 : V.seriKirilma]);
      if (yeni) k.push(['', V.etkilesim]);
      if (premOn) k.push(['', V.premiumTehlike]);
      let h = taban; for (const [, f] of k) h *= f;
      if (R() < h) {
        u.out = t;
        // neden: tabanla çarpanların katkısına göre örnekle (modelin kendi varsayımı)
        const parca = [[a0 < 21 ? 'Alışkanlık oluşmadı (ilk 3 hafta)' : 'Zaman yok, ilgi azaldı', taban]];
        for (const [n, f] of k) if (n && f > 1) parca.push([n, taban * (f - 1)]);
        let r = R() * parca.reduce((x, p) => x + p[1], 0); u.neden = parca[parca.length - 1][0];
        for (const [n, w] of parca) { if ((r -= w) <= 0) { u.neden = n; break } }
        if (u.prem && u.prem.plan === 'aylik') { u.prem = null; say.iptal++ } // bırakan aylık aboneliği yenilemez
        if (YERINE) { gelen.push(yeniKisi(u.g, t + 1)); gelenSay++ }
        continue;
      }
      if (!aktif) continue;
      akt[u.g]++;
      u.xp += u.xpR; if (u.xp >= esik) u.rank = true;
      const antr = R() < V.antrGun[u.g];
      // planlı günü kaçırma (ertesi gün tehlikeyi artırır)
      u.kacirdi = R() > V.planUyum[u.g]; u.kurtardi = yeni && u.kacirdi && R() < V.kurtarmaKullanim; if (u.kurtardi) say.kurtarma++;
      if (yeni && !u.lvl && a0 >= 28 && u.g !== 'sporcu' && a0 % 7 === 0 && R() < V.seviyeKabul) { u.lvl = true; say.seviye++ }
      if (antr && reklamVar) ay[m].reklam += V.reklamAntr;
      if (premOn) { if (R() < V.fotoAy / 30 / V.aktifGun[u.g]) ay[m].foto++ }
      else {
        if (yeni && !u.foto0 && a0 < 30 && R() < V.ucretsizFotoKullanan / 30 / V.aktifGun[u.g]) { u.foto0 = true; ay[m].deneme0++; say.ucretsizFoto++ }
        let p = V.satin[u.g] * (yeni ? V.yeniDenemeCarpan * (u.foto0 ? 1.3 : 1) : 1);
        if (!u.prem && !u.eskiPrem && R() < p) {
          const plan = R() < V.yillikPay[surum] ? 'yillik' : 'aylik', d = FIYAT[surum].deneme[plan];
          u.eskiPrem = true; say[plan]++;
          u.prem = { plan, bas: t, deneme: d, durum: d ? 'deneme' : 'aktif', donem: 0, son: t };
          if (d) say.deneme++; else odeme(u.prem, u, t);
        }
      }
    }
    if (gelen.length) { users.push(...gelen); gelen = [] }
    kalan = { sporcu: 0, yeni: 0, ev: 0 }; prem = 0; for (const u of users) if (u.out < 0) { kalan[u.g]++; if (u.prem) prem++ }
    gunluk.push({ t, kalan, akt, prem });
  }
  function odeme(P, u, t) { const f = P.plan === 'yillik' ? FIYAT[surum].yil : FIYAT[surum].ay[Math.min(2, P.donem)]; const m = Math.floor(t / 30); ay[m].satis += f; ay[m].satisN++; if (P.plan === 'yillik') { for (let j = m; j < Math.min(AY, m + 12); j++) ay[j].yayil += f / 12 } else ay[m].yayil += f }
  const para = ay.map((a, i) => {
    const kdv = a.satis / 6, play = a.satis * .15, rek = a.reklam * V.reklamTL, foto = (a.foto + a.deneme0) * V.fotoTL;
    return { ay: i + 1, satis: Math.round(a.satis), odeme: a.satisN, kdv: -Math.round(kdv), play: -Math.round(play), reklamGosterim: Math.round(a.reklam), reklam: Math.round(rek), claude: -Math.round(foto), foto: a.foto, denemeFoto: a.deneme0, sabit: -V.sabit, net: Math.round(a.satis - kdv - play + rek - foto - V.sabit), yayil: Math.round(a.yayil), netYayil: Math.round(a.yayil * (1 - 1 / 6 - .15) + rek - foto - V.sabit) };
  });
  const neden = {}; for (const u of users) if (u.out >= 0) neden[u.neden] = (neden[u.neden] || 0) + 1;
  const grup = {}; for (const g in N) { const us = users.filter(u => u.g === g); grup[g] = { n: N[g], kalan90: us.filter(u => u.out < 0).length, rank: us.filter(u => u.rank).length, prem90: us.filter(u => u.prem).length } }
  return { surum, gelenSay, gunluk, para, neden, grup, say, prem90: users.filter(u => u.prem).length, kalan90: users.filter(u => u.out < 0).length };
}
const out = { varsayim: V, fiyat: FIYAT, eski: run('eski'), yeni: run('yeni') };
fs.writeFileSync(process.env.OUT || 'sim90-sonuc.json', JSON.stringify(out));
for (const k of ['eski', 'yeni']) { const r = out[k]; console.log(k, 'yeni gelen', r.gelenSay, 'kalan', r.kalan90, 'prem', r.prem90, JSON.stringify(r.grup)); console.log(' para', r.para.map(p => p.ay + '. ay net ' + p.net + ' / yayılmış ' + p.netYayil + ' (satış ' + p.satis + ', reklam ' + p.reklam + ', claude ' + p.claude + ')').join(' | ')); console.log(' say', JSON.stringify(r.say)); console.log(' neden', JSON.stringify(r.neden)) }
