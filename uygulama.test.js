// Çalıştırma: node uygulama.test.js
var assert = require('assert');
var U = require('./uygulama.js');

var gecti = 0;
function t(ad, fn) {
  fn();
  gecti++;
  console.log('✓ ' + ad);
}
function yakin(a, b, tol) {
  assert.ok(Math.abs(a - b) <= (tol || 1e-6), a + ' ≈ ' + b);
}

t('miktarOku: gram ve kg ayrımı kuralları', function () {
  // Görevdeki örnekler
  yakin(U.miktarOku('350').kg, 0.35);
  assert.strictEqual(U.miktarOku('350').anlasilan, '= 350 g');

  yakin(U.miktarOku('0,35').kg, 0.35);
  assert.strictEqual(U.miktarOku('0,35').anlasilan, '= 350 g');

  yakin(U.miktarOku('1,2').kg, 1.2);
  assert.strictEqual(U.miktarOku('1,2').anlasilan, '= 1,2 kg');

  yakin(U.miktarOku('3').kg, 3);
  assert.strictEqual(U.miktarOku('3').anlasilan, '= 3 kg');

  // Noktalı ondalık (terazi ekranı gibi 0.350 veya 1.250)
  yakin(U.miktarOku('0.35').kg, 0.35);
  yakin(U.miktarOku('0.350').kg, 0.35);
  yakin(U.miktarOku('1.250').kg, 1.25);

  // Sınır değerleri (19 -> kg, 20 -> g)
  yakin(U.miktarOku('19').kg, 19);
  yakin(U.miktarOku('20').kg, 0.02);

  // Açık birim sonekleri ("g" ve "kg" kuralı ezer)
  yakin(U.miktarOku('10 g').kg, 0.01);
  yakin(U.miktarOku('5g').kg, 0.005);
  yakin(U.miktarOku('25 kg').kg, 25);
  yakin(U.miktarOku('0,5kg').kg, 0.5);

  // Boş ve geçersiz
  assert.strictEqual(U.miktarOku('').gecerli, false);
  assert.strictEqual(U.miktarOku('').bos, true);
  assert.strictEqual(U.miktarOku('abc').gecerli, false);
  assert.strictEqual(U.miktarOku('-50').gecerli, false);
});

t('miktarMetniYaz -> miktarOku çift yönlü tutarlılık', function () {
  var denemeler = [0.005, 0.01, 0.015, 0.02, 0.1, 0.35, 0.755, 1, 1.25, 3, 19, 20, 25];
  for (var i = 0; i < denemeler.length; i++) {
    var kg = denemeler[i];
    var metin = U.miktarMetniYaz(kg);
    var okunan = U.miktarOku(metin);
    assert.ok(okunan.gecerli, kg + ' -> "' + metin + '" okunamadı');
    yakin(okunan.kg, kg, 1e-6);
  }
});

t('ustUsteTartimHesapla: ardışık farklar ve küçülen okuma uyarısı', function () {
  var r1 = U.ustUsteTartimHesapla(['0,350', '0,600', '1,000']);
  assert.strictEqual(r1[0].uyari, false);
  yakin(r1[0].kg, 0.35);
  assert.strictEqual(r1[1].uyari, false);
  yakin(r1[1].kg, 0.25);
  assert.strictEqual(r1[2].uyari, false);
  yakin(r1[2].kg, 0.40);

  // Gram tam sayılarıyla üst üste tartım
  var r2 = U.ustUsteTartimHesapla(['350', '600']);
  yakin(r2[0].kg, 0.35);
  yakin(r2[1].kg, 0.25);

  // Önceki okumadan küçük değer girilirse uyarır
  var r3 = U.ustUsteTartimHesapla(['0,600', '0,400']);
  assert.strictEqual(r3[0].uyari, false);
  assert.strictEqual(r3[1].uyari, true);
  assert.strictEqual(r3[1].kg, 0);
  assert.ok(/küçük/.test(r3[1].hataMesaji));
});

