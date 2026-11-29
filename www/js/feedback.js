// Tuş geri bildirimi: titreşim ve kısa sesler. Sesler uygulama içinde üretilir (dosya/internet yok).
// tones: [{ freq Hz, ms, type }] art arda çalınır.
export const PATTERNS = {
  press: { vibrate: 18, tones: [{ freq: 1800, ms: 25, type: 'square' }] },
  stop: { vibrate: 220, tones: [{ freq: 220, ms: 260, type: 'sawtooth' }] },
  error: { vibrate: 120, tones: [{ freq: 880, ms: 90, type: 'square' }, { freq: 660, ms: 120, type: 'square' }] },
};

export class Feedback {
  constructor({ vibrate, playTones, getSettings }) {
    Object.assign(this, { vibrate, playTones, getSettings });
  }

  _run(p) {
    const s = this.getSettings() ?? {};
    if (s.vibration !== false) { try { this.vibrate(p.vibrate); } catch { /* cihazda yok */ } }
    if (s.sound !== false) { try { this.playTones(p.tones); } catch { /* ses yok */ } }
  }

  press() { this._run(PATTERNS.press); }
  stop() { this._run(PATTERNS.stop); }
  error() { this._run(PATTERNS.error); }
}

// Tarayıcı/WebView için Web Audio ile ton çalar
let ctx = null;
export function webAudioTones(list) {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return;
  ctx ??= new AC();
  if (ctx.state === 'suspended') ctx.resume();
  let t = ctx.currentTime;
  for (const { freq, ms, type } of list) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + ms / 1000 + 0.01);
    t += ms / 1000 + 0.03;
  }
}
