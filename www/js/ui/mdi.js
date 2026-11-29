// MDI sayfası: elle G-code / $ komutu gönderme ve tüm kayıt akışı.
import { h, toast } from './dom.js';
import { sessionTopBar, logLine } from './common.js';

const QUICK = [
  ['$X', '$X Kilit aç'],
  ['$H', '$H Home'],
  ['G0 Z5', 'G0 Z5'],
  ['$$', '$$ Ayarlar'],
  ['$I', '$I Bilgi'],
];

// '$' komutları alarmda da gönderilebilir (kilit açma, ayar okuma); G-code yalnızca makine hazırken
export function canSendMdi(line, allowed) {
  return line.trim().startsWith('$') ? (allowed.unlock || allowed.macro) : allowed.macro;
}

export function renderMdi(root, app) {
  const s = app.session;
  const top = sessionTopBar(app, 'MDI');
  const input = h('input', { type: 'text', placeholder: 'G0 X0 Y0', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'send' });
  input.value = app.ui.mdiDraft ?? '';
  input.addEventListener('input', () => { app.ui.mdiDraft = input.value; });
  const logs = h('div', { class: 'logs' });
  const logCard = h('div', { class: 'card mdi-log' }, logs);

  function send(text) {
    const line = String(text ?? '').trim();
    if (!line) return;
    if (!s.live) { app.fb.error(); toast('Makineye bağlı değil', 'err'); return; }
    if (!canSendMdi(line, s.allowed)) { app.fb.error(); toast('Makine hazır değil; bu komut şimdi gönderilemez', 'err'); return; }
    app.fb.press();
    s.sendLine(line);
    app.ui.mdiHistory = [line, ...(app.ui.mdiHistory ?? []).filter((x) => x !== line)].slice(0, 5);
    input.value = '';
    app.ui.mdiDraft = '';
  }

  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(input.value); });

  const quick = h('div', { class: 'quick' });
  function drawQuick() {
    const hist = (app.ui.mdiHistory ?? []).filter((x) => !QUICK.some(([c]) => c === x));
    quick.replaceChildren(
      ...QUICK.map(([cmd, label]) => h('button', { class: 'chip', onclick: () => send(cmd) }, label)),
      ...hist.map((cmd) => h('button', { class: 'chip', onclick: () => { input.value = cmd; input.focus(); } }, cmd)),
    );
  }

  root.append(
    ...top.el,
    h('main', { class: 'scroll' },
      h('div', { class: 'mdi-in' }, input, h('button', { class: 'btn go', onclick: () => send(input.value) }, 'GÖNDER')),
      quick,
      logCard),
  );

  function drawLog() {
    const atBottom = logCard.scrollTop + logCard.clientHeight >= logCard.scrollHeight - 8;
    logs.replaceChildren(...s.log.map(logLine));
    if (atBottom) logCard.scrollTop = logCard.scrollHeight;
  }
  const draw = () => top.update();

  s.addEventListener('change', draw);
  const onLog = () => { drawLog(); drawQuick(); };
  s.addEventListener('log', onLog);
  draw();
  drawQuick();
  drawLog();
  logCard.scrollTop = logCard.scrollHeight;
  return () => { s.removeEventListener('change', draw); s.removeEventListener('log', onLog); };
}
