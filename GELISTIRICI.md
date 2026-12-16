# Kokteyl Hesaplayıcı — Geliştirici Kılavuzu

## Dosya Yapısı

| Dosya | Açıklama |
| --- | --- |
| `hesap.js` | Saf matematiksel hesap çekirdeği (`sayiOku`, `tlYaz`, `kgYaz`, `ozet`, `tutarYuvarla`, `butceyeGoreKg`, `olcekle`, `miktarYuvarla`, `hedefFiyataGoreOner`). DOM ve `localStorage` bağımlılığı yoktur. |
| `hesap.test.js` | `hesap.js` için 15 birim ve rastgele sınır testi. |
| `index.html` | Uygulama iskeleti; klasik `<link>` ve `<script src>` ile çalışır (`type="module"` kullanılmaz). |
| `stil.css` | 18 px taban yazı, >= 32 px özet rakamları, >= 44 px dokunma hedefleri, 360 px mobil kart görünümü ve `@media print` altında 80 mm (72 mm içerik) termal fiş düzeni. |
| `uygulama.js` | Arayüz durumu, sürümlü `localStorage` yönetimi (`kokteyl.v1.*`), gram/kg ayrıştırma, üst üste tartım, aramalı ürün seçici, kayıtlı kokteyller, Patron görünümü ve yedekleme mantığı. Saf yardımcı fonksiyonları Node.js altında test için dışa açar. |
| `uygulama.test.js` | `uygulama.js` içindeki saf mantık fonksiyonları (gram/kg ayrımı, üst üste tartım farkı, yedek doğrulama, güncel fiyatla kayıtlı kokteyl çözme, fiş metninde maliyet/kâr sızdırmama, 30 gün eski fiyat ve 10 dk zaman aşımı) için birim testleri. |
| `ornek_urunler.json` | Örnek ürün adları referans dosyası (fiyatlar bilerek `null`; `file://` uyumu için `uygulama.js` içine gömülüdür). |
| `birlestir.js` | `stil.css`, `hesap.js` ve `uygulama.js` içeriğini `index.html` içine gömerek tek dosyalık `dagitim/kokteyl.html` çıktısını üreten Node.js betiği. |
| `dagitim/kokteyl.html` | Masaüstüne tek dosya olarak kopyalanıp çift tıklamayla (`file://`) çalıştırılabilen bağımsız dağıtım dosyası. |
| `KULLANIM.md` | Dükkân sahibi ve tezgâhtarlar için tek sayfalık sade kullanım kılavuzu. |
| `YAYINLAMA.md` | Telefonda kalıcı kullanım için ücretsiz GitHub Pages yayınlama ve Ana Ekrana Ekle kılavuzu. |
| `.gitignore` | Test ekran görüntüleri, geçici tarayıcı profilleri ve `node_modules` hariç tutma kuralları. |

## Test ve Doğrulama Komutları

Ek paket kurulumu gerekmez; standart Node.js ile çalıştırılır:

```powershell
# 1. Hesap çekirdeği birim testleri
node hesap.test.js

# 2. Uygulama saf mantık birim testleri
node uygulama.test.js

# 3. ES2017 sözdizimi doğrulaması (Windows 7 Chrome 109 / Firefox 115 ESR uyumu)
npx --yes acorn --ecma2017 --silent hesap.js
npx --yes acorn --ecma2017 --silent uygulama.js
npx --yes acorn --ecma2017 --silent birlestir.js

# 4. Tek dosya dağıtım paketi üretimi (dagitim/kokteyl.html)
node birlestir.js
```

## Teknik Kurallar ve Uyumluluk Notları
- **Tarayıcı hedefi:** Windows 7 üzerinde Chrome 109 ve Firefox 115 ESR, mobilde güncel Chrome ve Safari.
- **Sözdizimi sınırı:** ES2017 üzeri hiçbir özellik (`?.`, `??`, sınıf alanları, `import`/`export`, `structuredClone`, `Array.prototype.at`, `Object.hasOwn`, `String.prototype.replaceAll`) kullanılmaz.
- **Veri gizliliği ve çevrimdışı çalışma:** Dış ağa hiçbir istek yapılmaz (CDN, web fontu, analitik veya API yoktur). Maliyet ve kâr bilgileri fiş yazdırma alanına ve kopyalanan metne hiçbir zaman dahil edilmez; Patron görünümü kapalıyken ekranda yer almaz.
- **Depolama anahtarları:** `kokteyl.v1.urunler`, `kokteyl.v1.kayitlilar`, `kokteyl.v1.ayarlar`, `kokteyl.v1.aktif`.

## Sürüm Notu

### v1.1.0 (2026-12-16)
- **Kompakt telefon düzeni (`360x740`):** Tek satır üst çubuk, tek satır işlem düğmeleri, 2 satırlı ürün kartları (placeholder etiketler, `⋯` düğmesi ve kilide uzun basma ile sınır açma), tek kart içinde 3 sekmeli hesap araçları ve 24 px iki satırlı özet kutusu; `360x740` ekranda özet açıkken en az 3 ürün satırı aynı anda görünür.
- **Boş satır koruması:** `+ Ürün Satırı Ekle` mevcut boş satır varsa yeni satır eklemeden ona odaklanır; ürünsüz ya da miktarsız satırlar kayıtta, fişte ve kopyalanan metinde elenir.
- **Patron düğmesi:** Metin yerine sağ üstte soluk `◐` simgesi (açıkken turuncu vurgulu).
- **Yayınlama rehberi:** Telefonda web adresinden açma ve GitHub Pages adımları için `YAYINLAMA.md` eklendi.

### v1.0.0 (2026-12-16)
- İlk tam sürüm: aramalı ve sık kullanılan öncelikli ürün seçimi, anlık gram/kg ayrıştırma, sabit özet çubuğu ve ödenecek tutar yuvarlama.
- Hedef kg fiyatı önizleme/uygulama, satır kilitleme ve katlanır en az/en çok sınırları.
- Bütçeye göre ve yeni toplam kiloya göre oran koruyarak ölçekleme.
- Üst üste (birikimli) tartım modu.
- Hızlı fiyat güncellemeli ürün listesi (Enter ile alt satıra geçiş, 30 gün eski fiyat uyarısı).
- Güncel fiyatlarla yeniden hesaplanan kayıtlı kokteyller.
- 10 dakika hareketsizlikte kendiliğinden kapanan Patron görünümü ve düşük kâr yüzdesi uyarısı.
- 80 mm termal bilgi fişi yazdırma düzeni, WhatsApp metin kopyalama ve JSON yedek indir/yükle sistemi.
