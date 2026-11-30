// Ekran 1: ağdaki makineler.
import { h, toast, askForm, askConfirm, askChoice, pressable } from './dom.js';
import { hostsInSubnet } from '../net/subnet.js';
import { scanNetwork } from '../net/scan.js';
import { httpGet } from '../net/http.js';
import { parseEsp800 } from '../fluidnc/parse.js';
import { matchFound } from '../store.js';
import { getScanSubnets, installUpdate } from '../native.js';
import { ICON } from './common.js';

export function renderMachines(root, app) {
  const { store } = app;
  let found = [];
  let scanning = false;
  let info = '';
  let alive = true;

  const list = h('div', { class: 'list' });
  const updateBar = h('div', { class: 'update-bar', hidden: true });
  const versionEl = h('p', { class: 'muted small center version', role: 'button', 'aria-label': 'Güncellemeyi denetle', onclick: manualCheck });
  const infoEl = h('div', { class: 'scan-text' });
  const scanFill = h('i');
  const scanCard = h('div', { class: 'card scan-card' }, infoEl, h('div', { class: 'feedbar' }, h('div', { class: 'b' }, scanFill)));
  let probed = 0, total = 254;
  const refreshBtn = h('button', { class: 'icon-btn', 'aria-label': 'Yeniden tara', onclick: () => { app.fb.press(); scan(); } }, ICON.refresh());

  root.append(
    h('header', { class: 'bar two' },
      h('div', { class: 'plate' }, h('span', {}, 'MAKİNELER')),
      h('div', { class: 'bar-actions' },
        refreshBtn,
        h('button', { class: 'icon-btn', 'aria-label': 'Ayarlar', onclick: () => { app.fb.press(); openSettings(); } }, ICON.gear()))),
    updateBar,
    h('main', { class: 'scroll' },
      scanCard,
      list,
      h('button', { class: 'btn wide big', onclick: () => { app.fb.press(); addByAddress(); } }, '+ ADRESLE EKLE'),
      versionEl),
  );

  function draw() {
    infoEl.textContent = info;
    scanFill.style.width = (scanning ? Math.round((probed / total) * 100) : (found.length || info ? 100 : 0)) + '%';
    refreshBtn.disabled = scanning;
    refreshBtn.classList.toggle('spin', scanning);
    const machines = store.listMachines();
    const { matches, ambiguous } = matchFound(machines, found);
    const onlineIds = new Set(Object.values(matches));
    list.replaceChildren();

    for (let m of machines) {
      const ip = Object.keys(matches).find((k) => matches[k] === m.id);
      const online = onlineIds.has(m.id);
      const row = h('button', { class: 'row' + (online ? ' online' : '') },
        h('div', {},
          h('div', { class: 'row-title' }, m.name.toUpperCase()),
          h('div', { class: 'row-ip' }, `${ip ?? m.lastIp}${(m.port && m.port !== 80) ? ':' + m.port : ''}`)),
        h('span', { class: 'pill ' + (online ? 'ok' : 'off') }, h('i'), online ? 'ÇEVRİMİÇİ' : (scanning ? 'ARANIYOR' : 'BULUNAMADI')));
      pressable(row, {
        onTap: async () => {
          if (ip && ip !== m.lastIp) m = store.saveMachine({ ...m, lastIp: ip });
          const shared = m.hostname && machines.filter((x) => x.hostname === m.hostname).length > 1;
          if (shared && !(await askConfirm('Doğru makine mi?',
            `"${m.hostname}" adını taşıyan birden fazla makine var. ${m.name} için son bilinen adres ${m.lastIp}; adresler değişmişse başka makineye bağlanabilirsiniz. Önce küçük bir adımla kontrol edin.`, 'Bağlan'))) return;
          app.openMachine(m);
        },
        onLong: () => editMachine(m),
      });
      list.append(row);
    }

    const matchedIps = new Set(Object.keys(matches));
    for (const f of found) {
      if (matchedIps.has(f.ip)) continue;
      const amb = ambiguous.includes(f.ip);
      const row = h('button', { class: 'row new', onclick: () => (amb ? resolveAmbiguous(f) : addFound(f)) },
        h('div', {},
          h('div', { class: 'row-title' }, f.hostname || 'FluidNC'),
          h('div', { class: 'row-ip' }, `${f.ip}`, h('span', { class: 'muted small' }, ` · ${f.version ?? ''}`))),
        h('span', { class: 'pill warn' }, h('i'), amb ? 'HANGİSİ?' : 'YENİ'));
      list.append(row);
    }

    if (!list.children.length && !scanning) {
      list.append(h('p', { class: 'empty' }, 'Henüz makine yok. Telefon makineyle aynı Wi‑Fi ağında olmalı. ↻ ile tekrar tarayın ya da adresle ekleyin.'));
    }
  }

  async function scan() {
    if (scanning) return;
    const settings = store.getSettings();
    // Elle girilmiş ağ yoksa telefonun bütün ağları: bağlı Wi-Fi ve telefonun kendi hotspot'u
    const subnets = settings.scanSubnet ? [settings.scanSubnet] : await getScanSubnets();
    if (!subnets.length) {
      info = "Telefon bir Wi‑Fi ağına bağlı değil ve hotspot da kapalı. Wi‑Fi'a bağlanın ya da hotspot'u açın.";
      draw();
      return;
    }
    let hosts;
    try { hosts = subnets.flatMap((s) => hostsInSubnet(s)); } catch (e) { info = e.message; draw(); return; }
    const prefix = subnets.map((s) => s.split('.').slice(0, 3).join('.') + '.x').join(' ve ');
    scanning = true;
    found = [];
    probed = 0;
    total = hosts.length;
    info = `${prefix} taranıyor…`;
    draw();
    await scanNetwork(hosts, {
      port: Number(settings.scanPort) || 80,
      probe: async (url, t) => {
        const r = await httpGet(url, t);
        probed++;
        if (alive && probed % 16 === 0) draw();
        return r;
      },
      onFound: (f) => {
        if (!alive) return;
        found.push(f);
        info = `${prefix} taranıyor… ${found.length} bulundu`;
        draw();
      },
    });
    if (!alive) return;
    scanning = false;
    info = found.length ? `${prefix} ağında ${found.length} FluidNC bulundu` : `${prefix} ağında FluidNC bulunamadı`;
    draw();
  }

  async function addFound(f, defaults = {}) {
    const v = await askForm({
      title: 'Makineye ad verin',
      fields: [{ name: 'name', label: 'Ad', value: defaults.name ?? f.hostname ?? 'FluidNC', required: true }],
    });
    if (!v) return;
    const m = store.saveMachine({ name: v.name, hostname: f.hostname, lastIp: f.ip, port: f.port, wsPort: f.wsPort });
    draw();
    app.openMachine(m);
  }

  async function resolveAmbiguous(f) {
    const same = store.listMachines().filter((m) => m.hostname === f.hostname);
    const choice = await askChoice('Bu hangi makine?',
      [...same.map((m) => ({ label: `${m.name} (son adres ${m.lastIp})`, value: m.id })), { label: 'Yeni makine olarak ekle', value: '__new' }],
      `${f.ip} adresindeki kart "${f.hostname}" adını bildiriyor. Bu ad birden fazla makinede var.`);
    if (!choice) return;
    if (choice === '__new') return addFound(f);
    const m = same.find((x) => x.id === choice);
    const saved = store.saveMachine({ ...m, lastIp: f.ip, port: f.port, wsPort: f.wsPort });
    draw();
    app.openMachine(saved);
  }

  async function addByAddress() {
    const v = await askForm({
      title: 'Adresle ekle',
      fields: [
        { name: 'ip', label: 'IP adresi', placeholder: '192.168.1.50', inputmode: 'decimal', required: true },
        { name: 'port', label: 'Port', value: '80', inputmode: 'numeric' },
      ],
      okText: 'Bağlan',
    });
    if (!v) return;
    const port = Number(v.port) || 80;
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(v.ip)) { toast('Geçersiz IP adresi', 'err'); return; }
    toast('Kontrol ediliyor…');
    const esp = parseEsp800(await httpGet(`http://${v.ip}:${port}/command?plain=%5BESP800%5D`, 2000));
    if (!esp.isFluidNC) {
      const ok = await askConfirm('Cevap yok', `${v.ip} adresinden FluidNC cevabı gelmedi. Yine de eklensin mi?`, 'Ekle');
      if (!ok) return;
    }
    addFound({ ip: v.ip, port, hostname: esp.hostname, version: esp.version, wsPort: esp.wsPort });
  }

  async function editMachine(m) {
    const c = await askChoice(m.name, [
      { label: 'Adını değiştir', value: 'rename' },
      { label: 'Sil', value: 'delete', danger: true },
    ]);
    if (c === 'rename') {
      const v = await askForm({ title: 'Ad', fields: [{ name: 'name', label: 'Ad', value: m.name, required: true }] });
      if (v) store.saveMachine({ ...m, name: v.name });
    } else if (c === 'delete') {
      if (await askConfirm('Makine silinsin mi?', `${m.name} ve makroları bu telefondan silinecek.`, 'Sil', true)) store.removeMachine(m.id);
    }
    draw();
  }

  function drawUpdate() {
    versionEl.textContent = app.version ? `El Terminali v${app.version} · denetlemek için dokun` : '';
    const u = app.update;
    updateBar.hidden = !u;
    if (!u) return;
    updateBar.replaceChildren(
      h('span', {}, `Yeni sürüm v${u.version} hazır`),
      h('button', { class: 'btn primary', onclick: () => doUpdate(u) }, 'Güncelle'));
  }

  async function doUpdate(u) {
    const notes = u.notes ? `\n\n${u.notes.slice(0, 600)}` : '';
    if (!(await askConfirm(`v${u.version} yüklensin mi?`, `İndirilecek ve Android'in kurulum ekranı açılacak; orada "Güncelle"ye basın. Makineleriniz ve makrolarınız korunur.${notes}`, 'İndir ve kur'))) return;
    toast('İndiriliyor…');
    try {
      await installUpdate(u.apkUrl);
    } catch (e) {
      if (e?.code === 'PERMISSION') toast('Açılan ayarda "Bu kaynaktan izin ver"i açın, sonra tekrar "Güncelle"ye dokunun', 'err');
      else toast(e?.message || 'Güncelleme indirilemedi', 'err');
    }
  }

  async function openSettings() {
    const s = store.getSettings();
    const v = await askForm({
      title: 'Tarama ayarları',
      fields: [
        { name: 'scanSubnet', label: 'Taranacak ağ (boş = otomatik)', value: s.scanSubnet, placeholder: '192.168.1', inputmode: 'decimal' },
        { name: 'scanPort', label: 'Port', value: String(s.scanPort), inputmode: 'numeric' },
      ],
    });
    if (!v) return;
    if (v.scanSubnet) {
      try { hostsInSubnet(v.scanSubnet); } catch (e) { toast(e.message, 'err'); return; }
    }
    store.saveSettings({ ...store.getSettings(), scanSubnet: v.scanSubnet, scanPort: Number(v.scanPort) || 80 });
    scan();
  }

  draw();
  scan();
  async function manualCheck() {
    if (!app.version) { toast('Güncelleme yalnızca Android uygulamasında denetlenir'); return; }
    app.fb.press();
    toast('Güncelleme denetleniyor…');
    const r = await app.recheckUpdates(true);
    if (!alive) return;
    if (!r.ok) toast('Denetlenemedi: telefonun internet bağlantısı var mı?', 'err');
    else if (r.available) toast(`Yeni sürüm v${r.latest.version} var`, 'ok');
    else toast(`Güncel (v${app.version})`, 'ok');
  }

  const onUpdate = () => { if (alive) drawUpdate(); };
  window.addEventListener('el-update', onUpdate);
  drawUpdate();
  app.checkUpdates().then(onUpdate);
  return () => { alive = false; window.removeEventListener('el-update', onUpdate); };
}
