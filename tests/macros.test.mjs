import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMacroLines, needsConfirm, MacroRunner } from '../www/js/macros/macros.js';

test('parseMacroLines strips comments and blanks', () => {
  assert.deepEqual(parseMacroLines('G38.2 Z-20 F50 ; prob\n\n(yorum)\nG92 Z0\n'), ['G38.2 Z-20 F50', 'G92 Z0']);
  assert.deepEqual(parseMacroLines('G0 X1 (ara) Y2\r\n  $H  '), ['G0 X1  Y2', '$H']);
  assert.deepEqual(parseMacroLines(''), []);
});

test('needsConfirm cases', () => {
  const cases = {
    'S1000M3': true, 'm03 s500': true, 'M4': true, 'G0 X0\nM3 S100': true,
    'M30': false, 'M5': false, '; M3 yorum': false, 'G0 X0 (M3)': false, 'G0 X10': false, 'M35': false,
    'M 3': true, 'm 03 s200': true, 'G0 X1 M 4': true, 'M 30': false, 'M 5': false,
  };
  for (const [text, expected] of Object.entries(cases)) assert.equal(needsConfirm(text), expected, text);
});

function harness() {
  const sent = [];
  const r = new MacroRunner({ sendLine: (l) => sent.push(l) });
  return { sent, r };
}
const tick = () => new Promise((res) => setImmediate(res));

test('runner sends next line only after ok', async () => {
  const { sent, r } = harness();
  const p = r.run(['G0 X1', 'G0 X2']);
  assert.deepEqual(sent, ['G0 X1']);
  assert.equal(r.running, true);
  r.onLine({ type: 'status' });
  await tick();
  assert.deepEqual(sent, ['G0 X1']);
  r.onLine({ type: 'ok' });
  await tick();
  assert.deepEqual(sent, ['G0 X1', 'G0 X2']);
  r.onLine({ type: 'ok' });
  assert.deepEqual(await p, { ok: true });
  assert.equal(r.running, false);
});

test('runner stops on error', async () => {
  const { sent, r } = harness();
  const p = r.run(['G1 X', 'G0 X2']);
  r.onLine({ type: 'error', code: 20 });
  assert.deepEqual(await p, { ok: false, error: 'Hata 20', line: 'G1 X' });
  assert.deepEqual(sent, ['G1 X']);
});

test('runner stops on alarm', async () => {
  const { r } = harness();
  const p = r.run(['G38.2 Z-20 F50']);
  r.onLine({ type: 'alarm', code: 4 });
  assert.deepEqual(await p, { ok: false, error: 'Alarm 4', line: 'G38.2 Z-20 F50' });
});

test('runner cancel', async () => {
  const { sent, r } = harness();
  const p = r.run(['G0 X1', 'G0 X2']);
  r.cancel();
  assert.deepEqual(await p, { ok: false, error: 'İptal edildi' });
  r.onLine({ type: 'ok' });
  await tick();
  assert.deepEqual(sent, ['G0 X1']);
  assert.equal(r.running, false);
});

test('runner refuses a second run while running', async () => {
  const { r } = harness();
  r.run(['G0 X1']);
  assert.deepEqual(await r.run(['G0 X2']), { ok: false, error: 'Başka bir makro çalışıyor' });
  r.cancel();
});

test('empty macro resolves ok', async () => {
  const { sent, r } = harness();
  assert.deepEqual(await r.run([]), { ok: true });
  assert.equal(sent.length, 0);
});
