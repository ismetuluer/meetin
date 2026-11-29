# Değişiklik Günlüğü (CHANGELOG)

## [1.5.26] - 2026-11-29

### Eklendi
- Maskotun dairesel menüsüne "Hızlı ifade ekle": boş ekleme adasını açar.
- Klasör renkleri 16'ya çıktı ve açık/koyu temaya göre ayarlanır. "+" kutusuyla kendi renginizi oluşturup seçebilirsiniz; "renksiz" yazısı yerine saydam kutu.
- İngilizce arayüzde yardım ve örnekler İngilizce (ör. `brb` → be right back); `{tarih:uzun}` arayüz diline göre yazılır (Sunday, 29 November 2026).
- README yenilendi, İngilizcesi eklendi; gerçek uygulamadan 6 saniyelik tanıtım kayıtları.

### Değişti
- Dışa aktarma Windows'un "Farklı kaydet" penceresini açar; kaydedilen yer bildirimde tam yoluyla görünür. Önceden dosya sormadan İndirilenler klasörüne gidiyordu.
- Kapanış yedeği en çok saatte bir alınır. Sık yeniden başlatmada yedekler birikip eski günlerin yedeklerini siliyordu.

### Düzeltildi
- Fareyle sürükleyince ya da çift tıklayınca Meetin seçili metni okumak için bazı programlara Ctrl+C gönderiyordu. Bu, kendi tek tuş kısayolu olan programlarda (ör. yayın/kurgu yazılımında "C" ile subclip) istenmeyen komut çalıştırıyor, ekran alıntısını (Win+Shift+S) da panodan siliyordu. "+ Ekle" balonu artık yalnız UI Automation ile okur; panoya ve tuşlara dokunmaz.
- Not Defteri gibi programlarda genişletme bazen boş kalıyordu: hedef, Ctrl+V'yi pano değişikliğini fark etmeden alıyordu. Yapıştırmadan önce kısa bekleme eklendi (denemede aralıklı genişletmelerde 5'te 3 hata → 14'te 0).
- Hedef panoyu yine de okumazsa metin tuşlarla yazılır (Not Defteri hariç). Metin yazılmadıysa "geri al" kaydı tutulmaz; önceden ardından basılan Backspace yazılmamış metin kadar karakteri, üst satırdan da silebiliyordu.
- Maskot adası açılınca arkasında simge durumu / büyüt / kapat düğmeli bir çerçeve görünüyordu.
- Maskot yalnız koyunun üzerinden tutulup sürüklenir; çevresindeki saydam halka artık tutmaz.

## [1.5.25] - 2026-11-29

### Eklendi
- Delete tuşu: seçili ifadeleri ya da odaktaki klasörü onay sormadan siler. Bildirimdeki "Geri al" ya da Ctrl+Z (bildirim görünürken) geri getirir. Yazı alanlarında tuşlar her zamanki gibi çalışır.
- F2: odaktaki klasörün adını değiştirir.
- Klasöre kısaltma: klasöre sağ tıklayıp "Kısaltma ata…". Kısaltmayı yazınca klasördeki etkin ifadelerin hepsi, eklenme sırasıyla yazılır. Ayarlar > Genel'den ayraç (alt alta, boş satırla, yan yana) ve alt klasörlerin dahil olup olmadığı seçilir. Klasör kısaltması ifade kısaltmalarıyla çakışamaz.
- Küçük hareketler: klasör değişince satırlar sırayla gelir; klasöre bırakınca sayı zıplar; kısaltma çakışınca kutu sallanır; arama kutusu klavyeyle odaklanınca esner; pano geçmişinde kopyalayınca simge tike döner; aç/kapa anahtarının topu esneyerek kayar; haftalık sayaç dönerek değişir. Hareket azaltma ayarı açıksa hepsi kapalı.
- "Çöp kutusunu boşalt" basılı tutularak onaylanır; erken bırakınca iptal olur.
- Maskota sağ tıklayınca menü koyunun çevresinde daire olarak açılır (Duraklat, Studio, Ses, Pota, Gizle, Çık); ok tuşları ve Esc ile de kullanılır. Ekran kenarında koyun yerinde kalır.
- Etkin anahtarının yanında zil: duraklatınca ve sürdürünce sallanır. Motor çalışırken yanındaki nokta yumuşakça atar.
- İçe aktarma ve güncelleme denetiminde üç noktalı bekleme göstergesi; güncelleme indirilirken yüzdeli halka.
- Ayarlardaki seçicilerde seçim kayarak geçer; ada saydamlığı çentikli kaydırıcıyla ayarlanır.
- Yedekten geri yükleme basılı tutularak onaylanır.
- Kaydedince "Kaydedildi" kısa bir sevinçle görünür; "Kopyasını oluştur" düğmesi tike döner; sürüm geçmişi kartları derinlikli yığın olarak açılır.
- İstatistik: Gün / Hafta / Ay sekmeleri ve son 14 gün, 12 hafta, 12 aylık sütunlar; sayılar dönerek değişir.
- İlk açılış tanıtımında adım çubuğu ve son adımda yapılacaklar listesi (ilk ifade, ilk genişletme, ilk klasör).

### Değişti
- Silinen klasör, alt klasörleri ve yalnız bu klasörlerde olan ifadeleriyle çöp kutusuna gider; başka bir klasörde de olan ifade yerinde kalır. Çöp kutusundan "Geri yükle" ile klasör ağacı, renkleri, kısaltması ve ifadeleriyle aynı yerine döner. Çöpü boşaltınca ya da 30 gün sonra kalıcı silinir.
- Sağ tıktaki Taşı/Kopyala listeleri ve formdaki klasör seçici klasörleri iç içe (girintili) gösterir.
- Pencere boyutu değişirken sütunlar artık gecikmeden izler.
- Yapıştırırken Ctrl+V, hedef program metni alana kadar basılı tutulur (en çok 0,4 sn). Donmuş bir program varken "v" yazılması sorununa yönelik.

## [1.5.24] - 2026-11-29

### Düzeltildi
- İfadeler klasörlere, klasörler başka klasörlere sürüklenip bırakılamıyordu: pencere sürüklemeyi sayfaya iletmiyordu. Artık sürükleme etiketi, bırakma vurgusu ve taşıma çalışıyor.

## [1.5.23] - 2026-11-29

### Eklendi
- İç içe klasörler: klasöre sağ tıklayıp "Alt klasör ekle" ile alt klasör açılır. Kenar çubuğunda klasörler ağaç olarak görünür; oka tıklayınca yumuşakça açılıp kapanır, açık klasörler hatırlanır.
- Klasörler sürüklenip başka bir klasörün altına ya da "Klasörler" başlığına bırakılarak en üste taşınır. Sürüklerken kapalı bir klasörün üzerinde bekleyince açılır. Klasör kendi alt klasörüne taşınamaz.
- Üst klasör seçilince alt klasörlerindeki ifadeler de listelenir ve sayılır.
- Dışa aktarmada klasör yolu (`Liderler/Dışişleri`) yazılır; içe aktarmada bu yol klasör ağacı olarak kurulur.

### Değişti
- Bir klasör silinince alt klasörleri silinmez, bir üst düzeye çıkar.

## [1.5.22] - 2026-11-29

### Eklendi
- Kenar çubuğu, ifade listesi ve form arasındaki sınırlar sürüklenerek genişletilip daraltılabilir; sütunlar en küçük genişliklerinin altına inmez, üst üste binmez. Genişlikler hatırlanır; sınıra çift tıklayınca varsayılana döner. Ok tuşlarıyla da ayarlanır.
- İfade formu, listenin başlığındaki düğmeyle yaylı bir hareketle kapatılıp açılabilir; kapalıyken liste genişler. Bir ifadeyi açınca ya da yeni ifade başlatınca form kendiliğinden açılır.

## [1.5.21] - 2026-11-29

### Eklendi
- İfadeleri klasöre sürüklerken imlecin yanında ne olacağı yazar: "Liderler klasörüne taşı", Ctrl basılıyken "… kopyala". Ctrl'ye sürükleme sırasında basıp bırakınca yazı da değişir.
- Bırakılan ifadeler ve hedef klasör kısa süre vurgulanır (hareket azaltma ayarı açıksa vurgu yok).
- Listenin boş alanından fareyle sürükleyerek seçim kutusu çizilir ve değdiği ifadeler seçilir; Ctrl ile mevcut seçime eklenir.

## [1.5.20] - 2026-11-29

### Eklendi
- Toplu harf uyumu: seçili ifadelere sağ tıklayıp "Harf uyumu" altından modu seçin; hepsine birden uygulanır. Bildirimdeki "Geri al" eski modları geri getirir.

