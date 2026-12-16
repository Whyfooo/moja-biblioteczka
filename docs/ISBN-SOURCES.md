# Źródła metadanych po ISBN: rozpoznanie

Stan na 15.12.2026: rozpoznanie źródeł. Decyzje właściciela są w HANDOFF.md.

**Uzupełnienie z 16.12.2026** (BN jest już w Workerze, `POST /lookup`):
- **Numer tomu w rekordzie nie odróżnia ISBN-u tomu od ISBN-u serii.** Zapytanie o ISBN serii zwraca rekordy wszystkich tomów:
  `9788365229878` („Zerowa Maria”) 7, a `9788374711678` („Bleach”) 67, każdy z numerem. ISBN tomu to ten, którego rekordy wskazują
  jeden numer i który nie ma dopisku „seria” lub „całość”.
- **BN nie przelicza ISBN-10 na 13.** „Chobits” 1 (2003) jest tylko pod `8389505142`, a zapytanie o `9788389505149` nic nie zwraca.
- Na próbce 490 rekordów z API liczby stron nie dało się odczytać m.in. z zapisu `Strony [3], 6-207` (część tomów „Berserka”) i dla wydań na CD.

## Najważniejsze

- **Biblioteka Narodowa (BN) znalazła wszystkie 3 polskie tomy**, z numerem tomu, liczbą stron i wysokością. Nie ma okładek.
- **Open Library znalazła tylko tom angielski**, z liczbą stron i okładką, bez wymiarów i bez numeru tomu.
- **e-ISBN ma działające API bez klucza**, ale znalazło tylko 1 z 3 polskich tomów, bez stron i wymiarów.
- **Google Books bez klucza nie działa** (limit dzienny 0). Nie wiadomo, co ma dla tych tomów.
- **Żadne źródło nie podało grubości grzbietu ani szerokości okładki** dla testowych tomów. Grzbiet trzeba dalej mierzyć albo szacować z liczby stron.
- BN i e-ISBN nie wysyłają nagłówków CORS, więc z panelu trzeba iść **przez Workera**. Open Library i Google można wołać z przeglądarki.

## Testowe ISBN-y

| Tom | ISBN | Uwagi |
|---|---|---|
| ERASED 1 (PL) | 9788380012080 | poprawny |
| Bleach 71 (PL) | 9788374716710 | poprawny |
| Zerowa Maria i puste pudełko 6 (PL) | **9788365229939** | Podany `9788365229933` ma złą cyfrę kontrolną (powinna być 9). Rekord BN „6 / tom 6” ma numer `…939`. Warto sprawdzić z egzemplarzem. Błędnego numeru nie znalazły BN, e-ISBN ani Open Library. |
| The Dissociation of Haruhi Suzumiya (EN) | 9781975324193 | poprawny; o numerze tomu niżej |

## Dostęp, limity, CORS

CORS sprawdzono, wysyłając z Node nagłówek `Origin: https://example.com` i czytając `Access-Control-Allow-Origin` (ACAO). Nie było testu w prawdziwej przeglądarce.

| Źródło | Działa | Klucz | Limity | Warunki | ACAO | Z przeglądarki |
|---|---|---|---|---|---|---|
| BN | ✓ | nie | dokumentacja nie podaje limitu zapytań; do 100 rekordów na odpowiedź | CC0 1.0 [1] | brak | ✗, przez Workera |
| e-ISBN | ✓ | nie [2] | dokumentacja nie podaje limitu zapytań; do 100 rekordów na odpowiedź | w dokumentacji API **brak** licencji | brak | ✗, przez Workera |
| Google Books | ✗ bez klucza (429) | **tak** [3] | bez klucza 0 dziennie; limit z kluczem nieustalony | bez opłat od użytkowników [4]; ogólne warunki Google zabraniają trwałych kopii treści z API [5] | odsyła podany origin | ✓ (z kluczem) |
| Open Library | ✓ | nie | 1 zapytanie/s, 3/s po podaniu aplikacji i e-maila w `User-Agent` [6]; okładki po ISBN: 100 na 5 min na IP [7] | bez nowych praw ze strony Internet Archive, ale też bez nazwanej licencji [8]; bez masowego pobierania | `*` | ✓ |

Adresy zapytań:

