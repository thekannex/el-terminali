// Uygulama girişi: ekranlar arası geçiş, oturum, DUR tuşu, güvenlik durdurmaları.
import { h, toast, closeDialogs } from './ui/dom.js';
import { createStore } from './store.js';
import { Session } from './session.js';
import { attachSafetyStops } from './safety.js';
import { setKeepAwake, getAppVersion, vibrate } from './native.js';
import { Feedback, webAudioTones } from './feedback.js';
import { ICON } from './ui/common.js';
import { renderMdi } from './ui/mdi.js';
import { renderSettings } from './ui/settings.js';
import { UpdateChecker } from './update.js';
import { httpGet } from './net/http.js';
import { renderMachines } from './ui/machines.js';
import { renderJog } from './ui/jog.js';
import { renderMacros } from './ui/macros.js';

const SCREENS = { machines: renderMachines, jog: renderJog, mdi: renderMdi, macros: renderMacros, settings: renderSettings };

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

  // Güncelleme: uygulama her açıldığında bir kez GitHub'a bakar
  updater: null,
  get version() { return app.updater.version; },
  get update() { return app.updater.update; },
  checkUpdates() { return app.updater.check(); },
  // Sonuç geldiğinde açık sayfa şeridi güncellesin diye 'el-update' olayı yayılır
  recheckUpdates(force = false) {
    const p = force ? app.updater.force() : app.updater.recheck();
    p.then(() => window.dispatchEvent(new Event('el-update')));
    return p;
  },

  openMachine(machine) {
    app.session?.close();
    app.session = new Session(machine);
    app.session.addEventListener('message', (e) => {
      const d = e.detail;
      if (d.type === 'alarm') toast(`ALARM:${d.code}`, 'err');
    });
    const sess = app.session;
    sess.addEventListener('log', () => {
      const k = sess.log.at(-1)?.kind;
      if (k === 'error' || k === 'alarm') app.fb.error();
    });
    app.session.open();
    app.go('jog');
  },
};

// Tuş geri bildirimi (titreşim + ses); Ayarlar'dan kapatılabilir
app.fb = new Feedback({ vibrate, playTones: webAudioTones, getSettings: () => app.store.getSettings() });

// DUR: basıldığı an durdurur; 1.5 s basılı tutulursa yumuşak sıfırlama da gönderir.
app.bindStop = (el) => {
  let timer = null;
  el.addEventListener('pointerdown', () => {
    app.session?.stopAll();
    app.fb.stop();
    el.classList.add('pressed');
    timer = setTimeout(() => {
      app.session?.softReset();
      app.fb.error();
      toast('Yumuşak sıfırlama gönderildi', 'err');
    }, 1500);
  });
  const end = () => { clearTimeout(timer); el.classList.remove('pressed'); };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointerleave', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
};

app.updater = new UpdateChecker({ getVersion: () => getAppVersion(), fetchText: (url) => httpGet(url, 8000), store: app.store });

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
  stopEl.hidden = !inSession || name === 'jog'; // jog sayfasının kendi büyük acil stopu var
  tabsEl.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.go === name));
  setKeepAwake(inSession);
}

const TABS = [['jog', 'Jog', ICON.move], ['mdi', 'MDI', ICON.term], ['macros', 'Makrolar', ICON.layers], ['settings', 'Ayarlar', ICON.gear]];
tabsEl.append(...TABS.map(([go, label, icon]) => h('button', { dataset: { go }, onclick: () => { app.fb.press(); app.go(go, true); } }, icon(), label)));

app.bindStop(stopEl);

attachSafetyStops(document, window, () => app.session?.safetyStop());

window.addEventListener('popstate', render);
// Android uygulamayı kapatmadan arka plana alır; ön plana dönünce de güncellemeye bak
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') app.recheckUpdates(); });
if (currentScreen() === 'machines' && location.hash && location.hash !== '#/machines') history.replaceState(null, '', '#/machines');
window.__app = app; // tarayıcıda hata ayıklama için
render();
