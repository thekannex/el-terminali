import { classifyLine, StatusTracker } from './parse.js';
import { httpGet } from '../net/http.js';

const CONTROL_FRAME = /^(CURRENT_ID|ACTIVE_ID|PING|DHT|ERROR):/;

// Tek bir FluidNC makinesine WebSocket bağlantısı.
// Olaylar: 'open', 'close', 'status' (detail: durum), 'line' (detail: classifyLine çıktısı)
export class FluidConnection extends EventTarget {
  constructor({
    ip, port = 80, wsPort = null,
    WebSocketImpl = globalThis.WebSocket, httpGetImpl = httpGet,
    pollMs = 200, now = () => Date.now(),
    connectTimeoutMs = 2000, modeProbeMs = 1000,
  }) {
    super();
    Object.assign(this, { ip, port, wsPort, WebSocketImpl, httpGetImpl, pollMs, now, connectTimeoutMs, modeProbeMs });
    this.ws = null;
    this.connected = false;
    this.inputMode = null; // 'ws' | 'http'
    this.currentId = 0;
    this.status = null;
    this.lastStatusAt = null;
    this._tracker = new StatusTracker();
    this._buf = '';
    this._poll = null;
    this._decoder = new TextDecoder();
  }

  async connect() {
    const ports = [...new Set([this.wsPort, 81, 80].filter((p) => p))];
    for (const p of ports) {
      try {
        this.ws = await this._open(p);
        break;
      } catch {
        this.ws = null;
      }
    }
    if (!this.ws) throw new Error('Bağlantı kurulamadı');
    this.connected = true;
    this.ws.onmessage = (ev) => this._onMessage(ev.data);
    this.ws.onclose = () => this._onClose();
    this.ws.onerror = () => {};
    await this._detectInputMode();
    if (!this.connected) throw new Error('Bağlantı kurulamadı');
    this._poll = setInterval(() => this.sendRealtime(0x3f), this.pollMs);
    this.dispatchEvent(new Event('open'));
  }

  _open(port) {
    return new Promise((resolve, reject) => {
      let done = false;
      const ws = new this.WebSocketImpl(`ws://${this.ip}:${port}/`);
      ws.binaryType = 'arraybuffer';
      const timer = setTimeout(() => finish(false), this.connectTimeoutMs);
      const finish = (ok) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (ok) resolve(ws);
        else {
          try { ws.close(); } catch { /* yok say */ }
          reject(new Error('açılmadı'));
        }
      };
      ws.onopen = () => finish(true);
      ws.onerror = () => finish(false);
      ws.onclose = () => finish(false);
    });
  }

  // Bazı FluidNC sürümleri WebSocket'ten gelen komutu kabul eder, eskileri yalnızca
  // HTTP /command ile alır. '?' gönderip durum raporu gelip gelmediğine bakılır.
  _detectInputMode() {
    this.inputMode = 'ws';
    return new Promise((resolve) => {
      const onStatus = () => finish('ws');
      const timer = setTimeout(() => finish('http'), this.modeProbeMs);
      const finish = (mode) => {
        clearTimeout(timer);
        this.removeEventListener('status', onStatus);
        this.inputMode = mode;
        resolve();
      };
      this.addEventListener('status', onStatus);
      this.ws.send('?');
    });
  }

  _onMessage(data) {
    let text;
    if (typeof data === 'string') {
      if (CONTROL_FRAME.test(data)) {
        const m = data.match(/^(CURRENT_ID|ACTIVE_ID):(\d+)/);
        if (m && m[1] === 'CURRENT_ID') this.currentId = Number(m[2]);
        return;
      }
      text = data;
    } else {
      text = this._decoder.decode(data instanceof ArrayBuffer ? new Uint8Array(data) : data, { stream: true });
    }
    this._buf += text;
    const parts = this._buf.split(/\r?\n/);
    this._buf = parts.pop();
    for (const raw of parts) {
      const line = raw.replace(/\r$/, '').trim();
      if (!line) continue;
      const c = classifyLine(line);
      if (c.type === 'status') {
        this.status = this._tracker.update(c.status);
        this.lastStatusAt = this.now();
        this.dispatchEvent(new CustomEvent('status', { detail: this.status }));
      }
      this.dispatchEvent(new CustomEvent('line', { detail: c }));
    }
  }

  _onClose() {
    if (!this.connected) return;
    this.connected = false;
    clearInterval(this._poll);
    this._poll = null;
    this.dispatchEvent(new Event('close'));
  }

  _httpSend(text) {
    const url = `http://${this.ip}:${this.port}/command?commandText=${encodeURIComponent(text)}&PAGEID=${this.currentId}`;
    this.httpGetImpl(url, 2000);
  }

  sendLine(line) {
    if (!this.connected) return false;
    if (this.inputMode === 'http') this._httpSend(line);
    else this.ws.send(line + '\n');
    return true;
  }

  // Gerçek zamanlı komut (?, !, ~, 0x85 jog iptali, 0x18 sıfırlama).
  // Metin çerçevesi olarak gider; 0x80 üstü karakterler UTF-8 kodlanır (FluidNC WebUI gibi).
  sendRealtime(code) {
    if (!this.connected) return false;
    const ch = String.fromCharCode(code);
    if (this.inputMode === 'http') this._httpSend(ch);
    else this.ws.send(ch);
    return true;
  }

  statusAge() {
    return this.lastStatusAt == null ? Infinity : this.now() - this.lastStatusAt;
  }

  close() {
    clearInterval(this._poll);
    this._poll = null;
    const ws = this.ws;
    if (ws) {
      try { ws.close(); } catch { /* yok say */ }
    }
    this._onClose();
  }
}
