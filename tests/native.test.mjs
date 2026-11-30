import { test } from 'node:test';
import assert from 'node:assert/strict';

// Android köprüsü yalnızca Capacitor.Plugins.<Ad> vekillerini tanımlar; registerPlugin yoktur.
test('native.js uses Capacitor.Plugins proxies (no registerPlugin on Android bridge)', async () => {
  const calls = [];
  globalThis.Capacitor = {
    isNativePlatform: () => true,
    Plugins: {
      LocalNet: {
        getWifiInfo: async () => ({ ip: '192.168.1.5', prefix: 24 }),
        setKeepAwake: async (o) => { calls.push(o); },
      },
    },
  };
  try {
    const native = await import('../www/js/native.js?t=' + Date.now());
    assert.equal(native.isNative, true);
    assert.equal(await native.getLocalIp(), '192.168.1.5');
    await native.setKeepAwake(true);
    assert.deepEqual(calls, [{ on: true }]);
  } finally {
    delete globalThis.Capacitor;
  }
});

test('native.js updater: version and install via Capacitor.Plugins.Updater', async () => {
  const calls = [];
  globalThis.Capacitor = {
    isNativePlatform: () => true,
    Plugins: {
      Updater: {
        getAppVersion: async () => ({ version: '1.0.0' }),
        downloadAndInstall: async (o) => { calls.push(o); },
      },
    },
  };
  try {
    const native = await import('../www/js/native.js?u=' + Date.now());
    assert.equal(await native.getAppVersion(), '1.0.0');
    await native.installUpdate('https://example/a.apk');
    assert.deepEqual(calls, [{ url: 'https://example/a.apk' }]);
  } finally {
    delete globalThis.Capacitor;
  }
});

test('native.js updater in browser: no version, install throws', async () => {
  const native = await import('../www/js/native.js?b=' + Date.now());
  assert.equal(await native.getAppVersion(), null);
  await assert.rejects(native.installUpdate('https://x/a.apk'), /yalnızca Android/);
});

test('native.js vibrate via LocalNet plugin; no-op in browser', async () => {
  const calls = [];
  globalThis.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNet: { vibrate: async (o) => calls.push(o) } } };
  try {
    const native = await import('../www/js/native.js?v=' + Date.now());
    native.vibrate(18);
    assert.deepEqual(calls, [{ ms: 18 }]);
  } finally {
    delete globalThis.Capacitor;
  }
  const web = await import('../www/js/native.js?w=' + Date.now());
  assert.doesNotThrow(() => web.vibrate(18));
});

test('native.js getScanSubnets: all interfaces (hotspot included), falls back to Wi-Fi IP', async () => {
  globalThis.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNet: {
    getLocalAddresses: async () => ({ addresses: [
      { ip: '10.40.1.5', prefix: 8, iface: 'rmnet_data1' },
      { ip: '10.229.199.1', prefix: 24, iface: 'swlan0' },
    ] }),
  } } };
  try {
    const native = await import('../www/js/native.js?s=' + Date.now());
    assert.deepEqual(await native.getScanSubnets(), ['10.229.199']);
  } finally { delete globalThis.Capacitor; }
  globalThis.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNet: {
    getLocalAddresses: async () => { throw new Error('eski sürüm'); },
    getWifiInfo: async () => ({ ip: '192.168.1.40', prefix: 24 }),
  } } };
  try {
    const native = await import('../www/js/native.js?f=' + Date.now());
    assert.deepEqual(await native.getScanSubnets(), ['192.168.1']);
  } finally { delete globalThis.Capacitor; }
  const web = await import('../www/js/native.js?w2=' + Date.now());
  assert.deepEqual(await web.getScanSubnets(), []);
});
