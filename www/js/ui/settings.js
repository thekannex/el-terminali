// Ayarlar sayfası: makine adı, jog hızları, ses/titreşim, sürüm.
import { h, toast, askForm } from './dom.js';
import { sessionTopBar } from './common.js';

export function renderSettings(root, app) {
  const s = app.session;
  const m = () => app.session.machine;
  const top = sessionTopBar(app, 'Ayarlar');

  const nameEl = h('span', { class: 'row-title' });
  const feedXY = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: '20000' });
  const feedZ = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: '10000' });
  const soundBtn = h('button', { class: 'chip txt toggle' });
  const vibBtn = h('button', { class: 'chip txt toggle' });

  function saveFeed(input, key, max) {
    const v = Math.round(Number(input.value));
    if (!(v >= 1 && v <= max)) { app.fb.error(); toast(`Hız 1–${max} mm/dk arasında olmalı`, 'err'); draw(); return; }
    app.session.machine = app.store.saveMachine({ ...m(), [key]: v });
    app.fb.press();
    toast('Kaydedildi', 'ok');
  }
  feedXY.addEventListener('change', () => saveFeed(feedXY, 'jogFeedXY', 20000));
  feedZ.addEventListener('change', () => saveFeed(feedZ, 'jogFeedZ', 10000));

  const toggle = (key) => () => {
    const st = app.store.getSettings();
    app.store.saveSettings({ ...st, [key]: !st[key] });
    app.fb.press();
    draw();
  };
  soundBtn.addEventListener('click', toggle('sound'));
  vibBtn.addEventListener('click', toggle('vibration'));

  async function rename() {
    app.fb.press();
    const v = await askForm({ title: 'Makine adı', fields: [{ name: 'name', label: 'Ad', value: m().name, required: true }] });
    if (!v) return;
    app.session.machine = app.store.saveMachine({ ...m(), name: v.name });
    draw();
  }

  const row = (label, ...right) => h('div', { class: 'set-row' }, h('span', {}, label), h('span', { style: 'display:flex;gap:6px;align-items:center' }, ...right));

  root.append(
    ...top.el,
    h('main', { class: 'scroll set' },
      h('h2', {}, 'MAKİNE'),
      h('div', { class: 'card' },
        row(nameEl, h('button', { class: 'chip txt', onclick: rename }, 'DÜZENLE')),
        row('Adres', h('span', { class: 'mono', style: 'font-size:22px;color:var(--green)' }, `${m().lastIp}${m().port && m().port !== 80 ? ':' + m().port : ''}`))),
      h('h2', {}, 'JOG HIZI (mm/dk)'),
      h('div', { class: 'card' }, row('X / Y', feedXY), row('Z', feedZ)),
      h('h2', {}, 'GERİ BİLDİRİM'),
      h('div', { class: 'card' },
        row('Ses', soundBtn),
        row('Titreşim', vibBtn),
        row('Dene', h('button', { class: 'chip txt', onclick: () => app.fb.press() }, 'TUŞ'), h('button', { class: 'chip txt', onclick: () => app.fb.stop() }, 'DUR'))),
      h('h2', {}, 'HAKKINDA'),
      h('div', { class: 'card' }, row('El Terminali', h('span', { class: 'mono', style: 'font-size:22px' }, app.version ? 'v' + app.version : '—')))),
  );

  function draw() {
    top.update();
    nameEl.textContent = m().name;
    if (document.activeElement !== feedXY) feedXY.value = m().jogFeedXY;
    if (document.activeElement !== feedZ) feedZ.value = m().jogFeedZ;
    const st = app.store.getSettings();
    soundBtn.textContent = st.sound ? 'AÇIK' : 'KAPALI';
    soundBtn.classList.toggle('on', !!st.sound);
    vibBtn.textContent = st.vibration ? 'AÇIK' : 'KAPALI';
    vibBtn.classList.toggle('on', !!st.vibration);
  }
  s.addEventListener('change', draw);
  draw();
  return () => s.removeEventListener('change', draw);
}
