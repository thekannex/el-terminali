import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { FluidConnection } from '../www/js/fluidnc/connection.js';

// Test için sahte WebSocket. Davranışı statik `plan` belirler: port → 'open' | 'fail'
class FakeWebSocket {
  static instances = [];
  static plan = {};
  constructor(url) {
    this.url = url;
    this.sent = [];
    this.readyState = 0;
    FakeWebSocket.instances.push(this);
    const port = Number(url.match(/:(\d+)\/$/)[1]); // URL() varsayılan 80'i boş döndürür
    const action = FakeWebSocket.plan[port] ?? 'fail';
    queueMicrotask(() => (action === 'open' ? this.open() : this.fail()));
  }
  open() { this.readyState = 1; this.onopen?.({}); }
  fail() { this.readyState = 3; this.onerror?.({}); this.onclose?.({}); }
  send(d) { this.sent.push(d); }
  close() { this.readyState = 3; this.onclose?.({}); }
  receive(data) { this.onmessage?.({ data }); }
  get sentText() { return this.sent.map((d) => (typeof d === 'string' ? d : Buffer.from(d).toString('latin1'))); }
}

const enc = (s) => new TextEncoder().encode(s).buffer;

function reset(plan) {
  FakeWebSocket.instances = [];
  FakeWebSocket.plan = plan;
}

const lastWs = () => FakeWebSocket.instances.at(-1);
const flush = () => new Promise((r) => setImmediate(r));

test('tries wsPort then 81 then 80', async () => {
  reset({ 80: 'open' });
  const c = new FluidConnection({ ip: '1.2.3.4', wsPort: 82, WebSocketImpl: FakeWebSocket, modeProbeMs: 20 });
  await c.connect();
  assert.deepEqual(FakeWebSocket.instances.map((w) => w.url), ['ws://1.2.3.4:82/', 'ws://1.2.3.4:81/', 'ws://1.2.3.4:80/']);
  assert.equal(c.connected, true);
  c.close();
});

test('connect rejects when all ports fail', async () => {
  reset({});
  const c = new FluidConnection({ ip: '1.2.3.4', WebSocketImpl: FakeWebSocket });
  await assert.rejects(c.connect(), /Bağlantı kurulamadı/);
  assert.equal(c.connected, false);
});

test('ws input mode when status arrives', async () => {
  reset({ 81: 'open' });
  const c = new FluidConnection({ ip: '1.2.3.4', WebSocketImpl: FakeWebSocket, modeProbeMs: 50 });
  const p = c.connect();
  await flush();
  const ws = lastWs();
  assert.ok(ws.sentText.includes('?'), 'durum sorgusu gönderilmeli');
  ws.receive(enc('<Idle|MPos:1.000,2.000,3.000|FS:0,0>\r\n'));
  await p;
  assert.equal(c.inputMode, 'ws');
  assert.equal(c.status.state, 'Idle');
  c.close();
});

test('http fallback when no status in time', async () => {
  reset({ 81: 'open' });
  const urls = [];
  const c = new FluidConnection({
    ip: '1.2.3.4', WebSocketImpl: FakeWebSocket, modeProbeMs: 20, pollMs: 100000,
    httpGetImpl: async (u) => { urls.push(u); return 'ok'; },
  });
  const p = c.connect();
  await flush();
  lastWs().receive('CURRENT_ID:3');
  await p;
  assert.equal(c.inputMode, 'http');
  c.sendLine('$X');
  c.sendRealtime(0x85);
  assert.equal(urls[0], 'http://1.2.3.4:80/command?commandText=%24X&PAGEID=3');
  assert.equal(urls[1], 'http://1.2.3.4:80/command?commandText=%C2%85&PAGEID=3');
  c.close();
});

async function connected(opts = {}) {
  reset({ 81: 'open' });
  const c = new FluidConnection({ ip: '1.2.3.4', WebSocketImpl: FakeWebSocket, modeProbeMs: 30, pollMs: 100000, ...opts });
  const p = c.connect();
  await flush();
  lastWs().receive(enc('<Idle|MPos:0,0,0|FS:0,0>\n'));
  await p;
  return c;
}

test('splits binary frames into lines and emits events', async () => {
  const c = await connected();
  const lines = [];
  c.addEventListener('line', (e) => lines.push(e.detail.type));
  let statuses = 0;
  c.addEventListener('status', () => statuses++);
  lastWs().receive(enc('<Jog|MPos:1,2,3|FS:0,0>\r\nok\r'));
  lastWs().receive(enc('\nerror:9\n'));
  assert.deepEqual(lines, ['status', 'ok', 'error']);
  assert.equal(statuses, 1);
  assert.equal(c.status.state, 'Jog');
  c.close();
});

test('control text frames are not emitted as lines', async () => {
  const c = await connected();
  const lines = [];
  c.addEventListener('line', (e) => lines.push(e.detail));
  lastWs().receive('PING:5000:5000');
  lastWs().receive('ACTIVE_ID:4');
  assert.equal(lines.length, 0);
  c.close();
});

test('sendLine sends text with newline in ws mode', async () => {
  const c = await connected();
  c.sendLine('$J=G91 G21 X1.000 F3000');
  assert.equal(lastWs().sent.at(-1), '$J=G91 G21 X1.000 F3000\n');
  c.close();
});

test('sendRealtime sends the character as a text frame (UTF-8, like FluidNC WebUI)', async () => {
  const c = await connected();
  c.sendRealtime(0x85);
  assert.equal(lastWs().sent.at(-1), '\x85');
  c.sendRealtime(0x21);
  assert.equal(lastWs().sent.at(-1), '!');
  c.close();
});

test('statusAge uses injected clock', async () => {
  let t = 1000;
  const c = await connected({ now: () => t });
  t = 1600;
  assert.equal(c.statusAge(), 600);
  c.close();
});

test('polls status periodically', async () => {
  mock.timers.enable({ apis: ['setInterval'] });
  try {
    const c = await connected({ pollMs: 200 });
    const before = lastWs().sentText.filter((s) => s === '?').length;
    mock.timers.tick(1000);
    const after = lastWs().sentText.filter((s) => s === '?').length;
    assert.equal(after - before, 5);
    c.close();
  } finally {
    mock.timers.reset();
  }
});

test('close event on socket close', async () => {
  const c = await connected();
  let closed = 0;
  c.addEventListener('close', () => closed++);
  lastWs().close();
  assert.equal(c.connected, false);
  assert.equal(closed, 1);
});
