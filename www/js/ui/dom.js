// Küçük DOM yardımcıları ve diyaloglar (<dialog> öğesiyle).

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

let toastTimer = null;
export function toast(msg, kind = '') {
  let el = document.getElementById('toast');
  if (!el) {
    el = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.append(el);
  }
  el.textContent = msg;
  el.className = 'show ' + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, 3000);
}

// Diyaloglar bilerek modal DEĞİL: showModal() sayfanın geri kalanını (DUR tuşu dahil)
// tıklanamaz yapar. Kendi arka perdemiz var; DUR tuşu perdenin üstünde kalır.
export function closeDialogs() {
  document.querySelectorAll('dialog.dlg').forEach((d) => d.close());
}

function openDialog(build) {
  return new Promise((resolve) => {
    const backdrop = h('div', { class: 'dlg-backdrop' });
    const dlg = h('dialog', { class: 'dlg' });
    let result = null;
    const close = (v) => { result = v; dlg.close(); };
    backdrop.addEventListener('click', () => close(null));
    dlg.append(...build(close));
    dlg.addEventListener('close', () => { dlg.remove(); backdrop.remove(); resolve(result); });
    document.body.append(backdrop, dlg);
    dlg.show();
    dlg.querySelector('input, textarea')?.focus();
  });
}

// fields: [{ name, label, value, type, placeholder, inputmode }]
export function askForm({ title, fields, okText = 'Kaydet', extra }) {
  return openDialog((close) => {
    const inputs = {};
    const err = h('p', { class: 'dlg-err' });
    const form = h('form', {
      method: 'dialog',
      onsubmit: (e) => {
        e.preventDefault();
        const values = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value.trim()]));
        const bad = fields.find((f) => f.required && !values[f.name]);
        if (bad) { err.textContent = `${bad.label} boş bırakılamaz`; return; }
        close(values);
      },
    },
    h('h2', {}, title),
    ...fields.map((f) => {
      const el = f.type === 'textarea'
        ? h('textarea', { name: f.name, rows: 8, placeholder: f.placeholder, spellcheck: 'false', autocapitalize: 'characters' })
        : h('input', { name: f.name, type: f.type || 'text', placeholder: f.placeholder, inputmode: f.inputmode, autocomplete: 'off' });
      el.value = f.value ?? '';
      el.addEventListener('input', () => { err.textContent = ''; });
      inputs[f.name] = el;
      return h('label', {}, h('span', {}, f.label), el);
    }),
    err,
    h('div', { class: 'dlg-actions' },
      extra ?? null,
      h('button', { type: 'button', class: 'btn', onclick: () => close(null) }, 'Vazgeç'),
      h('button', { type: 'submit', class: 'btn primary' }, okText)));
    return [form];
  });
}

export function askConfirm(title, text, okText = 'Evet', danger = false) {
  return openDialog((close) => [
    h('h2', {}, title),
    h('p', {}, text),
    h('div', { class: 'dlg-actions' },
      h('button', { class: 'btn', onclick: () => close(false) }, 'Vazgeç'),
      h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => close(true) }, okText)),
  ]).then((v) => v === true);
}

// options: [{ label, value, danger }]
export function askChoice(title, options, text) {
  return openDialog((close) => [
    h('h2', {}, title),
    text ? h('p', {}, text) : null,
    h('div', { class: 'dlg-list' },
      options.map((o) => h('button', { class: 'btn wide' + (o.danger ? ' danger' : ''), onclick: () => close(o.value) }, o.label))),
    h('div', { class: 'dlg-actions' }, h('button', { class: 'btn', onclick: () => close(null) }, 'Vazgeç')),
  ].filter(Boolean));
}

// Uzun basma: kısa dokunuşta onTap, uzun basışta onLong.
export function pressable(el, { onTap, onLong, longMs = 600 }) {
  let timer = null;
  let long = false;
  el.addEventListener('pointerdown', () => {
    long = false;
    timer = setTimeout(() => { long = true; onLong?.(); }, longMs);
  });
  const cancel = () => clearTimeout(timer);
  el.addEventListener('pointerup', () => { cancel(); if (!long) onTap?.(); });
  el.addEventListener('pointerleave', cancel);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  return el;
}