## [1.5.19] - 2026-11-28

### Eklendi
- İfade listesinde her satırda harf uyumu rozeti (Aa, A=, AA); üzerine gelince adı görünür.
- Klasör renklerinin adları ipucu olarak görünür.

### Değişti
- Arayüz yazıları fareyle seçilmiyor; yazı kutuları ve ifade düzenleyicisi seçilebilir.
- Listede içerik başlıkla aynıysa ikinci satır tekrar edilmiyor.
- İfade listesi başlığındaki dışa aktar simgesi kaldırıldı; dışa aktarma menülerde ve komut paletinde.
- Koyun duvara çarptığında tek ses çalıyor.

### Düzeltildi
- Klasör rengi menüsünde renk örnekleri boş görünüyordu.
- 1.5.18'de Chrome, Edge, Claude gibi programlara geçince kısaltmalar kısa bir süre yakalanmayabiliyordu.

## [1.5.18] - 2026-11-28

### Düzeltildi
- Yanıt vermeyen (donan) bir programa odaklandıktan sonra kısaltmalar başka programlarda genişlemeye devam ediyor. Önceden program donuk kaldıkça hiçbir kısaltma genişlemiyordu.
- Yapıştırma ile yazılan ifadelerde (Not Defteri, uzun ve biçimli metin) donan bir program açıkken metin yerine "v" yazılması azaldı; tamamen giderilmedi.
- Kilit ekranı ve yönetici onayı (UAC) sırasında günlüğe yanlış "kanca düştü" kaydı yazılmıyor.

### Değişti
- Günlüğe teşhis için yalnız sayılar eklendi: yanıt vermeyen program sayısı, atlanan tuş sayısı, kancanın yeniden kurulma sayısı ve 30 dakikada bir sağlık özeti. Tuş ya da program adı yazılmaz.

## [1.5.17] - 2026-11-28

### Değişti
- Kısaltma her yerde (liste, ada, komut paleti, ayarlar) klavye tuşu görünümünde.
- Etiket ve düğmeler cümle düzeninde: "Kullanıcı adı", "Kural ekle", "Pano geçmişi".
- Yazılar daha sakin: başlıklar yarı kalın, diğer vurgular orta kalınlıkta. Düzenleyicide verdiğiniz kalınlık değişmez.
- "+", "←", "✓" işaretleri yerine tek tip çizgi simgeler.
- Vurgu rengi ana eylemde, seçimde ve anahtarlarda kalır; "Değişken ekle", "Kural ekle" gibi yazı düğmeleri ve sürüm etiketleri nötr renkte.
- Arama kutularında yalnız "Ara" yazar; dar pencerede kesilmez.
- Görünüm önizlemesinin zemini düz; koyu temada Windows vurgusu okunamazsa mor yerine Windows mavisi kullanılır.
- Bildirim ve tanıtım metinlerinde ünlem yok.

### Düzeltildi
- Ada önizlemesinde ifade metni iki kez yazılmıyor.

## [1.5.16] - 2026-11-28

### Eklendi
- Silinen ifadeler için bildirimde "Geri al" düğmesi: ifade(ler) çöp kutusundan hemen geri gelir.
- Ayarlar › Maskot'ta "Tam ekranda gizle" anahtarı. Varsayılan kapalı: maskot tam ekran uygulamaların da üstünde kalır.
- Komut paletinde (Ctrl+K) "İçe aktar…" ve "Dışa aktar…".

### Değişti
- Üst çubuktaki "Etkin" yazısı aç/kapa anahtarı oldu; duraklatınca ve sürdürünce kısa bildirim çıkar.
- Ayarlar her zaman Genel sayfasıyla açılır. Güncelleme ve Dil, Genel sayfasına taşındı; dil tek seçimle değişir.
- Maskot sayfasındaki "Göster / Gizle" ve "Potayı Aç / Kapat" düğmeleri, durumu gösteren anahtarlar oldu.
- İçe aktarma tek "İçe aktar…" girişinden yapılır; biçim dosyadan anlaşılır (.csv, .mee, .meetin, .ahk, .txt, .json).
- Pano Geçmişi, İstatistik ve Çöp Kutusu pencerenin tüm genişliğini kullanır. Kaydedilmemiş değişiklik varken bunlara geçince önce sorulur; buralardan "Yeni İfade" ifade listesine döner.
- Pano Geçmişi satırındaki düğmeler üzerine gelince çıkar; üç harf düğmesi tek "Aa" menüsünde toplandı.
- Pencere daralınca kenar çubuğu kendiliğinden daralır, genişleyince eski haline döner.
- "Ayar kaydedildi" bildirimi sayfayı aşağı itmez, kısa süre sonra kaybolur.

- "Büyük/Küçük Harf Uyumu" adı kısaldı: "Harf Uyumu".
- Ayarlar simgesi dişli çark oldu (güneşe benziyordu); dışa aktarma simgesi indirme okuna benzemesin diye kutudan çıkan ok oldu.

### Düzeltildi
- Ana pencere açılışta ekranın çalışma alanına sığar; görev çubuğunun arkasına taşmaz.
- Dar pencerede ifade düzenleyicisinde başlık, düğmeler ve alanlar üst üste binmiyor; alanlar tek sütuna iner, liste sütunu daralır.

## [1.5.15] - 2026-11-28

### Değişti
- Otomatik kayıt kaldırıldı: ifade yalnız Kaydet'e (ya da Ctrl+S) basınca kaydedilir. Kaydet ve Vazgeç yalnız değişiklik varken etkindir; başlıktaki turuncu nokta kaydedilmemiş değişikliği gösterir.
- Kaydedilmemiş değişiklikle başka ifadeye, yeni ifadeye ya da kopyaya geçerken "Kaydet / Kaydetme / Geri dön" diye sorulur.
- Vazgeç kayıtlı ifadede değişiklikleri geri alır, yeni taslakta taslağı kapatır.

### Düzeltildi
- Boş kısaltma ya da metin ve var olan kısaltma artık ilgili alanın altında, anlaşılır bir dille gösterilir ("…" kısaltması zaten var); teknik "Geçersiz veri" iletisi çıkmaz.
- Hata uyarısı pencerenin üstünde yüzer; düzeni aşağı itmez.
- "⋯" menüsü Esc ile kapanır; komut paleti (Ctrl+K) açılınca açık menü kapanır.
- Yeni klasör alanı Esc ya da dışarı tıklamayla kapanır.
- Sonuç vermeyen aramada "Henüz ifade yok" yerine aranan sözcükle "sonuç yok" yazar ve aramayı temizleme düğmesi çıkar.
- Kısaltma alanında yazım denetimi (kırmızı alt çizgi) kapatıldı.
- Kaydet çubuğu uzun içerikte de pencerenin altında görünür kalır; işlem bildirimi bu çubuğu örtmez.
- Çıkışta ve güncellemeden önce yedek iki kez alınmıyor.
- Meetin açıkken yeniden başlatılınca kayıt günlüğüne yanlış "önceki oturum düzgün kapanmadı" uyarısı yazılmıyor.

## [1.5.14] - 2026-11-28

### Düzeltildi
- Açılışta ayarlar okunamazsa, Ayarlar'da çalışan uygulamalar listelenemezse hata mesajı gösterilir (önceden sessizce geçiliyordu). Maskot, ada ve güncelleme bilgisindeki yükleme hataları günlüğe yazılır.
- Kenar çubuğundaki klasör ipucu dil ayarına uyar.
- Yardım sayfası çoklu seçimi güncel haliyle anlatır (Ctrl/Shift+tık, Ctrl+A, sağ tık menüsü); kaldırılan onay kutularından ve "‹" simgesinden söz etmez.

## [1.5.13] - 2026-11-28

### Değişti
- **Görünüm: hangi rengin geçerli olduğu açık:** "Sistemle uyumlu" seçiliyken hazır renkler, renk kutusu, onaltılık kod ve ton kaydırıcısı soluk ve pasiftir; Windows'un vurgu rengini gösterir. "Özel" seçilince etkinleşir.
- Gölgeler, pencere perdesi ve basket potası renkleri ortak renk rollerinden gelir; arayüz bileşenlerinde sabit renk kalmadı.

## [1.5.12] - 2026-11-28

### Değişti
- **Tek "Dışa aktar…" girişi:** Üst menü, liste, ifade ve klasör sağ tık menüleri ile Ayarlar'daki biçim başına ayrı dışa aktarma seçenekleri kalktı. Hepsi aynı pencereyi açar: ne dışa aktarılacağı (tüm kitaplık, klasör, liste ya da seçilenler) yazılır, biçim (.mee, CSV, AutoHotkey) açıklamasıyla burada seçilir. Dışa aktarılan dosyanın adı bildirimde görünür.

