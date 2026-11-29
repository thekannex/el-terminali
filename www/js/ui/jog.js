// Jog sayfası: mor jog paneli, kontrol sırası + acil stop, konum, hız, adım, durum, kayıt.
import { h, toast, askConfirm } from './dom.js';
import { JogKeyPress } from '../jog/keypress.js';
import { effectiveFeed } from '../jog/jog.js';
import { pinFlags } from '../fluidnc/parse.js';
import { ICON, sessionTopBar, stateLabel, stateClass, logLine } from './common.js';

export { stateLabel, stateClass };

const STEPS = [0.1, 1, 10, 100];
const HOLD_MS = 300; // bundan uzun basış sürekli jog olur

export function renderJog(root, app) {
  const s = app.session;
  const m = () => app.session.machine;
  let step = app.ui.step ?? 1; // sayı ya da 'cont' (SÜREKLİ)
  const top = sessionTopBar(app, 'Jog');
  const keys = [];

  const reason = () => (!s.live ? 'Makineye bağlı değil' : `Makine şu an ${stateLabel(s).toLowerCase()}; bu tuş kilitli`);
  const feedFor = (axis) => effectiveFeed(axis === 'Z' ? m().jogFeedZ : m().jogFeedXY, m().jogPercent);

  // --- Sekizgen jog tuşu
  function jogKey(label, axis, dir, icon, cls = '') {
    const el = h('button', { class: 'oct ' + cls, 'aria-label': label },
      h('span', { class: 'o' }), h('span', { class: 'i' }, h('span', { class: 'l' }, label), icon()));
    const press = new JogKeyPress({
      holdMs: HOLD_MS,
      isImmediate: () => step === 'cont',
      canJog: () => s.allowed.jog,
      onTap: () => {
        if (!s.stepJogger.tap(axis, dir, step, feedFor(axis))) toast('Önceki adım bitmeden yeni adım alınmıyor');
      },
      onHoldStart: () => {
        const ok = s.contJogger.start(axis, dir, feedFor(axis));
        if (!ok) { app.fb.error(); toast('Makine durmadan sürekli jog başlamaz', 'err'); }
        return ok;
      },
      onHoldEnd: () => s.contJogger.stop(),
    });
    el.addEventListener('pointerdown', (e) => {
      if (press.pressed) return; // ikinci parmak yok sayılır
      if (!press.down(e.pointerId)) { app.fb.error(); toast(reason(), 'err'); return; }
      app.fb.press();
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

  // Onay penceresi açıkken durum değişmiş olabilir: göndermeden önce yeniden bak
  function sendIfAllowed(need, line) {
    if (s.allowed[need]) s.sendLine(line);
    else { app.fb.error(); toast('Makine durumu değişti; komut gönderilmedi', 'err'); }
  }

  function guarded(el, need, fn) {
    el.addEventListener('click', () => {
      if (!s.allowed[need]) { app.fb.error(); toast(reason(), 'err'); return; }
      app.fb.press();
      fn();
    });
    keys.push({ el, need });
    return el;
  }

  const zeroKey = (label, need, axes, cls) => {
    const el = h('button', { class: 'oct ' + cls, 'aria-label': label },
      h('span', { class: 'o' }), h('span', { class: 'i' }, cls === 'center' ? ICON.cross() : null, h('span', { class: 'l' }, label)));
    return guarded(el, need, async () => {
      if (await askConfirm('İş sıfırı', `${axes} iş sıfırı şu anki konuma ayarlansın mı?`, 'Ayarla')) {
        sendIfAllowed('zero', `G10 L20 P1 ${axes.split(' ').map((a) => a + '0').join(' ')}`);
      }
    });
  };

  const pbtn = (label, icon, need, fn) => guarded(h('button', { class: 'pbtn' }, icon(), label), need, fn);

  // --- Acil stop (yumuşak sıfırlama için 1,5 sn basılı tut)
  const estop = h('button', { class: 'estop', 'aria-label': 'Dur' },
    h('span', { class: 'screw tl' }), h('span', { class: 'screw tr' }), h('span', { class: 'screw bl' }), h('span', { class: 'screw br' }),
    h('span', { class: 'm' }), h('b', {}, 'DUR'));
  app.bindStop(estop);

  // --- Bilgi alanları
  const dro = ['X', 'Y', 'Z'].map(() => h('span', { class: 'v' }, '—'));
  const feedVal = h('span', { class: 'big' }, '—');
  const feedBar = h('i');
  const feedPct = h('span', { class: 'pct' }, '100%');
  const bar = h('div', { class: 'b', 'aria-label': 'Jog hızı yüzdesi' }, feedBar);
  const stepBtns = [...STEPS, 'cont'].map((v) => h('button', {
    class: 'chip' + (v === 'cont' ? ' txt' : ''),
    onclick: () => { app.fb.press(); step = v; app.ui.step = v; draw(); },
  }, v === 'cont' ? 'SÜREKLİ' : String(v)));
  const stEl = h('span', { class: 'st' }, '…');
  const lims = ['X', 'Y', 'Z', 'P'].map((p) => h('span', { class: 'lim' }, `${p === 'P' ? 'Prob' : p} OK`));
  const logs = h('div', { class: 'logs' });

  // Hız çubuğu: dokunulan yere göre %10–100 (10'luk adımlarla)
  const setPct = (e) => {
    const r = bar.getBoundingClientRect();
    const pct = Math.min(100, Math.max(10, Math.round(((e.clientX - r.left) / r.width) * 10) * 10));
    if (pct !== m().jogPercent) {
      app.session.machine = app.store.saveMachine({ ...m(), jogPercent: pct });
      app.fb.press();
      draw();
    }
  };
  bar.addEventListener('pointerdown', (e) => { setPct(e); try { bar.setPointerCapture(e.pointerId); } catch { /* yok */ } });
  bar.addEventListener('pointermove', (e) => { if (e.buttons) setPct(e); });

  root.append(
    ...top.el,
    h('main', { class: 'scroll' },
      h('div', { class: 'jogpanel' },
        h('span', { class: 'screw tl' }), h('span', { class: 'screw tr' }), h('span', { class: 'screw bl' }), h('span', { class: 'screw br' }),
        h('span', { class: 'tag' }, 'JOG PANELİ'),
        h('div', { class: 'dpad' },
          h('span'), jogKey('Y+', 'Y', 1, ICON.up), h('span'),
          jogKey('X−', 'X', -1, ICON.left), zeroKey('XY=0', 'zero', 'X Y', 'center'), jogKey('X+', 'X', 1, ICON.right),
          h('span'), jogKey('Y−', 'Y', -1, ICON.down), h('span')),
        h('div', { class: 'zrail' },
          jogKey('Z+', 'Z', 1, ICON.up), h('span', { class: 'rung' }),
          zeroKey('Z=0', 'zero', 'Z', 'z0'),
          h('span', { class: 'rung' }), jogKey('Z−', 'Z', -1, ICON.down))),
      h('div', { class: 'ctlrow' },
        pbtn('Duraklat', ICON.pause, 'pause', () => s.conn?.sendRealtime(0x21)),
        pbtn('Devam', ICON.play, 'resume', async () => {
          if (await askConfirm('Devam', 'Duraklatılan hareket kaldığı yerden devam etsin mi? (Bilgisayardan çalışan iş varsa o da devam eder.)', 'Devam et')) {
            if (s.allowed.resume) s.resume();
          }
        }),
        pbtn('Home', ICON.home, 'home', () => s.sendLine('$H')),
        pbtn('Kilit Aç', ICON.lock, 'unlock', () => s.sendLine('$X')),
        estop),
      h('div', { class: 'card droline', 'aria-label': 'İş koordinatları (mm)' },
        ...['X', 'Y', 'Z'].map((a, i) => h('span', { class: 'dc' }, h('span', { class: 'ax' }, a + ':'), dro[i]))),
      h('div', { class: 'card' },
        h('div', { class: 'feedrow' }, h('span', {}, 'Jog Hızı:'), feedVal, h('span', { class: 'muted' }, 'mm/dk')),
        h('div', { class: 'feedbar' }, bar, feedPct)),
      h('div', { class: 'card steprow' }, h('span', { class: 'lbl' }, 'Adım:'), ...stepBtns),
      h('div', { class: 'card statrow' }, h('span', {}, 'Durum:'), stEl,
        h('span', { class: 'lims' }, h('span', { class: 't' }, 'Sınır', h('br'), 'Anahtarları:'), ...lims)),
      h('div', { class: 'card logbox' }, logs)),
  );

  const fmt = (v) => (v >= 0 ? '+' : '-') + Math.abs(v).toFixed(3).padStart(8, '0');

  function draw() {
    top.update();
    const st = s.status;
    const w = st?.wpos;
    dro.forEach((el, i) => { el.textContent = w && s.connected ? fmt(w[i]) : '—'; });
    feedVal.textContent = String(feedFor('X'));
    feedBar.style.width = (m().jogPercent ?? 100) + '%';
    feedPct.textContent = (m().jogPercent ?? 100) + '%';
    stepBtns.forEach((b, i) => b.classList.toggle('on', [...STEPS, 'cont'][i] === step));
    stEl.textContent = stateLabel(s);
    stEl.className = 'st ' + stateClass(s);
    const pins = pinFlags(st?.pins);
    ['X', 'Y', 'Z', 'P'].forEach((p, i) => {
      lims[i].classList.toggle('hit', !!pins[p]);
      lims[i].textContent = `${p === 'P' ? 'Prob' : p} ${pins[p] ? '!' : 'OK'}`;
    });
    const allowed = s.allowed;
    keys.forEach(({ el, need }) => el.classList.toggle('locked', !allowed[need]));
  }

  function drawLog() {
    logs.replaceChildren(...s.log.slice(-2).map(logLine));
  }

  s.addEventListener('change', draw);
  s.addEventListener('log', drawLog);
  draw();
  drawLog();
  return () => { s.removeEventListener('change', draw); s.removeEventListener('log', drawLog); s.contJogger.stop(); };
}
