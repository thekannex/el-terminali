import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { Session } from '../www/js/session.js';

// Session için sahte bağlantı: gönderilenleri kaydeder, satır/durum olaylarını elle üretiriz.
class FakeConn extends EventTarget {
  constructor() {
    super();
    this.connected = true;
    this.lines = [];
    this.rt = [];
    this.status = null;
    this.age = 0;
  }
  async connect() {}
  sendLine(l) { this.lines.push(l); return true; }
  sendRealtime(c) { this.rt.push(c); return true; }
  statusAge() { return this.age; }
  close() { this.connected = false; }
  emitStatus(state, mpos = [0, 0, 0]) {
    this.status = { state, mpos, wpos: mpos };
    const status = this.status;
    this.dispatchEvent(new CustomEvent('status', { detail: status }));
    this.dispatchEvent(new CustomEvent('line', { detail: { type: 'status', status } }));
  }
  emitLine(detail) { this.dispatchEvent(new CustomEvent('line', { detail })); }
}

async function open() {
  const conn = new FakeConn();
  const s = new Session({ id: 'm', name: 'P', lastIp: '1.2.3.4' }, { connectionFactory: () => conn });
  await s.open();
  conn.emitStatus('Idle');
  return { s, conn };
}

test('settled: Idle reported after the last reply, nothing pending', async () => {
  const { s, conn } = await open();
  try {
    assert.equal(s.settled(), true);
    s.sendLine('$J=G91 G21 X1.000 F3000');
    assert.equal(s.settled(), false, 'cevap bekleniyor');
    conn.emitStatus('Idle'); // eski Idle: ok'tan önce
    assert.equal(s.settled(), false);
    conn.emitLine({ type: 'ok' });
    assert.equal(s.settled(), false, 'ok sonrası henüz durum gelmedi');
    conn.emitStatus('Jog', [0.5, 0, 0]);
    assert.equal(s.settled(), false);
    conn.emitStatus('Idle', [1, 0, 0]);
    assert.equal(s.settled(), true);
  } finally { s.close(); }
});

test('step jog through session cannot queue a third step on a stale Idle', async () => {
  const { s, conn } = await open();
  try {
    assert.equal(s.stepJogger.tap('X', 1, 100, 3000), true);
    conn.emitStatus('Idle'); // gecikmeli eski rapor
    assert.equal(s.stepJogger.tap('X', 1, 100, 3000), true);
    conn.emitLine({ type: 'ok' });
    assert.equal(s.stepJogger.tap('X', 1, 100, 3000), false);
    assert.equal(conn.lines.length, 2);
  } finally { s.close(); }
});

test('stopAll sends feed hold only while running', async () => {
  const { s, conn } = await open();
  try {
    s.stopAll();
    assert.deepEqual(conn.rt, [0x85], 'Idle: yalnızca jog iptali');
    conn.rt = [];
    conn.emitStatus('Run');
    s.stopAll();
    assert.deepEqual(conn.rt, [0x21, 0x85]);
  } finally { s.close(); }
});

test('safetyStop cancels queued step jogs too', async () => {
  const { s, conn } = await open();
  try {
    s.stepJogger.tap('X', 1, 100, 3000);
    conn.emitStatus('Jog');
    s.safetyStop();
    assert.deepEqual(conn.rt, [0x85]);
  } finally { s.close(); }
});

test('jog not allowed while a macro runs', async () => {
  const { s, conn } = await open();
  try {
    assert.equal(s.allowed.jog, true);
    const p = s.macroRunner.run(['G4 P1']);
    assert.equal(s.allowed.jog, false);
    conn.emitLine({ type: 'ok' });
    await p;
    assert.equal(s.allowed.jog, true);
  } finally { s.close(); }
});

test('alarm or soft reset clears pending replies so jog does not stay locked', async () => {
  const { s, conn } = await open();
  try {
    s.sendLine('G38.2 Z-20 F50');
    conn.emitLine({ type: 'alarm', code: 4 });
    conn.emitStatus('Alarm');
    s.sendLine('$X');
    conn.emitLine({ type: 'ok' });
    conn.emitStatus('Idle');
    assert.equal(s.settled(), true);
    s.sendLine('G0 X1');
    s.softReset();
    conn.emitStatus('Idle');
    assert.equal(s.settled(), true);
  } finally { s.close(); }
});

test('half-open connection: no status for 5 s → close and reconnect', async () => {
  mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const conns = [];
  const s = new Session({ id: 'm', name: 'P', lastIp: '1.2.3.4' }, {
    connectionFactory: () => { const c = new FakeConn(); conns.push(c); return c; },
  });
  try {
    await s.open();
    conns[0].emitStatus('Idle');
    conns[0].age = 3000;
    mock.timers.tick(500);
    assert.equal(conns[0].connected, true, '3 sn: henüz bekle');
    conns[0].age = 5500;
    mock.timers.tick(500);
    assert.equal(conns[0].connected, false, 'eski bağlantı kapatıldı');
    assert.equal(s.connected, false);
    mock.timers.tick(2000);
    await new Promise((r) => setImmediate(r));
    assert.equal(conns.length, 2, 'yeniden bağlanıldı');
    assert.equal(s.connected, true);
  } finally {
    s.close();
    mock.timers.reset();
  }
});

test('session log keeps sent commands and replies, not status reports', async () => {
  const { s, conn } = await open();
  try {
    const t0 = s.log.length;
    s.sendLine('$J=G91 G21 X1.000 F3000');
    conn.emitLine({ type: 'ok' });
    conn.emitStatus('Idle');
    conn.emitLine({ type: 'alarm', code: 1 });
    conn.emitLine({ type: 'msg', text: 'INFO: Homed' });
    conn.emitLine({ type: 'error', code: 9 });
    const kinds = s.log.slice(t0).map((e) => [e.kind, e.text]);
    assert.deepEqual(kinds, [
      ['sent', '$J=G91 G21 X1.000 F3000'],
      ['ok', 'ok'],
      ['alarm', 'ALARM:1'],
      ['msg', 'INFO: Homed'],
      ['error', 'error:9'],
    ]);
    assert.ok(s.log.every((e) => typeof e.time === 'number'));
  } finally { s.close(); }
});

test('session log is capped at 100 entries', async () => {
  const { s, conn } = await open();
  try {
    for (let i = 0; i < 150; i++) conn.emitLine({ type: 'msg', text: 'm' + i });
    assert.equal(s.log.length, 100);
    assert.equal(s.log.at(-1).text, 'm149');
  } finally { s.close(); }
});

test('session log shows other replies ($$ output) as info', async () => {
  const { s, conn } = await open();
  try {
    conn.emitLine({ type: 'other', text: '$100=80.000' });
    assert.deepEqual([s.log.at(-1).kind, s.log.at(-1).text], ['info', '$100=80.000']);
  } finally { s.close(); }
});
