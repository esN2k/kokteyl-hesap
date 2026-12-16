# Kokteyl hesaplayıcı: kalıcı kurallar

- Arayüz ve bütün metinler Türkçe. Sayılar Türk biçiminde (1.250,50 TL, 0,350 kg).
- Sunucu yok, internet yok, CDN yok, çerçeve (React, Vue vb.) yok, derleme adımı yok. Düz HTML + CSS + JavaScript.
- Hedef tarayıcılar: Windows 7'de Chrome 109 ve Firefox 115 ESR, telefonda güncel Chrome ve Safari. JavaScript sözdizimi ES2017'yi geçmesin: `?.`, `??`, sınıf alanları, `import`/`export`, `type="module"` yok. Dosya çift tıkla (file://) açıldığında çalışmalı.
- Veriler yalnız tarayıcının localStorage'ında. Dışarıya hiçbir istek atılmaz (analitik, font, API yok).
- `hesap.js` hesap çekirdeğidir ve testlidir. Değiştirirsen `node hesap.test.js` geçmeli, yeni davranışa test ekle.
- Gerçek fiyat uydurma. Örnek ürünlerin fiyat alanı boş kalır; testlerdeki fiyatlar örnek olduğu açıkça yazılı kalır.
- Maliyet ve kâr hiçbir zaman yazdırılmaz, paylaşılan metne girmez, "Patron görünümü" kapalıyken ekranda görünmez.
- Wolvox, yazarkasa, stok, kullanıcı girişi, bulut eşitleme bu işin kapsamı dışında.
