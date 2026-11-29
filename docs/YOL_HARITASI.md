# Meetin · Yol Haritası (ayağa kaldırma)

**Başlangıç noktası:** v1.3.1 (Gemini dönemi). Şartnamedeki M1–M6 kapsamı kodda büyük ölçüde var; ayrıntılı durum ve bulgular: `docs/DENETIM_GEMINI.md`. Eski M1–M6 adım listesi git geçmişinde (`f9ba2e7`).
**Sıra (Saul kararı, 27.11.2026):** önce güvenlik ve kararlılık → güncelleyici → arayüz sadeleştirme → bakım → kabul.
**Durum:** `[ ]` başlanmadı · `[~]` yarım · `[x]` tamamlandı (yalnız dosya + test ile doğrulanınca).
**Test:** *Oto* = `cargo test` / `npm test` · *Elle* = Saul'un yapacağı kontrol.
**Ajan:** Opus = ana oturum · Sonnet / Haiku = alt ajan (aynı anda tek). Her adımdan önce ajan görevleri listelenir, onay beklenir.

---

## R0 · Hazırlık

### [x] R0.1 · Gemini geçmişini çalışma klasörüne al, belgeleri eşitle

- AGENTS.md geri geldi, şartnameye Saul kararları işlendi, bu yol haritası yazıldı, yanıltıcı `ATLANANLAR_YOL_HARITASI.md` kaldırıldı.

---

## R1 · Güvenlik ve kararlılık → v1.4.0

### [x] R1.1 · Parola kutusunda tam geçiş — v1.3.2

- **Hedef:** Odak değişimi (`SetWinEventHook`, `EVENT_OBJECT_FOCUS`) worker'da izlenir, parola durumu atomik bayrakta tutulur. Kanca bu bayrak açıkken tuşu arabelleğe almaz, tetiği yutmaz, öneri göstermez (§7.4 [K]).
- **Modüller:** `hook/`
- **Bitti:** Parola kutusunda arabellek boş kalır; tetik hiç yutulmaz.
- **Test:** Oto: kanca karar fonksiyonu (parola bayrağı → geçiş) · Elle: Chrome'da parola alanına bir kısaltma + boşluk yaz (genişlememeli, sıra bozulmamalı), KeePass/Bitwarden alanı.
- **Ajan:** Opus.

### [x] R1.2 · Genişletme sırasında tuş sırası — v1.3.3

- **Hedef:** Enjeksiyon sürerken kullanıcının fiziksel tuşları yutulup kuyruğa alınır, enjeksiyon bitince aynı sırayla yeniden gönderilir (üst sınır + zaman aşımı ile kilitlenme önlenir).
- **Modüller:** `hook/`, `inject/`
- **Bitti:** 100+ kelime/dk yazarken genişletme sonrası harf kaçmaz, sıra bozulmaz.
- **Test:** Oto: kuyruk/sıralama saf fonksiyonu · Elle: Notepad ve Word'de hızlı yazma.
- **Ajan:** Opus.

### [x] R1.3 · Pano yedek ve geri yükleme — v1.3.4

- **Hedef:** GDI tutamaçlı biçimler (bitmap, metafile, palet) doğru yedeklenir ya da sentez biçimleri (DIB) üzerinden korunur; Windows'un türettiği biçimler çift yazılmaz. Geri yükleme sabit 95 ms yerine hedefin okumasını bekleyen uyarlanır gecikmeyle yapılır. Meetin'in kendi geri yüklemesi pano geçmişine düşmez.
- **Modüller:** `inject/clipboard.rs`
- **Bitti:** Panoda ekran görüntüsü, Excel aralığı ya da Word biçimli metin varken uzun ifade genişletilince pano aynen geri gelir.
- **Test:** Oto: biçim sınıflandırma · Elle: üç pano türüyle Word/Chrome'da uzun ifade, sonra `Ctrl+V`.
- **Ajan:** Opus.

### [x] R1.4 · Kayıt günlüğü ve çökme kaydı — v1.3.5

- **Hedef (Saul isteği):** Çökmelerin sebebi bulunabilsin. Veri klasöründe `logs\meetin.log`, boyutla dönen (ör. 5 × 1 MB). Kaydedilenler: açılış bilgisi (sürüm, Windows yapı no., kurulumlu/portable, WebView2 sürümü), hatalar ve uyarılar, Rust panikleri (mesaj + konum + backtrace), arayüzdeki yakalanmamış JS hataları, WebView2 süreç çökmesi, güncelleme/yedek/DB hataları. Ayarlar'da "Günlük klasörünü aç" düğmesi.
- **Asla kaydedilmez (§7.4 [K]):** tuş, tuş arabelleği, ifade metni, kısaltma, pano içeriği, pencere başlığı. Bunu korumak için günlük çağrıları yalnız sabit mesaj + sayı/kod alan küçük bir arayüzden yapılır; test bu kuralı denetler.
- **Modüller:** yeni `src-tauri/src/logging.rs`, `lib.rs` (panik kancası, açılış), ön yüz hata köprüsü, Ayarlar
- **Test:** Oto: dönme, panik kaydı, yasak içerik denetimi · Elle: bilerek tetiklenen test çöküşü sonrası günlük dosyası.
- **Ajan:** Opus (Rust tarafı) · Haiku (`tr.json`/`en.json` metinleri).

### [x] R1.5 · Portable "onedir" paketi — v1.3.6 · v1.3.7

- **Güncelleme (Saul kararı, v1.3.7):** Veri `%APPDATA%\Meetin`'de, portable yedekleri `data\backups`'ta; başka bilgisayarda yedekten geri yükleme önerisi. WebView2 gömülmez (aşağıdaki [A] kapandı); yoksa açılışta sorulup Microsoft'tan indirilir.

