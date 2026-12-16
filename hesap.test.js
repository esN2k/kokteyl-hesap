// Çalıştırma: node hesap.test.js   (ek paket gerekmez)
var assert = require('assert');
var H = require('./hesap.js');
var gecti = 0;
function t(ad, f) { f(); gecti++; console.log('✓ ' + ad); }
function yakin(a, b, tol) { assert.ok(Math.abs(a - b) <= (tol || 1e-6), a + ' ≈ ' + b); }

// Örnek fiyatlar uydurmadır, gerçek dükkân fiyatı değildir.
var karisim = [
  { ad: 'Fındık iç', kg: 0.5, fiyat: 600, maliyet: 480 },
  { ad: 'Badem', kg: 0.3, fiyat: 700, maliyet: 560 },
  { ad: 'Leblebi', kg: 0.2, fiyat: 200, maliyet: 140 }
];

t('sayı okuma (Türkçe virgül, binlik nokta)', function () {
  assert.strictEqual(H.sayiOku('12,5'), 12.5);
  assert.strictEqual(H.sayiOku('1.250,75'), 1250.75);
  assert.strictEqual(H.sayiOku('1.250'), 1250);
  assert.strictEqual(H.sayiOku('0.25'), 0.25);
  assert.strictEqual(H.sayiOku(' 300 TL'), 300);
  assert.ok(isNaN(H.sayiOku('')));
  assert.ok(isNaN(H.sayiOku('abc')));
});

t('ağırlıklı kg fiyatı ve kâr', function () {
  var o = H.ozet(karisim);
  yakin(o.toplamKg, 1);
  yakin(o.toplamTutar, 300 + 210 + 40);
  yakin(o.kgFiyati, 550);
  yakin(o.toplamMaliyet, 240 + 168 + 28);
  yakin(o.kar, 550 - 436);
  assert.strictEqual(o.maliyetEksik, false);
});

t('maliyet eksikse kâr hesaplanmaz', function () {
  var o = H.ozet([{ ad: 'A', kg: 1, fiyat: 100 }]);
  assert.strictEqual(o.maliyetEksik, true);
  assert.strictEqual(o.kar, undefined);
});

t('tutar yuvarlama', function () {
  assert.strictEqual(H.tutarYuvarla(552.4, 5), 550);
  assert.strictEqual(H.tutarYuvarla(552.6, 5, 'yukari'), 555);
  assert.strictEqual(H.tutarYuvarla(559, 10, 'asagi'), 550);
});

t('bütçeye göre kg', function () {
  yakin(H.butceyeGoreKg(karisim, 1100), 2);
});

t('gram yuvarlama toplamı korur', function () {
  var r = H.miktarYuvarla([0.333, 0.333, 0.334], 0.05);
  yakin(r[0] + r[1] + r[2], 1, 1e-9);
  r.forEach(function (x) { yakin(Math.round(x / 0.05) * 0.05, x, 1e-9); });
});

t('hedef fiyat: toplam kilo sabit, hedef tutar', function () {
  var s = H.hedefFiyataGoreOner({ satirlar: karisim, hedefKgFiyati: 500 });
  assert.ok(s.tamam, s.mesaj);
  yakin(s.ozet.toplamKg, 1);
  yakin(s.ozet.kgFiyati, 500, 1e-4);
  s.kglar.forEach(function (x) { assert.ok(x >= 0); });
});

t('hedef fiyat: kilitli ürün değişmez', function () {
  var k = karisim.map(function (x) { return Object.assign({}, x); });
  k[1].kilitli = true;
  var s = H.hedefFiyataGoreOner({ satirlar: k, hedefKgFiyati: 520 });
  assert.ok(s.tamam, s.mesaj);
  yakin(s.kglar[1], 0.3);
  yakin(s.ozet.kgFiyati, 520, 1e-4);
});

t('hedef fiyat: min/max sınırına uyar', function () {
  var k = karisim.map(function (x) { return Object.assign({}, x); });
  k[2].maxKg = 0.25; // leblebi en çok 250 g
  var s = H.hedefFiyataGoreOner({ satirlar: k, hedefKgFiyati: 510 });
  assert.ok(s.tamam, s.mesaj);
  assert.ok(s.kglar[2] <= 0.25 + 1e-9);
  yakin(s.ozet.kgFiyati, 510, 1e-4);
});

