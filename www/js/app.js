// Uygulama girişi: ekranlar arası geçiş, oturum, DUR tuşu, güvenlik durdurmaları.
import { h, toast, closeDialogs } from './ui/dom.js';
import { createStore } from './store.js';
import { Session } from './session.js';
import { attachSafetyStops } from './safety.js';
import { setKeepAwake, getAppVersion } from './native.js';
import { checkForUpdate, shouldCheck, compareVersions } from './update.js';
import { httpGet } from './net/http.js';
import { renderMachines } from './ui/machines.js';
import { renderJog } from './ui/jog.js';
import { renderMacros } from './ui/macros.js';

const SCREENS = { machines: renderMachines, jog: renderJog, macros: renderMacros };

const app = {
  store: createStore(),
  session: null,
  ui: {},
  cleanup: null,

  // Geçmiş hep en fazla iki kayıt derinliğinde: [makine listesi] → [jog/makrolar].
  // Jog ↔ makrolar geçişi kaydı değiştirir, böylece Android geri tuşu hep listeye döner.
  go(name, replace = false) {
    const hash = '#/' + name;
    const inSession = name !== 'machines';
    if (replace || (inSession && history.state?.session)) history.replaceState({ session: inSession }, '', hash);
    else history.pushState({ session: inSession }, '', hash);
    render();
  },

  back() {
    if (history.state?.session) history.back();
    else app.go('machines', true);
  },

  // Güncelleme: sürüm ve GitHub'dan okuma (tarayıcıda denemek için değiştirilebilir)
  getVersion: () => getAppVersion(),
  fetchText: (url) => httpGet(url, 8000),
  version: null,
  update: null, // { version, apkUrl, notes } — kurulu sürümden yeniyse

  // force=false: günde en fazla bir kez. Dönüş: { ok, available, latest? }
  async checkUpdates(force = false) {
    app.version = app.version ?? (await app.getVersion());
    if (!app.version) return { ok: false, available: false };
    const s = app.store.getSettings();
    const known = s.latestRelease && compareVersions(s.latestRelease.version, app.version) > 0 ? s.latestRelease : null;
    if (!force && !shouldCheck(s.lastUpdateCheck ?? null)) {
      app.update = known;
      return { ok: true, available: !!known, latest: known };
    }
    const r = await checkForUpdate({ currentVersion: app.version, fetchText: app.fetchText });
    if (r.ok) app.store.saveSettings({ ...app.store.getSettings(), lastUpdateCheck: Date.now(), latestRelease: r.latest });
    app.update = r.ok ? (r.available ? r.latest : null) : known;
    return r;
  },

  openMachine(machine) {
    app.session?.close();
    app.session = new Session(machine);
    app.session.addEventListener('message', (e) => {
      const d = e.detail;
      if (d.type === 'alarm') toast(`ALARM:${d.code}`, 'err');
    });
    app.session.open();
    app.go('jog');
  },
};

const screenEl = document.getElementById('screen');
const tabsEl = document.getElementById('tabs');
const stopEl = document.getElementById('stop');

function currentScreen() {
  const name = location.hash.replace(/^#\//, '') || 'machines';
  if (!SCREENS[name]) return 'machines';
  if (name !== 'machines' && !app.session) return 'machines';
  return name;
}

function render() {
  const name = currentScreen();
  closeDialogs();
  app.cleanup?.();
  screenEl.replaceChildren();
  if (name === 'machines' && app.session) {
    app.session.close();
    app.session = null;
  }
  app.cleanup = SCREENS[name](screenEl, app);
  const inSession = name !== 'machines';
  tabsEl.hidden = !inSession;
  stopEl.hidden = !inSession;
  tabsEl.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.go === name));
  setKeepAwake(inSession);
}

tabsEl.append(
  h('button', { dataset: { go: 'jog' }, onclick: () => app.go('jog', true) }, 'Jog'),
  h('button', { dataset: { go: 'macros' }, onclick: () => app.go('macros', true) }, 'Makrolar'),
);

// DUR: basıldığı an durdurur; 1.5 s basılı tutulursa yumuşak sıfırlama da gönderir.
let resetTimer = null;
stopEl.addEventListener('pointerdown', () => {
  app.session?.stopAll();
  stopEl.classList.add('pressed');
  resetTimer = setTimeout(() => {
    app.session?.softReset();
    toast('Yumuşak sıfırlama gönderildi', 'err');
  }, 1500);
});
const endStop = () => { clearTimeout(resetTimer); stopEl.classList.remove('pressed'); };
stopEl.addEventListener('pointerup', endStop);
stopEl.addEventListener('pointerleave', endStop);
stopEl.addEventListener('pointercancel', endStop);
stopEl.addEventListener('contextmenu', (e) => e.preventDefault());

attachSafetyStops(document, window, () => app.session?.safetyStop());

window.addEventListener('popstate', render);
if (currentScreen() === 'machines' && location.hash && location.hash !== '#/machines') history.replaceState(null, '', '#/machines');
window.__app = app; // tarayıcıda hata ayıklama için
render();
