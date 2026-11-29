import { test, mock, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JogKeyPress } from '../www/js/jog/keypress.js';

let ev, canJog, k;
beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout'] });
  ev = [];
  canJog = true;
  k = new JogKeyPress({
    holdMs: 300,
    canJog: () => canJog,
    onTap: () => ev.push('tap'),
    onHoldStart: () => { ev.push('start'); return true; },
    onHoldEnd: () => ev.push('end'),
  });
});
afterEach(() => mock.timers.reset());

test('short press taps, long press holds and ends on release', () => {
  k.down(1); mock.timers.tick(100); k.up(1, true);
  k.down(2); mock.timers.tick(300); k.up(2, true);
  assert.deepEqual(ev, ['tap', 'start', 'end']);
});

test('second finger on the same key is ignored (no orphan hold)', () => {
  k.down(1); k.down(2);
  mock.timers.tick(50);
  k.up(2, true); // ikinci parmak: yok sayılır
  k.up(1, true);
  mock.timers.tick(1000);
  assert.deepEqual(ev, ['tap']);
  assert.equal(k.pressed, false);
});

test('hold timer re-checks canJog', () => {
  k.down(1); canJog = false; mock.timers.tick(300); k.up(1, true);
  assert.deepEqual(ev, []);
});

test('cancel ends hold without tap', () => {
  k.down(1); mock.timers.tick(50); k.up(1, false);
  k.down(2); mock.timers.tick(400); k.up(2, false);
  assert.deepEqual(ev, ['start', 'end']);
});

test('down refused when jog not allowed', () => {
  assert.equal(k.down(1), true);
  canJog = false;
  assert.equal(k.down(2), false, 'zaten basılı');
  k.up(1, false);
  assert.equal(k.down(3), false);
  mock.timers.tick(1000);
  assert.deepEqual(ev, []);
});

test('immediate mode (SÜREKLİ): hold starts on press, release ends, no tap', () => {
  let immediate = true;
  const ev = [];
  const k = new JogKeyPress({
    holdMs: 300, isImmediate: () => immediate, canJog: () => true,
    onTap: () => ev.push('tap'), onHoldStart: () => { ev.push('start'); return true; }, onHoldEnd: () => ev.push('end'),
  });
  k.down(1);
  assert.deepEqual(ev, ['start'], 'basar basmaz başlar');
  k.up(1, true);
  assert.deepEqual(ev, ['start', 'end']);
  mock.timers.tick(1000);
  assert.deepEqual(ev, ['start', 'end']);
});
