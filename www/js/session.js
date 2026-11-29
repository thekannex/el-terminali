// Seçili makineyle oturum: bağlantı, jog, makro çalıştırıcı, yeniden bağlanma.
// Olaylar: 'change' (durum, bağlantı, uyarı değiştiğinde), 'message' (ALARM / MSG satırları)
import { FluidConnection } from './fluidnc/connection.js';
import { StepJogger, ContinuousJogger, JOG_CANCEL, SOFT_RESET } from './jog/jog.js';
import { MacroRunner } from './macros/macros.js';
import { allowedActions, stopCommands } from './safety.js';

export const STALE_MS = 1500; // bu süre durum gelmezse makine "cevap vermiyor" sayılır
export const LOG_MAX = 100;
export const RECONNECT_MS = 5000; // bu süre durum gelmezse bağlantı yarı açık sayılır, yeniden kurulur
const RESUME = 0x7e; // '~'

export class Session extends EventTarget {
  constructor(machine, { connectionFactory = (opts) => new FluidConnection(opts) } = {}) {
    super();
    this.machine = machine;
    this.connectionFactory = connectionFactory;
    this.conn = null;
    this.closed = false;
    this.connecting = false;
    this.error = null;
    this._retry = null;
    this._staleTimer = setInterval(() => this._checkStale(), 500);
    // Satır sırası sayaçları: "makine yerleşti mi?" kararı için
    this._seq = 0;
    this._pending = 0;
    this._lastReplySeq = 0;
    this._lastStatusSeq = 0;
    this.log = []; // { time, kind: sent|ok|error|alarm|msg|info, text }

    const send = (l) => this.sendLine(l);
    const rt = (c) => this.conn?.sendRealtime(c);
    const position = () => (this.live ? this.conn.status?.mpos ?? null : null);
    this.stepJogger = new StepJogger({ sendLine: send, getPosition: position, isSettled: () => this.settled() });
    this.contJogger = new ContinuousJogger({
      sendLine: send,
      sendRealtime: rt,
      getPosition: position,
      getStatusAge: () => this.conn?.statusAge() ?? Infinity,
      canStart: () => this.settled(),
    });
    this.macroRunner = new MacroRunner({ sendLine: send });
  }

  get connected() { return !!this.conn?.connected; }
  get status() { return this.conn?.status ?? null; }
  get live() { return this.connected && this.conn.statusAge() < STALE_MS; }

  get allowed() {
    const a = allowedActions(this.status?.state ?? null, this.live);
    // Makro çalışırken jog yok (ör. prob makrosu sırasında eksen oynamasın)
    if (this.macroRunner.running) a.jog = false;
    return a;
  }

  // Makine Idle ve bu Idle raporu son gönderilen komutun cevabından sonra geldi.
  settled() {
    return this.live && this.status?.state === 'Idle' && this._pending === 0 && this._lastStatusSeq > this._lastReplySeq;
  }

  _emit() { this.dispatchEvent(new Event('change')); }

  // Kayıt akışı (durum raporları hariç), en fazla LOG_MAX satır
  addLog(kind, text) {
    this.log.push({ time: Date.now(), kind, text });
    if (this.log.length > LOG_MAX) this.log.splice(0, this.log.length - LOG_MAX);
    this.dispatchEvent(new Event('log'));
  }

  // Wi-Fi kısa süre koptuğunda soket "açık" görünüp hiç veri getirmeyebilir;
  // uzun süre durum gelmezse bağlantıyı kapatıp yeniden kur.
  _checkStale() {
    if (this.connected && this.conn.statusAge() > RECONNECT_MS) {
      const c = this.conn;
      this.conn = null;
      c.close();
      this._lost();
      return;
    }
    this._emit();
  }

  async open() {
    if (this.closed || this.connecting) return;
    this.connecting = true;
    this._emit();
    const m = this.machine;
    const conn = this.connectionFactory({ ip: m.lastIp, port: m.port || 80, wsPort: m.wsPort });
    conn.addEventListener('line', (e) => {
      const c = e.detail;
      this._seq++;
      if (c.type === 'status') this._lastStatusSeq = this._seq;
      if (c.type === 'ok' || c.type === 'error') {
        this._lastReplySeq = this._seq;
        if (this._pending > 0) this._pending--;
      }
      if (c.type === 'alarm') this._pending = 0; // alarmda FluidNC bekleyen satırları atar
      if (c.type === 'ok') this.addLog('ok', 'ok');
      else if (c.type === 'error') this.addLog('error', 'error:' + c.code);
      else if (c.type === 'alarm') this.addLog('alarm', 'ALARM:' + c.code);
      else if (c.type === 'msg') this.addLog('msg', c.text);
      else if (c.type === 'other' && c.text) this.addLog('info', c.text);
      this.stepJogger.onLine(c);
      this.macroRunner.onLine(c);
      if (c.type === 'alarm' || c.type === 'msg') this.dispatchEvent(new CustomEvent('message', { detail: c }));
    });
    conn.addEventListener('status', () => {
      if (this.contJogger.active && !this.allowed.jog) this.contJogger.stop();
      this._emit();
    });
    conn.addEventListener('close', () => this._lost());
    try {
      await conn.connect();
      if (this.closed) { conn.close(); return; }
      this.conn = conn;
      this._pending = 0;
      this.error = null;
    } catch (e) {
      this.error = e.message;
      this._scheduleRetry();
    } finally {
      this.connecting = false;
      this._emit();
    }
  }

  _lost() {
    this.contJogger.stop();
    this.stepJogger.reset();
    this.macroRunner.cancel();
    this._pending = 0;
    this.error = 'Bağlantı koptu';
    this._emit();
    this._scheduleRetry();
  }

  _scheduleRetry() {
    if (this.closed || this._retry) return;
    this._retry = setTimeout(() => { this._retry = null; this.open(); }, 2000);
  }

  sendLine(line) {
    if (!this.live) return false;
    const ok = this.conn.sendLine(line);
    if (ok) {
      this.addLog('sent', line);
      this._pending++;
      this._lastReplySeq = ++this._seq; // gönderim anı: bundan önceki durum raporları eski sayılır
    }
    return ok;
  }

  // DUR: makroyu kes, sürekli jog'u bırak, kuyruktaki jog'ları iptal et;
  // bilgisayardan iş çalışıyorsa '!' ile duraklat.
  stopAll() {
    this.macroRunner.cancel();
    this.contJogger.stop();
    this.stepJogger.reset();
    for (const c of stopCommands(this.status?.state ?? null)) this.conn?.sendRealtime(c);
  }

  // Uygulama arka plana düştü / ekran kapandı: jog'ları (adımlı dahil) iptal et.
  safetyStop() {
    const wasActive = this.contJogger.active;
    this.contJogger.stop();
    this.stepJogger.reset();
    if (!wasActive) this.conn?.sendRealtime(JOG_CANCEL);
  }

  resume() {
    this.conn?.sendRealtime(RESUME);
  }

  softReset() {
    this.conn?.sendRealtime(SOFT_RESET);
    this._pending = 0; // sıfırlama tamponu boşaltır, bekleyen cevap gelmez
    this._lastReplySeq = ++this._seq;
  }

  close() {
    this.closed = true;
    this.contJogger.stop();
    this.macroRunner.cancel();
    clearTimeout(this._retry);
    clearInterval(this._staleTimer);
    this.conn?.close();
    this.conn = null;
  }
}
