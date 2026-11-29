import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareVersions, parseLatestRelease, shouldCheck, checkForUpdate, LATEST_URL } from '../www/js/update.js';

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

test('shouldCheck at most once a day', () => {
  const day = 24 * 3600 * 1000;
  assert.equal(shouldCheck(null, 1000), true);
  assert.equal(shouldCheck(0, day - 1), false);
  assert.equal(shouldCheck(0, day), true);
  assert.equal(shouldCheck(5 * day, 1000), true, 'saat geri alınmışsa yine denetle');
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
