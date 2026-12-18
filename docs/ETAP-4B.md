# Etap 4b: uzupełnianie tomów z bazy i tom po ISBN-ie serii

**Status (18.12.2026): etap zamknięty.** Wdrożony i przetestowany na telefonie, ostatnia wersja v1.12. Kod kreskowy z podglądu i ze zdjęcia czyta się sam od v1.11.

## Kontekst

Skaner umie dziś tylko dodawać tomy. W bazie jest 612 tomów, a strony i ISBN ma jeden. Do szacowania grzbietu potrzebne są pary: zmierzona grubość i liczba stron, osobno dla wydawcy. Po tym etapie skan tomu z bazy uzupełnia jego puste pola. Sam ISBN serii wystarczy, żeby pobrać dane tomu, a jeden skan może uzupełnić całą serię.

## Co wyszło przy sprawdzaniu (17.12.2026, żywa BN i kopia z 9:57)

- **Chainsaw Man 22 jest w BN:** ISBN `9788383894959`, 192 strony, 200 mm. To 40. z 45 rekordów serii, a Worker pobiera dziś tylko 20. Potrzebne jest stronicowanie.
- **Tomu 23 BN jeszcze nie ma.** Zostanie bez ISBN-u i stron, chyba że wpiszesz je ręcznie.
- **BN wpisuje czasem ISBN jednego tomu przy kilku.** `9788380969254` jest przy tomach 3, 4 i 5 Chainsaw Mana. Podobnie w Re: Zero, Jujutsu Kaisen, Księdze Vanitasa i Battle Angel Alita.
- **Z tego wynika błąd w obecnym skanerze:** `/lookup` uznaje taki numer za ISBN serii, więc skaner mógłby go zapamiętać przy serii. W bazie jeszcze się to nie stało. Poprawka wchodzi do tego etapu, przed masowym skanowaniem.
- **Jeden skan na serię daje dużo.** W 30 polskich seriach z ISBN-em serii BN zna strony 249 Twoich tomów. To dolna granica, bo serie szukałem po tytule:

| Wydawca | Twoje tomy | Strony znane przez ISBN serii |
|---|---|---|
| Waneko | 201 | 166 |
| JP Fantastica | 73 | 52 |
| Kotori | 43 | 10 |
| Dango | 3 | 3 |
| Studio JG | 189 | 18 (jedna seria) |

## Decyzje właściciela (17.12.2026)

1. Po skanie jednego tomu skaner proponuje uzupełnienie **wszystkich Twoich tomów tej serii**, z listą do zatwierdzenia.
2. Kod kreskowy czytany **automatycznie z podglądu** (`BarcodeDetector` w Chrome na Androidzie, bez zależności). „Zrób zdjęcie” zostaje jako zapas.

3. **Zmiana po kroku 6 (zatwierdzona):** `/series` oddaje porcje po 40 rekordów, a listę tomów składa skaner (`js/serieslist.js`).
   Odczyt 81 rekordów Jujutsu Kaisen zajmował ok. 8 ms z 10 ms procesora w darmowym planie. Aktualne API: `worker/README.md`; opis `/series` niżej jest pierwotny.
4. „Ten tom ma już wszystko” wymaga stuknięcia „Następny tom”. Ekrany zaakceptowane bez uwag.

## Ekrany

```
A. PODGLĄD                B. MASZ JUŻ TEN TOM        C. POZOSTAŁE TOMY
┌───────────────────┐     ┌───────────────────┐     ┌───────────────────┐
│ ✓ Chainsaw Man 22 │     │ Chainsaw Man      │     │ Chainsaw Man      │
│   W tej sesji: 14 │     │ tom 22 · Waneko   │     │ 20 tomów z BN     │
│ ┌───────────────┐ │     │ ISBN              │     │ ☑ 1   192 str.    │
│ │  ┌─────────┐  │ │     │  brak → [978838…] │     │       978838096…  │
│ │  │ ||||||| │  │ │     │ Strony            │     │ ☑ 3   192 str.    │
│ │  └─────────┘  │ │     │  brak → [192] BN  │     │       ISBN niepewny│
│ │ tu ustaw kod  │ │     │ Wysokość serii    │     │ ☐ 24  210 str.    │
│ └───────────────┘ │     │  brak → [200] BN  │     │       BN też: 212 │
│ [Wyłącz] [Pstryk] │     │ [Inny tom][Uzupeł.]│    │ [Pomiń] [Uzupełnij]│
└───────────────────┘     └───────────────────┘     └───────────────────┘
```

