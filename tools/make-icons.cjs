// ChatGPT'nin çizdiği uygulama simgesinden Android simge dosyalarını üretir.
// Kullanım: node tools/make-icons.cjs docs/tasarim/el-terminali-simge-kumanda.png [ön yüz oranı, varsayılan 0.74]
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const src = PNG.sync.read(fs.readFileSync(process.argv[2]));
const FG_SCALE = Number(process.argv[3] || 0.74); // uyarlanabilir simgede ana şeklin küçültme oranı
const RES = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res');

// Alan ortalamalı küçültme (keskin ve temiz)
function resize(img, size) {
  const out = new PNG({ width: size, height: size });
  const sx = img.width / size, sy = img.height / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
    const y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
      const i = (yy * img.width + xx) * 4;
      const al = img.data[i + 3] / 255;
      r += img.data[i] * al; g += img.data[i + 1] * al; b += img.data[i + 2] * al; a += al; n++;
    }
    const o = (y * size + x) * 4;
    out.data[o] = a ? Math.round(r / a) : 0;
    out.data[o + 1] = a ? Math.round(g / a) : 0;
    out.data[o + 2] = a ? Math.round(b / a) : 0;
    out.data[o + 3] = Math.round((a / n) * 255);
  }
  return out;
}

function roundMask(img) {
  const c = img.width / 2;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
    const i = (y * img.width + x) * 4;
    if (d > c) img.data[i + 3] = 0;
    else if (d > c - 1) img.data[i + 3] = Math.round(img.data[i + 3] * (c - d));
  }
  return img;
}

// Simgeyi, köşe rengiyle doldurulmuş daha büyük bir tuvalin ortasına küçültüp yerleştirir
// (Android simgeyi yuvarlak keser; uzun şekillerin uçları kesilmesin diye)
function inset(img, size, scale) {
  const out = new PNG({ width: size, height: size });
  const c = img.data;
  for (let i = 0; i < out.data.length; i += 4) { out.data[i] = c[0]; out.data[i + 1] = c[1]; out.data[i + 2] = c[2]; out.data[i + 3] = 255; }
  const inner = resize(img, Math.round(size * scale));
  const off = Math.round((size - inner.width) / 2);
  for (let y = 0; y < inner.height; y++) inner.data.copy(out.data, ((y + off) * size + off) * 4, y * inner.width * 4, (y + 1) * inner.width * 4);
  return out;
}

const save = (rel, png) => {
  const f = path.join(RES, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, PNG.sync.write(png));
};

const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(DENS)) {
  save(`mipmap-${d}/ic_launcher.png`, inset(src, Math.round(48 * k), 0.92));
  save(`mipmap-${d}/ic_launcher_round.png`, roundMask(inset(src, Math.round(48 * k), 0.86)));
  // Uyarlanabilir simgenin ön yüzü: 108dp tuval; görünen alan ortadaki ~72dp daire
  save(`mipmap-${d}/ic_launcher_foreground.png`, inset(src, Math.round(108 * k), FG_SCALE));
}
// Açılış ekranı ortası
save('drawable-nodpi/splash_icon.png', resize(src, 384));

// Köşe rengi = uyarlanabilir simge arka planı
const c = src.data;
console.log(`simgeler üretildi; köşe rengi #${[c[0], c[1], c[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
