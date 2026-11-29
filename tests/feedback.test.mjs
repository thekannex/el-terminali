import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Feedback, PATTERNS } from '../www/js/feedback.js';

function fakes(settings = { sound: true, vibration: true }) {
  const vib = [];
  const tones = [];
  const fb = new Feedback({
    vibrate: (ms) => vib.push(ms),
    playTones: (list) => tones.push(list),
    getSettings: () => settings,
  });
  return { fb, vib, tones, settings };
}

test('press: short tick vibration and click sound', () => {
  const { fb, vib, tones } = fakes();
  fb.press();
  assert.deepEqual(vib, [PATTERNS.press.vibrate]);
  assert.deepEqual(tones, [PATTERNS.press.tones]);
  assert.ok(PATTERNS.press.vibrate <= 30, 'kısa tık');
});

test('stop is longer and lower than press; error is a double beep', () => {
  assert.ok(PATTERNS.stop.vibrate > PATTERNS.press.vibrate);
  assert.ok(PATTERNS.stop.tones[0].freq < PATTERNS.press.tones[0].freq);
  assert.equal(PATTERNS.error.tones.length, 2);
  const { fb, vib, tones } = fakes();
  fb.stop(); fb.error();
  assert.equal(vib.length, 2);
  assert.equal(tones.length, 2);
});

test('settings turn sound and vibration off independently', () => {
  const s = { sound: false, vibration: true };
  const { fb, vib, tones } = fakes(s);
  fb.press();
  assert.equal(vib.length, 1);
  assert.equal(tones.length, 0);
  s.sound = true; s.vibration = false;
  fb.press();
  assert.equal(vib.length, 1);
  assert.equal(tones.length, 1);
});

test('feedback never throws even if the device API fails', () => {
  const fb = new Feedback({
    vibrate: () => { throw new Error('yok'); },
    playTones: () => { throw new Error('yok'); },
    getSettings: () => ({ sound: true, vibration: true }),
  });
  assert.doesNotThrow(() => { fb.press(); fb.stop(); fb.error(); });
});