- **A. Podgląd.** Ramka ma ok. 45% szerokości obrazu (to mniej więcej 12 cm od okładki; dobiorę na Twoim telefonie). Ramka tylko podpowiada, „Pstryk” nadal wysyła cały obraz. Kod musi się odczytać tak samo dwa razy z rzędu, telefon krótko wibruje. Kod tomu sprzed chwili jest pomijany, żeby nie skanował się w kółko.
- **B. „Masz już ten tom”** zastępuje „Zapisz mimo to”. Puste pola są wypełnione propozycją i można je poprawić (wtedy źródło to `manual`) albo wyczyścić. Pola, które masz, są tylko do odczytu; gdy katalog podaje co innego, widać obie wartości i zostaje Twoja. Gdy nic nie brakuje: „Ten tom ma już wszystko”.
- **C. „Pozostałe tomy”** pojawia się po zapisie, gdy BN zna inne Twoje tomy z pustymi polami. Uzupełnia tylko tomy, które masz, i nigdy nie dodaje nowych. Tomy, dla których BN podaje różne liczby stron, są odznaczone.
- **Numer tomu bez drugiego zdjęcia:** gdy znana jest tylko seria, obok „Zrób zdjęcie” przodu jest pole „Numer tomu”.
- **Nowa seria:** gdy nazwa jest podobna do istniejącej, formularz pokazuje ją z typem i językiem, z przyciskiem „To ta seria”. Zapis nowej wymaga drugiego potwierdzenia.

## Tom za tomem

- Po zapisie od razu wraca ekran zdjęcia z potwierdzeniem na górze, bez ekranu „Zapisano”. Jeśli używałeś podglądu, włącza się sam.
- **Stuknięcia na tom: jedno** („Uzupełnij”), gdy kod się odczyta i seria jest znana. Ze zdjęciem ok. 4. Samego aparatu strona nie może otworzyć bez stuknięcia.
- **Serie bez ISBN-u serii (Studio JG):** po pierwszym ręcznym wyborze skaner pamięta do końca sesji, że ten tytuł z BN to ta seria. Nie zgaduje, gdy pasują dwie równie dobrze (Toradora: manga i light novel).
- Lista serii jest czytana raz na sesję, a nie przy każdym tomie. Transakcja i tak czyta świeże dane.
- **Proponowana kolejność:** najpierw po jednym tomie z serii Waneko, JP Fantastica i Kotori. Potem Studio JG tom po tomie: na początek ok. 30 tomów o różnej grubości, bo do średniej nie trzeba wszystkich 189. Tomy angielskie na końcu; Open Library często nie zna stron, więc wpiszesz je ręcznie.

## Zasady uzupełniania

| Sytuacja | Co robi skaner |
|---|---|
| ta sama seria i numer, w bazie brak ISBN-u albo jest ten sam | ekran B |
| ten sam ISBN w dowolnej serii | ekran B, bez pytania o serię |
| ten sam numer, ale w bazie inny ISBN | ekran B z ostrzeżeniem, strony niewypełnione (może inne wydanie) |
| ISBN wskazuje jeden tom, a seria i numer inny | pokazuje oba, nic nie zapisuje |
| dwa tomy z tym samym numerem | pyta, który |

- Zapis to transakcja: czyta tom i serię na nowo i wypełnia tylko pola, które **nadal są puste**. Żadna istniejąca wartość się nie zmienia, nie tylko `manual`. Wynik mówi, co naprawdę zapisano.
- Cała seria to jedna transakcja: wszystko albo nic. Ponowienie po zerwanej sieci jest bezpieczne.
- ISBN tomu z listy BN jest proponowany tylko, gdy BN wpisuje go przy jednym numerze. Numer odczytany z Twojego egzemplarza zostaje.
- Poprawienie numeru tomu w formularzu podmienia też dane z BN, żeby nie zostały strony innego tomu.

## Zmiany w Workerze (deploy robisz Ty)