- **Hedef (Saul isteği):** Portable sürüm tek EXE değil, kendi klasörüyle gelir: `Meetin\Meetin.exe`, `Meetin\local-data.flag`, `Meetin\data\` (veriler, yedekler, günlükler), `CHANGELOG.md`. **Hata düzeltmesi:** bugünkü ZIP'te `local-data.flag` yok; portable sürüm verisini yanlışlıkla `%APPDATA%`'ya yazıyor. Eski kullanıcının `%APPDATA%\Meetin` verisi ilk açılışta (onayla) taşınabilir.
- **[A] Seçenek:** WebView2 "sabit sürüm" çalışma zamanı klasöre eklenebilir (WebView2'si olmayan/eski bilgisayarlarda da çalışır, paket ~180 MB büyür). Saul karar verir.
- **Modüller:** `scripts/package-portable.ps1`, `.github/workflows/release.yml`, `db/` (veri yolu)
- **Test:** Oto: veri yolu seçimi · Elle: ZIP'i USB'ye aç, çalıştır, verinin `data\`'da oluştuğunu gör; salt okunur klasörde anlaşılır hata.
- **Ajan:** Opus.

### [x] R1.6 · Kanca hızı — v1.3.7

- **Hedef:** Etkin pencere bilgisi (işlem adı, başlık) her tuşta değil, pencere değişince (`EVENT_SYSTEM_FOREGROUND`) güncellenir.
- **Modüller:** `hook/`
- **Bitti:** Kanca geri çağrısında ağır sistem çağrısı kalmaz.
- **Test:** Oto: geri çağrı süresi ölçümü (< 1 ms) · Elle: genel akıcılık.
- **Ajan:** Opus.

### [x] R1.7 · Olay tabanlı pano izleyici ve CSP — v1.3.8

- **Hedef:** 900 ms yoklama yerine `AddClipboardFormatListener`; `csp: null` yerine kısıtlı CSP (zengin düzenleyici ve görseller çalışmaya devam eder).
- **Modüller:** `inject/clipboard.rs`, `tauri.conf.json`
- **Test:** Oto: mevcut testler · Elle: boşta işlemci ~%0 (Görev Yöneticisi), pano geçmişi, düzenleyicide görsel.
- **Ajan:** Opus.

### [x] R1.8 · R1 kabul — v1.4.0

- **Test:** Elle: Notepad, Word, Outlook, Chrome (WhatsApp Web, Gmail), Windows Terminal, kurum yazılımı; parola alanı; hızlı yazma; pano türleri. **Ajan:** Saul · Opus.

---

### [x] R1.9 · Acil düzeltme — v1.4.1

- 1.4.0 denemesinde bulunanlar: güncelleme v1.3.0'a sabit adresten okunuyordu; pano izleyicisi ekran görüntüsü yazılırken panoyu açabiliyordu; genişletme hataları günlüğe yazılmıyordu; Windows'un sessizce kaldırdığı kanca fark edilmiyordu.
- **Test:** Oto: kanca nöbetçisi karar mantığı (6 test) · Elle: Saul (1.4.1 elle kurulur; güncelleme denetimi, ekran görüntüsü, uzun oturumda tetikler).

## R2 · Güncelleyici → v1.5.0

### [x] R2.1 · İmza anahtarı (sürüm yok)

- **Hedef:** `tauri signer generate` ile anahtar çifti; özel anahtar ve parolası GitHub Secrets'a (**Saul elle ekler**), açık anahtar `tauri.conf.json`'a.
- **Ajan:** Opus (komutlar ve talimat) · Saul.
- **Durum (27.11.2026):** Anahtar üretildi: `%USERPROFILE%\.tauri\meetin-updater.key` (parolası yanında `meetin-updater.password.txt`; depoda yok). Açık anahtar ve uç nokta `tauri.conf.json` › `plugins.updater`'da. Secrets'lar Saul tarafından eklendi (`TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`).

### [x] R2.2 · `tauri-plugin-updater` geçişi — v1.4.2

- **Hedef:** Kendi yazılmış `updater/` (CNG ECDSA, PowerShell indirme/kurulum) kaldırılır; eklenti ile kontrol (açılışta + 24 saatte bir), maskot rozeti, CHANGELOG notları, "Şimdi kur / Sonra". İmzasız paket asla kurulmaz.
- **Modüller:** `updater/` (silinir), `lib.rs`, `src/studio/` güncelleme sayfası
- **Bulunan hatalar (1.3.10 denemesi) — 1.4.1'de düzeltildi:** asıl sebep veritabanında v1.3.0'a sabitlenmiş `update_manifest_url` ayarıydı (silindi, adres artık sabit). Denetim sonucu günlüğe yazılıyor; maskot durumu kendisi soruyor. Eklenti geçişinde bu davranışlar korunur.
- **Test:** Oto: sürüm karşılaştırma ve olay akışı · Elle: R2.5'te.
- **Ajan:** Opus.

### [x] R2.3 · CI: imzalı yayın + köprü — v1.4.2 (R2.2 ile birlikte; ayrı çıkarsa yeni sürümler bildirimi okuyamazdı)

- **Hedef:** CI imzalı NSIS paketi ve eklentinin manifestini (`updater.json`) yayımlar. Eski istemciler (≤ 1.4.0) için eski biçimdeki `latest.json` bir süre daha yayımlanır ki yeni sürüme geçebilsinler.
- **Modüller:** `.github/workflows/release.yml`, `scripts/`
- **Ajan:** Opus.

### [x] R2.4 · Portable güncelleme — v1.4.3

- **Karar (Saul, 27.11.2026):** bildir, onayla, kendisi kursun (şartname §9).
- **Yapılan:** imzalı ZIP eklentinin `download` doğrulamasıyla indirilir; `Meetin.exe` çıkarılır; çalışan EXE `Meetin.old.exe` adını alır, yenisi yerine konur, yeni süreç `--meetin-after-update=<pid>` ile başlar, eski süreç kapanınca `Meetin.old.exe` silinir. Betik ya da yardımcı süreç yok. Hata olursa eski EXE geri konur.
- **Test:** Oto: ZIP'ten çıkarma, EXE değişimi ve geri alma, imza/klasör koşulları (12 güncelleyici testi). Bu bilgisayarda çalışan EXE'nin adının değiştirilebildiği denendi. Elle: R2.5'te.
- **Ajan:** Opus.

### [x] R2.5 · R2 kabul — v1.5.0

- **Sonuç (27.11.2026):** 1.4.5 → 1.4.6 güncellemesi kurulumlu ve portable sürümde çalıştı (Saul). İmzası tutmayan bildirimle (1.4.6 paketleri, 1.4.5 imzaları; yerel bildirim adresi) kurulumlu ve portable kurulum `The signature verification failed` ile reddedildi, EXE değişmedi.
- **Test:** Elle: 1.4.5 (elle kurulu) → test amaçlı 1.4.6; kurulumlu ve portable; bozuk imzalı paketin reddi. Kabulden sonra 1.5.0 aynı yoldan gelir. **Ajan:** Saul · Opus.

---

## R3 · Arayüz sadeleştirme → v1.6.0

Her adımdan önce mevcut ekranın görüntüsü ve önerilen düzen Saul'a gösterilir, onay sonrası uygulanır (şartname §6 "Liste ve düzenleyici sadeliği [K]").

**Hareket bileşenleri (Saul'un seçtiği designbookmark.com/motion şablonları):** Kaynak kod kopyalanmaz; React'te, §11.4 renk rolleri ve Segoe UI ile yeniden yazılır, yeni bağımlılık eklenmez (Tailwind/shadcn yok).

### [x] R3.0 · Ortak yay (spring) altyapısı — v1.5.1

- **Hedef:** Şu an her animasyon ayrı `cubic-bezier` kullanıyor. `src/design/motion.ts` + tokenlar: sertlik/sönüm değerleri tek yerde (§11.5: 380/28; şablonların değerleri farklıysa Saul karar verir), `prefers-reduced-motion` desteği. Sonraki bileşenler bunu kullanır.
- **Ajan:** Opus (altyapı) · **Test:** Oto: yay çözücü birim testi.
- **Yapılan:** `src/design/motion.ts` yayı (380/28) kapalı çözümle hesaplar ve CSS `linear()` eğrisine çevirir; `tokens.css`'te `--yay-egri`, `--yay-sure` (340 ms, %1 bandına oturma), `--yay-sure-kisa` (220 ms, aynı eğri). `prefers-reduced-motion`'da 120 ms `ease-out`. Ada, arama paneli ve baloncuk taşındı (Saul onayı); maskota dokunulmadı. Şablon değerleri kullanılmadı, şartnamedeki 380/28 esas alındı. Testler: çözücü, `tokens.css` ↔ `motion.ts` eşitliği, maskot dışında `cubic-bezier` kalmaması.

### [x] R3.0a · Aç/kapa anahtarı (Toggle switch) — v1.5.2

- **Yapılan:** `src/design/Toggle.tsx` + `toggle.css`: yerel onay kutusu (`role="switch"`), §11.4 rolleri, ortak yay, yüksek karşıtlık kipi. Ayarlar'daki 15 onay kutusu (12 öğe, biri 4 tetikle tekrarlanır) anahtar oldu. Studio listesi ve CSV penceresindeki seçim kutuları R3.1'e kaldı. **Ajan:** Opus (Saul kararı). **Test:** Oto: bileşen çıktısı, renk rolleri, Ayarlar'da düz onay kutusu kalmaması · tarayıcıda görsel kontrol (koyu tema, pasif durum, azaltılmış hareket).

### [x] R3.0b · Etiket girişi (Tag input) — v1.5.3

- **Yapılan:** `src/design/TagInput.tsx` + `tagInput.css` + saf `tagLogic.ts` (tr-TR'ye duyarsız tekrar denetimi). Enter/virgül/odaktan çıkınca ekleme, virgüllü yapıştırma, Backspace ile işaretle-sil, yaylı açılış/kapanış (yalnız yeni eklenenler), adlandırılmış kaldırma düğmesi. Eski `tag-chips-bar`/`inline-tag-input` stilleri kaldırıldı. **Ajan:** Opus (Saul kararı). **Test:** Oto: etiket mantığı (5), bileşen çıktısı (4) · tarayıcıda etkileşim denemesi (ekleme, tekrar, odaktan çıkma, Backspace, ×, yapıştırma).

### [x] R3.0c · Kenar çubuğu daraltma (Sidebar collapse) — v1.5.4

- **Yapılan:** Genişlik ve ok ortak yayla; yazı/sayılar DOM'da kalıp solar (`nav-text`, `nav-count`); simgeler 12 px sol boşlukla iki durumda da aynı yerde (ölçüldü: 20 px); daraltma düğmesi `aria-label` + `aria-expanded`, dar çubukta ortalı. Klasör başlığı, klasör ekleme kutusu, klasör silme düğmesi ve haftalık kart daralınca eskisi gibi gizlenir. Genişlik geçişi §11.5'teki transform/opacity kuralının istisnasıdır (önceden de vardı; Saul onayı). **Ajan:** Opus (Saul kararı). **Test:** Oto: 3 gerileme testi · tarayıcıda gerçek `studio.css` ile ölçüm ve görsel kontrol.

### [x] R3.0d · Yığın panel (Stack panel) — v1.5.5

- **Yer (Saul kararı):** ifade sürüm geçmişi. **Yapılan:** `src/design/StackPanel.tsx` + `stackPanel.css`: "Geçmiş" açılınca kartlar yığılı başlar, ortak yayla listeye dağılır; kapanırken yığılır ve kaybolur. Yığılıyken kartlar `inert`. Göreli gün + yerel saat, değişkenleri okunur önizleme, adlandırılmış kapatma düğmesi; 4+ sürümde kaydırma. Eski `history-inline-drawer` stilleri kaldırıldı. Öneri çiziminden fark: yığın, ayrı bir tıklama beklemeden açılışta dağılır (geri yükleme için iki tıklama gerekmesin). **Ajan:** Opus. **Test:** Oto: 4 bileşen testi · tarayıcıda açılış, dağılma, geri yükleme, kapanış denemesi.

### [x] R3.0e · Kısayollarda klavye tuşu görünümü (Kbd) — v1.5.6

- **Hedef:** `Ctrl+Alt+P` gibi düz yazılar yerine tuş biçiminde küçük kutucuklar (shadcn "Kbd" görünümü örnek alınır, kütüphane eklenmez): Yardım, Ayarlar › Kısayollar, komut paleti, ipuçları. Ortak `<Kbd>` / `<KbdGroup>` bileşeni; Windows adlandırması (Ctrl, Alt, Shift, Win, Boşluk, Enter ↵, Tab ⇥, oklar ←↑→↓), §11.4 renk rolleri.
- **Ajan:** Sonnet · Opus denetim. **Test:** Oto: kısayol metni → tuş listesi ayrıştırma · Elle.
- **Yapılan:** `src/design/Kbd.tsx` (`KbdGroup`, metin içi `ShortcutText`, `ShortcutField`) + `shortcutKeys.ts` + `kbd.css`. Yardım tablosu ve metinleri, Ayarlar › Kısayollar, ifade kısayolu alanı, arama düğmesi, komut paleti. `Ctrl+tıkla` gibi Türkçe kullanımlar düz yazı kalır. Fare ipuçları (`title`) düz yazı kalır, içine öğe konamaz. Ayarlar'daki kısayol alanındaki Tab tuzağı düzeltildi. **Ajan:** Opus. **Test:** Oto: ayrıştırma (4), bileşen (5) · tarayıcıda görünüm, tuş yakalama ve Tab.

### [x] R3.0f · Maskot: monitörler arası fırlatma + roket — v1.5.7

- **Hedef:** (1) Fırlatma fiziği tek monitörle sınırlı (`get_mascot_monitor_bounds` → `current_monitor`, Rust'ta `clamp_to_monitor`). Tüm monitörlerin birleşimi kullanılır; zemin, maskotun altındaki monitöre göre hesaplanır; monitörler arası boşluğa düşerse en yakın monitöre yerleşir; farklı DPI ölçekleri doğru çevrilir. (2) Fırlatma hızı, maskotu başka bir monitöre taşıyacak kadar yüksekse **`rocket` animasyonu**: sırtta küçük bir roket ve alev izi, uçuş boyunca. Çizim referanstaki gibi değil, Meetin tarzında: kalın koyu kontur, sade şekiller, yumuşak renkler. Maskot renkleri değişmez, roket bir aksesuardır. (3) Kısa "fışş" roket sesi, fırlatma sesi ayarına bağlı. `prefers-reduced-motion` açıkken roket yok.
- **Şartname:** §5.1.1 kataloğuna `rocket` satırı [K] olarak eklenir.
- **Ajan:** Opus (çoklu monitör fiziği, Rust konumlandırma) · Sonnet (roket SVG + CSS animasyonu, Opus denetimi). **Test:** Oto: monitör birleşimi, zemin ve geçiş fiziği · Elle: iki monitörde (%100/%150) yavaş ve hızlı fırlatma.
- **Yapılan:** Rust `get_mascot_monitor_bounds` yerine `get_mascot_monitor_layout`: bütün monitörlerin fiziksel dikdörtgeni ve ölçeği + pencerenin mantıksal boyutu. `throwPhysics.ts`: `stepThrowPhysicsMulti` (pencere merkezinin bulunduğu monitör; kenarın ötesinde pencereyi tamamen alan bitişik monitör varsa kenar duvar değil), monitör başına pencere boyutu (DPI), boşluktaki pencere en yakın monitöre; `predictCrossesMonitor` aynı fiziği önceden çalıştırıp roketi seçer. `rocket` animasyonu (roket gövdesi yün ile baş arasında, alev arkada, uçuş yönüne döner) ve Web Audio "fışş" sesi. Monitör düzeni alınamazsa atış yapılmaz, neden günlüğe yazılır. **Ajan:** Opus (roket çizimi dahil, Saul tercihi). Geçiş sürerken kenar kapanmaz, pencere iki monitörün ortak aralığında tutulur (geri sıçrama yok). **Test:** Oto: çoklu monitör fiziği (9; her adımda sıçrama olmadığı dahil), animasyon bayrakları, roket çizimi (3) · tarayıcıda roketin durağan çizimi 9 açıda, 150 ve 70 px'te (alev titremesi azaltılmış hareket açık olduğu için görülmedi). Elle (Saul): gerçek uygulamada ve iki monitörde deneme bekliyor.

### [~] R3.0g · Mikro animasyonlar ("UI Moments" tarzı) — Saul isteği

- **Hedef:** `gif/` klasöründeki 72 örneğin tarzında (sade, tek renk, yaylı) küçük etkileşim animasyonları. Kod kopyalanmaz, ortak yay altyapısı (R3.0) ve §11.4 renk rolleriyle yeniden yazılır. Hangisinin nerede kullanılacağı Saul ile birlikte seçilir; seçilenler bu maddeye alt adım olarak eklenir.
- **Ajan:** Sonnet (bileşen başına ayrı görev, sırayla) · Opus denetim.
- **Seçim (Saul, 2026-11-29, `gif/1.gif` = 04, `gif/2.gif` = 05):**
  - [x] Stagger Rows (05-26): klasör/görünüm değişince ifade satırları sırayla kayarak gelir.
  - [x] Cart Badge (05-11): ifade klasöre bırakılınca klasör sayısı zıplayarak artar.
  - [x] Code Shake (05-24): kısaltma çakışmasında kısaltma kutusu sallanır.
  - [x] Rubber Search (04-28): arama kutusu odaklanınca yaylı genişler.
  - [x] Copy Button (05-10): pano geçmişinde kopyala düğmesi tike dönüşür.
  - [x] Stretch Toggle (04-07): aç/kapa anahtarının topu kayarken esner.
  - [x] Hold to Confirm (05-28): "Çöp kutusunu boşalt" basılı tutularak onaylanır.
  - [x] Odometer (04-29): haftalık genişletme sayısı dönerek değişir.
  - Hepsi `prefers-reduced-motion` ile kapalı, ortak `--yay-*` belirteçleri.
- **İkinci seçim (Saul, 2026-11-29; ilk öneri listesinin kalanı):**
  - [x] Radial Menu (04-35): maskota sağ tık → Duraklat · Studio · Ses · Pota · Gizle · Çıkış koyunun çevresinde açılır. Pencere koyun ortada kalacak biçimde 300 px'e büyür (`open_mascot_radial`, ekran kenarında koyun yerinde kalır).
  - [x] Bell Toggle (04-23): Etkin/Durdu anahtarı geçişte zil gibi sallanır.
  - [x] Triple Pulse (05-22): "Etkin" iken dinliyor göstergesi.
  - [x] Three Dot Bounce (05-31): içe aktarma ve güncelleme kontrolünde yükleniyor.
  - [x] Align Switch (05-16): Sistem/Açık/Koyu ve diğer parçalı seçicilerde kayan seçim zemini.
  - [x] Notch Slider (05-19): yazı boyutu / saydamlık çentikli kaydırıcı. Yalnız ada saydamlığı (65–100, 5'lik çentik) kaydırıcıydı; yazı boyutu parçalı seçici, renk tonu sürekli tayf olduğu için değişmedi.
  - [x] Download Ring (04-21): güncelleme indirme ilerlemesi. Kurulu sürümde yüzde `update-download-progress` olayıyla (Opus, Rust `download_percent`); taşınabilir sürümde belirsiz dönen halka.
  - [x] Hold to Confirm: yedekten geri yükleme.
  - [x] Tada (05-35): "Kaydedildi" geri bildirimi.
  - [x] Copy Button: "Kopyasını oluştur" düğmesi.
  - [x] Depth Stack (04-16): sürüm geçmişi.
  - [x] Odometer + Leaf Tabs (04-22): İstatistik sayıları ve gün/hafta/ay sütunları. Yeni komut `get_usage_series` (Opus): son 14 gün / 12 hafta (Pazartesi) / 12 ay, yerel saat, boş dönem 0, yalnız sayı.
  - [x] Step Track + Checklist (05-33, 04-33): ilk açılış tanıtımı. Mevcut 3 adım aynen korundu; adım çubuğu, oklar, Atla; son adımda gerçek duruma bağlı yapılacaklar (ilk ifade, ilk genişletme, ilk klasör). Pencereye `role="dialog"`, odak tuzağı ve Esc eklendi.
  - **İkinci seçim testi:** Oto: r30gMoments2/3/4, r30gOnboarding, Rust `radial_window_origin`, `download_percent`, `bucketize_usage`. **Uygulamada denenmedi.**
- **Yapılan (v1.5.25, Sonnet · Opus denetim):** `src/studio/microMotion.ts` (saf mantık), `useShake.ts`, `src/studio/moments.css` + `src/design/moments.css`, `HoldButton.tsx`, `Odometer.tsx`; Toggle'a esneme. Çöp boşaltmada önceden onay yoktu, doğrudan tıklamaydı; şimdi ~1,2 sn basılı tutma (Enter/Boşluk da). Arama kutusu yalnız klavye odağında esner (tıklama komut paletini hemen açtığı için). Satır sıralı girişi ilk açılışta değil, görünüm/klasör değişince oynar; ilk 12 satır kademeli.
  - **Test:** Oto: r30gMoments (16) + renk taraması. **Uygulamada denenmedi** (Saul isteği: kalan işler bitince toplu deneme).

### [x] R3.1 · İfade listesi — v1.5.8

- **Hedef:** Onay kutuları kaldırılır; `Ctrl`/`Shift` + tık çoklu seçim; ifadeler klasörlere sürükle-bırak; anlamsız simgeler çıkar; toplu işlemler sağ tık menüsünde.
- **Ajan:** Sonnet · Opus denetim. **Test:** Oto: seçim mantığı · Elle.
- **Yapılan:** `src/studio/listSelection.ts`: Windows Gezgini seçimi (tık açar ve çapa olur; Ctrl+tık açık satırdan başlayıp ekler/çıkarır; Shift+tık çapadan aralık, Ctrl+Shift ekler), sağ tık ve sürüklemenin seçime uygulanması, görünmeyen satırların seçimden düşmesi. Satır onay kutuları ve "‹" düğmesi kaldırıldı; toplu düğme şeridi yerine "N seçili" + temizle. Sağ tık menüsü seçime uygulanır (taşı, kopyala, klasörden çıkar, .mee/CSV, sil); klasörden çıkarmada artık hata gösterilir. Ctrl+A / Esc (yazı alanı dışında). Açık satır sol çizgiyle, seçilenler zeminle ayrılır. Satır ipucu `tr.json`'a taşındı. Klasöre sürükle-bırak zaten vardı, seçimle çalışır. CSV içe aktarma penceresindeki onay kutuları içe aktarılacak satırları seçtiği için kaldı. **Ajan:** Opus. **Test:** Oto: seçim mantığı (6), arayüz kaynak denetimi · tarayıcıda sahte veriyle Ctrl/Shift+tık, sağ tıkla toplu taşıma, Esc, Ctrl+A (yazı alanında etkisiz). Sürükle-bırak tarayıcıda denenmedi. Elle (Saul): gerçek uygulamada deneme.

### [x] R3.1a · Kaydet sonrası boş form ve ifade kopyalama — v1.5.9

- **Hedef:** "Yeni ifade" kaydedilince form boşalır, sıradaki ifade hemen yazılabilir (kaydedilen listede seçili görünür). İfade formunda "Kopyasını oluştur" simge düğmesi (ipuçlu): içerik, etiketler, klasör ve kurallar kopyalanır, kısaltma boş ya da çakışmasız öneriyle gelir.
- **Ajan:** Sonnet · Opus denetim (kısaltma çakışması, DB). **Test:** Oto: kopya oluşturma · Elle.
- **Yapılan:** "Yeni ifade" ile açılan form oturumu izlenir; otomatik kayıt kimlik verse de Kaydet'e basılınca form boşalır, kaydedilen satır listede seçili kalır. Var olan ifadede Kaydet eskisi gibi formu açık tutar. `src/studio/phraseCopy.ts`: Rust `normalize_abbr` ile aynı karşılaştırma (tr-TR küçük harf, ayar açıksa aksan katlama), sondaki sayıyı artıran çakışmasız kısaltma. Kopya simge düğmesi (ipuçlu, `aria-label`): önce asıl ifadedeki kaydedilmemiş değişiklik kaydedilir; kopya içerik, etiket, klasör ve kuralları alır, açıklamaya "(kopya)" eklenir, kısayol tuşu boş kalır; otomatik kayıtla oluşur. **Ajan:** Opus. **Test:** Oto: kısaltma önerisi (4) · tarayıcıda sahte veriyle yeni ifade kaydı (form boşaldı, tek kayıt, liste seçimi) ve kopya (kısaltma, açıklama, klasör, etiket, kurallar). Elle (Saul): gerçek uygulamada deneme.

### [x] R3.2 · Düzenleyici başlığı ve alan düzeni — v1.5.10

- **Hedef:** Seçimde üstte çıkan bilgi yazıları kaldırılır; kısayol ile klasör alanı ayrılır (A2); kural haplarında "sadece/hariç" görünür (A3).
- **Ajan:** Sonnet · Opus denetim. **Test:** Elle.
- **Yapılan:** "Seçimde üstte çıkan bilgi yazıları": işlem bildirimleri üst şeritten düzeni kaydırmayan, 2,6 sn'de kaybolan alttaki bildirime taşındı (`role="status"`); hata şeridi kalır, kapatma düğmesi eklendi; "Otomatik kaydedildi" yazısı simge + ipucu oldu. A2: klasör seçimi kendi alanına ayrıldı (seçim + klasör hapları). A3: kural haplarında "Yalnız / Hariç" türü renkle ayrılmış yazı; "Sadece/Hariç kuralları:" etiketi kaldırıldı. `list_running_apps` hatası artık gösteriliyor. Liste satırı kenarındaki kırmızı çizgi (kaydırma silme düğmesi kesirli genişlikte görünüyordu) giderildi. **Ajan:** Opus. **Test:** Oto: düzen kaynak denetimi (4) · tarayıcıda sahte veriyle alan düzeni, kural hapları, bildirimin çıkıp kaybolması ve düzenin kaymaması. Elle (Saul): gerçek uygulamada deneme.

### [x] R3.3 · Değişken hapları satır içi — v1.5.11

- **Hedef:** Düzenleyicide `{…}` ham yazısı görünmez, haplar metnin içindedir; listede `[Tarih (uzun)]` yerine okunur önizleme (A1).
- **Ajan:** Sonnet · Opus denetim. **Test:** Oto: HTML ↔ hap gidiş-dönüş · Elle.
- **Yapılan:** `src/studio/varTokens.ts`: Rust `vars` sözdizimiyle aynı değişken tanıma (tanınmayan `{…}` düz kalır), `pillifyHtml` / `unpillHtml` (hap yalnız gösterimde; `data-var` ham değeri taşır, kayıttan önce geri çevrilir). `RichEditor`: yükleme, değişken menüsü, yapıştırma ve biçim temizlemede hap; yazarken imleçten önce tamamlanan değişken hapa döner; kopyala/kes ham yazıyı (düz + HTML) panoya koyar. Düzenleyici altındaki ayrı önizleme şeridi kaldırıldı. `VarPreview`: liste, klasör görünümü ve sürüm geçmişi önizlemesinde küçük hap; `StackPanel.preview` artık düğüm alabilir. **Ajan:** Opus. **Test:** Oto: tanıma, parçalama, HTML gidiş-dönüş (düz + zengin), imleç önü değişken, kaynak denetimi (7) · tarayıcıda sahte veriyle yükleme (kayıt tetiklenmedi), elle `{imleç}` yazma, menüden ekleme, Backspace ile hap silme, liste önizlemesi. Kopyala/kes tarayıcıda denenmedi. Elle (Saul): gerçek uygulamada deneme.

### [x] R3.4 · Dışa aktarma ve bağlam menüleri — v1.5.12

- **Hedef:** Tek "Dışa aktar…" girişi + biçim seçme penceresi (renkli/renksiz seçenek kalkar).
- **Ajan:** Sonnet. **Test:** Elle.
- **Yapılan:** `src/studio/ExportDialog.tsx`: kapsam (kitaplık / alt küme) + biçim seçimi (tek seçimli, açıklamalı, ilk seçeneğe odak, Esc ve dışarı tıklayınca kapanır, `role="dialog"`). `StudioView`: iki ayrı indirme işlevi tek `runExport` akışında birleşti; Daha fazla menüsü (3 giriş), liste açılır menüsü (3 giriş → simge düğme), ifade sağ tıkı (2 giriş, seçime uygulanır) ve klasör sağ tıkı (2 giriş) tek girişe indi; dosya adında Windows'ta yasak karakterler atılır; başarıda dosya adıyla bildirim. Ayarlar'daki .mee/CSV düğmeleri tek "Dışa aktar…" oldu (SQLite "Şimdi yedekle" ayrı kalır). "Renkli/renksiz" seçeneği kodda artık yoktu; kaldırılacak bir şey bulunmadı. **Ajan:** Opus. **Test:** Oto: pencere çıktısı ve menü kaynak denetimi (2) · tarayıcıda sahte veriyle liste → CSV dışa aktarma (doğru komut, dosya adı, bildirim; indirme tetiklenmeden), üst menüden kitaplık kapsamı, Esc ile kapanma. Elle (Saul): gerçek uygulamada dosyanın kaydedilmesi.

### [x] R3.5 · Görünüm sayfası ve renk kuralı — v1.5.13

- **Hedef:** "Sistemle uyumlu" seçiliyken renk denetimleri pasif (A4); bileşenlerdeki sabit renkler role taşınır (A5).
- **Ajan:** Sonnet. **Test:** Oto: sabit renk taraması · Elle.
- **Yapılan:** A4: vurgu denetimleri bir `fieldset` içinde; "Sistemle uyumlu" seçiliyken `disabled` (soluk, `not-allowed`), değerler Windows vurgu rengini gösterir. A5: 27 sabit renk taşındı. Gölgeler (`--golge-1…5`), modal perdesi (`--perde`) ve ton şeridi (`--ton-seridi`) `tokens.css`'te; basket potası çizimi maskot gibi sabit oyun renkleri olarak `--pota-*` ve `--koyun-komur` kullanır. Varsayılan vurgu `DEFAULT_ACCENT_HEX`'ten, ölçek hücresi yazı rengi `pickOnAccentText`'ten gelir. Gölge değerleri beşe indirildi (en yakın değere yuvarlandı). Yeni test, maskot, palet üretici ve `tokens.css` dışındaki bütün `ts/tsx/css` dosyalarında sabit renk arar. **Ajan:** Opus. **Test:** Oto: sabit renk taraması (1) · tarayıcıda sahte veriyle Görünüm: sistem kaynağında denetimler pasif ve sistem rengi, özel kaynakta etkin. Elle (Saul): açık/koyu temada genel görünüm.

### [ ] R3.6 · R3 kabul — v1.6.0 · **Ajan:** Saul · Opus.

---

## R4 · Bakım → v1.7.0

### [x] R4.1 · `lib.rs` komutlarını modüllere böl — Opus

- **Yapılan:** 82 `#[tauri::command]` işlevi `src-tauri/src/commands/` altında 15 modüle taşındı (engine, settings, appearance, shortcuts, diagnostics, clipboard, update, backup, phrases, folders, import_export, mascot, island, hoop). `lib.rs` 2277 → 589 satır: modül bildirimleri, ortak durum türleri, `run()` ve tek `generate_handler!` listesi. Komut adları, argüman ve dönüş türleri aynı; gövdeler satır satır taşındı (yalnız görünürlük ve rustfmt satır kırılımı). **Ajan:** Ayrı çalışma kopyasında alt ajan (Opus) · ana oturum denetimi. **Test:** komut adı listesi önce/sonra birebir aynı (82) · `cargo clippy --all-targets -D warnings` temiz · `cargo test` 116 + 2 + 7 geçti (öncekiyle aynı).

