// Temsili tarayıcı oturumlarını paralel çalıştırır: 2:1:1 oranında (10.000 / 5.000 / 5.000)
const { execFile } = require('child_process'); const fs = require('fs');
const N = { sporcu: +process.env.NS || 24, yeni: +process.env.NY || 12, ev: +process.env.NE || 12 }, DAYS = process.env.DAYS || '4', PAR = +process.env.PAR || 4;
const jobs = []; for (const g in N) for (let i = 1; i <= N[g]; i++) jobs.push([g, String(100 + i)]);
const res = []; let k = 0;
function next() {
  if (k >= jobs.length) return null; const [g, s] = jobs[k++];
  return new Promise(r => execFile('node', ['persona.js', g, s, DAYS], { cwd: __dirname, timeout: +process.env.TO || 240000, maxBuffer: 1e7 }, (e, so) => {
    try { res.push(JSON.parse(so)) } catch (x) { res.push({ grup: g, seed: +s, hata: [{ tur: 'test', msg: 'oturum bitmedi: ' + String(e && e.message).slice(0, 200) }], bulgu: [] }) }
    process.stderr.write(`${res.length}/${jobs.length} ${g}#${s}\n`); r(next());
  }));
}
Promise.all(Array.from({ length: PAR }, next)).then(() => fs.writeFileSync(process.env.OUT || 'tarayici-sonuc.json', JSON.stringify(res, null, 1)));
