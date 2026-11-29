// Jog komutları ve güvenli sürekli jog.

export const JOG_CANCEL = 0x85;
export const FEED_HOLD = 0x21; // '!'
export const SOFT_RESET = 0x18; // Ctrl-X

const AXIS_INDEX = { X: 0, Y: 1, Z: 2 };

export function stepJogCommand(axis, dir, step, feed) {
  const dist = (dir < 0 ? -1 : 1) * Math.abs(step);
  return `$J=G91 G21 ${axis}${dist.toFixed(3)} F${Math.round(feed)}`;
}

// Jog hızı yüzdesi (%10–100) uygulanmış hız
export function effectiveFeed(base, percent = 100) {
  const p = Math.min(100, Math.max(10, Number(percent) || 100));
  return Math.round((base * p) / 100);
}

// Bir artımın boyu: verilen hızda sliceSec saniyelik hareket (mm/dk → mm).
export function incrementLength(feed, sliceSec = 0.15) {
  return Math.round((feed / 60) * sliceSec * 1000) / 1000;
}

// Adımlı jog: art arda dokunuşlarda makinenin önünde en fazla maxAhead adım tutar.
// FluidNC jog komutuna kuyruğa aldığı an 'ok' dediği için sınır konuma göre hesaplanır:
// hedef (gönderilen adımların toplamı) ile anlık konum arasındaki fark izlenir.
// isSettled(): makine Idle ve bu Idle raporu son gönderilen komutun cevabından SONRA geldi
// (eski bir Idle raporuna güvenip hedefi sıfırlamak kuyruğu şişirirdi).
export class StepJogger {
  constructor({ sendLine, getPosition, isSettled, maxAhead = 2 }) {
    Object.assign(this, { sendLine, getPosition, isSettled, maxAhead });
    this.target = null;
  }

  tap(axis, dir, step, feed) {
    const pos = this.getPosition();
    if (!pos) return false;
    if (this.isSettled()) this.target = pos.slice();
    else if (!this.target) return false; // hedef bilinmiyor ve makine yerleşmedi: bekle
    const remaining = Math.max(...this.target.map((t, i) => Math.abs(t - pos[i])));
    if (remaining > step * (this.maxAhead - 1) + 1e-9) return false;
    this.target[AXIS_INDEX[axis]] += (dir < 0 ? -1 : 1) * Math.abs(step);
    this.sendLine(stepJogCommand(axis, dir, step, feed));
    return true;
  }

  onLine(c) {
    if (c.type === 'error' || c.type === 'alarm') this.target = null;
  }

  reset() {
    this.target = null;
  }
}

// Basılı tutulan jog. Makinede (gönderilen − kat edilen) mesafe hiçbir zaman
// maxAhead artımı geçmez. Telefon susarsa (Wi-Fi koptu, uygulama donduruldu)
// makine kalan en fazla maxAhead artımı bitirip kendiliğinden durur.
export class ContinuousJogger {
  constructor({
    sendLine, sendRealtime, getPosition, getStatusAge, canStart = () => true,
    tickMs = 100, maxAhead = 2, staleMs = 500,
  }) {
    Object.assign(this, { sendLine, sendRealtime, getPosition, getStatusAge, canStart, tickMs, maxAhead, staleMs });
    this.active = false;
    this._timer = null;
  }

  start(axis, dir, feed) {
    if (this.active) this.stop();
    const pos = this.getPosition();
    // Yalnızca makine yerleşik Idle iken başlar: önceki bir hareket sürerken başlarsa
    // o hareket "kat edilen yol" sayılır ve kuyruk sınırı aşılırdı.
    if (!pos || this.getStatusAge() > this.staleMs || !this.canStart()) return false;
    this.axis = axis;
    this.dir = dir;
    this.feed = feed;
    this.inc = incrementLength(feed);
    this.startPos = pos[AXIS_INDEX[axis]];
    this.sent = 0;
    this.active = true;
    this._send();
    this._timer = setInterval(() => this._tick(), this.tickMs);
    return true;
  }

  _send() {
    this.sendLine(stepJogCommand(this.axis, this.dir, this.inc, this.feed));
    this.sent += this.inc;
  }

  _tick() {
    if (!this.active) return;
    const pos = this.getPosition();
    if (!pos || this.getStatusAge() > this.staleMs) {
      this.stop();
      return;
    }
    // Yalnızca jog yönündeki ilerleme sayılır, gönderilenden fazlası sayılmaz
    const moved = (this.dir < 0 ? -1 : 1) * (pos[AXIS_INDEX[this.axis]] - this.startPos);
    const traveled = Math.min(Math.max(moved, 0), this.sent);
    const ahead = this.sent - traveled;
    if (ahead <= this.inc * (this.maxAhead - 1) + 1e-9) this._send();
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    clearInterval(this._timer);
    this._timer = null;
    this.sendRealtime(JOG_CANCEL);
  }
}
