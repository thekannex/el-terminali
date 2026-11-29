// Ekran 3: makine başına makrolar.
import { h, toast, askForm, askConfirm, askChoice, pressable } from './dom.js';
import { parseMacroLines, needsConfirm } from '../macros/macros.js';
import { newId, defaultMacros } from '../store.js';
import { stateLabel, sessionTopBar } from './common.js';

export function renderMacros(root, app) {
  const s = app.session;
  const store = app.store;
  const mid = s.machine.id;
  let runningId = null;

  const grid = h('div', { class: 'macro-grid' });
  const top = sessionTopBar(app, 'Makrolar');
  const addDefaultsBtn = h('button', {
    class: 'btn wide',
    onclick: async () => {
      const missing = missingDefaults();
      if (!missing.length) return;
      const ok = await askConfirm('Hazır makrolar', `Şunlar eklenecek:\n${missing.map((m) => '• ' + m.name).join('\n')}\n\nVar olan makrolarınız değişmez.`, 'Ekle');
      if (!ok) return;
      const n = store.addDefaultMacros(mid);
      toast(`${n} makro eklendi`, 'ok');
      draw();
    },
  }, 'Hazır makroları ekle');

  root.append(
    ...top.el,
    h('main', { class: 'scroll' },
      grid,
      h('p', { class: 'muted small center' }, 'Dokun: çalıştır · Basılı tut: düzenle, kopyala, sil'),
      addDefaultsBtn),
  );

  const macros = () => store.getMacros(mid);
  const missingDefaults = () => {
    const names = new Set(macros().map((m) => m.name));
    return defaultMacros().filter((m) => !names.has(m.name));
  };

  let lastSig = '';
  function draw() {
    top.update();
    const locked = !s.allowed.macro;
    addDefaultsBtn.hidden = missingDefaults().length === 0;
    // Izgarayı yalnızca içerik değişince yeniden kur: aksi halde basılı tutma (uzun basış) yarıda kalır
    const sig = JSON.stringify([macros(), runningId, locked]);
    if (sig === lastSig) return;
    lastSig = sig;
    grid.replaceChildren(
      ...macros().map((mc) => {
        const btn = h('button', { class: 'macro' + (needsConfirm(mc.gcode) ? ' torch' : '') + (locked ? ' locked' : '') + (runningId === mc.id ? ' running' : '') },
          runningId === mc.id ? 'Çalışıyor…' : mc.name);
        return pressable(btn, { onTap: () => run(mc), onLong: () => manage(mc) });
      }),
      h('button', { class: 'macro add', 'aria-label': 'Makro ekle', onclick: () => edit(null) }, '+'),
    );
  }

  async function run(mc) {
    if (s.macroRunner.running) { app.fb.error(); toast('Başka bir makro çalışıyor'); return; }
    if (!s.allowed.macro) { app.fb.error(); toast(s.live ? `Makine şu an ${stateLabel(s).toLowerCase()}; makro çalışmaz` : 'Makineye bağlı değil', 'err'); return; }
    app.fb.press();
    const lines = parseMacroLines(mc.gcode);
    if (!lines.length) { toast('Makro boş'); return; }
    if (needsConfirm(mc.gcode) && !(await askConfirm('Dikkat: torç / iş mili', `"${mc.name}" M3/M4 içeriyor ve torcu ya da iş milini açar. Çalıştırılsın mı?`, 'Çalıştır', true))) return;
    if (!s.allowed.macro) { toast('Makine durumu değişti; makro çalıştırılmadı', 'err'); return; }
    runningId = mc.id;
    draw();
    const r = await s.macroRunner.run(lines);
    runningId = null;
    draw();
    if (r.ok) toast(`"${mc.name}" tamamlandı`, 'ok');
    else toast(r.line ? `${r.error}: ${r.line}` : r.error, 'err');
  }

  async function edit(mc) {
    const v = await askForm({
      title: mc ? 'Makroyu düzenle' : 'Yeni makro',
      fields: [
        { name: 'name', label: 'Ad', value: mc?.name ?? '', placeholder: 'Z prob', required: true },
        { name: 'gcode', label: 'G-code (her satıra bir komut)', type: 'textarea', value: mc?.gcode ?? '', placeholder: 'G38.2 Z-20 F50\nG92 Z0\nG0 Z5', required: true },
      ],
    });
    if (!v) return;
    const list = macros();
    if (mc) {
      const i = list.findIndex((x) => x.id === mc.id);
      if (i >= 0) list[i] = { ...mc, name: v.name, gcode: v.gcode };
    } else list.push({ id: newId(), name: v.name, gcode: v.gcode });
    store.saveMacros(mid, list);
    draw();
  }

  async function manage(mc) {
    const others = store.listMachines().filter((x) => x.id !== mid);
    const c = await askChoice(mc.name, [
      { label: 'Düzenle', value: 'edit' },
      { label: 'Öne al', value: 'up' },
      ...(others.length ? [{ label: 'Başka makineye kopyala', value: 'copy' }] : []),
      { label: 'Sil', value: 'delete', danger: true },
    ]);
    const list = macros();
    const i = list.findIndex((x) => x.id === mc.id);
    if (c === 'edit') return edit(mc);
    if (c === 'up' && i > 0) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; store.saveMacros(mid, list); }
    if (c === 'delete' && await askConfirm('Makro silinsin mi?', `"${mc.name}" silinecek.`, 'Sil', true)) {
      store.saveMacros(mid, list.filter((x) => x.id !== mc.id));
    }
    if (c === 'copy') {
      const target = await askChoice('Hangi makineye?', others.map((o) => ({ label: o.name, value: o.id })));
      if (target) {
        store.saveMacros(target, [...store.getMacros(target), { ...mc, id: newId() }]);
        toast('Kopyalandı', 'ok');
      }
    }
    draw();
  }

  s.addEventListener('change', draw);
  draw();
  return () => s.removeEventListener('change', draw);
}