### [x] R4.2 · `StudioView.tsx` ve `MascotIslandApp.tsx`'i bileşenlere böl — v1.5.14

- Davranış değişmez; her bölme mevcut testler + elle duman testiyle doğrulanır.
- **Yapılan:** İki dosya, iki ayrı çalışma kopyasında paralel alt ajanla (Opus) bölündü; ana oturum denetledi ve sırayla ana dala aldı. `StudioView.tsx` 2850 → 666 satır: `useStudioEditor` (veri + düzenleyici döngüsü), `useStudioShortcuts`, `studioHelpers`, `studioExport`, `StudioTopbar`, `StudioBanners`, `StudioSidebar`, `StudioPhraseList`, `StudioSideViews`, `StudioEditor`, `StudioEditorFields`, `StudioRules`, `StudioContextMenu`; bütün durum StudioView'da ya da onun kancalarında (ayarlar/yardım sayfasına geçişte sıfırlanmasın). `MascotIslandApp.tsx` 1729 → 347 satır: `useThrowLoop`, `useMascotPointer`, `useIslandEvents`, `IslandPanel`, `SearchIsland`, `AddIsland`, `FillIsland`, `IslandPills`, `MascotMenu`, `islandTypes`; görünümler bileşen değil işlev (kip değişiminde koyun SVG'si yeniden kurulmasın, animasyon baştan başlamasın). Kaynak metni okuyan 6 test bölünmüş dosyaların birleşimini okuyacak biçimde uyarlandı (iddialar korunuyor). Ayrıca: kalan `.catch(() => {})` ve boş `catch` blokları ya kullanıcıya hata gösterir ya da `reportCaughtError` ile günlüğe yazar (yalnız içerik değil hata iletisi); kenar çubuğu klasör ipucu `tr.json`'a taşındı; yeni test gerekçesiz boş `.catch` arar. **Test:** `tsc` temiz · Vitest 116 · `vite build` · bölünmeden önce ve sonra `invoke` komut adları, `t()` anahtarları, sınıf adları, olay adları ve zamanlayıcı sayıları birebir karşılaştırıldı · tarayıcıda sahte veriyle liste seçimi, sağ tık, dışa aktarma (üç giriş), kopya, kenar çubuğu daraltma, Ayarlar › Görünüm ve geri dönüş. Maskot adası tarayıcıda denenmedi (Tauri penceresi gerektirir). Elle (Saul): gerçek uygulamada genel duman testi.