- BN: `https://data.bn.org.pl/api/institutions/bibs.json?isbnIssn=<ISBN>`
- BN, połączone katalogi: `https://data.bn.org.pl/api/networks/bibs.json?isbnIssn=<ISBN>` (dla tomu angielskiego też 0 wyników)
- e-ISBN: `https://e-isbn.pl/IsbnWeb/api.xml?isbn=<ISBN>` (XML, ONIX 3.0)
- Google Books: `https://www.googleapis.com/books/v1/volumes?q=isbn:<ISBN>&key=<KLUCZ>`
- Open Library: `https://openlibrary.org/isbn/<ISBN>.json` albo `https://openlibrary.org/api/books?bibkeys=ISBN:<ISBN>&format=json&jscmd=data`

Wyszukiwarka na stronie e-ISBN (`/start/search.html`) odrzuca zapytania z zewnątrz („zapytanie należy wykonać ze strony”). Nie obchodzono tego, bo jest osobne, udokumentowane API.

## Pola dla każdego tomu

✓ jest, ✗ brak, „częściowo” = jest, ale wymaga obróbki albo jest niepełne. Google pominięto w tabelach: wszystkie pola **niesprawdzone**.

### ERASED 1 (9788380012080)

| Pole | BN | e-ISBN | Open Library |
|---|---|---|---|
| Rekord | ✓ | ✗ | ✗ (404) |
| Tytuł serii | ✓ `Erased :` (245 $a) | ✗ | ✗ |
| Numer tomu | ✓ `1 /` (245 $n) | ✗ | ✗ |
| Wydawca | ✓ Wydawnictwo Studio JG | ✗ | ✗ |
| Rok | ✓ 2017 | ✗ | ✗ |
| Liczba stron | częściowo: `151, [45] stron` | ✗ | ✗ |
| Wysokość | ✓ `19 cm` | ✗ | ✗ |
| Szerokość / grzbiet | ✗ | ✗ | ✗ |
| Okładka | ✗ | ✗ | ✗ |
| Język | ✓ `pol` | ✗ | ✗ |

### Bleach 71 (9788374716710)

| Pole | BN | e-ISBN | Open Library |
|---|---|---|---|
| Rekord | ✓ | ✗ | ✗ (404) |
| Tytuł serii | częściowo: główny tytuł to `Baby, hold your hand`, seria jest w 490 $a `Bleach / Kubotite ;` | ✗ | ✗ |
| Numer tomu | ✓ `71` (490 $v) | ✗ | ✗ |
| Wydawca | ✓ J. P. Fantastica / Shin Yasuda | ✗ | ✗ |
| Rok | ✓ 2022 | ✗ | ✗ |
| Liczba stron | częściowo: `186, [6] stron` | ✗ | ✗ |
| Wysokość | ✓ `17 cm` | ✗ | ✗ |
| Szerokość / grzbiet | ✗ | ✗ | ✗ |
| Okładka | ✗ | ✗ | ✗ |
| Język | ✓ `pol` | ✗ | ✗ |

### Zerowa Maria i puste pudełko 6 (9788365229939, po korekcie)

| Pole | BN | e-ISBN | Open Library |
|---|---|---|---|
| Rekord | ✓ | ✓ | ✗ (404) |
| Tytuł serii | ✓ `Zerowa Maria i puste pudełko.` | częściowo: tylko oryginalny `Utsuro no Hako to Zero no Maria` | ✗ |
| Numer tomu | ✓ `6 /` (245 $n) | ✓ `<PartNumber>6` | ✗ |
| Wydawca | ✓ Waneko | ✓ Wydawnictwo Waneko | ✗ |
| Rok | ✓ 2016 | ✓ `20161206` (pełna data) | ✗ |
| Liczba stron | częściowo: `156, [6] stron` | ✗ | ✗ |
| Wysokość | ✓ `20 cm` | ✗ | ✗ |
| Szerokość / grzbiet | ✗ | ✗ | ✗ |
| Okładka | ✗ | ✗ | ✗ |
| Język | ✓ `polski` | ✓ `pol` | ✗ |

### The Dissociation of Haruhi Suzumiya (9781975324193)