t('yedekDogrula: geçerli yedek özeti ve hatalı yedek reddi', function () {
  var urunler = [];
  for (var i = 0; i < 15; i++) {
    urunler.push({ id: 'u' + i, ad: 'Örnek Ürün ' + i, fiyat: null, maliyet: null });
  }
  var kayitlilar = [
    { id: 'k1', ad: 'Karışım 1', satirlar: [{ urunId: 'u0', ad: 'Örnek Ürün 0', kg: 0.5 }] },
    { id: 'k2', ad: 'Karışım 2', satirlar: [{ urunId: 'u1', ad: 'Örnek Ürün 1', kg: 0.5 }] },
    { id: 'k3', ad: 'Karışım 3', satirlar: [{ urunId: 'u2', ad: 'Örnek Ürün 2', kg: 0.5 }] },
    { id: 'k4', ad: 'Karışım 4', satirlar: [{ urunId: 'u3', ad: 'Örnek Ürün 3', kg: 0.5 }] }
  ];
  var sonuc = U.yedekDogrula(JSON.stringify({
    surum: 1,
    urunler: urunler,
    kayitlilar: kayitlilar,
    ayarlar: { dukkanAdi: 'Örnek Dükkân', tartiAdimiG: 10, tutarYuvarlama: 5 }
  }));

  assert.strictEqual(sonuc.gecerli, true);
  assert.strictEqual(sonuc.urunSayisi, 15);
  assert.strictEqual(sonuc.kokteylSayisi, 4);
  assert.strictEqual(sonuc.ozetMetin, '15 ürün, 4 kokteyl, mevcut veriler değişecek.');
  assert.strictEqual(sonuc.veri.ayarlar.tutarYuvarlama, 5);

  // Hatalı JSON
  assert.strictEqual(U.yedekDogrula('{bozuk').gecerli, false);
  // Ürün listesi yok
  assert.strictEqual(U.yedekDogrula('{}').gecerli, false);
  // Negatif fiyat
  assert.strictEqual(U.yedekDogrula({ urunler: [{ ad: 'X', fiyat: -10 }] }).gecerli, false);
});

t('kayitliKokteylCoz: eski fiyatı değil güncel liste fiyatını kullanır', function () {
  // Örnek test fiyatlarıdır
  var guncelListe = [
    { id: 'u_kaju', ad: 'Kaju', fiyat: 950, maliyet: 750 },
    { id: 'u_badem', ad: 'Badem içi', fiyat: 700, maliyet: 550 }
  ];
  var kayit = {
    ad: 'Özel Karışım',
    satirlar: [
      { urunId: 'u_kaju', ad: 'Kaju', kg: 0.5, fiyat: 800 }, // eski fiyat yok sayılmalı
      { urunId: 'u_badem', ad: 'Badem içi', kg: 0.5 }
    ]
  };
  var cozulmus = U.kayitliKokteylCoz(kayit, guncelListe);
  assert.strictEqual(cozulmus[0].fiyat, 950);
  assert.strictEqual(cozulmus[0].maliyet, 750);
  assert.strictEqual(cozulmus[1].fiyat, 700);
});

t('fisMetniOlustur: maliyet ve kâr hiçbir zaman metne girmez', function () {
  // Örnek test fiyatlarıdır
  var metin = U.fisMetniOlustur({
    dukkanAdi: 'Örnek Dükkân',
    tarihMetin: '16.12.2026 18:15',
    satirlar: [
      { ad: 'Fındık içi', kg: 0.5, fiyat: 600, maliyet: 450 },
      { ad: 'Badem içi', kg: 0.5, fiyat: 700, maliyet: 520 }
    ],
    tutarYuvarlama: 0
  });
  assert.ok(metin.indexOf('Örnek Dükkân') >= 0);
  assert.ok(metin.indexOf('Fındık içi: 500 g') >= 0);
  assert.ok(metin.indexOf('Bilgi fişidir, mali değeri yoktur.') >= 0);
  assert.strictEqual(metin.indexOf('450'), -1);
  assert.strictEqual(metin.indexOf('520'), -1);
  assert.strictEqual(metin.toLowerCase().indexOf('maliyet'), -1);
  assert.strictEqual(metin.toLowerCase().indexOf('kâr'), -1);
});

