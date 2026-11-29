// Telefonda kalıcı kayıt: makineler, makine başına makrolar, ayarlar.
const PREFIX = 'elterm.';
const DEFAULT_SETTINGS = { scanSubnet: '', scanPort: 80, sound: true, vibration: true };
// Yeni makineye eklenen hazır makrolar. Torç/iş mili AÇAN makro bilerek yok.
// Hepsi telefonda düzenlenebilir ya da silinebilir.
const DEFAULT_MACRO_LIST = [
  ['XY sıfıra git', 'G90 G0 X0 Y0'],
  ['Z sıfıra git', 'G90 G0 Z0'],
  ['Z 10 mm yukarı', 'G91 G0 Z10\nG90'],
  // Prob: en fazla 20 mm iner, değince iş Z sıfırını ayarlar ve 5 mm kalkar
  ['Z prob (sıfırla)', 'G38.2 Z-20 F50\nG10 L20 P1 Z0\nG91 G0 Z5\nG90'],
  ['Torç / iş mili kapat', 'M5'],
];

export function defaultMacros() {
  return DEFAULT_MACRO_LIST.map(([name, gcode]) => ({ id: newId(), name, gcode }));
}

export function newId() {
  return globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function createStore(storage = globalThis.localStorage) {
  const read = (key, fallback) => {
    try {
      const v = storage.getItem(PREFIX + key);
      return v == null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  };
  const write = (key, value) => {
    try { storage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* depolama dolu/kapalı */ }
  };

  const listMachines = () => {
    const list = read('machines', []);
    return Array.isArray(list) ? list : [];
  };

  return {
    listMachines,
    saveMachine(m) {
      const list = listMachines();
      const full = { port: 80, wsPort: null, jogFeedXY: 3000, jogFeedZ: 600, jogPercent: 100, ...m, id: m.id ?? newId() };
      const i = list.findIndex((x) => x.id === full.id);
      if (i >= 0) list[i] = full;
      else {
        list.push(full);
        write('macros.' + full.id, defaultMacros());
      }
      write('machines', list);
      return full;
    },
    removeMachine(id) {
      write('machines', listMachines().filter((x) => x.id !== id));
      try { storage.removeItem(PREFIX + 'macros.' + id); } catch { /* yok say */ }
    },
    getMacros(machineId) {
      const list = read('macros.' + machineId, []);
      return Array.isArray(list) ? list : [];
    },
    // Var olan makineye eksik hazır makroları (ada göre) ekler; eklenen sayısını döner.
    addDefaultMacros(machineId) {
      const list = this.getMacros(machineId);
      const names = new Set(list.map((m) => m.name));
      const missing = defaultMacros().filter((m) => !names.has(m.name));
      if (missing.length) this.saveMacros(machineId, [...list, ...missing]);
      return missing.length;
    },
    saveMacros(machineId, macros) {
      write('macros.' + machineId, macros);
    },
    getSettings() {
      return { ...DEFAULT_SETTINGS, ...read('settings', {}) };
    },
    saveSettings(s) {
      write('settings', { ...DEFAULT_SETTINGS, ...s });
    },
  };
}

// Taramada bulunan kartları kayıtlı makinelerle eşleştirir.
// Aynı hostname birden fazla kartta/kayıtta varsa ve IP de tutmuyorsa tahmin etmez: 'ambiguous'.
export function matchFound(machines, found) {
  const matches = {};
  const ambiguous = [];
  const used = new Set();
  const count = (arr, h) => arr.filter((x) => x.hostname === h).length;

  for (const f of found) {
    // Adı başka bir kayıtlı makineyle ortaksa IP'ye de güvenilmez (DHCP iki kartın adresini değiştirebilir)
    if (f.hostname && count(machines, f.hostname) > 1) continue;
    const byIp = machines.filter((m) => m.lastIp === f.ip && (!m.hostname || !f.hostname || m.hostname === f.hostname));
    if (byIp.length === 1 && !used.has(byIp[0].id)) {
      matches[f.ip] = byIp[0].id;
      used.add(byIp[0].id);
    }
  }
  for (const f of found) {
    if (matches[f.ip] || !f.hostname) continue;
    const stored = machines.filter((m) => m.hostname === f.hostname && !used.has(m.id));
    if (stored.length === 0) continue;
    if (stored.length === 1 && count(found, f.hostname) === 1 && count(machines, f.hostname) === 1) {
      matches[f.ip] = stored[0].id;
      used.add(stored[0].id);
    } else {
      ambiguous.push(f.ip);
    }
  }
  return { matches, ambiguous };
}
