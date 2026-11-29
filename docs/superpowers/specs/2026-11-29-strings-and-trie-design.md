# Metinler ve Trie: tasarım

İki parça, iki ayrı PR, bu sırayla: önce metinler (Trie metinleri kullanır), sonra Trie.

## Amaç ve neden

Ders müfredatındaki üç konu sitede adım adım görülebilsin: **palindrom**, **anagram** ve **Trie ile otomatik tamamlama**. Öğrenci metnin harf harf okunduğunu, harf sayaçlarının dolduğunu, Trie'nin kelime kelime büyüdüğünü ve önekten aşağı kelimelerin toplandığını görür. Bugün Düğüm'de metin yalnızca `print` içinde var (dil rehberi bunu sınır olarak yazıyor), düğüm verisi sayı, ağaç düğümünün yalnızca `.left/.right` alanı var; bu yüzden LCS sayfası bile harf yerine sayı kullanıyor.

## Hedefler

- Düğüm'e küçük, değiştirilemez bir metin türü: ders kitabındaki palindrom, anagram ve Trie kodunun yazılabildiği kadar.
- Ders kitabındaki biçimde Trie düğümü: 26 çocuklu dizi ve kelime sonu işareti.
- Metinlerin ve Trie'nin canvas'ta anlaşılır çizimi.
- C++, Java, Düğüm ve Türkçe kelimeli Düğüm görünümlerinin hepsinde çalışma (gösterme ve elle yazılan kodu çalıştırma).
- Dört ders sayfası, üç alıştırma; tr/en/de.

## Hedef olmayanlar

