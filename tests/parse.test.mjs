import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStatus, StatusTracker, parseEsp800, classifyLine, pinFlags } from '../www/js/fluidnc/parse.js';

test('parseStatus Idle with WCO', () => {
  const s = parseStatus('<Idle|MPos:10.000,20.000,-3.100|FS:0,0|WCO:1.000,2.000,0.000>');
  assert.equal(s.state, 'Idle');
  assert.deepEqual(s.mpos, [10, 20, -3.1]);
  assert.deepEqual(s.wco, [1, 2, 0]);
  assert.equal(s.feed, 0);
});

test('parseStatus Hold substate', () => {
  const s = parseStatus('<Hold:0|MPos:0.000,0.000,0.000|FS:0,0>');
  assert.equal(s.state, 'Hold');
  assert.equal(s.subState, '0');
});

test('parseStatus WPos only', () => {
  const s = parseStatus('<Idle|WPos:5.000,6.000,7.000|FS:0,0>');
  assert.deepEqual(s.wpos, [5, 6, 7]);
  assert.equal(s.mpos, null);
});

test('parseStatus non-status returns null', () => {
  assert.equal(parseStatus('ok'), null);
});

test('tracker computes wpos from cached WCO', () => {
  const t = new StatusTracker();
  t.update(parseStatus('<Idle|MPos:10.000,20.000,-3.100|FS:0,0|WCO:1.000,2.000,0.000>'));
  const r = t.update(parseStatus('<Jog|MPos:11.000,20.000,-3.100|FS:3000,0>'));
  assert.deepEqual(r.wpos, [10, 18, -3.1]);
  assert.equal(r.state, 'Jog');
});

test('tracker computes mpos from WPos and WCO', () => {
  const t = new StatusTracker();
  t.update(parseStatus('<Idle|WPos:0.000,0.000,0.000|FS:0,0|WCO:1.000,2.000,3.000>'));
  const r = t.update(parseStatus('<Idle|WPos:1.000,1.000,1.000|FS:0,0>'));
  assert.deepEqual(r.mpos, [2, 3, 4]);
});

test('parseEsp800 v3.7 style', () => {
  const r = parseEsp800('FW version: FluidNC v3.7.8 (main-abc) # FW target:grbl-embedded  # FW HW:Direct SD  # primary sd:/sd # secondary sd:none  # authentication:no # webcommunication: Sync: 81 # hostname:plazma # axis:3');
  assert.deepEqual(r, { isFluidNC: true, version: 'v3.7.8', hostname: 'plazma', wsPort: 81 });
});

test('parseEsp800 Sync with ip suffix', () => {
  assert.equal(parseEsp800('FluidNC v3.9.1 # webcommunication: Sync: 80:192.168.1.5 # hostname:kama').wsPort, 80);
});

test('parseEsp800 non FluidNC', () => {
  assert.equal(parseEsp800('<html>router</html>').isFluidNC, false);
  assert.equal(parseEsp800(null).isFluidNC, false);
});

test('classifyLine', () => {
  assert.deepEqual(classifyLine('ok'), { type: 'ok' });
  assert.deepEqual(classifyLine('error:9'), { type: 'error', code: 9 });
  assert.deepEqual(classifyLine('ALARM:1'), { type: 'alarm', code: 1 });
  assert.equal(classifyLine('[MSG:INFO: Homed]').type, 'msg');
  assert.equal(classifyLine('[MSG:INFO: Homed]').text, 'INFO: Homed');
  const st = classifyLine('<Idle|MPos:0,0,0|FS:0,0>');
  assert.equal(st.type, 'status');
  assert.equal(st.status.state, 'Idle');
  assert.equal(classifyLine('Grbl 3.7 [FluidNC]').type, 'other');
});

test('parseStatus pins (Pn) and limits', () => {
  const s = parseStatus('<Alarm|MPos:0.000,0.000,0.000|FS:0,0|Pn:XP>');
  assert.equal(s.pins, 'XP');
  assert.deepEqual(pinFlags(s.pins), { X: true, Y: false, Z: false, P: true });
  assert.equal(parseStatus('<Idle|MPos:0,0,0|FS:0,0>').pins, '', 'Pn yoksa hiçbir pin tetikli değil');
});

test('tracker passes pins of the latest report', () => {
  const t = new StatusTracker();
  assert.equal(t.update(parseStatus('<Idle|MPos:0,0,0|FS:0,0|Pn:Z>')).pins, 'Z');
  assert.equal(t.update(parseStatus('<Idle|MPos:0,0,0|FS:0,0>')).pins, '');
});
