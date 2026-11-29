# FluidNC El Terminali (Android) Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Amaç:** Aynı Wi‑Fi'daki FluidNC makinelerini tarayıp listeleyen, güvenli jog
ve makine başına makro sunan, internetsiz çalışan Android uygulaması (APK).

**Mimari:** `www/` altında paketleyicisiz düz ES modülleri. Mantık dosyaları
(ayrıştırma, tarama, bağlantı, jog, makro, kayıt, güvenlik) DOM'suz ve Node
ile test edilebilir. Arayüz dosyaları yalnızca bunları birbirine bağlar.
Capacitor 6 Android kabuğu yerel HTTP (CapacitorHttp eklentisi) ve küçük bir
yerli eklenti (Wi‑Fi IP'si, ekranı açık tutma) sağlar. Makineyle konuşma
FluidNC WebSocket üzerinden yapılır, desteklenmezse HTTP `/command` kullanılır.

**Teknoloji:** Node 24 (`node --test`), Capacitor 6 (`@capacitor/core`,
`@capacitor/cli`, `@capacitor/android`, hepsi 6.x, JDK 17 ile uyumlu; 7.x
JDK 21 ister, KULLANMA), `ws@8` (yalnızca sahte FluidNC için geliştirme
bağımlılığı), Java 17 (Adoptium), Android SDK `%LOCALAPPDATA%\Android\Sdk`.

**Tasarım:** `docs/superpowers/specs/2026-11-29-el-terminali-design.md`

## Genel kısıtlar

- Proje kökü: `D:\robotik\CNC\el-terminali`. Plasma Kontrol'e dokunulmaz.
- Arayüz metinleri, README ve kod içi açıklamalar Türkçe.
- **Commit/push yok:** kullanıcının kuralı gereği commit adımları yok. Git
  deposu kurulsa bile commit yalnızca kullanıcı isteyince yapılır.
- appId `com.thekannex.elterminali`, uygulama adı `El Terminali`, sürüm `1.0.0`.
- Jog varsayılan hızları: XY 3000 mm/dk, Z 600 mm/dk. Adımlar 0.1 / 1 / 10 / 100 mm.
- Sürekli jog: artım = 0.15 s'lik hareket, önde en fazla 2 artım, tik 100 ms,
  durum raporu 500 ms'den eskiyse jog durur. Hedef: ≤ 0.5 s'de durma.
- Gerçek zamanlı baytlar: jog iptali `0x85`, ilerlemeyi durdur `!` (0x21),
  yumuşak sıfırlama `0x18`.
- Durum sorgusu `?` her 200 ms'de bir.
- Tarama: /24, 40 eşzamanlı, 800 ms zaman aşımı,
  `GET http://IP:PORT/command?plain=%5BESP800%5D`, yanıtta `FluidNC` geçmeli.
- Tuşlar en az 48 px. Her ekranda DUR. Jog ekranında makine adı ve IP her
  zaman görünür.

## İnceleme odağı

1. **Wi‑Fi sürekli jog sırasında kopar ya da durum raporları kesilir:** telefon
   yeni artım göndermeyi bırakmalı, makinede en fazla 2 artım kalmalı.
   (Görev 4: `stale status stops jogger`, `never more than 2 increments ahead`.)
2. **Kullanıcı 100 mm adımda art arda çok kez dokunur:** kuyrukta en fazla 2
   adım olmalı, fazlası yok sayılmalı. (Görev 4: `step jogger caps pending at 2`.)
3. **İki kart da `fluidnc` hostname'ini bildirir:** otomatik eşleşme olmamalı,
   ikisi de "belirsiz" listesine düşmeli. (Görev 5: `duplicate hostnames are ambiguous`.)
4. **Makroda yorum, boş satır, küçük harf, `M03`, `S1000M3`:** doğru satırlar
   gönderilmeli, torç onayı doğru tetiklenmeli. (Görev 5: `needsConfirm cases`.)
5. **Alarm ya da Run durumunda jog/makro tuşuna basılır:** komut gitmemeli.
   (Görev 4: `allowedActions` tablosu.)

---

### Görev 1: Proje iskeleti ve FluidNC satır ayrıştırıcı

**Dosyalar:**
- Oluştur: `package.json`, `.gitignore` (`node_modules/`, `android/app/build/`, `keystore/`, `keystore.properties`, `release/`)
- Oluştur: `www/js/fluidnc/parse.js`
- Test: `tests/parse.test.mjs`

**Arayüzler:**
- Üretir:
  - `parseStatus(line: string) -> {state, subState: string|null, mpos: number[3]|null, wpos: number[3]|null, wco: number[3]|null, feed: number|null} | null`
  - `class StatusTracker { update(parsed) -> {state, subState, mpos, wpos} }`: son WCO'yu saklar; yalnızca MPos gelirse `wpos = mpos - wco`, yalnızca WPos gelirse `mpos = wpos + wco`.
  - `parseEsp800(text: string) -> {isFluidNC: boolean, version: string|null, hostname: string|null, wsPort: number|null}`
  - `classifyLine(line: string) -> {type: 'status'|'ok'|'error'|'alarm'|'msg'|'other', code?: number, text?: string, status?: object}`

- [ ] **Adım 1: `package.json`**: `"type": "module"`, `"private": true`, scripts:
  `"test": "node --test tests/"`, `"fake": "node tools/fake-fluidnc.cjs"`,
  `"serve": "node tools/serve.cjs"`. `npm i -E @capacitor/core@6 @capacitor/android@6`
  ve `npm i -E -D @capacitor/cli@6 ws@8`.

- [ ] **Adım 2: Başarısız testleri yaz**

```js
test('parseStatus Idle with WCO', () => {
  const s = parseStatus('<Idle|MPos:10.000,20.000,-3.100|FS:0,0|WCO:1.000,2.000,0.000>');
  assert.equal(s.state, 'Idle'); assert.deepEqual(s.mpos, [10, 20, -3.1]); assert.deepEqual(s.wco, [1, 2, 0]);
});
test('parseStatus Hold substate', () => {
  const s = parseStatus('<Hold:0|MPos:0.000,0.000,0.000|FS:0,0>');
  assert.equal(s.state, 'Hold'); assert.equal(s.subState, '0');
});
test('parseStatus non-status returns null', () => assert.equal(parseStatus('ok'), null));
test('tracker computes wpos from cached WCO', () => {
  const t = new StatusTracker();
  t.update(parseStatus('<Idle|MPos:10.000,20.000,-3.100|FS:0,0|WCO:1.000,2.000,0.000>'));
  const r = t.update(parseStatus('<Jog|MPos:11.000,20.000,-3.100|FS:3000,0>'));
  assert.deepEqual(r.wpos, [10, 18, -3.1]); assert.equal(r.state, 'Jog');
});
test('parseEsp800 v3.7 style', () => {
  const r = parseEsp800('FW version: FluidNC v3.7.8 (main-abc) # FW target:grbl-embedded  # FW HW:Direct SD  # primary sd:/sd # secondary sd:none  # authentication:no # webcommunication: Sync: 81 # hostname:plazma # axis:3');
  assert.deepEqual(r, { isFluidNC: true, version: 'v3.7.8', hostname: 'plazma', wsPort: 81 });
});
test('parseEsp800 Sync with ip suffix', () => assert.equal(parseEsp800('FluidNC v3.9.1 # webcommunication: Sync: 80:192.168.1.5 # hostname:kama').wsPort, 80));
test('parseEsp800 non FluidNC', () => assert.equal(parseEsp800('<html>router</html>').isFluidNC, false));
test('classifyLine', () => {
  assert.deepEqual(classifyLine('ok'), { type: 'ok' });
  assert.deepEqual(classifyLine('error:9'), { type: 'error', code: 9 });
  assert.deepEqual(classifyLine('ALARM:1'), { type: 'alarm', code: 1 });
  assert.equal(classifyLine('[MSG:INFO: Homed]').type, 'msg');
  assert.equal(classifyLine('<Idle|MPos:0,0,0|FS:0,0>').type, 'status');
});
```

- [ ] **Adım 3: Çalıştır, başarısız olduğunu gör**: `npm test` → FAIL (modül yok).
- [ ] **Adım 4: `parse.js`'i yaz.** Sayılar `Number()`. Hostname `#`'ye ya da boşluğa kadar.
- [ ] **Adım 5: `npm test`** → PASS.

### Görev 2: Alt ağ ve tarama

**Dosyalar:**
- Oluştur: `www/js/net/subnet.js`, `www/js/net/http.js`, `www/js/net/scan.js`
- Test: `tests/scan.test.mjs`

**Arayüzler:**
- Tüketir: `parseEsp800` (Görev 1)
- Üretir:
  - `hostsInSubnet(ipOrPrefix: string) -> string[]`: `'192.168.1.22'` ya da `'192.168.1'` → `.1`–`.254` (254 adres). Geçersizse `throw new Error('Geçersiz ağ adresi')`.
  - `httpGet(url: string, timeoutMs: number) -> Promise<string|null>`: `window.Capacitor?.Plugins?.CapacitorHttp` varsa `CapacitorHttp.request({url, method:'GET', connectTimeout, readTimeout, responseType:'text'})`, yoksa `fetch` + `AbortController`. Hata ya da zaman aşımında `null`.
  - `scanNetwork(hosts: string[], {port=80, concurrency=40, timeoutMs=800, probe=httpGet, onFound}) -> Promise<Found[]>`, `Found = {ip, port, hostname, version, wsPort}`. Sonuçlar son sekizliye göre sıralı. `onFound(found)` her bulunanda bir kez.

- [ ] **Adım 1: Başarısız testleri yaz**: `hostsInSubnet('192.168.1.22')` uzunluğu 254, ilk eleman `'192.168.1.1'`, son eleman `'192.168.1.254'`. `hostsInSubnet('300.1.1')` hata fırlatır. `scanNetwork`'e sahte probe ver: `.5` ve `.42` FluidNC metni, `.7` router HTML'i, diğerleri `null`. Sonuç ip'leri `['192.168.1.5','192.168.1.42']` olmalı, `onFound` 2 kez çağrılmalı. Probe aynı anda çalışan sayıyı sayar ve en fazla `concurrency` (testte 10) olduğu doğrulanır. Probe'a giden URL `http://192.168.1.5:80/command?plain=%5BESP800%5D` olmalı.
- [ ] **Adım 2: `npm test`** → FAIL.
- [ ] **Adım 3: Üç dosyayı yaz.** Tarama: sabit sayıda işçi, ortak bir indeks.
- [ ] **Adım 4: `npm test`** → PASS.

### Görev 3: FluidNC bağlantısı

**Dosyalar:**
- Oluştur: `www/js/fluidnc/connection.js`
- Test: `tests/connection.test.mjs` (içinde `FakeWebSocket` sınıfı)

**Arayüzler:**
- Tüketir: `classifyLine`, `StatusTracker` (Görev 1), `httpGet` (Görev 2)
- Üretir: `class FluidConnection extends EventTarget`
  - `constructor({ip, port=80, wsPort=null, WebSocketImpl=globalThis.WebSocket, httpGetImpl=httpGet, pollMs=200, now=Date.now})`
  - `connect() -> Promise<void>`: sırayla `[wsPort, 81, 80]` (tekrarsız, null atlanır) için `ws://ip:p/` dener. Her deneme 2000 ms. Hepsi düşerse `Error('Bağlantı kurulamadı')`.
  - Açılınca giriş kipini belirler: WS üzerinden `?` gönderir. 1000 ms içinde durum satırı gelirse `inputMode='ws'`, gelmezse `'http'`.
  - `sendLine(line)`: ws kipinde `line + '\n'` metin çerçevesi. http kipinde `GET http://ip:port/command?commandText=<encodeURIComponent(line)>&PAGEID=<currentId>`.
  - `sendRealtime(code: number)`: ws kipinde tek baytlık `Uint8Array` ikili çerçeve, http kipinde aynı uç nokta ve `String.fromCharCode(code)`.
  - `close()`, `connected: boolean`, `status` (son tracker çıktısı), `statusAge() -> ms`
  - Olaylar: `open`, `close`, `status` (detail: status), `line` (detail: classifyLine çıktısı)
  - Gelen ikili çerçeveler `TextDecoder` ile çözülür, satır tamponu `\r?\n` ile bölünür. `CURRENT_ID:n` / `ACTIVE_ID:n` / `PING:` metin çerçeveleri satır olarak yayılmaz, `currentId` saklanır. Bağlıyken `pollMs`'de bir `?` gönderilir.

- [ ] **Adım 1: Başarısız testleri yaz** (`FakeWebSocket`: `url`, `binaryType`, `send` kaydı, `open()`/`fail()`/`receive(data)` yardımcıları):
  - `tries wsPort then 81 then 80`: 82 ve 81 başarısız, 80 açılır → `connect()` çözülür, denenen URL'ler `['ws://1.2.3.4:82/','ws://1.2.3.4:81/','ws://1.2.3.4:80/']`.
  - `ws input mode when status arrives`: açılıştan sonra `<Idle|...>` alınır → `inputMode === 'ws'`.
  - `http fallback when no status in 1s`: (`mock.timers`) durum gelmez → `inputMode === 'http'`. `sendLine('$X')` → httpGetImpl URL'si `http://1.2.3.4:80/command?commandText=%24X&PAGEID=3` (önce `CURRENT_ID:3` alınmış).
  - `splits binary frames into lines`: `'<Idle|MPos:1,2,3|FS:0,0>\r\nok\r'` + `'\n'` iki çerçevede → bir `status`, bir `ok` olayı.
  - `sendRealtime sends single byte binary`: `send` argümanı uzunluğu 1 olan `Uint8Array`, değeri `0x85`.
  - `close event on socket close`: `connected === false`.
- [ ] **Adım 2: `npm test`** → FAIL.
- [ ] **Adım 3: `connection.js`'i yaz.**
- [ ] **Adım 4: `npm test`** → PASS.

### Görev 4: Jog ve güvenlik kuralları

**Dosyalar:**
- Oluştur: `www/js/jog/jog.js`, `www/js/safety.js`
- Test: `tests/jog.test.mjs`, `tests/safety.test.mjs`

**Arayüzler:**
- Üretir (`jog.js`):
  - `JOG_CANCEL = 0x85`, `FEED_HOLD = 0x21`, `SOFT_RESET = 0x18`
  - `stepJogCommand(axis: 'X'|'Y'|'Z', dir: 1|-1, step: number, feed: number) -> string`
  - `incrementLength(feed: number, sliceSec = 0.15) -> number`
  - `class StepJogger({sendLine, maxPending = 2})`: `tap(axis, dir, step, feed) -> boolean`, `onLine(classified)` (`ok`/`error` bekleyeni azaltır), `reset()`
  - `class ContinuousJogger({sendLine, sendRealtime, getPosition: () => number[3]|null, getStatusAge: () => number, tickMs = 100, maxAhead = 2, staleMs = 500})`: `start(axis, dir, feed)`, `stop()`, `active: boolean`. Tik algoritması: `staleMs`'den eski durum → `stop()`. `traveled = |pos[ax] - startPos[ax]|`, `ahead = sentDist - traveled`. `ahead <= inc` ise bir artım daha (`stepJogCommand(axis, dir, inc, feed)`). `start` ilk artımı hemen gönderir. `stop()` etkinse bir kez `sendRealtime(0x85)` yapar ve zamanlayıcıyı temizler.
- Üretir (`safety.js`):
  - `allowedActions(state: string|null, connected: boolean) -> {jog, macro, home, unlock, zero}` (DUR her zaman çalışır, tabloda yok)
  - `attachSafetyStops(doc, win, stopFn) -> () => void`: `visibilitychange` (hidden), `pagehide`, `blur` → `stopFn()`. Dönen fonksiyon dinleyicileri kaldırır.

- [ ] **Adım 1: Başarısız testleri yaz**
  - `stepJogCommand('X',1,1,3000) === '$J=G91 G21 X1.000 F3000'`, `stepJogCommand('Z',-1,0.1,600) === '$J=G91 G21 Z-0.100 F600'`
  - `incrementLength(3000) === 7.5`
  - `step jogger caps pending at 2`: 3 `tap` → `[true, true, false]`. Bir `ok` geldikten sonra `tap` → `true`.
  - `never more than 2 increments ahead`: pozisyon hiç değişmez, `mock.timers` ile 2000 ms ilerlet → toplam 2 `$J` gönderilmiş.
  - `keeps feeding while moving`: her tikte pozisyon 5 mm artar → 1000 ms'de ≥ 8 artım. Gönderilmiş toplam mesafe eksi kat edilen mesafe hiçbir an `2 × 7.5`'i aşmaz.
  - `stale status stops jogger`: `getStatusAge` 600 döner → bir sonraki tikte `sendRealtime(0x85)` bir kez çağrılır, `active === false`, yeni `$J` gitmez.
  - `stop sends cancel once`: `stop(); stop();` → `0x85` bir kez.
  - `allowedActions` tablosu:

    | durum | connected | jog | macro | home | unlock | zero |
    |---|---|---|---|---|---|---|
    | Idle | true | T | T | T | T | T |
    | Jog | true | T | F | F | F | F |
    | Alarm | true | F | F | T | T | F |
    | Run / Hold / Home / Door | true | F | F | F | F | F |
    | (herhangi) | false | F | F | F | F | F |
  - `attachSafetyStops`: sahte `EventTarget`'lar. `visibilitychange` (hidden) → `stopFn` 1 kez. Kaldırıcı çağrıldıktan sonra `blur` → artmaz.
- [ ] **Adım 2: `npm test`** → FAIL.
- [ ] **Adım 3: `jog.js` ve `safety.js`'i yaz.** Sayılar `toFixed(3)`.
- [ ] **Adım 4: `npm test`** → PASS.

### Görev 5: Makrolar ve kayıt (makine kimliği dahil)

**Dosyalar:**
- Oluştur: `www/js/macros/macros.js`, `www/js/store.js`
- Test: `tests/macros.test.mjs`, `tests/store.test.mjs`

**Arayüzler:**
- Üretir (`macros.js`):
  - `parseMacroLines(text: string) -> string[]`: `;` sonrası ve `( … )` yorumları atılır, kırpılır, boş satırlar düşer.
  - `needsConfirm(text: string) -> boolean`: yorumsuz, büyük harfe çevrilmiş satırlarda `/(^|[^A-Z])M0*[34](?!\d)/`
  - `class MacroRunner({sendLine})`: `run(lines) -> Promise<{ok: true} | {ok: false, error: string, line?: string}>`, `onLine(classified)`, `cancel()`, `running: boolean`. Her satırdan sonra `ok`/`error` beklenir. `error:N` → `{ok:false, error:'Hata ' + N, line}`. `cancel()` → `{ok:false, error:'İptal edildi'}`.
- Üretir (`store.js`):
  - `createStore(storage = globalThis.localStorage)` → `{listMachines, saveMachine, removeMachine, getMacros, saveMacros, getSettings, saveSettings}`. Anahtar öneki `elterm.`.
  - `Machine = {id, name, hostname, lastIp, port, wsPort, jogFeedXY, jogFeedZ}` (varsayılan hızlar 3000 / 600). `Macro = {id, name, gcode}`. `Settings = {scanSubnet: '' /* boş = otomatik */, scanPort: 80}`.
  - Yeni makinenin varsayılan makrosu: `{name:'XY sıfıra git', gcode:'G90 G0 X0 Y0'}`.
  - `matchFound(machines: Machine[], found: Found[]) -> {matches: {[foundIp]: machineId}, ambiguous: string[]}`: Hostname bulunanlar arasında tekse ve kayıtlarda tek makineye aitse eşleşir. Aksi halde `lastIp` aynıysa eşleşir. Bulunanlarda tekrar eden ve IP'si de tutmayan hostname'ler `ambiguous` listesine girer.

- [ ] **Adım 1: Başarısız testleri yaz**
  - `parseMacroLines('G38.2 Z-20 F50 ; prob\n\n(yorum)\nG92 Z0\n')` → `['G38.2 Z-20 F50', 'G92 Z0']`
  - `needsConfirm cases`: `'S1000M3'` T, `'m03 s500'` T, `'M4'` T, `'M30'` F, `'M5'` F, `'; M3 yorum'` F, `'G0 X0 (M3)'` F
  - `runner sends next line only after ok`: 2 satır. İlk `sendLine`'dan sonra ikincisi gitmemiş olmalı. `ok` → ikinci gider. `ok` → `{ok:true}`.
  - `runner stops on error`: `error:20` → `{ok:false, error:'Hata 20', line:'G1 X'}`, sonraki satır gitmez.
  - `runner cancel`: çalışırken `cancel()` → `{ok:false, error:'İptal edildi'}`.
  - Store: sahte `Map` tabanlı `storage` ile makine kaydet, listele, sil. Makrolar makineye özel (iki makine birbirini görmez). Ayarlar varsayılanı `{scanSubnet:'', scanPort:80}`.
  - `matchFound renames ip by hostname`: kayıt `{hostname:'plazma', lastIp:'192.168.1.40'}`, bulunan `{ip:'192.168.1.42', hostname:'plazma'}` → eşleşir.
  - `duplicate hostnames are ambiguous`: iki kayıt (`fluidnc`, `.10` ve `.11`), bulunan iki `fluidnc` (`.20` ve `.21`) → `matches` boş, `ambiguous` `['192.168.1.20','192.168.1.21']`.
  - `duplicate hostname but same ip matches by ip`: bulunan `.10` → kayıttaki `.10` ile eşleşir.
- [ ] **Adım 2: `npm test`** → FAIL.
- [ ] **Adım 3: İki dosyayı yaz.** id üretimi `crypto.randomUUID()`.
- [ ] **Adım 4: `npm test`** → PASS.

### Görev 6: Sahte FluidNC ve geliştirme sunucusu

**Dosyalar:**
- Oluştur: `tools/fake-fluidnc.cjs`, `tools/serve.cjs`, `.claude/launch.json`
- Test: `tests/fake.test.mjs` (sahte sunucuyu alt süreç olarak başlatır)

**Arayüzler:**
- Üretir: `node tools/fake-fluidnc.cjs --ip 127.0.0.2 --port 8080 --name plazma`
  - HTTP `GET /command?plain=[ESP800]` → `FW version: FluidNC v3.7.8 (fake) # webcommunication: Sync: <port> # hostname:<name> # axis:3`, başlık `Access-Control-Allow-Origin: *`.
  - HTTP `GET /command?commandText=…&PAGEID=…` → komutu işler, `ok` yanıtını WS'ye yollar.
  - Aynı portta WS: açılışta metin çerçevesi `CURRENT_ID:0`. Gelen metin/ikili veriyi işler, çıktıyı ikili çerçeve olarak yollar.
  - Benzetim: `?` → `<State|MPos:x,y,z|FS:f,0|WCO:0,0,0>`. `$J=G91 G21 …` kuyruğa girer, makine 50 ms'lik adımlarla hızında yürür, durum `Jog`. `0x85` kuyruğu temizler ve durur. `!` → `Hold`. `0x18` → sıfırla. `$X` → Alarm'ı kaldırır. `$H` → 0,0,0 ve `Idle`. `G10 L20 P1 …` → WCO'yu ayarlar. Diğer G-code → `ok`. `--alarm` bayrağıyla `Alarm` başlar.
  - `GET /fake/state` → JSON `{state, mpos, queue}` (testler için).
- Üretir: `node tools/serve.cjs` → `www/` klasörünü `http://localhost:5173`'te sunar. `.claude/launch.json` girişi `el-terminali` (port 5173).

- [ ] **Adım 1: Başarısız testi yaz**: sahteyi `127.0.0.2:8099`'da başlat. ESP800 `hostname:test` içerir. `FluidConnection` (Node 24 yerleşik `WebSocket`) ile bağlan. `inputMode === 'ws'`. `sendLine('$J=G91 G21 X10.000 F3000')`, 100 ms sonra `/fake/state` `state === 'Jog'`. `sendRealtime(0x85)`, 150 ms sonra `state === 'Idle'` ve `x < 10`.
- [ ] **Adım 2: `npm test`** → FAIL.
- [ ] **Adım 3: Sahteyi, serve.cjs'yi ve launch.json'u yaz.**
- [ ] **Adım 4: `npm test`** → PASS.

### Görev 7: Arayüz (üç ekran) ve tarayıcıda deneme

**Dosyalar:**
- Oluştur: `www/index.html`, `www/css/app.css`, `www/js/app.js`, `www/js/native.js`, `www/js/ui/machines.js`, `www/js/ui/jog.js`, `www/js/ui/macros.js`

**Arayüzler:**
- Tüketir: Görev 1–5'in hepsi.
- Üretir (`native.js`): `getLocalIp() -> Promise<string|null>` (tarayıcıda `null`), `setKeepAwake(on: boolean) -> Promise<void>` (tarayıcıda boş). Ardında `Capacitor.registerPlugin('LocalNet')` yöntemleri `getWifiInfo()` → `{ip, prefix}` ve `setKeepAwake({on})` (Görev 8).

Davranış (taslakta onaylanan yerleşim):
- **Makineler:** Kayıtlı makineler hemen gösterilir. Ardından tarama yapılır: ağ, `settings.scanSubnet` doluysa oradan, değilse `getLocalIp()`'den alınır. İkisi de yoksa "Taranacak ağı girin" uyarısı çıkar. Satır: ad, IP, durum rengi. Sağ üstte ↻. "Adresle ekle" (IP + isteğe bağlı port). Yeni bulunan makineye dokunulunca ad sorulur, varsayılan hostname'dir. `ambiguous` satırlar "Hangisi?" ile kayıtlı makinelerden birine bağlanır ya da yeni makine yapılır. Ayarlar (dişli): taranacak ağ, tarama portu.
- **Jog:** Üst çubukta makine adı, IP, durum. Konum göstergesi iş koordinatlarını (WPos) gösterir. Adım seçici 0.1/1/10/100. X±, Y±, Z±: 300 ms'den kısa basış `StepJogger.tap`, uzun basış `ContinuousJogger.start`. `pointerup`/`pointercancel`/`pointerleave` → `stop()`. Ortadaki "XY=0" onayla `G10 L20 P1 X0 Y0` gönderir. "Z=0", "Home" (`$H`), "Kilit aç" (`$X`). Makine ayarları: XY/Z hızı. Tuşlar `allowedActions` ile kilitlenir. Bağlantı kopunca kırmızı şerit "Bağlantı koptu — yeniden bağlanıyor", 2 s'de bir yeniden dener. Ekran görünürken `setKeepAwake(true)`. `attachSafetyStops` → `stop()` + `sendRealtime(0x85)`.
- **Makrolar:** Izgara. `needsConfirm` olanlar turuncu kenarlı ve çalışmadan önce onay sorar. "+" ile yeni makro. Uzun basış → düzenle/sil/başka makineye kopyala. Çalışırken düğmede "Çalışıyor…" yazar ve hata mesajı gösterilir.
- **DUR (her ekranda, kırmızı):** `sendRealtime(0x21)` + `sendRealtime(0x85)` + `MacroRunner.cancel()` + `ContinuousJogger.stop()`. 1.5 s basılı tutulursa ek olarak `0x18` gönderilir ve "Yumuşak sıfırlama gönderildi" yazar.

- [ ] **Adım 1: Dosyaları yaz.** Düz DOM. Ekran geçişi `app.js`'deki basit bir yönlendirici ile yapılır. Tema `prefers-color-scheme`'e uyar.
- [ ] **Adım 2: Sahteleri başlat**: `node tools/fake-fluidnc.cjs --ip 127.0.0.2 --port 8080 --name plazma` ve `--ip 127.0.0.3 --port 8080 --name kama --alarm` (arka planda). Sunucuyu `preview_start {name:'el-terminali'}` ile aç. Ayarlarda ağ `127.0.0`, port `8080`.
- [ ] **Adım 3: Tarayıcıda doğrula** (sahtenin `/fake/state`'i ile):
  - 2 makine listelenir, kama "Alarm".
  - plazma: 1 mm X+ dokunuş → `/fake/state` x = 1. Üç hızlı 100 mm dokunuş → kuyrukta ≤ 2.
  - Sürekli jog: basılı tut, bırak → `state === 'Idle'` 300 ms içinde.
  - Basılı tutarken sahte süreci öldür → arayüzde "Bağlantı koptu", jog durur, tuşlar kilitli. Sahte yeniden başlatılınca bağlantı geri gelir.
  - kama (Alarm): jog tuşları kilitli, "Kilit aç" çalışır, sonra jog açılır.
  - Makro: `S1000M3` makrosu onay sorar. `error` üreten makroda hata gösterilir.
  - Konsolda hata yok. Dar ekran (375×812) ekran görüntüsü alınır.
- [ ] **Adım 4: `npm test`** → hâlâ PASS.

### Görev 8: Android kabuğu, yerli eklenti ve APK

**Dosyalar:**
- Oluştur: `capacitor.config.json`, `android/` (`npx cap add android` ile), `android/app/src/main/java/com/thekannex/elterminali/LocalNetPlugin.java`, `tools/build-apk.sh`, `keystore/el-terminali.jks`, `keystore.properties` (son ikisi git dışı)
- Değiştir: `android/app/src/main/java/com/thekannex/elterminali/MainActivity.java`, `android/app/src/main/AndroidManifest.xml`, `android/app/build.gradle`, `android/local.properties`

- [ ] **Adım 1: `capacitor.config.json`**: `{"appId":"com.thekannex.elterminali","appName":"El Terminali","webDir":"www","server":{"androidScheme":"http"},"android":{"allowMixedContent":true}}`. Ardından `npx cap add android`.
- [ ] **Adım 2: Manifest**: `<application android:usesCleartextTraffic="true">`, izinler `ACCESS_NETWORK_STATE` ve `ACCESS_WIFI_STATE`. Ekran yönü dikey (`android:screenOrientation="portrait"` MainActivity'de).
- [ ] **Adım 3: `LocalNetPlugin.java`** (`@CapacitorPlugin(name="LocalNet")`):
  - `getWifiInfo`: `ConnectivityManager.getLinkProperties(getActiveNetwork())` içinden ilk IPv4 `LinkAddress` → `{ip, prefix}`. Yoksa `call.reject("Wi-Fi bağlı değil")`.
  - `setKeepAwake({on})`: UI iş parçacığında `FLAG_KEEP_SCREEN_ON` eklenir ya da kaldırılır.
  - `MainActivity.onCreate`'te `super.onCreate`'ten önce `registerPlugin(LocalNetPlugin.class)`.
- [ ] **Adım 4: İmza**: `keytool -genkeypair -keystore keystore/el-terminali.jks -alias elterminali -keyalg RSA -keysize 2048 -validity 10000` (rastgele parola). Bilgiler `keystore.properties`'e yazılır. `build.gradle`'da `signingConfigs.release` bu dosyadan okunur. `versionName "1.0.0"`, `versionCode 1`. Uygulama simgesi basit bir jog simgesi olur (Android Studio'suz: `res/mipmap-*` PNG'leri betikle üretilir).
- [ ] **Adım 5: `tools/build-apk.sh`**: `JAVA_HOME` Adoptium 17'ye ayarlanır, `npx cap sync android`, `cd android && ./gradlew assembleRelease`, çıktı `release/el-terminali-v1.0.0.apk`'ya kopyalanır. `local.properties`: `sdk.dir=C\:\\Users\\Turgut\\AppData\\Local\\Android\\Sdk`. compileSdk 34 platformu yoksa AGP indirir. İndirme başarısız olursa `variables.gradle`'da compileSdk/targetSdk 36 dene.
- [ ] **Adım 6: Derle**: `bash tools/build-apk.sh` → `BUILD SUCCESSFUL`, APK var. `"$ANDROID_SDK/build-tools/36.0.0/apksigner.bat" verify --print-certs release/el-terminali-v1.0.0.apk` → imza geçerli. `aapt2 dump badging` → paket `com.thekannex.elterminali`, sürüm `1.0.0`.

### Görev 9: Telefonda duman testi ve README

**Dosyalar:**
- Oluştur: `README.md` (Türkçe: ne işe yarar, kurulum, ilk kullanım, güvenlik notları, geliştirme ve derleme komutları, anahtar deposunun yedeklenmesi gerektiği)

- [ ] **Adım 1: README'yi yaz.**
- [ ] **Adım 2: Kurulum**: Telefon USB hata ayıklamayla bağlıysa `adb install -r release/el-terminali-v1.0.0.apk`. Değilse APK kullanıcıya verilir, kullanıcı kurar.
- [ ] **Adım 3: Sahteyle telefon testi**: Bilgisayarda sahte `--ip 0.0.0.0 --port 80` (ya da 8080 + ayarlardan port). Telefon aynı Wi‑Fi'da taramada bilgisayarı FluidNC olarak bulmalı. Jog, makro ve DUR çalışmalı. Uygulamayı arka plana atınca `/fake/state` `Idle` olmalı.
- [ ] **Adım 4: Gerçek makinede (kullanıcıyla birlikte, makine açık, torç kapalı)**: giriş kipi (`ws`/`http`) not edilir. 1 mm jog doğrulanır. Sürekli jog bırakılınca durma mesafesi ölçülür. Wi‑Fi kapatılınca makinenin ≤ 0.5 s'de durduğu doğrulanır. PC'deki Plasma Kontrol bağlıyken telefonun bağlanması onu düşürmemeli.
- [ ] **Adım 5: Kısa Türkçe özet**, commit ve GitHub yayını için kullanıcıya sor.
