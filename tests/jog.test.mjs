import { test, mock, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  JOG_CANCEL, FEED_HOLD, SOFT_RESET, stepJogCommand, incrementLength, StepJogger, ContinuousJogger,
} from '../www/js/jog/jog.js';

test('constants', () => {
  assert.equal(JOG_CANCEL, 0x85);
  assert.equal(FEED_HOLD, 0x21);
  assert.equal(SOFT_RESET, 0x18);
});

test('stepJogCommand formats', () => {
  assert.equal(stepJogCommand('X', 1, 1, 3000), '$J=G91 G21 X1.000 F3000');
  assert.equal(stepJogCommand('Z', -1, 0.1, 600), '$J=G91 G21 Z-0.100 F600');
  assert.equal(stepJogCommand('Y', -1, 100, 2500.4), '$J=G91 G21 Y-100.000 F2500');
});

test('incrementLength', () => {
  assert.equal(incrementLength(3000), 7.5);
  assert.equal(incrementLength(600), 1.5);
});

test('step jogger caps pending at 2', () => {
  // FluidNC jog komutuna kuyruğa aldığı an 'ok' der; sınır 'ok' sayısına değil konuma bakmalı.
  const sent = [];
  let pos = [0, 0, 0], settled = true;
  const j = new StepJogger({ sendLine: (l) => { sent.push(l); settled = false; }, getPosition: () => pos, isSettled: () => settled });
  const tap = () => j.tap('X', 1, 100, 3000);
  assert.deepEqual([tap(), tap(), tap()], [true, true, false]);
  assert.equal(sent.length, 2);
  j.onLine({ type: 'ok' });
  j.onLine({ type: 'ok' });
  assert.equal(tap(), false, 'ok gelmesi kuyruğu boşaltmaz');
  pos = [99, 0, 0];
  assert.equal(tap(), false, 'kalan 101 mm > 100');
  pos = [100, 0, 0];
  assert.equal(tap(), true, 'ilk adım bitti, kalan 100 mm');
  assert.equal(sent.length, 3);
});

test('step jogger resyncs only when settled, and after error', () => {
  const sent = [];
  let pos = [0, 0, 0], settled = true;
  const j = new StepJogger({ sendLine: (l) => { sent.push(l); settled = false; }, getPosition: () => pos, isSettled: () => settled });
  j.tap('Y', -1, 10, 3000);
  j.tap('Y', -1, 10, 3000);
  // Eski bir "Idle" raporu (yerleşmemiş) yeniden eşitlemeye yol açmamalı
  assert.equal(j.tap('Y', -1, 10, 3000), false);
  // Makine 5 mm gidip durdu (ör. DUR ya da sınır) ve son 'ok'tan sonra Idle raporu geldi → yeniden eşitle
  pos = [0, -5, 0]; settled = true;
  assert.equal(j.tap('Y', -1, 10, 3000), true);
  assert.equal(j.tap('Y', -1, 10, 3000), true);
  assert.equal(j.tap('Y', -1, 10, 3000), false);
  // Hata (ör. yumuşak sınır) hedefi bilinmez yapar: makine yerleşene kadar yeni adım yok
  j.onLine({ type: 'error', code: 15 });
  assert.equal(j.tap('Y', -1, 10, 3000), false);
  settled = true;
  assert.equal(j.tap('Y', -1, 10, 3000), true);
  j.reset();
  assert.equal(j.tap('Y', -1, 10, 3000), false);
  settled = true;
  assert.equal(j.tap('Y', -1, 10, 3000), true);
});

test('step jogger refuses without position', () => {
  const j = new StepJogger({ sendLine: () => {}, getPosition: () => null, isSettled: () => true });
  assert.equal(j.tap('X', 1, 1, 3000), false);
});

describeContinuous();

function describeContinuous() {
  let pos, age, lines, rt, j, canStart;
  beforeEach(() => {
    mock.timers.enable({ apis: ['setInterval'] });
    pos = [0, 0, 0];
    age = 0;
    canStart = true;
    lines = [];
    rt = [];
    j = new ContinuousJogger({
      sendLine: (l) => lines.push(l),
      sendRealtime: (c) => rt.push(c),
      getPosition: () => pos,
      getStatusAge: () => age,
      canStart: () => canStart,
    });
  });
  afterEach(() => mock.timers.reset());

  test('never more than 2 increments ahead', () => {
    assert.equal(j.start('X', 1, 3000), true);
    mock.timers.tick(2000);
    assert.equal(lines.length, 2);
    assert.equal(lines[0], '$J=G91 G21 X7.500 F3000');
    assert.equal(j.active, true);
  });

  test('keeps feeding while moving and stays within 2 increments', () => {
    j.start('Y', -1, 3000);
    for (let k = 0; k < 10; k++) {
      pos = [0, pos[1] - 5, 0];
      mock.timers.tick(100);
      const sentDist = lines.length * 7.5;
      const traveled = Math.abs(pos[1]);
      assert.ok(sentDist - traveled <= 15 + 1e-9, `önde ${sentDist - traveled} mm`);
    }
    assert.ok(lines.length >= 8, `gönderilen ${lines.length}`);
    assert.ok(lines.every((l) => l === '$J=G91 G21 Y-7.500 F3000'));
  });

  test('stale status stops jogger', () => {
    j.start('X', 1, 3000);
    age = 600;
    mock.timers.tick(100);
    assert.deepEqual(rt, [0x85]);
    assert.equal(j.active, false);
    const n = lines.length;
    age = 0;
    mock.timers.tick(1000);
    assert.equal(lines.length, n);
  });

  test('stop sends cancel once', () => {
    j.start('Z', 1, 600);
    j.stop();
    j.stop();
    assert.deepEqual(rt, [0x85]);
    assert.equal(j.active, false);
    mock.timers.tick(1000);
    assert.equal(lines.length, 1);
  });

  test('start refuses without position', () => {
    pos = null;
    assert.equal(j.start('X', 1, 3000), false);
    assert.equal(lines.length, 0);
    assert.equal(j.active, false);
  });

  test('start while active switches axis after cancel', () => {
    j.start('X', 1, 3000);
    j.start('Y', 1, 3000);
    assert.deepEqual(rt, [0x85]);
    assert.equal(lines.at(-1), '$J=G91 G21 Y7.500 F3000');
  });

  test('start refuses unless machine has settled idle', () => {
    canStart = false;
    assert.equal(j.start('X', 1, 3000), false);
    assert.equal(lines.length, 0);
  });

  test('motion against the jog direction does not count as travel', () => {
    j.start('X', 1, 3000);
    // Önceki hareketin yavaşlaması ters yönde 20 mm gösteriyor: gönderim artmamalı
    pos = [-20, 0, 0];
    mock.timers.tick(500);
    assert.equal(lines.length, 2);
  });
}

test('effectiveFeed applies jog percent, clamped to 10–100 %', async () => {
  const { effectiveFeed } = await import('../www/js/jog/jog.js');
  assert.equal(effectiveFeed(3000, 100), 3000);
  assert.equal(effectiveFeed(3000, 50), 1500);
  assert.equal(effectiveFeed(3000, 5), 300);
  assert.equal(effectiveFeed(3000, 150), 3000);
  assert.equal(effectiveFeed(600, undefined), 600);
});
