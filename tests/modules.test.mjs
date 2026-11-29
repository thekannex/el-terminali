import { test } from 'node:test';
import assert from 'node:assert/strict';

// Arayüz modülleri birim testlerinde kullanılmıyor; en azından sözdizimi ve
// içe aktarmaları doğru mu diye hepsini yükle (app.js DOM'a dokunduğu için hariç).
for (const m of ['ui/dom.js', 'ui/machines.js', 'ui/jog.js', 'ui/macros.js', 'ui/mdi.js', 'ui/settings.js', 'ui/common.js', 'feedback.js', 'session.js', 'update.js', 'native.js']) {
  test(`module loads: ${m}`, async () => {
    const mod = await import(`../www/js/${m}`);
    assert.ok(Object.keys(mod).length > 0);
  });
}