1. **Nowy `POST /series`**, treść `{ "isbn": "9788380969223" }`. To osobny endpoint, bo `/lookup` odpowiada „który to ISBN”, a ten „jakie są tomy”. Kontrola originu, tokena, typu i limitu 1 KB jest wspólna (`handle()`).
   ```json
   { "kind": "series", "series": "Chainsaw man", "publisher": "Waneko", "truncated": false,
     "volumes": [{ "volume": 22, "isbn": "9788383894959", "volumeTitle": null, "year": 2026,
                   "pages": 192, "otherPages": [], "heightMm": 200 }] }
   ```
   - Jeden wpis na numer, z najnowszego rekordu (`bestRecord`). `isbn` to `null`, gdy numer jest niejednoznaczny.
   - Do 3 stron po 100 rekordów na każdą postać numeru, czyli najwyżej 6 zapytań do BN. Adres następnej strony buduje Worker z ID rekordu, nie bierze go z odpowiedzi. `truncated: true`, gdy rekordów jest więcej.
   - Numer, który nie jest ISBN-em serii, daje pustą listę.
2. **`/lookup`: nowy `kind: "shared"`** dla numeru przy kilku tomach, gdy każdy rekord ma też inny numer opisany jako „seria”. Stary skaner potraktuje go jak nieznany, więc kolejność wdrożenia jest bezpieczna.

Pliki: `worker/src/bn.ts`, `choose.ts`, `index.ts`, nowy `series.ts`, testy, `worker/README.md`. Rekordy Chainsaw Mana (przycięte, CC0) trafią do `worker/test/fixtures/bn.json`.

Odczyt 45 rekordów zajął u mnie 2–6 ms, a darmowy plan Cloudflare daje ok. 10 ms procesora. Największa sprawdzona seria (Jujutsu Kaisen) ma 81 rekordów, dlatego jest w planie testów.

## Kod strony

Format danych bez zmian, bez migracji i nowych zależności. Nowe funkcje są w nowych plikach z powodu cache Pages.

| Plik | Rola |
|---|---|
| `js/complete.js` (nowy, czysty) | `findExisting`, `completionFields` (było → będzie), `completionPatch`, `seriesCompletion` (lista C), `recordFor(lista, numer)` |
| `js/barcode.js` (nowy) | czyste `acceptCode` (dwa odczyty, 978/979, pomijanie poprzedniego) i cienka obsługa `BarcodeDetector` |
| `js/completeview.js`, `js/completesave.js` (nowe) | ekrany B i C; transakcje i ich wersje próbne, tomy po ISBN-ie |
| `js/scanflow.js`, `js/scanapi.js` | `shared`, odczyt odpowiedzi `/series`, metoda `series` |
| `js/seriesmatch.js` | pamięć tytułów w sesji; podobne nazwy przez istniejące `suggestSeries` |
| `scan.html`, `js/scanview.js` | nowe kroki, ramka, pole numeru, licznik sesji |

Kolejność kroków: `… → form → match → volumes → existing → complete albo edit`. `volumes` pyta `/series`, gdy znane są numer i ISBN serii (ze zdjęcia albo zapisany przy serii), a brakuje stron lub ISBN-u. Po błędzie tego kroku można iść „Dalej bez danych z BN”.

Używam istniejących `withManualSources`, `seriesPatch`, `fetchSeriesVolumes`, `readFields`, `previewScan` (wzór trybu próbnego).

## Testy

- **`node:test` (strona):** każdy wiersz tabeli zasad; `manual` i inne wartości nietknięte; źródła; puste i poprawione pola; lista serii bez dodawania tomów; zmiana numeru; kod odczytany raz, dwa razy, powtórzony i spoza 978/979; Toradora; nowa seria o podobnej nazwie.
- **`node:test` (Worker):** Chainsaw Man 22 z ISBN-u serii (rekord ze strony 1 przy limicie 100), stronicowanie i `truncated`, ISBN przy tomach 3/4/5, różne liczby stron, 400/401/403/413/415/502, brak zapytań do BN bez tokena. Zerowa Maria bez zmian.
- **Atrapa w Firefoksie (390×844):** `/worker/series` w `server.mjs`, sztuczny `BarcodeDetector`, nowy `s3.mjs`. Pełne ścieżki, 10 tomów z rzędu, zerwana odpowiedź i ponowienie, wartość wpisana w panelu w trakcie, tryb próbny bez zapisów, XSS. Stare `s1.mjs` i `s2.mjs` nadal zielone (poza celowo zmienionym „Zapisz mimo to”).
- **Prawdziwa BN, tylko odczyt:** `/series` w `wrangler dev` z podstawionym logowaniem, Chainsaw Man i Jujutsu Kaisen.
- **Nie sprawdzę sam:** `BarcodeDetector` i ramki na Twoim telefonie oraz limitu procesora na Cloudflare.

