# Etap 4: skaner tomów (`scan.html`)

**Status (17.12.2026):** **zakończony.** Kroki 1–8 zrobione, Worker wdrożony, strona wypchnięta, testy na telefonie zaliczone
(„Wyniki testów” niżej). Odstępstwa od planu i propozycje do etapu 4b są w HANDOFF.md.

## Kontekst

Dziś tomy dodaje się ręcznie w `admin.html`, który nie nadaje się na telefon. Worker umie już odczytać okładkę (`/scan`) i pobrać dane z BN (`/lookup`), ale żadna strona go nie używa. Ten etap dodaje stronę na telefon: zdjęcie, rozpoznanie, sprawdzenie formularza, zapis.

## Co wyszło przy sprawdzaniu (16.12.2026)

- **`/lookup` jest już na produkcji** (odpowiada na preflight, stara wersja dawała 404). HANDOFF mówi jeszcze „bez deployu”, poprawię.
- **`/lookup` pomija ISBN serii** z rekordu tomu, choć BN często go ma. Stąd mała zmiana w Workerze (niżej).
- **Rozpoznanie po ISBN-ie serii obejmie tylko część kolekcji.** Sprawdziłem w BN 26 polskich serii:

| Wydawca | Serie z ISBN-em serii w BN |
|---|---|
| Waneko, Kotori, JP Fantastica | 12 z 12 |
| Studio JG | **0 z 13** |
| Hanami | 0 z 1 |

  Studio JG to 36 Twoich serii, a 18 kolejnych jest po angielsku (BN ich raczej nie ma). Tam zostaje podpowiedź po nazwie: jedno stuknięcie zamiast zera.
- **W bazie żaden tom nie ma ISBN-u**, a żadna seria wysokości. Skaner zacznie je wypełniać.
- **Open Library** działa z przeglądarki (CORS `*`). Numer tomu bywa w tytule, podtytule albo polu `series`, więc traktuję go jako propozycję.

## Decyzje właściciela

1. Nowe pole serii **`seriesIsbns`**: opcjonalna lista tekstów po 13 cyfr. Brak pola = pusta lista. `schemaVersion` zostaje 2, bez migracji.
2. Worker dostaje nowe pole w `/lookup`, osobnym commitem. Deploy robi właściciel.

## Ekrany na telefonie

Jedna kolumna, duże przyciski na dole ekranu, kolory jak w panelu. Na komputerze ta sama kolumna, wyśrodkowana.

```
1. ZDJĘCIE               2. WYBÓR (gdy trzeba)     3. FORMULARZ
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│ Skaner   Panel ↗ │     │ Który to tom?    │     │ Seria            │
│ Tył okładki      │     │ ┌──────────────┐ │     │ Re: Zero  Zmień  │
│ ┌──────────────┐ │     │ │ Re: Zero, 12 │ │     │ ✓ po ISBN serii  │
│ │ podgląd albo │ │     │ │ 9788…        │ │     │ Tom      [12   ] │
│ │ zdjęcie      │ │     │ ├──────────────┤ │     │ ⚠ masz już tom 12│
│ └──────────────┘ │     │ │ Re: Zero, 13 │ │     │ ISBN     [978… ] │
│                  │     │ └──────────────┘ │     │ Strony   [280]BN │
│ [ Zrób zdjęcie ] │     │ [ Żaden z nich ] │     │ Grzbiet  [     ] │
│ [ Podgląd żywy ] │     │                  │     │ ☐ Przeczytany    │
│ Wpisz ISBN       │     │                  │     │ [Anuluj] [Zapisz]│
└──────────────────┘     └──────────────────┘     └──────────────────┘
```