t('boş satır (ürünsüz ya da miktarsız): odaklama, kayıt, fiş ve kopyalanan metin', function () {
  // 1. Yeni kokteyldeki boş satır varken bosSatirIndeksiBul o satırı bulur
  assert.strictEqual(U.bosSatirIndeksiBul([{ ad: '', kg: 0, miktarMetin: '' }]), 0);
  assert.strictEqual(U.bosSatirIndeksiBul([
    { ad: 'Badem içi', kg: 0.3, miktarMetin: '300' },
    { ad: '  ', kg: 0, miktarMetin: '' }
  ]), 1);
  assert.strictEqual(U.bosSatirIndeksiBul([
    { ad: 'Badem içi', kg: 0.3, miktarMetin: '300' }
  ]), -1);

  // 2. Ürünsüz ya da miktarsız satırlar kayıtta, fişte ve kopyalanan metinde yer almaz (örnek fiyatlarla)
  var karisikSatirlar = [
    { urunId: 'u1', ad: 'Fındık içi', kg: 0.5, fiyat: 600 }, // geçerli
    { urunId: 'u2', ad: 'Kaju', kg: 0, fiyat: 900 },         // miktarsız -> elenmeli
    { urunId: null, ad: '', kg: 0.25, fiyat: 500 },          // ürünsüz -> elenmeli
    { urunId: null, ad: '   ', kg: 0.4, fiyat: 400 },        // yalnız boşluk ad -> elenmeli
    { urunId: null, ad: '', kg: 0, fiyat: null },            // tamamen boş -> elenmeli
    { urunId: 'u3', ad: 'Leblebi', kg: 0.2, fiyat: 200 }     // geçerli
  ];

  var kayitlik = U.kayitSatirlariHazirla(karisikSatirlar);
  assert.strictEqual(kayitlik.length, 2);
  assert.strictEqual(kayitlik[0].ad, 'Fındık içi');
  assert.strictEqual(kayitlik[1].ad, 'Leblebi');

  var fislik = U.gecerliKokteylSatirlariFiltrele(karisikSatirlar);
  assert.strictEqual(fislik.length, 2);

  var kopyaMetin = U.fisMetniOlustur({
    dukkanAdi: 'Örnek Dükkân',
    tarihMetin: '16.12.2026 18:45',
    satirlar: karisikSatirlar
  });
  assert.ok(kopyaMetin.indexOf('Fındık içi: 500 g') >= 0);
  assert.ok(kopyaMetin.indexOf('Leblebi: 200 g') >= 0);
  assert.strictEqual(kopyaMetin.indexOf('Kaju'), -1);
  assert.strictEqual(kopyaMetin.indexOf('250 g'), -1);
  assert.strictEqual(kopyaMetin.indexOf('400 g'), -1);
  assert.strictEqual(kopyaMetin.indexOf('Ürün '), -1);
  assert.ok(kopyaMetin.indexOf('Toplam Kilo: 700 g') >= 0);
});

t('fiyatEskiMi ve patronZamanAsimiKontrol ve Türkçe arama', function () {
  var simdi = Date.parse('2026-12-16T12:00:00Z');
  assert.strictEqual(U.fiyatEskiMi('2026-12-01T12:00:00Z', simdi), false);
  assert.strictEqual(U.fiyatEskiMi('2026-11-10T12:00:00Z', simdi), true);
  assert.strictEqual(U.fiyatEskiMi(null, simdi), false);

  assert.strictEqual(U.patronZamanAsimiKontrol(1000, 1000 + 9 * 60 * 1000), false);
  assert.strictEqual(U.patronZamanAsimiKontrol(1000, 1000 + 10 * 60 * 1000), true);

  assert.strictEqual(U.aramaEslesirMi('Fındık içi (kavrulmuş)', 'FINDIK'), true);
  assert.strictEqual(U.aramaEslesirMi('Fındık içi (kavrulmuş)', 'findik ici'), true);
  assert.strictEqual(U.aramaEslesirMi('Badem içi', 'İÇİ'), true);
});

console.log('\n' + gecti + ' uygulama testi geçti.');
