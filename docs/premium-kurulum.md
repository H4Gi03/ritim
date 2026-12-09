# Ritim Premium ve güvenlik kurulumu

Bu belge, premium aboneliği ve güvenlik altyapısını çalıştırmak için **senin** yapman gereken adımları anlatır.
Kod hazır; Supabase'e ve Google Play'e erişim sende olduğu için dağıtımı sen yaparsın.

## Neyi neden yaptık

| Risk | Çözüm | Nerede |
|---|---|---|
| Claude API anahtarının uygulamadan sökülmesi | Anahtar sadece sunucuda. Uygulama sunucuya sorar, sunucu Claude'a sorar. | `supabase/functions/ritim-api` |
| Kırılmış APK ile bedava premium | Premium'u sunucu açar, önce satın alma kodunu Google'a sorar. Abonelik paylaşılamaz, tek telefonda geçerli. Telefon değişimi için 90 günde 1 taşıma; taşınınca eski telefonun premium'u kapanır. | `googleDogrula`, `r_satin_alim_kaydet` |
| Yüksek Claude faturası, kötüye kullanım | Telefon başına 3 saniyede 1 istek, günlük limit (fotoğraf 2, öneri 5, fiyat 1), 30 günde toplam 150, IP başına 10 dakikada 120 istek. | `r_ai_izin`, `ipSinir` |
| Kart bilgisi | Ödemeyi Google Play alır, kart bilgisi uygulamaya hiç girmez. | `RitimPlugin.java` |
| KVKK | Sağlık verisi telefonda kalır. İlk açılışta aydınlatma metni, "okudum, anladım" kutucuğu, sağlık verisi için ayrı açık rıza, yurt dışı aktarım için ayrı ve isteğe bağlı rıza. Rıza kaydı sunucuda (sürüm ve tarih). "Hesabımı ve tüm verilerimi sil" düğmesi. | `kvkk.html`, `privacy.html`, Profil sekmesi |
| Uygunsuz takma ad | Küfür, hakaret, bağlantı ve "admin/ritim/destek" gibi adlar sunucuda engellenir, eski uygunsuz adlar sıralamadan gizlenir. | `nick_temiz` |
| Tablolara doğrudan erişim | Yeni tabloların hepsi RLS ile kapalı, uygulamanın anahtarı hiçbirini okuyamaz. Sadece sunucu fonksiyonu secret key ile erişir. | `premium.sql` |

## 1. Önce: sızan secret key'i yenile (5 dakika)

Sohbete yazdığın secret key artık güvenli sayılmaz.

1. https://supabase.com/dashboard/project/ktngffdgdwpvuagxvkqk/settings/api-keys adresini aç.
2. "Secret keys" bölümünde eski anahtarın yanındaki üç noktaya bas, **Delete** de.
3. Gerekirse **Add new secret key** ile yenisini oluştur. Bu anahtarı hiçbir yere yapıştırma; sunucu fonksiyonu onu Supabase'den kendisi alır.

Uygulamadaki `sb_publishable_...` anahtarı herkese açık olacak şekilde tasarlanmıştır, onu değiştirmene gerek yok.

## 2. Veritabanı (2 dakika)

1. Supabase > **SQL Editor** > **New query**.
2. `supabase/premium.sql` dosyasının tamamını yapıştır, **Run** de. "Success" görmelisin.
   (Sıralama için daha önce `siralama.sql` çalıştırılmış olmalı.)
3. Ardından `supabase/duzeltme-2026-12-09.sql` dosyasını da aynı şekilde çalıştır (sıralama puan kırpma, kayıt sınırı, takma ad, abonelik paylaşımını kapatma ve premium olmayanlara 1 ücretsiz deneme fotoğrafı). Sonra `ritim-api` fonksiyonunu yeniden dağıt.

## 3. Sunucu fonksiyonu (10 dakika)

**Yol A, tarayıcıdan (kolay):**
1. Supabase > **Edge Functions** > **Deploy a new function** > **Via Editor**.
2. Adını tam olarak `ritim-api` yaz.
3. `supabase/functions/ritim-api/index.ts` dosyasının içeriğini yapıştır, **Deploy** de.
4. Fonksiyonun **Details** (ayarlar) sayfasında **Verify JWT with legacy secret** / **Enforce JWT verification** seçeneğini **kapat** ve kaydet. Fonksiyon kendi kimlik doğrulamasını yapıyor; bu açık kalırsa uygulama 401 hatası alır.

**Yol B, bilgisayardan:**
```
npx supabase login
npx supabase functions deploy ritim-api --project-ref ktngffdgdwpvuagxvkqk --no-verify-jwt
```

**Gizli değerler:** Edge Functions > **Secrets** > Add new secret:

| Ad | Değer | Ne zaman |
|---|---|---|
| `ANTHROPIC_API_KEY` | console.anthropic.com > API Keys'ten yeni bir anahtar | Şimdi |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Google hizmet hesabının JSON dosyasının tamamı (aşağıda 5. adım) | Play Console açılınca |
| `CLAUDE_MODEL` | İstersen başka model, ör. `claude-haiku-5-5` (varsayılan `claude-opus-5-5`) | İsteğe bağlı |
| `LIMIT_FOTO`, `LIMIT_ONERI`, `LIMIT_FIYAT`, `LIMIT_AYLIK` | Günlük ve 30 günlük tavanlar (varsayılan 2, 5, 1, 150) | İsteğe bağlı |

Anthropic Console > **Limits** sayfasından aylık harcama tavanı koy. Bir şey ters giderse fatura bu tavanı aşamaz.

## 4. Google Play Console (hesap açılınca)

