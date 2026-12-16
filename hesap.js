/*
 * Kokteyl hesap çekirdeği
 * Saf hesap fonksiyonları: ekrana, depoya dokunmaz.
 * Sözdizimi bilerek eski tutuldu (ES2017: ?. ve ?? yok, modül yok),
 * böylece Windows 7'deki Chrome 109 / Firefox 115 ESR ve daha eski
 * tarayıcılarda da çalışır. index.html içine <script> olarak gömülebilir.
 *
 * Birimler: miktar kg, fiyat TL/kg, tutar TL.
 */
(function (kok) {
  'use strict';

  var EPS = 1e-9;

  // "12,5" "1.250,75" "1250.75" " 3 " -> sayı. Boş/geçersiz -> NaN
  function sayiOku(metin) {
    if (typeof metin === 'number') return metin;
    if (metin === null || metin === undefined) return NaN;
    var s = String(metin).trim().replace(/\s/g, '').replace(/tl$/i, '');
    if (s === '') return NaN;
    if (s.indexOf(',') >= 0) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, ''); // 1.250 -> 1250
    }
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  function tlYaz(n) {
    if (!isFinite(n)) return '-';
    return n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' TL';
  }

  function kgYaz(kg) {
    if (!isFinite(kg)) return '-';
    if (Math.abs(kg) < 1) return Math.round(kg * 1000) + ' g';
    return kg.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 3 }) + ' kg';
  }

  /*
   * satirlar: [{ ad, kg, fiyat, maliyet? }]
   * Döner: toplamKg, toplamTutar, kgFiyati, ve maliyet girilmişse
   * toplamMaliyet, kar, karYuzde (satışa göre), maliyetEksik
   */
  function ozet(satirlar) {
    var kg = 0, tutar = 0, maliyet = 0, maliyetEksik = false;
    for (var i = 0; i < satirlar.length; i++) {
      var s = satirlar[i];
      var m = Number(s.kg) || 0, f = Number(s.fiyat) || 0;
      if (m <= 0) continue;
      kg += m;
      tutar += m * f;
      if (s.maliyet === undefined || s.maliyet === null || !isFinite(Number(s.maliyet)) || s.maliyet === '') {
        maliyetEksik = true;
      } else {
        maliyet += m * Number(s.maliyet);
      }
    }
    var sonuc = {
      toplamKg: kg,
      toplamTutar: tutar,
      kgFiyati: kg > EPS ? tutar / kg : 0,
      maliyetEksik: maliyetEksik
    };
    if (!maliyetEksik && kg > EPS) {
      sonuc.toplamMaliyet = maliyet;
      sonuc.kar = tutar - maliyet;
      sonuc.karYuzde = tutar > EPS ? (tutar - maliyet) / tutar * 100 : 0;
    }
    return sonuc;
  }

  // Tutarı adıma yuvarla. yon: 'yakin' | 'asagi' | 'yukari'
  function tutarYuvarla(tutar, adim, yon) {
    if (!adim || adim <= 0) return tutar;
    var k = tutar / adim;
    if (yon === 'asagi') k = Math.floor(k + EPS);
    else if (yon === 'yukari') k = Math.ceil(k - EPS);
    else k = Math.round(k);
    return Math.round(k * adim * 100) / 100;
  }

  // Bütçeye göre: karışım oranları sabit, kaç kg alınır
  function butceyeGoreKg(satirlar, butceTL) {
    var o = ozet(satirlar);
    if (o.kgFiyati <= EPS) return 0;
    return butceTL / o.kgFiyati;
  }

  // Oranları koruyarak toplam kiloyu değiştir
  function olcekle(satirlar, yeniToplamKg) {
    var o = ozet(satirlar);
    var k = o.toplamKg > EPS ? yeniToplamKg / o.toplamKg : 0;
    return satirlar.map(function (s) {
      var y = {}; for (var a in s) y[a] = s[a];
      y.kg = (Number(s.kg) || 0) * k;
      return y;
    });
  }

  /*
   * Miktarları adıma (ör. 0.05 kg = 50 g) yuvarlar, toplam kiloyu korur
   * (en büyük kalan yöntemi). kilitli satırlar ve adım katı olmayan toplam
   * için toplam bir adım kadar sapabilir.
   */
  function miktarYuvarla(kglar, adim, kilitli) {
    if (!adim || adim <= 0) return kglar.slice();
    kilitli = kilitli || [];
    var toplam = 0, i;
    for (i = 0; i < kglar.length; i++) toplam += kglar[i];
    var sonuc = [], kalanlar = [], yuvToplam = 0;
    for (i = 0; i < kglar.length; i++) {
      if (kilitli[i]) { sonuc.push(kglar[i]); yuvToplam += kglar[i]; continue; }
      var alt = Math.floor(kglar[i] / adim + EPS) * adim;
      sonuc.push(alt);
      yuvToplam += alt;
      kalanlar.push({ i: i, kalan: kglar[i] - alt });
    }
    var eksikAdim = Math.round((toplam - yuvToplam) / adim);
    kalanlar.sort(function (a, b) { return b.kalan - a.kalan; });
    for (var j = 0; j < kalanlar.length && eksikAdim > 0; j++, eksikAdim--) {
      sonuc[kalanlar[j].i] += adim;
    }
    return sonuc.map(function (x) { return Math.round(x * 1000) / 1000; });
  }

  // Sınırlar içinde ulaşılabilecek en düşük ve en yüksek kg fiyatı
  // (serbest satırlar için). R: serbest satırlara düşen kg.
  function ucNokta(fiyat, alt, ust, R, enUcuzOnce) {
    var n = fiyat.length, x = alt.slice(), kalan = R, i;
    for (i = 0; i < n; i++) kalan -= alt[i];
    var sira = [];
    for (i = 0; i < n; i++) sira.push(i);
    sira.sort(function (a, b) { return enUcuzOnce ? fiyat[a] - fiyat[b] : fiyat[b] - fiyat[a]; });
    for (var k = 0; k < sira.length && kalan > EPS; k++) {
      var j = sira[k];
      var ekle = Math.min(ust[j] - x[j], kalan);
      x[j] += ekle; kalan -= ekle;
    }
    return x;
  }

  function carpimTop(a, b) { var t = 0; for (var i = 0; i < a.length; i++) t += a[i] * b[i]; return t; }
  function top(a) { var t = 0; for (var i = 0; i < a.length; i++) t += a[i]; return t; }

  /*
   * HEDEF FİYATA GÖRE KARIŞIM ÖNERİSİ
   * girdi = {
   *   satirlar: [{ ad, kg, fiyat, kilitli?, minKg?, maxKg? }],
   *   hedefKgFiyati: sayı,
   *   toplamKg?: sayı (verilmezse mevcut toplam korunur),
   *   adimKg?: sayı (ör. 0.05; verilmezse yuvarlama yok)
   * }
   * Yöntem: kilitli satırlar aynen kalır. Serbest satırlar, mevcut
   * oranlara EN YAKIN (karesel sapma en az) olacak şekilde, toplam kilo
   * ve hedef fiyat tutacak biçimde ayarlanır; min/max sınırlarına uyulur.
   * Döner: { tamam, mesaj, kglar, ozet, ulasilabilirMin, ulasilabilirMax }
   */
  function hedefFiyataGoreOner(girdi) {
    var satirlar = girdi.satirlar || [];
    var T = Number(girdi.hedefKgFiyati);
    var mevcut = ozet(satirlar);
    var W = girdi.toplamKg ? Number(girdi.toplamKg) : mevcut.toplamKg;
    var n = satirlar.length, i;
    var sonuc = { tamam: false, mesaj: '', kglar: satirlar.map(function (s) { return Number(s.kg) || 0; }) };

    if (!(T > 0)) { sonuc.mesaj = 'Hedef kg fiyatını girin.'; return sonuc; }
    if (!(W > 0)) { sonuc.mesaj = 'Toplam kilo sıfır. Önce miktar girin.'; return sonuc; }

    var serbest = [], kilitKg = 0, kilitTutar = 0;
    for (i = 0; i < n; i++) {
      var s = satirlar[i];
      if (!(Number(s.fiyat) > 0)) { sonuc.mesaj = '"' + (s.ad || ('Satır ' + (i + 1))) + '" için fiyat eksik.'; return sonuc; }
      if (s.kilitli) { kilitKg += Number(s.kg) || 0; kilitTutar += (Number(s.kg) || 0) * Number(s.fiyat); }
      else serbest.push(i);
    }
    var R = W - kilitKg;          // serbest satırlara düşen kg
    var C = T * W - kilitTutar;   // serbest satırlara düşen tutar
    if (serbest.length === 0) { sonuc.mesaj = 'Bütün ürünler kilitli. Değişebilecek en az bir ürünün kilidini açın.'; return sonuc; }
    if (R < -EPS) { sonuc.mesaj = 'Kilitli ürünler toplam kiloyu aşıyor.'; return sonuc; }

    var p = [], y = [], alt = [], ust = [], x0top = 0;
    for (i = 0; i < serbest.length; i++) {
      var sr = satirlar[serbest[i]];
      p.push(Number(sr.fiyat));
      var mk = Number(sr.kg) || 0;
      y.push(mk); x0top += mk;
      var lo = sr.minKg !== undefined && sr.minKg !== null && sr.minKg !== '' ? Number(sr.minKg) : 0;
      var hi = sr.maxKg !== undefined && sr.maxKg !== null && sr.maxKg !== '' ? Number(sr.maxKg) : R;
      alt.push(Math.max(0, lo)); ust.push(Math.min(R, hi));
    }
    // mevcut oranları R'ye ölçekle (hepsi 0 ise eşit dağıt)
    for (i = 0; i < y.length; i++) y[i] = x0top > EPS ? y[i] * R / x0top : R / y.length;

    for (i = 0; i < alt.length; i++) {
      if (alt[i] > ust[i] + EPS) {
        sonuc.mesaj = '"' + (satirlar[serbest[i]].ad || ('Satır ' + (serbest[i] + 1))) + '" için en az miktar, en çok miktardan büyük (ya da toplam kiloyu aşıyor).';
        return sonuc;
      }
    }
    if (top(alt) > R + EPS || top(ust) < R - EPS) {
      sonuc.mesaj = 'En az / en çok sınırları toplam kiloyla uyuşmuyor.';
      return sonuc;
    }
    var xMin = ucNokta(p, alt, ust, R, true), xMax = ucNokta(p, alt, ust, R, false);
    var Cmin = carpimTop(p, xMin), Cmax = carpimTop(p, xMax);
    sonuc.ulasilabilirMin = (Cmin + kilitTutar) / W;
    sonuc.ulasilabilirMax = (Cmax + kilitTutar) / W;
    if (C < Cmin - 1e-6 || C > Cmax + 1e-6) {
      sonuc.mesaj = 'Bu ürünlerle hedef tutmuyor. Ulaşılabilecek aralık: ' +
        tlYaz(sonuc.ulasilabilirMin) + ' ile ' + tlYaz(sonuc.ulasilabilirMax) + ' arası (kg).';
      return sonuc;
    }

    // Aktif küme: x = y + a + b*p (sabitlenmeyenler için), sınır aşanları sabitle
    var x = y.slice(), sabit = y.map(function () { return false; });
    for (var tur = 0; tur <= p.length; tur++) {
      var Rk = R, Ck = C, idx = [];
      for (i = 0; i < p.length; i++) {
        if (sabit[i]) { Rk -= x[i]; Ck -= x[i] * p[i]; } else idx.push(i);
      }
      if (idx.length === 0) break;
      var m = idx.length, Sp = 0, Spp = 0, Sy = 0, Spy = 0;
      for (var k = 0; k < m; k++) { var j = idx[k]; Sp += p[j]; Spp += p[j] * p[j]; Sy += y[j]; Spy += p[j] * y[j]; }
      // m*a + Sp*b = Rk - Sy ; Sp*a + Spp*b = Ck - Spy
      var det = m * Spp - Sp * Sp, a, b;
      if (Math.abs(det) < 1e-9) { a = (Rk - Sy) / m; b = 0; }
      else { a = ((Rk - Sy) * Spp - Sp * (Ck - Spy)) / det; b = (m * (Ck - Spy) - Sp * (Rk - Sy)) / det; }
      var ihlal = false;
      for (k = 0; k < m; k++) {
        j = idx[k];
        x[j] = y[j] + a + b * p[j];
        if (x[j] < alt[j] - EPS) { x[j] = alt[j]; sabit[j] = true; ihlal = true; }
        else if (x[j] > ust[j] + EPS) { x[j] = ust[j]; sabit[j] = true; ihlal = true; }
      }
      if (!ihlal) break;
    }
    // Doğrulama; tutmazsa iki uç çözüm arasında doğrusal geçiş (her zaman uygun)
    if (Math.abs(top(x) - R) > 1e-6 || Math.abs(carpimTop(p, x) - C) > 1e-4) {
      var t = Math.abs(Cmax - Cmin) < EPS ? 0 : (C - Cmin) / (Cmax - Cmin);
      for (i = 0; i < p.length; i++) x[i] = (1 - t) * xMin[i] + t * xMax[i];
    }

    var kglar = sonuc.kglar.slice();
    for (i = 0; i < serbest.length; i++) kglar[serbest[i]] = Math.max(0, x[i]);
    if (girdi.adimKg) {
      var adim = Number(girdi.adimKg);
      kglar = miktarYuvarla(kglar, adim, satirlar.map(function (s) { return !!s.kilitli; }));
      // Yuvarlama sonrası: serbest ürünler arasında bir adım kaydırarak
      // hedefe yaklaş (her kaydırma kg fiyatını en az 0,01 TL iyileştirmeli)
      var fiyatlar = satirlar.map(function (s) { return Number(s.fiyat); });
      var hedefTutar = T * W;
      for (var dongu = 0; dongu < 200; dongu++) {
        var simdi = Math.abs(carpimTop(fiyatlar, kglar) - hedefTutar), enIyi = null;
        for (var a1 = 0; a1 < serbest.length; a1++) {
          for (var b1 = 0; b1 < serbest.length; b1++) {
            if (a1 === b1) continue;
            var ki = serbest[a1], kj = serbest[b1];
            if (kglar[ki] - adim < alt[a1] - EPS || kglar[kj] + adim > ust[b1] + EPS) continue;
            var fark = Math.abs(carpimTop(fiyatlar, kglar) + adim * (fiyatlar[kj] - fiyatlar[ki]) - hedefTutar);
            if (fark < simdi - 0.01 * W && (!enIyi || fark < enIyi.fark)) enIyi = { i: ki, j: kj, fark: fark };
          }
        }
        if (!enIyi) break;
        kglar[enIyi.i] = Math.round((kglar[enIyi.i] - adim) * 1000) / 1000;
        kglar[enIyi.j] = Math.round((kglar[enIyi.j] + adim) * 1000) / 1000;
      }
    }
    var yeni = satirlar.map(function (s, ii) { var c = {}; for (var a2 in s) c[a2] = s[a2]; c.kg = kglar[ii]; return c; });
    sonuc.kglar = kglar;
    sonuc.ozet = ozet(yeni);
    sonuc.tamam = true;
    sonuc.mesaj = Math.abs(sonuc.ozet.kgFiyati - T) < 0.005 ? 'Hedef tuttu.' :
      'Gram yuvarlaması yüzünden kg fiyatı ' + tlYaz(sonuc.ozet.kgFiyati) + ' çıktı.';
    return sonuc;
  }

  kok.sayiOku = sayiOku;
  kok.tlYaz = tlYaz;
  kok.kgYaz = kgYaz;
  kok.ozet = ozet;
  kok.tutarYuvarla = tutarYuvarla;
  kok.butceyeGoreKg = butceyeGoreKg;
  kok.olcekle = olcekle;
  kok.miktarYuvarla = miktarYuvarla;
  kok.hedefFiyataGoreOner = hedefFiyataGoreOner;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.KokteylHesap = {}));
