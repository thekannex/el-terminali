// Bir jog tuşunun basma mantığı (DOM'suz, test edilebilir).
// Tek parmak izlenir: tuş basılıyken gelen ikinci parmak yok sayılır, böylece
// sahipsiz kalıp hiç durmayan bir sürekli jog oluşamaz.
export class JogKeyPress {
  constructor({ holdMs = 300, isImmediate = () => false, canJog, onTap, onHoldStart, onHoldEnd }) {
    Object.assign(this, { holdMs, isImmediate, canJog, onTap, onHoldStart, onHoldEnd });
    this.pointerId = null;
    this.timer = null;
    this.holding = false;
  }

  get pressed() { return this.pointerId !== null; }

  // true: bu parmak tuşu sahiplendi
  down(pointerId) {
    if (this.pressed || !this.canJog()) return false;
    this.pointerId = pointerId;
    // SÜREKLİ kipte beklemeden sürekli jog başlar
    if (this.isImmediate()) {
      this.holding = this.onHoldStart() === true;
      return true;
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.pressed || !this.canJog()) return;
      this.holding = this.onHoldStart() === true;
    }, this.holdMs);
    return true;
  }

  // tap: parmak tuşun üstünde kalkarsa true; iptal/kayıpta false
  up(pointerId, tap) {
    if (pointerId !== this.pointerId) return;
    this.pointerId = null;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
      if (tap && this.canJog()) this.onTap();
    }
    if (this.holding) {
      this.holding = false;
      this.onHoldEnd();
    }
  }
}
