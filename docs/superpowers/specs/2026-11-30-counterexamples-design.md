# Alıştırmalarda karşı örnek: tasarım

## Amaç ve neden

Öğrencinin kodu denediği örnekte ve birkaç sabit gizli testte doğru çalışabilir, ama bir durumu atlamış olabilir. Site o durumu kendisi bulsun ve somut bir **karşı örnek** göstersin: "şu girdide kodun yanlış sonuç veriyor", girdisiyle, beklenen ve bulunan sonuçla, ve öğrencinin kendi kodunu o girdide adım adım izleyebileceği bir düğmeyle.

Bugün her alıştırmada 3–6 sabit gizli test var; bunları tutturan ama genelde yanlış olan bir kod "Doğru!" alabiliyor, ve başarısız kontrolde öğrenci girdiyi göremiyor (gizli test etiketleri görünüyor).

## Hedefler

- **Kontrol et**'te, sabit testlerden sonra küçük girdilerde sistematik arama: küçükten büyüğe bütün küçük girdiler ("küçük kapsam": bir hata varsa çoğu zaman küçük bir girdide de görünür). İlk uyuşmayan girdi en küçük karşı örnektir.
- Beklenen sonuç için ayrı tablo yok: her girdide sayfadaki örnek çözüm (`#ex-solution`) çalıştırılır.
- Karşı örnek açıkça gösterilir (çağrı, beklenen, bulunan, mevcut karşılaştırma çizimi) ve **Bu girdide izle** düğmesi öğrencinin kodunu o girdiyle animasyonlu çalıştırır.
- 19 alıştırmanın 17'sinde çalışır; her kod dilinde (Düğüm, Türkçe, C++, Java); tr/en/de.
- Sunucu yok, kurulum yok; her şey tarayıcıda.

## Hedef olmayanlar

