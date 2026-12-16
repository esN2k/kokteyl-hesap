/*
 * Tek dosya dağıtım üreticisi: node birlestir.js
 * index.html içine stil.css, hesap.js ve uygulama.js dosyalarını gömerek
 * masaüstüne veya telefona tek dosya olarak kopyalanabilen dagitim/kokteyl.html üretir.
 */
var fs = require('fs');
var path = require('path');

var kokDizin = __dirname;
var html = fs.readFileSync(path.join(kokDizin, 'index.html'), 'utf8');
var css = fs.readFileSync(path.join(kokDizin, 'stil.css'), 'utf8');
var hesapJs = fs.readFileSync(path.join(kokDizin, 'hesap.js'), 'utf8');
var uygulamaJs = fs.readFileSync(path.join(kokDizin, 'uygulama.js'), 'utf8');

if (/<\/style/i.test(css)) {
  throw new Error('stil.css icinde kapanis style etiketi bulundu.');
}
if (/<\/script/i.test(hesapJs) || /<\/script/i.test(uygulamaJs)) {
  throw new Error('JS dosyalari icinde kapanis script etiketi bulundu.');
}

var birlesik = html
  .replace(/<link\s+rel="stylesheet"\s+href="stil\.css"\s*\/?>/i, function () {
    return '<style>\n' + css + '\n</style>';
  })
  .replace(/<script\s+src="hesap\.js"\s*><\/script>/i, function () {
    return '<script>\n' + hesapJs + '\n</script>';
  })
  .replace(/<script\s+src="uygulama\.js"\s*><\/script>/i, function () {
    return '<script>\n' + uygulamaJs + '\n</script>';
  });

if (/href="stil\.css"|src="hesap\.js"|src="uygulama\.js"/i.test(birlesik)) {
  throw new Error('Gomulmeyen dis dosya referansi kaldi.');
}

var dagitimDizin = path.join(kokDizin, 'dagitim');
if (!fs.existsSync(dagitimDizin)) {
  fs.mkdirSync(dagitimDizin, { recursive: true });
}

var ciktiYolu = path.join(dagitimDizin, 'kokteyl.html');
fs.writeFileSync(ciktiYolu, birlesik, 'utf8');

var boyutKb = (Buffer.byteLength(birlesik, 'utf8') / 1024).toFixed(1);
console.log('Tek dosya uretildi: ' + ciktiYolu + ' (' + boyutKb + ' KB)');
