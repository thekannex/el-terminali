// Makro metnini satırlara ayırır: ';' sonrası ve '( ... )' yorumları atılır.
function stripComments(line) {
  return line.replace(/\([^)]*\)/g, '').replace(/;.*$/, '');
}

export function parseMacroLines(text) {
  return String(text ?? '')
    .split(/\r?\n/)
    .map((l) => stripComments(l).trim())
    .filter(Boolean);
}

// Torç / iş mili açan komut (M3, M03, M4, S1000M3...) varsa çalıştırmadan önce onay istenir.
export function needsConfirm(text) {
  // G-code'da sözcük içinde boşluk serbesttir ('M 3'), önce boşluklar atılır
  return parseMacroLines(text).some((l) => /(^|[^A-Z])M0*[34](?!\d)/.test(l.toUpperCase().replace(/\s+/g, '')));
}

// Satırları sırayla gönderir; her satırdan sonra 'ok' bekler.
export class MacroRunner {
  constructor({ sendLine }) {
    this.sendLine = sendLine;
    this.running = false;
    this._waiter = null;
  }

  async run(lines) {
    if (this.running) return { ok: false, error: 'Başka bir makro çalışıyor' };
    this.running = true;
    try {
      for (const line of lines) {
        const reply = new Promise((resolve) => { this._waiter = resolve; });
        this.sendLine(line);
        const r = await reply;
        if (r.type === 'cancel') return { ok: false, error: 'İptal edildi' };
        if (r.type === 'error') return { ok: false, error: 'Hata ' + r.code, line };
        if (r.type === 'alarm') return { ok: false, error: 'Alarm ' + r.code, line };
      }
      return { ok: true };
    } finally {
      this._waiter = null;
      this.running = false;
    }
  }

  onLine(c) {
    if (!this._waiter) return;
    if (c.type === 'ok' || c.type === 'error' || c.type === 'alarm') {
      const w = this._waiter;
      this._waiter = null;
      w(c);
    }
  }

  cancel() {
    if (!this._waiter) return;
    const w = this._waiter;
    this._waiter = null;
    w({ type: 'cancel' });
  }
}
