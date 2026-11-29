# FluidNC El Terminali (Android) — Tasarım

Tarih: 2026-11-29 · Klasör: `D:\robotik\CNC\el-terminali`

## Amaç ve neden

Kullanıcı CNC/plazma makinelerini çoğunlukla bilgisayardaki Plasma Kontrol
(OpenBuilds CONTROL çatalı, FluidNC'ye telnet/23 ile bağlanır) ile kullanıyor.
Bazen makinenin başında, bilgisayardan uzakta jog yapması gerekiyor ama elinde
donanım el terminali (pendant) yok. Android telefonu el terminali olarak
kullanmak istiyor.

Başarı: telefon uygulamasını açar, aynı Wi‑Fi'daki FluidNC makineleri birkaç
saniyede listelenir, birini seçer, güvenle jog yapar ve kendi tanımladığı
makroları tek dokunuşla çalıştırır.

## Hedefler

- Ağdaki FluidNC kartlarını otomatik tarayıp listelemek (birden çok makine var:
  plazma, kama CNC, mini CNC).
- Jog paneli: anlık X/Y/Z konumu ve makine durumu (Idle/Run/Hold/Alarm/Jog…),
  adım seçimi (0.1 / 1 / 10 / 100 mm), X±, Y±, Z± tuşları, Home, Kilit aç
  ($X), iş sıfırını ayarla (G10 L20 P1 X0 Y0 / Z0), her ekranda büyük DUR.
- Makrolar: her makineye ayrı liste; ad + çok satırlı G-code; telefonda ekle /
  düzenle / sil / sırala; tek dokunuşla çalıştır.
- İnternetsiz çalışan, kurulumu "APK'yı aç, yükle" kadar basit bir Android
  uygulaması. Arayüz Türkçe.

## Hedef olmayanlar

- G-code dosyası yükleyip iş (job) çalıştırmak, takım yolu önizlemesi.
- iPhone desteği.
- Makinenin config.yaml'ını düzenlemek, firmware güncellemek.
- Google Play'de yayın (APK GitHub Releases'ten / elden kurulur).

## Olmaması gerekenler (çalışsa bile başarısızlık sayılır)

- Wi‑Fi koptuğunda, uygulama arka plana düştüğünde ya da ekran kilitlendiğinde
  makinenin hareket etmeye devam etmesi.
- Yanlış makineye komut gitmesi (birden çok makine varken hangisine bağlı
  olunduğu her an açıkça görünmeli).
- Bilgisayardaki Plasma Kontrol bağlıyken telefonun onun bağlantısını
  düşürmesi.

## Kısıtlar

- Telefon: Android. Bu bilgisayarda Java 17 (Adoptium) ve Android SDK var
  (`%LOCALAPPDATA%\Android\Sdk`, build-tools 36, platform android-36). İlk
  Gradle derlemesi bağımlılıkları internetten bir kez indirir.
- Makine tarafında hiçbir şey değiştirilmez; FluidNC'nin hazır HTTP (80) ve
  WebSocket arayüzü kullanılır. Kullanıcının FluidNC sürümü bilinmiyor; eski
  (WebSocket port 81) ve yeni (port 80) düzenleri desteklenmeli.
- Kullanıcı tercihi: arayüz ve açıklamalar Türkçe; commit/yayın yalnızca
  kullanıcı isteyince; sürüm notları Türkçe.

## Yaklaşımlar

