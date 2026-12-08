# Ritim

Kişisel spor, beslenme ve sağlık takip uygulaması.

- **Web (PWA):** https://h4gi03.github.io/ritim/ — telefonda "Ana ekrana ekle" ile uygulama gibi açılır, internetsiz çalışır.
- **Android:** her `main` güncellemesinde GitHub Actions `ritim.apk` (test) ve anahtar tanımlıysa `ritim.aab` (Play Store) üretir: [indir](https://github.com/H4Gi03/ritim/releases/tag/latest).

## Yapı
- `index.html` uygulamanın tamamı (HTML, CSS, JS tek dosyada). Veriler `localStorage` ve fotoğraflar IndexedDB'de, cihazda.
- `sw.js`, `manifest.webmanifest`: PWA.
- `android/`: Capacitor 9 Android projesi. `npm run android` web dosyalarını `www/` içine kopyalayıp senkronlar (Node 24 gerekir).
- `kutuphane.js`: hareket kütüphanesi (113 hareket: bölge, kaslar, ekipman, fayda, nasıl yapılır). Program üretici ve Hareketler sekmesi bunu kullanır.
- `privacy.html`: Play Store için gizlilik politikası.

## İsteğe bağlı servisler
- Fotoğraftan kalori ve öğün önerisi: kullanıcının kendi Anthropic API anahtarı (cihazda saklanır), model `claude-opus-5-5`.
- Barkod: Open Food Facts.
- Bulut yedekleme: kullanıcının kendi Supabase projesi. Gerekli tablo:

```sql
create table backups (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null,
  updated_at timestamptz default now()
);
alter table backups enable row level security;
create policy "kendi yedeğim" on backups for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
```

## Play Store imzası
GitHub Secrets: `RITIM_KEYSTORE_BASE64` (yükleme anahtarının base64 hali) ve `RITIM_KEYSTORE_PASSWORD`.

## Hareket videoları
`hareket/` klasöründeki kısa döngü videoları (eski 24 hareket webm+mp4, yeni eklenenler sadece mp4) [free-exercise-db](https://github.com/yuhonas/free-exercise-db) görsellerinden üretildi (Unlicense, kamu malı).

## Premium ve güvenlik
Premium abonelik (Google Play), sunucudaki Claude anahtarı, satın alma doğrulaması, istek sınırları, KVKK rıza ekranı ve hesap silme: kurulum adımları [docs/premium-kurulum.md](docs/premium-kurulum.md) içinde.