### [x] R4.3 · Elle denemede bulunan hatalar, otomatik kayıt iptal — v1.5.15

- **Kaynak:** Kurulu v1.5.14'ün elle denemesi (Opus, bilgisayar kullanımı) ve Saul kararı: otomatik kayıt iptal.
- **Yapılan:** `useStudioEditor` 650 ms zamanlayıcısı kaldırıldı; `isDirty`, `guardUnsaved` (`requestEdit`, `requestNewDraft`, kopya ve adadan gelen yeni taslak), `UnsavedChangesDialog` (Kaydet / Kaydetme / Geri dön), Ctrl+S, alan altı hata (`fieldErrors`, çakışan kısaltma sunucu iletisinden okunur), Vazgeç = geri al. "⋯", harf modu ve sağ tık menüleri Esc ve Ctrl+K ile kapanır (`closeMenus`); yeni klasör alanı Esc/blur ile kapanır; aramada sonuç yoksa ayrı boş durum; kısaltmada `spellCheck={false}`; Kaydet çubuğu `position: sticky`; hata uyarısı `position: fixed`. Çift yedek: çıkışta (`quit_app`, tepsi Çıkış) ve güncelleme öncesi ayrı yedek kaldırıldı, tek yedek `record_shutdown`'da. İkinci örnek: `instance.rs` adlandırılmış mutex (`Local\com.meetin.app.session`); alınamazsa günlük açılmaz. **Test:** `tsc` temiz · Vitest 126 (yeni `manualSave.test.ts`) · `cargo clippy -D warnings` temiz · `cargo test` (yeni kilit testi) · gerçek uygulamada (dev): boş kayıtta alan altı uyarı, çakışan kısaltma iletisi, yazarken kayıt olmaması, geçişte soru (Esc kalır, Kaydet kaydedip geçer), Vazgeç geri alır, "⋯" ve klasör alanı Esc, sonuçsuz arama, ikinci başlatmada günlüğe satır düşmemesi. Denenmedi: tepsiden çıkış ve güncelleme sırasında tek yedek (gerçek çıkış/güncelleme gerektirir).