## Twój plan testów na telefonie

1. **Deploy Workera**, potem **push**, potem 15 minut przerwy (cache Pages).
2. **Tryb próbny** (`scan.html?proba=1`), nic się nie zapisuje:
   - Chainsaw Man 22: kod z podglądu albo zdjęcie tyłu, numer wpisany ręcznie. Oczekiwane: `9788383894959`, 192 strony, 200 mm, potem lista pozostałych tomów
   - Chainsaw Man 3: numer nie trafia do ISBN-ów serii
   - Jujutsu Kaisen: lista całej serii (test limitu procesora)
   - Zew Nocy 19: „ma już wszystko” albo tylko brakujące pola
   - dwa tomy Studio JG z jednej serii: przy drugim bez pytania o serię
   - tom angielski ze stronami wpisanymi ręcznie, tryb samolotowy
   - ramka: czy odległość jest dobra i czy kod łapie się sam
   - nowa seria „Tokyo Ghul”: ostrzeżenie
3. **`npm run backup`** na komputerze.
4. **Prawdziwy zapis:** najpierw tylko Chainsaw Man 22, sprawdzenie w panelu (grzbiet 11 mm bez zmian). Potem cała seria.
5. **`npm run backup`** i `restore-diff.mjs --backup <kopia z punktu 3>` (dry-run): różnić mogą się tylko ISBN, strony, ich źródła oraz wysokość i ISBN serii.
6. Dopiero potem reszta kolekcji, z kopią przed każdą większą sesją.

## Wyniki testów na telefonie (17.12.2026, Chrome, Android)

| Test | Wynik |
|---|---|
| Uzupełnianie tomu z bazy | działa |
| Lista serii, Chainsaw Man | działa: 21 tomów; tomy 3, 5 i 11 bez ISBN-u (`shared`) |
| Jujutsu Kaisen, limit procesora Workera | bez błędu |
| „Ten tom ma już wszystko” | działa |
| Studio JG, drugi tom tej samej serii | działa, bez ponownego pytania o serię |
| Tom angielski, Oregairu 14.5 | działa, dane z Open Library |
| **Kod kreskowy z podglądu** | **nie działa: ani jednego odczytu**, wszystkie skany przez „Zrób zdjęcie” |
| Ostrzeżenie „Tokyo Ghul”, tryb samolotowy, odległość przy ramce | brak zgłoszonego wyniku |

**Prawdziwy zapis:** cała seria Chainsaw Man, przypadkiem poza trybem próbnym. `restore-diff` względem `backup-2026-12-17-0957.json` pokazał 23 różnice:

- seria Chainsaw Man: `heightMm` 200 z BN
- tomy 1–22: `isbn`, `pages`, `sources.pages: "bn"`; bez ISBN-u dla 3, 5 i 11

`spineMm` bez zmian, żadnych innych serii. Wynik zgodny z oczekiwaniami.

## Odczyt kodów z podglądu: diagnostyka i poprawka

**Runda 1, test na telefonie** (po pushu i 15 minutach), `scan.html?proba=1`:

1. „Podgląd na żywo”, kod w ramce przez ok. 10 sekund, „Zatrzymaj”, przewinięcie do panelu i zrzut ekranu.
2. „Licz od nowa” i to samo z innej odległości: ok. 10, 15 i 25 cm.
3. „Wyłącz podgląd”, „Zrób zdjęcie” tego samego kodu i zrzut wiersza „Zdjęcie z aparatu”.

| Wynik | Poprawka w rundzie 2 |
|---|---|
| Same błędy | klatka skopiowana na `canvas` zamiast wideo |
| Niska rozdzielczość (kod powinien mieć co najmniej 190 px) | wyższe wymagania w `getUserMedia` |
| Wycinek czyta, cała klatka nie | czytanie wycinka, co kilka prób całej klatki |
| Wycinek nieostry | ciągła ostrość, a gdy kamera jej nie ma: większa odległość i zoom |
| Zła kamera (szerokokątna) | wybór innej tylnej kamery |
| Kod znaleziony w całej klatce, ale skan nie rusza | poprawka filtra dwóch zgodnych odczytów |
| Kodu nie ma nawet na zdjęciu | winny czytnik; ZXing to nowa zależność i osobna decyzja |