## [1.5.11] - 2026-11-28

### Değişti
- **Değişkenler metnin içinde hap:** Düzenleyicide `{tarih:uzun}` gibi ham yazılar görünmez; değişken metnin içinde "Tarih (uzun)" hapı olarak durur. Hap tek parça silinir, `{saat}` elle yazılınca kendiliğinden hapa dönüşür; kaydedilen metin değişmez. Ayrı önizleme şeridi kaldırıldı.
- **Listede okunur önizleme:** İfade listesinde ve sürüm geçmişinde `[Tarih (uzun)]` yerine küçük değişken hapları görünür. Alan (`{alan:…}`), iç ifade (`{ifade:…}`) ve kaydırılmış tarih (`{tarih:+3g}`) değişkenleri de adlarıyla gösterilir.

## [1.5.10] - 2026-11-28

### Değişti
- **Klasör alanı ayrı:** Düzenleyicide klasör seçimi artık kısayol tuşu kutusunun içinde değil, kendi "Klasör" alanında; seçili klasörler yanında hap olarak görünür.
- **Kural haplarında tür görünür:** Uygulama kuralları "Yalnız EXCEL.EXE" ya da "Hariç WINWORD.EXE" biçiminde gösterilir.
- **Bildirimler düzeni kaydırmaz:** "Kaydedildi", "Klasöre taşındı" gibi bildirimler üstte şerit açmak yerine altta kısa süreli çıkıp kaybolur. Hata şeridi kapatılabilir.
- Otomatik kayıt durumu yazı yerine simgeyle (ipucuyla) gösterilir.

### Düzeltildi
- Çalışan uygulamalar alınamazsa hata gösterilir (önceden sessizce geçiliyordu).
- Liste satırlarının sağ kenarında görünen ince kırmızı çizgi.

## [1.5.9] - 2026-11-28

### Eklendi
- **İfadenin kopyasını oluştur:** Düzenleyicinin üstündeki kopya simgesi açık ifadeyi içerik, etiketler, klasörler ve uygulama kurallarıyla kopyalar. Kısaltma çakışmasız önerilir (`mipy` → `mipy2`); kısayol tuşu kopyalanmaz.

### Değişti
- **Yeni ifade kaydedilince form boşalır:** "Yeni ifade" ile açılan form Kaydet'e basınca temizlenir, sıradaki ifade hemen yazılabilir; kaydedilen ifade listede seçili görünür.

## [1.5.8] - 2026-11-28

### Değişti
- **İfade listesinde Windows usulü seçim:** Onay kutuları kalktı. Tık ifadeyi açar; `Ctrl`+tık seçime ekler ya da çıkarır, `Shift`+tık aralık seçer, `Ctrl+A` hepsini seçer, `Esc` seçimi bırakır.
- **Toplu işlemler sağ tıkta:** Seçili bir ifadeye sağ tıklayınca taşıma, kopyalama, klasörden çıkarma, dışa aktarma ve silme bütün seçime uygulanır. Üstteki düğme şeridi yerine yalnız "N seçili" göstergesi kalır.
- Satırdaki anlamı belirsiz "‹" düğmesi kaldırıldı; silme sağ tık menüsünde, Çöp Kutusu'na sürüklemede ve yatay kaydırmada.

## [1.5.7] - 2026-11-28

### Eklendi
- **Roketle monitörler arası uçuş:** Maskot başka bir monitöre ulaşacak kadar hızlı fırlatılınca sırtında küçük bir roket ve alev iziyle uçar; fırlatma sesi açıksa kısa bir "fışş" duyulur. Azaltılmış hareket açıkken roket görünmez.

### Değişti
- **Fırlatma bütün monitörlerde:** Maskot fırlatılınca yanındaki monitöre geçebilir; duvarlar yalnız ekranların dış kenarlarıdır. Basket modunda zemin, maskotun altındaki monitörün tabanıdır. Farklı ölçekli (%100 / %150) monitörlerde boyut doğru hesaplanır; monitörler arası boşluğa düşmez.

## [1.5.6] - 2026-11-28

### Değişti
- **Kısayollar tuş görünümünde:** Yardım, Ayarlar › Kısayollar, ifade kısayolu alanı, arama düğmesi ve komut paletinde kısayollar `Ctrl` `Alt` `P` gibi tuş kutucuklarıyla gösterilir; Windows adları kullanılır (Win, Boşluk, Enter ↵, Tab ⇥, oklar).

### Düzeltildi
- Ayarlar › Kısayollar alanından Tab ile çıkılabiliyor (önceden klavye odağı alanda kalıyordu).

## [1.5.5] - 2026-11-28

### Değişti
- **Sürüm geçmişi yığın panel oldu:** "Geçmiş" açılınca sürümler üst üste yığılı kartlardan yaylı bir listeye dağılır, kapanırken yeniden yığılır. Her sürümde göreli gün ve saat ("bugün · 14:32") ile tek satırlık önizleme görünür.

### Düzeltildi
- Sürüm geçmişinde ham zaman damgası yerine okunur zaman; değişkenler `[Tarih]` gibi okunur biçimde.
- Geçmişi kapatma düğmesinin ekran okuyucu adı ve ipucu var.

## [1.5.4] - 2026-11-28

### Değişti
- **Kenar çubuğu daraltma:** Uzman arayüzündeki sol çubuk yaylı daralır ve açılır; simgeler yerinde kalır, yazılar solarak kaybolur. « » yerine dönen ok simgesi.

### Düzeltildi
- Daraltılmış çubukta düğmeler ekran okuyucuda adsız kalmıyor; daraltma düğmesi açık/kapalı durumunu bildiriyor.

## [1.5.3] - 2026-11-28

### Değişti
- **Etiket girişi:** Etiketler yaylı açılır ve kapanır. Virgüllü yapıştırma birden çok etiket ekler; boş kutuda Backspace önce son etiketi işaretler, ikinci basışta siler.

### Düzeltildi
- Yazılıp Enter'a basılmadan bırakılan etiket kaybolmuyor; kutudan çıkınca eklenir.
- "İş" ile "iş" gibi yalnız büyük/küçük harfi farklı etiketler tekrar eklenmiyor.
- Etiket kaldırma düğmesinin ekran okuyucu adı ve ipucu var.

## [1.5.2] - 2026-11-27

### Değişti
- **Ayarlar'da aç/kapa anahtarları:** Onay kutuları yerine Windows 11 tarzı anahtarlar; yaylı hareketle kayar, basılı tutunca hafifçe uzar. Klavye (Boşluk) ve ekran okuyucu desteği aynen sürer.

## [1.5.1] - 2026-11-27

### Değişti
- **Ortak yay hareketi:** Ada, arama paneli ve seçim baloncuğu artık aynı yaylı hareketle açılır (açılış ~340 ms, küçük geçişler 220 ms). Windows'ta animasyon efektleri kapalıysa hareket kısa ve düz olur.

## [1.5.0] - 2026-11-27 (Güncelleyici)

1.4.2–1.4.6 arasındaki güncelleme çalışmasının toplu sürümü:

- **Uygulama içi güncelleme:** Meetin açılışta ve günde bir kez yeni sürüme bakar, maskotta ve Studio'da bildirir; onaylayınca kurar.
- **İmzalı paketler:** Kurulum dosyası ve portable ZIP Meetin'in anahtarıyla imzalıdır; imzası tutmayan paket indirilse bile kurulmaz.
- **Portable da güncellenir:** Portable sürüm kendi programını yenisiyle değiştirir ve yeniden açılır; veriler ve `data` klasörü olduğu gibi kalır.

## [1.4.6] - 2026-11-27

### Değişti
- Güncelleme yolunun (kurulumlu ve portable) denenmesi için çıkan bakım sürümü; işlevsel bir değişiklik yok.

## [1.4.5] - 2026-11-27

### Eklendi
- **Uygulama içi güncelleme geri geldi:** Meetin açılışta ve günde bir kez yeni sürüme bakar; yeni sürüm maskotta ve Studio'da bildirilir, onaylayınca imzası doğrulanan paket kurulur. Portable sürüm kendi programını yenisiyle değiştirir, verilere dokunmaz.

### Bilinen
- 1.4.4 kendi kendini güncelleyemez; 1.4.5 bir kez elle kurulmalıdır. Sonraki sürümler otomatik gelir.

