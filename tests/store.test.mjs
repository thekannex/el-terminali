import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, matchFound, defaultMacros } from '../www/js/store.js';
import { parseMacroLines, needsConfirm } from '../www/js/macros/macros.js';

function memStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    keys: () => [...m.keys()],
  };
}

test('machines save, list, remove with defaults', () => {
  const st = memStorage();
  const s = createStore(st);
  const m = s.saveMachine({ name: 'Plazma', hostname: 'plazma', lastIp: '192.168.1.42' });
  assert.ok(m.id);
  assert.equal(m.jogFeedXY, 3000);
  assert.equal(m.jogFeedZ, 600);
  assert.equal(m.port, 80);
  assert.equal(m.jogPercent, 100);
  assert.equal(s.listMachines().length, 1);
  s.saveMachine({ ...m, name: 'Plazma 2' });
  assert.equal(s.listMachines().length, 1);
  assert.equal(s.listMachines()[0].name, 'Plazma 2');
  assert.ok(st.keys().every((k) => k.startsWith('elterm.')));
  s.removeMachine(m.id);
  assert.equal(s.listMachines().length, 0);
});

test('new machine gets default macro; macros are per machine', () => {
  const s = createStore(memStorage());
  const a = s.saveMachine({ name: 'A', hostname: 'a', lastIp: '1.1.1.1' });
  const b = s.saveMachine({ name: 'B', hostname: 'b', lastIp: '1.1.1.2' });
  assert.deepEqual(s.getMacros(a.id).map((x) => x.name), defaultMacros().map((x) => x.name));
  s.saveMacros(a.id, [{ id: 'm1', name: 'Prob', gcode: 'G38.2 Z-20 F50' }]);
  assert.equal(s.getMacros(a.id)[0].name, 'Prob');
  assert.equal(s.getMacros(b.id)[0].name, 'XY sıfıra git');
  s.removeMachine(a.id);
  assert.deepEqual(s.getMacros(a.id), []);
});

test('settings defaults and save', () => {
  const s = createStore(memStorage());
  assert.deepEqual(s.getSettings(), { scanSubnet: '', scanPort: 80, sound: true, vibration: true });
  s.saveSettings({ scanSubnet: '127.0.0', scanPort: 8080, sound: false });
  assert.deepEqual(s.getSettings(), { scanSubnet: '127.0.0', scanPort: 8080, sound: false, vibration: true });
});

test('corrupt storage falls back to defaults', () => {
  const st = memStorage();
  st.setItem('elterm.machines', '{bozuk');
  const s = createStore(st);
  assert.deepEqual(s.listMachines(), []);
});

const M = (id, hostname, lastIp) => ({ id, hostname, lastIp });
const Fd = (ip, hostname) => ({ ip, hostname, port: 80 });

test('matchFound renames ip by hostname', () => {
  const r = matchFound([M('p', 'plazma', '192.168.1.40')], [Fd('192.168.1.42', 'plazma')]);
  assert.deepEqual(r, { matches: { '192.168.1.42': 'p' }, ambiguous: [] });
});

test('duplicate hostnames are ambiguous', () => {
  const r = matchFound(
    [M('a', 'fluidnc', '192.168.1.10'), M('b', 'fluidnc', '192.168.1.11')],
    [Fd('192.168.1.20', 'fluidnc'), Fd('192.168.1.21', 'fluidnc')],
  );
  assert.deepEqual(r, { matches: {}, ambiguous: ['192.168.1.20', '192.168.1.21'] });
});

test('duplicate stored hostname is ambiguous even when ip matches (DHCP may swap boards)', () => {
  const r = matchFound(
    [M('a', 'fluidnc', '192.168.1.10'), M('b', 'fluidnc', '192.168.1.11')],
    [Fd('192.168.1.10', 'fluidnc'), Fd('192.168.1.30', 'fluidnc')],
  );
  assert.deepEqual(r, { matches: {}, ambiguous: ['192.168.1.10', '192.168.1.30'] });
});

test('unknown machine is neither matched nor ambiguous', () => {
  const r = matchFound([M('p', 'plazma', '192.168.1.40')], [Fd('192.168.1.50', 'kama')]);
  assert.deepEqual(r, { matches: {}, ambiguous: [] });
});

test('single found fluidnc but two stored fluidnc is ambiguous', () => {
  const r = matchFound(
    [M('a', 'fluidnc', '192.168.1.10'), M('b', 'fluidnc', '192.168.1.11')],
    [Fd('192.168.1.20', 'fluidnc')],
  );
  assert.deepEqual(r, { matches: {}, ambiguous: ['192.168.1.20'] });
});

test('unique hostname with same ip still matches by ip', () => {
  const r = matchFound([M('p', 'plazma', '192.168.1.40'), M('k', 'kama', '192.168.1.41')], [Fd('192.168.1.40', 'plazma')]);
  assert.deepEqual(r, { matches: { '192.168.1.40': 'p' }, ambiguous: [] });
});

const DEFAULTS = [
  ['XY sıfıra git', 'G90 G0 X0 Y0'],
  ['Z sıfıra git', 'G90 G0 Z0'],
  ['Z 10 mm yukarı', 'G91 G0 Z10\nG90'],
  ['Z prob (sıfırla)', 'G38.2 Z-20 F50\nG10 L20 P1 Z0\nG91 G0 Z5\nG90'],
  ['Torç / iş mili kapat', 'M5'],
];

test('default macros: names, gcode, unique ids, none needs torch confirmation', () => {
  const d = defaultMacros();
  assert.deepEqual(d.map((x) => [x.name, x.gcode]), DEFAULTS);
  assert.equal(new Set(d.map((x) => x.id)).size, d.length);
  assert.ok(d.every((x) => parseMacroLines(x.gcode).length > 0));
  assert.ok(d.every((x) => !needsConfirm(x.gcode)), 'varsayılanlar torç açmaz');
  assert.notEqual(defaultMacros()[0].id, d[0].id, 'her çağrıda yeni kimlik');
});

test('addDefaultMacros adds only missing ones (by name) to an existing machine', () => {
  const s = createStore(memStorage());
  const a = s.saveMachine({ name: 'A', hostname: 'a', lastIp: '1.1.1.1' });
  s.saveMacros(a.id, [{ id: 'x', name: 'Z sıfıra git', gcode: 'G0 Z1' }, { id: 'y', name: 'Benim', gcode: 'G0 X5' }]);
  assert.equal(s.addDefaultMacros(a.id), 4);
  const names = s.getMacros(a.id).map((m) => m.name);
  assert.deepEqual(names.slice(0, 2), ['Z sıfıra git', 'Benim']);
  assert.equal(s.getMacros(a.id).find((m) => m.name === 'Z sıfıra git').gcode, 'G0 Z1', 'kullanıcının makrosu değişmez');
  assert.equal(names.length, 6);
  assert.equal(s.addDefaultMacros(a.id), 0);
});
