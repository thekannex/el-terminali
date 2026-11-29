# ChatGPT istemleri (El Terminali tasarımı)

"Dikey CNC Arayüzü Çizimi" sohbetinde, sırayla gönderin. Her biri bir görsel üretir.

---

## 0. ÖNCE BUNLAR: uygulamada kullanılacak parça resimleri (sprite)

Her istemden çıkan görseli indirip `D:\robotik\CNC\el-terminali\docs\tasarim\` klasörüne
`parca-1.png`, `parca-2.png` ... adıyla kaydedin.

### 0a. Tuşlar

Son çizdiğin jog ekranındaki tuşları, uygulamada kullanmak için AYRI AYRI PARÇALAR olarak çiz. ŞEFFAF ARKA PLANLI PNG, her parça arasında geniş boşluk olsun, parçalar üst üste binmesin, ÜZERLERİNDE HİÇ YAZI VE SİMGE OLMASIN (yazıları ben ekleyeceğim). Aynı tarz: kalın koyu dış çizgi, parlama, 3B gölge. Parçalar (soldan sağa, yukarıdan aşağıya ızgara halinde, 4 sütun): 1) yeşil kenarlı koyu sekizgen tuş (normal), 2) aynı tuş BASILI hali (iç yüzü parlak yeşil, biraz aşağı çökmüş), 3) gri kenarlı koyu sekizgen tuş (Z tuşu), 4) aynı gri tuşun basılı hali, 5) sarı sekizgen tuş (Z=0), 6) küçük mor sekizgen tuş (XY=0), 7) mor köşeleri yuvarlatılmış kare tuş (Duraklat/Home gibi), 8) aynı mor kare tuşun basılı hali, 9) sarı kutulu kırmızı acil stop mantarı (kutunun köşelerinde vidalar, mantarın üstünde beyaz yay işareti), 10) aynı acil stop basılı hali (mantar aşağı inmiş), 11) mavi kare geri tuşu zemini (ok yok), 12) yeşil geniş alt sekme tuşu (seçili), 13) mor geniş alt sekme tuşu, 14) yeşil küçük çip (seçili adım), 15) mor küçük çip, 16) yeşil kenarlı koyu etiket (ÇEVRİMİÇİ zemini).

### 0b. Paneller

Aynı tarzda, ŞEFFAF ARKA PLANLI PNG, ÜZERİNDE YAZI OLMADAN şu parçaları ayrı ayrı çiz, aralarında geniş boşluk olsun: 1) mor JOG PANELİ çerçevesi (köşelerde vidalar, ortada iç içe geçmiş koyu mor daireler, sağ tarafta Z tuşları için koyu mor dikey ray; tuşlar OLMADAN, boş panel), 2) mor kenarlı koyu bilgi kutusu (konum ekranı ve kayıt kutusu için, yatay uzun), 3) mor başlık plakası (PLAZMA – Jog yazısının zemini, yazısız), 4) yeşil doluluk çubuğu ve boş çubuk yuvası, 5) uygulamanın koyu petrol rengi arka plan dokusu (döşenebilir kare).

### 0c. Simgeler

Aynı tarzda, ŞEFFAF ARKA PLANLI PNG, kalın koyu dış çizgili beyaz simgeler, ayrı ayrı ve aralarında boşluk: yukarı üçgen, aşağı üçgen, sola üçgen, sağa üçgen, nişangah, duraklat (iki çubuk), oynat (yeşil üçgen), ev, açık kilit, dört yönlü ok (Jog), komut istemi >_ (MDI), üst üste katmanlar (Makrolar), dişli (Ayarlar), geri ok, yenile oku.

---

## 1. Makineler sayfası

Harika. Şimdi aynı uygulamanın (El Terminali) BAŞKA BİR SAYFASINI aynı tarzda, aynı renk ve yazı tipiyle, 9:19.5 dikey çiz: MAKİNELER sayfası (uygulama açılınca ilk görünen). İçerik: üstte mor başlık plakası 'MAKİNELER', sağında mavi kare 'yeniden tara' (dönüş oku) ve 'ayarlar' (dişli) tuşları. Başlığın altında mavi bir şerit: 'Yeni sürüm v1.1.1 hazır' ve yeşil 'GÜNCELLE' tuşu. Altında tarama bilgisi: '192.168.1.x ağında 3 FluidNC bulundu' ve yeşil bir ilerleme çubuğu. Sonra büyük kart satırları (her biri parmakla rahat basılır): 'PLAZMA 192.168.1.42' sağda yeşil 'ÇEVRİMİÇİ' etiketi; 'KAMA CNC 192.168.1.57' yeşil 'ÇEVRİMİÇİ'; 'MİNİ CNC 192.168.1.63' gri 'BULUNAMADI'; kesik çizgili kenarlı 'fluidnc 192.168.1.70' turuncu 'YENİ'. Altında geniş mor '+ ADRESLE EKLE' tuşu. En altta küçük yazıyla 'El Terminali v1.1.0'. Bu sayfada alt sekmeler ve DUR yok.

## 2. Makrolar sayfası

Aynı tarzda MAKROLAR sayfasını çiz (9:19.5 dikey). Üst çubuk jog sayfasıyla aynı: geri ok, 'PLAZMA – Makrolar' başlık plakası, yeşil 'ÇEVRİMİÇİ'. İçerik: 2 sütunlu büyük mor makro tuşları ızgarası: 'XY sıfıra git', 'Z sıfıra git', 'Z 10 mm yukarı', 'Z prob (sıfırla)', 'Torç / iş mili kapat', 'Torç test' (bu sonuncusu turuncu çerçeveli = torç açan, uyarılı). Bir tuş 'Çalışıyor…' yazan yeşil durumda olsun. Son hücre kesik çizgili '+' (yeni makro). Altında küçük ipucu: 'Dokun: çalıştır · Basılı tut: düzenle, kopyala, sil'. Alt kısımda sarı kutulu yatay kırmızı acil stop şeridi 'DUR' ve altında 4 sekme: Jog, MDI, Makrolar (seçili, yeşil), Ayarlar.

## 3. MDI sayfası

Aynı tarzda MDI (elle komut) sayfasını çiz (9:19.5 dikey). Üst çubuk: geri ok, 'PLAZMA – MDI', yeşil 'ÇEVRİMİÇİ'. İçerik: ye­şil yazılı büyük bir komut kutusu ('G0 X100 Y50' yazıyor) ve yanında yeşil 'GÖNDER' tuşu. Altında hızlı komut çipleri: '$X Kilit aç', '$H Home', 'G0 Z5', '$$ Ayarlar', '?' . Altında ekranın çoğunu kaplayan koyu kayıt paneli: zaman damgalı renkli satırlar (mavi gönderilen komut, yeşil 'ok', sarı [MSG:...], kırmızı 'error:9'). Alt kısımda sarı kutulu kırmızı acil stop şeridi 'DUR' ve 4 sekme: Jog, MDI (seçili, yeşil), Makrolar, Ayarlar.

## 4. Ayarlar sayfası

Aynı tarzda AYARLAR sayfasını çiz (9:19.5 dikey). Üst çubuk: geri ok, 'PLAZMA – Ayarlar', yeşil 'ÇEVRİMİÇİ'. Bölümler (koyu kartlar, mor kenarlı): 'MAKİNE' — Ad: PLAZMA (düzenle tuşu), Adres: 192.168.1.42; 'JOG HIZI' — X/Y: 3000 mm/dk, Z: 600 mm/dk (yeşil rakamlı giriş kutuları); 'GERİ BİLDİRİM' — Ses: AÇIK (yeşil anahtar), Titreşim: AÇIK (yeşil anahtar), 'DENE' tuşu; 'HAKKINDA' — El Terminali v1.1.0, 'Güncel' yeşil etiket. Alt kısımda sarı kutulu kırmızı acil stop şeridi 'DUR' ve 4 sekme: Jog, MDI, Makrolar, Ayarlar (seçili, yeşil).

## 5. Uygulama simgesi

Aynı tarzda bir Android UYGULAMA SİMGESİ çiz: kare, 1024x1024, yazı YOK. Ortada mor zemin üzerinde yeşil kenarlı koyu sekizgen yön tuşları (dört yön oku, jog tuş takımı gibi) ve ortada küçük kırmızı acil stop mantarı ya da nişangah. Kenarlarda vidalar. Önemli öğeler ortadaki dairenin (%66) içinde kalsın, çünkü Android simgeyi yuvarlak keser. Arka plan tam kare doldurulmuş olsun (şeffaf değil).