**Wyniki (17.12.2026):** czytnik jest, `ean_13` na liście, błędów 0. Obraz 1440 × 2560, ramka 648 px, ostrość `continuous`, zoom 1. Kod `9788380012080` z ok. 10, 15 i 25 cm i pod kątem:

| Obraz | Odczyty w kolejnych próbach |
|---|---|
| Cała klatka | 0/92, 0/262, 0/36, 0/26 |
| Wycinek 1037 × 729 | 87/92, 202/262, 28/36, 24/26, zawsze poprawny kod |
| Zdjęcie z aparatu 3000 × 4000, w całości | kodu nie znaleziono |

**Runda 2 (v1.11):** podgląd czyta wycinek wokół ramki, a zdjęcie tyłu (także z „Pstryk”) jest przeszukiwane wycinkami. Znaleziony kod idzie do `/lookup` bez Mistrala. Szczegóły w HANDOFF, „Etap 4b”.

**Test po rundzie 2**, najpierw w `scan.html?proba=1`:

1. Podgląd: 10 różnych tomów z rzędu. Ile odczytało się samo i czy poprzedni tom nie skanuje się drugi raz.
2. „Zrób zdjęcie” z bliska i całej tylnej okładki. W panelu: kod, liczba wycinków i czas.
3. „Pstryk” z kodem poza ramką: kod powinien się znaleźć, a po zapisie ten sam tom nie może zeskanować się drugi raz.
4. Zdjęcie bez kodu, np. przodu: po najwyżej ok. 3 s czyta Mistral, jak dawniej.

**Wyniki testów v1.11 (18.12.2026, telefon, tryb próbny, zgłoszone przez właściciela):**

| Test | Wynik |
|---|---|
| Podgląd, wycinek wokół ramki | **działa, kod łapie się sam:** Puste Granice 3, Bakemonogatari 1, Sposób na pięcioraczki 1, Kraina klejnotów 1, Bleach 71, Higehiro 5, Chainsaw Man 23 |
| Podgląd, cała klatka (porównanie) | nadal 0 odczytów |
| Kod na zdjęciu, Kraina klejnotów (1152 × 2048) | działa: 25 wycinków, 246 ms |
| Kod na zdjęciu, Centuria (3000 × 4000) | działa: 2 wycinki, 233 ms |
| ERASED 1 (`9788380012080`) z celowo złą serią „Seraph of the End” | **brak ostrzeżenia**, ekran uzupełniania Seraph of the End 1 z danymi ERASED |
| Przód Chainsaw Mana, Mistral | **zły tytuł:** „Tatsuki Fujimoto” (autor) |
| Przód Zewu Nocy, Mistral | **zły tytuł:** „New Game!” (prawdopodobnie reklama na okładce) |
| Nowości nieznane BN (Chainsaw Man 23, najnowszy Zew Nocy) | serię trzeba szukać w całej liście |

Nie zgłoszono wyniku: czy poprzedni tom nie skanuje się drugi raz, „Pstryk” z kodem poza ramką, czas przy zdjęciu bez kodu.

## Ulepszenia po testach (v1.12, 18.12.2026)

Decyzje właściciela są oznaczone (W).

1. **Niezgodna seria:** gdy BN albo Open Library podaje wyraźnie inny tytuł niż ręcznie wybrana seria, skaner pyta „Katalog podaje serię X, wybrałeś Y. Na pewno?”.
   - Po „Tak, to ta seria” pamięta skojarzenie tytułu z serią tylko do odświeżenia strony (W).
   - ISBN serii jest wtedy domyślnie odznaczony, także przy kolejnych tomach z tej sesji (W). Zapisze się tylko po ręcznym zaznaczeniu.
   - Tytuł odczytany ze zdjęcia nie wywołuje pytania i nie trafia do pamięci sesji, bo może być autorem albo reklamą.
2. **Mistral:** osobne pole `author`, w prompcie zakaz brania autora i reklam za tytuł. Tytuł równy autorowi Worker zamienia na `null`. **Wymaga deployu Workera.**
3. **Nowości:** gdy katalogi nie znają ISBN-u, na ekranie przodu można wpisać numer tomu (W). Na liście serii na górze są kolejno: podobne tytuły (W), serie z tej sesji, serie wydawcy rozpoznanego po prefiksie ISBN.