1. https://play.google.com/console adresinden geliştirici hesabı aç (tek seferlik 25 dolar). Yeni kişisel hesaplarda yayından önce 12 test kullanıcısıyla 14 gün kapalı test zorunlu.
2. **Ödeme profili:** Ayarlar > Ödeme profili. Banka hesabını ve vergi bilgilerini (şahıs şirketi) gir. Abonelik satmak için şart.
3. Uygulamayı oluştur (paket adı `io.github.h4gi03.ritim`), GitHub Actions "Android" iş akışının ürettiği **AAB** dosyasını **Dahili test** kanalına yükle. Abonelik ürünü oluşturabilmek için önce faturalandırma içeren bir sürüm yüklenmiş olmalı.
4. **Para kazanma > Ürünler > Abonelikler > Abonelik oluştur:**
   - Ürün kimliği: **`ritim_premium`** (tam olarak bu, sonradan değiştirilemez)
   - Ad: Ritim Premium
   - **Temel plan 1:** kimlik **`aylik`**, otomatik yenilenen, faturalandırma dönemi 1 ay, fiyat **99 TL**
   - **Temel plan 2:** kimlik **`yillik`**, otomatik yenilenen, faturalandırma dönemi 1 yıl, fiyat **948 TL** (ayda 79 TL karşılığı)
   - **Teklif 1** (`aylik` planında, kimlik `deneme-ilkay`, uygunluk: "Yeni müşteri"): 1. aşama **3 gün ücretsiz deneme**, 2. aşama **tek ödeme dönemi indirimli fiyat: 1 ay 59 TL**. Sonra 99 TL ile devam eder.
   - **Teklif 2** (`yillik` planında, kimlik `deneme-3gun`, uygunluk: "Yeni müşteri"): **3 gün ücretsiz deneme**, sonra 948 TL/yıl.
   - Uygulama her plan için kullanıcının hak kazandığı teklifi kendisi seçer ve "3 gün ücretsiz, ilk 1 ay 59 TL, sonra 99 TL/ay" diye yazar. Deneme Google hesabı başına bir kez verilir.
   - İki planı da **Etkinleştir**.
5. **Hizmet hesabı (sunucunun Google'a sorabilmesi için):**
   - https://console.cloud.google.com adresinde bir proje aç, **Google Play Android Developer API**'yi etkinleştir.
   - IAM > Hizmet hesapları > Oluştur (ör. `ritim-sunucu`). Anahtarlar > Anahtar ekle > JSON. İnen dosyanın içeriğini Supabase'de `GOOGLE_SERVICE_ACCOUNT_JSON` olarak kaydet. Dosyayı başka yere koyma.
   - Play Console > **Kullanıcılar ve izinler** > Yeni kullanıcı davet et: hizmet hesabının e-postası. Uygulama izinleri: **Finansal verileri görüntüle** ve **Siparişleri ve abonelikleri yönet**.
   - İzinlerin geçerli olması birkaç saat sürebilir.
6. **Test satın alma:** Ayarlar > **Lisans testi** bölümüne kendi Gmail adresini ekle. Bu hesapla yapılan alımlar ücretlendirilmez.
   Not: "Ritim Test" uygulaması (paket `...ritim.test`) Play'de kayıtlı olmadığı için orada satın alma çalışmaz. Satın almayı Play'in dahili test kanalından kurduğun asıl Ritim ile dene.
7. **Uygulama içeriği:**
   - Gizlilik politikası adresi: `https://h4gi03.github.io/ritim/privacy.html`
   - Hesap silme: uygulama içinde Profil > Hesabım ve verilerim; web adresi olarak yine gizlilik politikası sayfasının "Verilerini silme" bölümü.
   - Veri güvenliği formu: "Sağlık ve fitness bilgisi" ve "Fotoğraflar" için *uygulama içinde işlenir, isteğe bağlı olarak (premium yapay zekâ) üçüncü tarafa aktarılır, aktarımda şifrelenir, kullanıcı silebilir*. "Satın alma geçmişi" için *toplanır, uygulama işlevi ve hesap yönetimi amacıyla*. Reklam yok, izleme yok.

## 5. Yasal metinler

`kvkk.html` ve `privacy.html` içindeki sarı **[DOLDUR: ...]** alanlarını doldur: şahıs şirketinin unvanı, adresi, iletişim e-postası, vergi dairesi ve numarası.

Yayından önce bir KVKK avukatına göz attırmanı öneririm, özellikle şu iki konu için:
- **Yurt dışına aktarım (KVKK md. 9):** Supabase (Singapur) ve Anthropic (ABD). 2024 değişikliğinden sonra sürekli aktarımlarda genelde standart sözleşme imzalanıp Kurul'a bildirilmesi gerekiyor; açık rıza sadece arızi aktarımlarda dayanak olabiliyor.
- **VERBİS kaydı:** Özel nitelikli (sağlık) veri işleyenler için muafiyet durumu.

## Satın alma nasıl işler

1. Kullanıcı Premium'a dokunur, Google Play ödeme ekranı açılır (kart bilgisini Google alır).
2. Play uygulamaya bir **satın alma kodu** verir. Uygulama bu kodu `ritim-api`'ye gönderir.
3. Sunucu kodu Google'a sorar: gerçekten ödenmiş mi, hangi ürün, ne zaman bitiyor. Doğruysa kaydeder ve Google'a "onaylandı" der (onaylanmayan abonelik 3 gün sonra Google tarafından iade edilir).
4. Her yapay zekâ isteğinde sunucu aboneliğin süresini ve günlük limiti kontrol eder. Süre dolmuş görünüyorsa Google'a tekrar sorar (yenilenmiş olabilir).

App Store eklenince aynı fonksiyona `platform: "apple"` doğrulaması eklenecek; tablo yapısı hazır.