| Pole | BN | e-ISBN | Open Library |
|---|---|---|---|
| Rekord | ✗ | ✗ | ✓ |
| Tytuł serii | ✗ | ✗ | częściowo: tytuł książki `Dissociation of Haruhi Suzumiya (light Novel)`, bez pola serii |
| Numer tomu | ✗ | ✗ | ✗ |
| Wydawca | ✗ | ✗ | ✓ `Yen Press LLC`, `Yen On` |
| Rok | ✗ | ✗ | ✓ 2021 |
| Liczba stron | ✗ | ✗ | ✓ `278` (liczba) |
| Wysokość / szerokość / grzbiet | ✗ | ✗ | ✗ (jest `weight: "0.209 "` bez jednostki) |
| Okładka | ✗ | ✗ | ✓ `https://covers.openlibrary.org/b/id/13484808-L.jpg` |
| Język | ✗ | ✗ | ✓ `/languages/eng` |

**Numer tomu Haruhi:** żadne źródło go nie podaje. Według wiedzy ogólnej, niesprawdzonej w tym rozpoznaniu, „Dissociation” (涼宮ハルヒの分裂) to 9., a nie 10. część cyklu. Sprawdź na grzbiecie lub w spisie serii. W panelu tytuł i numer takich tomów trzeba będzie wpisać ręcznie.

## Surowe fragmenty (skrócone)

**BN**, ERASED i Bleach (pola MARC w `bibs[0].marc.fields`):

```json
{"245":{"subfields":[{"a":"Erased :"},{"b":"miasto, z którego zniknąłem."},{"n":"1 /"},{"c":"Kei Sanbe ; …"}]}}
{"300":{"subfields":[{"a":"151, [45] stron :"},{"b":"ilustracje ;"},{"c":"19 cm."}]}}

{"020":{"subfields":[{"a":"9788374716710"},{"q":"(oprawa miękka ;"},{"q":"t. 71) :"},{"c":"zł 21"}]}}
{"020":{"subfields":[{"z":"9788374711678"},{"q":"(całość)"}]}}
{"245":{"subfields":[{"a":"Baby, hold your hand /"},{"c":"Kubotite ; …"}]}}
{"490":{"subfields":[{"a":"Bleach / Kubotite ;"},{"v":"71"}]}}
```

**BN**, brak wyniku: status 200 i pusta lista `bibs`, nie 404.

**e-ISBN**, Zerowa Maria 6:

```xml
<Product datestamp="20151230">
  <ProductIdentifier><ProductIDType>15</ProductIDType><IDValue>9788365229939</IDValue></ProductIdentifier>
  <DescriptiveDetail>
    <Collection>…<PartNumber>6</PartNumber><TitleText>Utsuro no Hako to Zero no Maria</TitleText>…</Collection>
    <TitleDetail>…<TitleText>Utsuro no Hako to Zero no Maria: tom 6</TitleText>…</TitleDetail>
  </DescriptiveDetail>
  <PublishingDetail>…<ImprintName>Wydawnictwo Waneko</ImprintName>…<Date>20161206</Date>…</PublishingDetail>
</Product>
```

Brak wyniku: status 200 i XML z samym `<Header>`, bez `<Product>`.

**Google Books**, bez klucza (dwie próby, ERASED i Haruhi, ten sam wynik):

```json
{"error":{"code":429,"status":"RESOURCE_EXHAUSTED",
 "details":[{"reason":"RATE_LIMIT_EXCEEDED","metadata":{"quota_limit":"defaultPerDayPerProject","quota_limit_value":"0"}}]}}
```

**Open Library**, Haruhi:

```json
{"title":"Dissociation of Haruhi Suzumiya (light Novel)","number_of_pages":278,"publish_date":"2021",
 "publishers":["Yen Press LLC","Yen On"],"languages":[{"key":"/languages/eng"}],"covers":[13484808],"weight":"0.209 "}
```

Brak wyniku: status 404 i strona **HTML**, nawet pod adresem `.json`.

## Dodatkowa próbka e-ISBN

Żeby sprawdzić, czy słaby wynik to przypadek, pobrano kilka małych porcji po prefiksie ISBN:

| Próbka | Rekordy | Wysokość | Szerokość | Grubość | Strony | Okładka |
|---|---|---|---|---|---|---|
| J.P. Fantastica (`978837471…`) | 100 | 44 | 0 | 0 | 4 | 0 |
| Studio JG (`978838001…`) | **0** | – | – | – | – | – |
| Zgłoszenia z listopada 2026, różni wydawcy | 100 | 49 | 44 | 1 | 2 | 51 |

API potrafi więc zwracać wymiary (nawet grubość, np. `23.7 mm`) i okładki, ale zależy to od tego, co wpisał wydawca. Nowe zgłoszenia mają ich więcej niż rekordy mangi z tej próbki. Pod sprawdzonym prefiksem Studio JG nie ma nic. Próbki to pierwsze rekordy z listy, nie losowe.