**Test na telefonie** (deploy Workera, push, 15 minut przerwy), w `scan.html?proba=1`:

| # | Co zrobić | Oczekiwane |
|---|---|---|
| 1 | ERASED 1, wybrać „Seraph of the End” | pytanie; „Wybierz inną” wraca do listy |
| 2 | to samo, „Tak, to ta seria” | ekran tomu; jeśli jest „Zapamiętaj ISBN serii”, to odznaczone |
| 3 | Kraina klejnotów 1 i druga seria o nazwie jak w BN | bez pytania |
| 4 | seria, którą katalog nazywa inaczej niż Ty (np. Oregairu) | jedno pytanie na sesję, drugi tom bez pytania |
| 5 | przód Chainsaw Mana 23 | tytuł „Chainsaw Man” albo brak tytułu, nigdy „Tatsuki Fujimoto” |
| 6 | przód najnowszego Zewu Nocy | tytuł „Zew Nocy” albo brak tytułu, nie „New Game!” |
| 7 | najnowszy Zew Nocy: kod z podglądu, numer wpisany ręcznie | grupa „Wydawca: Studio JG” na górze, seria jednym stuknięciem, bez Mistrala |
| 8 | po nim drugi nieznany tom | „Zew Nocy” w grupie „Z tej sesji” |

**Wyniki testów v1.12 (18.12.2026, telefon, tryb próbny, zgłoszone przez właściciela):**

| Test | Wynik |
|---|---|
| ERASED z wybranym „Seraph of the End” | działa: ostrzeżenie jest, „Zapamiętaj ISBN serii” odznaczone |
| Nowość, Zew Nocy 20: kod z podglądu, BN nie zna, numer wpisany ręcznie | działa do końca, razem z krokiem zapisu |
| Ta sama nowość: seria jednym stuknięciem | **nie:** serii trzeba było szukać ręcznie |
| Przód okładki przez Mistrala | **zawodzi przy stylizowanych okładkach** (Chainsaw Man, polski Zew Nocy 20) |

- **Dlaczego serii trzeba było szukać:** prefiks `978-83-8434` jest w tabeli i wskazuje Studio JG (sprawdzone na wypchniętym kodzie i kopii z 18.12.2026, 17:37).
  Grupa „Wydawca: Studio JG” ma jednak 36 serii alfabetycznie, a „Zew Nocy” jest w niej ostatni. Ulepszenie na później: HANDOFF, „Propozycje”.
- **Wniosek:** przy nowościach głównym sposobem zostaje wpisanie numeru tomu, a zdjęcie przodu jest tylko pomocą.
- Nie zgłoszono wyniku punktów 3, 4 i 8 z listy powyżej.

## Kroki i commity

Testy przed każdym commitem, bez push i deployu.

1. HANDOFF (i tabela wyników w `docs/ETAP-4.md`): sprostowania. Zerowa Maria 6 (`isbnsRead: 3`, `chosen: 9788365229939`), zdjęcia poziome, `okladka.jpg` zamknięte; Chainsaw Man 23 dodany skanerem, seria rozpoznana automatycznie.
2. `docs/ETAP-4B.md`: ten plan.
3. Worker: `shared` w `/lookup`.
4. Worker: `/series`, README.
5. `js/complete.js`, zmiany w `scanflow.js` i `seriesmatch.js`, z testami.
6. Ekrany A, B, C, pole numeru i ostrzeżenie o nowej serii na atrapie. **STOP: podglądy PNG do Twojej oceny.**
7. Podpięcie kroków, `/series` i zapis transakcją, tryb próbny.
8. `js/barcode.js`, ramka, praca tom za tomem.
9. v1.10, HANDOFF, ARCHITECTURE. **STOP: Twój deploy, push i testy.**

## Do Twojej wiadomości

- **Skaner nie doda już drugiego egzemplarza tego samego tomu.** W bazie nie ma dziś ani jednego; w panelu nadal można.
- **Lista całej serii opiera się na rekordach BN, nie na Twoim egzemplarzu.** Przy innym wydaniu strony mogą się różnić; wartość poprawisz w panelu.
- **Poza zakresem:** samo liczenie mm na stronę (następny etap), okładki i zdjęcia grzbietów, szukanie w BN po tytule dla Studio JG.