1. **Capacitor ile web arayüzlü Android uygulaması — SEÇİLEN.** Ekranlar
   HTML/CSS/JS; Android kabuğu ağ taramasına (CORS'suz yerel HTTP) ve
   WebSocket'e izin verir. Kullanıcının diğer projelerindeki web teknolojisiyle
   aynı, hızlı geliştirilir, arayüz kolay değişir, APK birkaç MB.
2. Yerli Kotlin uygulaması: biraz daha hızlı açılır ama aynı iş için 2–3 kat
   kod, arayüz değişikliği zahmetli. Gereğinden ağır.
3. Flutter: bilgisayarda yok, ayrı dil ve araç zinciri; kazanç yok.
4. (Elenen) FluidNC'nin hafızasına yüklenen web sayfası: kurulumsuz ama
   tarayıcıdan ağ taraması yapılamaz; Android seçildiği için gereksiz.

Kullanıcı Android'i seçti; yaklaşım seçimini bana bıraktı, Capacitor'a gidildi.
Kullanıcı üç ekranın taslağını (makine listesi, jog paneli, makrolar) gördü ve
onayladı.

## Kullanıcının kararlaştırdıkları

- Platform Android.
- Üç ekran: (1) Makineler: tarama durumu, bulunan makineler ad + IP + durum,
  "Adresle ekle"; (2) Jog: konum göstergesi, adım seçici, ok tuşları + Z±,
  ortada iş sıfırı, Home, Kilit aç, DUR; (3) Makrolar: ızgara halinde makro
  düğmeleri, "+" ile ekleme, G-code düzenleme alanı, DUR.

## Benim kararlarım (kullanıcı düzeltebilir)

- **Makrolar makine başına ayrı** saklanır (plazmanın makrosu kama CNC'ye
  uymaz). Bir makronun başka makineye kopyalanması seçeneği olur. Kayıt
  telefonda yerel (Capacitor Preferences/localStorage); makine kimliği olarak
  FluidNC'nin bildirdiği ad/hostname + IP kullanılır, IP değişse de ad ile
  eşleşir.
- **Tarama:** telefonun Wi‑Fi IP'sinden /24 alt ağ çıkarılır; 1–254 adreslerine
  paralel (≈30–50 eşzamanlı), kısa zaman aşımlı (≈800 ms) HTTP isteği atılır:
  `GET http://IP/command?plain=[ESP800]`. Yanıtta "FluidNC" geçen cihazlar
  listelenir; yanıttaki sürüm, ad ve WebSocket portu da okunur. CORS'a takılmamak
  için Capacitor'ın yerel HTTP'si (CapacitorHttp) kullanılır. Daha önce bulunan
  makineler hemen gösterilir, tarama arkada tazeler. Elle IP girme her zaman
  vardır.
- **Bağlantı:** seçilen makineye WebSocket (ESP800'deki port; yoksa 81, sonra
  80 denenir). FluidNC'den gelen satırlar (durum raporu `<...>`, `ok`,
  `error:`, `ALARM:`, `[MSG:...]`) ayrıştırılır. Durum için ≈4–5 Hz `?`
  gönderilir. Bağlantı koparsa ekranda belirgin uyarı, otomatik yeniden bağlanma
  denenir ve kopukken tüm hareket tuşları kilitlenir.
- **Jog güvenliği (en önemli kısım):**
  - Adımlı jog: tek basış = seçili adım kadar `$J=G91 G21 X.. F..` (tek komut).
  - Basılı tutunca sürekli jog: parmak basılıyken her ≈100 ms'de bir, yaklaşık
    0.2–0.3 s'lik hareket kadar kısa `$J=` artımı gönderilir ve kuyrukta en
    fazla 2–3 artım tutulur. Parmak kalkınca, uygulama arka plana düşünce,
    ekran kapanınca ya da bağlantı kopunca hemen jog iptali (gerçek zamanlı
    0x85) gönderilir. Telefon komut göndermeyi bıraktığında makine kendiliğinden
    en geç ≈0.5 s içinde durur (ölü adam mantığı).
  - DUR tuşu: ilerlemeyi durdurma (`!`) ve jog iptali (0x85). İsteğe bağlı
    ikinci seçenek yumuşak sıfırlama (Ctrl‑X / 0x18) uzun basışla.
  - Jog hızı: makine başına ayarlanabilir (XY ve Z ayrı), varsayılan XY
    3000 mm/dk, Z 600 mm/dk.
  - Alarm durumunda jog tuşları kilitli, "Kilit aç" ve "Home" öne çıkar.
  - Durum hareket içindeyken (Run) makro ve jog tuşları kilitli; yalnızca DUR
    çalışır. Böylece PC'den kesim sürerken telefon yanlışlıkla araya girmez.