### [x] R4.4 · Elle deneme sonrası tasarım kararları (Saul anketi, 2026-11-28) — v1.5.16

- **Kararlar ve yapılacaklar:**
  - Üst çubuktaki "Etkin" rozeti açık bir aç/kapa anahtarına dönüşür; duraklatınca bildirim çıkar.
  - Ayarlar düğmesi her zaman **Genel** ile açılır (şu an Görünüm).
  - Pano Geçmişi, İstatistik ve Çöp Kutusu orta + sağ sütunu birlikte kullanır (boş sağ panel kalkar).
  - İçe aktarma tek "İçe aktar…" penceresi olur (biçim dosyadan anlaşılır); komut paletine içe ve dışa aktarma eklenir.
  - Ayarlar: Güncelleme ve Dil, Genel'e katılır; Dil seçimi tek denetime iner; Maskot sayfasındaki "Göster/Gizle" ve "Potayı Aç/Kapat" durumu gösteren anahtar olur.
  - Pencere dar olunca kenar çubuğu kendiliğinden daralır; silme bildiriminde "Geri al" olur; pencere açılışta ekranın çalışma alanına sığdırılır (görev çubuğunun arkasına taşmaz).
  - Pano Geçmişi satır düğmeleri üzerine gelince çıkar; üç harf düğmesi tek menüde toplanır.
  - Maskot: Maskot ayarlarına "Tam ekranda gizle" anahtarı (varsayılan **kapalı**); kapalıyken maskot her zaman üstte kalır. Şartname §1 ve §3 (satır 38 ve 171) buna göre güncellenir.
- **Değişmeyenler:** Vurgu rengi Windows'u izlemeye devam eder; ifade formundaki alan sırası (Açıklama → İçerik → Kısaltma) kalır.
- **Kurulmayan:** `@shadcn/lint` (yalnız Tailwind v4 projeleri için; Meetin Tailwind ve ESLint kullanmıyor, renk kuralını `colorRoles.test.ts` denetliyor).
- **Ajan:** Sonnet (tek bileşen işleri, sırayla) · Opus (maskot gizlenme ayarı Rust tarafı, denetim). Uygulamada işler birbirine bağlı ve kısa olduğundan hepsini Opus (ana oturum) yaptı.
- **Yapılan:** `StudioTopbar` durum rozeti yerine `Toggle` (`engine-switch`); `handleTogglePause` bildirimi. Ayarlar: varsayılan ve `openSettings` "general"; Güncelleme (`#settings-update`) ve Dil Genel içinde alt başlık; dil yalnız bölümlü denetim; maskot/pota `Toggle` + `get_mascot_toggle_state`; "Ayar kaydedildi" sabit konumlu kısa bildirim. Tek içe aktarma girişi (gizli dosya girdisi; .csv → `CsvImportModal initialFile`, diğerleri `parse_import_file_cmd`); palete `cmd-import`/`cmd-export`. `is-wide-view` (Pano/İstatistik/Çöp, düzenleyici gizli); geniş görünüme geçiş `guardUnsaved`'dan geçer (`selectView`), yeni taslak açan her giriş listeye döner (`requestNewDraftVisible`, adadan gelen taslak); soruda "Kaydetme" artık değişikliği geri alır (taslağı değiştirmeyen geçişte soru tekrarlanmıyordu). Pano satırı: `.clip-actions` üzerine gelince, `caseMenuId` menüsü. `NARROW_SIDEBAR_PX` (960) altında kendiliğinden daralma; kendiliğinden daralma tercih olarak kaydedilmez. Silme sonrası `restore_phrase` ile "Geri al" (6 sn). `tray.rs` `fit_main_window_to_work_area` (açılış ve pencere gösterme). Rust: `hide_in_fullscreen` (`mascot_hide_fullscreen`, varsayılan kapalı), `set_mascot_hide_fullscreen`; ortam izleyici ayar kapalıyken tam ekranı sormaz. Şartname §1 ve §3 güncellendi. Artık kullanılmayan 8 metin anahtarı silindi; yardım metni güncellendi. **Test:** `tsc` temiz · Vitest 138 (yeni `r44Layout.test.ts`; `manualSave.test.ts`'e "Kaydetme geri alır" denetimi) · `vite build` · `cargo clippy --all-targets -D warnings` temiz · `cargo test` 122 + 2 + 7 (yeni: pencere sığdırma ×4, tam ekran ayarı) · gerçek uygulamada (dev): anahtarla duraklat/sürdür ve bildirim, dar pencerede daralma ve genişleyince geri gelme, test ifadesi oluştur → sil → Geri al, Pano tam genişlik + üzerine gelince düğmeler + "Aa" menüsü ve Esc, Ayarlar Genel ile açılır, Maskot ve pota anahtarları (aç/kapat, durum doğru), Çöp ve İstatistik tam genişlik, kaydedilmemiş değişiklikle Pano/Çöp'e geçişte soru ve "Kaydetme" sonrası tekrar sorulmaması, İstatistik'ten "Yeni İfade" listeye dönüp taslak açar, Ctrl+K'da İçe/Dışa aktar (Dışa aktar penceresi açıldı), "Ayar kaydedildi" sayfayı kaydırmıyor, "Tam ekranda gizle" açılınca maskot gizlendi (Claude penceresi tam ekran sayıldı), kapatınca geri geldi, "⋯" menüsünde tek İçe aktar. Saul'un ekran görüntüsünden ek (dar pencerede üst üste binme): liste sütunu `clamp(240px, 28vw, 360px)`, düzenleyicide `container-type: inline-size` ve 460 px altında tek sütun, başlık `min-width: 0`, liste başlığı ve arama/sıralama satırı kırılmıyor; Ayarlar simgesi dişli, dışa aktarma simgesi kutudan çıkan ok; "Harf Uyumu" kısa adı. Gerçek uygulamada 740 ve 1000 px genişlikte denendi. Denenmedi: içe aktarma dosya penceresinden gerçek dosya seçimi, çoklu seçimle silip Geri al (tekli ile aynı kod yolu), maskotu kısayol/tepsiden gizleyince Ayarlar anahtarının izlemesi, başka monitörde sığdırma. Not: dev deneme Saul'un gerçek veri klasöründe yapıldı; "grtst" deneme ifadesi çöp kutusunda, deneme metni pano geçmişinde.

### [x] R4.5 · unslop denetimi: arayüz cilası (Saul anketi, 2026-11-28) — v1.5.17

