# Telefonda Kullanım İçin Ücretsiz Yayınlama (GitHub Pages)

Android ve iPhone'da telefona dosya olarak indirilen `.html` sayfaları çoğu zaman "Dosya görüntüleyici" içinde kısıtlı açılır; bu durumda arama kutuları çalışmayabilir veya girdiğiniz fiyatlar sayfa kapanınca silinebilir.

Telefonda en sağlam yöntem, uygulamayı **GitHub Pages** üzerinden ücretsiz bir web adresine koymak ve telefonun ana ekranına eklemektir.

## Güvenlik ve Gizlilik Notu
- Ücretsiz GitHub hesabında GitHub Pages açabilmek için deponun **Public (herkese açık)** olması gerekir.
- **Bu tamamen güvenlidir:** Uygulamanın kodunda gerçek satış fiyatı, alış maliyeti, kâr oranı ya da müşteri bilgisi **yoktur** (örnek ürünlerin fiyat alanları boştur).
- Sizin girdiğiniz fiyatlar, maliyetler ve kayıtlı kokteyller GitHub'a **gönderilmez**; yalnızca fiyatları girdiğiniz bilgisayarın veya telefonun kendi tarayıcı hafızasında (`localStorage`) durur. Başka biri web adresini açsa bile yalnızca boş fiyatlı örnek listeyi görür.

---

## 1. GitHub Pages ile Ücretsiz Yayınlama Adımları

1. [github.com](https://github.com) adresinden ücretsiz bir hesap açın ve giriş yapın.
2. Sağ üstteki **`+`** işaretine tıklayıp **New repository** (Yeni depo) seçin.
3. **Repository name** kutusuna kısa bir ad yazın (örneğin: `kokteyl-hesap`).
4. Görünürlük olarak **Public** seçeneğini işaretli bırakın (ücretsiz hesapta Pages için zorunludur).
5. En alttaki **Create repository** düğmesine basın.
6. Açılan sayfada **"uploading an existing file"** bağlantısına tıklayın.
7. Bilgisayarınızdaki `dagitim/kokteyl.html` dosyasının bir kopyasını adını **`index.html`** yaparak bu ekrana sürükleyip bırakın.
   *(Alternatif olarak klasördeki `index.html`, `stil.css`, `hesap.js`, `uygulama.js` dosyalarının dördünü birden olduğu gibi yükleyebilirsiniz.)*
8. Alttaki yeşil **Commit changes** düğmesine basın.
9. Deponun üst menüsünden **Settings** (Ayarlar) sekmesine, ardından sol menüden **Pages** bölümüne girin.
10. **Build and deployment** altında:
    - **Source:** `Deploy from a branch` seçin.
    - **Branch:** `main` (veya `master`) ve `/ (root)` seçip **Save** düğmesine basın.
11. Yaklaşık 1–2 dakika sonra sayfanın üstünde adresiniz hazır olur:
    `https://KULLANICI-ADINIZ.github.io/kokteyl-hesap/`

---

## 2. Telefonda "Ana Ekrana Ekle" Yapma

Adresi bir kez ana ekrana eklediğinizde normal bir telefon uygulaması gibi tek dokunuşla açılır ve veriler kalıcı saklanır.

### Android (Google Chrome)
1. Telefonda **Chrome** tarayıcısını açıp yayınladığınız `https://...github.io/kokteyl-hesap/` adresine girin.
2. Sağ üst köşedeki **üç nokta (`⋮`)** menüsüne dokunun.
3. **Ana ekrana ekle** (veya **Uygulamayı yükle**) seçeneğine dokunup **Ekle** deyin.

### iPhone (Safari)
1. iPhone'da **Safari** tarayıcısını açıp `https://...github.io/kokteyl-hesap/` adresine girin.
2. Ekranın altındaki **Paylaş** düğmesine (içinden yukarı ok çıkan kare simgesi) dokunun.
3. Listeyi aşağı kaydırıp **Ana Ekrana Ekle** seçeneğine dokunun ve sağ üstten **Ekle** deyin.

---

## 3. Bilgisayardaki Fiyatları Telefona Aktarma

Web adresi fiyatları cihazlar arasında otomatik eşitlemez (sunucu yoktur). Fiyatları bilgisayardan telefona tek seferde taşımak için:
1. Bilgisayarda **Ayarlar ve Yedek** sekmesinden **Yedek İndir (.json)** düğmesine basın.
2. İnen `.json` dosyasını (ör. WhatsApp veya e-posta ile) telefona gönderin.
3. Telefonda uygulamayı açıp **Ayarlar** sekmesinden **Yedekten Yükle (.json seç)** düğmesiyle bu dosyayı seçin ve **Onayla ve Yükle** düğmesine basın.
