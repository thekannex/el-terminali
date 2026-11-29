// ChatGPT parçalarından türetilmiş parçalar üretir (www/img içinde):
//  panel-frame.png : jog panelinin içi boşaltılmış çerçevesi (köşe vidaları korunur)
//  circle.png      : paneldeki iç içe daireler (D-pad arkası)
//  rail.png        : Z tuşlarının dikey rayı
//  estop-box.png   : mantarsız sarı acil stop kutusu
//  mushroom.png / mushroom-on.png : kırmızı mantar (normal / basılı)
// Kullanım: node tools/derive-sprites.cjs
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const DIR = path.join(__dirname, '..', 'www', 'img');
const read = (n) => PNG.sync.read(fs.readFileSync(path.join(DIR, n)));
const write = (n, png) => fs.writeFileSync(path.join(DIR, n), PNG.sync.write(png));

function crop(src, x0, y0, x1, y1) {
  const out = new PNG({ width: x1 - x0, height: y1 - y0 });
  for (let y = y0; y < y1; y++) src.data.copy(out.data, (y - y0) * out.width * 4, (y * src.width + x0) * 4, (y * src.width + x1) * 4);
  return out;
}

function circleMask(png, cx, cy, r) {
  for (let y = 0; y < png.height; y++) for (let x = 0; x < png.width; x++) {
    const d = Math.hypot(x - cx, y - cy);
    const i = (y * png.width + x) * 4;
    if (d > r) png.data[i + 3] = 0;
    else if (d > r - 1.5) png.data[i + 3] = Math.round(png.data[i + 3] * (r - d) / 1.5);
  }
  return png;
}

// --- Panel
const panel = read('panel.png');
const PW = panel.width, PH = panel.height;
const frame = new PNG({ width: PW, height: PH });
panel.data.copy(frame.data);
const IN = 26, CORNER = 62;
const base = [156, 102, 201];
for (let y = IN; y < PH - IN; y++) for (let x = IN; x < PW - IN; x++) {
  const inCorner = (x < CORNER || x >= PW - CORNER) && (y < CORNER || y >= PH - CORNER);
  if (inCorner) continue;
  const i = (y * PW + x) * 4;
  const shade = 1 - 0.06 * (y / PH); // hafif üstten ışık
  frame.data[i] = Math.round(base[0] * shade);
  frame.data[i + 1] = Math.round(base[1] * shade);
  frame.data[i + 2] = Math.round(base[2] * shade);
  frame.data[i + 3] = 255;
}
write('panel-frame.png', frame);
write('circle.png', circleMask(crop(panel, 36, 94, 342, 402), 153, 154, 153));
// Ray: ortadaki açık mor çizgileri sil (yerine CSS çizgileri gelir; 9 parça kesimde gerilmesinler)
const rail = crop(panel, 340, 64, 450, 428);
for (let y = 30; y < rail.height - 30; y++) for (let x = 16; x < rail.width - 16; x++) {
  const i = (y * rail.width + x) * 4;
  if (rail.data[i] > 110) { rail.data[i] = 46; rail.data[i + 1] = 31; rail.data[i + 2] = 92; }
}
write('rail.png', rail);

// --- Acil stop
const CX = 128, CY = 122, R = 95;
for (const [src, out] of [['estop.png', 'mushroom.png'], ['estop-on.png', 'mushroom-on.png']]) {
  const p = read(src);
  write(out, circleMask(crop(p, CX - R, CY - R, CX + R, CY + R), R, R, R));
}
const box = read('estop.png');
const yellow = [253, 212, 0];
for (let y = 0; y < box.height; y++) for (let x = 0; x < box.width; x++) {
  if (Math.hypot(x - CX, y - (CY + 5)) > R + 10) continue;
  const i = (y * box.width + x) * 4;
  box.data[i] = yellow[0]; box.data[i + 1] = yellow[1]; box.data[i + 2] = yellow[2]; box.data[i + 3] = 255;
}
write('estop-box.png', box);
console.log('türetildi: panel-frame, circle, rail, estop-box, mushroom, mushroom-on');