- Türk alfabesi: Trie ve harf sayaçları yalnızca `a`–`z` (26 harf). Kullanıcı kararı. Metin değişkenleri Türkçe harf tutabilir (yazdırılır, çizilir), ama harften sayıya geçişte `a`–`z` dışı bir harf açıklayıcı bir hatadır.
- Metni değiştirme (`s[i] = 'x'`), alt metin (`substring`), arama (`indexOf`), büyük/küçük harf çevirme, metinden sayıya çevirme.
- İki metnin tamamını `==` ile karşılaştırma (Java'da `equals` gerektirir; derslerdeki örnekler harf harf karşılaştırır). Düğüm'de bu, "harf harf karşılaştırın" diyen açıklayıcı bir hatadır. Harf ile harf, harf ile harf sabiti karşılaştırması serbesttir.
- Trie'den kelime silme, sıkıştırılmış Trie (radix), harita (map) tabanlı çocuklar.
- Alıştırmalarda Trie'nin "öğrencinin hatası" karşılaştırma çiziminde ağaç olarak çizilmesi: değerler (true/false, sayı, metin) olarak karşılaştırılır; Trie çizimi sonraya.

## Anti-hedefler (çalışsa bile başarısızlık sayılır)

- Düğüm'ün karmaşıklaşması: yeni anahtar kelime ve kural en az sayıda; ders kitabında karşılığı olmayan yardımcı fonksiyon yok.
- C++/Java görünümünde ders kitabından farklı görünen kod (ör. `harfNo(c)` gibi uydurma çağrılar).
- Mevcut sayfaların ya da testlerin bozulması; mevcut 624 test geçmeye devam eder.

## Yaklaşımlar

1. **Küçük metin türü ve çocuk dizili Trie düğümü (seçilen).** `var s = "kayak"`, `s[i]`, `s.length`, `+` ile birleştirme, `s[i] - 'a'`; `new TrieNode()`, `p.children[k]`, `p.isEnd`. C++/Java görünümü ders kitabıyla bire bir. En çok dil ve çizim işi bunda.
2. **Metin yerine harf dizileri.** Yeni tür yok, `new Array(5)` hücrelerine harf yazılır. Dil az büyür, ama "kayak" bile beş satır olur, otomatik tamamlamada kelime kurmak hantallaşır.
3. **Hazır Trie/metin fonksiyonları** (`trie.ekle("kedi")`). Algoritmayı sakladığı için ders amacına ters; elendi.

Kullanıcı 1'i seçti; alfabe olarak 26 harfi seçti.

## Parça 1: Metinler

### Yazım (Düğüm)

| Düğüm | Anlamı | C++ görünümü | Java görünümü |
|---|---|---|---|
| `var s = "kayak"` | metin değişkeni | `string s = "kayak";` | `String s = "kayak";` |
| `var k = ""` | boş metin | `string k = "";` | `String k = "";` |
| `s[i]` | i'nci harf (okuma) | `s[i]` | `s.charAt(i)` |
| `s.length` | uzunluk | `s.length()` | `s.length()` |
| `var c = s[i]` | harf değişkeni | `char c = s[i];` | `char c = s.charAt(i);` |
| `'a'` | harf sabiti | `'a'` | `'a'` |
| `s[i] - 'a'` | harfin sırası (0–25) | aynı | aynı |
| `k + s[i]`, `k + "x"` | birleştirme (yeni metin) | aynı | aynı |
| `s[i] == s[j]`, `c != 'a'`, `c < 'm'` | harf karşılaştırma | aynı | aynı |
| `print s` / `print "..." + s` | yazdırma | `cout << s` | `System.out.println(s)` |
| `char('a' + i)` | sıradan harfe (0–25 → `a`–`z`) | `char('a' + i)` | `(char)('a' + i)` |

- Fonksiyon parametresi ve dönüş değeri metin ya da harf olabilir (`function isPalindrome(s)`; C++'ta `bool isPalindrome(string s)`, Java'da `static boolean isPalindrome(String s)`). `codelang.js` tür çıkarımı `string` ve `char` türlerini öğrenir: `"..."` sabitinden, metin değişkeninin `s[i]`'sinden, bir metinle `+`'dan, parametreye geçen argümandan.
- Elle yazılan C++ ve Java koddan geri çeviri (`fromCpp`/Java) aynı alt kümeyi anlar: `string`, `String`, `char`, `s.length()`, `s.charAt(i)`, `s[i]`, `#include <string>` atlanır.
- Türkçe kelimeli Düğüm'de yeni anahtar kelime yok; `.length` aynı kalır (gerekirse `.uzunluk` eşanlamlısı; kurucunun kararı, aşağıda).
- Değiştirme denemesi `s[i] = ...` öğrenci diliyle hata: "Metinler değiştirilemez; yeni bir metin kurun (k = k + c)."
- `s[i]` için sınır dışı indeks, dizilerdeki gibi öğrenci diliyle hata.
- `"a"` (çift tırnak) ile aritmetik (`s[i] - "a"`) hata: "harf sabiti tek tırnakla yazılır: 'a'".
- Harften sayıya geçişte sonuç 0–25 dışında kalıp bir dizi indeksi olursa (`sayac[c - 'a']` için `ç`, `A`, boşluk): "Yalnızca a–z küçük harfleri desteklenir" diyen hata. (Genel çıkarma `c - 'a'` hata vermez; hata indekslemede verilir.)
- `char(...)` Düğüm'e eklenen tek yeni çağrıdır: ders kitabındaki `(char)('a' + i)` dönüşümünün karşılığı; sonucu `a`–`z` dışında kalırsa hata. Otomatik tamamlamada çocuk indeksinden harfe dönmek için gerekir. (Planlayıcının kararı: hazır bir `alphabet` metni çizimde 26 hücrelik gereksiz bir şerit ve sayılan okumalar doğururdu.)
- Metin dizi hücresine ya da düğüm verisine konamaz (`t[0] = "kedi"`, `new Node("kedi")`): öğrenci diliyle hata ("metinler yalnızca değişkenlerde tutulur"); dil rehberinde sınır olarak yazılır. (Planlayıcının kararı: C++ `int data`, `int t[]` türleri bozulmasın, Düğüm büyümesin; derslerin hiçbiri bunu gerektirmiyor.)
- Sınır: metin en çok 40 harf (daha uzunu hata), çizimde de 40 hücre.

### Motor (js/linkedlist.js)

- İfadeler bugün JavaScript olarak değerlendiriliyor (`evalExpr`). Ders kitabındaki `s[i] - 'a'` (C++/Java'da harf koduyla çıkarma) ve `s[i] == s[j]` aynı anlamla çalışmalı. Önerilen yol (kurucunun kararı): harfler, harf başına tek nesne olarak tutulan (interned) bir `Char` nesnesi; `Symbol.toPrimitive` sayı isteyen işlemde (`-`, `<`) harf kodunu, varsayılanda (`+`, `==` bir metinle) harfi verir; aynı harf aynı nesne olduğu için `c1 == c2` doğru çalışır. Metin değişkeninin `s[i]` okuması Proxy ile `Char` döner ve okunan hücreyi `cellReads`'e yazar (dizilerdeki gibi). `'a'` harf sabitini gramer `Char` nesnesine çevirir.
- Bilinen sapma: iki harfin `+` ile toplanması (`'a' + 'b'`) C++/Java'da sayı, Düğüm'de "ab" olur. Örnekler bunu kullanmaz; dil rehberinde not düşülür.
- Metin şeridi **değişkene** aittir, değere değil (planlayıcının kararı): kodda `s[...]` ile indekslenen her metin değişkeni için bir şerit vardır; şerit değişkenin o anki değerini gösterir, değişken yeni değer alınca (yeniden atama, fonksiyonun ikinci çağrısı) aynı şerit yeni harflerle yeniden çizilir; diziler gibi birikmez. Fonksiyon yereli (parametre `s`) ait olduğu çağrı sürdükçe çizilir, çağrı bitince şeridi kalkar; özyinelemede yalnızca en içteki çağrının şeridi çizilir. Şeridin solunda değişkenin adı yazar. Hiç indekslenmeyen metinler (otomatik tamamlamadaki `k` gibi) yalnızca değişkenler panelinde tırnaklı görünür (`"ke"`). `dsvState`'e `texts: [{name, value, reads}]` eklenir (testler için).
- Okunan harf hücreleri çerçevelenir, `stats.compare` sayılır (dizilerdeki gibi); indeks değişkenleri (`i`, `j`, `sol`, `sağ`) hücrelerin altında ok olarak (mevcut `markersOf`).
- 26 hücrelik bir sayı dizisi bir `x - 'a'` ifadesiyle indekslenmişse sütun başlıkları sayı yerine `a`…`z` harfleridir (anagram sayaç dizisi okunur hâle gelir).
- Değişkenler paneli: metin `"kayak"`, harf `'k'` biçiminde.
- `print` metin ve harfleri tırnaksız yazar.
- Alıştırma `expect` ifadeleri metin döndürebilir ("beklenen / senin sonucun" gösterimi metin için tırnaklı).

### Çizim

```
 s   k   a   y   a   k
    [0] [1] [2] [3] [4]
     ↑               ↑
     sol             sağ
```
Mobilde ve ders modunda mevcut dizi çizimi gibi ölçeklenir. 26 sütunlu sayaç dizisi dar ekranda sığmazsa yatay kaydırma yerine ölçeklenir (mevcut `fitCanvas`).

### Sayfalar

Adlandırma: mevcut sayfalardaki gibi değişken ve fonksiyon adları İngilizce (`isPalindrome`, `isAnagram`, `count`, `left`, `right`, `root`, `insert`, `search`, `prefixNode`, `collect`); yalnızca yorumlar ve ders metni tr/en/de. Kod (ve içindeki kelimeler) üç dilde aynıdır; kelimeler `a`–`z` içinde, mümkünse üç dilde de okunur ("kayak", "radar", "level"; anagram için "listen"/"silent", "elma"/"lame" gibi). Son seçim kurucunun.

- `palindrome.html`: iki uçtan iki imleçle (`left`, `right`; mevcut sınır imleci adları) palindrom kontrolü; bir palindrom ve bir palindrom olmayan kelime. Fonksiyon olarak: `isPalindrome(s)`.
- `anagram.html`: 26 hücrelik sayaç dizisiyle (`count`): birinci metin sayaçları artırır, ikinci azaltır, sonra hepsi 0 mı; bir anagram çifti ve bir olmayan çift. Fonksiyon olarak: `isAnagram(a, b)`.

### Alıştırmalar

- `exPalindrome.html`: `isPalindrome(s)` yaz.
- `exAnagram.html`: `isAnagram(a, b)` yaz (farklı uzunluk, tekrar eden harfler gizli testte).

## Parça 2: Trie

### Yazım (Düğüm)

| Düğüm | C++ görünümü | Java görünümü | Türkçe kelimeli Düğüm |
|---|---|---|---|
| `var root = new TrieNode()` | `TrieNode* root = new TrieNode();` | `TrieNode root = new TrieNode();` | `değişken root = yeni TrieDüğümü()` |
| `p.children[k]` | `p->children[k]` | `p.children[k]` | `p.çocuklar[k]` |
| `p.children[k] = new TrieNode()` | aynı biçimde | aynı biçimde | aynı biçimde |
| `p.isEnd = true` | `p->isEnd = true;` | `p.isEnd = true;` | `p.kelimeSonu = doğru` |

- C++ görünümünün başında (gösterilen kodda değil, açıklamada/dil rehberinde) önceden tanımlı yapı: `struct TrieNode { TrieNode* children[26]; bool isEnd; }` (kurucu `nullptr` ve `false` ile başlatır). Java: `class TrieNode { TrieNode[] children = new TrieNode[26]; boolean isEnd; }`.
- Yeni düğümün 26 çocuğu `null`, `isEnd` `false`.
- `children` bir dizidir ama ayrı bir dizi olarak çizilmez; yalnızca düğümün çocuk bağları olarak çizilir. `children` dışındaki dizi işlemleri (`p.children.length` dışında) desteklenmez.
- `TrieNode` ve `Node` karışmaz: `TrieNode`'da `.data/.next` hata, `Node`'da `.children` hata (öğrenci diliyle).
- `delete` (C++) bir Trie düğümünde desteklenmez (hedef değil); Java'da ulaşılamayan düğüm mevcut "çöp" çizimiyle soluklaşır.
- Sınır: en çok 60 Trie düğümü.

### Çizim

```
          ( )            ← root
        k/   \e
      ( )     ( )
      e|       |l
      ( )     ( )
      d|  \l   |m
     (( ))(( ))((a))
```
- Yukarıdan aşağı ağaç; çocuklar alfabe sırasıyla soldan sağa; yalnızca dolu çocuklar çizilir.
- Kenarın ortasında harf (indeks `k`'nin harfi).
- `isEnd` düğümü çift halka (ya da dolu); değişince anlatım bunu söyler ("'kel' kelimesinin sonu işaretlendi").
- İşaretçiler (`root`, `p`) mevcut işaretçi okları gibi; yeni düğüm ve yeni bağ mevcut odak/hayalet (ghost) mekanizmasıyla vurgulanır.
- Yerleşim: genel çok çocuklu ağaç yerleşimi (yaprak sıradaki boş yuvaya, ebeveyn çocuklarının ortasına; birleşik küme `forestOf` ile aynı fikir). Mobilde ölçeklenir.

### Sayfalar

- `trie.html`: Trie'ye ekleme ve arama: ortak önekli birkaç kelime (ör. "car", "card", "care", "cat", "dog"), her biri ayrı bir `insert(root, "...")` çağrısıyla (metin dizisi yok); `search(root, w)` (var / yok / önek olarak var ama kelime değil).
- `autocomplete.html`: otomatik tamamlama: önekin düğümüne in (`prefixNode(root, prefix)`), oradan özyinelemeli `collect(p, k)` ile `isEnd` düğümlerinde kelimeyi `print` et; `k + char('a' + i)` ile kelime kurulur.

### Alıştırma

- `exTrieSearch.html`: `search(root, w)` yaz; gizli testte önek-ama-kelime-değil durumu.

## Ortak işler

- Menüde yeni grup "Metinler ve Trie" (tr) / "Strings and tries" (en) / "Zeichenketten und Tries" (de): palindrome, anagram, trie, autocomplete. Alıştırmalar mevcut "Alıştırmalar" grubuna.
- Dil rehberi (`language.html`): metinler ve Trie bölümleri; "metin yalnızca print içinde" sınırı kaldırılır, yeni sınırlar (değiştirilemez, 26 harf, tam metin `==` yok, iki harf toplamı notu) yazılır; C++/Java paragraflarındaki "String değişkeni yoktur" cümleleri güncellenir.
- README (özellik listesi, testler) ve `todo.md` güncellenir.
- Gramer `grammer.pegjs` → `npm run build:grammar` → `js/grammar.js`.

## Testler

- Motor: metin okuma/uzunluk/birleştirme/harf karşılaştırma/`- 'a'`; hata mesajları (değiştirme, sınır dışı, `"a"` aritmetiği, a–z dışı indeks, tam metin `==`, 40 harf sınırı); Trie düğümü oluşturma, çocuk atama, `isEnd`; karışık alan hataları; 60 düğüm sınırı.
- `codelang`: C++ ve Java gösterimi ve geri çeviri parite testleri (string/char/TrieNode).
- Çizim: harf hücreleri, okunan hücre çerçevesi, imleçler, a–z sütun başlıkları; Trie kenar harfleri, çift halka, yerleşim sırası.
- Sayfalar: dört yeni sayfa mevcut sayfa testlerinde 6 dil/kod görünümünde hatasız çalışır (`tests/pages.spec.js` kapsamına girer).
- Alıştırmalar: doğru çözüm geçer, tipik yanlış çözüm (ör. yalnızca uzunluk karşılaştıran anagram) gizli testte yakalanır.
- Tam paket geçer.

## Kurucuya bırakılanlar

- `Char` nesnesinin tam uygulaması (ya da eşdeğer bir yol), aynı anlamlar korunduğu sürece.
- Gramer kurallarının biçimi (metin sabiti, harf sabiti, `p.children[k]` okuma/yazma, `s.length`).
- Trie yerleşim algoritmasının ayrıntısı, renkler ve ölçüler (mevcut `--viz-*` tokenlarından).
- Türkçe kelimeli Düğüm'de `.uzunluk` eşanlamlısı eklenip eklenmeyeceği.
- Örnek kelimelerin son seçimi (a–z içinde kalmak, üç dilde aynı kalmak şartıyla) ve ders metinlerinin ifadesi.

## Planlayıcının kararları (kullanıcı onayında kontrol için)

1. Kod adları İngilizce, mevcut sayfalardaki gibi (alıştırmaların gizli testi tek, üç dil aynı fonksiyon adını yazar).
2. Metin dizi hücresine ve düğüm verisine konamaz (açıklayıcı hata).
3. Metin şeridi değişkene aittir; yeni değerde yeniden çizilir, birikmez; çağrı bitince yerelin şeridi kalkar.
4. `char('a' + i)` dönüşümü eklenir; otomatik tamamlama harfi böyle bulur (hazır alfabe metni yok).
5. Tam metin `==` yok (Java `equals` sorunu); harf karşılaştırması serbest.