1. **Zdjęcie tyłu.** „Zrób zdjęcie” otwiera aparat (na komputerze wybór pliku). „Podgląd na żywo” zamienia się po włączeniu w „Pstryk”. Kamera wyłącza się po zdjęciu i po schowaniu karty.
2. **Rozpoznawanie.** Miniatura i etap: „Czytam okładkę…”, „Szukam w BN…”, „Szukam w Open Library…”, z „Anuluj”.
3. **Wybór**, gdy `chosen` jest puste, a kandydatów jest kilku.
4. **Przód okładki**, gdy nie ma ISBN-u: „Nie znalazłam ISBN-u, zeskanuj przód”. Obok „Jeszcze raz tył”, „Wpisz ISBN” i „Wypełnij ręcznie”. Odczytany ISBN, którego nikt nie zna, zostaje w formularzu.
5. **Seria**: rozpoznana automatycznie albo lista z polem szukania, podpowiedzią na górze i „Nowa seria”.
6. **Formularz**, potem **„Zapisano”** z przyciskiem „Następny tom”.

## Ścieżka rozpoznawania

| Sytuacja | Co dalej |
|---|---|
| `/lookup` podał `chosen` | formularz z danymi BN |
| `same-record`, `different-books` | wybór z listy |
| `series-only` i jeden numer nieznany BN (nowość) | seria z BN, ten numer jako ISBN tomu, potem zdjęcie przodu po numer tomu |
| `series-only` bez innego numeru | zdjęcie przodu, seria już znana |
| `not-found` | Open Library dla każdego numeru: jeden wynik → formularz, kilka → wybór, zero → przód |
| brak poprawnych ISBN-ów | przód; gdy były błędne, także „odczytano 2, poprawne 0” |

**Błędy:** 401 ponawia raz z odświeżonym tokenem, potem prosi o zalogowanie. 403, 413, 415, 500, 502, przekroczony czas i brak sieci mają osobne komunikaty. „Spróbuj ponownie” wysyła to samo zdjęcie.

**Zdjęcie:** dłuższy bok do 2048 px, JPEG, jakość 0,85. Jeśli wynik przekracza 1,9 MB, najpierw spada jakość, potem rozmiar. Obrót z EXIF jest wpisany w piksele, a reszta EXIF (też lokalizacja) znika.

## Dopasowanie serii

- **Po ISBN:** `seriesIsbns` porównuję ze wszystkimi ISBN-ami z wyniku BN. Dokładnie jedna pasująca seria = wybrana, z przyciskiem „Zmień”. Dwie = pytam.
- **Po nazwie:** porównanie bez wielkości liter, polskich znaków i interpunkcji. Podpowiedź trafia na górę listy, ale wymaga stuknięcia. „Toradora” (manga i light novel) pokaże obie z typem i językiem.
- **Zapamiętanie ISBN-u serii:** pole wyboru „Zapamiętaj ISBN serii 978… dla «X»”, domyślnie zaznaczone, zapisywane razem z tomem. Gdy zmienisz serię rozpoznaną automatycznie, jest odznaczone.
- **Nowa seria:** nazwa, wydawca i wysokość z BN. Wydawcę zamieniam na Twój zapis, jeśli taki jest („Wydawnictwo Studio JG” → „Studio JG”). Typ i język nie mają wartości domyślnej, trzeba je wybrać.

## Zapis

- **Źródła** przez istniejące `newVolume`, `newSeries` i `withManualSources`: wartość bez zmian zachowuje `bn` lub `openlibrary`, poprawiona dostaje `manual`.
- **Wysokość z BN** trafia do serii tylko, gdy seria jej nie ma. W przeciwnym razie formularz pokaże obie wartości i zostawi Twoją.
- **Jedna transakcja** na tom, ewentualną nową serię i uzupełnienie serii: zapisuje się wszystko albo nic. Serię czyta w środku, więc nie nadpisze świeżego pomiaru. Bez sieci kończy się błędem, zamiast czekać w kolejce.
- **ID tomu powstaje przed pierwszą próbą**, więc ponowienie po zerwanej sieci nie zrobi duplikatu.
- **Powtórzony numer lub ISBN** w serii sprawdza świeży odczyt (`fetchSeriesVolumes`). Ostrzeżenie w formularzu i drugie potwierdzenie przy „Zapisz”.

## Tryb próbny (zatwierdzony)

`scan.html?proba=1` działa z prawdziwym Workerem i prawdziwą listą serii, ale „Zapisz” tylko pokazuje, co by zapisał. Na górze stały pasek „TRYB PRÓBNY, nic nie zapisuję”. Dzięki temu sprawdzisz na telefonie całą ścieżkę, a nie tylko część do „Anuluj”.