## [1.4.4] - 2026-11-27

### Kaldırıldı
- **Uygulama içi güncelleme:** Meetin artık kendi kendine güncellenmez. Yeni sürümler GitHub'daki yayın sayfasından indirilip elle kurulur.
- Maskottaki ve Studio'daki "yeni sürüm" uyarıları.

### Değişti
- Ayarlar'daki "Güncelleme" bölümü "Sürüm" oldu: yalnız sürüm, çalışma biçimi (kurulu/portable) ve WebView2 durumu gösterilir.

## [1.4.3] - 2026-11-27

### Eklendi
- **Portable sürüm kendini günceller:** Yeni sürüm bildirilir; onaylayınca Meetin imzalı paketi indirip doğrular, kendi programını yenisiyle değiştirir ve yeniden açılır. Veriler ve `data` klasörü olduğu gibi kalır. Klasör yazılamıyorsa (ör. salt okunur USB) indirme bağlantısı gösterilir.

### Bilinen
- 1.4.2 portable bu sürümü kendisi kuramaz; 1.4.3 bir kez elle açılmalıdır. Sonraki sürümler otomatik gelir.

## [1.4.2] - 2026-11-27

### Değişti
- **Güncelleme Tauri'nin resmî güncelleyicisine geçti:** Meetin açılışta ve günde bir kez yeni sürüme bakar. Kurulum dosyası Meetin'in anahtarıyla imzalıdır; imzası doğrulanmayan dosya asla kurulmaz.
- **Güncelleme paneli sadeleşti:** İmza rozetleri ve teknik uyarılar kalktı; yeni sürüm, notları ve tek bir "İndir ve Güncelle" düğmesi görünür.
- Kurulumdan hemen önce veritabanı yedeklenir ve kayıt günlüğü düzgün kapatılır.

### Kaldırıldı
- Eski, elle yazılmış güncelleyici ve imzalama betikleri.

### Bilinen
- Portable sürüm kendini güncellemez; yeni ZIP'in bağlantısı gösterilir.

## [1.4.1] - 2026-11-27

### Düzeltildi
- **Güncelleme görünmüyordu:** Eski bir sürümden kalan ayar, güncelleme denetimini hep 1.3.0'a bakmaya zorluyordu. Bu ayar açılışta silinir; denetim her zaman GitHub'daki en son sürüme bakar. 1.4.0 ve öncesi bu sürümü göremeyeceği için 1.4.1 bir kez elle kurulmalıdır.
- **Maskot güncellemeyi kaçırıyordu:** Açılış denetimi maskot hazır olmadan biterse bildirim kayboluyordu; maskot artık sonucu kendisi sorar.
- **"Güncel" rozeti:** Hiç denetim yapılmadan "Güncel" yazmıyor.
- **Ekran görüntüsü panoya düşmeyebiliyordu:** Pano geçmişi metin içermeyen içerikte (ekran görüntüsü, resim) panoyu hiç açmaz ve yazan programın bitirmesini bekler.
- **Tetikler bir süre çalışmayabiliyordu:** Windows klavye dinleyicisini haber vermeden kaldırırsa Meetin bunu birkaç saniyede fark edip yeniden kurar.

### Değişti
- Güncelleme denetimi, genişletme hataları ve klavye dinleyicisinin yeniden kurulması kayıt günlüğüne yazılır (yalnız hata türü; yazılan metin asla yazılmaz).

## [1.4.0] - 2026-11-27 (Güvenlik ve kararlılık)

1.3.2–1.3.10 arasındaki düzeltmelerin toplu sürümü:

- **Parola kutuları:** Meetin parola alanlarında tuşlara hiç dokunmaz.
- **Hızlı yazma:** Genişletme sırasında basılan tuşlar sırası bozulmadan yazılır; Backspace ile geri alma yanlış metni silmez.
- **Pano korunur:** Ekran görüntüsü, Office grafiği, Excel/Word içeriği genişletmeden sonra eksiksiz geri gelir; Win+V geçmişinde çift kayıt oluşmaz.
- **Kayıt günlüğü:** Çökme ve hatalar `logs\meetin.log`'a yazılır (Ayarlar › Genel'den açılır); kişisel içerik yazılmaz.
- **Portable:** ZIP tek `Meetin` klasörü açar; veriler kullanıcı klasöründe, yedekler `data\backups`'ta; başka bilgisayarda yedekten geri yükleme önerilir. WebView2 yoksa açılışta kurulması önerilir.
- **Hafiflik:** Klavye dinleyicisi her tuşta 0,25 ms'nin altında çalışır; pano geçmişi boştayken işlemci kullanmaz.
- **Güvenlik:** Arayüz için içerik güvenlik politikası (CSP) açıldı.

## [1.3.10] - 2026-11-27

### Değişti
- **Pano geçmişi olay tabanlı:** Meetin panoyu 0,9 saniyede bir yoklamak yerine Windows'un "pano değişti" bildirimini bekler; boştayken işlemciyi hiç uyandırmaz.

### Güvenlik
- **İçerik güvenlik politikası (CSP) açıldı:** Arayüz yalnız kendi dosyalarını, kendi resim/ses verisini ve Meetin çekirdeğiyle iletişimi kullanabilir; dışarıdan betik, çerçeve ya da bağlantı yüklenemez. Engellenen bir şey olursa kayıt günlüğüne yazılır.

## [1.3.9] - 2026-11-27

