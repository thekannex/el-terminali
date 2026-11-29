// Sayfaların paylaştığı parçalar: simgeler, durum metni, üst çubuk.
import { h } from './dom.js';

// Simgeler: ChatGPT'nin çizdiği parça resimleri (www/img/i-*.png)
const img = (name) => () => {
  const el = document.createElement('img');
  el.src = `img/i-${name}.png`;
  el.className = 'ic';
  el.alt = '';
  el.draggable = false;
  return el;
};

export const ICON = {
  back: img('back'), up: img('up'), down: img('down'), left: img('left'), right: img('right'),
  cross: img('cross'), pause: img('pause'), play: img('play'), home: img('home'), lock: img('unlock'),
  move: img('move'), term: img('term'), layers: img('layers'), gear: img('gear'), refresh: img('refresh'),
};

const STATE_TR = {
  Idle: 'HAZIR', Jog: 'JOG', Run: 'ÇALIŞIYOR', Hold: 'DURAKLATILDI', Alarm: 'ALARM',
  Home: 'SIFIRLANIYOR', Door: 'KAPI', Check: 'KONTROL', Sleep: 'UYKU',
};

export function stateLabel(session) {
  if (!session.connected) return session.connecting ? 'BAĞLANIYOR…' : 'BAĞLI DEĞİL';
  if (!session.live) return 'CEVAP YOK';
  const st = session.status?.state;
  return STATE_TR[st] ?? (st ? st.toUpperCase() : '…');
}

export function stateClass(session) {
  if (!session.live) return 'err';
  const st = session.status?.state;
  if (st === 'Alarm') return 'err';
  if (st === 'Idle' || st === 'Jog') return 'ok';
  return 'warn';
}

// Oturum sayfalarının üst çubuğu: geri, "MAKİNE – Sayfa" plakası, bağlantı etiketi, uyarı şeridi
export function sessionTopBar(app, page) {
  const s = app.session;
  const conn = h('span', { class: 'conn' }, h('i'), 'BAĞLANIYOR');
  const banner = h('div', { class: 'banner' });
  const el = [
    h('header', { class: 'bar' },
      h('button', { class: 'bbtn', 'aria-label': 'Makineler', onclick: () => { app.fb.press(); app.back(); } }, ICON.back()),
      h('div', { class: 'plate' }, h('span', {}, `${s.machine.name.toUpperCase()} – ${page}`)),
      conn),
    banner,
  ];
  function update() {
    const live = s.live;
    conn.className = 'conn' + (live ? '' : s.connected ? ' warn' : ' err');
    conn.lastChild.textContent = live ? 'ÇEVRİMİÇİ' : s.connected ? 'CEVAP YOK' : (s.connecting ? 'BAĞLANIYOR' : 'KOPUK');
    let msg = '';
    if (!s.connected) msg = s.error ? `${s.error} — yeniden bağlanıyor…` : 'Bağlanıyor…';
    else if (!live) msg = 'Makine cevap vermiyor';
    else if (s.status?.state === 'Alarm') msg = 'ALARM: önce "Kilit aç" ya da "Home"';
    banner.textContent = msg;
    banner.className = 'banner' + (msg ? ' show' : '');
  }
  return { el, update };
}

// Kayıt satırı: [12:34:56.789] ▸ metin
export function logLine(e) {
  const d = new Date(e.time);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  const t = `[${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}]`;
  return h('div', {}, h('span', { class: 'tm' }, t + ' '), h('span', { class: 'k-' + e.kind }, '▸ ' + e.text));
}
