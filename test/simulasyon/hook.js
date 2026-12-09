// Test kancası: uygulama kodu blok içinde olduğu için iç değişkenlere erişim. Sadece testte, sunulan kopyaya eklenir.
const fs=require('fs');
const SRC=process.env.RITIM_DIR||'/home/user/ritim';
const HOOK=`window.__R={get S(){return S},get OB(){return OB},get obPlan(){return obPlan},get obStep(){return obStep},get TRAIN_WD(){return TRAIN_WD},get sel(){return sel},bump(){SV++},TODAY,exOf,PL,G,api,kimlik,premYenile,premAktif};\n`;
function html(){let h=fs.readFileSync(SRC+'/index.html','utf8');
  // Önerilen uygulama düzeltmesi (sadece FIX_CLIENT=1 ile, test kopyasında): set zamanı o güne ait değilse puan vermez
  if(process.env.FIX_CLIENT){const a='if(t)ts.push(t);else';if(!h.includes(a))throw new Error('yama yeri yok');h=h.replace(a,'if(t){if(kOf(new Date(t))===k)ts.push(t)}else')}const i=h.lastIndexOf('}\n</script>');return h.slice(0,i)+HOOK+h.slice(i)}
async function install(ctx){const body=html();await ctx.route(u=>{const x=new URL(u);return x.hostname==='localhost'&&(x.pathname==='/'||x.pathname==='/index.html')},r=>r.fulfill({status:200,contentType:'text/html; charset=utf-8',body}))}
module.exports={install};
