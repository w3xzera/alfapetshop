# 🐾 AlfaPet

Kedi eşleştirme kayıt ve takip uygulaması. Kurulum gerektirmez — saf HTML/CSS/JS.
GitHub Pages'te yayınlanır, iPhone'da Safari'den **Ana Ekrana Ekle** ile uygulama gibi çalışır.

---

## Özellikler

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

## Bilinmesi gerekenler

- **Veriler cihazda saklanır** (tarayıcı `localStorage`). Ortak bir sunucu yok:
  Mert'in telefonundaki kayıtlar Fırat'ın telefonunda görünmez.
  Aynı listeyi paylaşmak istersen menüden **Yedek al** → dosyayı gönder →
  diğer telefonda **Yedekten yükle**.
- Safari'de uygulama uzun süre (yaklaşık 7 hafta) hiç açılmazsa iOS verileri
  temizleyebilir. Ana ekrana eklenmiş uygulamalarda bu risk çok düşüktür,
  yine de ara ara yedek almak iyi olur.
- Şifreler cihazda SHA-256 özeti olarak tutulur, düz metin saklanmaz.
  Bu bir dükkân içi kullanım koruması olarak tasarlandı, banka seviyesi güvenlik değil.
- Şifre unutulursa: Ayarlar → Safari → Gelişmiş → Web Sitesi Verileri'nden ilgili
  site verisini silmek gerekir. **Bu işlem kayıtları da siler — önce yedek al.**

---

## Dosya yapısı

```
index.html              arayüz iskeleti
styles.css              tema, mobil düzen, koyu mod
app.js                  giriş, kayıt, listeler, 65 günlük hesap
manifest.webmanifest    ana ekrana ekleme bilgileri
sw.js                   çevrimdışı önbellek
icons/                  uygulama simgeleri
```

Doğum süresini değiştirmek istersen `app.js` içindeki `GESTATION_DAYS` değerini,
"yakın" uyarı eşiğini `SOON_DAYS` değerini düzenle.
