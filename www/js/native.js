// Android'e özgü işler (yerli LocalNet eklentisi). Tarayıcıda zararsız boş işlem.
// Android köprüsü eklentileri Capacitor.Plugins.<Ad> olarak yayınlar; @capacitor/core
// yüklenmediği için registerPlugin yoktur, doğrudan vekil kullanılır.
const cap = globalThis.Capacitor;
export const isNative = !!cap?.isNativePlatform?.();
const LocalNet = isNative ? cap.Plugins?.LocalNet ?? null : null;

export async function getLocalIp() {
  if (!LocalNet) return null;
  try {
    const info = await LocalNet.getWifiInfo();
    return info?.ip ?? null;
  } catch {
    return null;
  }
}

export async function setKeepAwake(on) {
  if (!LocalNet) return;
  try { await LocalNet.setKeepAwake({ on: !!on }); } catch { /* yok say */ }
}

const Updater = isNative ? cap.Plugins?.Updater ?? null : null;

// Kurulu uygulama sürümü (tarayıcıda null)
export async function getAppVersion() {
  if (!Updater) return null;
  try {
    const r = await Updater.getAppVersion();
    return r?.version ?? null;
  } catch {
    return null;
  }
}

// APK'yı indirip Android kurulum ekranını açar. Hata kodları: PERMISSION, DOWNLOAD, BAD_URL
export async function installUpdate(url) {
  if (!Updater) throw new Error('Güncelleme yalnızca Android uygulamasında yapılır');
  await Updater.downloadAndInstall({ url });
}

// Kısa titreşim (Android titreşim motoru). Tarayıcıda varsa Vibration API, yoksa hiçbir şey.
export function vibrate(ms) {
  if (LocalNet?.vibrate) { LocalNet.vibrate({ ms }).catch?.(() => {}); return; }
  try { globalThis.navigator?.vibrate?.(ms); } catch { /* yok */ }
}