## Zmiana w Workerze (osobno)

Rekord tomu w `/lookup` dostaje `relatedIsbns: [{ isbn, series }]`, czyli pozostałe ISBN-y z rekordów tego tomu. `series: true` znaczy, że BN opisuje numer jako „seria” lub „całość”. Reszta odpowiedzi bez zmian.

BN czasem nie opisuje numeru serii („Pamiętnik przyszłości”: 12 z 12 tomów). Wtedy strona pyta `/lookup` o ten numer i zapamiętuje go tylko przy odpowiedzi `kind: "series"`. Ze starym Workerem strona też działa, tylko serię częściej wybierasz z listy.

Pliki: `worker/src/choose.ts`, testy `choose` i `lookup`, `worker/README.md`.

## Pliki

| Plik | Rola |
|---|---|
| `scan.html` (nowy) | widok, kroki, logowanie przez `js/auth.js` |
| `js/scanflow.js` (nowy, czysty) | następny krok po `/scan`, `/lookup` i Open Library; komunikaty błędów |
| `js/seriesmatch.js` (nowy, czysty) | dopasowanie po ISBN i nazwie, wyszukiwanie, wydawca |
| `js/openlibrary.js` (nowy, czysty) | adres i odczyt odpowiedzi: tytuł, tom, wydawca, strony |
| `js/scandoc.js` (nowy, czysty) | formularz → dokumenty tomu i serii |
| `js/photo.js`, `js/scanapi.js`, `js/scansave.js` (nowe) | zdjęcie i kamera; zapytania z tokenem; transakcja |
| `js/config.js` | `WORKER_URL` |
| `admin.html`, `index.html` | link „Skaner” w nagłówku panelu; wersja v1.9 |
| `test/` | testy czterech czystych modułów, `scan.html` w strażniku `pages.test.mjs` |

Bez zmian: `js/firebase.js` (pułapka z cache Pages), `js/schema.js`, reguły i indeksy. Bez nowych zależności. Wszystkie dane z zewnątrz przez `textContent`, bez `innerHTML`.

## Jak przetestuję bez zapisów do produkcji

- **`node:test`, zmyślone dane:** każdy wiersz tabeli ścieżek; nazwy (polskie znaki, „Toradora”, „86”); Open Library (`Vol. 1`, `#1`, numer na końcu tytułu, brak wyniku, zły JSON); dokumenty (źródła, wysokość nie nadpisuje pomiaru, `seriesIsbns` bez powtórzeń).
- **Firefox headless, ekran 390×844, atrapa w `tmp/atrapa/`:** dokładam atrapę Workera i Open Library oraz transakcje. Sprawdzam pełne ścieżki, kody błędów, zerwaną sieć, ponowienie zapisu, sztuczną kamerę, obrót z EXIF, rozmiar zdjęcia i ładunki XSS. Atrapa blokuje połączenia z internetem.
- **Nie sprawdzę sam:** Chrome na Androidzie, prawdziwy aparat i odczyt Mistrala ze zmniejszonego zdjęcia (potrzebny Twój token).

## Twój plan testów na telefonie

1. **Deploy Workera**, potem **push**. Odczekaj 15 minut, bo Pages trzyma stare pliki w cache.
2. **Tryb próbny** (`?proba=1`), bez zapisów. Każdy skan to jedno zapytanie do Mistrala:
   - Waneko (np. „Zerowa Maria” 6): dane z BN, ISBN serii do zapamiętania
   - Studio JG: podpowiedź po nazwie
   - tom angielski: Open Library albo przód okładki
   - oba tryby zdjęcia, zdjęcie poziome, tryb samolotowy
3. **Zwykły adres, anulowanie** przed zapisem. W panelu nic nie przybyło.
4. **`npm run backup`** na komputerze.
5. **Jeden prawdziwy tom**, którego nie ma w bazie. Sprawdź go w panelu i na regale.
6. **Drugi tom tej samej serii** z ISBN-em serii: ma się rozpoznać sama.
7. **Nowa seria**, jeśli masz jakąś do dodania. Potem znowu `npm run backup`.