t('hedef fiyat: ulaşılamazsa aralığı söyler', function () {
  var s = H.hedefFiyataGoreOner({ satirlar: karisim, hedefKgFiyati: 150 });
  assert.strictEqual(s.tamam, false);
  yakin(s.ulasilabilirMin, 200);
  yakin(s.ulasilabilirMax, 700);
});

t('hedef fiyat: yeni toplam kilo ve 50 g adım', function () {
  var s = H.hedefFiyataGoreOner({ satirlar: karisim, hedefKgFiyati: 500, toplamKg: 2, adimKg: 0.05 });
  assert.ok(s.tamam, s.mesaj);
  yakin(s.ozet.toplamKg, 2, 1e-9);
  assert.ok(Math.abs(s.ozet.kgFiyati - 500) < 5, 'yuvarlama sapması makul: ' + s.ozet.kgFiyati);
});

t('hedef fiyat: fiyatı eksik satır uyarısı', function () {
  var s = H.hedefFiyataGoreOner({ satirlar: [{ ad: 'X', kg: 1, fiyat: '' }, { ad: 'Y', kg: 1, fiyat: 100 }], hedefKgFiyati: 90 });
  assert.strictEqual(s.tamam, false);
  assert.ok(/fiyat eksik/.test(s.mesaj));
});

t('hedef fiyat: zorlu sınırlar (rastgele 300 deneme, hep uygun çözüm)', function () {
  for (var d = 0; d < 300; d++) {
    var n = 2 + Math.floor(Math.random() * 6), sat = [];
    for (var i = 0; i < n; i++) {
      var r = { ad: 'U' + i, kg: Math.random(), fiyat: 100 + Math.random() * 900 };
      if (Math.random() < 0.3) r.maxKg = Math.random() * 0.6;
      if (Math.random() < 0.2) r.minKg = Math.random() * 0.1;
      sat.push(r);
    }
    var T = 100 + Math.random() * 900;
    var s = H.hedefFiyataGoreOner({ satirlar: sat, hedefKgFiyati: T });
    if (s.tamam) {
      yakin(s.ozet.kgFiyati, T, 1e-3);
      var W = H.ozet(sat).toplamKg;
      yakin(s.ozet.toplamKg, W, 1e-6);
      s.kglar.forEach(function (x, ii) {
        assert.ok(x >= (sat[ii].minKg || 0) - 1e-6);
        if (sat[ii].maxKg !== undefined) assert.ok(x <= sat[ii].maxKg + 1e-6);
      });
    }
  }
});

t('50 g adımda yuvarlama sonrası hedefe yaklaşır', function () {
  var s = H.hedefFiyataGoreOner({ satirlar: karisim, hedefKgFiyati: 500, adimKg: 0.05 });
  assert.ok(s.tamam, s.mesaj);
  yakin(s.ozet.toplamKg, 1, 1e-9);
  yakin(s.ozet.kgFiyati, 500, 0.01);
});

t('10 g adım, rastgele 200 deneme: toplam ve sınırlar korunur', function () {
  for (var d = 0; d < 200; d++) {
    var n = 2 + Math.floor(Math.random() * 5), sat = [];
    for (var i = 0; i < n; i++) {
      var r = { ad: 'U' + i, kg: Math.round(Math.random() * 50) / 100 + 0.05, fiyat: Math.round(100 + Math.random() * 900) };
      if (Math.random() < 0.3) r.maxKg = 0.5;
      sat.push(r);
    }
    var W = H.ozet(sat).toplamKg;
    var s = H.hedefFiyataGoreOner({ satirlar: sat, hedefKgFiyati: 100 + Math.random() * 900, adimKg: 0.01 });
    if (s.tamam) {
      yakin(s.ozet.toplamKg, W, 1e-6);
      s.kglar.forEach(function (x, ii) {
        assert.ok(x >= -1e-9);
        if (sat[ii].maxKg !== undefined) assert.ok(x <= sat[ii].maxKg + 1e-6, x + ' > max');
      });
    }
  }
});

console.log('\n' + gecti + ' test geçti.');
