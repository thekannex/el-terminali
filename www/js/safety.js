// Hangi durumda hangi tuş çalışır. DUR her zaman çalışır, bu tabloda yoktur.
const NONE = { jog: false, macro: false, home: false, unlock: false, zero: false, resume: false, pause: false };

export function allowedActions(state, connected) {
  if (!connected) return { ...NONE };
  switch (state) {
    case 'Idle': return { ...NONE, jog: true, macro: true, home: true, unlock: true, zero: true };
    case 'Jog': return { ...NONE, jog: true, pause: true };
    case 'Run': return { ...NONE, pause: true };
    case 'Alarm': return { ...NONE, home: true, unlock: true };
    case 'Hold': return { ...NONE, resume: true };
    default: return { ...NONE }; // Run, Hold, Home, Door, Check, bilinmiyor
  }
}

// DUR'da gönderilecek gerçek zamanlı baytlar. '!' (ilerlemeyi durdur) yalnızca bir
// program çalışırken gönderilir: Idle'da '!' makineyi Hold'a sokar ve kilitler.
// 0x85 (jog iptali) her durumda zararsızdır.
export function stopCommands(state) {
  return state === 'Run' ? [0x21, 0x85] : [0x85];
}

// Uygulama arka plana düşünce, ekran kapanınca ya da odak kaybolunca jog'u durdurur.
export function attachSafetyStops(doc, win, stopFn) {
  const onVis = () => { if (doc.visibilityState === 'hidden') stopFn(); };
  const onStop = () => stopFn();
  doc.addEventListener('visibilitychange', onVis);
  win.addEventListener('pagehide', onStop);
  win.addEventListener('blur', onStop);
  return () => {
    doc.removeEventListener('visibilitychange', onVis);
    win.removeEventListener('pagehide', onStop);
    win.removeEventListener('blur', onStop);
  };
}