- **Kaynak:** unslop becerisiyle denetim (hafif iz; cilalama kipi: renk düzeni, yerleşim ve maskot korunur).
- **Yön:** Ürün: Türkçe yazanlara her programda kısaltmayı metne çeviren Windows aracı. Karakter: yardımsever, derli toplu, biraz yaramaz. Dünya: Windows 11 masaüstü ve klavye. Anlar: maskot ve ada; Studio'da kısaltma çipi ve içerik. İmza: kısaltma her yerde tuş görünümünde.
- **Kararlar (hepsi önerilen):** Denetimdeki 1–9 düzeltilir · etiket ve düğmelerde cümle düzeni ("Kullanıcı adı", "Kural ekle") · kısaltma her yerde tuş görünümü · arama kutusu yazısı "Ara".
- **Yapılacaklar:** (1) 700 kalınlıklar 600/500'e · (2) cümle düzeni · (3) vurgu yalnız ana eylem, seçim ve anahtarlarda; yazı düğmeleri ve etiketler nötr · (4) "+", "←", "✓" yazı karakterleri yerine tek çizgi simge seti · (5) arama yazısı "Ara" · (6) bildirimde ünlem yok ("SÜPER BASKET!" oyun olarak kalır) · (7) Görünüm önizlemesinde gradyan yok · (8) koyu tema yedek vurgusu mor yerine Windows mavisi · (9) adada önizleme metni iki kez yazılmaz.
- **Dokunulmayanlar:** Maskot animasyonları, yaylı hareket eğrisi (§11.5 [K]), renk seçicideki ton şeridi.
- **Ajan:** Opus (ana oturum; aynı CSS ve metin dosyaları, sırayla).
- **Yapılan:** `tokens.css`: başlıklar 600, arayüz `strong`/`b` 600 (contenteditable hariç); CSS'teki 700/800 değerleri 600/500 (yalnız basket oyununun skor ve "SÜPER BASKET!" yazısı kaldı). `tr.json`/`en.json`: 80'e yakın etiket cümle düzenine (harf düzeni örnekleri, tuş adları ve özel adlar korundu), arama yazısı "Ara", ünlemler kaldırıldı, kullanılmayan 3 anahtar silindi. Yeni `src/design/Icon.tsx` (plus, arrowLeft, check; 16 px, 1.5 çizgi), 11 yerde yazı karakterinin yerine. `.link-btn` ve `.badge` nötr, `.rule-kind` metin rengi; Görünüm önizlemesi düz zemin; koyu tema yedek vurgusu #60cdff. `.abbr-chip` tuş görünümü `tokens.css`'e taşındı (ada penceresi studio.css yüklemiyordu), seçili satırda nötr; ada sonuç listesi ve "Tab" işareti aynı aileden. Ada önizlemesinde içerikle aynı açıklama gizlenir. Ayarlar'da sürüm yüklenmeden "v1.1.0" yazan yedek değer kaldırıldı. **Test:** `tsc` temiz · Vitest 149 (yeni `r45Unslop.test.ts`: kalınlık taraması, cümle düzeni, ünlem, simge karakterleri, nötr renkler, gradyan/mor, tuş görünümü, ada tekrarı) · gerçek uygulamada (dev): Studio, Ayarlar › Genel ve Görünüm, ada. Öneri olarak bırakılan: Studio listesinde de açıklama içerikle aynıysa ikinci satır tekrar ediyor.

### [x] R4.6 · Kısaltmalar bir süre sonra genişlemiyor (arkadaş günlüğü, v1.5.7) — v1.5.18

- **Kaynak:** Saul'un arkadaşının günlüğü: kısaltmalar bir süre sonra genişlemiyor, yeniden başlatınca düzeliyor (Saul: "kısaltmalar genişlemiyor"). Günlükte onlarca `hook.stalled` → `hook.reinstalled ok=true`, ardından aynı düşüş tekrar; sık `app.previous_session_unclean` (zorla kapatma).
- **Şüphe:** Odak değişince `meetin-focus` iş parçacığı UIA ile "parola kutusu mu" diye sorar; sonuç gelene kadar durum `Unknown` ve kanca her tuşu geçirir. Yanıt vermeyen bir programda UIA çağrısı uzun süre ya da hiç dönmezse durum `Unknown`'da kalır, genişletme yeniden başlatmaya kadar durur.
- **Yapılacaklar:** (1) Teşhis günlüğü (tuş içermez): odak sorgusu süresi ve takılması, genişletmenin neden atlandığı (sayaçlar `hook.stats`'a). (2) UIA zaman sınırı (`IUIAutomation2` bağlantı/işlem süresi); `Unknown` belirli bir süreyi aşarsa `Normal` sayılır (genişletme anındaki ikinci parola denetimi sürer). (3) Takılan sorgu yeni iş parçacığıyla aşılır. (4) Nöbetçinin yanlış alarmları (kilit ekranı, güvenli masaüstü) ayıklanır. (5) Arkadaştan v1.5.18 ile yeni günlük.
- **Ajan:** Opus (kanca, UIA). **Test:** Oto: zaman aşımı durum makinesi · Elle: yanıt vermeyen pencere benzetimiyle.
- **Yapılan (Opus):**
  - **Bir neden doğrulandı.** Gerçekten donan pencereyle (UI iş parçacığı yerel `Sleep`, `Responding=False`), aynı adımlarla:
    - v1.5.17'de "zqx" Not Defteri'nde hiç genişlemedi (kısaltma olduğu gibi kaldı).
    - v1.5.18 geliştirme sürümünde 8 denemenin 8'inde genişleme tetiklendi (kısaltma silindi).
    - Geliştirme sürümü denemelerinde donmuş pencerenin odakta olduğu PID ile ayrıca doğrulanmadı.
    - Arkadaşın günlüğündeki `hook.stalled` → `reinstalled` deseni bu nedenle açıklanmıyor (bkz. Kalan).
  - **Odak sorgusu süre sınırlı.** `hook/probe.rs` `TimedProbe` sorguyu ayrı iş parçacığında yapar:
    - Süre 500 ms (genişletme anında 400 ms).
    - Takılan iş parçacığı bırakılır; en çok 4 takılı iş parçacığı tutulur.
    - Kurulum (COM, UIA) süreye sayılmaz; ayrı 3 sn sınırı var.
    - `IUIAutomation2` bağlantı ve işlem süreleri 1 sn / 2 sn.
  - **Süre dolunca odak durumu.** Durum o odak için `Unknown` kalır (tuşa dokunulmaz). Geç yanıt gelir ve odak değişmemişse uygulanır; yavaş açılan parola kutusu da sonradan tanınır. Takılı iş parçacığı sınırında eski kural geçerli: bilinmiyorsa parola değil.
  - **Meetin'in kendi penceresi sorulmaz.** Arayüzünde parola alanı yok; kendi UI iş parçacığı meşgulken boşuna beklenmesin. (Açılıştaki tek `uia.timeout` bundan değil, Chromium'dan çıktı.)
  - **Nöbetçi düzeltmesi.** Giriş güvenli masaüstündeyse (kilit, UAC) "düşme" sayılmaz.
  - **Yapıştırma.** Ctrl+V basış/bırakış ayrı gönderilir, arada 30 ms.
    - Önce: donmuş program varken Not Defteri'nde yapıştırma her denemede başarısızdı ("v" ya da boş).
    - Sonra: 7 denemede 4 başarılı, 3 başarısız (1 "v", 2 boş; birinde önceki Enter da kayboldu).
    - Başarısız olunca yazılan kısaltma silinmiş, metin gelmemiş olur.
  - **Günlük (yalnız sayı).**
    - `uia.timeout`: dakikada en çok bir.
    - `clipboard.not_rendered`: hedef panoyu okumadı.
    - `hook.health`: 30 dakikada bir.
    - `hook.stats` ek alanları: `uia_timeouts`, `uia_stuck`, `unknown_focus_skips`, `reinstalls`.
    - Program adı yazılmaz.
  - **Otomatik test:** 6 probe testi; cargo 128 + 2 + 7, clippy `-D warnings` temiz.
