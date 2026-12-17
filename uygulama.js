/*
 * Kokteyl Hesaplayıcı Uygulama Mantığı
 * Sözdizimi: ES2017 uyumlu (yalnız klasik fonksiyon ve var kullanıldı).
 * Dış istek, çerçeve veya modül yükleyici yoktur.
 */
(function (genel) {
  'use strict';

  var H = (typeof window !== 'undefined' && window.KokteylHesap)
    ? window.KokteylHesap
    : (typeof require === 'function' ? require('./hesap.js') : null);

  var DEPO_ANAHTAR = {
    URUNLER: 'kokteyl.v1.urunler',
    KAYITLILAR: 'kokteyl.v1.kayitlilar',
    AYARLAR: 'kokteyl.v1.ayarlar',
    AKTIF: 'kokteyl.v1.aktif'
  };

  var PATRON_ZAMAN_ASIMI_MS = 10 * 60 * 1000; // 10 dakika
  var ESKI_FIYAT_SURE_MS = 30 * 24 * 60 * 60 * 1000; // 30 gün

  // ornek_urunler.json içeriği (file:// altında çalışması için doğrudan gömülüdür; fiyatlar bilerek boştur)
  var ORNEK_URUNLER = [
    { ad: 'Fındık içi (çiğ)', fiyat: null, maliyet: null },
    { ad: 'Fındık içi (kavrulmuş)', fiyat: null, maliyet: null },
    { ad: 'Badem içi', fiyat: null, maliyet: null },
    { ad: 'Ceviz içi', fiyat: null, maliyet: null },
    { ad: 'Kaju', fiyat: null, maliyet: null },
    { ad: 'Antep fıstığı', fiyat: null, maliyet: null },
    { ad: 'Yer fıstığı', fiyat: null, maliyet: null },
    { ad: 'Leblebi (sarı)', fiyat: null, maliyet: null },
    { ad: 'Leblebi (beyaz)', fiyat: null, maliyet: null },
    { ad: 'Kabak çekirdeği', fiyat: null, maliyet: null },
    { ad: 'Ay çekirdeği', fiyat: null, maliyet: null },
    { ad: 'Kuru üzüm', fiyat: null, maliyet: null },
    { ad: 'Kuru kayısı', fiyat: null, maliyet: null },
    { ad: 'Kuru dut', fiyat: null, maliyet: null },
    { ad: 'Kızılcık kurusu', fiyat: null, maliyet: null }
  ];

  // =========================================================================
  // SAF MANTIK FONKSİYONLARI (Birim testlerde de doğrudan sınanır)
  // =========================================================================

  function trKucuk(metin) {
    if (metin === null || metin === undefined) return '';
    return String(metin)
      .replace(/İ/g, 'i')
      .replace(/I/g, 'ı')
      .replace(/Ş/g, 'ş')
      .replace(/Ğ/g, 'ğ')
      .replace(/Ü/g, 'ü')
      .replace(/Ö/g, 'ö')
      .replace(/Ç/g, 'ç')
      .toLowerCase();
  }

  function trAsciiKucuk(metin) {
    return trKucuk(metin)
      .replace(/ı/g, 'i')
      .replace(/ş/g, 's')
      .replace(/ğ/g, 'g')
      .replace(/ü/g, 'u')
      .replace(/ö/g, 'o')
      .replace(/ç/g, 'c');
  }

  function aramaEslesirMi(hedefMetin, aranan) {
    var a = String(aranan || '').trim();
    if (!a) return true;
    var hTr = trKucuk(hedefMetin);
    var aTr = trKucuk(a);
    if (hTr.indexOf(aTr) >= 0) return true;
    return trAsciiKucuk(hedefMetin).indexOf(trAsciiKucuk(a)) >= 0;
  }

  /*
   * Miktar okuma kuralı:
   * - Sonunda "kg" varsa: kg
   * - Sonunda "g" veya "gr" varsa: gram
   * - Birim yoksa:
   *   - Virgüllü veya noktalı sayı -> kg ("0,35" -> 0,35 kg, "1,2" -> 1,2 kg, "0.350" -> 0,35 kg)
   *   - 20 ve üstü tam sayı -> gram ("350" -> 0,35 kg)
   *   - 20'nin altındaki tam sayı -> kg ("3" -> 3 kg)
   */
  function miktarOku(metin) {
    if (metin === null || metin === undefined) {
      return { gecerli: false, bos: true, kg: 0, anlasilan: '' };
    }
    var ham = String(metin).trim();
    if (ham === '') {
      return { gecerli: false, bos: true, kg: 0, anlasilan: '' };
    }

    var birimEslesme = ham.match(/^(.*?)\s*(kg|gr|g)$/i);
    var sayiBolumu = birimEslesme ? birimEslesme[1].trim() : ham;
    var birim = birimEslesme ? birimEslesme[2].toLowerCase() : '';

    if (sayiBolumu === '') {
      return { gecerli: false, bos: false, kg: 0, anlasilan: '' };
    }

    var noktaVeyaVirgulVar = sayiBolumu.indexOf(',') >= 0 || sayiBolumu.indexOf('.') >= 0;
    var okunacak = sayiBolumu;

    // Ağırlık alanında "0.350" veya "1.250" gibi tek noktalı ifadeler binlik değil ondalık kg'dır
    if (birim !== 'g' && birim !== 'gr' && okunacak.indexOf(',') < 0 && /^\d+\.\d+$/.test(okunacak)) {
      okunacak = okunacak.replace('.', ',');
    } else if ((birim === 'g' || birim === 'gr') && okunacak.indexOf(',') < 0 && /^\d+\.\d{1,2}$/.test(okunacak)) {
      okunacak = okunacak.replace('.', ',');
    }

    var deger = H.sayiOku(okunacak);
    if (!isFinite(deger) || deger < 0) {
      return { gecerli: false, bos: false, kg: 0, anlasilan: 'Geçersiz miktar' };
    }

    var kg = 0;
    if (birim === 'kg') {
      kg = deger;
    } else if (birim === 'g' || birim === 'gr') {
      kg = deger / 1000;
    } else if (noktaVeyaVirgulVar) {
      kg = deger;
    } else if (deger >= 20) {
      kg = deger / 1000;
    } else {
      kg = deger;
    }

    kg = Math.round(kg * 1000000) / 1000000;
    return {
      gecerli: true,
      bos: false,
      kg: kg,
      anlasilan: '= ' + H.kgYaz(kg)
    };
  }

  function miktarMetniYaz(kg) {
    if (!isFinite(kg) || kg <= 0) return '';
    var yuvarlakKg = Math.round(kg * 1000) / 1000;
    if (yuvarlakKg < 1) {
      var gram = Math.round(yuvarlakKg * 1000);
      if (gram <= 0) return '';
      if (gram < 20) return gram + ' g';
      return String(gram);
    }
    var tamSayiMi = Math.abs(yuvarlakKg - Math.round(yuvarlakKg)) < 1e-6;
    if (tamSayiMi) {
      var tam = Math.round(yuvarlakKg);
      if (tam >= 20) return tam + ' kg';
      return String(tam);
    }
    return yuvarlakKg.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 3 });
  }

  function fiyatMetniYaz(n) {
    if (n === null || n === undefined || n === '' || !isFinite(Number(n))) return '';
    var s = Math.round(Number(n) * 100) / 100;
    return s.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }

  /*
   * Tamamen boş (hem ürün adı hem miktarı boş) ilk satırın dizinini döndürür.
   * "+ Ürün Satırı Ekle" tıklandığında mevcut boş satır varsa yeni satır açmak
   * yerine o satıra odaklanmak için kullanılır.
   */
  function bosSatirIndeksiBul(satirlar) {
    if (!Array.isArray(satirlar)) return -1;
    for (var i = 0; i < satirlar.length; i++) {
      var s = satirlar[i];
      if (!s) continue;
      var adBos = !s.ad || String(s.ad).trim() === '';
      var miktarBos = !((Number(s.kg) || 0) > 0) &&
        (!s.miktarMetin || String(s.miktarMetin).trim() === '') &&
        (!s.tartiMetin || String(s.tartiMetin).trim() === '');
      if (adBos && miktarBos) return i;
    }
    return -1;
  }

  /*
   * Ürünsüz YA DA miktarsız (kg <= 0) satırları eler.
   * Kayıt, fiş yazdırma ve kopyalanan metinde yalnızca ürün adı ve miktarı dolu satırlar yer alır.
   */
  function gecerliKokteylSatirlariFiltrele(satirlar) {
    if (!Array.isArray(satirlar)) return [];
    var sonuc = [];
    for (var i = 0; i < satirlar.length; i++) {
      var s = satirlar[i];
      if (!s || typeof s !== 'object') continue;
      var ad = typeof s.ad === 'string' ? s.ad.trim() : '';
      var kg = Number(s.kg) || 0;
      if (ad === '' || !(kg > 0)) continue;
      sonuc.push({
        urunId: s.urunId || null,
        ad: ad,
        kg: kg,
        fiyat: Number(s.fiyat) || 0,
        kilitli: !!s.kilitli,
        minKg: s.minKg !== undefined ? s.minKg : null,
        maxKg: s.maxKg !== undefined ? s.maxKg : null
      });
    }
    return sonuc;
  }

  function kayitSatirlariHazirla(satirlar) {
    var gecerli = gecerliKokteylSatirlariFiltrele(satirlar);
    var sonuc = [];
    for (var i = 0; i < gecerli.length; i++) {
      var g = gecerli[i];
      sonuc.push({
        urunId: g.urunId,
        ad: g.ad,
        kg: g.kg,
        kilitli: g.kilitli,
        minKg: g.minKg,
        maxKg: g.maxKg
      });
    }
    return sonuc;
  }

  /*
   * Üst üste tartım hesaplayıcı:
   * okumalar: ["0,350", "0,600", ...]
   */
  function ustUsteTartimHesapla(okumalar) {
    var sonuclar = [];
    var oncekiToplam = 0;
    for (var i = 0; i < okumalar.length; i++) {
      var okuma = miktarOku(okumalar[i]);
      if (okuma.bos) {
        sonuclar.push({
          bos: true,
          gecerli: false,
          kg: 0,
          toplamKg: oncekiToplam,
          anlasilan: '',
          uyari: false,
          hataMesaji: ''
        });
        continue;
      }
      if (!okuma.gecerli) {
        sonuclar.push({
          bos: false,
          gecerli: false,
          kg: 0,
          toplamKg: oncekiToplam,
          anlasilan: '',
          uyari: true,
          hataMesaji: 'Geçersiz tartı değeri'
        });
        continue;
      }
      if (okuma.kg + 1e-9 < oncekiToplam) {
        sonuclar.push({
          bos: false,
          gecerli: false,
          kg: 0,
          toplamKg: okuma.kg,
          anlasilan: '',
          uyari: true,
          hataMesaji: 'Önceki okumadan (' + H.kgYaz(oncekiToplam) + ') küçük değer girildi!'
        });
        continue;
      }
      var fark = Math.round((okuma.kg - oncekiToplam) * 1000000) / 1000000;
      oncekiToplam = okuma.kg;
      sonuclar.push({
        bos: false,
        gecerli: true,
        kg: fark,
        toplamKg: okuma.kg,
        anlasilan: '= ' + H.kgYaz(fark),
        uyari: false,
        hataMesaji: ''
      });
    }
    return sonuclar;
  }

  function fiyatEskiMi(guncellemeTarihi, simdiMs) {
    if (!guncellemeTarihi) return false;
    var t = Date.parse(guncellemeTarihi);
    if (!isFinite(t)) return false;
    var simdi = isFinite(simdiMs) ? simdiMs : Date.now();
    return (simdi - t) > ESKI_FIYAT_SURE_MS;
  }

  function patronZamanAsimiKontrol(sonIslemMs, simdiMs, zamanAsimiMs) {
    var limit = isFinite(zamanAsimiMs) ? zamanAsimiMs : PATRON_ZAMAN_ASIMI_MS;
    return (simdiMs - sonIslemMs) >= limit;
  }

  function varsayilanAyarlar() {
    return {
      dukkanAdi: '',
      tartiAdimiG: 10,
      tutarYuvarlama: 0,
      yuvarlamaYonu: 'yakin',
      enDusukKarYuzde: null
    };
  }

  function ayarlariTemizle(ham) {
    var v = varsayilanAyarlar();
    if (!ham || typeof ham !== 'object') return v;
    if (typeof ham.dukkanAdi === 'string' && ham.dukkanAdi.trim() !== '') {
      v.dukkanAdi = ham.dukkanAdi.trim().slice(0, 80);
    }
    var adim = Number(ham.tartiAdimiG);
    if (adim === 1 || adim === 5 || adim === 10 || adim === 50) {
      v.tartiAdimiG = adim;
    }
    var yuv = Number(ham.tutarYuvarlama);
    if (yuv === 0 || yuv === 1 || yuv === 5 || yuv === 10) {
      v.tutarYuvarlama = yuv;
    }
    if (ham.yuvarlamaYonu === 'yakin' || ham.yuvarlamaYonu === 'asagi' || ham.yuvarlamaYonu === 'yukari') {
      v.yuvarlamaYonu = ham.yuvarlamaYonu;
    }
    if (ham.enDusukKarYuzde !== null && ham.enDusukKarYuzde !== undefined && ham.enDusukKarYuzde !== '') {
      var karN = H.sayiOku(ham.enDusukKarYuzde);
      if (isFinite(karN) && karN >= 0 && karN <= 100) {
        v.enDusukKarYuzde = karN;
      }
    }
    return v;
  }

  function yedekDogrula(girdi) {
    var nesne = girdi;
    if (typeof girdi === 'string') {
      try {
        nesne = JSON.parse(girdi);
      } catch (e) {
        return { gecerli: false, hata: 'Dosya geçerli bir JSON biçiminde değil.' };
      }
    }
    if (!nesne || typeof nesne !== 'object' || Array.isArray(nesne)) {
      return { gecerli: false, hata: 'Yedek dosyası yapısı geçersiz.' };
    }
    if (!Array.isArray(nesne.urunler)) {
      return { gecerli: false, hata: 'Yedek dosyasında ürün listesi (urunler) bulunamadı.' };
    }

    var temizUrunler = [];
    for (var i = 0; i < nesne.urunler.length; i++) {
      var u = nesne.urunler[i];
      if (!u || typeof u !== 'object' || typeof u.ad !== 'string' || u.ad.trim() === '') {
        return { gecerli: false, hata: (i + 1) + '. ürünün adı eksik veya geçersiz.' };
      }
      var fiyat = null;
      if (u.fiyat !== null && u.fiyat !== undefined && u.fiyat !== '') {
        var fn = Number(u.fiyat);
        if (!isFinite(fn) || fn < 0) {
          return { gecerli: false, hata: '"' + u.ad + '" için satış fiyatı geçersiz.' };
        }
        fiyat = fn;
      }
      var maliyet = null;
      if (u.maliyet !== null && u.maliyet !== undefined && u.maliyet !== '') {
        var mn = Number(u.maliyet);
        if (!isFinite(mn) || mn < 0) {
          return { gecerli: false, hata: '"' + u.ad + '" için maliyet geçersiz.' };
        }
        maliyet = mn;
      }
      temizUrunler.push({
        id: typeof u.id === 'string' && u.id ? u.id : ('u_' + (i + 1) + '_' + Date.now()),
        ad: u.ad.trim(),
        fiyat: fiyat,
        maliyet: maliyet,
        kokteyldeGoster: u.kokteyldeGoster !== false,
        guncellemeTarihi: typeof u.guncellemeTarihi === 'string' ? u.guncellemeTarihi : null,
        kullanimSayisi: isFinite(Number(u.kullanimSayisi)) && Number(u.kullanimSayisi) > 0 ? Math.floor(Number(u.kullanimSayisi)) : 0
      });
    }

    var hamKayitlilar = Array.isArray(nesne.kayitlilar) ? nesne.kayitlilar : [];
    var temizKayitlilar = [];
    for (var j = 0; j < hamKayitlilar.length; j++) {
      var k = hamKayitlilar[j];
      if (!k || typeof k !== 'object' || typeof k.ad !== 'string' || k.ad.trim() === '' || !Array.isArray(k.satirlar)) {
        return { gecerli: false, hata: (j + 1) + '. kayıtlı kokteyl verisi geçersiz.' };
      }
      var temizSatirlar = [];
      for (var m = 0; m < k.satirlar.length; m++) {
        var s = k.satirlar[m];
        if (!s || typeof s !== 'object') continue;
        var sAd = typeof s.ad === 'string' ? s.ad.trim() : '';
        var kgN = Number(s.kg);
        if (!sAd || !isFinite(kgN) || kgN <= 0) continue;
        temizSatirlar.push({
          urunId: typeof s.urunId === 'string' ? s.urunId : null,
          ad: sAd,
          kg: kgN,
          kilitli: !!s.kilitli,
          minKg: s.minKg !== null && s.minKg !== undefined && isFinite(Number(s.minKg)) ? Number(s.minKg) : null,
          maxKg: s.maxKg !== null && s.maxKg !== undefined && isFinite(Number(s.maxKg)) ? Number(s.maxKg) : null
        });
      }
      temizKayitlilar.push({
        id: typeof k.id === 'string' && k.id ? k.id : ('k_' + (j + 1) + '_' + Date.now()),
        ad: k.ad.trim(),
        kayitTarihi: typeof k.kayitTarihi === 'string' ? k.kayitTarihi : null,
        satirlar: temizSatirlar
      });
    }

    var temizAyarlar = ayarlariTemizle(nesne.ayarlar);
    return {
      gecerli: true,
      urunSayisi: temizUrunler.length,
      kokteylSayisi: temizKayitlilar.length,
      ozetMetin: temizUrunler.length + ' ürün, ' + temizKayitlilar.length + ' kokteyl, mevcut veriler değişecek.',
      veri: {
        surum: 1,
        urunler: temizUrunler,
        kayitlilar: temizKayitlilar,
        ayarlar: temizAyarlar
      }
    };
  }

  /*
   * Kayıtlı kokteyli açarken ürün listesindeki GÜNCEL fiyat ve maliyetleri çeker.
   */
  function kayitliKokteylCoz(kayitli, urunler) {
    var satirlar = (kayitli && Array.isArray(kayitli.satirlar)) ? kayitli.satirlar : [];
    var sonuc = [];
    for (var i = 0; i < satirlar.length; i++) {
      var s = satirlar[i];
      var eslesen = null;
      var j;
      if (s.urunId) {
        for (j = 0; j < urunler.length; j++) {
          if (urunler[j].id === s.urunId) { eslesen = urunler[j]; break; }
        }
      }
      if (!eslesen && s.ad) {
        var arananAd = trKucuk(s.ad.trim());
        for (j = 0; j < urunler.length; j++) {
          if (trKucuk(urunler[j].ad.trim()) === arananAd) { eslesen = urunler[j]; break; }
        }
      }
      sonuc.push({
        urunId: eslesen ? eslesen.id : (s.urunId || null),
        ad: eslesen ? eslesen.ad : (s.ad || ''),
        kg: Number(s.kg) || 0,
        fiyat: eslesen ? eslesen.fiyat : null,
        maliyet: eslesen ? eslesen.maliyet : null,
        kilitli: !!s.kilitli,
        minKg: s.minKg !== null && s.minKg !== undefined ? s.minKg : null,
        maxKg: s.maxKg !== null && s.maxKg !== undefined ? s.maxKg : null
      });
    }
    return sonuc;
  }

  /*
   * Fiş / WhatsApp düz metin üretici.
   * KURALLAR:
   * - Ürünsüz ya da miktarsız satırlar yer almaz.
   * - Maliyet ve kâr hiçbir koşulda bu metne girmez.
   */
  function fisMetniOlustur(bilgi) {
    var dukkanAdi = (bilgi && bilgi.dukkanAdi) ? bilgi.dukkanAdi : 'Kokteyl Hesaplama';
    var tarihMetin = (bilgi && bilgi.tarihMetin) ? bilgi.tarihMetin : '';
    var satirlar = (bilgi && Array.isArray(bilgi.satirlar)) ? bilgi.satirlar : [];
    var yuvarlamaAdim = (bilgi && bilgi.tutarYuvarlama) ? Number(bilgi.tutarYuvarlama) : 0;
    var yuvarlamaYon = (bilgi && bilgi.yuvarlamaYonu) ? bilgi.yuvarlamaYonu : 'yakin';

    var gecerliSatirlar = gecerliKokteylSatirlariFiltrele(satirlar);
    var o = H.ozet(gecerliSatirlar);
    var odenecek = yuvarlamaAdim > 0 ? H.tutarYuvarla(o.toplamTutar, yuvarlamaAdim, yuvarlamaYon) : o.toplamTutar;

    var cizgiler = [];
    cizgiler.push(dukkanAdi);
    if (tarihMetin) cizgiler.push('Tarih: ' + tarihMetin);
    cizgiler.push('------------------------------');
    for (var j = 0; j < gecerliSatirlar.length; j++) {
      var gs = gecerliSatirlar[j];
      cizgiler.push(gs.ad + ': ' + H.kgYaz(gs.kg));
    }
    cizgiler.push('------------------------------');
    cizgiler.push('Toplam Kilo: ' + H.kgYaz(o.toplamKg));
    cizgiler.push('Kg Fiyatı: ' + H.tlYaz(o.kgFiyati));
    cizgiler.push('Tutar: ' + H.tlYaz(o.toplamTutar));
    if (yuvarlamaAdim > 0 && Math.abs(odenecek - o.toplamTutar) > 0.004) {
      cizgiler.push('Ödenecek Tutar: ' + H.tlYaz(odenecek));
    }
    cizgiler.push('------------------------------');
    cizgiler.push('Bilgi fişidir, mali değeri yoktur.');
    return cizgiler.join('\n');
  }

  var SafMantik = {
    trKucuk: trKucuk,
    aramaEslesirMi: aramaEslesirMi,
    miktarOku: miktarOku,
    miktarMetniYaz: miktarMetniYaz,
    fiyatMetniYaz: fiyatMetniYaz,
    bosSatirIndeksiBul: bosSatirIndeksiBul,
    gecerliKokteylSatirlariFiltrele: gecerliKokteylSatirlariFiltrele,
    kayitSatirlariHazirla: kayitSatirlariHazirla,
    ustUsteTartimHesapla: ustUsteTartimHesapla,
    fiyatEskiMi: fiyatEskiMi,
    patronZamanAsimiKontrol: patronZamanAsimiKontrol,
    yedekDogrula: yedekDogrula,
    kayitliKokteylCoz: kayitliKokteylCoz,
    fisMetniOlustur: fisMetniOlustur
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SafMantik;
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  genel.KokteylMantik = SafMantik;

  // =========================================================================
  // TARAYICI DEPOLAMA VE UYGULAMA DURUMU
  // =========================================================================

  var bellekDepo = {};
  var depoKullanilabilir = (function () {
    try {
      var denemeAnahtar = 'kokteyl.v1.__deneme__';
      window.localStorage.setItem(denemeAnahtar, '1');
      window.localStorage.removeItem(denemeAnahtar);
      return true;
    } catch (e) {
      return false;
    }
  })();

  function depoOku(anahtar) {
    try {
      var ham = depoKullanilabilir ? window.localStorage.getItem(anahtar) : bellekDepo[anahtar];
      if (!ham) return null;
      return JSON.parse(ham);
    } catch (e) {
      return null;
    }
  }

  function depoYaz(anahtar, deger) {
    var metin = JSON.stringify(deger);
    bellekDepo[anahtar] = metin;
    if (depoKullanilabilir) {
      try {
        window.localStorage.setItem(anahtar, metin);
      } catch (e) {
        depoKullanilabilir = false;
        var uyariEl = document.getElementById('depoUyari');
        if (uyariEl) uyariEl.classList.remove('gizli');
      }
    }
  }

  function kimlikUret(onek) {
    return onek + '_' + Date.now() + '_' + Math.floor(Math.random() * 1000000);
  }

  function baslangicUrunleriOlustur() {
    var liste = [];
    for (var i = 0; i < ORNEK_URUNLER.length; i++) {
      liste.push({
        id: 'urun_' + (i + 1),
        ad: ORNEK_URUNLER[i].ad,
        fiyat: ORNEK_URUNLER[i].fiyat,
        maliyet: ORNEK_URUNLER[i].maliyet,
        kokteyldeGoster: true,
        guncellemeTarihi: null,
        kullanimSayisi: 0
      });
    }
    return liste;
  }

  function bosSatirOlustur() {
    return {
      satirId: kimlikUret('s'),
      urunId: null,
      ad: '',
      miktarMetin: '',
      tartiMetin: '',
      kg: 0,
      fiyatMetin: '',
      fiyat: null,
      fiyatElleDegisti: false,
      maliyet: null,
      kilitli: false,
      sinirAcik: false,
      minMetin: '',
      maxMetin: '',
      minKg: null,
      maxKg: null
    };
  }

  var durum = {
    urunler: [],
    kayitlilar: [],
    ayarlar: varsayilanAyarlar(),
    satirlar: [],
    aktifKokteylAdi: '',
    ustUsteTartim: false,
    oneri: null,
    bekleyenYedek: null,
    patronAcik: false,
    sonIslemMs: Date.now()
  };

  var bildirimZamanlayici = null;

  function tarihSaatYaz(tarihNesnesi) {
    var d = tarihNesnesi || new Date();
    function iki(n) { return n < 10 ? '0' + n : String(n); }
    return iki(d.getDate()) + '.' + iki(d.getMonth() + 1) + '.' + d.getFullYear() +
      ' ' + iki(d.getHours()) + ':' + iki(d.getMinutes());
  }

  function kisaTarihYaz(isoMetin) {
    if (!isoMetin) return 'Fiyat girilmedi';
    var t = Date.parse(isoMetin);
    if (!isFinite(t)) return 'Fiyat girilmedi';
    var d = new Date(t);
    function iki(n) { return n < 10 ? '0' + n : String(n); }
    return iki(d.getDate()) + '.' + iki(d.getMonth() + 1) + '.' + d.getFullYear();
  }

  function verileriYukle() {
    var kayitliUrunler = depoOku(DEPO_ANAHTAR.URUNLER);
    if (Array.isArray(kayitliUrunler) && kayitliUrunler.length > 0) {
      durum.urunler = kayitliUrunler;
    } else {
      durum.urunler = baslangicUrunleriOlustur();
      depoYaz(DEPO_ANAHTAR.URUNLER, durum.urunler);
    }

    var kayitliKokteyller = depoOku(DEPO_ANAHTAR.KAYITLILAR);
    durum.kayitlilar = Array.isArray(kayitliKokteyller) ? kayitliKokteyller : [];

    var kayitliAyarlar = depoOku(DEPO_ANAHTAR.AYARLAR);
    durum.ayarlar = ayarlariTemizle(kayitliAyarlar);

    var aktif = depoOku(DEPO_ANAHTAR.AKTIF);
    if (aktif && Array.isArray(aktif.satirlar) && aktif.satirlar.length > 0) {
      durum.satirlar = aktif.satirlar;
      durum.aktifKokteylAdi = aktif.aktifKokteylAdi || '';
      durum.ustUsteTartim = !!aktif.ustUsteTartim;
    } else {
      durum.satirlar = [bosSatirOlustur()];
      durum.aktifKokteylAdi = '';
      durum.ustUsteTartim = false;
    }
  }

  function aktifKokteyliSakla() {
    depoYaz(DEPO_ANAHTAR.AKTIF, {
      satirlar: durum.satirlar,
      aktifKokteylAdi: durum.aktifKokteylAdi,
      ustUsteTartim: durum.ustUsteTartim
    });
  }

  function urunleriSakla() {
    depoYaz(DEPO_ANAHTAR.URUNLER, durum.urunler);
    eskiFiyatRozetGuncelle();
  }

  function kayitlilariSakla() {
    depoYaz(DEPO_ANAHTAR.KAYITLILAR, durum.kayitlilar);
    kayitliSayiRozetGuncelle();
  }

  function ayarlariSakla() {
    depoYaz(DEPO_ANAHTAR.AYARLAR, durum.ayarlar);
  }

  // =========================================================================
  // BİLDİRİM VE MODAL YARDIMCILARI
  // =========================================================================

  function bildirimGoster(mesaj, hataMi) {
    var cubuk = document.getElementById('bildirimCubugu');
    if (!cubuk) return;
    cubuk.textContent = mesaj;
    cubuk.classList.remove('gizli');
    if (hataMi) cubuk.classList.add('hata');
    else cubuk.classList.remove('hata');

    if (bildirimZamanlayici) clearTimeout(bildirimZamanlayici);
    bildirimZamanlayici = setTimeout(function () {
      cubuk.classList.add('gizli');
    }, 4500);
  }

  function modalKapat() {
    var arkaplan = document.getElementById('modalArkaplan');
    if (arkaplan) arkaplan.classList.add('gizli');
  }

  function modalAc(secenekler) {
    var arkaplan = document.getElementById('modalArkaplan');
    var baslikEl = document.getElementById('modalBaslik');
    var govdeEl = document.getElementById('modalGovde');
    var dugmelerEl = document.getElementById('modalDugmeler');

    baslikEl.textContent = secenekler.baslik || 'İşlem';
    govdeEl.innerHTML = '';
    dugmelerEl.innerHTML = '';

    if (secenekler.icerikEl) {
      govdeEl.appendChild(secenekler.icerikEl);
    } else if (secenekler.mesaj) {
      var p = document.createElement('p');
      p.textContent = secenekler.mesaj;
      govdeEl.appendChild(p);
    }

    var dugmeler = secenekler.dugmeler || [];
    for (var i = 0; i < dugmeler.length; i++) {
      (function (d) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dugme ' + (d.sinif || 'dugme-ikincil');
        btn.textContent = d.etiket;
        btn.addEventListener('click', function () {
          if (d.tikla) d.tikla();
        });
        dugmelerEl.appendChild(btn);
      })(dugmeler[i]);
    }

    arkaplan.classList.remove('gizli');
    if (secenekler.odakEl) {
      setTimeout(function () { secenekler.odakEl.focus(); }, 20);
    }
  }

  function onaySor(baslik, mesaj, onayEtiket, onayFonksiyonu) {
    modalAc({
      baslik: baslik,
      mesaj: mesaj,
      dugmeler: [
        {
          etiket: onayEtiket || 'Evet',
          sinif: 'dugme-ana',
          tikla: function () {
            modalKapat();
            onayFonksiyonu();
          }
        },
        {
          etiket: 'Vazgeç',
          sinif: 'dugme-ikincil',
          tikla: modalKapat
        }
      ]
    });
  }

  function metinSor(baslik, etiketMetin, varsayilanDeger, onayFonksiyonu) {
    var sarici = document.createElement('div');
    var lbl = document.createElement('label');
    lbl.textContent = etiketMetin;
    lbl.style.display = 'block';
    lbl.style.fontWeight = '700';
    lbl.style.marginBottom = '6px';

    var inp = document.createElement('input');
    inp.type = 'text';
    inp.value = varsayilanDeger || '';

    sarici.appendChild(lbl);
    sarici.appendChild(inp);

    function tamamla() {
      var v = inp.value.trim();
      if (!v) {
        inp.classList.add('hatali-girdi');
        inp.focus();
        return;
      }
      modalKapat();
      onayFonksiyonu(v);
    }

    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        tamamla();
      }
    });

    modalAc({
      baslik: baslik,
      icerikEl: sarici,
      odakEl: inp,
      dugmeler: [
        { etiket: 'Kaydet', sinif: 'dugme-ana', tikla: tamamla },
        { etiket: 'Vazgeç', sinif: 'dugme-ikincil', tikla: modalKapat }
      ]
    });
  }

  // =========================================================================
  // PATRON GÖRÜNÜMÜ VE 10 DAKİKA HAREKETSİZLİK KONTROLÜ
  // =========================================================================

  function kullaniciEtkilesimiKaydet() {
    durum.sonIslemMs = Date.now();
  }

  function patronGorunumuAyarla(acikMi) {
    durum.patronAcik = !!acikMi;
    durum.sonIslemMs = Date.now();

    var dugme = document.getElementById('patronDugme');
    var patronCubuk = document.getElementById('patronOzetCubugu');
    var patronIcerik = document.getElementById('patronOzetIcerik');
    var patronKarUyari = document.getElementById('patronKarUyari');
    var urunMaliyetBaslik = document.getElementById('urunTabloMaliyetBaslik');
    var yeniUrunMaliyetGrup = document.getElementById('yeniUrunMaliyetGrup');
    var ayarMinKarSatir = document.getElementById('ayarMinKarSatir');

    dugme.textContent = '\u25D0';
    dugme.setAttribute('title', 'Patron görünümü');
    dugme.setAttribute('aria-label', 'Patron görünümü');

    if (durum.patronAcik) {
      dugme.setAttribute('aria-pressed', 'true');
      dugme.classList.add('acik');
      patronCubuk.classList.remove('gizli');
      urunMaliyetBaslik.classList.remove('gizli');
      yeniUrunMaliyetGrup.classList.remove('gizli');
      if (ayarMinKarSatir) ayarMinKarSatir.classList.remove('gizli');
    } else {
      dugme.setAttribute('aria-pressed', 'false');
      dugme.classList.remove('acik');
      patronCubuk.classList.add('gizli');
      patronIcerik.textContent = '';
      patronKarUyari.textContent = '';
      patronKarUyari.classList.add('gizli');
      urunMaliyetBaslik.classList.add('gizli');
      yeniUrunMaliyetGrup.classList.add('gizli');
      if (ayarMinKarSatir) ayarMinKarSatir.classList.add('gizli');
    }

    urunTablosuCiz();
    ozetGuncelle();
    oneriKutusunuGuncelle();
  }

  // =========================================================================
  // ÖZET KUTUSU VE HESAPLAMALAR
  // =========================================================================

  function hesapSatirlariAl() {
    var liste = [];
    for (var i = 0; i < durum.satirlar.length; i++) {
      var s = durum.satirlar[i];
      liste.push({
        urunId: s.urunId,
        ad: s.ad ? s.ad.trim() : '',
        kg: Number(s.kg) || 0,
        fiyat: s.fiyat !== null && isFinite(Number(s.fiyat)) ? Number(s.fiyat) : 0,
        maliyet: s.maliyet !== null && s.maliyet !== undefined && s.maliyet !== '' && isFinite(Number(s.maliyet))
          ? Number(s.maliyet)
          : undefined,
        kilitli: !!s.kilitli,
        minKg: s.minKg !== null ? s.minKg : undefined,
        maxKg: s.maxKg !== null ? s.maxKg : undefined
      });
    }
    return liste;
  }

  function ozetGuncelle() {
    var o = H.ozet(hesapSatirlariAl());
    var adimTL = Number(durum.ayarlar.tutarYuvarlama) || 0;
    var yon = durum.ayarlar.yuvarlamaYonu || 'yakin';
    var odenecek = adimTL > 0 ? H.tutarYuvarla(o.toplamTutar, adimTL, yon) : o.toplamTutar;

    document.getElementById('ozetToplamKg').textContent = o.toplamKg > 0 ? H.kgYaz(o.toplamKg) : '0 g';
    // Miktarı girilmiş ama fiyatı boş satır varsa yanlış (eksik) fiyat göstermeyelim
    var fiyatEksik = false;
    for (var fe = 0; fe < durum.satirlar.length; fe++) {
      var fs = durum.satirlar[fe];
      if (Number(fs.kg) > 0 && !(Number(fs.fiyat) > 0)) { fiyatEksik = true; break; }
    }
    document.getElementById('ozetKgFiyati').textContent = fiyatEksik ? 'Fiyat eksik' : H.tlYaz(o.kgFiyati);
    document.getElementById('ozetToplamTutar').textContent = fiyatEksik ? 'Fiyat eksik' : H.tlYaz(o.toplamTutar);
    document.getElementById('ozetOdenecekTutar').textContent = fiyatEksik ? 'Fiyat eksik' : H.tlYaz(odenecek);

    var odenecekEtiket = document.getElementById('ozetOdenecekEtiket');
    if (adimTL > 0) {
      odenecekEtiket.textContent = 'Ödenecek (' + adimTL + ' TL yuv.)';
    } else {
      odenecekEtiket.textContent = 'Ödenecek';
    }

    var patronIcerik = document.getElementById('patronOzetIcerik');
    var patronKarUyari = document.getElementById('patronKarUyari');

    if (!durum.patronAcik) {
      patronIcerik.textContent = '';
      patronKarUyari.textContent = '';
      patronKarUyari.classList.add('gizli');
      return;
    }

    if (o.toplamKg <= 1e-9) {
      patronIcerik.textContent = 'Maliyet ve kâr hesabı için ürün ve miktar girin.';
      patronKarUyari.classList.add('gizli');
      return;
    }

    if (o.maliyetEksik) {
      patronIcerik.textContent = 'Maliyeti girilmemiş ürün var';
      patronKarUyari.classList.add('gizli');
      return;
    }

    var yuzdeMetin = o.karYuzde.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    patronIcerik.textContent =
      'Toplam Maliyet: ' + H.tlYaz(o.toplamMaliyet) +
      '  |  Kâr: ' + H.tlYaz(o.kar) +
      ' (%' + yuzdeMetin + ')';

    var minKar = durum.ayarlar.enDusukKarYuzde;
    if (minKar !== null && isFinite(minKar) && o.karYuzde + 1e-9 < minKar) {
      patronKarUyari.textContent = 'Uyarı: Kâr yüzdesi (%' + yuzdeMetin + '), belirlenen en düşük sınırın (%' +
        minKar.toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ') altında!';
      patronKarUyari.classList.remove('gizli');
    } else {
      patronKarUyari.textContent = '';
      patronKarUyari.classList.add('gizli');
    }
  }

  // =========================================================================
  // KOKTEYL SATIRLARI VE ARAMALI ÜRÜN SEÇİMİ
  // =========================================================================

  var satirDomHaritasi = {};

  function oneriTemizle() {
    if (!durum.oneri) return;
    durum.oneri = null;
    oneriKutusunuGuncelle();
    satirOneriEtiketleriniGuncelle();
  }

  function secilebilirUrunleriGetir(aramaMetni) {
    var aktifler = [];
    for (var i = 0; i < durum.urunler.length; i++) {
      var u = durum.urunler[i];
      if (u.kokteyldeGoster === false) continue;
      if (!aramaEslesirMi(u.ad, aramaMetni)) continue;
      aktifler.push({ urun: u, sira: i });
    }
    aktifler.sort(function (a, b) {
      var ka = a.urun.kullanimSayisi || 0;
      var kb = b.urun.kullanimSayisi || 0;
      if (kb !== ka) return kb - ka;
      return a.sira - b.sira;
    });
    return aktifler.map(function (x) { return x.urun; });
  }

  function ustUsteTartimYenidenHesapla() {
    if (!durum.ustUsteTartim) return;
    var okumalar = durum.satirlar.map(function (s) { return s.tartiMetin; });
    var sonuclar = ustUsteTartimHesapla(okumalar);

    for (var i = 0; i < durum.satirlar.length; i++) {
      var s = durum.satirlar[i];
      var r = sonuclar[i];
      s.kg = r.kg;
      s.miktarMetin = r.kg > 0 ? miktarMetniYaz(r.kg) : '';

      var dom = satirDomHaritasi[s.satirId];
      if (dom) {
        dom.anlasilanEl.textContent = r.anlasilan;
        if (r.uyari) {
          dom.miktarUyariEl.textContent = r.hataMesaji;
          dom.miktarUyariEl.classList.remove('gizli');
          dom.miktarGirdi.classList.add('hatali-girdi');
        } else {
          dom.miktarUyariEl.textContent = '';
          dom.miktarUyariEl.classList.add('gizli');
          dom.miktarGirdi.classList.remove('hatali-girdi');
        }
        satirTutarHucreGuncelle(s);
      }
    }
  }

  function satirTutarHucreGuncelle(satir) {
    var dom = satirDomHaritasi[satir.satirId];
    if (!dom) return;

    var fiyatEksik = (satir.ad.trim() !== '' || satir.kg > 0) &&
      (satir.fiyat === null || !isFinite(satir.fiyat) || satir.fiyat <= 0);

    if (fiyatEksik) {
      dom.fiyatGirdi.classList.add('eksik-fiyat');
      dom.fiyatUyariEl.textContent = 'Fiyat girin';
      dom.fiyatUyariEl.classList.remove('gizli');
      dom.tutarEl.textContent = '-';
    } else {
      dom.fiyatGirdi.classList.remove('eksik-fiyat');
      dom.fiyatUyariEl.textContent = '';
      dom.fiyatUyariEl.classList.add('gizli');
      var tutar = (Number(satir.kg) || 0) * (Number(satir.fiyat) || 0);
      dom.tutarEl.textContent = H.tlYaz(tutar);
    }
  }

  function satirOneriEtiketleriniGuncelle() {
    for (var i = 0; i < durum.satirlar.length; i++) {
      var s = durum.satirlar[i];
      var dom = satirDomHaritasi[s.satirId];
      if (!dom) continue;

      if (!durum.oneri || !durum.oneri.sonuc || !durum.oneri.sonuc.tamam) {
        dom.oneriFarkEl.classList.add('gizli');
        dom.oneriFarkEl.textContent = '';
        continue;
      }

      var simdikiKg = Number(s.kg) || 0;
      var onerilenKg = Number(durum.oneri.sonuc.kglar[i]) || 0;
      var farkKg = onerilenKg - simdikiKg;

      if (s.kilitli) {
        dom.oneriFarkEl.textContent = 'Öneri: ' + H.kgYaz(onerilenKg) + ' (kilitli, değişmedi)';
      } else {
        var isaret = farkKg > 1e-6 ? '+' : (farkKg < -1e-6 ? '-' : '');
        var farkMetin = Math.abs(farkKg) < 1e-6 ? 'değişmedi' : (isaret + H.kgYaz(Math.abs(farkKg)));
        dom.oneriFarkEl.textContent = H.kgYaz(simdikiKg) + ' \u2192 ' + H.kgYaz(onerilenKg) + ' (' + farkMetin + ')';
      }
      dom.oneriFarkEl.classList.remove('gizli');
    }
  }

  function satirEkleVeyaBosSatiraOdaklan() {
    var bosIdx = bosSatirIndeksiBul(durum.satirlar);
    if (bosIdx >= 0) {
      var mevcutBos = durum.satirlar[bosIdx];
      var mevcutDom = satirDomHaritasi[mevcutBos.satirId];
      if (mevcutDom) {
        mevcutDom.urunGirdi.focus();
      }
      return;
    }
    var yeni = bosSatirOlustur();
    durum.satirlar.push(yeni);
    oneriTemizle();
    aktifKokteyliSakla();
    kokteylSatirlariniCiz();
    var yeniDom = satirDomHaritasi[yeni.satirId];
    if (yeniDom) yeniDom.urunGirdi.focus();
  }

  function sonrakiSatiraGecVeyaEkle(mevcutIndex) {
    if (mevcutIndex + 1 < durum.satirlar.length) {
      var sonrakiId = durum.satirlar[mevcutIndex + 1].satirId;
      var sonrakiDom = satirDomHaritasi[sonrakiId];
      if (sonrakiDom) sonrakiDom.urunGirdi.focus();
    } else {
      satirEkleVeyaBosSatiraOdaklan();
    }
  }

  function satiraUrunBagla(satir, urun, kullanimiArtir) {
    satir.urunId = urun.id;
    satir.ad = urun.ad;
    satir.maliyet = urun.maliyet;
    satir.fiyatElleDegisti = false;

    if (kullanimiArtir) {
      urun.kullanimSayisi = (urun.kullanimSayisi || 0) + 1;
      urunleriSakla();
    }

    var dom = satirDomHaritasi[satir.satirId];
    if (urun.fiyat !== null && isFinite(Number(urun.fiyat)) && Number(urun.fiyat) > 0) {
      satir.fiyat = Number(urun.fiyat);
      satir.fiyatMetin = fiyatMetniYaz(urun.fiyat);
      if (dom) dom.fiyatGirdi.value = satir.fiyatMetin;
    } else {
      satir.fiyat = null;
      satir.fiyatMetin = '';
      if (dom) dom.fiyatGirdi.value = '';
    }

    if (dom) {
      dom.urunGirdi.value = urun.ad;
      satirTutarHucreGuncelle(satir);
    }

    oneriTemizle();
    aktifKokteyliSakla();
    ozetGuncelle();
  }

  function dugmeIcerigiAyarla(btn, masaustuMetin, mobilMetin) {
    btn.innerHTML = '';
    var s1 = document.createElement('span');
    s1.className = 'masaustu-metin';
    s1.textContent = masaustuMetin;
    var s2 = document.createElement('span');
    s2.className = 'mobil-metin';
    s2.textContent = mobilMetin;
    btn.appendChild(s1);
    btn.appendChild(s2);
  }

  function tekSatirDomOlustur(satir, satirIndex) {
    var kapsayici = document.createElement('div');
    kapsayici.className = 'kokteyl-satir' + (satir.kilitli ? ' kilitli-satir' : '');

    var izgara = document.createElement('div');
    izgara.className = 'satir-ana-izgara';

    // 1. ÜRÜN SEÇİCİ (Mobilde 1. satır tam genişlik)
    var urunHucre = document.createElement('div');
    urunHucre.className = 'urun-secici-kutu';

    var urunGirdi = document.createElement('input');
    urunGirdi.type = 'text';
    urunGirdi.value = satir.ad || '';
    urunGirdi.placeholder = 'Ürün ara veya seç...';
    urunGirdi.setAttribute('aria-label', (satirIndex + 1) + '. satır ürün adı');
    urunGirdi.autocomplete = 'off';

    var acilirListe = document.createElement('div');
    acilirListe.className = 'urun-acilir-liste gizli';

    var aktifSecenekIdx = -1;
    var guncelSecenekler = [];

    function acilirListeyiKapat() {
      acilirListe.classList.add('gizli');
      aktifSecenekIdx = -1;
    }

    function acilirListeyiGuncelle(filtreMetni) {
      acilirListe.innerHTML = '';
      guncelSecenekler = secilebilirUrunleriGetir(filtreMetni);
      aktifSecenekIdx = -1;

      if (guncelSecenekler.length === 0) {
        acilirListeyiKapat();
        return;
      }

      for (var i = 0; i < guncelSecenekler.length; i++) {
        (function (u, idx) {
          var oge = document.createElement('div');
          oge.className = 'urun-secenek';

          var solSpan = document.createElement('span');
          solSpan.textContent = u.ad;
          if ((u.kullanimSayisi || 0) > 0) {
            var sik = document.createElement('span');
            sik.className = 'sik-etiket';
            sik.textContent = 'Sık';
            solSpan.appendChild(sik);
          }

          var fiyatSpan = document.createElement('span');
          if (u.fiyat !== null && isFinite(Number(u.fiyat)) && Number(u.fiyat) > 0) {
            fiyatSpan.className = 'urun-secenek-fiyat';
            fiyatSpan.textContent = H.tlYaz(Number(u.fiyat)) + '/kg';
          } else {
            fiyatSpan.className = 'urun-secenek-fiyat bos';
            fiyatSpan.textContent = 'Fiyat girilecek';
          }

          oge.appendChild(solSpan);
          oge.appendChild(fiyatSpan);

          oge.addEventListener('mousedown', function (e) {
            e.preventDefault();
            acilirListeyiKapat();
            satiraUrunBagla(satir, u, true);
            if (satir.fiyat === null) {
              fiyatGirdi.focus();
            } else {
              miktarGirdi.focus();
            }
          });

          oge.setAttribute('data-idx', String(idx));
          acilirListe.appendChild(oge);
        })(guncelSecenekler[i], i);
      }
      acilirListe.classList.remove('gizli');
    }

    function secenekVurgula() {
      var ogeler = acilirListe.querySelectorAll('.urun-secenek');
      for (var i = 0; i < ogeler.length; i++) {
        if (i === aktifSecenekIdx) {
          ogeler[i].classList.add('secili');
          if (ogeler[i].scrollIntoView) ogeler[i].scrollIntoView({ block: 'nearest' });
        } else {
          ogeler[i].classList.remove('secili');
        }
      }
    }

    urunGirdi.addEventListener('focus', function () {
      acilirListeyiGuncelle('');
    });

    urunGirdi.addEventListener('click', function () {
      if (acilirListe.classList.contains('gizli')) {
        acilirListeyiGuncelle('');
      }
    });

    urunGirdi.addEventListener('input', function () {
      var v = urunGirdi.value;
      satir.ad = v;
      satir.urunId = null;
      satir.maliyet = null;
      acilirListeyiGuncelle(v);
      satirTutarHucreGuncelle(satir);
      oneriTemizle();
      aktifKokteyliSakla();
      ozetGuncelle();
    });

    urunGirdi.addEventListener('keydown', function (e) {
      if (!acilirListe.classList.contains('gizli') && guncelSecenekler.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          aktifSecenekIdx = (aktifSecenekIdx + 1) % guncelSecenekler.length;
          secenekVurgula();
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          aktifSecenekIdx = aktifSecenekIdx <= 0 ? guncelSecenekler.length - 1 : aktifSecenekIdx - 1;
          secenekVurgula();
          return;
        }
        if (e.key === 'Escape') {
          acilirListeyiKapat();
          return;
        }
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!acilirListe.classList.contains('gizli') && guncelSecenekler.length > 0) {
          var secilen = guncelSecenekler[aktifSecenekIdx >= 0 ? aktifSecenekIdx : 0];
          acilirListeyiKapat();
          satiraUrunBagla(satir, secilen, true);
        }
        if (satir.fiyat === null) {
          fiyatGirdi.focus();
        } else {
          miktarGirdi.focus();
        }
      }
    });

    urunGirdi.addEventListener('blur', function () {
      setTimeout(function () {
        acilirListeyiKapat();
        if (!satir.urunId && satir.ad.trim() !== '') {
          var kucukAd = trKucuk(satir.ad.trim());
          for (var i = 0; i < durum.urunler.length; i++) {
            if (trKucuk(durum.urunler[i].ad) === kucukAd) {
              satiraUrunBagla(satir, durum.urunler[i], false);
              break;
            }
          }
        }
      }, 140);
    });

    urunHucre.appendChild(urunGirdi);
    urunHucre.appendChild(acilirListe);

    // 2. MİKTAR VEYA ÜST ÜSTE TARTIM GİRDİSİ
    var miktarHucre = document.createElement('div');
    miktarHucre.className = 'miktar-kutu';

    var miktarSatirIc = document.createElement('div');
    miktarSatirIc.className = 'miktar-girdi-satir';

    var miktarGirdi = document.createElement('input');
    miktarGirdi.type = 'text';
    miktarGirdi.setAttribute('inputmode', 'decimal');
    miktarGirdi.setAttribute('aria-label', (satirIndex + 1) + '. satır ' + (durum.ustUsteTartim ? 'tartı toplamı' : 'miktar'));

    var anlasilanEl = document.createElement('span');
    anlasilanEl.className = 'anlasilan-etiket';

    var miktarUyariEl = document.createElement('div');
    miktarUyariEl.className = 'satir-uyari-metin gizli';

    var oneriFarkEl = document.createElement('div');
    oneriFarkEl.className = 'oneri-satir-fark gizli';

    if (durum.ustUsteTartim) {
      miktarGirdi.value = satir.tartiMetin || '';
      miktarGirdi.placeholder = 'Tartı (g/kg)';
    } else {
      miktarGirdi.value = satir.miktarMetin || '';
      miktarGirdi.placeholder = 'Miktar (g/kg)';
      var ilkOkuma = miktarOku(satir.miktarMetin);
      anlasilanEl.textContent = ilkOkuma.anlasilan;
      if (!ilkOkuma.bos && !ilkOkuma.gecerli) {
        miktarGirdi.classList.add('hatali-girdi');
      }
    }

    miktarGirdi.addEventListener('input', function () {
      oneriTemizle();
      if (durum.ustUsteTartim) {
        satir.tartiMetin = miktarGirdi.value;
        ustUsteTartimYenidenHesapla();
      } else {
        satir.miktarMetin = miktarGirdi.value;
        var ok = miktarOku(satir.miktarMetin);
        satir.kg = ok.gecerli ? ok.kg : 0;
        anlasilanEl.textContent = ok.anlasilan;
        if (!ok.bos && !ok.gecerli) {
          miktarGirdi.classList.add('hatali-girdi');
        } else {
          miktarGirdi.classList.remove('hatali-girdi');
        }
        satirTutarHucreGuncelle(satir);
      }
      aktifKokteyliSakla();
      ozetGuncelle();
    });

    miktarGirdi.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (satir.fiyat === null || !(satir.fiyat > 0)) {
          fiyatGirdi.focus();
        } else {
          sonrakiSatiraGecVeyaEkle(satirIndex);
        }
      }
    });

    miktarSatirIc.appendChild(miktarGirdi);
    miktarSatirIc.appendChild(anlasilanEl);
    miktarHucre.appendChild(miktarSatirIc);
    miktarHucre.appendChild(miktarUyariEl);
    miktarHucre.appendChild(oneriFarkEl);

    // 3. KG FİYATI
    var fiyatHucre = document.createElement('div');
    fiyatHucre.className = 'fiyat-kutu';

    var fiyatGirdi = document.createElement('input');
    fiyatGirdi.type = 'text';
    fiyatGirdi.setAttribute('inputmode', 'decimal');
    fiyatGirdi.value = satir.fiyatMetin || '';
    fiyatGirdi.placeholder = 'Kg fiyatı';
    fiyatGirdi.setAttribute('aria-label', (satirIndex + 1) + '. satır kg fiyatı');

    var fiyatUyariEl = document.createElement('div');
    fiyatUyariEl.className = 'satir-uyari-metin gizli';

    fiyatGirdi.addEventListener('input', function () {
      oneriTemizle();
      satir.fiyatMetin = fiyatGirdi.value;
      satir.fiyatElleDegisti = true;
      var fn = H.sayiOku(satir.fiyatMetin);
      satir.fiyat = (isFinite(fn) && fn > 0) ? fn : null;
      satirTutarHucreGuncelle(satir);
      aktifKokteyliSakla();
      ozetGuncelle();
    });

    // Listede fiyatı boş olan ürüne, satırda girilen fiyat kaydedilir (bir dahaki sefere hazır gelir)
    fiyatGirdi.addEventListener('change', function () {
      if (!(satir.fiyat > 0) || !satir.ad) return;
      for (var ui = 0; ui < durum.urunler.length; ui++) {
        var lu = durum.urunler[ui];
        if (lu.ad === satir.ad && !(lu.fiyat > 0)) {
          lu.fiyat = satir.fiyat;
          lu.guncellemeTarihi = new Date().toISOString();
          urunleriSakla();
          break;
        }
      }
    });

    fiyatGirdi.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!(satir.kg > 0)) {
          miktarGirdi.focus();
        } else {
          sonrakiSatiraGecVeyaEkle(satirIndex);
        }
      }
    });

    fiyatHucre.appendChild(fiyatGirdi);
    fiyatHucre.appendChild(fiyatUyariEl);

    // 4. SATIR TUTARI
    var tutarHucre = document.createElement('div');
    tutarHucre.className = 'tutar-kutu';

    var tutarEl = document.createElement('div');
    tutarEl.className = 'satir-tutar-deger';
    tutarEl.textContent = '0,00 TL';

    tutarHucre.appendChild(tutarEl);

    // 5. İŞLEM DÜĞMELERİ (Kilit [uzun basınca sınır], Sınır / ..., Sil)
    var islemHucre = document.createElement('div');
    islemHucre.className = 'satir-islemler';

    var kilitDugme = document.createElement('button');
    kilitDugme.type = 'button';
    kilitDugme.className = 'kucuk-dugme' + (satir.kilitli ? ' aktif-kilit' : '');
    dugmeIcerigiAyarla(
      kilitDugme,
      satir.kilitli ? '\uD83D\uDD12 Kilitli' : '\uD83D\uDD13 Kilit',
      satir.kilitli ? '\uD83D\uDD12' : '\uD83D\uDD13'
    );
    kilitDugme.title = 'Kilitle / Aç (Uzun basınca en az-en çok sınırını açar)';
    kilitDugme.setAttribute('aria-label', satir.kilitli ? 'Kilitli' : 'Kilit');
    kilitDugme.setAttribute('aria-pressed', satir.kilitli ? 'true' : 'false');

    var uzunBasmaZamanlayici = null;
    var uzunBasildi = false;

    function uzunBasmaBaslat() {
      uzunBasildi = false;
      if (uzunBasmaZamanlayici) clearTimeout(uzunBasmaZamanlayici);
      uzunBasmaZamanlayici = setTimeout(function () {
        uzunBasildi = true;
        satir.sinirAcik = !satir.sinirAcik;
        aktifKokteyliSakla();
        kokteylSatirlariniCiz();
      }, 500);
    }

    function uzunBasmaIptal() {
      if (uzunBasmaZamanlayici) {
        clearTimeout(uzunBasmaZamanlayici);
        uzunBasmaZamanlayici = null;
      }
    }

    kilitDugme.addEventListener('mousedown', uzunBasmaBaslat);
    kilitDugme.addEventListener('touchstart', uzunBasmaBaslat);
    kilitDugme.addEventListener('mouseup', uzunBasmaIptal);
    kilitDugme.addEventListener('mouseleave', uzunBasmaIptal);
    kilitDugme.addEventListener('touchend', uzunBasmaIptal);
    kilitDugme.addEventListener('touchmove', uzunBasmaIptal);

    kilitDugme.addEventListener('click', function (e) {
      if (uzunBasildi) {
        e.preventDefault();
        uzunBasildi = false;
        return;
      }
      satir.kilitli = !satir.kilitli;
      oneriTemizle();
      aktifKokteyliSakla();
      kokteylSatirlariniCiz();
    });

    var sinirVar = satir.minKg !== null || satir.maxKg !== null;
    var sinirDugme = document.createElement('button');
    sinirDugme.type = 'button';
    sinirDugme.className = 'kucuk-dugme' + ((satir.sinirAcik || sinirVar) ? ' aktif-sinir' : '');
    dugmeIcerigiAyarla(sinirDugme, sinirVar ? 'Sınır*' : 'Sınır', sinirVar ? '\u22EF*' : '\u22EF');
    sinirDugme.title = 'En az / en çok miktar sınırı';
    sinirDugme.setAttribute('aria-label', 'En az / en çok sınırı');
    sinirDugme.addEventListener('click', function () {
      satir.sinirAcik = !satir.sinirAcik;
      aktifKokteyliSakla();
      kokteylSatirlariniCiz();
    });

    var silDugme = document.createElement('button');
    silDugme.type = 'button';
    silDugme.className = 'kucuk-dugme sil-dugme';
    dugmeIcerigiAyarla(silDugme, '\u2715 Sil', '\u2715');
    silDugme.title = 'Satırı kaldır';
    silDugme.setAttribute('aria-label', 'Satırı sil');
    silDugme.addEventListener('click', function () {
      durum.satirlar.splice(satirIndex, 1);
      if (durum.satirlar.length === 0) {
        durum.satirlar.push(bosSatirOlustur());
      }
      oneriTemizle();
      aktifKokteyliSakla();
      kokteylSatirlariniCiz();
      ozetGuncelle();
    });

    islemHucre.appendChild(kilitDugme);
    islemHucre.appendChild(sinirDugme);
    islemHucre.appendChild(silDugme);

    izgara.appendChild(urunHucre);
    izgara.appendChild(miktarHucre);
    izgara.appendChild(fiyatHucre);
    izgara.appendChild(tutarHucre);
    izgara.appendChild(islemHucre);
    kapsayici.appendChild(izgara);

    // KATLANIR EN AZ / EN ÇOK SINIR ALANI
    if (satir.sinirAcik) {
      var sinirAlani = document.createElement('div');
      sinirAlani.className = 'sinir-alani';

      var minGrup = document.createElement('div');
      minGrup.className = 'sinir-grup';
      var minLbl = document.createElement('label');
      minLbl.textContent = 'En az:';
      var minGirdi = document.createElement('input');
      minGirdi.type = 'text';
      minGirdi.setAttribute('inputmode', 'decimal');
      minGirdi.placeholder = 'g / kg';
      minGirdi.value = satir.minMetin || '';
      var minAnlasilan = document.createElement('span');
      minAnlasilan.className = 'anlasilan-etiket';
      minAnlasilan.textContent = satir.minMetin ? miktarOku(satir.minMetin).anlasilan : '';

      minGirdi.addEventListener('input', function () {
        oneriTemizle();
        satir.minMetin = minGirdi.value;
        var ok = miktarOku(satir.minMetin);
        satir.minKg = ok.gecerli ? ok.kg : null;
        minAnlasilan.textContent = ok.anlasilan;
        var sv = satir.minKg !== null || satir.maxKg !== null;
        dugmeIcerigiAyarla(sinirDugme, sv ? 'Sınır*' : 'Sınır', sv ? '\u22EF*' : '\u22EF');
        aktifKokteyliSakla();
      });

      minGrup.appendChild(minLbl);
      minGrup.appendChild(minGirdi);
      minGrup.appendChild(minAnlasilan);

      var maxGrup = document.createElement('div');
      maxGrup.className = 'sinir-grup';
      var maxLbl = document.createElement('label');
      maxLbl.textContent = 'En çok:';
      var maxGirdi = document.createElement('input');
      maxGirdi.type = 'text';
      maxGirdi.setAttribute('inputmode', 'decimal');
      maxGirdi.placeholder = 'g / kg';
      maxGirdi.value = satir.maxMetin || '';
      var maxAnlasilan = document.createElement('span');
      maxAnlasilan.className = 'anlasilan-etiket';
      maxAnlasilan.textContent = satir.maxMetin ? miktarOku(satir.maxMetin).anlasilan : '';

      maxGirdi.addEventListener('input', function () {
        oneriTemizle();
        satir.maxMetin = maxGirdi.value;
        var ok = miktarOku(satir.maxMetin);
        satir.maxKg = ok.gecerli ? ok.kg : null;
        maxAnlasilan.textContent = ok.anlasilan;
        var sv = satir.minKg !== null || satir.maxKg !== null;
        dugmeIcerigiAyarla(sinirDugme, sv ? 'Sınır*' : 'Sınır', sv ? '\u22EF*' : '\u22EF');
        aktifKokteyliSakla();
      });

      maxGrup.appendChild(maxLbl);
      maxGrup.appendChild(maxGirdi);
      maxGrup.appendChild(maxAnlasilan);

      sinirAlani.appendChild(minGrup);
      sinirAlani.appendChild(maxGrup);
      kapsayici.appendChild(sinirAlani);
    }

    satirDomHaritasi[satir.satirId] = {
      urunGirdi: urunGirdi,
      miktarGirdi: miktarGirdi,
      fiyatGirdi: fiyatGirdi,
      anlasilanEl: anlasilanEl,
      miktarUyariEl: miktarUyariEl,
      fiyatUyariEl: fiyatUyariEl,
      oneriFarkEl: oneriFarkEl,
      tutarEl: tutarEl
    };

    satirTutarHucreGuncelle(satir);
    return kapsayici;
  }

  function kokteylSatirlariniCiz() {
    var sarici = document.getElementById('kokteylSatirlari');
    sarici.innerHTML = '';
    satirDomHaritasi = {};

    var baslikEl = document.getElementById('miktarSutunBaslik');
    if (baslikEl) {
      baslikEl.textContent = durum.ustUsteTartim ? 'Tartı Toplamı (g veya kg)' : 'Miktar (g veya kg)';
    }

    var ustUsteBilgi = document.getElementById('ustUsteBilgi');
    var ustUsteSecim = document.getElementById('ustUsteTartimSecim');
    if (ustUsteSecim) ustUsteSecim.checked = durum.ustUsteTartim;
    if (ustUsteBilgi) {
      if (durum.ustUsteTartim) ustUsteBilgi.classList.remove('gizli');
      else ustUsteBilgi.classList.add('gizli');
    }

    var aktifKutu = document.getElementById('aktifKokteylEtiketKutu');
    var aktifAdEl = document.getElementById('aktifKokteylAdi');
    if (durum.aktifKokteylAdi) {
      aktifAdEl.textContent = durum.aktifKokteylAdi;
      aktifKutu.classList.remove('gizli');
    } else {
      aktifKutu.classList.add('gizli');
    }

    for (var i = 0; i < durum.satirlar.length; i++) {
      sarici.appendChild(tekSatirDomOlustur(durum.satirlar[i], i));
    }

    if (durum.ustUsteTartim) {
      ustUsteTartimYenidenHesapla();
    }

    satirOneriEtiketleriniGuncelle();
    ozetGuncelle();
  }

  function satirKglariniUygula(yeniKglar) {
    var birikimli = 0;
    for (var i = 0; i < durum.satirlar.length; i++) {
      var s = durum.satirlar[i];
      var kg = Math.max(0, Math.round((Number(yeniKglar[i]) || 0) * 1000) / 1000);
      s.kg = kg;
      s.miktarMetin = kg > 0 ? miktarMetniYaz(kg) : '';
      if (kg > 0 || s.ad.trim() !== '') {
        birikimli = Math.round((birikimli + kg) * 1000) / 1000;
        s.tartiMetin = birikimli > 0 ? miktarMetniYaz(birikimli) : '';
      } else {
        s.tartiMetin = '';
      }
    }
    aktifKokteyliSakla();
    kokteylSatirlariniCiz();
  }

  // =========================================================================
  // HEDEF FİYAT ÖNERİSİ, BÜTÇE VE TOPLAM KİLO DEĞİŞTİRME
  // =========================================================================

  function doluSatirIndeksleriAl() {
    var indeksler = [];
    for (var i = 0; i < durum.satirlar.length; i++) {
      var s = durum.satirlar[i];
      if (s.ad.trim() !== '' || s.kg > 0 || (s.fiyat !== null && s.fiyat > 0)) {
        indeksler.push(i);
      }
    }
    return indeksler;
  }

  function oneriKutusunuGuncelle() {
    var kutu = document.getElementById('oneriKutu');
    var mesajEl = document.getElementById('oneriMesaj');
    var tavsiyeEl = document.getElementById('oneriEkTavsiye');
    var dugmelerEl = document.getElementById('oneriDugmeler');
    var ozetSatirEl = document.getElementById('oneriOzetSatir');
    var karUyariEl = document.getElementById('oneriKarUyari');

    if (!durum.oneri) {
      kutu.classList.add('gizli');
      return;
    }

    var sonuc = durum.oneri.sonuc;
    var hedefFiyat = durum.oneri.hedefFiyat;
    kutu.classList.remove('gizli');
    mesajEl.textContent = sonuc.mesaj;

    if (sonuc.tamam) {
      kutu.classList.remove('basarisiz');
      dugmelerEl.classList.remove('gizli');
      tavsiyeEl.classList.add('gizli');
      tavsiyeEl.textContent = '';

      ozetSatirEl.textContent =
        'Önerilen Toplam: ' + H.kgYaz(sonuc.ozet.toplamKg) +
        '  |  Kg Fiyatı: ' + H.tlYaz(sonuc.ozet.kgFiyati) +
        '  |  Toplam Tutar: ' + H.tlYaz(sonuc.ozet.toplamTutar);
      ozetSatirEl.classList.remove('gizli');

      var minKar = durum.ayarlar.enDusukKarYuzde;
      if (durum.patronAcik && minKar !== null && isFinite(minKar) && !sonuc.ozet.maliyetEksik && sonuc.ozet.karYuzde + 1e-9 < minKar) {
        karUyariEl.textContent = 'Patron Uyarısı: Bu öneride kâr yüzdesi (%' +
          sonuc.ozet.karYuzde.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) +
          ') en düşük kâr sınırının (%' + minKar.toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ') altına düşüyor!';
        karUyariEl.classList.remove('gizli');
      } else {
        karUyariEl.classList.add('gizli');
        karUyariEl.textContent = '';
      }
    } else {
      kutu.classList.add('basarisiz');
      dugmelerEl.classList.add('gizli');
      ozetSatirEl.classList.add('gizli');
      karUyariEl.classList.add('gizli');

      if (sonuc.ulasilabilirMin !== undefined && hedefFiyat < sonuc.ulasilabilirMin) {
        tavsiyeEl.textContent = 'Öneri: Daha ucuz bir ürün ekleyin ya da pahalı ürünün kilidini açın.';
        tavsiyeEl.classList.remove('gizli');
      } else if (sonuc.ulasilabilirMax !== undefined && hedefFiyat > sonuc.ulasilabilirMax) {
        tavsiyeEl.textContent = 'Öneri: Daha pahalı bir ürün ekleyin ya da ucuz ürünün kilidini açın.';
        tavsiyeEl.classList.remove('gizli');
      } else {
        tavsiyeEl.classList.add('gizli');
        tavsiyeEl.textContent = '';
      }
    }
  }

  function hedefFiyatOner() {
    var hedefMetin = document.getElementById('hedefFiyatGirdi').value;
    var hedef = H.sayiOku(hedefMetin);
    if (!isFinite(hedef) || hedef <= 0) {
      bildirimGoster('Lütfen geçerli bir hedef kg fiyatı girin (ör. 500).', true);
      document.getElementById('hedefFiyatGirdi').focus();
      return;
    }

    var toplamKgMetin = document.getElementById('hedefToplamKgGirdi').value.trim();
    var istenenToplamKg = undefined;
    if (toplamKgMetin !== '') {
      var ok = miktarOku(toplamKgMetin);
      if (!ok.gecerli || ok.kg <= 0) {
        bildirimGoster('Hedef toplam kilo değeri geçersiz.', true);
        document.getElementById('hedefToplamKgGirdi').focus();
        return;
      }
      istenenToplamKg = ok.kg;
    }

    var doluIdx = doluSatirIndeksleriAl();
    if (doluIdx.length === 0) {
      bildirimGoster('Önce kokteyle ürün ekleyin.', true);
      return;
    }

    var altSatirlar = [];
    for (var i = 0; i < doluIdx.length; i++) {
      var s = durum.satirlar[doluIdx[i]];
      altSatirlar.push({
        ad: s.ad || ('Satır ' + (doluIdx[i] + 1)),
        kg: Number(s.kg) || 0,
        fiyat: s.fiyat !== null && isFinite(Number(s.fiyat)) ? Number(s.fiyat) : 0,
        maliyet: s.maliyet !== null && s.maliyet !== undefined && isFinite(Number(s.maliyet)) ? Number(s.maliyet) : undefined,
        kilitli: !!s.kilitli,
        minKg: s.minKg !== null ? s.minKg : undefined,
        maxKg: s.maxKg !== null ? s.maxKg : undefined
      });
    }

    var adimKg = (Number(durum.ayarlar.tartiAdimiG) || 10) / 1000;
    var hamSonuc = H.hedefFiyataGoreOner({
      satirlar: altSatirlar,
      hedefKgFiyati: hedef,
      toplamKg: istenenToplamKg,
      adimKg: adimKg
    });

    var tamKglar = durum.satirlar.map(function () { return 0; });
    for (var j = 0; j < doluIdx.length; j++) {
      tamKglar[doluIdx[j]] = hamSonuc.kglar[j];
    }
    hamSonuc.kglar = tamKglar;

    durum.oneri = {
      sonuc: hamSonuc,
      hedefFiyat: hedef
    };
    oneriKutusunuGuncelle();
    satirOneriEtiketleriniGuncelle();
  }

  function butceyeUyarla() {
    var butceMetin = document.getElementById('butceGirdi').value;
    var butceTL = H.sayiOku(butceMetin);
    if (!isFinite(butceTL) || butceTL <= 0) {
      bildirimGoster('Lütfen geçerli bir bütçe tutarı (TL) girin.', true);
      document.getElementById('butceGirdi').focus();
      return;
    }

    var hesapSatirlari = hesapSatirlariAl();
    var mevcutOzet = H.ozet(hesapSatirlari);
    if (mevcutOzet.toplamKg <= 1e-9 || mevcutOzet.kgFiyati <= 1e-9) {
      bildirimGoster('Bütçeye göre hesaplamak için önce ürün, miktar ve fiyat girin.', true);
      return;
    }

    var yeniToplamKg = H.butceyeGoreKg(hesapSatirlari, butceTL);
    var olcekli = H.olcekle(hesapSatirlari, yeniToplamKg);
    var adimKg = (Number(durum.ayarlar.tartiAdimiG) || 10) / 1000;
    var hamKglar = olcekli.map(function (s) { return s.kg; });
    var yuvarlanmisKglar = H.miktarYuvarla(hamKglar, adimKg);

    oneriTemizle();
    satirKglariniUygula(yuvarlanmisKglar);
    bildirimGoster('Karışım ' + H.tlYaz(butceTL) + ' bütçeye göre oranlar korunarak ölçeklendi.');
  }

  function toplamKiloyuDegistir() {
    var girdiEl = document.getElementById('yeniToplamKgGirdi');
    var ok = miktarOku(girdiEl.value);
    if (!ok.gecerli || ok.kg <= 0) {
      bildirimGoster('Lütfen geçerli bir yeni toplam kilo girin (ör. 2,5 veya 500 g).', true);
      girdiEl.focus();
      return;
    }

    var hesapSatirlari = hesapSatirlariAl();
    var mevcutOzet = H.ozet(hesapSatirlari);
    if (mevcutOzet.toplamKg <= 1e-9) {
      bildirimGoster('Önce kokteyle miktar girin.', true);
      return;
    }

    var olcekli = H.olcekle(hesapSatirlari, ok.kg);
    var adimKg = (Number(durum.ayarlar.tartiAdimiG) || 10) / 1000;
    var hamKglar = olcekli.map(function (s) { return s.kg; });
    var yuvarlanmisKglar = H.miktarYuvarla(hamKglar, adimKg);

    oneriTemizle();
    satirKglariniUygula(yuvarlanmisKglar);
    bildirimGoster('Toplam ağırlık oranlar korunarak ' + H.kgYaz(ok.kg) + ' yapıldı.');
  }

  // =========================================================================
  // ÜRÜN LİSTESİ SEKMESİ
  // =========================================================================

  function eskiFiyatRozetGuncelle() {
    var rozet = document.getElementById('eskiFiyatRozet');
    if (!rozet) return;
    var simdi = Date.now();
    var eskiVar = false;
    for (var i = 0; i < durum.urunler.length; i++) {
      if (fiyatEskiMi(durum.urunler[i].guncellemeTarihi, simdi)) {
        eskiVar = true;
        break;
      }
    }
    if (eskiVar) rozet.classList.remove('gizli');
    else rozet.classList.add('gizli');
  }

  function acikKokteylUrunFiyatiniEslestir(urun) {
    var degisti = false;
    for (var i = 0; i < durum.satirlar.length; i++) {
      var s = durum.satirlar[i];
      if (s.urunId === urun.id) {
        s.ad = urun.ad;
        s.maliyet = urun.maliyet;
        if (!s.fiyatElleDegisti || s.fiyat === null) {
          s.fiyat = urun.fiyat;
          s.fiyatMetin = urun.fiyat !== null ? fiyatMetniYaz(urun.fiyat) : '';
        }
        degisti = true;
      }
    }
    if (degisti) {
      aktifKokteyliSakla();
      kokteylSatirlariniCiz();
    }
  }

  function urunTablosuCiz() {
    var govde = document.getElementById('urunTabloGovde');
    if (!govde) return;
    govde.innerHTML = '';

    var arama = document.getElementById('urunListeArama').value;
    var fiyatGirdileri = [];

    for (var i = 0; i < durum.urunler.length; i++) {
      (function (urun, urunIdx) {
        if (!aramaEslesirMi(urun.ad, arama)) return;

        var tr = document.createElement('tr');

        var tdGoster = document.createElement('td');
        var chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.checked = urun.kokteyldeGoster !== false;
        chk.setAttribute('aria-label', urun.ad + ' kokteylde göster');
        chk.addEventListener('change', function () {
          urun.kokteyldeGoster = chk.checked;
          urunleriSakla();
        });
        tdGoster.appendChild(chk);

        var tdAd = document.createElement('td');
        var adGirdi = document.createElement('input');
        adGirdi.type = 'text';
        adGirdi.value = urun.ad;
        adGirdi.setAttribute('aria-label', 'Ürün adı');
        adGirdi.addEventListener('change', function () {
          var yeniAd = adGirdi.value.trim();
          if (!yeniAd) {
            adGirdi.value = urun.ad;
            return;
          }
          urun.ad = yeniAd;
          urunleriSakla();
          acikKokteylUrunFiyatiniEslestir(urun);
        });
        tdAd.appendChild(adGirdi);

        var tdFiyat = document.createElement('td');
        var fiyatGirdi = document.createElement('input');
        fiyatGirdi.type = 'text';
        fiyatGirdi.setAttribute('inputmode', 'decimal');
        fiyatGirdi.placeholder = 'TL/kg girin';
        fiyatGirdi.value = urun.fiyat !== null ? fiyatMetniYaz(urun.fiyat) : '';
        fiyatGirdi.setAttribute('aria-label', urun.ad + ' satış fiyatı');

        var mevcutListeSira = fiyatGirdileri.length;
        fiyatGirdileri.push(fiyatGirdi);

        var tdTarih = document.createElement('td');
        function tarihHucresiYenile() {
          tdTarih.innerHTML = '';
          var tarihSpan = document.createElement('span');
          tarihSpan.textContent = kisaTarihYaz(urun.guncellemeTarihi);
          tdTarih.appendChild(tarihSpan);

          if (fiyatEskiMi(urun.guncellemeTarihi, Date.now())) {
            var eskiSpan = document.createElement('span');
            eskiSpan.className = 'eski-fiyat-etiket';
            eskiSpan.textContent = 'Fiyat eski olabilir';
            tdTarih.appendChild(eskiSpan);
          }
        }
        tarihHucresiYenile();

        function fiyatiKaydet() {
          var ham = fiyatGirdi.value.trim();
          var yeniFiyat = null;
          if (ham !== '') {
            var fn = H.sayiOku(ham);
            if (!isFinite(fn) || fn < 0) {
              fiyatGirdi.classList.add('hatali-girdi');
              return;
            }
            yeniFiyat = fn;
          }
          fiyatGirdi.classList.remove('hatali-girdi');
          if (urun.fiyat !== yeniFiyat) {
            urun.fiyat = yeniFiyat;
            urun.guncellemeTarihi = yeniFiyat !== null ? new Date().toISOString() : null;
            urunleriSakla();
            tarihHucresiYenile();
            acikKokteylUrunFiyatiniEslestir(urun);
            kayitliListeyiCiz();
          }
        }

        fiyatGirdi.addEventListener('input', fiyatiKaydet);
        fiyatGirdi.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            fiyatiKaydet();
            if (mevcutListeSira + 1 < fiyatGirdileri.length) {
              fiyatGirdileri[mevcutListeSira + 1].focus();
              fiyatGirdileri[mevcutListeSira + 1].select();
            }
          }
        });
        tdFiyat.appendChild(fiyatGirdi);

        tr.appendChild(tdGoster);
        tr.appendChild(tdAd);
        tr.appendChild(tdFiyat);

        // Maliyet sütunu YALNIZ Patron görünümü açıkken çizilir
        if (durum.patronAcik) {
          var tdMaliyet = document.createElement('td');
          var maliyetGirdi = document.createElement('input');
          maliyetGirdi.type = 'text';
          maliyetGirdi.setAttribute('inputmode', 'decimal');
          maliyetGirdi.placeholder = 'İsteğe bağlı';
          maliyetGirdi.value = urun.maliyet !== null ? fiyatMetniYaz(urun.maliyet) : '';
          maliyetGirdi.setAttribute('aria-label', urun.ad + ' maliyet');

          maliyetGirdi.addEventListener('input', function () {
            var hamM = maliyetGirdi.value.trim();
            var yeniM = null;
            if (hamM !== '') {
              var mn = H.sayiOku(hamM);
              if (!isFinite(mn) || mn < 0) {
                maliyetGirdi.classList.add('hatali-girdi');
                return;
              }
              yeniM = mn;
            }
            maliyetGirdi.classList.remove('hatali-girdi');
            urun.maliyet = yeniM;
            urunleriSakla();
            acikKokteylUrunFiyatiniEslestir(urun);
          });

          tdMaliyet.appendChild(maliyetGirdi);
          tr.appendChild(tdMaliyet);
        }

        tr.appendChild(tdTarih);

        var tdIslem = document.createElement('td');
        var silBtn = document.createElement('button');
        silBtn.type = 'button';
        silBtn.className = 'kucuk-dugme sil-dugme';
        silBtn.textContent = 'Sil';
        silBtn.addEventListener('click', function () {
          onaySor('Ürünü Sil', '"' + urun.ad + '" ürün listeden silinsin mi?', 'Sil', function () {
            durum.urunler.splice(urunIdx, 1);
            urunleriSakla();
            urunTablosuCiz();
            bildirimGoster('"' + urun.ad + '" listeden silindi.');
          });
        });
        tdIslem.appendChild(silBtn);
        tr.appendChild(tdIslem);

        govde.appendChild(tr);
      })(durum.urunler[i], i);
    }
  }

  function yeniUrunEkle() {
    var adEl = document.getElementById('yeniUrunAd');
    var fiyatEl = document.getElementById('yeniUrunFiyat');
    var maliyetEl = document.getElementById('yeniUrunMaliyet');

    var ad = adEl.value.trim();
    if (!ad) {
      bildirimGoster('Yeni ürün adını yazın.', true);
      adEl.focus();
      return;
    }

    var fiyat = null;
    if (fiyatEl.value.trim() !== '') {
      var fn = H.sayiOku(fiyatEl.value);
      if (!isFinite(fn) || fn < 0) {
        bildirimGoster('Satış fiyatı geçersiz.', true);
        fiyatEl.focus();
        return;
      }
      fiyat = fn;
    }

    var maliyet = null;
    if (durum.patronAcik && maliyetEl.value.trim() !== '') {
      var mn = H.sayiOku(maliyetEl.value);
      if (!isFinite(mn) || mn < 0) {
        bildirimGoster('Maliyet değeri geçersiz.', true);
        maliyetEl.focus();
        return;
      }
      maliyet = mn;
    }

    durum.urunler.unshift({
      id: kimlikUret('urun'),
      ad: ad,
      fiyat: fiyat,
      maliyet: maliyet,
      kokteyldeGoster: true,
      guncellemeTarihi: fiyat !== null ? new Date().toISOString() : null,
      kullanimSayisi: 0
    });

    adEl.value = '';
    fiyatEl.value = '';
    maliyetEl.value = '';
    urunleriSakla();
    urunTablosuCiz();
    bildirimGoster('"' + ad + '" ürün listesine eklendi.');
  }

  // =========================================================================
  // KAYITLI KOKTEYLLER SEKMESİ
  // =========================================================================

  function kayitliSayiRozetGuncelle() {
    var rozet = document.getElementById('kayitliSayiRozet');
    if (rozet) rozet.textContent = String(durum.kayitlilar.length);
  }

  function mevcutKokteyliKaydet() {
    var kaydedilecekSatirlar = kayitSatirlariHazirla(durum.satirlar);

    if (kaydedilecekSatirlar.length === 0) {
      bildirimGoster('Kaydetmek için en az bir satırda hem ürün hem miktar dolu olmalıdır.', true);
      return;
    }

    metinSor('Kokteyli Kaydet', 'Karışım adı (ör: Ramazan karışığı):', durum.aktifKokteylAdi || '', function (isim) {
      var mevcutIdx = -1;
      for (var j = 0; j < durum.kayitlilar.length; j++) {
        if (trKucuk(durum.kayitlilar[j].ad) === trKucuk(isim)) {
          mevcutIdx = j;
          break;
        }
      }

      var kayit = {
        id: mevcutIdx >= 0 ? durum.kayitlilar[mevcutIdx].id : kimlikUret('kokteyl'),
        ad: isim,
        kayitTarihi: new Date().toISOString(),
        satirlar: kaydedilecekSatirlar
      };

      if (mevcutIdx >= 0) {
        durum.kayitlilar[mevcutIdx] = kayit;
      } else {
        durum.kayitlilar.unshift(kayit);
      }

      durum.aktifKokteylAdi = isim;
      kayitlilariSakla();
      aktifKokteyliSakla();
      kokteylSatirlariniCiz();
      kayitliListeyiCiz();
      bildirimGoster('"' + isim + '" kaydedildi.');
    });
  }

  function kayitliKokteylAc(kayit) {
    var cozulmus = kayitliKokteylCoz(kayit, durum.urunler);
    var yeniSatirlar = [];
    var birikimli = 0;

    for (var i = 0; i < cozulmus.length; i++) {
      var c = cozulmus[i];
      if (!c.ad || !(c.kg > 0)) continue;
      birikimli = Math.round((birikimli + c.kg) * 1000) / 1000;
      yeniSatirlar.push({
        satirId: kimlikUret('s_' + i),
        urunId: c.urunId,
        ad: c.ad,
        miktarMetin: c.kg > 0 ? miktarMetniYaz(c.kg) : '',
        tartiMetin: birikimli > 0 ? miktarMetniYaz(birikimli) : '',
        kg: c.kg,
        fiyatMetin: c.fiyat !== null ? fiyatMetniYaz(c.fiyat) : '',
        fiyat: c.fiyat,
        fiyatElleDegisti: false,
        maliyet: c.maliyet,
        kilitli: c.kilitli,
        sinirAcik: c.minKg !== null || c.maxKg !== null,
        minMetin: c.minKg !== null ? miktarMetniYaz(c.minKg) : '',
        maxMetin: c.maxKg !== null ? miktarMetniYaz(c.maxKg) : '',
        minKg: c.minKg,
        maxKg: c.maxKg
      });
    }

    if (yeniSatirlar.length === 0) {
      yeniSatirlar.push(bosSatirOlustur());
    }

    durum.satirlar = yeniSatirlar;
    durum.aktifKokteylAdi = kayit.ad;
    oneriTemizle();
    aktifKokteyliSakla();
    sekmeDegistir('kokteyl');
    kokteylSatirlariniCiz();
    bildirimGoster('"' + kayit.ad + '" güncel ürün fiyatlarıyla açıldı.');
  }

  function kayitliListeyiCiz() {
    var kapsayici = document.getElementById('kayitliListe');
    if (!kapsayici) return;
    kapsayici.innerHTML = '';
    kayitliSayiRozetGuncelle();

    if (durum.kayitlilar.length === 0) {
      var bosP = document.createElement('p');
      bosP.className = 'aciklama-metni';
      bosP.textContent = 'Henüz kayıtlı kokteyl yok. Ana ekranda karışım hazırlayıp "Kaydet" düğmesine basabilirsiniz.';
      kapsayici.appendChild(bosP);
      return;
    }

    for (var i = 0; i < durum.kayitlilar.length; i++) {
      (function (kayit, idx) {
        var kart = document.createElement('div');
        kart.className = 'kayitli-kart';

        var ustDiv = document.createElement('div');
        var baslik = document.createElement('h3');
        baslik.textContent = kayit.ad;

        var cozulmus = kayitliKokteylCoz(kayit, durum.urunler);
        var parcalar = [];
        var eksikFiyatVar = false;
        for (var j = 0; j < cozulmus.length; j++) {
          if (!cozulmus[j].ad || !(cozulmus[j].kg > 0)) continue;
          parcalar.push(cozulmus[j].ad + ' (' + H.kgYaz(cozulmus[j].kg) + ')');
          if (cozulmus[j].fiyat === null || !(cozulmus[j].fiyat > 0)) {
            eksikFiyatVar = true;
          }
        }

        var icerikP = document.createElement('p');
        icerikP.className = 'kayitli-icerik-listesi';
        icerikP.textContent = parcalar.join(', ');

        var o = H.ozet(cozulmus.map(function (x) {
          return { ad: x.ad, kg: x.kg, fiyat: x.fiyat || 0 };
        }));

        var ozetDiv = document.createElement('div');
        ozetDiv.className = 'kayitli-guncel-ozet';
        if (eksikFiyatVar) {
          ozetDiv.textContent = H.kgYaz(o.toplamKg) + '  |  Fiyatı eksik ürün var';
        } else {
          ozetDiv.textContent = H.kgYaz(o.toplamKg) + '  |  ' + H.tlYaz(o.kgFiyati) + '/kg  |  ' + H.tlYaz(o.toplamTutar);
        }

        ustDiv.appendChild(baslik);
        ustDiv.appendChild(icerikP);
        ustDiv.appendChild(ozetDiv);

        var dugmeDiv = document.createElement('div');
        dugmeDiv.className = 'kayitli-kart-dugmeler';

        var acBtn = document.createElement('button');
        acBtn.type = 'button';
        acBtn.className = 'dugme dugme-ana';
        acBtn.textContent = 'Aç';
        acBtn.addEventListener('click', function () {
          kayitliKokteylAc(kayit);
        });

        var adlandirBtn = document.createElement('button');
        adlandirBtn.type = 'button';
        adlandirBtn.className = 'dugme dugme-ikincil';
        adlandirBtn.textContent = 'Yeniden Adlandır';
        adlandirBtn.addEventListener('click', function () {
          metinSor('Yeniden Adlandır', 'Yeni karışım adı:', kayit.ad, function (yeniAd) {
            if (durum.aktifKokteylAdi === kayit.ad) {
              durum.aktifKokteylAdi = yeniAd;
              aktifKokteyliSakla();
              kokteylSatirlariniCiz();
            }
            kayit.ad = yeniAd;
            kayitlilariSakla();
            kayitliListeyiCiz();
            bildirimGoster('Karışım adı güncellendi.');
          });
        });

        var silBtn = document.createElement('button');
        silBtn.type = 'button';
        silBtn.className = 'dugme dugme-tehlike-acik';
        silBtn.textContent = 'Sil';
        silBtn.addEventListener('click', function () {
          onaySor('Kayıtlı Kokteyli Sil', '"' + kayit.ad + '" silinsin mi?', 'Sil', function () {
            durum.kayitlilar.splice(idx, 1);
            kayitlilariSakla();
            kayitliListeyiCiz();
            bildirimGoster('"' + kayit.ad + '" silindi.');
          });
        });

        dugmeDiv.appendChild(acBtn);
        dugmeDiv.appendChild(adlandirBtn);
        dugmeDiv.appendChild(silBtn);

        kart.appendChild(ustDiv);
        kart.appendChild(dugmeDiv);
        kapsayici.appendChild(kart);
      })(durum.kayitlilar[i], i);
    }
  }

  // =========================================================================
  // FİŞ YAZDIRMA (80mm TERMAL) VE PANOYA KOPYALAMA
  // =========================================================================

  function fisDomDoldur(hedefEl, tarihMetin) {
    hedefEl.innerHTML = '';

    var gecerliSatirlar = gecerliKokteylSatirlariFiltrele(hesapSatirlariAl());
    var o = H.ozet(gecerliSatirlar);
    var adimTL = Number(durum.ayarlar.tutarYuvarlama) || 0;
    var yon = durum.ayarlar.yuvarlamaYonu || 'yakin';
    var odenecek = adimTL > 0 ? H.tutarYuvarla(o.toplamTutar, adimTL, yon) : o.toplamTutar;

    var baslik = document.createElement('div');
    baslik.className = 'fis-dukkan';
    baslik.textContent = durum.ayarlar.dukkanAdi || 'Kokteyl Hesaplama';

    var tarihDiv = document.createElement('div');
    tarihDiv.className = 'fis-tarih';
    tarihDiv.textContent = tarihMetin;

    var cizgi1 = document.createElement('div');
    cizgi1.className = 'fis-cizgi';

    hedefEl.appendChild(baslik);
    hedefEl.appendChild(tarihDiv);
    hedefEl.appendChild(cizgi1);

    for (var j = 0; j < gecerliSatirlar.length; j++) {
      var urunSatir = document.createElement('div');
      urunSatir.className = 'fis-urun-satir';
      var sol = document.createElement('span');
      sol.textContent = gecerliSatirlar[j].ad;
      var sag = document.createElement('span');
      sag.textContent = H.kgYaz(gecerliSatirlar[j].kg);
      urunSatir.appendChild(sol);
      urunSatir.appendChild(sag);
      hedefEl.appendChild(urunSatir);
    }

    var cizgi2 = document.createElement('div');
    cizgi2.className = 'fis-cizgi';
    hedefEl.appendChild(cizgi2);

    function toplamSatirEkle(etiket, deger) {
      var d = document.createElement('div');
      d.className = 'fis-toplam-satir';
      var s1 = document.createElement('span');
      s1.textContent = etiket;
      var s2 = document.createElement('span');
      s2.textContent = deger;
      d.appendChild(s1);
      d.appendChild(s2);
      hedefEl.appendChild(d);
    }

    toplamSatirEkle('Toplam Kilo:', H.kgYaz(o.toplamKg));
    toplamSatirEkle('Kg Fiyatı:', H.tlYaz(o.kgFiyati));
    toplamSatirEkle('Tutar:', H.tlYaz(o.toplamTutar));
    if (adimTL > 0 && Math.abs(odenecek - o.toplamTutar) > 0.004) {
      toplamSatirEkle('Ödenecek:', H.tlYaz(odenecek));
    }

    var cizgi3 = document.createElement('div');
    cizgi3.className = 'fis-cizgi';
    hedefEl.appendChild(cizgi3);

    var altNot = document.createElement('div');
    altNot.className = 'fis-alt-not';
    altNot.textContent = 'Bilgi fişidir, mali değeri yoktur.';
    hedefEl.appendChild(altNot);
  }

  function yazdirmaFisiniHazirla() {
    var fisEl = document.getElementById('yazdirmaFisi');
    fisDomDoldur(fisEl, tarihSaatYaz(new Date()));
  }

  function fisOnizleVeYazdirAc() {
    var gecerli = gecerliKokteylSatirlariFiltrele(hesapSatirlariAl());
    if (gecerli.length === 0) {
      bildirimGoster('Yazdırmak için en az bir satırda ürün ve miktar girin.', true);
      return;
    }

    var simdiMetin = tarihSaatYaz(new Date());
    var fisEl = document.getElementById('yazdirmaFisi');
    fisDomDoldur(fisEl, simdiMetin);

    var onizlemeKagit = document.createElement('div');
    onizlemeKagit.className = 'fis-onizleme-kagit';
    fisDomDoldur(onizlemeKagit, simdiMetin);

    modalAc({
      baslik: '80 mm Termal Fiş Önizleme',
      icerikEl: onizlemeKagit,
      dugmeler: [
        {
          etiket: 'Yazdır (Ctrl+P)',
          sinif: 'dugme-ana',
          tikla: function () {
            window.print();
          }
        },
        {
          etiket: 'Kapat',
          sinif: 'dugme-ikincil',
          tikla: modalKapat
        }
      ]
    });
  }

  function metinKutusuModalGoster(metin) {
    var sarici = document.createElement('div');
    var aciklama = document.createElement('p');
    aciklama.textContent = 'Metin seçili hazırlandı; kopyalayıp WhatsApp\'a yapıştırabilirsiniz:';
    var alan = document.createElement('textarea');
    alan.rows = 10;
    alan.readOnly = true;
    alan.value = metin;
    sarici.appendChild(aciklama);
    sarici.appendChild(alan);

    modalAc({
      baslik: 'Paylaşım Metni',
      icerikEl: sarici,
      odakEl: alan,
      dugmeler: [
        { etiket: 'Kapat', sinif: 'dugme-ana', tikla: modalKapat }
      ]
    });
    setTimeout(function () { alan.select(); }, 30);
  }

  function kokteylMetniniKopyala() {
    var gecerli = gecerliKokteylSatirlariFiltrele(hesapSatirlariAl());
    if (gecerli.length === 0) {
      bildirimGoster('Kopyalamak için en az bir satırda ürün ve miktar girin.', true);
      return;
    }

    var metin = fisMetniOlustur({
      dukkanAdi: durum.ayarlar.dukkanAdi,
      tarihMetin: tarihSaatYaz(new Date()),
      satirlar: gecerli,
      tutarYuvarlama: durum.ayarlar.tutarYuvarlama,
      yuvarlamaYonu: durum.ayarlar.yuvarlamaYonu
    });

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(metin).then(function () {
        bildirimGoster('Kokteyl özeti panoya kopyalandı.');
      }, function () {
        eskiKopyalaVeyaGoster(metin);
      });
    } else {
      eskiKopyalaVeyaGoster(metin);
    }
  }

  function eskiKopyalaVeyaGoster(metin) {
    var gecici = document.createElement('textarea');
    gecici.value = metin;
    gecici.style.position = 'fixed';
    gecici.style.left = '-9999px';
    document.body.appendChild(gecici);
    gecici.focus();
    gecici.select();
    var kopyalandi = false;
    try {
      kopyalandi = document.execCommand('copy');
    } catch (e) {
      kopyalandi = false;
    }
    document.body.removeChild(gecici);

    if (kopyalandi) {
      bildirimGoster('Kokteyl özeti panoya kopyalandı.');
    } else {
      metinKutusuModalGoster(metin);
    }
  }

  // =========================================================================
  // AYARLAR VE YEDEKLEME
  // =========================================================================

  function ayarFormunuDoldur() {
    document.getElementById('dukkanBaslik').textContent = durum.ayarlar.dukkanAdi || 'Kokteyl Hesaplama';
    var altBaslikEl = document.querySelector('.alt-baslik');
    if (altBaslikEl) altBaslikEl.style.display = durum.ayarlar.dukkanAdi ? '' : 'none';
    document.getElementById('ayarDukkanAdi').value = durum.ayarlar.dukkanAdi || '';
    document.getElementById('ayarTartiAdimi').value = String(durum.ayarlar.tartiAdimiG || 10);
    document.getElementById('ayarTutarYuvarlama').value = String(durum.ayarlar.tutarYuvarlama || 0);
    document.getElementById('ayarYuvarlamaYonu').value = durum.ayarlar.yuvarlamaYonu || 'yakin';
    document.getElementById('ayarEnDusukKar').value =
      durum.ayarlar.enDusukKarYuzde !== null ? fiyatMetniYaz(durum.ayarlar.enDusukKarYuzde) : '';
  }

  function ayarlariFormdanKaydet() {
    var enDusukMetin = document.getElementById('ayarEnDusukKar').value.trim();
    if (enDusukMetin !== '') {
      var karN = H.sayiOku(enDusukMetin);
      if (!isFinite(karN) || karN < 0 || karN > 100) {
        bildirimGoster('En düşük kâr yüzdesi 0 ile 100 arasında olmalıdır.', true);
        return;
      }
    }

    durum.ayarlar = ayarlariTemizle({
      dukkanAdi: document.getElementById('ayarDukkanAdi').value,
      tartiAdimiG: document.getElementById('ayarTartiAdimi').value,
      tutarYuvarlama: document.getElementById('ayarTutarYuvarlama').value,
      yuvarlamaYonu: document.getElementById('ayarYuvarlamaYonu').value,
      enDusukKarYuzde: enDusukMetin
    });

    ayarlariSakla();
    ayarFormunuDoldur();
    ozetGuncelle();
    oneriKutusunuGuncelle();
    bildirimGoster('Ayarlar kaydedildi.');
  }

  function yedekIndir() {
    var paket = {
      surum: 1,
      yedekTarihi: new Date().toISOString(),
      urunler: durum.urunler,
      kayitlilar: durum.kayitlilar,
      ayarlar: durum.ayarlar
    };
    var jsonMetin = JSON.stringify(paket, null, 2);
    var d = new Date();
    function iki(n) { return n < 10 ? '0' + n : String(n); }
    var dosyaAdi = 'kokteyl-yedek-' + d.getFullYear() + '-' + iki(d.getMonth() + 1) + '-' + iki(d.getDate()) + '.json';

    var blob = new Blob([jsonMetin], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = dosyaAdi;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    bildirimGoster('Yedek dosyası indirildi (' + dosyaAdi + ').');
  }

  function yedekDosyasiSecildi(dosya) {
    if (!dosya) return;
    var okuyucu = new FileReader();
    okuyucu.onload = function (e) {
      var kontrol = yedekDogrula(e.target.result);
      var onayKutu = document.getElementById('yedekOnayKutu');
      var ozetMetinEl = document.getElementById('yedekOzetMetin');

      if (!kontrol.gecerli) {
        durum.bekleyenYedek = null;
        onayKutu.classList.add('gizli');
        bildirimGoster('Yedek dosyası okunamadı: ' + kontrol.hata, true);
        return;
      }

      durum.bekleyenYedek = kontrol.veri;
      ozetMetinEl.textContent = kontrol.ozetMetin;
      onayKutu.classList.remove('gizli');
    };
    okuyucu.onerror = function () {
      bildirimGoster('Dosya okunurken hata oluştu.', true);
    };
    okuyucu.readAsText(dosya, 'UTF-8');
  }

  function bekleyenYedegiYukle() {
    if (!durum.bekleyenYedek) return;
    durum.urunler = durum.bekleyenYedek.urunler;
    durum.kayitlilar = durum.bekleyenYedek.kayitlilar;
    durum.ayarlar = durum.bekleyenYedek.ayarlar;
    durum.satirlar = [bosSatirOlustur()];
    durum.aktifKokteylAdi = '';
    durum.bekleyenYedek = null;
    oneriTemizle();

    urunleriSakla();
    kayitlilariSakla();
    ayarlariSakla();
    aktifKokteyliSakla();

    document.getElementById('yedekOnayKutu').classList.add('gizli');
    document.getElementById('yedekDosyaGirdi').value = '';

    ayarFormunuDoldur();
    urunTablosuCiz();
    kayitliListeyiCiz();
    kokteylSatirlariniCiz();
    bildirimGoster('Yedek başarıyla yüklendi.');
  }

  function tumVerileriSifirla() {
    onaySor(
      'Tüm Verileri Sil ve Sıfırla',
      'Bütün ürün fiyatları, eklenen ürünler, kayıtlı kokteyller ve ayarlar silinip ilk kurulum durumuna dönecek. Emin misiniz?',
      'Evet, Tümünü Sil',
      function () {
        durum.urunler = baslangicUrunleriOlustur();
        durum.kayitlilar = [];
        durum.ayarlar = varsayilanAyarlar();
        durum.satirlar = [bosSatirOlustur()];
        durum.aktifKokteylAdi = '';
        durum.ustUsteTartim = false;
        oneriTemizle();

        urunleriSakla();
        kayitlilariSakla();
        ayarlariSakla();
        aktifKokteyliSakla();

        ayarFormunuDoldur();
        urunTablosuCiz();
        kayitliListeyiCiz();
        kokteylSatirlariniCiz();
        bildirimGoster('Tüm veriler sıfırlandı.');
      }
    );
  }

  // =========================================================================
  // SEKME GEÇİŞİ VE OLAY BAĞLANTILARI
  // =========================================================================

  function sekmeDegistir(sekmeAdi) {
    var dugmeler = document.querySelectorAll('.sekme-dugme');
    for (var i = 0; i < dugmeler.length; i++) {
      var s = dugmeler[i].getAttribute('data-sekme');
      if (s === sekmeAdi) dugmeler[i].classList.add('aktif');
      else dugmeler[i].classList.remove('aktif');
    }

    var bolumler = ['kokteyl', 'urunler', 'kayitlilar', 'ayarlar'];
    for (var j = 0; j < bolumler.length; j++) {
      var el = document.getElementById('sekme-' + bolumler[j]);
      if (!el) continue;
      if (bolumler[j] === sekmeAdi) {
        el.classList.remove('gizli');
        el.classList.add('aktif');
      } else {
        el.classList.add('gizli');
        el.classList.remove('aktif');
      }
    }

    if (sekmeAdi === 'urunler') urunTablosuCiz();
    if (sekmeAdi === 'kayitlilar') kayitliListeyiCiz();
  }

  function mobilAracSekmeDegistir(aracAdi) {
    var sekmeler = document.querySelectorAll('.mobil-arac-sekme');
    for (var i = 0; i < sekmeler.length; i++) {
      if (sekmeler[i].getAttribute('data-arac') === aracAdi) sekmeler[i].classList.add('aktif');
      else sekmeler[i].classList.remove('aktif');
    }
    var paneller = document.querySelectorAll('[data-arac-panel]');
    for (var j = 0; j < paneller.length; j++) {
      if (paneller[j].getAttribute('data-arac-panel') === aracAdi) paneller[j].classList.add('aktif-arac');
      else paneller[j].classList.remove('aktif-arac');
    }
  }

  function olaylariBagla() {
    if (!depoKullanilabilir) {
      document.getElementById('depoUyari').classList.remove('gizli');
    }

    var sekmeDugmeleri = document.querySelectorAll('.sekme-dugme');
    for (var i = 0; i < sekmeDugmeleri.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          sekmeDegistir(btn.getAttribute('data-sekme'));
        });
      })(sekmeDugmeleri[i]);
    }

    var aracSekmeleri = document.querySelectorAll('.mobil-arac-sekme');
    for (var a = 0; a < aracSekmeleri.length; a++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          mobilAracSekmeDegistir(btn.getAttribute('data-arac'));
        });
      })(aracSekmeleri[a]);
    }

    document.getElementById('patronDugme').addEventListener('click', function () {
      patronGorunumuAyarla(!durum.patronAcik);
    });

    var etkilesimOlaylari = ['click', 'keydown', 'input', 'touchstart'];
    for (var eIdx = 0; eIdx < etkilesimOlaylari.length; eIdx++) {
      document.addEventListener(etkilesimOlaylari[eIdx], kullaniciEtkilesimiKaydet, true);
    }
    setInterval(function () {
      if (durum.patronAcik && patronZamanAsimiKontrol(durum.sonIslemMs, Date.now(), PATRON_ZAMAN_ASIMI_MS)) {
        patronGorunumuAyarla(false);
        bildirimGoster('10 dakika işlem yapılmadığı için Patron görünümü kapatıldı.');
      }
    }, 15000);

    // "+ Ürün Satırı Ekle": mevcut boş satır varsa yeni açmadan ona odaklanır
    document.getElementById('satirEkleDugme').addEventListener('click', satirEkleVeyaBosSatiraOdaklan);

    document.getElementById('ustUsteTartimSecim').addEventListener('change', function (e) {
      durum.ustUsteTartim = e.target.checked;
      if (durum.ustUsteTartim) {
        var topKg = 0;
        for (var k = 0; k < durum.satirlar.length; k++) {
          var st = durum.satirlar[k];
          if (st.kg > 0) {
            topKg = Math.round((topKg + st.kg) * 1000) / 1000;
            st.tartiMetin = miktarMetniYaz(topKg);
          } else {
            st.tartiMetin = '';
          }
        }
      }
      oneriTemizle();
      aktifKokteyliSakla();
      kokteylSatirlariniCiz();
    });

    document.getElementById('yeniKokteylDugme').addEventListener('click', function () {
      onaySor('Yeni Kokteyl', 'Ekrandaki mevcut karışım temizlensin mi?', 'Temizle', function () {
        durum.satirlar = [bosSatirOlustur()];
        durum.aktifKokteylAdi = '';
        oneriTemizle();
        document.getElementById('hedefFiyatGirdi').value = '';
        document.getElementById('hedefToplamKgGirdi').value = '';
        document.getElementById('hedefKgAnlasilan').textContent = '';
        document.getElementById('butceGirdi').value = '';
        document.getElementById('yeniToplamKgGirdi').value = '';
        document.getElementById('yeniToplamKgAnlasilan').textContent = '';
        aktifKokteyliSakla();
        kokteylSatirlariniCiz();
      });
    });

    document.getElementById('kokteylKaydetDugme').addEventListener('click', mevcutKokteyliKaydet);
    document.getElementById('fisOnizleDugme').addEventListener('click', fisOnizleVeYazdirAc);
    document.getElementById('kopyalaDugme').addEventListener('click', kokteylMetniniKopyala);

    document.getElementById('hedefOnerDugme').addEventListener('click', hedefFiyatOner);
    document.getElementById('hedefFiyatGirdi').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); hedefFiyatOner(); }
    });

    var hedefKgGirdi = document.getElementById('hedefToplamKgGirdi');
    var hedefKgAnlasilan = document.getElementById('hedefKgAnlasilan');
    hedefKgGirdi.addEventListener('input', function () {
      var ok = miktarOku(hedefKgGirdi.value);
      hedefKgAnlasilan.textContent = ok.anlasilan;
    });
    hedefKgGirdi.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); hedefFiyatOner(); }
    });

    document.getElementById('oneriUygulaDugme').addEventListener('click', function () {
      if (!durum.oneri || !durum.oneri.sonuc || !durum.oneri.sonuc.tamam) return;
      var kglar = durum.oneri.sonuc.kglar.slice();
      oneriTemizle();
      satirKglariniUygula(kglar);
      bildirimGoster('Hedef fiyat önerisi uygulandı.');
    });

    document.getElementById('oneriVazgecDugme').addEventListener('click', function () {
      oneriTemizle();
    });

    document.getElementById('butceUygulaDugme').addEventListener('click', butceyeUyarla);
    document.getElementById('butceGirdi').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); butceyeUyarla(); }
    });

    var yeniToplamGirdi = document.getElementById('yeniToplamKgGirdi');
    var yeniToplamAnlasilan = document.getElementById('yeniToplamKgAnlasilan');
    yeniToplamGirdi.addEventListener('input', function () {
      var ok = miktarOku(yeniToplamGirdi.value);
      yeniToplamAnlasilan.textContent = ok.anlasilan;
    });
    yeniToplamGirdi.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); toplamKiloyuDegistir(); }
    });
    document.getElementById('kiloDegistirDugme').addEventListener('click', toplamKiloyuDegistir);

    document.getElementById('urunListeArama').addEventListener('input', urunTablosuCiz);
    document.getElementById('yeniUrunEkleDugme').addEventListener('click', yeniUrunEkle);
    document.getElementById('yeniUrunAd').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); document.getElementById('yeniUrunFiyat').focus(); }
    });
    document.getElementById('yeniUrunFiyat').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); yeniUrunEkle(); }
    });

    document.getElementById('ayarKaydetDugme').addEventListener('click', ayarlariFormdanKaydet);
    document.getElementById('yedekIndirDugme').addEventListener('click', yedekIndir);
    document.getElementById('yedekDosyaGirdi').addEventListener('change', function (e) {
      var dosyalar = e.target.files;
      if (dosyalar && dosyalar.length > 0) {
        yedekDosyasiSecildi(dosyalar[0]);
      }
    });
    document.getElementById('yedekYukleOnayDugme').addEventListener('click', bekleyenYedegiYukle);
    document.getElementById('yedekYukleIptalDugme').addEventListener('click', function () {
      durum.bekleyenYedek = null;
      document.getElementById('yedekOnayKutu').classList.add('gizli');
      document.getElementById('yedekDosyaGirdi').value = '';
    });
    document.getElementById('verileriSifirlaDugme').addEventListener('click', tumVerileriSifirla);

    document.getElementById('modalArkaplan').addEventListener('click', function (e) {
      if (e.target.id === 'modalArkaplan') modalKapat();
    });

    window.addEventListener('beforeprint', yazdirmaFisiniHazirla);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        modalKapat();
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) {
        yazdirmaFisiniHazirla();
      }
    });
  }

  // =========================================================================
  // KOLAY MOD: DEFTER (Ürün | Miktar | Alış fiyatı | Tutar | Satış fiyatı | Tutar)
  // =========================================================================
  var DEFTER_ANAHTAR = 'kokteyl.v1.defter';
  var DEFTER_EN_AZ_SATIR = 7;
  var DEFTER_EN_COK_SATIR = 20;
  var defterSatirlar = null;
  var defterSekme = 'satis';
  var defterOneriKglar = null;

  // Defterde miktar kilo ile yazılır: 0,35 / 1,5 / 2
  function defterKgYaz(kg) {
    if (!isFinite(kg) || kg <= 0) return '';
    var y = Math.round(kg * 1000) / 1000;
    return y.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 3 });
  }

  // Defter miktarı: birimsiz sayı kilo (25 = 25 kg); gram için "500 g" yazılır
  function defterMiktarOku(metin) {
    var ham = String(metin == null ? '' : metin).trim();
    if (ham !== '' && /^\d+([.,]\d+)?$/.test(ham)) {
      var k = H.sayiOku(ham.replace('.', ','));
      if (isFinite(k) && k >= 0) {
        k = Math.round(k * 1000000) / 1000000;
        return { gecerli: true, bos: false, kg: k, anlasilan: '= ' + H.kgYaz(k) };
      }
    }
    return miktarOku(metin);
  }

  function defterBosSatir() { return { ad: '', miktarMetin: '', alisMetin: '', satisMetin: '' }; }

  function defterOku() {
    var d = depoOku(DEFTER_ANAHTAR);
    var satirlar = (d && d.satirlar && d.satirlar.length) ? d.satirlar : [];
    var temiz = [];
    for (var i = 0; i < satirlar.length && i < DEFTER_EN_COK_SATIR; i++) {
      var s = satirlar[i] || {};
      temiz.push({
        ad: String(s.ad || ''),
        miktarMetin: String(s.miktarMetin || ''),
        alisMetin: String(s.alisMetin || ''),
        satisMetin: String(s.satisMetin || s.fiyatMetin || '')
      });
    }
    while (temiz.length < DEFTER_EN_AZ_SATIR) temiz.push(defterBosSatir());
    if (d && (d.sekme === 'alis' || d.sekme === 'satis' || d.sekme === 'stok')) defterSekme = d.sekme;
    return temiz;
  }

  function defterSakla() { depoYaz(DEFTER_ANAHTAR, { satirlar: defterSatirlar, sekme: defterSekme }); }

  function pozitifSayi(metin) {
    var f = H.sayiOku(metin);
    return (isFinite(f) && f > 0) ? f : 0;
  }

  function defterUrunBul(ad) {
    var a = trKucuk(String(ad || '').trim());
    if (!a) return null;
    for (var i = 0; i < durum.urunler.length; i++) {
      if (trKucuk(durum.urunler[i].ad) === a) return durum.urunler[i];
    }
    return null;
  }

  function defterListeyiDoldur() {
    var dl = document.getElementById('defterUrunListesi');
    if (!dl) return;
    dl.innerHTML = '';
    var sirali = durum.urunler.slice().sort(function (x, y) {
      return (y.kullanimSayisi || 0) - (x.kullanimSayisi || 0);
    });
    for (var i = 0; i < sirali.length; i++) {
      var o = document.createElement('option');
      o.value = sirali[i].ad;
      dl.appendChild(o);
    }
  }

  // Yeni ürün adı stok listesine eklenir (fiyatsız). Satırda elle yazılan fiyat stoğa yazılmaz.
  function defterYeniUrunuKaydet(ad) {
    ad = String(ad || '').trim();
    if (!ad || defterUrunBul(ad)) return;
    durum.urunler.unshift({
      id: kimlikUret('urun'), ad: ad, fiyat: null, maliyet: null,
      kokteyldeGoster: true, guncellemeTarihi: null, kullanimSayisi: 1
    });
    urunleriSakla();
    defterListeyiDoldur();
  }

  // Ürün kutusuna dokununca açılan liste (Android WebView datalist'i boş kutuda açmıyor)
  var urunAcilir = null;
  var urunAcilirGirdi = null;
  var urunAcilirKapatZamani = null;
  var urunAcilirSec = null;

  function urunAcilirKapat() {
    if (urunAcilir) urunAcilir.style.display = 'none';
    urunAcilirGirdi = null;
  }

  function urunAcilirGoster(girdi, sec) {
    if (urunAcilirKapatZamani) { clearTimeout(urunAcilirKapatZamani); urunAcilirKapatZamani = null; }
    if (!urunAcilir) {
      urunAcilir = document.createElement('div');
      urunAcilir.id = 'urunAcilir';
      urunAcilir.className = 'urun-acilir';
      document.body.appendChild(urunAcilir);
      window.addEventListener('resize', function () {
        // Klavye açılınca pencere küçülür: listeyi kapatma, yeniden konumla
        if (urunAcilirGirdi && document.activeElement === urunAcilirGirdi && urunAcilirSec) {
          urunAcilirGoster(urunAcilirGirdi, urunAcilirSec);
        } else {
          urunAcilirKapat();
        }
      });
    }
    urunAcilirGirdi = girdi;
    urunAcilirSec = sec;
    var aranan = trKucuk(girdi.value.trim());
    var alan = defterSekme === 'alis' ? 'maliyet' : 'fiyat';
    var liste = durum.urunler.filter(function (u) {
      return !aranan || trKucuk(u.ad).indexOf(aranan) >= 0;
    });
    liste.sort(function (x, y) {
      var fx = x[alan] > 0 ? 1 : 0, fy = y[alan] > 0 ? 1 : 0;
      if (fx !== fy) return fy - fx;
      var k = (y.kullanimSayisi || 0) - (x.kullanimSayisi || 0);
      return k !== 0 ? k : x.ad.localeCompare(y.ad, 'tr');
    });
    if (liste.length === 1 && trKucuk(liste[0].ad) === aranan) liste = [];
    urunAcilir.innerHTML = '';
    if (!liste.length) { urunAcilir.style.display = 'none'; return; }
    for (var i = 0; i < liste.length; i++) {
      (function (u) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'urun-acilir-oge';
        var ad = document.createElement('span'); ad.textContent = u.ad;
        var f = document.createElement('span'); f.className = 'urun-acilir-fiyat';
        f.textContent = u[alan] > 0 ? fiyatMetniYaz(u[alan]) + ' TL' : '';
        b.appendChild(ad); b.appendChild(f);
        b.addEventListener('mousedown', function (e) { e.preventDefault(); });
        b.addEventListener('click', function () { urunAcilirKapat(); sec(u); });
        urunAcilir.appendChild(b);
      })(liste[i]);
    }
    var r = girdi.getBoundingClientRect();
    var ust = window.pageYOffset || document.documentElement.scrollTop;
    var sol = window.pageXOffset || document.documentElement.scrollLeft;
    var genislik = Math.max(r.width * 1.6, 220);
    if (genislik > window.innerWidth - 8) genislik = window.innerWidth - 8;
    var x = r.left + sol;
    if (x + genislik > sol + window.innerWidth - 4) x = sol + window.innerWidth - 4 - genislik;
    urunAcilir.style.left = x + 'px';
    urunAcilir.style.top = (r.bottom + ust) + 'px';
    urunAcilir.style.width = genislik + 'px';
    urunAcilir.style.display = 'block';
  }

  function urunAcilirBagla(girdi, sec) {
    girdi.addEventListener('focus', function () { urunAcilirGoster(girdi, sec); });
    girdi.addEventListener('click', function () { urunAcilirGoster(girdi, sec); });
    girdi.addEventListener('input', function () { urunAcilirGoster(girdi, sec); });
    girdi.addEventListener('blur', function () {
      urunAcilirKapatZamani = setTimeout(function () {
        if (urunAcilirGirdi === girdi) urunAcilirKapat();
      }, 250);
    });
    girdi.addEventListener('keydown', function (e) { if (e.key === 'Escape') urunAcilirKapat(); });
  }

  function defterOzetGuncelle() {
    var kg = 0, alis = 0, satis = 0, alisEksik = false, satisEksik = false;
    for (var i = 0; i < defterSatirlar.length; i++) {
      var s = defterSatirlar[i];
      var m = defterMiktarOku(s.miktarMetin);
      var k = m.gecerli ? m.kg : 0;
      if (!(k > 0)) continue;
      kg += k;
      var a = pozitifSayi(s.alisMetin), sf = pozitifSayi(s.satisMetin);
      if (a > 0) alis += k * a; else alisEksik = true;
      if (sf > 0) satis += k * sf; else satisEksik = true;
    }
    var kgMetin = kg > 0 ? H.kgYaz(kg) : '0 g';
    document.getElementById('defterToplamKgA').textContent = kgMetin;
    document.getElementById('defterToplamKgS').textContent = kgMetin;
    document.getElementById('defterAlisTutar').textContent = alisEksik ? 'Fiyat eksik' : H.tlYaz(alis);
    document.getElementById('defterAlisKg').textContent = alisEksik ? 'Fiyat eksik' : H.tlYaz(kg > 0 ? alis / kg : 0);
    document.getElementById('defterSatisTutar').textContent = satisEksik ? 'Fiyat eksik' : H.tlYaz(satis);
    document.getElementById('defterSatisKg').textContent = satisEksik ? 'Fiyat eksik' : H.tlYaz(kg > 0 ? satis / kg : 0);
  }

  function defterOneriKapat() {
    defterOneriKglar = null;
    var kutu = document.getElementById('defterOneri');
    if (kutu) kutu.classList.add('gizli');
    var bolum = document.getElementById('defter');
    if (bolum) bolum.classList.remove('oneri-acik');
    var ipuclari = document.querySelectorAll('.d-oneri-ipucu');
    for (var i = 0; i < ipuclari.length; i++) { ipuclari[i].textContent = ''; }
  }

  function defterGirdi(sinif, etiket, deger, sayisal) {
    var g = document.createElement('input');
    g.type = 'text';
    g.className = 'd-girdi ' + sinif;
    if (sayisal) g.setAttribute('inputmode', 'decimal');
    g.setAttribute('aria-label', etiket);
    g.autocomplete = 'off';
    g.value = deger;
    return g;
  }

  function defterCiz() {
    var govde = document.getElementById('defterGovde');
    if (!govde) return;
    govde.innerHTML = '';
    for (var i = 0; i < defterSatirlar.length; i++) {
      (function (idx) {
        var s = defterSatirlar[idx];
        var no = (idx + 1) + '. satır ';
        var tr = document.createElement('tr');

        var tdAd = document.createElement('td');
        var adGirdi = defterGirdi('d-ad', no + 'ürün', s.ad, false);
        tdAd.appendChild(adGirdi);

        var tdMiktar = document.createElement('td');
        var miktarGirdi = defterGirdi('d-sayi d-miktar-girdi', no + 'miktar', s.miktarMetin, true);
        var ipucu = document.createElement('div'); ipucu.className = 'd-ipucu';
        var oneriIpucu = document.createElement('div'); oneriIpucu.className = 'd-oneri-ipucu';
        tdMiktar.appendChild(miktarGirdi); tdMiktar.appendChild(ipucu); tdMiktar.appendChild(oneriIpucu);

        var tdAlis = document.createElement('td'); tdAlis.className = 'd-alis';
        var alisGirdi = defterGirdi('d-sayi', no + 'alış kg fiyatı', s.alisMetin, true);
        tdAlis.appendChild(alisGirdi);
        var tdAlisTutar = document.createElement('td'); tdAlisTutar.className = 'd-tutar-hucre d-alis';

        var tdSatis = document.createElement('td'); tdSatis.className = 'd-satis';
        var satisGirdi = defterGirdi('d-sayi', no + 'satış kg fiyatı', s.satisMetin, true);
        tdSatis.appendChild(satisGirdi);
        var tdSatisTutar = document.createElement('td'); tdSatisTutar.className = 'd-tutar-hucre d-satis';

        function satirGuncelle() {
          var m = defterMiktarOku(s.miktarMetin);
          var k = m.gecerli ? m.kg : 0;
          ipucu.textContent = (k > 0 && k < 1) ? m.anlasilan.replace('= ', '') : '';
          miktarGirdi.classList.toggle('hatali-girdi', !(m.bos || m.gecerli));
          var a = pozitifSayi(s.alisMetin), sf = pozitifSayi(s.satisMetin);
          tdAlisTutar.textContent = (k > 0 && a > 0) ? H.tlYaz(k * a).replace(' TL', '') : '';
          tdSatisTutar.textContent = (k > 0 && sf > 0) ? H.tlYaz(k * sf).replace(' TL', '') : '';
          defterOzetGuncelle();
        }

        function stokFiyatlariniCek(zorla) {
          var u = defterUrunBul(s.ad);
          if (!u) return;
          if (u.maliyet > 0 && (zorla || !s.alisMetin)) { s.alisMetin = fiyatMetniYaz(u.maliyet); alisGirdi.value = s.alisMetin; }
          if (u.fiyat > 0 && (zorla || !s.satisMetin)) { s.satisMetin = fiyatMetniYaz(u.fiyat); satisGirdi.value = s.satisMetin; }
        }

        function sonSatirsaEkle() {
          var son = defterSatirlar[defterSatirlar.length - 1];
          if (idx === defterSatirlar.length - 1 && (son.ad || son.miktarMetin) && defterSatirlar.length < DEFTER_EN_COK_SATIR) {
            defterSatirlar.push(defterBosSatir());
            defterSakla();
            defterCiz();
            return true;
          }
          return false;
        }

        function sonrakiSatiraGit() {
          var eklendi = sonSatirsaEkle();
          var adlar = document.querySelectorAll('#defterGovde .d-ad');
          if (adlar[idx + 1]) adlar[idx + 1].focus();
          return eklendi;
        }

        adGirdi.addEventListener('input', function () {
          defterOneriKapat();
          s.ad = adGirdi.value;
          stokFiyatlariniCek(false);
          defterSakla();
          satirGuncelle();
        });
        adGirdi.addEventListener('change', function () {
          var u = defterUrunBul(s.ad);
          if (u) {
            s.ad = u.ad; adGirdi.value = u.ad;
            u.kullanimSayisi = (u.kullanimSayisi || 0) + 1;
            urunleriSakla();
            stokFiyatlariniCek(true);
          }
          defterSakla();
          satirGuncelle();
        });
        urunAcilirBagla(adGirdi, function (u) {
          defterOneriKapat();
          s.ad = u.ad; adGirdi.value = u.ad;
          u.kullanimSayisi = (u.kullanimSayisi || 0) + 1;
          urunleriSakla();
          stokFiyatlariniCek(true);
          defterSakla();
          satirGuncelle();
          miktarGirdi.focus();
        });
        miktarGirdi.addEventListener('input', function () {
          defterOneriKapat(); s.miktarMetin = miktarGirdi.value; defterSakla(); satirGuncelle();
        });
        alisGirdi.addEventListener('input', function () {
          defterOneriKapat(); s.alisMetin = alisGirdi.value; defterSakla(); satirGuncelle();
        });
        satisGirdi.addEventListener('input', function () {
          defterOneriKapat(); s.satisMetin = satisGirdi.value; defterSakla(); satirGuncelle();
        });

        // Enter: ürün -> miktar -> (görünen) fiyat -> sonraki satır
        function enterIle(el, sonraki) {
          el.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            var hedef = sonraki();
            if (hedef) hedef.focus(); else sonrakiSatiraGit();
          });
        }
        function fiyatAlani() { return defterSekme === 'alis' ? alisGirdi : satisGirdi; }
        enterIle(adGirdi, function () { urunAcilirKapat(); return miktarGirdi; });
        enterIle(miktarGirdi, function () { return fiyatAlani(); });
        enterIle(alisGirdi, function () { return window.innerWidth >= 760 ? satisGirdi : null; });
        enterIle(satisGirdi, function () { return null; });
        miktarGirdi.addEventListener('change', function () { sonSatirsaEkle(); });

        tr.appendChild(tdAd); tr.appendChild(tdMiktar);
        tr.appendChild(tdAlis); tr.appendChild(tdAlisTutar);
        tr.appendChild(tdSatis); tr.appendChild(tdSatisTutar);
        govde.appendChild(tr);
        satirGuncelle();
      })(i);
    }
  }

  function defterSekmeAyarla(ad) {
    defterSekme = ad;
    urunAcilirKapat();
    var dugmeler = document.querySelectorAll('.defter-sekme');
    for (var i = 0; i < dugmeler.length; i++) {
      dugmeler[i].classList.toggle('aktif', dugmeler[i].getAttribute('data-dsekme') === ad);
    }
    var bolum = document.getElementById('defter');
    bolum.classList.toggle('defter-alis', ad === 'alis');
    bolum.classList.toggle('defter-satis', ad !== 'alis');
    document.getElementById('defterHesapAlani').classList.toggle('gizli', ad === 'stok');
    document.getElementById('defterStokAlani').classList.toggle('gizli', ad !== 'stok');
    document.getElementById('defterHedefEtiket').textContent = ad === 'alis' ? '1 kg maliyet ne olsun?' : '1 kg satış fiyatı ne olsun?';
    document.getElementById('defterHedef').value = '';
    defterOneriKapat();
    if (ad === 'stok') stokCiz();
    defterSakla();
  }

  // ----- STOK BİLGİLERİ (ürün | alış kg fiyatı | satış kg fiyatı)
  function stokCiz() {
    var govde = document.getElementById('stokGovde');
    govde.innerHTML = '';
    var liste = durum.urunler.slice().sort(function (x, y) { return x.ad.localeCompare(y.ad, 'tr'); });
    for (var i = 0; i < liste.length; i++) {
      (function (u) {
        var tr = document.createElement('tr');
        var tdAd = document.createElement('td');
        var adGirdi = defterGirdi('d-ad', u.ad + ' adı', u.ad, false);
        tdAd.appendChild(adGirdi);
        var tdA = document.createElement('td');
        var aGirdi = defterGirdi('d-sayi s-alis', u.ad + ' alış kg fiyatı', u.maliyet > 0 ? fiyatMetniYaz(u.maliyet) : '', true);
        tdA.appendChild(aGirdi);
        var tdS = document.createElement('td');
        var sGirdi = defterGirdi('d-sayi s-satis', u.ad + ' satış kg fiyatı', u.fiyat > 0 ? fiyatMetniYaz(u.fiyat) : '', true);
        tdS.appendChild(sGirdi);
        var tdSil = document.createElement('td');
        var sil = document.createElement('button');
        sil.type = 'button'; sil.className = 'stok-sil'; sil.textContent = '\u00D7';
        sil.setAttribute('aria-label', u.ad + ' sil');
        tdSil.appendChild(sil);

        adGirdi.addEventListener('change', function () {
          var yeni = adGirdi.value.trim();
          if (!yeni) { adGirdi.value = u.ad; return; }
          u.ad = yeni; urunleriSakla(); defterListeyiDoldur();
        });
        function fiyatKaydet(girdi, alan) {
          var f = pozitifSayi(girdi.value);
          u[alan] = f > 0 ? f : null;
          u.guncellemeTarihi = new Date().toISOString();
          urunleriSakla();
        }
        aGirdi.addEventListener('input', function () { fiyatKaydet(aGirdi, 'maliyet'); });
        sGirdi.addEventListener('input', function () { fiyatKaydet(sGirdi, 'fiyat'); });
        var sira = [adGirdi, aGirdi, sGirdi];
        for (var k = 0; k < sira.length; k++) {
          (function (el, kk) {
            el.addEventListener('keydown', function (e) {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              if (kk < 2) { sira[kk + 1].focus(); return; }
              var satirlar = document.querySelectorAll('#stokGovde tr');
              var sonraki = tr.nextSibling;
              if (sonraki) { sonraki.querySelectorAll('input')[1].focus(); }
            });
          })(sira[k], k);
        }
        sil.addEventListener('click', function () {
          if (!window.confirm('"' + u.ad + '" stok listesinden silinsin mi?')) return;
          var yer = durum.urunler.indexOf(u);
          if (yer >= 0) durum.urunler.splice(yer, 1);
          urunleriSakla(); defterListeyiDoldur(); stokCiz();
        });

        tr.appendChild(tdAd); tr.appendChild(tdA); tr.appendChild(tdS); tr.appendChild(tdSil);
        govde.appendChild(tr);
      })(liste[i]);
    }
  }

  function stokUrunEkle() {
    var g = document.getElementById('stokYeniAd');
    var ad = g.value.trim();
    if (!ad) { g.focus(); return; }
    var varOlan = defterUrunBul(ad);
    if (varOlan) { ad = varOlan.ad; } else { defterYeniUrunuKaydet(ad); }
    g.value = '';
    stokCiz();
    var ilk = null, satirlar = document.querySelectorAll('#stokGovde tr');
    for (var i = 0; i < satirlar.length; i++) {
      if (satirlar[i].querySelector('input').value === ad) { ilk = satirlar[i]; break; }
    }
    if (ilk) { ilk.scrollIntoView({ block: 'center' }); ilk.querySelectorAll('input')[1].focus(); }
  }

  function defterOner() {
    defterOneriKapat();
    var hedef = H.sayiOku(document.getElementById('defterHedef').value);
    var alan = defterSekme === 'alis' ? 'alisMetin' : 'satisMetin';
    var idxler = [], satirlar = [];
    for (var i = 0; i < defterSatirlar.length; i++) {
      var m = defterMiktarOku(defterSatirlar[i].miktarMetin);
      if (m.gecerli && m.kg > 0) {
        idxler.push(i);
        var f = pozitifSayi(defterSatirlar[i][alan]);
        satirlar.push({ ad: defterSatirlar[i].ad || ('Satır ' + (i + 1)), kg: m.kg, fiyat: f > 0 ? f : '' });
      }
    }
    var kutu = document.getElementById('defterOneri');
    var mesaj = document.getElementById('defterOneriMesaj');
    var uygula = document.getElementById('defterOneriUygula');
    kutu.classList.remove('gizli');
    if (satirlar.length < 2) {
      mesaj.textContent = 'Öneri için en az iki ürünün miktarını ve fiyatını yazın.';
      uygula.classList.add('gizli');
      return;
    }
    var sonuc = H.hedefFiyataGoreOner({ satirlar: satirlar, hedefKgFiyati: hedef, adimKg: 0.001 });
    mesaj.textContent = sonuc.tamam ? ('Önerilen miktarlar yeşil kutularda (toplam kilo aynı). ' + sonuc.mesaj) : sonuc.mesaj;
    if (!sonuc.tamam) { uygula.classList.add('gizli'); return; }
    uygula.classList.remove('gizli');
    document.getElementById('defter').classList.add('oneri-acik');
    defterOneriKglar = {};
    var ipuclari = document.querySelectorAll('#defterGovde .d-oneri-ipucu');
    for (var j = 0; j < idxler.length; j++) {
      defterOneriKglar[idxler[j]] = sonuc.kglar[j];
      if (ipuclari[idxler[j]]) ipuclari[idxler[j]].textContent = defterKgYaz(sonuc.kglar[j]) + ' kg';
    }
  }

  function defterOneriUygula() {
    if (!defterOneriKglar) return;
    for (var k in defterOneriKglar) {
      if (Object.prototype.hasOwnProperty.call(defterOneriKglar, k)) {
        defterSatirlar[Number(k)].miktarMetin = defterKgYaz(defterOneriKglar[k]);
      }
    }
    defterSakla();
    defterOneriKapat();
    defterCiz();
  }

  function defterKur() {
    defterSatirlar = defterOku();
    defterListeyiDoldur();
    defterCiz();
    var sekmeler = document.querySelectorAll('.defter-sekme');
    for (var i = 0; i < sekmeler.length; i++) {
      (function (b) {
        b.addEventListener('click', function () { defterSekmeAyarla(b.getAttribute('data-dsekme')); });
      })(sekmeler[i]);
    }
    defterSekmeAyarla(defterSekme);
    document.getElementById('defterOnerDugme').addEventListener('click', defterOner);
    document.getElementById('defterHedef').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); defterOner(); }
    });
    document.getElementById('defterOneriUygula').addEventListener('click', defterOneriUygula);
    document.getElementById('defterOneriVazgec').addEventListener('click', defterOneriKapat);
    document.getElementById('stokEkleDugme').addEventListener('click', stokUrunEkle);
    document.getElementById('stokYeniAd').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); stokUrunEkle(); }
    });
    document.getElementById('defterTemizleDugme').addEventListener('click', function () {
      if (!window.confirm('Bütün satırlar temizlensin mi? Stok listesi ve fiyatlar silinmez.')) return;
      defterSatirlar = [];
      while (defterSatirlar.length < DEFTER_EN_AZ_SATIR) defterSatirlar.push(defterBosSatir());
      document.getElementById('defterHedef').value = '';
      defterOneriKapat();
      defterSakla();
      defterCiz();
    });
  }

  // KOLAY / AYRINTILI MOD (seçim hatırlanır, varsayılan kolay)
  var MOD_ANAHTAR = 'kokteyl.v1.mod';

  function modOku() {
    try {
      var m = depoKullanilabilir ? window.localStorage.getItem(MOD_ANAHTAR) : bellekDepo[MOD_ANAHTAR];
      return m === 'ayrintili' ? 'ayrintili' : 'kolay';
    } catch (e) {
      return 'kolay';
    }
  }

  function modAyarla(mod, kaydet) {
    var kolay = mod !== 'ayrintili';
    document.body.classList.toggle('kolay-mod', kolay);
    var dugme = document.getElementById('modDugme');
    if (dugme) {
      dugme.textContent = kolay ? 'Ayrıntılı' : 'Kolay';
      dugme.setAttribute('title', kolay ? 'Ayrıntılı moda geç (kilit, bütçe, kayıt, fiş, ürün listesi)' : 'Kolay moda geç');
      dugme.setAttribute('aria-label', dugme.getAttribute('title'));
    }
    if (kolay) {
      if (defterSatirlar) { defterListeyiDoldur(); defterCiz(); if (defterSekme === 'stok') stokCiz(); }
      sekmeDegistir('kokteyl');
      mobilAracSekmeDegistir('hedef');
      if (durum.patronAcik) patronGorunumuAyarla(false);
      var tartim = document.getElementById('ustUsteTartimSecim');
      if (tartim && tartim.checked) {
        tartim.checked = false;
        var ev = document.createEvent('HTMLEvents');
        ev.initEvent('change', true, false);
        tartim.dispatchEvent(ev);
      }
      // Kolay modda görünmeyen kilit ve sınırlar öneriyi etkilemesin
      var degisti = false;
      for (var i = 0; i < durum.satirlar.length; i++) {
        var st = durum.satirlar[i];
        if (st.kilitli || st.sinirAcik || st.minMetin || st.maxMetin || st.minKg !== null || st.maxKg !== null) {
          st.kilitli = false; st.sinirAcik = false; st.minMetin = ''; st.maxMetin = ''; st.minKg = null; st.maxKg = null;
          degisti = true;
        }
      }
      if (degisti) { aktifKokteyliSakla(); kokteylSatirlariniCiz(); }
      var htk = document.getElementById('hedefToplamKgGirdi');
      if (htk) htk.value = '';
    }
    if (kaydet) {
      bellekDepo[MOD_ANAHTAR] = kolay ? 'kolay' : 'ayrintili';
      if (depoKullanilabilir) {
        try { window.localStorage.setItem(MOD_ANAHTAR, kolay ? 'kolay' : 'ayrintili'); } catch (e) { /* yoksay */ }
      }
    }
  }

  function baslat() {
    verileriYukle();
    ayarFormunuDoldur();
    eskiFiyatRozetGuncelle();
    kayitliSayiRozetGuncelle();
    olaylariBagla();
    patronGorunumuAyarla(false);
    kokteylSatirlariniCiz();
    defterKur();
    modAyarla(modOku(), false);
    document.getElementById('modDugme').addEventListener('click', function () {
      modAyarla(document.body.classList.contains('kolay-mod') ? 'ayrintili' : 'kolay', true);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', baslat);
  } else {
    baslat();
  }
})(typeof window !== 'undefined' ? window : this);