- Alloy ya da başka bir çözücü (kullanıcı kararı: önce bu yol; Alloy'la girdi üretimi sonra, arama ağacı gibi bir iki alıştırmada denenecek).
- Kodun doğruluğunun kanıtı: arama sınırlıdır; karşı örnek bulunamaması kodun her girdide doğru olduğunu göstermez. Arayüz bunu iddia etmez.
- `exPascal` ve `exGridPaths`: girdisi olmayan, tek bir tabloyu dolduran alıştırmalar; kapsam dışı.
- Rastgele (her seferinde farklı) girdiler: arama belirlenimcidir; aynı kod her zaman aynı karşı örneği verir.
- Öğretmen sayfasında karşı örneklerin ayrı bir görünümü: sınıfa bugünkü sonuç biçimiyle gider.

## Anti-hedefler (çalışsa bile başarısızlık sayılır)

- Doğru bir çözüme yanlış karşı örnek göstermek. Örnek çözümün kendisi ve her alıştırma için bilinen doğru çözümler arama boyunca hiç karşı örnek vermemeli.
- Sekmenin donması ya da öğrencinin ne olduğunu anlamadan beklemesi. Arama parçalar hâlinde çalışır ve bir **yükleniyor ekranı** gösterir (kullanıcı kararı: makul süreler beklenebilir). Sınır: en çok 2000 girdi ve yaklaşık 5 saniye; hangisi önce dolarsa.
- Aramanın öğrencinin kendi çizimini, değişkenlerini ya da çıktı panelini bozması (mevcut "sessiz çalıştırma" kuralı).
- Gizli test kodunun açığa çıkması: `test` kodu (`build(4)`, `d1`, `load1()` gibi) ve hangi girdinin hangi gizli teste ait olduğu hiçbir yerde görünmez. Aramanın bulduğu girdi açıkça gösterilir; bu girdinin bir sabit testin girdisiyle aynı olması (boş liste, `""`, tek düğüm gibi en küçük girdiler kaçınılmaz olarak ortaktır) sorun değildir ve ayıklanmaz.

## Yaklaşımlar

1. **Tarayıcıda küçük kapsam taraması, örnek çözüme karşı (seçilen).** Girdi türü başına küçük bir üretici; beklenen değer sayfadaki çözümden. Her alıştırmada kendiliğinden çalışır.
2. **Alloy'u girdi üreticisi olarak kullanmak (TestEra tekniği).** Veri yapısı Alloy'da modellenir, alıştırma hazırlanırken küçük bütün örnekler üretilip sayfaya gömülür. Değişmezleri karmaşık yapılarda değerli; her alıştırmaya bir model ve derlemede Java ister. Sonraya bırakıldı; bu tasarımın üretici arayüzü, girdilerin hazır bir listeden gelmesine de izin verir.
3. **Öğrencinin kodunu Alloy'a çevirip doğrulamak.** Çevirici ve kontrol anında çalışan bir çözücü gerekir; sunucusuz sitede olmaz. Elendi.

Kullanıcı 1'i seçti; 2 sonra denenecek.

## Davranış

### Akış (Kontrol et)

1. Bugünkü gibi: öğrencinin bloğu çalışır (hata varsa deneme sayılmaz), gizli `test` ve `expect` değerlendirilir.
2. Alıştırmada `cases` tanımı varsa arama çalışır (sabit testler geçse de kalsa da).
3. Karşı örnek bulunursa alıştırma geçmiş sayılmaz: deneme sayılır, "Henüz değil." gösterilir.
4. Sabit testlerden biri tutmadıysa bugünkü satırlar aynen gösterilir; karşı örnek varsa listenin başına eklenir.
5. Karşı örnek yoksa ve sabit testler geçtiyse bugünkü "Doğru! Alıştırma tamam."

### Öğrencinin gördüğü

```
Henüz değil.
• Karşı örnek: isPalindrome("abca") — beklenen false, senin sonucun true
  [beklenen / senin sonucun çizimi]
  [ Bu girdide izle ]
```

- Çağrı, öğrencinin kod dilinde yazılır (C++'ta `isPalindrome("abca")`, liste için `reverse(1 → 2 → 3)` gibi okunur bir girdi gösterimi; dizi için `a = [3, 1, 2], n = 3` ve çağrı: dizi girdisi sayfadaki dizinin ilk `n` hücresidir, kalan hücreler `null`).
- Öğrencinin kodu o girdide hata verirse ya da sonsuz döngüye girerse: "Karşı örnek: `reverse(boş liste)` — kodun bu girdide hata verdi: <mevcut açıklamalı hata>".
- Çizim mevcut `dsvCompare` ile (liste, dizi, tek değer).
- **Bu girdide izle:** öğrencinin bloğunu yeniden çalıştırır, girdiyi kurar ve çağrıyı animasyonla çalıştırır (mevcut oynatıcı; adım adım, geri/ileri). Düzenleyicideki kod değişmez. Düğme, sayfa yeniden yüklenene ya da yeni bir kontrol yapılana kadar durur.
- Deneme geçmişi: karşı örnek, sonuç listesinin **ilk** öğesi olarak kaydedilir (`counter: true` işaretiyle; etiketi dilden bağımsız çağrı metni, "Karşı örnek:" öneki gösterilirken arayüz dilinde eklenir); geçmiş özetinde ve öğretmenin listesinde "ilk sorun" olarak o görünür; geçmişten açılınca çizimi görünür. "Bu girdide izle" yalnızca son kontrolün sonucunda bulunur (geçmişteki eski kod için değil).
- Sınıf: karşı örnek, sonuç listesinde bir satır olarak gider (bugünkü `{label, expected, actual, shape}` biçimi).

### Arama

- Girdiler küçükten büyüğe, sabit bir sırayla üretilir; ilk uyuşmazlıkta durulur.
- Her girdi için: girdi kurulur → örnek çözüm çalışır → sonuç alınır; girdi **yeniden** kurulur → öğrencinin fonksiyonu çalışır → sonuç alınır. (Fonksiyonlar girdiyi değiştirebilir; ikisi de taze girdi görür.)
- Karşılaştırma, sabit testlerdeki gibi JSON metni üzerinden (`walk(...)` ile liste, `Array.from` ile dizi).
- Örnek çözümün kendisi bir girdide hata verirse o girdi atlanır (alıştırmanın tanım alanı dışında sayılır); bu, yazar hatasını öğrenciye yansıtmamak içindir ve testlerde her alıştırma için "çözüm hiçbir girdide hata vermez" denetlenir.
- Sınır: en çok 2000 girdi, en çok ~5000 ms; dolunca arama biter (karşı örnek yok sayılır).
- Arama eşzamansızdır: kısa dilimlerle (~40 ms) çalışır, dilimler arasında tarayıcıya nefes aldırır. Bu sırada alıştırmanın kod ve çizim kartlarının üstünde bir yükleniyor ekranı durur: "Karşı örnek aranıyor… 120 / 400" ve bir ilerleme çubuğu; ekran tıklamaları keser (Kontrol et ve Çalıştır arama bitene kadar kullanılamaz), `aria-busy` ile duyurulur. Arama 300 ms'den kısa sürerse ekran hiç görünmez (titreme olmasın).
- Öğrencinin kodundaki sonsuz döngü ve derin özyineleme motorun mevcut sınırlarına takılır (1000 tur, 200 çağrı) ve hata olarak sayılır.

### Örnek çözümün çalıştırılması

- `#ex-solution` içindeki fonksiyon tanımları alınır (fonksiyon dışındaki satırlar, ör. deneme `print`'i, atılır), tanımlanan her fonksiyonun adı ve çağrıları bir önekle yeniden adlandırılır (`reverse` → `ref_reverse`; planlayıcının kararı: aynı programda iki sürüm yan yana durabilsin diye) ve sessizce çalıştırılır.
- Çözüm Düğüm'dür ve kod dilinden etkilenmez (bugünkü gizli test gibi).
- Öğrenci bir şekilde `ref_...` adını kullanırsa (kopya girişimi) bu ad öğrencinin kodu çalıştıktan sonra tanımlandığı için işe yaramaz; ayrıca önek rastgele bir sonekle üretilir.

### Alıştırma tanımı (`cases`)

Sayfadaki JSON'a eklenir:

```json
"cases": {
  "call": "isPalindrome($s)",
  "inputs": { "s": { "type": "text", "letters": "ab", "max": 4 } }
}
```

- `call`: karşılaştırılan ifade; `$ad` girdilerin yeri. Sonuç ifadesi ayrı olabilir (`"result": "walk($r)"`, `$r` çağrının değeri) ve çağrıdan sonra bakılan bir durum olabilir (`"result": "Array.from(a).slice(0, n)"`).
- `inputs`: ad → üretici. Birden çok girdi varsa birleşimler toplam boyuta göre küçükten büyüğe.
- Üretici türleri:
  - `text`: `letters` üzerindeki, uzunluğu 0…`max` metinler.
  - `list`: `values` üzerindeki 0…`max` düğümlü listeler; `min` (ör. `middle` için 1), `sorted: true` (azalmayan; `dedupe`, `isSorted` için sırasız da gerekir), `cycle: true` (son düğümün herhangi bir düğüme dönmesi dahil; `hasCycle`).
  - `array`: sayfadaki global diziyi doldurur (`name`, uzunluk değişkeni `n`): `values` üzerindeki 1…`max` uzunluklu diziler; `sorted: true` (ikili arama).
  - `number`: bir değer kümesi (aranan değer `x`, satır numarası `r`).
  - `matrix`: sayfadaki global matrisin hücrelerine birkaç hazır doldurma (ör. hepsi 1, artan, tek büyük hücre).
  - `tree`: 0…`max` düğümlü bütün ikili ağaç biçimleri; değerler 1, 2, 4, 8… (her düğümün katkısı ayırt edilsin diye).
  - `ops`: `push(v)`/`pop()` dizileri (boş yığında `pop` yok), uzunluk 1…`max`; sonuç: her `pop`'un değeri ve sondaki yığın.
  - `trie`: `words` içinden en çok `max` kelimelik kümeler (sayfadaki `insert` ile değil, motorun Trie düğümleriyle kurulur), yanında aranan kelime bir `text`.
  - `given`: hazır bir girdi listesi (ileride Alloy'un ürettikleri için).
- Her üretici bir girdiyi üç biçimde verebilmelidir: (1) program değeri (kurma), (2) öğrenciye gösterilen metin, (3) "Bu girdide izle" için Düğüm kodu.

### Alıştırma başına kapsam (17)

| Alıştırma | Çağrı / sonuç | Girdi |
|---|---|---|
| exPalindrome | `isPalindrome($s)` | text ab, ≤4 |
| exAnagram | `isAnagram($a, $b)` | iki text ab, ≤3 |
| exLength | `listLength($l)` | list ≤4 |
| exReverse | `walk(reverse($l))` | list ≤4 |
| exAppend | `walk(append($l, $v))` | list ≤3, number |
| exMiddle | `middle($l).data` | list 1…5, değerler sırayla 1…n |
| exDedupe | `walk(dedupe($l))` | sıralı list ≤4, tekrarlı |
| exIsSorted | `isSorted($l)` | list ≤4 (sıralı ve sırasız) |
| exHasCycle | `hasCycle($l)` | list ≤4, döngülü/döngüsüz |
| exStack | `ops` sonucu | push/pop dizileri ≤5 |
| exArrayMax | `findMax()` | array ≤4 |
| exBinarySearch | `search($x)` | sıralı array ≤5, number |
| exBubbleSort | `sortArray()` → dizi | array ≤4 |
| exRowSum | `rowSum($r)` | matrix doldurmaları, r |
| exTreeHeight | `height($t)` | tree ≤4 |
| exTreeSum | `treeSum($t)` | tree ≤4 |
| exTrieSearch | `search($root, $w)` | trie kümeleri, text ab ≤3 |

Sınırların son değerleri kurucunun: alıştırma başına toplam girdi sayısı 2000'i geçmeyecek, doğru çözümde arama tipik bir bilgisayarda 2 saniyenin altında bitecek ve bilinen tipik yanlış çözümler yakalanacak biçimde.

## Kısıtlar

- Motor PaperScript/ES5 (`js/linkedlist.js`); arama mantığı ayrı bir dosyada durur (`js/exercise-cases.js`, düz JS) ve motorla mevcut sessiz arayüzler üzerinden konuşur (`dsvRunQuiet`, `dsvEvalQuiet`, `dsvRunBlock`); gerekirse küçük ekler (ör. sessiz çalıştırmada adım sınırı).
- Sessiz çalıştırmalar öğrencinin çizimini ve çıktısını değiştirmez (mevcut `quietly()`).
- Mevcut testler geçmeye devam eder; alıştırmaların sabit testleri ve etiketleri değişmez. Tek istisna: "ilk tutmayan satır şu sabit beklentidir" diye varsayan birkaç mevcut test (ör. `tests/exercise.spec.js`'te karşılaştırma çizimi, yığın başlangıç kodu ve geçmiş özeti testleri) yeni sıraya göre güncellenir, çünkü karşı örnek artık ilk satırdır.
- Metinler tr/en/de (`js/i18n.js`).

## Testler

- Her alıştırma için: örnek çözüm arama boyunca karşı örnek vermez ve hiçbir girdide hata vermez; dört kod dilinde de geçer.
- Her alıştırma için en az bir "sabit testleri geçen ama yanlış" çözüm: arama onu yakalar ve beklenen en küçük karşı örneği verir (ör. palindromda yalnızca ilk ve son iki harfe bakan kod; `reverse`'te 4 düğüme özel kod; `findMax`'te ilk hücreyi atlayan kod).
- Hata veren ve sonsuz döngüye giren öğrenci kodu karşı örnek olarak raporlanır; sekme donmaz.
- Arama 2000 girdi / ~5 sn sınırına uyar; arama sürerken yükleniyor ekranı görünür ve düğmeler kullanılamaz, bitince kalkar; kontrolden sonra sayfanın kendi çizimi aynıdır.
- "Bu girdide izle": animasyon adımları oluşur, çizimde girdi görünür, düzenleyicideki kod değişmez.
- Deneme geçmişi ve sınıf gönderimi karşı örneği içerir; gizli test kodu (`build`, `load1`, `d1`…) hiçbir yerde görünmez (mevcut gizlilik testinin biçimi).
- Belirlenimcilik: aynı kod iki kontrolde aynı karşı örneği verir.

## Kurucuya bırakılanlar

- Üreticilerin iç yapısı ve sıralamanın ayrıntısı (boyuta göre artan olduğu sürece).
- Yeniden adlandırma önekinin biçimi.
- Girdi gösteriminin tam metni (ör. `1 → 2 → 3`, `boş liste`) ve üç dildeki ifadeler.
- "Bu girdide izle" çalışırken düğmenin durumu ve yerleşimi.
- README ve todo güncellemeleri.

## Planlayıcının kararları (onayda kontrol için)

1. Beklenen değer her girdide sayfadaki örnek çözümden gelir (ayrı cevap tablosu yok).
2. Karşı örneğin girdisi açık gösterilir; sabit gizli testler gizli kalır.
3. Arama sabit testler kalsa da çalışır; karşı örnek listenin başında gösterilir.
4. Karşı örnek bulunan kontrol başarısız deneme sayılır (ipuçları ve çözüm kuralları bugünkü gibi işler).
5. Örnek çözümün hata verdiği girdi atlanır.
6. "Bu girdide izle" düğmesi eklenir; yalnızca son kontrolde.
7. Pascal ve ızgarada yol sayısı kapsam dışı.
8. Aramanın gösterdiği girdi bir sabit testin girdisiyle aynı olabilir; ayıklanmaz. Gizli kalan şey gizli test kodu ve etiket–girdi eşleşmesidir.
10. Yükleniyor ekranı ve gevşek süre sınırı (2000 girdi / 5 sn) kullanıcının isteğidir; arama parçalı çalışır.
9. Karşı örnek kayıtta da ilk öğedir (geçmiş özeti ve öğretmen listesi onu gösterir); buna dayanan birkaç mevcut test güncellenir.