### Düzeltildi
- **Meetin'in kendi penceresinde yazarken gecikme:** Klavye dinleyicisi pencere başlığını okurken, pencere Meetin'e aitse onun yanıtını bekliyordu (ölçümde 31 ms'ye kadar). Başlık artık beklemeden okunur.
- Program değişince ilk tuştaki gecikme kaldırıldı; program adı arka planda önceden alınır.
- Tepki süresi ölçümüne artık yalnız Meetin'in kendi işi girer; bilgisayardaki diğer programların klavye kancaları sayılmaz.

### Değişti
- Kayıt günlüğünde tarih ve saat Türkçe biçimde: `27.11.2026 11:03:03.908`.

## [1.3.8] - 2026-11-27

### Değişti
- **Daha hafif klavye dinleme:** Etkin programın adı artık her tuşta yeniden sorgulanmaz; yalnız ön plandaki program değişince alınır. Pencere başlığı (sekmeye göre kurallar için) her zaman günceldir.
- Klavye dinleyicisinin tepki süresi ölçülür; en uzun süre ve 1 ms'yi aşan çağrı sayısı kapanışta kayıt günlüğüne yazılır.

## [1.3.7] - 2026-11-27

### Değişti
- **Portable veri yeri:** Portable sürüm de verisini kullanıcı klasöründe (`%APPDATA%\Meetin`) tutar; güncellemede ya da klasör silinince veri kaybolmaz. Yedekler portable klasördeki `data\backups` altına yazılır.
- Portable sürüm başka bir bilgisayarda ilk kez açılınca, orada veri yoksa klasördeki en son yedekten geri yüklemeyi önerir.

### Eklendi
- **WebView2 denetimi:** Bilgisayarda WebView2 yoksa Meetin açılışta sorar; onay verilirse Microsoft'un resmî kurulum dosyasını indirir, imzasını doğrular ve kurar.

## [1.3.6] - 2026-11-27

### Değişti
- **Portable sürüm klasörüyle gelir:** ZIP açılınca tek bir `Meetin` klasörü çıkar; içinde `Meetin.exe`, `portable.flag` ve verilerin, yedeklerin, günlüklerin tutulduğu `data` klasörü bulunur. USB bellekte taşınabilir.

### Düzeltildi
- **Portable sürüm verisini yanlış yere yazıyordu:** Önceki ZIP'lerde bayrak dosyası eksikti ve veriler `%APPDATA%Meetin`'e gidiyordu. Yeni portable sürüm ilk açılışta bu bilgisayardaki eski veriyi bulursa kopyalamayı önerir (asıl veri yerinde kalır).
- Veri klasörü yazılamıyorsa (salt okunur USB gibi) Meetin çökmek yerine anlaşılır bir uyarı gösterir.

## [1.3.5] - 2026-11-27

### Eklendi
- **Kayıt günlüğü (çökme tanısı):** Veri klasöründe `logsmeetin.log` (1 MB'da döner, son 5 dosya). Açılış bilgisi (sürüm, Windows yapı numarası, kurulumlu/portable, WebView2 sürümü), hatalar, program çökmeleri (Rust panikleri ve Windows istisnaları), arayüz hataları ve önceki oturumun düzgün kapanmadığı kaydedilir.
- Ayarlar › Genel: veri klasörünün yanında "Kayıt günlüğü klasörünü aç" simge düğmesi.
- **Gizlilik:** Günlüğe tuş, ifade metni, kısaltma, pano içeriği, pencere başlığı ya da kullanıcı klasör yolu yazılmaz; otomatik test bu kuralı denetler.

### Kaldırıldı
- Duvara çarpma seslerinden "power punch" sesi.

## [1.3.4] - 2026-11-27

### Düzeltildi
- **Pano korunuyor (§1.3):** Uzun ya da biçimli ifade genişletilirken panodaki ekran görüntüsü, Office grafiği veya Excel/Word içeriği artık eksiksiz geri gelir. Önceden resim ve grafik tutamaçları yanlış kopyalanıp kaybolabiliyordu.
- **Sabit bekleme kalktı:** Meetin metni panoya "istenince ver" diye koyar ve eski panoyu ancak hedef program metni gerçekten okuduktan sonra geri yükler. Yavaş açılan Word gibi programlarda eski panonun yapıştırılması önlendi.
- Geri yüklenen pano içeriği Win+V geçmişine ve Meetin pano geçmişine ikinci kez düşmez.
- Seçili metni Ctrl+C ile okurken sabit 70 ms yerine panonun gerçekten değişmesi beklenir.

## [1.3.3] - 2026-11-27

### Düzeltildi
- **Hızlı yazarken harf sırası (§1.3):** Genişletme metni yazılırken basılan tuşlar artık araya karışmaz; bekletilir ve genişletme bitince aynı sırayla gönderilir. Tetik tuşuna basıldığı anda bekletme başlar, art arda iki kısaltmada da sıra korunur.
- Backspace ile geri alma, genişletmeden sonra yazmaya devam edilince artık yanlış metni silmez.
- Bekletme en fazla 3 saniye ve 256 tuş sürer; bir aksaklıkta klavye kilitlenmez.

## [1.3.2] - 2026-11-27

### Düzeltildi
- **Parola kutularında tam geçiş (§7.4):** Odak bir parola kutusuna geçtiğinde Meetin artık tuşları hiç işlemez: arabelleğe almaz, tetik tuşunu yutmaz, öneri göstermez. Önceden kontrol yalnızca genişletme anında yapılıyordu ve parola kısaltmayla bitip tetiğe basılırsa harf sırası bozulabiliyordu.
- Odak durumu ayrı bir iş parçacığında UI Automation ile sorgulanır; klavye kancası beklemez. Sorgu sonucu gelene kadar tuşlar dokunulmadan geçirilir.

## [1.3.1] - 2026-11-27 (`latest.json` Ayrıştırma Düzeltmesi · Başlangıçta Otomatik Güncelleme)

### Düzeltmeler ve İyileştirmeler
- **`latest.json` `Byte[]` (`123`) ayrıştırma hatası giderildi:** GitHub Releases'in `application/octet-stream` yanıtında PowerShell 5.1 `.Content`'in ham baytları tam sayı dizisi olarak yazdırması sorunu `-OutFile` + Rust `decode_manifest_bytes` (UTF-8 & BOM temizliği) akışıyla çözüldü; Türkçe sürüm notları artık kayıpsız okunur.
- **Başlangıçta otomatik güncelleme denetimi ve bildirim:** Açılış denetimi olay dinleyicilerinin hazır olması için 3 sn gecikmeli çalışır ve sonucu önbellekte saklar; yeni sürüm bulunduğunda ana pencerede tek tıkla **Güncelle** bildirim çubuğu açılır ve **Ayarlar › Güncelleme** içinden **Başlangıçta otomatik güncelleme kontrolü** açılıp kapatılabilir.

## [1.3.0] - 2026-11-26 (Mica/Acrylic · .mee ZIP Medya · WYSIWYG & İngilizce · İmzalı Güncelleme · Yardım Merkezi · UAT/Kararlılık)

### Eklenenler ve İyileştirmeler
- **Faz A · Windows 11 Mica / Acrylic saydamlığı:** `Win32_Graphics_Dwm` ile Windows 11 ana penceresinde gerçek **Mica**, arama/ekleme/form adalarında **Acrylic** arka plan, kompakt maskot ve Windows 10'da güvenli Fluent geri düşümü + `DWMWA_USE_IMMERSIVE_DARK_MODE` canlı senkronu eklendi.
- **Faz B · `.mee` Zengin Medya ZIP arşivi:** Standart ZIP (`manifest.json`, `library.json`, SHA-256 tekilleştirilmiş `assets/<hash>.<ext>`) dışa/içe aktarma desteği getirildi; eski düz JSON `.mee`/`.meetin` dosyalarıyla geriye dönük tam uyumluluk, bozuk arşiv/CRC-32/path-traversal doğrulaması ve düzenleyiciye görsel ekleme/önizleme eklendi.
- **Faz C · Tam WYSIWYG düzenleyici ve İngilizce (`en.json`):** Canlı `RichEditor` (Kalın, İtalik, Altı çizili, Madde/Numaralı liste, URL doğrulamalı Bağlantı, Biçimi temizle, Görsel ekle, Değişken ekle + XSS beyaz liste temizleyici, CF_HTML/RTF `ol`/`a` desteği) ve **Ayarlar › Dil** altından yeniden başlatmadan tüm pencerelerde anında geçiş yapan **Türkçe / English** desteği eklendi.
- **Faz D · Kriptografik İmzalı Sessiz Güncelleme:** Windows CNG ECDSA P-256 + akış SHA-256 doğrulamalı `install_verified_update` komutu (`Meetin` NSIS `/S` sessiz kurulum/yeniden başlatma ve Portable `Meetin.old.exe` yükseltme), **Ayarlar › Güncelleme** içinde imza rozeti + tek tık **"İndir ve Güncelle"**, isteğe bağlı CI imzalama adımları ve imzalama betikleri (`scripts/generate-signing-keys.ps1`, `scripts/sign-manifest.ps1`, `docs/GUNCELLEME_IMZALAMA.md`) eklendi.
- **Faz E · UAT & Kararlılık Altyapısı:** 6 hedef uygulama (`WINWORD.EXE`, `EXCEL.EXE`, `chrome.exe`, `slack.exe`, `notepad.exe`, `WindowsTerminal.exe`) için otomatik kabul test paketi (`uat_acceptance.rs`), 120k+ tuş / SQLite / `K32GetProcessMemoryInfo` bellek sızıntısı soak testleri (`stability_soak.rs`), `scripts/run-stability-soak.ps1` canlı 24 saat izleyici ve haftalık CI iş akışı (`.github/workflows/stability.yml`) eklendi; UAT sırasında yakalanan ASCII işlem adı Türkçe-`I` eşleşme farkı düzeltildi.
- **Uygulama içi Yardım Merkezi (`F1`) ve Gizlilik Temizliği:** Aranabilir **Yardım Merkezi** (`HelpView`) ve [docs/YARDIM.md](docs/YARDIM.md) eklendi; tüm arayüz, test, doküman ve gerçek uygulama ekran görüntüleri genel kullanıma uygun olarak temizlendi.

## [1.2.0] - 2026-11-26 (Ses Ayarları · Shift+F3 Döngüsü · Toplu Seçim · Sola Kaydır Sil · Klasör Renkleri)

### Eklenenler ve İyileştirmeler
- **Ayrı maskot ses kontrolleri & sağ-tık sessize alma:** Ana ses anahtarının yanında *Mee sesi*, *Fırlatma sesi* ve *Duvar çarpma sesi* ayrı ayrı açılıp kapatılabilir; rahatsız edici çığlık sesi kaldırıldı, otomatik *mee* sıklığı azaltıldı ve maskota sağ tıklayınca doğrudan **Sessize Al / Sesi Aç** eklendi.
- **Ardı ardına `Shift+F3` büyük/küçük harf döngüsü:** `Shift+F3` yapıştırma sonrası `Shift+Left` ile metni yeniden seçili bırakır ve fiziksel Shift tuşlarını temizler; böylece seçim bozulmadan art arda `küçük → İlk büyük → TÜMÜ BÜYÜK` geçişi yapılır.
- **Toplu seçme, sürükle-sil, sola kaydırıp silme & sağ-tık bağlam menüsü:** Listede onay kutusu / `Ctrl+Tık` / `Shift+Tık` ile toplu seçme; toplu veya tekli ifadeleri Çöp Kutusuna sürükleyerek ya da satırı sola kaydırıp kırmızı **Sil** ile silme; ifade ve klasörlerde özel sağ-tık bağlam menüsü (`Düzenle`, `Klasöre taşı/kopyala`, `Dışa aktar`, `Sil`, `Yeniden adlandır`, `Renk ata`).
- **Klasör renkleri, liste dışa aktarma & klasör etiket eşitleme:** Klasörlere 8 renk atanabilir; görüntülenen listeler veya seçili ifadeler doğrudan `.mee` / `CSV` / `.ahk` olarak dışa aktarılabilir; yeni/seçili klasör adı otomatik olarak etiketlere eklenir.
- **Yazı boyutu ayarı & sade güncellemeler:** *Ayarlar › Görünüm* altına **Yazı boyutu** (*Küçük / Normal / Büyük / Çok Büyük*) eklendi; varsayılan harf uyumu *Aynen getir* yapıldı, güncelleme URL'si arayüzden gizlendi, kullanıcı adı yer tutucusu sadeleştirildi ve `Harf uyumu` / `Büyük/Küçük Harf Uyumu` etiketleri güncellendi.
- **GitHub görsel galerisi:** `README.md` içine maskot ve gerçek uygulama ekran görüntüleri eklendi.

## [1.1.0] - 2026-11-26 (Çoklu Klasör · Otomatik Kaydetme · Shift+F3 · Pano & Ses İyileştirmeleri)

### Eklenenler ve İyileştirmeler
- **Evrensel `Shift+F3` büyük/küçük harf döngüsü:** Hangi programda olunursa olunsun seçili düzenlenebilir metinde `Shift+F3` ile `küçük → İlk harf büyük → TÜMÜ BÜYÜK` geçişi (`Ayarlar › Harf uyumu` üzerinden açılıp kapatılabilir).
- **Çoklu klasör üyeliği, sürükle-bırak & tekil kısaltma:** İfadeler sürükle-bırak ile klasörlere taşınabilir; `Ctrl` basılı tutularak bırakılırsa silinmeden hedef klasöre de eklenir (birden fazla klasörde yer alır). Aynı kısaltmanın birden fazla kez oluşturulması veritabanı düzeyinde engellenir.
- **Otomatik kaydetme ve içerik→açıklama eşitleme:** İfade ekleme/düzenleme taslakları 650 ms sonra otomatik kaydedilir; içeriğe yazılan ilk satır, açıklama alanına elle müdahale edilmediği sürece açıklamaya otomatik yansır.
- **Daraltılabilir sol menü, kompakt harf uyumu ve bağlantı simgesi:** Sol menü daraltılıp genişletilebilir ve son görünüm ayarları hatırlanır; içerik çubuğundaki `Bağ` metni bağlantı simgesine, `Harf uyumu` ise açılır menülü kompakt `Aa`/`A=`/`AA` simgesine dönüştürüldü.
- **Açık uygulama algılama & hızlı klasör oluşturma:** Kurallar ve Dışlanan Programlar ekranlarında o an çalışan pencereli `.exe` uygulamaları otomatik listelenir; Hızlı İfade Ekleme adasında klasör listesi altından tek adımda yeni klasör oluşturulabilir.
- **Pano geçmişi ayarları ve harf dönüştürerek kopyalama:** `Genel` ayarlarına `Panoyu hatırla` ve `Saklanan son kopya sayısı` (varsayılan `10`) eklendi; Pano Geçmişi kartlarına `Kopyala`, `TÜMÜ BÜYÜK`, `tümü küçük`, `İlk Harf Büyük` düğmeleri eklendi.
- **Otomatik kısaltma öneri kuralı:** Ayarlardan `İlk harfler`, `İlk kelime`, `Son kelime` veya `Etiket` seçilebilir.
- **Gerçek fırlatma/duvar çarpma sesleri ve daha belirgin ikonlar:** `sounds/` klasöründeki whoosh, scream ve 3 darbe/çarpma MP3 efekti bağlandı; `icon.ico` ve tepsi ikonları tüm görev çubuğu boyutları için büyütülüp keskinleştirildi.
- **Sağ-tık web menüsü kapatıldı, AppData varsayılanı ve `.mee` uzantısı:** Ana pencerede WebView2 sağ-tık menüsü engellendi; veriler taşınabilir sürüm dahil `%APPDATA%\Meetin` altında saklanır, varsayılan dışlanan exe listesi ve `Uzman arayüzü` metinleri kaldırıldı, `.meetin` yerine `.mee` uzantısına geçildi.
- **Atlanan özellikler yol haritası:** `docs/ATLANANLAR_YOL_HARITASI.md` oluşturuldu.

## [1.0.1] - 2026-11-26 (Başlangıç State Düzeltmesi · Gerçek Sesler · Aksan Katlama · GitHub Release)

### Düzeltmeler ve İyileştirmeler
- **`state not managed` başlangıç hatası giderildi:** `HookController` ve `AppState` artık pencere açılmadan önce `Builder::manage()` üzerinde kaydediliyor; açılışta `list_phrases` yarış durumu oluşmaz.
- **Gerçek maskot sesleri:** Kullanıcı tarafından eklenen `baaa.mp3` koyun sesi olarak bağlandı; sürükleyip fırlatma anında Web Audio hava vınlaması (whoosh) efekti eklendi (`Maskot` ayarlarından test edilebilir).
- **Kısayol yakalayıcı ve ifade kısayolları:** Ayarlar ve ifade düzenleyicide tuşa basarak `Ctrl+Alt+...` biçiminde kısayol kaydetme desteği, ifadeye özel atanmış kısayolların genel kısayol olarak tetiklenmesi.
- **Aksanları yoksay & AppData kısayolu:** Türkçe aksanlı harfleri (`ç/ğ/ı/ö/ş/ü/â/î/û`) aksansız karşılıklarıyla eşitleyen `Aksanları yoksay` ayarı ve `Genel` altında kullanıcı AppData klasörünü açan `Klasörü Aç` düğmesi.
- **Arayüz temizliği ve ipuçları (tooltips):** Örnek metinler sadeleştirildi, tüm düğme ve alanlara açıklayıcı Türkçe ipuçları eklendi.
- **GitHub Releases ve `https://` güncelleme:** `.github/workflows/release.yml` sürüm iş akışı ve `updater.rs` içinde `https://` `latest.json` okuyucusu eklendi.

## [1.0.0] - 2026-11-26 (M6.10 · Kararlı Sürüm)

### Eklenenler ve İyileştirmeler
- **Salt okunur portable dayanıklılığı:** `Storage::open` salt okunur ortamlarda (ör. salt okunur USB) mevcut `meetin.db` dosyasını otomatik salt okunur kipte (`SQLITE_OPEN_READ_ONLY`) açarak sorunsuz okuma ve genişletme sağlar.
- **Sürüm belgeleri ve dağıtım paketi:** `README.md` (SmartScreen notu ve kısayol/kurulum rehberi dahil) oluşturuldu; release çalıştırılabilir dosya ve `Meetin_1.0.0_portable.zip` paketi doğrulandı.

## [0.5.9] - 2026-11-26 (Öneri Adası M6.7 · Başlangıç M6.8 · Paketleme & Güncelleyici M6.9)

### Eklenenler
- **Yazarken Öneri Adası (M6.7):** 2+ harfte önek eşleşmesiyle en fazla 3 kısaltma hapı gösteren odak çalmayan öneri şeridi, `Tab` veya tıkla tamamlama; parola kutuları ve dışlanan programlarda otomatik gizli.
- **Windows Başlangıcı ve Yönetici Görevi (M6.8):** `HKCU\...\Run` üzerinden Windows ile başlatma, UAC istemeden `schtasks` (`/RL HIGHEST`) ile yönetici görevi oluşturma ve canlı yükseltme rozeti.
- **Paketleme ve Güncelleyici (M6.9):** Türkçe NSIS kurulum + WebView2 bootstrapper yapılandırması, `scripts/package-portable.ps1` portable ZIP betiği, `latest.json` ayrıştırıcısı, maskot güncelleme noktası ve `Meetin.old.exe` öz-güncelleme hazırlayıcısı (`data\` korunur).

## [0.5.6] - 2026-11-26 (Ayarlar M6.4 · Yedek Geri Yükleme M6.5 · İlk Açılış M6.6)

### Eklenenler
- **Canlı Ayar Sayfaları (M6.4):** Tetikleme tuş grupları (Boşluk / Enter / Tab / Noktalama), Harf uyumu örnek tablosu, Maskot boyut (`small`/`normal`/`large`) ve Mee sesi tercihleri, çakışma kontrollü Kısayol düzenleyici ve Dışlanan Programlar yönetimi veritabanı ve klavye kancasına canlı bağlandı.
- **Yedekleme ve Emniyetli Geri Yükleme (M6.5):** `create_backup_now`, `list_backups` ve `restore_backup` ile `backups\` içindeki SQLite yedeklerini listeleme ve mevcut veritabanının `pre-restore-*` emniyet yedeğini alarak tek tıkla geri yükleme.
- **İlk Açılış Tanıtımı (M6.6):** Uyuyan koyundan (`sleep` → `hop`) uyanan 3 adımlı tanıtım sihirbazı, isim sorma ve isteğe bağlı `mrb` başlangıç ifadesi.

## [0.5.3] - 2026-11-26 (Windows 11 Görsel Tasarım + Tema Sistemi M6.1–M6.3)

### Eklenenler ve İyileştirmeler
- **Windows 11 / Fluent 2 Uzman Arayüzü:** Kesintisiz 3 sütunlu yerleşim (kenar çubuğunda Son Kullanılanlar, Pano Geçmişi, Klasörler, Çöp Kutusu, Haftalık Kazanç kartı ve Ayarlar; orta sütunda kompakt kart listesi; sağda inline başlık, etiket çipleri, birleşik `İçerik` kartı ve canlı değişken hapları, `Kısaltma` / `Kısayol tuşu` yan yana alanı, `Kurallar` çipleri ve kullanım kartları).
- **OKLCH Palet Üretici (M6.1):** Sıfır bağımlılıkla 11 basamaklı vurgu ölçeği, vurgu tonundan türetilen nötrler, açık/koyu tema ve tüm çiftlerde WCAG ≥ 4,5:1 karşıtlık güvencesi.
- **Windows Tema Senkronizasyonu (M6.2):** Registry (`AppsUseLightTheme` + `DWM\AccentColor`) üzerinden Windows açık/koyu modu ve vurgu rengini 2 saniyelik izleyiciyle tüm pencerelere (`main`, `mascot`, `bubble`, `hoop`) canlı yansıtma, `forced-colors` yüksek karşıtlık desteği.
- **Ayarlar & Görünüm Sayfası (M6.3):** Üç düzeyli renk özelleştirme (Sistemle uyumlu / Ana renk + Ton kaydırıcı / Rol bazlı tek tek düzenleme ve WCAG karşıtlık rozetleri), Canlı Önizleme paneli, Ada yüzeyi ve saydamlık ayarları ile `.meetin-tema` içe/dışa aktarma.

## [0.5.0] - 2026-11-26 (M5 · Uzman Arayüzü)

### Eklenenler
- **Üç panelli Stüdyo arayüzü:** Sol kenar çubuğu (Tüm İfadeler, Son Kullanılanlar, Pano Geçmişi, İstatistikler, Çöp Kutusu ve Klasörler), orta arama/sıralama/aksiyon paneli ve sağda `İçerik` / `Kurallar` / `Geçmiş` sekmeli düzenleyici.
- **Zengin içerik ve değişken çubuğu:** Düzenleyicide kalın/italik/altı çizili biçimlendirme düğmeleri, tek tıkla değişken ekleme (`{tarih}`, `{saat}`, `{pano}`, `{imleç}`, `{alan:…}`, `{ifade:…}`) ve ifade başına uygulama kuralı yönetimi.
- **Sürüm geçmişi ve Çöp Kutusu:** `list_phrase_versions` / `restore_phrase_version` ile tek tıkla eski sürüme dönüş; 30 günlük otomatik temizlik (`purge_expired_trash`) ve kalıcı silme/boşaltma.
- **Pano geçmişi izleyici:** Arka planda son 100 metin kopyasını kaynak uygulama bilgisiyle kaydeder (`ExcludeClipboardContentFromMonitorProcessing` ve `CanIncludeInClipboardHistory = 0` hassas kopyaları atlar) ve tek tıkla ifadeye dönüştürür.
- **Çok biçimli içe/dışa aktarma:** `.ahk` (AutoHotkey hotstring), `.txt` (boş satır blokları + tr-TR baş harf önerisi), Beeftext/Meetin JSON ve `.meetin` / CSV (UTF-8 BOM) / AHK dışa aktarımı.
- **Hızlı Toplu Ekle ve Komut Paleti (`Ctrl+K`):** Çok satırlı hızlı ifade girişi ve klavye odaklı komut/ifade arama paleti.

## [0.4.0] - 2026-11-26 (M4 · Zengin İçerik + Ada Kapatma)

### Eklenenler
- **Değişken çözümleyici (M4.1):** `{tarih}`, `{tarih:uzun}`, `{tarih:±g/h/a/y}` (artık yıl ve ay sonu uyumlu), `{saat}`, `{pano}`, `{imleç}`, `{alan:…}` ve döngü korumalı `{ifade:KISALTMA}`.
- **Biçimli metin yapıştırma (M4.2):** `CF_HTML` + Türkçe Unicode kaçışlı `RTF` + `CF_UNICODETEXT` ile Word/Outlook uyumlu biçimli yapıştırma, biçimsiz hedeflere düz metin.
- **`{imleç}` ve geri al (M4.3):** Genişletme sonrası gereken sayıda sol ok (`VK_LEFT`); genişletmeden hemen sonra `Backspace` ile tek adımda kısaltmaya geri dönüş.
- **Alan doldurma adası (M4.4):** `{alan:İsim}` ve `{alan:Seçenek|A,B}` alanları için kompakt form adası (`Tab` / `Enter` / `Esc`).
- **Program kuralları ve yapıştırma yöntemi (M4.5):** `get_phrase_app_rules` / `set_phrase_app_rules` DB API'si ve Windows Terminal (`wt.exe`, `windowsterminal.exe`) için `Ctrl+Shift+V` desteği.
- **Ada içi maskot kapatma:** Arama, Ekleme veya Alan Doldurma adası açıkken üstteki maskot simgesine tekrar tıklayınca ada penceresi kapanır.

## [0.3.1] - 2026-11-26

### İyileştirmeler
- **Sürüklerken Süper Koyun:** Maskot tutulup sürüklenirken de kırmızı pelerinini giyer ve çekilen yöne doğru toynağını uzatır.
- **Başparmak Onay tetikleri ve yazısız genişletme:** Yeni ifade eklendiğinde (`phrase-created`) ve ifade genişletildiğinde (`phrase-expanded`) yazı/hap göstermeden yalnızca Başparmak Onay (`thumbsup`) animasyonu oynatılır.
- **Geri silip yeniden yazma hafızası:** Eşleşmeyen noktalama/tetik tuşlarında arabellek sıfırlanmak yerine geçmişte tutulur; böylece yazım hatası veya noktalama girip Backspace ile sildikten sonra kısaltma tamamlandığında genişletme sorunsuz tetiklenir.

## [0.3.0] - 2026-11-26

### Eklenenler
- **Başparmak Onay (`thumbsup`) animasyonu:** 1. görselden uyarlanan iki yanda yukarı kalkık toynak-başparmak ve özgüvenli gülümseme tepkisi. CSV içe aktarma tamamlandığında (`file-imported`) ve basket atıldığında oynar.
- **Süper Koyun (`super`) uçuş modu:** 2. görselden uyarlanan dalgalanan kırmızı pelerin ve hız vektörü yönüne (`flightAngleDeg`) uzanan toynak animasyonu. Fırlatılınca otomatik giyer, kenarlardan sektikçe yönünü günceller.
- **Masaüstü Basketbol Mini Oyunu:** Maskot sağ tık menüsünden açılan şeffaf pota (`hoop` penceresi), yerçekimli parabol fiziği, file animasyonu, skor/seri sayacı ve basket sonrası yeni pota konumu.

## [0.2.6] - 2026-11-26

### Eklenenler
- **Her yönde 2D sallama:** `shakeDetector` artık yatay, dikey ve çapraz fark etmeksizin tüm yönlerdeki sallamayı algılayarak uzman ekranını açıp kapatır.
- **İvmeli fırlatma ve ekran köşelerinden sekme:** `throwPhysics` ve `get_mascot_monitor_bounds` ile maskotu sürükleyip fırlatabilirsiniz. Hız kademesine göre maskot sevinir (`hop`) veya meler (`baa`); yüksek hızda ekran kenar ve köşelerine çarpıp esnekçe seker, sürtünmeyle durur.

## [0.2.5] - 2026-11-26

### Eklenenler
- **Maskotu sallayarak uzman ekranını aç/kapa:** Koyun tutulup hızlıca sağa-sola sallandığında (`shakeDetector`) ayrıntılı uzman penceresi açılır; tekrar sallandığında gizlenir.

## [0.2.4] - 2026-11-26 (M3.1–M3.4 · İfade Ekleme Yolları)

### Eklenenler
- **Seçili metni okuma (M3.1):** `selection/` modülü UI Automation `IUIAutomationTextPattern` üzerinden seçili metni okur (parola kutularını reddeder); desteklemeyen uygulamalarda panoyu yedekleyip `Ctrl+C` ile okur ve panoyu eksiksiz geri yükler.
- **Seçim algılama ve `+ Ekle` balonu (M3.2):** Fare sürükleme / çift-üç tık seçimi sonrası ~300 ms bekleyip imlecin yanında odak çalmayan şeffaf `+ Ekle` balonu açılır; 3 sn içinde ya da yazma/tıklama devam edince sessizce gizlenir. `photoshop.exe` ve dışlanan programlarda gizlenir.
- **Ekleme adası ve üç ekleme yolu (M3.3 & M3.4):**
  - Seçim balonu, `Ctrl+Alt+E` kısayolu ve maskotu ≥ 450 ms basılı tutup sıkma (`open_add_from_squeeze`) ile Ekleme Adası açılır.
  - tr-TR baş harf kısaltma önerisi (`"Metin ile Pratik Yazım"` → `"MİPY"`), anlık çakışma uyarısı, klasör ve etiket alanları, `"Panodakini ifade yap"`, `"Ayrıntılı düzenle"` ve `Enter` ile kaydedince `eat` animasyonu + onay hapı.

## [0.1.8] - 2026-11-26

### Düzeltilenler
- **Maskot ve Arama Adası serbest taşıma:** `WS_EX_NOACTIVATE` ile çakışan `startDragging()` yerine `setPointerCapture` + `SetWindowPos(..., SWP_NOACTIVATE)` tabanlı akıcı sürükleme getirildi. Artık hem maskot hem de açılan Arama Adası üst çubuğundan serbestçe sürüklenebilir.
- **Tepkisellik ve ekran sınır koruması:** `pointercancel`/`lostpointercapture` temizliği ile maskotun takılı kalması giderildi; açılan ada ekran dışına taşmayacak şekilde monitör sınırlarına hizalanır ve kapanınca eski maskot konumuna döner.

## [0.1.7] - 2026-11-26

### Eklenenler ve Düzeltilenler
- **Maskot penceresi gerçek saydamlığı:** `html.is-mascot-window` kök kuralı ve WebView2 şeffaf arka plan rengi (`Color(0, 0, 0, 0)`) ile maskot arka planındaki opak kare kaldırıldı.
- **Evrensel `Esc` ve odak kaybı kapanışı:** Arama adası veya sağ tık menüsü açıkken odak nerede olursa olsun `Esc` ile ya da pencere odak kaybettiğinde otomatik olarak maskot durumuna dönülür.
- **Tek tıkla çalıştırma:** Proje köküne `Start.bat` eklendi.

## [0.1.6] - 2026-11-26 (M2.1–M2.6 · Maskot ve Yüzen Ada)

### Eklenenler
- **Maskot bileşeni ve durum makinesi (M2.2):** `MeetinSheep` (`docs/meetin-maskot.svg` ve `docs/meetin-maskot-animasyon.html` birebir Harman B SVG yapısı, katman adları ve 9 CSS animasyonu: `idle`, `graze`, `baa`, `stare`, `sleep`, `eat`, `hop`, `sad`, `squeeze`), göz bebeği takibi, "kendi hâlinde" modu, `prefers-reduced-motion`, `forced-colors`, gizliyken animasyon durdurma ve varsayılan kapalı Web Audio mee sesi.
- **Yüzen maskot penceresi (M2.3):** Şeffaf, çerçevesiz, her zaman üstte ve `WS_EX_NOACTIVATE` korumalı `mascot` penceresi; sürükleyip konum hatırlama; tek tık (Arama Adası) / çift tık (Uzman Arayüzü) / basılı tut (sıkma) / sağ tık kısa menü; `Ctrl+Alt+Space` göster/gizle; `Ctrl+Alt+F` arama adası; `Ctrl+Alt+S` uzman arayüzü; tam ekran uygulamalarda otomatik gizlenme.
- **Ada morph ve bulanık arama (M2.4):** Maskot ↔ hap ↔ arama adası yaylı morph geçişleri, `fuse.js` ile bulanık arama (10.000 ifadede < 30 ms), ↑↓ gezinme, sağ önizleme paneli, Esc ile kapanma ve Enter ile odak geri verilerek doğrudan yapıştırma.
- **Onay hapı ve yönetici rozeti (M2.5 & M2.6):** Genişletme sonrası `hop` + 1,2 sn onay hapı, hata durumunda `sad`, duraklatmada `sleep`; yükseltilmiş (yönetici) pencerede kalkan rozeti ve ipucu.

## [0.0.11] - 2026-11-26

### Düzeltilenler
- **Windows 11 Not Defteri (`notepad.exe`) uyumu:**
  - `OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION)` + `QueryFullProcessImageNameW` kullanılarak paketlenmiş WinUI 3 uygulamalarının işlem adı güvenilir şekilde okunuyor.
  - Tüm sanal tuş gönderimlerinde (`VK_BACK`, `VK_RETURN`, `VK_TAB`, `Ctrl+V`) `MapVirtualKeyW` donanım tarama kodu (`wScan`) eklendi.
  - `notepad.exe` için kısa metinlerde dahi panoyu koruyarak yapıştırma (`CLIPBOARD_PREFERRED_PROCESSES`) ve Backspace sonrası kısa TSF yerleşme süresi eklendi.
  - Kanca iş parçacığında `GetKeyboardState` yerine `GetAsyncKeyState` / `GetKeyState` ile Shift, CapsLock ve AltGr durumu doğru okunuyor.

## [0.0.10] - 2026-11-26 (M1.0–M1.9 · Motor çekirdeği tamamlandı, M1.10 elle kabul testine hazır)

### Eklenenler
- **Proje iskeleti (M1.0):** Tauri 2 + React 19 + TypeScript (Vite) yapısı, §10 modül yerleşimi, Vitest ve `cargo test` kurulumu.
- **tr-TR harf kuralları (M1.1):** `tr_upper`, `tr_lower`, `tr_title`, `normalize_abbr`, `apply_case` (Yazışa uy / Aynen getir / Birebir eşleşme) ve isteğe bağlı noktasız/noktalı i eşitleme ayarı; çekirdekte standart `to_uppercase()` kullanılmadı.
- **Eşleme motoru (M1.2):** Bellek içi kısaltma indeksi, kelime başı kontrolü (`xMİPY` genişlemez), çok kelimeli kısaltma desteği (`İYİ GÜNLER`), §3.1 tetik tuşları, program kuralları arayüzü ve 10.000 ifadede < 1 ms arama testi.
- **SQLite katmanı (M1.3):** `rusqlite` (bundled), WAL modu, otomatik şema geçişi (`schema_migrations` v1 — §7.1 tüm tabloları), transaction içi CRUD, `deleted_at` çöp kutusu ve `%APPDATA%\Meetin\` / `portable.flag → .\data\` veri yolu seçimi.
- **Otomatik yedekleme (M1.4):** İlk açılışta ve kapanışta `VACUUM INTO backups\meetin-YYYY-MM-DD.db`, son 30 kopya rotasyonu.
- **Klavye ve fare kancası (M1.5):** Ayrı iş parçacığında `WH_KEYBOARD_LL` + `WH_MOUSE_LL`, `ToUnicodeEx` (`uFlags=0x4` ile ölü tuş koruması), 64 karakterlik yalnız-bellek arabelleği, `dwExtraInfo` imza koruması, dışlanan programlar ve UI Automation `IsPassword` koruması.
- **Metin yazma motoru (M1.6 & M1.7):** ≤ 200 karakter için pano kullanmadan `SendInput` + `KEYEVENTF_UNICODE`; > 200 karakter için tüm biçimleri yedekleyip geri yükleyen ve Win+V geçmişine girmeyen pano yapıştırma.
- **Tepsi simgesi ve tek örnek (M1.8):** `tauri-plugin-single-instance`, 32 px sadeleştirilmiş Meetin koyunu tepsi simgesi (etkin/duraklatılmış durumları), `Ctrl+Alt+P` duraklat/sürdür kısayolu.
- **CSV içe aktarma ve ifade listesi (M1.9):** UTF-8 / Windows-1254 ve `,` / `;` otomatik algılama, sütun eşleme, önizleme ve çakışma stratejileri (atla / üzerine yaz / yeni kısaltma öner), sade ifade yönetimi ekranı ve `src/i18n/tr.json`.
