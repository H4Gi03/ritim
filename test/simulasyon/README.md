# 20.000 sanal kullanıcı simülasyonu

Gerçek Supabase'e hiçbir şey yazmaz. `mock.js` sıralama ve premium sunucusunun (siralama.sql, premium.sql, ritim-api) JS kopyasıdır; Google Play ve Claude cevapları sahtedir.

1. Repo kökünde: `python3 -m http.server 8765`
2. Bu klasörde:
   - `node batch.js` : 48 sanal kullanıcı tam tarayıcıda (Playwright) 4'er gün gezer -> tarayici-sonuc.json
   - `node logic.js` : 20.000 kullanıcı, puanlar uygulamanın kendi xpCalc koduyla -> logic-sonuc.json
   - `FIX_CLIENT=1 node logic.js` : önerilen uygulama düzeltmesiyle aynısı
   - `node probes.js`, `probes2.js`, `probes3.js`, `probe6.js` : hedefli açık denemeleri

`hook.js` test sırasında sunulan index.html kopyasına iç değişkenlere erişim kancası ekler; uygulama dosyası değişmez.
