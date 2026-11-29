<p align="center">
  <img src="docs/screenshots/meetin-mascot.png" alt="Meetin maskotu" width="112" />
</p>

<h1 align="center">Meetin</h1>

<p align="center">
  Windows 10/11 için Türkçe metin genişletici. Kısaltmayı yaz, boşluğa bas; metin her programda tamamlanır.<br />
  Yerel çalışır, tuş vuruşlarını hiçbir yere yazmaz. Masaüstünde yüzen bir koyun maskotu eşlik eder.
</p>

<p align="center">
  <b>Türkçe</b> · <a href="README.en.md">English</a>
</p>

---

## Görünüm

| Yazınca genişleme | Maskot ve dairesel menü |
| --- | --- |
| <img src="docs/screenshots/tr/expand.gif" alt="Not Defteri'nde adr ve trh kısaltmaları adrese ve tarihe genişliyor" width="440" /> | <img src="docs/screenshots/tr/radial.gif" alt="Maskota sağ tıklayınca açılan dairesel menü" width="300" /> |
| **Studio ve klasör ağacı** | **Ayarlar ve istatistik** |
| <img src="docs/screenshots/tr/studio.gif" alt="Klasör ağacında gezinme ve ifadeyi sürükleyip klasöre bırakma" width="440" /> | <img src="docs/screenshots/tr/settings.gif" alt="Gün, hafta, ay istatistiği ve açık/koyu tema değişimi" width="440" /> |

Kayıtlar örnek verilerle yapılmıştır.

## Neler yapar

**Genişletme**
- Kısaltma + tetik (boşluk, Enter, Tab ya da noktalama) → metin bulunduğunuz programda yazılır.
- Türkçe harf uyumu: `i/İ` ve `ı/I` doğru eşlenir. *Aynen getir*, *Harf uyumu* (`syg` → saygılarımla, `SYG` → SAYGILARIMLA) ve *Birebir* kipleri.
- Değişkenler: `{tarih}`, `{tarih:uzun}`, `{tarih:+1g}`, `{saat}`, `{pano}`, `{imleç}`, doldurulacak alanlar `{alan:İsim}` ve seçenekli alanlar.
- Biçimli içerik (kalın, liste, bağlantı, görsel) Word ve Outlook'a biçimiyle yapıştırılır.
- Genişletmeden hemen sonra Backspace genişletmeyi geri alır.
- `Shift+F3`: herhangi bir programda seçili metnin harfini döndürür (küçük → İlk Harf → BÜYÜK).

**Maskot**
- Sola tık: arama adası. Yazdıkça ifade bulunur, Enter ile yapıştırılır.
- Sağ tık: dairesel menü. Hızlı ifade ekle, Meetin'i aç, duraklat, sessize al, gizle, mini oyun, çıkış.
- Metni fareyle seçince yanında **+ Ekle** balonu çıkar (yalnız metni okuyabilen programlarda; panoya dokunmaz).
- Sürükleyip fırlatılabilir; tam ekran uygulamalarda isteğe bağlı gizlenir.

**Studio**
- Klasör ağacı, sürükle-bırak ile taşıma (`Ctrl` ile kopyalama), 16 hazır klasör rengi ve kendi renginiz.
- Klasöre kısaltma verilebilir. Klasör kısaltması içindeki tüm ifadeleri birlikte yazar.
- `Delete` siler, `Ctrl+Z` geri alır, `F2` klasör adını değiştirir. Silinen klasör ifadeleriyle birlikte çöp kutusundan geri gelir.
- Sürüm geçmişi, pano geçmişi, Gün / Hafta / Ay kullanım istatistiği.
- İçe aktarma: CSV, JSON, `.mee`. Dışa aktarma: `.mee` (biçim ve görsellerle), CSV, AutoHotkey; kayıt yerini siz seçersiniz.
- Açık / koyu tema, Windows 11'de Mica ve Acrylic zemin, dört yazı boyutu, Türkçe ve İngilizce arayüz.
- `F1` uygulama içi yardım, `Ctrl+K` komut paleti.

## Varsayılan kısayollar

| Kısayol | İşlev |
| --- | --- |
| `Ctrl+Alt+F` | Arama adasını aç |
| `Ctrl+Alt+E` | Seçili metinden hızlı ekle |
| `Ctrl+Alt+S` | Meetin'i aç |
| `Ctrl+Alt+P` | Genişletmeyi duraklat / sürdür |
| `Ctrl+Alt+Space` | Maskotu göster / gizle |
| `Shift+F3` | Seçili metnin harfini döndür |

Kısayollar **Ayarlar › Kısayollar** bölümünden değiştirilebilir.

## Kurulum

[Son sürümü indirin](https://github.com/ismetuluer/meetin/releases/latest):

- **Kurulumlu:** `Meetin_<sürüm>_x64-setup.exe`
- **Taşınabilir:** `Meetin_<sürüm>_portable.zip`. Kurulum gerektirmez.

Her iki sürüm de verisini `%APPDATA%\Meetin\` klasöründe tutar. Meetin açılışta ve günde bir kez GitHub'daki son sürüme bakar; güncelleme imzası doğrulanmadan kurulmaz ([ayrıntı](docs/GUNCELLEME_IMZALAMA.md)).

Meetin kod imzalama sertifikası olmadan dağıtıldığı için Windows SmartScreen ilk açılışta uyarı gösterebilir: **Ek bilgi › Yine de çalıştır**.

## Gizlilik ve veri

- Tuş vuruşları diske, günlüğe ya da ağa yazılmaz. Yazdıklarınız yalnız bellekte, en fazla 64 karakterlik bir arabellekte tutulur.
- Ağ yalnız GitHub güncelleme denetimi için kullanılır.
- Parola kutularında Meetin devre dışıdır.
- Günlük dosyası (`%APPDATA%\Meetin\logs`) yalnız sayı ve sabit kodlar içerir.
- Yedekler: günde bir ve kapanışta (en çok saatte bir) `%APPDATA%\Meetin\backups` klasörüne alınır, son 30 yedek tutulur. **Ayarlar › Yedek** bölümünden geri yüklenebilir.

## Belgeler

- [Kullanım kılavuzu](docs/YARDIM.md)
- [Şartname](docs/MEETIN-SARTNAME.md) · [Yol haritası](docs/YOL_HARITASI.md) · [Sürüm notları](CHANGELOG.md)

## Geliştirme

Tauri 2 + React 19 + TypeScript, çekirdek Rust. Projeden çalıştırmak için [Start.bat](Start.bat) ya da `npm install` ardından `npm run tauri dev`.
