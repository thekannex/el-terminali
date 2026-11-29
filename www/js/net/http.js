// Yerel ağdaki cihazlara GET isteği. Android'de Capacitor'ın yerli HTTP eklentisi
// kullanılır (tarayıcının CORS engeline takılmaz); tarayıcıda fetch kullanılır.
// Hata ya da zaman aşımında null döner.
export async function httpGet(url, timeoutMs = 800) {
  const nativeHttp = globalThis.Capacitor?.isNativePlatform?.() && globalThis.Capacitor?.Plugins?.CapacitorHttp;
  try {
    if (nativeHttp) {
      const res = await nativeHttp.request({
        url, method: 'GET', connectTimeout: timeoutMs, readTimeout: timeoutMs, responseType: 'text',
      });
      if (res.status < 200 || res.status >= 300) return null;
      return typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) return null;
      return await res.text();
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}
