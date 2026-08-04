# 🐾 AlfaPet

Kedi eşleştirme kayıt ve takip uygulaması. Kurulum gerektirmez — saf HTML/CSS/JS.
GitHub Pages'te yayınlanır, iPhone'da Safari'den **Ana Ekrana Ekle** ile uygulama gibi çalışır.

---

## Özellikler

- **Ortak liste** — Mert, Fırat ve Ata aynı kayıtları görür; biri girdiğinde
  diğerlerinin telefonunda da çıkar.
- **Kullanıcı girişi** — Mert, Fırat, Ata. Her biri ilk girişte kendi şifresini belirler,
  şifre bir daha sorulmaz (çıkış yapılmadıkça).
- **Yeni kayıt** — müşteri ad soyad, telefon, kedi cinsi, rengi, eşleşeceği kedi, not.
  Geliş tarihi o günün tarihinden otomatik alınır.
- **Eşleşmeye Gelenler** — aktif bekleyen kediler. Karta dokununca tüm bilgiler açılır.
- **Eşleşti butonu** — kaydı Eşleşen Kediler'e taşır, eşleşme tarihini otomatik yazar.
- **Doğumu Yakın** — eşleşme tarihine **65 gün** eklenir, tahmini doğum tarihi ve
  kalan gün sayısı gösterilir. 10 gün ve altı kırmızı ile vurgulanır.
- **Doğum Yaptı** — doğan kayıtları listeden çıkarır, arşivde tutar.
- **Yedek al / yükle** — JSON dosyası ile veri taşıma.
- Çevrimdışı çalışır, telefonun koyu/açık temasına uyum sağlar.

---

## Yayınlama (GitHub Pages)

1. GitHub'da yeni bir depo aç (örn. `alfapet`).
2. Bu klasördeki dosyaları depoya yükle:

   ```bash
   git init
   git add .
   git commit -m "AlfaPet"
   git branch -M main
   git remote add origin https://github.com/KULLANICI_ADIN/alfapet.git
   git push -u origin main
   ```

3. Depoda **Settings → Pages** bölümüne gir.
   *Source*: `Deploy from a branch`, *Branch*: `main` / `(root)` → **Save**.
4. Bir iki dakika sonra adres hazır olur:
   `https://KULLANICI_ADIN.github.io/alfapet/`

> Depoyu **Private** yaparsan GitHub Pages ücretsiz planda çalışmaz. **Public** bırak —
> uygulama kodu herkese açık olur ama **kayıtlar sunucuya gitmez**, sadece telefonda kalır.

---

## iPhone'a kurma (Safari)

1. Safari'de sayfayı aç.
2. Alttaki **Paylaş** simgesine dokun.
3. **Ana Ekrana Ekle** → **Ekle**.
4. Ana ekrandaki 🐾 AlfaPet simgesinden aç — tam ekran, uygulama gibi açılır.

Android'de Chrome → menü → **Uygulamayı yükle** ile aynısı yapılır.

---

## Veritabanı kurulumu (bir kez, zorunlu)

Kayıtlar ortak bir Supabase veritabanında tutulur — üç telefon aynı listeyi görür.

1. **supabase.com** → ücretsiz hesap aç → **New project**
   (Region: *Central EU (Frankfurt)*; veritabanı şifresini bir yere not et.)
2. Sol menü **SQL Editor** → **New query** → bu depodaki **`setup.sql`** dosyasının
   tamamını yapıştır → **Run**. Tabloları ve güvenlik kurallarını oluşturur.
3. **Authentication → Sign In / Providers → Email** → **Confirm email**'i **kapat**.
   (Kullanıcılar `mert@alfapet.app` gibi sahte adreslerle girdiği için onay maili gelmez.)
4. **Project Settings → API** → şu ikisini kopyala:
   - **Project URL** → `https://xxxxx.supabase.co`
   - **anon public** anahtarı → `eyJhbGciOi...`
5. Bu değerleri **`config.js`** dosyasına yaz, commit'leyip push et.

Hepsi bu. Uygulamayı açan ilk kişi şifresini belirler, hesabı otomatik oluşur.

**Güvenlik:** Veriye yalnızca `mert@alfapet.app`, `firat@alfapet.app`,
`ata@alfapet.app` erişebilir — kural veritabanında (RLS) tanımlı. Adresi bulan
biri kayıt olsa bile tek satır göremez. `anon` anahtarının herkese görünür olması
normaldir; koruma o anahtarda değil, RLS kurallarındadır.

---

## Bilinmesi gerekenler

- **Çevrimdışı çalışır.** İnternet yokken liste son hâliyle açılır, girdiğiniz kayıt
  kuyruğa alınır; bağlantı gelince otomatik gönderilir. Üst köşede
  "çevrimdışı · 2 bekliyor" gibi bir uyarı görürsünüz.
- **Gönderilmemiş kayıt varken çıkış yapmayın** — uygulama uyarır, onaylarsanız o
  kayıtlar silinir.
- Liste; uygulamayı her açtığınızda, sekme değiştirdiğinizde ve menüdeki
  **Listeyi yenile** ile tazelenir. Anlık (canlı) güncelleme yoktur.
- Şifre unutulursa Supabase panelinden **Authentication → Users** → ilgili kullanıcı
  → şifre sıfırlanabilir. Kayıtlar etkilenmez.
- Ücretsiz Supabase projesi **1 hafta hiç kullanılmazsa duraklatılır**; panelden tek
  tıkla geri açılır, veri kaybolmaz. Günlük kullanımda bu olmaz.

---

## Dosya yapısı

```
index.html              arayüz iskeleti
styles.css              tema, mobil düzen, koyu mod
config.js               Supabase URL + anon anahtarı  ← burayı doldur
data.js                 veritabanı katmanı, çevrimdışı kuyruk
app.js                  giriş, kayıt, listeler, 65 günlük hesap
setup.sql               veritabanı tabloları + güvenlik kuralları
manifest.webmanifest    ana ekrana ekleme bilgileri
sw.js                   çevrimdışı önbellek
icons/                  uygulama simgeleri
```

Doğum süresini değiştirmek istersen `app.js` içindeki `GESTATION_DAYS` değerini,
"yakın" uyarı eşiğini `SOON_DAYS` değerini düzenle.
