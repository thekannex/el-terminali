import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { FluidConnection } from '../www/js/fluidnc/connection.js';
import { scanNetwork } from '../www/js/net/scan.js';

const procs = [];
after(() => procs.forEach((p) => p.kill()));

function startFake(args) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ['tools/fake-fluidnc.cjs', ...args], { stdio: ['ignore', 'pipe', 'inherit'] });
    procs.push(p);
    p.stdout.on('data', (d) => { if (String(d).includes('hazır')) resolve(p); });
    p.on('exit', (c) => reject(new Error('sahte çıktı: ' + c)));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const state = (base) => fetch(base + '/fake/state').then((r) => r.json());

test('fake FluidNC: scan, ws input, jog and cancel', async () => {
  await startFake(['--ip', '127.0.0.2', '--port', '8099', '--name', 'test']);
  const base = 'http://127.0.0.2:8099';
  const esp = await (await fetch(base + '/command?plain=%5BESP800%5D')).text();
  assert.match(esp, /hostname:test/);
  assert.match(esp, /Sync: 8099/);

  const found = await scanNetwork(['127.0.0.1', '127.0.0.2'], { port: 8099, timeoutMs: 500 });
  assert.deepEqual(found.map((f) => [f.ip, f.hostname, f.wsPort]), [['127.0.0.2', 'test', 8099]]);

  const c = new FluidConnection({ ip: '127.0.0.2', port: 8099, wsPort: 8099 });
  await c.connect();
  assert.equal(c.inputMode, 'ws');
  c.sendLine('$J=G91 G21 X10.000 F3000');
  await sleep(100);
  assert.equal((await state(base)).state, 'Jog');
  c.sendRealtime(0x85);
  await sleep(150);
  const s = await state(base);
  assert.equal(s.state, 'Idle');
  assert.ok(s.mpos[0] > 0 && s.mpos[0] < 10, `x=${s.mpos[0]}`);
  assert.equal(s.queue, 0);
  c.close();
});

test('fake FluidNC: alarm, unlock, http input mode', async () => {
  await startFake(['--ip', '127.0.0.3', '--port', '8099', '--name', 'eski', '--alarm', '--nows-input']);
  const base = 'http://127.0.0.3:8099';
  const c = new FluidConnection({ ip: '127.0.0.3', port: 8099, wsPort: 8099, modeProbeMs: 400 });
  const lines = [];
  c.addEventListener('line', (e) => lines.push(e.detail));
  await c.connect();
  assert.equal(c.inputMode, 'http');
  await sleep(300);
  assert.equal(c.status.state, 'Alarm');
  c.sendLine('$J=G91 G21 X1.000 F3000');
  await sleep(150);
  assert.ok(lines.some((l) => l.type === 'error' && l.code === 9), 'alarmda jog error:9');
  c.sendLine('$X');
  await sleep(150);
  assert.equal((await state(base)).state, 'Idle');
  c.sendLine('$J=G91 G21 X1.000 F6000');
  await sleep(300);
  assert.equal((await state(base)).mpos[0], 1);
  c.close();
});
