# El Terminali

FluidNC ile çalışan CNC ve plazma makineleri için **Android el terminali**.
Telefonu bilgisayara gerek kalmadan makinenin başında jog yapmak ve makro
çalıştırmak için kullanırsınız.

- Aynı Wi‑Fi ağındaki FluidNC kartlarını **kendisi bulur ve listeler**.
- **Jog:** 0.1 / 1 / 10 / 100 mm adım. Basılı tutunca sürekli hareket eder.
- **Makrolar:** her makinenin kendi listesi var. G-code satırlarını yazıp tek dokunuşla çalıştırırsınız.
  Yeni eklenen makineye şu hazır makrolar gelir (hepsi düzenlenebilir ya da silinebilir):

  | Makro | G-code |
  |---|---|
  | XY sıfıra git | `G90 G0 X0 Y0` |
  | Z sıfıra git | `G90 G0 Z0` |
  | Z 10 mm yukarı | `G91 G0 Z10` · `G90` |
  | Z prob (sıfırla) | `G38.2 Z-20 F50` · `G10 L20 P1 Z0` · `G91 G0 Z5` · `G90` |
  | Torç / iş mili kapat | `M5` |

  Daha önce eklenmiş makinelerde Makrolar ekranındaki **Hazır makroları ekle**
  düğmesi eksik olanları ekler, sizin makrolarınıza dokunmaz. Torcu ya da iş
  milini açan hazır makro bilerek yoktur. Plazmada prob sonrası torç yüksekliği
  (kayar kafa ofseti) makineye göre değiştiği için prob makrosunu kendi
  değerlerinize göre düzenleyin.
- **DUR** tuşu her ekranda. 1,5 saniye basılı tutarsanız yumuşak sıfırlama da gönderir.
- İnternet gerekmez. Makinede hiçbir ayar değiştirilmez.

## Kurulum

