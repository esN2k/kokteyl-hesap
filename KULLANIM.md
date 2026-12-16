# Kokteyl Maliyet Programı — Kullanım Kılavuzu

Bu program internete bağlanmadan karışık kuruyemiş kokteylinin kilosunu, tutarını ve kg fiyatını anında hesaplar.

## Kolay mod ve Ayrıntılı mod
Program Kolay modda açılır. Üstte üç başlık var: Alış Hesabı, Satış Hesabı, Stok Bilgileri.

Satırlar: Ürün | Miktar (kg) | Fiyat | Tutar. Miktar kilo ile yazılır (0,5 = 500 g); 500 yazılırsa 500 g sayılır, kutunun altında küçük yazıyla gösterilir. Alış Hesabı alış kilo fiyatlarıyla maliyeti, Satış Hesabı satış kilo fiyatlarıyla satışı hesaplar. Satırlar ikisinde de aynıdır. Telefonda hangi başlığa basılırsa o görünür, geniş ekranda ikisi yan yana durur. Altta toplam kilo, toplam tutar ve 1 kg fiyatı var. Tartı, fiş ve fiyat yuvarlaması yok.

Stok Bilgileri: kayıtlı ürünler listelenir, her ürünün alış ve satış kilo fiyatı yan yana yazılır. Burada fiyatı olan ürün satıra seçilince fiyatı kendiliğinden gelir. Fiyatı burada yoksa satırda elle yazılır ve kaydedilmez. Yeni ürün adı altta Ekle ile ya da satıra yazılarak eklenir.

"1 kg fiyatı ne olsun?" kutusuna örneğin 600 yazıp Öner'e basınca toplam kilo aynı kalacak şekilde önerilen kilolar yeşil kutuda çıkar, Uygula ile yazılır. Gram hassasiyetinde çalışır, sonuç kuruş farkıyla tutabilir. Sağ üstteki **Ayrıntılı** düğmesi eski ayrıntılı ekranı açar. Seçilen mod hatırlanır.

## 1. Bilgisayarda ve Telefonda Açma
- **Bilgisayarda:** `dagitim` klasöründeki **`kokteyl.html`** dosyasını masaüstüne kopyalayın. Çift tıkladığınızda tarayıcıda (Chrome veya Firefox) hemen açılır.
- **Telefonda:** Android ve iPhone'da telefona indirilen `.html` dosyaları çoğu zaman tarayıcıda düzgün açılmaz ya da girilen fiyatları kalıcı saklamaz. **Telefonda en sağlam yol uygulamayı bir web adresinden açıp "Ana ekrana ekle" yapmaktır.** Ücretsiz kurulum adımları `YAYINLAMA.md` dosyasındadır.

## 2. Ürün Fiyatlarını Güncelleme
1. Üstteki **Ürünler** sekmesine basın.
2. Her ürünün karşısındaki **Satış Fiyatı (TL/kg)** kutusuna güncel kg fiyatını yazın.
3. Klavyede **Enter** tuşuna bastığınızda bir alttaki ürünün fiyat kutusuna geçer.
4. 30 günden eski fiyatların yanında **"Fiyat eski olabilir"** uyarısı çıkar. Listede olmayan ürünleri üstteki **Yeni Ürün Ekle** kutusundan ekleyebilirsiniz.

## 3. Kokteyl Hazırlama ve Miktar Yazma
- **Kokteyl** sekmesinde ürün kutusuna tıklayıp arayın; sık kullandığınız ürünler listenin en üstünde çıkar.
- **Miktar kutusuna** gram ya da kilo yazabilirsiniz:
  - `350` veya `0,35` yazarsanız **350 g** anlaşılır.
  - `1,2` yazarsanız **1,2 kg**, `3` yazarsanız **3 kg** anlaşılır (20'den küçük tam sayılar kg, 20 ve üstü tam sayılar gram sayılır; sonuna `g` veya `kg` yazarsanız yazdığınız birim geçerli olur).
  - Kutunun yanında yeşil yazıyla ne anlaşıldığı (`= 350 g` gibi) hemen görünür.
- Ürünleri aynı kaba üst üste dökerek tartıyorsanız **Üst üste tartım** kutusunu işaretleyin ve her üründen sonra terazide görünen toplam ağırlığı girin.
- Sık yapılan karışımları **Kaydet** ile isimlendirip saklayın; **Kayıtlılar** sekmesinden açtığınızda her zaman güncel ürün fiyatlarıyla hesaplanır.
- Bilgi fişi basmak için **Yazdır** (80 mm termal yazıcı uyumlu), WhatsApp'a yapıştırmak için **Kopyala** düğmesini kullanın.

## 4. Hedef Fiyat, Bütçe ve Kilo Ayarlama
- Müşteri *"kilosu 500 TL olsun"* derse **Hedef Fiyat** bölümüne `500` yazıp **Öner** düğmesine basın.
- Program miktarları hemen değiştirmez; satırlarda eski ve önerilen gramı gösterir. Uygun görürseniz **Öneriyi Uygula**, istemezseniz **Vazgeç** düğmesine basın.
- Miktarı değişmesin istediğiniz ürünü satırdaki **Kilit** düğmesiyle sabitleyin. En az / en çok gram sınırı koymak için bilgisayarda **Sınır**, telefonda **`⋯`** düğmesine basın (veya kilit simgesine basılı tutun).
- Müşteri *"1.000 TL'lik ver"* derse **Bütçe** alanına `1000` yazıp **Bütçeye Uyarla** düğmesine basın.

## 5. Patron Görünümü ve Yedek Alma
- Sağ üst köşedeki küçük **`◐`** simgesi maliyet ve kâr görünümünü açar. Müşteri fark etmesin diye soluktur; açıldığında turuncu yanar ve 10 dakika işlem yapılmazsa kendiliğinden kapanır.
- Fiyatları güncelledikten sonra **Ayarlar** sekmesinden **Yedek İndir (.json)** düğmesine basın. Bilgisayardaki fiyatları telefona aktarmak için bu dosyayı telefonda **Yedekten Yükle** ile seçip onaylayın.