- **Kalan:**
  - Donmuş program varken pano yoluyla yapıştırmada ara sıra "v" ya da boş sonuç; kısa düz metin (SendInput) yolu etkilenmez. Neden henüz bilinmiyor (hedef V'yi işlerken Ctrl bırakılmış görünüyor). Arkadaşın v1.5.18 günlüğündeki `clipboard.not_rendered` sayısına göre ele alınacak.
  - Chromium tabanlı programlarda (Claude, tarayıcılar) erişilebilirlik ağacı ilk istekte kurulduğu için ilk sorgu 500 ms'yi aşabiliyor; `uia.timeout` bir kez yazılır, geç yanıt uygulanır.
  - **Kısa düz metin yolu (SendInput) gerçek ortamda denenmedi.** Not Defteri pano yolunu kullanıyor. Elle test: donmuş bir program açıkken Not Defteri dışında bir düzenleyicide (ör. Notepad++, Word) kısaltma yaz.
  - **Açıklanmayan kanca düşmeleri.** Bu oturumda da `hook.stalled` → `reinstalled` görüldü (v1.5.17'de 54 sn, yeni kodda 96 sn). Odak sorgusu bunu açıklamıyor; kanca yeniden kuruluyor ama neden düştüğü bilinmiyor.
  - **Takılı iş parçacığı sınırı.** Donmuş pencereye arka arkaya 4 kez geçilirse sınıra ulaşılır; o sürede iki parola denetimi de "parola değil" sayar. `uia_stuck`'ın sonradan 0'a döndüğü gerçek ortamda doğrulanmadı.
  - **Arkadaştan v1.5.18 ile yeni günlük.** `hook.health` satırlarında `uia_stuck`, `unknown_focus_skips`, `reinstalls`; ayrıca `clipboard.not_rendered`. Tarayıcılar tek başına `uia.timeout` yazdırabilir, tek başına kanıt değildir.

### [x] R4.7 · Küçük istekler — v1.5.19

- Tek çarpma sesi: `universfield-impact-thud-291047.mp3` kaldırılır.
- İfade listesi başlığındaki dışa aktar simgesi kaldırılır (Dışa aktar menüde ve paletinde kalır).
- Arayüz yazıları fareyle seçilemez (`user-select: none`); yalnız giriş alanları, düzenleyici ve ifade içeriği seçilebilir.
- Liste satırında harf uyumu rozeti (ifadenin modu küçük tuş simgesiyle).
- Listede açıklama içeriğin ilk satırıyla aynıysa ikinci satır tekrar etmez (R4.5 önerisi).
- Klasör renk seçicisinde renk örnekleri boş görünüyor (Saul) — düzeltilir.
- **Ajan:** Sonnet (arayüz) · Opus denetim.
- **Yapılan (Opus; iş kısa olduğu için ajan kullanılmadı):**
  - **Renk seçici:** Menünün `.dropdown-menu button` kuralı arka planı saydam, yazı rengini metin rengi yapıyordu; örnekler boş, görünen tek halka seçili rengin çerçevesiydi. Örnek artık `currentColor` ile boyanıyor, ton menü içinde yeniden veriliyor. Her renge ad ve ipucu eklendi (Mavi, Mor…). Uygulamada denendi: 8 renk görünüyor, mor seçildi, maviye geri alındı.
  - **Ses:** Fazladan çarpma sesi dosyasıyla birlikte kaldırıldı; duvara çarpmada tek ses.
  - **Liste başlığı:** Dışa aktar simgesi kaldırıldı. Klasör, seçim ve tüm kitaplık dışa aktarma menülerde kalıyor; arama sonucunu dışa aktarma artık yok.
  - **Seçilemeyen yazı:** `body` seçilemez; giriş alanları ve düzenleyici seçilebilir. Uygulamada denendi: listede sürükleme seçim yapmıyor, düzenleyicide çift tık kelime seçiyor.
  - **Liste satırı:** Harf uyumu rozeti (Aa / A= / AA, ipucuyla). İçerik başlıkla aynı başlıyorsa ikinci satır gösterilmiyor.
  - **R4.6 düzeltmesi:** v1.5.18'de süre dolan UIA iş parçacığı atılıp yenisi kuruluyordu. Yeni istemcinin Chromium tabanlı programlara ilk sorusu yavaş olduğundan süre aşımı kendini besliyordu (kurulu v1.5.18 ~40 dakikada 146 `uia.timeout`). Sonunda dönen iş parçacığı artık yedeğe alınıp yeniden kullanılıyor. Geliştirme sürümünde ilk ~10 dakikada açılıştaki 1 kayıt dışında `uia.timeout` görülmedi (kullanım farklı, kesin karşılaştırma değil).
  - **Test:** `r47Small.test.ts`; probe'a yeniden kullanım testi. Vitest 154, cargo 129 + 2 + 7, clippy temiz.

### [x] R4.8 · Toplu harf uyumu — v1.5.20

- Sağ tık › Harf uyumu › (üç mod) seçili ifadelerin hepsine uygulanır; tek işlemde, sürüm geçmişine yazılır, bildirimde "Geri al".
- **Ajan:** Opus (DB toplu güncelleme).
- **Yapılan (Opus):**
  - `set_phrases_case_mode` tek işlemde (transaction) yazar ve önceki modları döndürür. "Geri al" aynı komutla eski modları geri yazar. Biri bulunamazsa hiçbiri değişmez. Ardından eşleştirici yenilenir.
  - **Sürüm geçmişi [Ö]:** Sürüm tablosu harf uyumunu saklamıyor (yalnız kısaltma, içerik, açıklama). Oraya yazılan kayıt geri yüklendiğinde modu geri getirmezdi; geri dönüş yolu bildirimdeki "Geri al".
  - **Sağ tık menüsü:** "Harf uyumu" başlığı altında üç mod (simge + ad, ipucunda açıklama). Seçimin hepsi o moddaysa işaretli.
  - **Açık düzenleyici:** Açık ifade değişikliğe dahilse düzenleyici eşitlenir; kaydedilmemiş değişiklik varsa yalnız bu alan güncellenir. Eski modla kaydedip toplu değişikliği ezmez.
  - **Geri al:** Silme ve harf uyumu aynı "Geri al" akışını kullanıyor.
  - **Yan etki:** Değişen ifadelerin "son düzenleme" zamanı güncellenir; "Son düzenlenen" sıralamasında üste çıkar.
  - **Uygulamada denendi:** 2 ifade seçildi, Aa yapıldı (satır rozetleri ve açık düzenleyici değişti, kaydedilmemiş değişiklik oluşmadı), "Geri al" ile A='ya döndü. Silme + "Geri al" da çalışıyor. Yeni modla yazarak genişletme denenmedi (eşleştirici her değişiklikte yenileniyor).
  - **Test:** DB testi (değiştir, geri al, biri yoksa hiçbiri değişmez); `r48BulkCase.test.ts`. Vitest 158, cargo 130 + 2 + 7, clippy temiz.

### [x] R4.9 · Sürükle-bırak ve fareyle seçim — v1.5.21

- **Karar (Saul):** Bırakınca taşır; `Ctrl` basılıysa kopyası (aynı ifade o klasöre de eklenir). Klasör bir yer göstericidir: bir ifade birden çok klasörde olabilir.
- Sürüklerken imlecin yanında hedefi söyleyen küçük etiket ("Liderler'e taşı" / "Liderler'e kopyala"); kapalı klasörün üzerinde bekleyince açılır; bırakılan ifade kısa süre vurgulanır (`gif/brandbird.gif` tarzı).
- Listenin boş yerinden sürükleyince seçim kutusu (çoklu seçim); ifade satırından sürüklemek taşımaya devam eder.
- **Ajan:** Sonnet · Opus denetim.
- **Yapılan (Sonnet; Opus denetimi: kod okundu, tsc ve Vitest 171 test geçti; uygulamada denenmedi, Saul elle deneyecek):**
  - Bırakma anında `ctrlKey` → kopyala, değilse taşı; `dropEffect` buna göre. Klasör üstünde imlecin yanında "{ad} klasörüne taşı/kopyala" etiketi, Ctrl'ye göre canlı değişir; pencere düzeyinde `dragend`/`drop` etiketi temizler.
  - Bırakılan satırlar ve hedef klasör 900 ms vurgu (`drop-flash`, opaklık sönümü); `prefers-reduced-motion` ile kapalı.
  - Seçim kutusu: `marquee.ts` (saf geometri, 7 test); 4 px altı hareket tıklama sayılır; Ctrl ile ekler.
  - **Sınırlama:** Satırlar tam genişlikte olduğu için kutu yalnız son satırın altındaki boş alandan başlar; liste paneli dolduruyorsa boş alan yok. Kenara gelince otomatik kaydırma yok.
  - **R4.11'e ertelendi:** "Kapalı klasörün üzerinde bekleyince açılır" ağaç gerektiriyor.

### [x] R4.10 · Boyutlanan paneller ve yaylı form — v1.5.22

- Kenar çubuğu, liste ve form arasındaki sınırlar sürüklenerek değiştirilir; en küçük genişlikler korunur (üst üste binme ve kesilme yok), genişlikler hatırlanır, çift tıkla varsayılana döner.
- Sağdaki ifade formu kenar çubuğu gibi yaylı açılıp kapanır; kapalıyken liste genişler.
- R3.0g mikro animasyonları bu adımda ve R4.11'de birlikte seçilir.
- **Ajan:** Sonnet · Opus denetim.
- **Yapılan (Sonnet; Opus denetimi):**
  - `panelLayout.ts` (saf sınırlama, 10 test), `PanelSplitter.tsx` (`role="separator"`, ok tuşları 16 px, çift tık sıfırlar), genişlikler ve form durumu `UiPrefs`'te (bozuk kayıt varsayılana döner).
  - Sınırlar: kenar çubuğu 180–360, liste ≥ 240, form ≥ 360; pencere küçülünce yeniden sınırlanır. Dar pencerede ve kapalı kenar çubuğunda ilgili ayırıcı gizli.
  - Yaylı açılış ortak `--yay-egri` / `--yay-sure-kisa` belirteçleriyle (R3.0g mikro animasyon kuralı: kendi eğrisi yok); `prefers-reduced-motion` ile kapalı. Kapalı formda taslak korunur.
  - **Uygulamada denendi (Opus):** liste ayırıcısı sürüklendi, çift tıkla sıfırlandı; form kapatıldı, satıra tıklayınca açıldı; kenar çubuğu ayırıcısı sürüklenip sıfırlandı. Vitest 196, tsc temiz.
  - **Bilinen:** Pencere boyutu değişirken sütunlar da yumuşak geçişle izler (hafif gecikme).

### [x] R4.11 · İç içe klasörler — v1.5.23

- **Şartname:** §3 "iç içe klasör" (sol: klasör ağacı). DB'de `folders.parent_id` var; arayüz yok.
- **Karar (Saul):** Görünüm `gif/brandbird.gif` tarzı ağaç: yumuşak açılıp kapanma, sürüklerken hedef etiketi, üzerinde bekleyince açılma, yerinde ad değiştirme. Klasörler de sürükle-bırakla taşınır. Üst klasör açılınca alt klasörlerdeki ifadeler de listelenir.
- Döngü engeli (klasör kendi altına taşınamaz), silmede alt klasörler, dışa/içe aktarmada klasör yolu (`Liderler/Dışişleri bakanları`).
- **Ajan:** Opus (DB, taşıma kuralları) · Sonnet (ağaç arayüzü, animasyon) · Opus denetim.
- **Yapılan:**
  - Opus: `move_folder` (ata zinciri taranır, döngü reddedilir), silmede alt klasörler silinenin üstüne bağlanır, `folder_path_map` ile dışa aktarmada `A/B` yolu, içe aktarmada yol parça parça kurulur. Rust testleri: 2 yeni, toplam geçiyor; clippy temiz.
  - Sonnet: kenar çubuğunda ağaç (ok, girinti, `--yay` belirteçleriyle açılıp kapanma, hareket azaltmada kapalı), klasör sürükle-bırak (köke bırakmak için "Klasörler" başlığı), sürüklerken kapalı klasör üzerinde 600 ms bekleyince açılır, sağ tıkta "Alt klasör ekle", açık klasörler hatırlanır. Üst klasör sayısı ve listesi alt klasörlerdeki ifadeleri de kapsar (çift kayıt bir kez).
  - **Uygulamada denendi (Opus):** alt klasör ekleme, ok ile kapatıp açma, alt klasörü silme. Vitest 216, tsc temiz.
  - **Saul'un denemesi (v1.5.23):** ifade klasöre, klasör klasöre bırakılamıyordu. Neden: Tauri'nin Windows'taki yerel bırakma yakalaması (`dragDropEnabled`, varsayılan açık) HTML5 sürükle-bırakı sayfaya iletmiyor; R4.9'dan beri böyleydi, kaynak testleri yakalamadı. v1.5.24'te ana pencerede kapatıldı (`tauri.conf.json`, test r49DragDrop).
  - **v1.5.24 uygulamada denendi (Opus):** ifade klasör üzerinde vurgu + etiket gösteriyor; klasör başka klasörün altına taşındı ve "Klasörler" başlığına bırakılarak köke geri alındı.
  - **Denenmedi:** ifadeyi klasöre gerçekten bırakma (Saul'un verisi değişmesin diye son bırakma yapılmadı), üzerinde bekleyince açılma, gerçek dosyayla klasör yollu dışa/içe aktarma (yalnız birim testte).
  - **Bilinen:** Sağ tıktaki Taşı/Kopyala alt menüleri ve formdaki klasör seçici klasörleri düz liste gösterir.

---

### [~] R4.12 · Klavye ile silme/geri alma, F2, klasör kısaltması — v1.5.25

- **İstek (Saul, 2026-11-29):** Klasör ya da ifade Delete tuşuyla silinir, Ctrl+Z ile geri alınır. Klasör adı F2 ile değiştirilir. Klasöre kısaltma atanır; yazınca klasördeki ifadelerin hepsi yazılır. Yayın ve elle deneme kalan işler bitince toplu yapılacak.
- **Kararlar (Saul):** Silmede onay sorulmaz, Geri al yeter. Klasör silinince alt klasörleri de silinir ve ifadeleri çöpe gider (v1.5.23'teki "alt klasörler bir üste çıkar" kaldırılır). Silinen ağacın dışında başka bir klasörde de olan ifade çöpe gitmez, yalnız bağı kopar. Klasör kısaltmasının biçimi (ayraç, alt klasörler dahil mi) Ayarlar'dan seçilir.
- **Ajan:** Opus (DB anlık görüntü + geri yükleme, eşleyici) · Sonnet (klavye, F2, ayar ve klasör formu arayüzü) · Opus denetim.
- **Yapılan:**
  - Opus (Rust): `delete_folder` alt ağacı tek işlemde siler, ağaç dışında bağı olmayan ifadeleri çöpe atar, `FolderDeleteSnapshot` döner (yalnız bellekte); `restore_deleted_folders` aynı kimliklerle geri getirir (ikinci kez geri alma hata verir, hiçbir şey değişmez; arada kalıcı silinen ifade atlanır). Şema v3: `folders.abbr`. Kısaltma çakışması ifade ve klasörler arasında iki yönlü (tr-TR normalleştirme). Klasör girişi eşleyicide `-klasör_id` kimliğiyle; kullanım sayacına yazılmaz; program kuralı yok, harf korunur; biçimli ifade varsa diğerleri HTML'e çevrilip birleşir. Klasör taşıma/silme/geri alma/kısaltma/ayar değişince eşleyici yenilenir.
  - Sonnet (arayüz): `keyboardTargets.ts` (hangi bölgede odak olduğu), Delete/F2/Ctrl+Z tek pencere dinleyicisi (yazı alanında, açık pencerede çalışmaz), klasör satırında kısaltma rozeti ve satır içi kutu, Ayarlar > Genel'de ayraç ve alt klasör seçimi. Opus denetimi: klasör silmede kaydedilmemiş değişiklik sorusu eklendi (açık ifade çöpe gidebilir).
  - **Klasör çöp kutusu (Saul kararı: "Klasör silinince ifadeleriyle birlikte geri gelir"):** şema v4 `folder_trash` (silinenlerin JSON kaydı). Çöp kutusu ekranında klasör satırları: Geri yükle (aynı kimlikler, bağlar, o silmeyle çöpe giden ifadeler) ve Kalıcı sil (yalnız klasör kaydı; ifadeler çöpte kalır). Geri al / Ctrl+Z da aynı kaydı kullanır. Çöpü boşaltma ve 30 günlük temizlik klasör kayıtlarını da siler. Kenar çubuğundaki çöp sayısı klasör kayıtlarını da sayar. Rust testi: yeniden açılıştan sonra geri yükleme, kalıcı silme, boşaltma.
  - Ctrl+Z yalnız Geri al bildirimi görünürken çalışır. Liste odaktayken seçim yoksa Delete açık ifadeyi siler.
  - İçe aktarmada (CSV, AHK/JSON) klasör kısaltmasıyla çakışan satır her stratejide atlanır ve sayılır; içe aktarmanın tamamı kesilmez (Rust testi var). Yedekten geri yükleme şema geçişlerini yeniden çalıştırır (v2 yedek v3 olur).
  - **Bilinen:** Klasör kısaltması .mee/JSON dışa aktarmada klasör kaydında yazılır ama içe aktarmada kurulmaz. Birden çok ifadede `{imleç}` varsa davranış genişletme motorunun ilk/son kuralına bağlı, denenmedi.
  - **Test:** Oto: Rust 4 yeni (ağaç silme + geri alma, önceden çöpteki ifade, kısaltma ad alanı, içerik birleştirme/ayar), r412Keyboard (17). **Uygulamada denenmedi.**

### [~] R4.13 · Kalan işler (Saul seçimi, 2026-11-29) — v1.5.25

- [x] Sağ tık Taşı/Kopyala alt menüleri ve formdaki klasör seçici ağaç (girintili) gösterir. `folderOptionsInTreeOrder`; toplu ekleme penceresindeki ad tamamlama listesi düz kaldı (girinti ad tamamlamayı bozar).
- [x] Pencere boyutu değişirken sütunlar gecikmeden izler. Geçiş yalnız form/kenar çubuğu daraltma ve çift tık sıfırlamada (`is-animating-cols`). Bilinen: pencere 960 px eşiğini geçince kenar çubuğu kendiliğinden daralırken bir kez kayar.
- [~] R4.6 yapıştırma: donmuş program varken "v" yazma sorunu (doğrulama Saul'un askıda pencere denemesine kalır).
  - **Aday düzeltme (Opus, doğrulanmadı):** Ctrl+V artık sabit 30 ms değil, hedef program panoyu okumaya başlayana kadar basılı tutulur (en az 30, en çok 400 ms; `PasteHold`, `clipboard.rs` `hold_until_render`). Amaç: sistem yavaşken hedef V'yi işlediğinde Ctrl'nin hâlâ basılı olması. Birim testi var; gerçek etkisi Saul'un askıda pencere (hung2.ps1) denemesiyle ölçülecek. İşe yaramazsa geri alınır.
- [x] R3.0g seçilen 8 mikro animasyon (yukarıda R3.0g).

### [~] R4.14 · Tanıtım, renkler ve başka bilgisayardaki geri bildirimler — v1.5.26

- [x] İngilizce arayüze kendi örnekleri, `{tarih:uzun}` arayüz diline göre; 16 klasör rengi (temaya göre) + kendi rengi, saydam "renksiz" kutusu.
- [x] README (TR) ve README.en.md; `docs/screenshots/tr|en/` altında 4 sahne × 2 dil, 6 sn GIF. Ayrı profilde (APPDATA yönlendirmeli geliştirme sürümü) genel örnek veriyle kaydedildi; Ayarlar > Genel'deki veri klasörü yolu bulanıklaştırıldı.
- [x] Sürükleme/çift tık sonrası seçim balonu artık `Ctrl+C` göndermez (`read_selected_text_passive`, yalnız UIA). Saul'un iş bilgisayarında yayın yazılımında "C" subclip açıyordu ve Win+Shift+S alıntısını panodan siliyordu. Şartname §4.1 [Ö] gerekçesiyle güncellendi. Ctrl+C yedeği yalnız Ctrl+Alt+E ve Shift+F3'te.
- [x] Pano okunmama (`clipboard.not_rendered`): geliştirme sürümünde Not Defteri'nde aralıklı genişletmelerde 5'te 3 boş kaldı. Ctrl+V öncesi 120 ms (`PASTE_SETTLE`) ile 14'te 0. Hâlâ okunmazsa `PasteNotRead`: Not Defteri dışında tuşla yazılır; Not Defteri'nde tuşla yazma metni karıştırdığı görüldüğü için yazılmaz. Her iki durumda da yanlış "geri al" kaydı tutulmaz.
- [x] Maskot adası arkasında başlık düğmeleri: pencerede `WS_SYSMENU|MINIMIZEBOX|MAXIMIZEBOX` vardı, DWM akrilik çerçeveyle çiziliyordu. Açılışta ve ada açılırken stil temizlenir; elle karşılaştırıldı.
- [x] Maskot tutma alanı 96 px halkadan koyun boyutu + 6 px'e indi. Dairesel menüye "Hızlı ifade ekle".
- [x] Dışa aktarma "Farklı kaydet" (`tauri-plugin-dialog`, yalnız Rust'tan). Kapanış yedeği en çok saatte bir.
- [ ] **Açık:** Saul'un VCL "Açıklama" penceresinde ikinci genişletmenin üst satıra binmesi. Günlüğünde `clipboard.not_rendered` yok; Ctrl+C/pano yarışı adaydı (yukarıdaki balon düzeltmesiyle kalkıyor). 1.5.26 ile tekrar ederse adım adım tarif istenecek.
- [ ] **Açık:** Saul'un dairesel menü görüntüsünde zemin beyaz; saydamlık o bilgisayarda mı bozuk, yoksa ekran alıntısı mı, sorulacak.

## Açık kararlar (Saul)

- ~~A6: fırlatma/çarpma sesleri varsayılan açık kalsın mı?~~ **Karar (Saul, 2026-11-28):** açık kalır.