## Wnioski i ryzyka

1. **Numer tomu w BN nie ma jednego miejsca.** Bywa w 245 $n (`1 /`, w innych tomach „Zerowej Marii” też `[4] /`) albo w 490 $v (Bleach). Gdy jest 490, serią jest 490, a 245 to tytuł tomu. Gotowe pole `title` w JSON skleja to w jeden napis, więc lepiej czytać MARC.
2. **Liczba stron w BN to tekst.** `151, [45] stron` oznacza strony numerowane i nienumerowane. Do szacowania grzbietu trzeba je zsumować (196).
3. **Wysokość w BN jest w pełnych centymetrach**, więc to przybliżenie. Do planera półek wystarczy na start, ale dokładny pomiar jest lepszy.
4. **ISBN całej serii potrafi udawać ISBN tomu.** Rekordy „Zerowej Marii” mają w 020 $a numer tomu i serii (`9788365229878`), a zapytanie o numer serii zwróci wiele tomów. Numer `9788374711678` to w BN „całość” Bleacha, a w e-ISBN „The bad joke”. Przy więcej niż jednym wyniku panel powinien dać wybór.
5. **Cyfrę kontrolną ISBN trzeba sprawdzać przed zapytaniem.** Ten test pokazał dlaczego.
6. **Okładek polskich tomów nie daje żadne działające źródło.** Zostają własne pliki w `covers/`.
7. **Google Books:** klucz wymaga projektu w Google Cloud. W publicznym HTML byłby widoczny, więc trzeba by go ograniczyć do domeny albo trzymać w Workerze. Zakaz trwałych kopii może kolidować z zapisem danych do Firestore, trzeba to rozstrzygnąć przed użyciem.
8. **e-ISBN:** przed stałym użyciem warto zapytać prowadzących serwis o warunki, bo dokumentacja API ich nie podaje.
9. **Dane z zewnątrz i XSS:** AUDIT S2 trzeba naprawić przed wstawianiem tych danych do panelu.
10. **Próba jest mała** (4 tomy). Wyniku nie da się przełożyć na procent pokrycia całej biblioteczki.

## Rekomendacja (decyzja właściciela)

1. **BN, przez Workera: główne źródło dla wydań polskich.** 3 z 3 tomów, najpełniejsze dane, licencja CC0, bez klucza.
2. **Open Library, z przeglądarki: główne źródło dla wydań angielskich.** Jedyne, które znalazło Haruhi, i jedyne z okładką. Dla tomów polskich można je pominąć.
3. **e-ISBN, przez Workera: opcjonalne uzupełnienie**, gdy BN nic nie ma (np. świeża premiera). W tym teście nic nie dodało poza dokładną datą wydania, więc na start bym je pominął.
4. **Google Books: na razie nie.** Wrócić, jeśli Open Library zawiedzie na większej liczbie angielskich tomów. Wtedy potrzebny jest klucz, test na tych samych ISBN-ach i rozstrzygnięcie kwestii zapisu danych.

Źródło można wybierać po prefiksie: `97883…` to polska grupa ISBN (BN), reszta idzie do Open Library. W obu przypadkach wynik tylko wypełnia formularz, a właściciel go zatwierdza.

**Do decyzji:**

- Czy Worker dostaje nowy endpoint dla BN?
- Czy dopisać e-ISBN do dozwolonych usług w CLAUDE.md?
- Czy zakładać klucz Google?

## Źródła informacji

1. BN, dokumentacja API i licencja: <https://data.bn.org.pl/docs/bibs>
2. e-ISBN, dokumentacja API: <https://e-isbn.pl/IsbnWeb/start/Dokumentacja_API.pdf>
3. Google Books, wymóg klucza: <https://developers.google.com/books/docs/v1/using> (opis pól, w tym `dimensions` w cm: <https://developers.google.com/books/docs/v1/reference/volumes>)
4. Google Books, warunki: <https://developers.google.com/books/terms>
5. Ogólne warunki API Google: <https://developers.google.com/terms>
6. Open Library, zasady API: <https://openlibrary.org/developers/api>
7. Open Library, okładki: <https://openlibrary.org/dev/docs/api/covers>
8. Open Library, licencja: <https://openlibrary.org/developers/licensing>
