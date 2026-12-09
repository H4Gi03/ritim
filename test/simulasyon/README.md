# 20.000 sanal kullanıcı simülasyonu

Gerçek Supabase'e hiçbir şey yazmaz. `mock.js` sıralama ve premium sunucusunun (siralama.sql, premium.sql, ritim-api) JS kopyasıdır; Google Play ve Claude cevapları sahtedir.

1. Repo kökünde: `python3 -m http.server 8765`
2. Bu klasörde:
   - `node batch.js` : 48 sanal kullanıcı tam tarayıcıda (Playwright) 4'er gün gezer -> tarayici-sonuc.json
   - `node logic.js` : 20.000 kullanıcı, puanlar uygulamanın kendi xpCalc koduyla -> logic-sonuc.json
   - `FIX_CLIENT=1 node logic.js` : önerilen uygulama düzeltmesiyle aynısı
   - `node probes.js`, `probes2.js`, `probes3.js`, `probe6.js` : hedefli açık denemeleri

`hook.js` test sırasında sunulan index.html kopyasına iç değişkenlere erişim kancası ekler; uygulama dosyası değişmez.

## 9 Aralık sürümü
- `node yeni.js` : ilk 30 gün reklamsız, sonra 3 reklam, antrenman sonu ekranı, seri kurtarma, seviye yükseltme, ilk ücretsiz fotoğraf, teklif yazısı (15 kontrol)
- `node sim90.js` : aynı 20.000 kişi 90 gün, eski sürüm ile yeni sürüm yan yana (davranış modeli, varsayımlar dosyanın başında) -> sim90-sonuc.json
- `NS=4 NY=2 NE=2 DAYS=90 TO=1500000 OUT=tarayici-90gun.json node batch.js` : 8 sanal kullanıcı tam tarayıcıda 90 gün
