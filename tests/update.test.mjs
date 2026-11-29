import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareVersions, parseLatestRelease, checkForUpdate, UpdateChecker, LATEST_URL } from '../www/js/update.js';

test('compareVersions', () => {
  assert.equal(compareVersions('1.0.1', '1.0.0'), 1);
  assert.equal(compareVersions('v1.0.0', '1.0.0'), 0);
  assert.equal(compareVersions('1.0.9', '1.0.10'), -1);
  assert.equal(compareVersions('2.0', '1.9.9'), 1);
  assert.equal(compareVersions('bozuk', '1.0.0'), -1);
});

const RELEASE = {
  tag_name: 'v1.0.1',
  body: 'Yenilikler',
  assets: [
    { name: 'notlar.txt', browser_download_url: 'https://x/notlar.txt', size: 10 },
    { name: 'el-terminali-v1.0.1.apk', browser_download_url: 'https://github.com/thekannex/el-terminali/releases/download/v1.0.1/el-terminali-v1.0.1.apk', size: 2920324 },
  ],
};

test('parseLatestRelease picks the apk asset', () => {
  assert.deepEqual(parseLatestRelease(RELEASE), {
    version: '1.0.1',
    apkUrl: 'https://github.com/thekannex/el-terminali/releases/download/v1.0.1/el-terminali-v1.0.1.apk',
    notes: 'Yenilikler',
    size: 2920324,
  });
  assert.equal(parseLatestRelease({ tag_name: 'v1.0.1', assets: [] }), null, 'APK yoksa güncelleme yok');
  assert.equal(parseLatestRelease(null), null);
  assert.equal(parseLatestRelease({ message: 'API rate limit exceeded' }), null);
});

function memStore(init = {}) {
  let s = { ...init };
  return { getSettings: () => ({ ...s }), saveSettings: (v) => { s = { ...v }; }, get raw() { return s; } };
}
const REL = (v) => JSON.stringify({ tag_name: 'v' + v, body: '', assets: [{ name: `el-terminali-v${v}.apk`, browser_download_url: `https://g/${v}.apk`, size: 1 }] });

test('UpdateChecker checks on every launch, once per run', async () => {
  let fetches = 0;
  const store = memStore({ lastUpdateCheck: Date.now() }); // eski günlük sınır artık engellemez
  const c = new UpdateChecker({ getVersion: async () => '1.0.1', fetchText: async () => { fetches++; return REL('1.0.2'); }, store });
  const r1 = await c.check();
  assert.equal(fetches, 1, 'açılışta denetlendi');
  assert.equal(r1.available, true);
  assert.equal(c.update.version, '1.0.2');
  assert.equal(store.raw.latestRelease.version, '1.0.2');
  await c.check();
  assert.equal(fetches, 1, 'aynı açılışta ikinci kez sorulmaz');
  assert.equal(c.version, '1.0.1');
});

test('UpdateChecker offline falls back to remembered newer release', async () => {
  const store = memStore({ latestRelease: { version: '1.0.2', apkUrl: 'https://g/1.0.2.apk' } });
  const c = new UpdateChecker({ getVersion: async () => '1.0.1', fetchText: async () => null, store });
  const r = await c.check();
  assert.equal(r.ok, false);
  assert.equal(c.update.version, '1.0.2');
  const c2 = new UpdateChecker({ getVersion: async () => '1.0.2', fetchText: async () => null, store });
  await c2.check();
  assert.equal(c2.update, null, 'kurulu sürüm yeterince yeni');
});

test('UpdateChecker in browser (no version) does nothing', async () => {
  let fetches = 0;
  const c = new UpdateChecker({ getVersion: async () => null, fetchText: async () => { fetches++; return null; }, store: memStore() });
  assert.deepEqual(await c.check(), { ok: false, available: false });
  assert.equal(fetches, 0);
  assert.equal(c.update, null);
});

test('checkForUpdate: newer release available', async () => {
  const urls = [];
  const r = await checkForUpdate({ currentVersion: '1.0.0', fetchText: async (u) => { urls.push(u); return JSON.stringify(RELEASE); } });
  assert.deepEqual(urls, [LATEST_URL]);
  assert.equal(LATEST_URL, 'https://api.github.com/repos/thekannex/el-terminali/releases/latest');
  assert.equal(r.ok, true);
  assert.equal(r.available, true);
  assert.equal(r.latest.version, '1.0.1');
});

test('checkForUpdate: same version, offline, bad json, unknown current', async () => {
  assert.deepEqual(await checkForUpdate({ currentVersion: '1.0.1', fetchText: async () => JSON.stringify(RELEASE) }), { ok: true, available: false, latest: parseLatestRelease(RELEASE) });
  assert.deepEqual(await checkForUpdate({ currentVersion: '1.0.0', fetchText: async () => null }), { ok: false, available: false });
  assert.deepEqual(await checkForUpdate({ currentVersion: '1.0.0', fetchText: async () => '<html>' }), { ok: false, available: false });
  assert.deepEqual(await checkForUpdate({ currentVersion: null, fetchText: async () => JSON.stringify(RELEASE) }), { ok: false, available: false });
});

test('UpdateChecker.recheck: again after 10 minutes, not before; force always', async () => {
  let fetches = 0, t = 0;
  const c = new UpdateChecker({ getVersion: async () => '1.1.0', fetchText: async () => { fetches++; return REL('1.1.1'); }, store: memStore(), now: () => t });
  await c.check();
  assert.equal(fetches, 1);
  t = 5 * 60 * 1000;
  await c.recheck();
  assert.equal(fetches, 1, '5 dk: tekrar sorulmaz');
  t = 11 * 60 * 1000;
  await c.recheck();
  assert.equal(fetches, 2, '10 dk geçti: tekrar sorulur');
  await c.force();
  assert.equal(fetches, 3, 'elle denetleme her zaman sorar');
  assert.equal(c.update.version, '1.1.1');
});