1. Telefonun tarayıcısında **https://github.com/thekannex/el-terminali/releases/latest**
   adresini açın ve `.apk` dosyasına dokunarak indirin. (Ya da APK'yı bilgisayardan telefona atın.)
2. İndirilen dosyaya dokunun. "Bilinmeyen kaynaklardan yükleme" izni istenirse verin.
3. **El Terminali** simgesiyle açın.

## Güncelleme

Uygulama her açıldığında, telefonun internet bağlantısı varsa GitHub'daki son
sürüme bakar. İnternet yoksa sessizce geçer; uygulama yine internetsiz çalışır.
Kurulu sürüm makine listesinin altında yazar.

- Yeni sürüm varsa makine listesinin üstünde **"Yeni sürüm … hazır — Güncelle"**
  şeridi çıkar. Dokununca APK indirilir ve Android'in kurulum ekranı açılır,
  orada **Güncelle**'ye basarsınız. Android mağaza dışı uygulamaların sessizce
  güncellenmesine izin vermez; bu bir dokunuş gereklidir.
- İlk güncellemede Android bir kez **"Bu kaynaktan izin ver"** ayarını açar. Açıp
  geri dönün ve tekrar **Güncelle**'ye dokunun.
- Makineleriniz ve makrolarınız güncellemede korunur.

## İlk kullanım

1. Telefon, makinenin bağlı olduğu Wi‑Fi ağına bağlı olmalı.
2. Uygulama açılınca ağı tarar (birkaç saniye). Bulunan kartlar **Yeni** etiketiyle görünür.
3. Karta dokunun ve makineye bir ad verin (ör. "Plazma"). Jog ekranı açılır.
4. Bulunamayan bir makineyi **+ Adresle ekle** ile IP adresini yazarak ekleyebilirsiniz.
5. Telefon ağı otomatik bulamazsa ⚙ simgesine dokunun ve taranacak ağı yazın (ör. `192.168.1`).

İki kart da aynı adı bildiriyorsa (ör. ikisi de FluidNC'nin varsayılan adı
`fluidnc`), uygulama hangisinin hangisi olduğunu tahmin etmez, size sorar.
Bunu önlemek için her makinenin `config.yaml` dosyasında farklı bir `hostname`
verin.

## Güvenlik

- **Sürekli jog'da telefon makineye kısa adımlar gönderir.** Parmağınızı
  çekerseniz, uygulama arka plana düşerse, ekran kapanırsa ya da Wi‑Fi koparsa
  makine en geç yaklaşık yarım saniye içinde durur.
- Bağlantı kopunca ya da makine 1,5 saniye cevap vermezse kırmızı bir uyarı
  çıkar ve hareket tuşları kilitlenir. Uygulama kendisi yeniden bağlanmayı dener.
- **Alarm** durumunda yalnızca "Kilit aç" ve "Home" çalışır. Makine kesim
  yaparken (bilgisayardan iş çalışırken) jog ve makro tuşları kilitlidir,
  yalnızca DUR çalışır.
- **Makrolar için bu güvence yok.** Bağlantı koparsa kalan satırlar gönderilmez,
  ama makineye ulaşmış bir satır (ör. uzun bir `G0`) sonuna kadar gider.
- İçinde `M3`/`M4` geçen (torcu ya da iş milini açan) makrolar turuncu
  çerçevelidir ve çalışmadan önce onay ister.
- DUR: önce ilerlemeyi durdurur (`!`), sonra jog'u iptal eder (`0x85`).
  Bilgisayardan çalışan bir iş varsa duraklatılır, devam ettirmek bilgisayardan yapılır.

## Geliştirme

Gerekenler: Node 20+ (24 ile denendi), JDK 17 (Adoptium), Android SDK.

```powershell
npm install
npm test                     # birim testleri (sahte FluidNC ile entegrasyon testi dahil)
npm run fake -- --ip 127.0.0.2 --port 8080 --name plazma   # sahte makine
npm run serve                # http://localhost:5173 (tarayıcıda deneme)
```

Tarayıcıda denerken ⚙ Ayarlar'dan taranacak ağı `127.0.0`, portu `8080` yapın.
Sahte makine seçenekleri: `--alarm` ile alarm durumunda başlar. `--nows-input`
ile eski FluidNC gibi komutları yalnızca HTTP'den alır.

### APK derleme

```powershell
bash tools/build-apk.sh
```

Çıktı `release/el-terminali-v<sürüm>.apk` olur. Sürüm yalnızca `package.json`
içinde değiştirilir; Android sürümü (versionName / versionCode) oradan okunur.

Yeni sürüm yayımlamak: `package.json`'da sürümü artırın, APK'yı derleyin ve
`v<sürüm>` etiketiyle GitHub Releases'e `.apk` dosyasını ekleyip "Latest"
olarak yayımlayın. Telefonlar bunu kendileri bulur.

**İmza anahtarı:** `keystore/el-terminali.jks` ve `keystore.properties` git'e
girmez. **Bu iki dosyayı yedekleyin.** Kaybolursa yeni sürümler eskisinin
üzerine kurulamaz, önce eskisini silmek gerekir (makrolar da silinir).

## Klasörler

| Klasör | İçerik |
|---|---|
| `www/` | Uygulamanın kendisi (HTML/CSS/JS, paketleyicisiz ES modülleri) |
| `www/js/fluidnc/` | FluidNC cevaplarını okuma, WebSocket bağlantısı |
| `www/js/net/` | Ağ taraması |
| `www/js/jog/`, `www/js/safety.js` | Jog ve güvenlik kuralları |
| `www/js/macros/`, `www/js/store.js` | Makrolar ve telefonda kayıt |
| `www/js/ui/` | Ekranlar |
| `android/` | Capacitor 6 Android kabuğu (`LocalNetPlugin.java`: Wi‑Fi adresi, ekranı açık tutma) |
| `tools/` | Sahte FluidNC, geliştirme sunucusu, APK betiği |
| `tests/` | `node --test` testleri |

## Tasarım

Arayüzün görselleri ChatGPT'ye çizdirildi (istemler ve özgün görseller
`docs/tasarim/` içinde). Uygulamadaki parçalar bu görsellerden üretilir:

```powershell
node tools/slice-sprites.cjs docs/tasarim/el-terminali-parca-1-tuslar.png www/img <adlar>
node tools/derive-sprites.cjs        # panel çerçevesi, daire, ray, acil stop kutusu, mantar
node tools/make-icons.cjs docs/tasarim/el-terminali-uygulama-simgesi.png   # Android simgeleri
```

Parça sayfaları düz `#FF00FF` zeminle çizdirilir; araç zemini kenardan başlayarak
temizler. Yazı tipi Jersey 15 (OFL), uygulamanın içinde.
