// ChatGPT'nin çizdiği parça sayfasını (düz #FF00FF zemin) şeffaf PNG parçalara ayırır.
// Kullanım: node tools/slice-sprites.cjs <girdi.png> <çıktı-klasörü> ad1,ad2,...
// Zemin, kenarlardan başlayarak yalnızca dışarıdan erişilen mor-pembe pikseller silinerek temizlenir
// (tuşların içindeki açık mor tonlar bu yüzden korunur). Parçalar satır satır, soldan sağa sıralanır.
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const [, , input, outDir, namesArg] = process.argv;
const names = (namesArg || '').split(',').filter(Boolean);
const png = PNG.sync.read(fs.readFileSync(input));
const { width: W, height: H, data } = png;
const idx = (x, y) => (y * W + x) * 4;

// Mor-pembe (ya da siyah kenarla karışmış koyu mor-pembe) mi?
const keyish = (i) => {
  const r = data[i], g = data[i + 1], b = data[i + 2];
  return r > 70 && b > 70 && g < Math.min(r, b) - 45 && Math.abs(r - b) < 90;
};

// 1) Kenarlardan taşma doldurma: dış zemin
const bg = new Uint8Array(W * H);
const stack = [];
for (let x = 0; x < W; x++) { stack.push(x, 0, x, H - 1); }
for (let y = 0; y < H; y++) { stack.push(0, y, W - 1, y); }
// Simgelerin içindeki kapalı boşluklar (ör. dişlinin ortası) kenardan erişilemez:
// saf mor-pembe pikselleri de başlangıç noktası yap (tasarımda bu renk hiç yok)
for (let p = 0; p < W * H; p++) { const i = p * 4; if (data[i] > 200 && data[i + 2] > 200 && data[i + 1] < 70) stack.push(p % W, Math.floor(p / W)); }
while (stack.length) {
  const y = stack.pop(), x = stack.pop();
  if (x < 0 || y < 0 || x >= W || y >= H) continue;
  const p = y * W + x;
  if (bg[p] || !keyish(p * 4)) continue;
  bg[p] = 1;
  stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
}

// 2) Zemin piksellerini şeffaflaştır; kenar karışımlarını yarı saydam siyaha çevir
for (let p = 0; p < W * H; p++) {
  if (!bg[p]) continue;
  const i = p * 4;
  const k = Math.min(data[i], data[i + 2]) / 255; // 1 = saf zemin, 0.5 = siyahla yarı karışım
  const a = Math.max(0, Math.min(1, (1 - k) * 1.15));
  data[i] = data[i + 1] = data[i + 2] = 0;
  data[i + 3] = a < 0.08 ? 0 : Math.round(a * 255);
}

// 3) Parçaları bul (opak pikseller, 8 komşu), yakın kutuları birleştir
const seen = new Uint8Array(W * H);
let boxes = [];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const p = y * W + x;
  if (seen[p] || data[p * 4 + 3] < 128) continue;
  let x0 = x, y0 = y, x1 = x, y1 = y, n = 0;
  const st = [x, y];
  seen[p] = 1;
  while (st.length) {
    const cy = st.pop(), cx = st.pop();
    n++;
    if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const q = ny * W + nx;
      if (seen[q] || data[q * 4 + 3] < 128) continue;
      seen[q] = 1;
      st.push(nx, ny);
    }
  }
  if (n > 30) boxes.push({ x0, y0, x1, y1, n });
}
const GAP = Number(process.env.GAP || 30);
let merged = true;
while (merged) {
  merged = false;
  outer: for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.x0 - GAP <= b.x1 && b.x0 - GAP <= a.x1 && a.y0 - GAP <= b.y1 && b.y0 - GAP <= a.y1) {
      boxes[i] = { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), n: a.n + b.n };
      boxes.splice(j, 1);
      merged = true;
      break outer;
    }
  }
}
boxes = boxes.filter((b) => b.n > 400);

// 4) Satır satır sırala (merkez yüksekliği yakın olanlar aynı satır)
boxes.sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2);
const rows = [];
for (const b of boxes) {
  const cy = (b.y0 + b.y1) / 2;
  const row = rows.find((r) => Math.abs(r.cy - cy) < 60);
  if (row) row.items.push(b); else rows.push({ cy, items: [b] });
}
const ordered = rows.flatMap((r) => r.items.sort((a, b) => a.x0 - b.x0));

fs.mkdirSync(outDir, { recursive: true });
const PAD = 2;
ordered.forEach((b, k) => {
  const x0 = Math.max(0, b.x0 - PAD), y0 = Math.max(0, b.y0 - PAD);
  const x1 = Math.min(W - 1, b.x1 + PAD), y1 = Math.min(H - 1, b.y1 + PAD);
  const out = new PNG({ width: x1 - x0 + 1, height: y1 - y0 + 1 });
  for (let y = y0; y <= y1; y++) data.copy(out.data, ((y - y0) * out.width) * 4, idx(x0, y), idx(x1, y) + 4);
  const name = names[k] || `parca-${String(k + 1).padStart(2, '0')}`;
  fs.writeFileSync(path.join(outDir, name + '.png'), PNG.sync.write(out));
  console.log(`${name}.png ${out.width}x${out.height}`);
});
console.log(`${ordered.length} parça`);
