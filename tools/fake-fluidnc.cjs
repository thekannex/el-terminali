// Test için sahte FluidNC: HTTP /command + aynı portta WebSocket.
// Kullanım: node tools/fake-fluidnc.cjs --ip 127.0.0.2 --port 8080 --name plazma [--alarm] [--nows-input]
//   --alarm       Alarm durumunda başlar
//   --nows-input  WebSocket'ten komut kabul etmez (eski FluidNC gibi; komutlar HTTP ile gelir)
const http = require('http');
const { WebSocketServer } = require('ws');

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : def;
};
const flag = (name) => args.includes('--' + name);

const IP = opt('ip', '127.0.0.1');
const PORT = Number(opt('port', '8080'));
const NAME = opt('name', 'fluidnc');
const WS_INPUT = !flag('nows-input');

const m = {
  state: flag('alarm') ? 'Alarm' : 'Idle',
  pos: [0, 0, 0],
  wco: [0, 0, 0],
  queue: [], // { target:[x,y,z], feed }
  feed: 0,
  hold: false,
};

const AX = { X: 0, Y: 1, Z: 2 };
const round = (n) => Math.round(n * 1000) / 1000;
const fmt = (v) => v.map((n) => n.toFixed(3)).join(',');

let clients = new Set();
function out(text) {
  const buf = Buffer.from(text + '\r\n');
  for (const ws of clients) if (ws.readyState === 1) ws.send(buf, { binary: true });
}

function statusLine() {
  return `<${m.state}|MPos:${fmt(m.pos)}|FS:${Math.round(m.feed)},0|WCO:${fmt(m.wco)}>`;
}

function realtime(ch) {
  switch (ch) {
    case '?': out(statusLine()); return true;
    case '!': if (m.state === 'Jog' || m.state === 'Run' || m.state === 'Idle') { m.hold = true; m.state = 'Hold'; } return true; // gerçek FluidNC Idle'da da Hold'a geçer
    case '~': if (m.hold) { m.hold = false; m.state = m.queue.length ? 'Jog' : 'Idle'; } return true;
    case '\x85': if (m.state === 'Jog' || m.hold) { m.queue = []; m.hold = false; m.state = 'Idle'; m.feed = 0; } return true;
    case '\x18': m.queue = []; m.hold = false; m.feed = 0; m.state = m.state === 'Alarm' ? 'Alarm' : 'Idle'; out("Grbl 3.7 [FluidNC v3.7.8 (fake) '$' for help]"); return true;
    default: return false;
  }
}

function words(s) {
  const w = {};
  for (const [, k, v] of s.toUpperCase().matchAll(/([A-Z])\s*(-?\d*\.?\d+)/g)) w[k] = Number(v);
  return w;
}

function line(raw) {
  const l = raw.trim();
  if (!l) return;
  const up = l.toUpperCase();
  if (up === '$X') { if (m.state === 'Alarm') m.state = 'Idle'; out('[MSG:INFO: Caution: Unlocked]'); out('ok'); return; }
  if (up === '$H') {
    m.state = 'Home'; out('ok');
    setTimeout(() => { m.pos = [0, 0, 0]; m.queue = []; m.state = 'Idle'; out('[MSG:INFO: Homed]'); }, 300);
    return;
  }
  if (m.state === 'Alarm') { out('error:9'); return; }
  if (up.startsWith('$J=')) {
    if (m.state !== 'Idle' && m.state !== 'Jog') { out('error:8'); return; }
    const w = words(up.slice(3).replace(/G9[01]|G2[01]/g, ''));
    const abs = /G90/.test(up);
    const last = m.queue.length ? m.queue[m.queue.length - 1].target : m.pos;
    const target = last.slice();
    for (const a of 'XYZ') if (a in w) target[AX[a]] = abs ? w[a] + m.wco[AX[a]] : target[AX[a]] + w[a];
    if (!w.F) { out('error:22'); return; }
    m.queue.push({ target, feed: w.F });
    m.state = 'Jog';
    out('ok');
    return;
  }
  if (/^G10\s*L20/.test(up)) {
    const w = words(up.replace(/G10|L20|P\d+/g, ''));
    for (const a of 'XYZ') if (a in w) m.wco[AX[a]] = round(m.pos[AX[a]] - w[a]);
    out('ok');
    return;
  }
  out('ok');
}

function input(text) {
  let buf = '';
  for (const ch of text) {
    if (realtime(ch)) continue;
    if (ch === '\n' || ch === '\r') { line(buf); buf = ''; } else buf += ch;
  }
  if (buf) line(buf);
}

setInterval(() => {
  if (m.hold || !m.queue.length) return;
  const mv = m.queue[0];
  m.feed = mv.feed;
  let step = (mv.feed / 60) * 0.05;
  const d = mv.target.map((t, i) => t - m.pos[i]);
  const len = Math.hypot(...d);
  if (len <= step) {
    m.pos = mv.target.map(round);
    m.queue.shift();
    if (!m.queue.length) { m.state = 'Idle'; m.feed = 0; }
  } else {
    m.pos = m.pos.map((p, i) => round(p + (d[i] / len) * step));
  }
}, 50);

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (url.pathname === '/fake/state') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ state: m.state, mpos: m.pos, queue: m.queue.length }));
    return;
  }
  if (url.pathname === '/command') {
    const plain = url.searchParams.get('plain');
    const cmd = url.searchParams.get('commandText') ?? url.searchParams.get('cmd');
    if (plain && /ESP800/i.test(plain)) {
      res.end(`FW version: FluidNC v3.7.8 (fake) # FW target:grbl-embedded  # FW HW:Direct SD  # primary sd:/sd # secondary sd:none  # authentication:no # webcommunication: Sync: ${PORT} # hostname:${NAME} # axis:3`);
      return;
    }
    if (cmd != null) { input(cmd.length === 1 ? cmd : cmd + '\n'); res.end(''); return; }
    if (plain != null) { input(plain + '\n'); res.end('ok'); return; }
  }
  res.statusCode = 404;
  res.end('yok');
});

const wss = new WebSocketServer({ server });
let nextId = 0;
wss.on('connection', (ws) => {
  clients.add(ws);
  ws.send(`CURRENT_ID:${nextId++}`);
  ws.on('message', (data) => { if (WS_INPUT) input(data.toString('utf8')); });
  ws.on('close', () => clients.delete(ws));
});

server.listen(PORT, IP, () => console.log(`sahte FluidNC "${NAME}" hazır: http://${IP}:${PORT} (ws giriş: ${WS_INPUT ? 'evet' : 'hayır'})`));