Pomyłkę usuniesz w panelu. Przy błędzie w danych serii zostaje kopia z punktu 4 i `restore-diff.mjs`.

## Wyniki testów (17.12.2026)

Właściciel, telefon z Androidem, Chrome, po deployu Workera i pushu. Wszystko zgodnie z planem.

| Test | Tryb | Wynik |
|---|---|---|
| „Zerowa Maria” 4, tył | próbny | dane z BN; ISBN serii z `relatedIsbns`, choć nie ma go na okładce |
| Studio JG, tom 10 | próbny | dane z BN, bez ISBN-u serii |
| „Date A Live” 3 | próbny | rozpoznany z przodu okładki |
| „Destroy All Humans” 7 | próbny | Open Library: ISBN i numer tomu, bez stron |
| zdjęcie za daleko | próbny | „zeskanuj przód” |
| tryb samolotowy | próbny | czytelny błąd |
| „Chainsaw Man” 22 | **zapis** | z tyłu tylko ISBN serii (ISBN tomu nieczytelny w grafice kodu), numer z przodu. ISBN serii zapamiętany, tom bez ISBN-u, stron i wysokości |
| „Zew Nocy” 19 (Studio JG) | **zapis** | pełne dane z BN |
| „Chainsaw Man” 23 | **zapis** | seria wybrana automatycznie po ISBN-ie zapamiętanym przy tomie 22 |
| „Zerowa Maria” 6, trzy numery (16.12.2026) | Worker na produkcji | `isbnsRead: 3`, `chosen: 9788365229939` |

- „Chainsaw Man” 22 i „Zew Nocy” 19 stoją poprawnie na regale.
- Zdjęcie aparatem czyta trudne kody znacznie lepiej niż podgląd na żywo.
- Ze zdjęć robionych za daleko nie da się odczytać cyfr.
- Zdjęcia poziome działają (część skanów z 17.12.2026 była pozioma).
- **Bez odnotowanego wyniku** z planu testów: nowa seria (punkt 7).

## Kroki i commity

Testy przed każdym commitem, bez push i bez deployu.

1. `docs/ETAP-4.md`: ten plan, z przyszłymi etapami.
2. Worker: `relatedIsbns` z testami i README.
3. `js/scanflow.js` i `js/openlibrary.js` z testami.
4. `js/seriesmatch.js` i `js/scandoc.js` z testami.
5. `scan.html`: układ i kroki na atrapie. **STOP: podglądy PNG wszystkich ekranów do Twojej oceny.**
6. Zdjęcia i kamera, zapytania do Workera i Open Library, błędy.
7. Zapis transakcją, tryb próbny.
8. Link w panelu, v1.9, HANDOFF, ARCHITECTURE. **STOP: Twój deploy, push i testy na telefonie.**

## Ryzyka

- Android potrafi zamknąć kartę w tle po otwarciu aparatu i strona zaczyna od nowa. Wtedy lepszy jest podgląd na żywo.
- Podgląd na żywo daje zwykle mniejszy obraz niż aparat, więc drobne cyfry mogą wyjść gorzej.
- Nowa seria, jak w panelu, nie ma `bookcase` i trafia do najmniej zapełnionego regału.

## Poza zakresem (do HANDOFF)

- Okładki angielskie z Open Library, z podglądem i zapisem do `covers/` przez commit Workera.
- Automatyczne pstrykanie: `BarcodeDetector` na Chrome/Androidzie, na Firefoksie ewentualnie ZXing w przypiętej wersji w repo.
- **Etap 4b, przed szacowaniem grzbietu** (decyzja właściciela): uzupełnianie ISBN-u i stron w tomach, które już są w bazie.
  - Po co: skan istniejących tomów da pary (zmierzona grubość, liczba stron) do kalibracji mm/stronę dla każdego wydawcy.
  - Zasada: uzupełnia tylko puste pola, nigdy nie nadpisuje `manual`.
  - W etapie 4 skan takiego tomu daje tylko ostrzeżenie o powtórzeniu.
  - Propozycje po testach na telefonie: HANDOFF.md, „Propozycje”.
- Szacowanie grzbietu z liczby stron (po 4b), potem planer półek.