- **Durma mesafesi hedefi:** parmak kalktığında ya da bağlantı koptuğunda
  makine en geç ≈0.5 s içinde durmalı. Bunun için sürekli jog artımı ≈0.15 s'lik
  hareket, kuyrukta en fazla 2 artım (≈0.3–0.45 s). Artım boyu hızdan
  hesaplanır (3000 mm/dk'da ≈7.5 mm/artım, en kötü durumda ≈20 mm kayma).
- **Makro çalıştırma:** satırlar sırayla gönderilir, her satır için `ok`
  beklenir; `error:` gelirse durur ve hatayı gösterir. Çalışırken DUR iptal
  eder. Bağlantı koparsa kalan satırlar gönderilmez; FluidNC'ye ulaşmış satır
  (ör. uzun bir `G0`) bilgisayardan gönderilmiş gibi tamamlanır. Bunu telefon
  durduramaz. Ölü adam güvencesi yalnızca jog için geçerlidir. İçinde
  `M3`/`M4` (torç/iş mili) geçen makrolar çalıştırılmadan önce onay ister ve
  düğmeleri farklı renkte görünür.
- **Makine kimliği:** ilk bağlantıda makineye kullanıcı bir ad verir
  (varsayılan: FluidNC'nin bildirdiği hostname). Kayıtlar bu ada ve son IP'ye
  bağlıdır. İki makine aynı hostname'i bildirirse (ör. ikisi de varsayılan
  "fluidnc") otomatik eşleştirme yapılmaz; kullanıcıya hangisi olduğu sorulur.
- **Ağ varsayımı:** makineler atölye Wi‑Fi'ına istemci olarak bağlı. Taranan
  alan, telefonun bulunduğu /24 ağ. Makine kendi erişim noktasını açıyorsa
  telefon ona bağlanır ve aynı tarama onu da bulur (ör. 192.168.0.1). Başka
  alt ağdaki makineler için "Adresle ekle" var.
- **Android sürümü:** Capacitor'ın desteklediği en düşük sürüm (Android 7–8 ve
  üstü); pratikte bugünkü tüm telefonlar. Bazı üreticilerin (Xiaomi, Samsung)
  arka plandaki uygulamayı dondurması jog güvenliğini bozmaz. Dondurulan
  uygulama artım gönderemez, makine kendiliğinden durur.
- **Ekran:** makine adı ve IP jog ekranının üstünde her zaman görünür. Jog
  ekranı açıkken ekran kapanmaz (keep-awake). Telefonun dikey kullanımı esas.
  Koyu/açık tema telefona uyar; atölye için büyük tuşlar (en az 48 px).
- **Paketleme:** imzalı (yerel anahtarla) release APK; `el-terminali-vX.Y.Z.apk`.
  Kullanıcı isterse GitHub Releases'e konur.
- **Test:** saf JS modülleri (durum satırı ayrıştırıcı, ESP800 ayrıştırıcı, alt
  ağ hesabı, jog artım hesabı, makro gönderim kuyruğu) birim testli. Arayüz
  bilgisayarda tarayıcıda sahte bir FluidNC (Node ile HTTP + WebSocket
  taklidi) karşısında denenir. Sonra gerçek telefonda APK ile duman testi.

## Uygulayıcıya bırakılanlar

- Klasör yapısı, derleme betikleri, kullanılacak küçük kütüphaneler (çerçevesiz
  düz JS ya da hafif bir çözüm).
- Görsel ayrıntılar (renk, yazı, simge), taslaktaki yerleşime sadık kalmak
  şartıyla.
- Sahte FluidNC sunucusunun ayrıntısı.
- Tarama eşzamanlılık/zaman aşımı değerlerinin ince ayarı.
