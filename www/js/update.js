// GitHub Releases üzerinden güncelleme denetimi (DOM'suz, test edilebilir).
export const LATEST_URL = 'https://api.github.com/repos/thekannex/el-terminali/releases/latest';

function parts(v) {
  const m = String(v ?? '').trim().replace(/^v/i, '').match(/^\d+(\.\d+)*$/);
  return m ? m[0].split('.').map(Number) : null;
}

// a > b → 1, eşit → 0, a < b → -1. Okunamayan sürüm en küçük sayılır.
export function compareVersions(a, b) {
  const pa = parts(a), pb = parts(b);
  if (!pa || !pb) return pa ? 1 : pb ? -1 : 0;
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

// GitHub API'nin "latest release" cevabından sürüm ve APK bağlantısı
export function parseLatestRelease(json) {
  if (!json || typeof json.tag_name !== 'string' || !Array.isArray(json.assets)) return null;
  const apk = json.assets.find((a) => /\.apk$/i.test(a?.name ?? '') && a.browser_download_url);
  if (!apk || !parts(json.tag_name)) return null;
  return {
    version: json.tag_name.replace(/^v/i, ''),
    apkUrl: apk.browser_download_url,
    notes: json.body ?? '',
    size: apk.size ?? null,
  };
}

// Uygulama açılınca bir kez, arka plandan dönünce en fazla 10 dakikada bir, elle istenince her zaman
// denetler (internet yoksa son bilinen sürümü hatırlar).
export const RECHECK_MS = 10 * 60 * 1000;

export class UpdateChecker {
  constructor({ getVersion, fetchText, store, now = () => Date.now() }) {
    Object.assign(this, { getVersion, fetchText, store, now });
    this.version = null;
    this.update = null; // { version, apkUrl, notes } — kurulu sürümden yeniyse
    this._run = null;
    this._lastAt = -Infinity;
  }

  check() {
    if (!this._run) this.force();
    return this._run;
  }

  // Arka plandan dönüşte: son denetimden bu yana RECHECK_MS geçtiyse yeniden sor
  recheck() {
    if (!this._run || this.now() - this._lastAt >= RECHECK_MS) return this.force();
    return this._run;
  }

  // Elle denetleme: her zaman sor
  force() {
    this._lastAt = this.now();
    this._run = this._check();
    return this._run;
  }

  async _check() {
    this.version = await this.getVersion();
    if (!this.version) return { ok: false, available: false };
    const r = await checkForUpdate({ currentVersion: this.version, fetchText: this.fetchText });
    const s = this.store.getSettings();
    if (r.ok) this.store.saveSettings({ ...s, latestRelease: r.latest });
    const known = (r.ok ? r.latest : s.latestRelease) ?? null;
    this.update = known && compareVersions(known.version, this.version) > 0 ? known : null;
    return r;
  }
}

// → { ok, available, latest? }  ok=false: internet yok / cevap okunamadı
export async function checkForUpdate({ currentVersion, fetchText }) {
  if (!currentVersion) return { ok: false, available: false };
  const text = await fetchText(LATEST_URL);
  if (!text) return { ok: false, available: false };
  let json;
  try { json = JSON.parse(text); } catch { return { ok: false, available: false }; }
  const latest = parseLatestRelease(json);
  if (!latest) return { ok: false, available: false };
  return { ok: true, available: compareVersions(latest.version, currentVersion) > 0, latest };
}
