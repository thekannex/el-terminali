// Ekran 2: jog paneli.
import { h, toast, askForm, askConfirm } from './dom.js';
import { JogKeyPress } from '../jog/keypress.js';

const STEPS = [0.1, 1, 10, 100];
const HOLD_MS = 300; // bundan uzun basış sürekli jog olur

const STATE_TR = {
  Idle: 'Hazır', Jog: 'Jog', Run: 'Çalışıyor', Hold: 'Duraklatıldı', Alarm: 'Alarm',
  Home: 'Sıfırlanıyor', Door: 'Kapı', Check: 'Kontrol', Sleep: 'Uyku',
};

export function stateLabel(session) {
  if (!session.connected) return session.connecting ? 'Bağlanıyor…' : 'Bağlı değil';
  if (!session.live) return 'Cevap yok';
  const st = session.status?.state;
  return STATE_TR[st] ?? st ?? '…';
}

export function stateClass(session) {
  if (!session.live) return 'err';
  const st = session.status?.state;
  if (st === 'Alarm') return 'err';
  if (st === 'Idle') return 'ok';
  return 'warn';
}

export function renderJog(root, app) {
  const s = app.session;
  const m = () => app.session.machine;
  let step = app.ui.step ?? 1;

  const dro = ['X', 'Y', 'Z'].map((a) => h('span', { class: 'dro-val' }, '—'));
  const pill = h('span', { class: 'pill' });
  const banner = h('div', { class: 'banner' });
  const stepBtns = STEPS.map((v) => h('button', {
    class: 'step', onclick: () => { step = v; app.ui.step = v; draw(); },
  }, String(v)));

  const keys = [];
  function jogKey(label, axis, dir) {
    const el = h('button', { class: 'key jog', 'aria-label': label }, label);
    const feed = () => (axis === 'Z' ? m().jogFeedZ : m().jogFeedXY);
    const press = new JogKeyPress({
      holdMs: HOLD_MS,
      canJog: () => s.allowed.jog,
      onTap: () => {
        if (!s.stepJogger.tap(axis, dir, step, feed())) toast('Önceki adım bitmeden yeni adım alınmıyor');
      },
      onHoldStart: () => {
        const ok = s.contJogger.start(axis, dir, feed());
        if (!ok) toast('Makine durmadan sürekli jog başlamaz', 'err');
        return ok;
      },
      onHoldEnd: () => s.contJogger.stop(),
    });
    el.addEventListener('pointerdown', (e) => {
      if (press.pressed) return; // ikinci parmak yok sayılır
      if (!press.down(e.pointerId)) { toast(reason(), 'err'); return; }
      el.classList.add('pressed');
      try { el.setPointerCapture?.(e.pointerId); } catch { /* yakalama olmasa da pointerup tuşa gelir */ }
    });
    const release = (e, tap) => {
      if (e.pointerId !== press.pointerId) return;
      el.classList.remove('pressed');
      press.up(e.pointerId, tap);
    };
    el.addEventListener('pointerup', (e) => release(e, true));
    el.addEventListener('pointercancel', (e) => release(e, false));
    el.addEventListener('lostpointercapture', (e) => release(e, false));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    keys.push({ el, need: 'jog' });
    return el;
  }

  function actionKey(label, need, fn, cls = '') {
    const el = h('button', { class: 'key ' + cls, onclick: () => (s.allowed[need] ? fn() : toast(reason(), 'err')) }, label);
    keys.push({ el, need });
    return el;
  }

  // Onay penceresi açıkken durum değişmiş olabilir: göndermeden önce yeniden bak
  function sendIfAllowed(need, line) {
    if (s.allowed[need]) s.sendLine(line);
    else toast('Makine durumu değişti; komut gönderilmedi', 'err');
  }

  function reason() {
    if (!s.live) return 'Makineye bağlı değil';
    return `Makine şu an ${stateLabel(s).toLowerCase()}; bu tuş kilitli`;
  }

  const resumeKey = h('button', {
    class: 'key resume',
    onclick: async () => {
      if (!s.allowed.resume) return;
      if (await askConfirm('Devam', 'Duraklatılan hareket kaldığı yerden devam etsin mi? (Bilgisayardan çalışan iş varsa o da devam eder.)', 'Devam et')) {
        if (s.allowed.resume) s.resume();
      }
    },
  }, 'Devam (duraklatıldı)');

  const zeroXY = actionKey('XY=0', 'zero', async () => {
    if (await askConfirm('İş sıfırı', 'X ve Y iş sıfırı şu anki konuma ayarlansın mı?', 'Ayarla')) sendIfAllowed('zero', 'G10 L20 P1 X0 Y0');
  }, 'small');

  root.append(
    h('header', { class: 'bar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Makineler', onclick: () => app.back() }, '‹'),
      h('div', { class: 'bar-title' },
        h('div', { class: 'row-title' }, m().name),
        h('div', { class: 'muted small' }, m().lastIp)),
      pill),
    banner,
    h('main', { class: 'scroll jog-screen' },
      h('div', { class: 'dro' },
        ...['X', 'Y', 'Z'].map((a, i) => h('div', { class: 'dro-row' }, h('span', { class: 'dro-ax' }, a), dro[i]))),
      h('div', { class: 'steps' }, ...stepBtns),
      h('div', { class: 'pad' },
        h('span'), jogKey('Y+', 'Y', 1), h('span'), h('span'), jogKey('Z+', 'Z', 1),
        jogKey('X−', 'X', -1), zeroXY, jogKey('X+', 'X', 1), h('span'), h('span'),
        h('span'), jogKey('Y−', 'Y', -1), h('span'), h('span'), jogKey('Z−', 'Z', -1)),
      h('div', { class: 'actions' },
        actionKey('Home', 'home', () => s.sendLine('$H')),
        actionKey('Kilit aç', 'unlock', () => s.sendLine('$X')),
        actionKey('Z=0', 'zero', async () => {
          if (await askConfirm('İş sıfırı', 'Z iş sıfırı şu anki konuma ayarlansın mı?', 'Ayarla')) sendIfAllowed('zero', 'G10 L20 P1 Z0');
        }),
        h('button', { class: 'key', onclick: editFeeds }, 'Hız')),
      resumeKey,
      h('p', { class: 'muted small center' }, 'Kısa dokunuş: seçili adım · Basılı tut: sürekli jog')),
  );

  async function editFeeds() {
    const v = await askForm({
      title: 'Jog hızı (mm/dk)',
      fields: [
        { name: 'xy', label: 'X / Y', value: String(m().jogFeedXY), inputmode: 'numeric', required: true },
        { name: 'z', label: 'Z', value: String(m().jogFeedZ), inputmode: 'numeric', required: true },
      ],
    });
    if (!v) return;
    const xy = Number(v.xy), z = Number(v.z);
    if (!(xy > 0 && xy <= 20000 && z > 0 && z <= 10000)) { toast('Hız 1–20000 (Z: 1–10000) arasında olmalı', 'err'); return; }
    app.session.machine = app.store.saveMachine({ ...m(), jogFeedXY: Math.round(xy), jogFeedZ: Math.round(z) });
  }

  function draw() {
    const st = s.status;
    const w = st?.wpos;
    dro.forEach((el, i) => { el.textContent = w && s.connected ? w[i].toFixed(2) : '—'; });
    pill.textContent = stateLabel(s);
    pill.className = 'pill ' + stateClass(s);
    stepBtns.forEach((b, i) => b.classList.toggle('on', STEPS[i] === step));
    const allowed = s.allowed;
    keys.forEach(({ el, need }) => el.classList.toggle('locked', !allowed[need]));
    resumeKey.hidden = !allowed.resume;
    let msg = '';
    if (!s.connected) msg = s.error ? `${s.error} — yeniden bağlanıyor…` : 'Bağlanıyor…';
    else if (!s.live) msg = 'Makine cevap vermiyor';
    else if (st?.state === 'Alarm') msg = 'Alarm: önce "Kilit aç" ya da "Home"';
    banner.textContent = msg;
    banner.className = 'banner' + (msg ? ' show' : '');
  }

  s.addEventListener('change', draw);
  draw();
  return () => { s.removeEventListener('change', draw); s.contJogger.stop(); };
}
