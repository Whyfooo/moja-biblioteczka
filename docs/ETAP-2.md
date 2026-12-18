# Etap 2: model danych v2 i migracja (specyfikacja)

**Status (16.12.2026):** kroki 1–9 zrobione, baza jest w v2. Wynik migracji: sekcja „Wynik fazy B”.
**Faza C (18.12.2026):** zrobiona w kodzie (v1.14), czeka na push właściciela. Opis: sekcja „Wynik fazy C”.

## Kontekst

Skaner i planer półek potrzebują pól, których dziś nie ma (ISBN, strony, wymiary, pewność pomiaru), a tomy 6.5 i 7.5 są zapisane jako 65 i 75. Ten etap wprowadza schemat v2 w całej bazie w dwóch fazach, tak żeby strona działała przez cały czas.

Sprawdzone 15.12.2026:
- Baza jest identyczna z `backup-2026-12-15-1823.json`: 103 serie i 608 tomów, czyli **711 dokumentów**.
- Wszystkie tomy mają liczbowe, całkowite `width` i `volNumber`.
- Etap 1b jest już na `origin/main` (`5d8402b`). HANDOFF mówi jeszcze „bez pusha”, poprawię to.
- 53 testy przechodzą.

## Decyzje właściciela (15.12.2026)

Zatwierdzone w całości: D1–D6 zgodnie z rekomendacjami i oba wiersze tabeli połówek. Kroki 1–8 robi Claude z przystankami
(PNG po kroku 7, push po kroku 8). Fazę B uruchamia właściciel, nie wcześniej niż godzinę po pushu.

| # | Pytanie | Decyzja | Odrzucona alternatywa |
|---|---|---|---|
| D1 | Źródło wartości | Jedna mapa `sources` w dokumencie, np. `{spineMm: "manual", heightMm: "bn"}` | Osobne pola `spineSource`, `heightSource`…: więcej pól, to samo znaczenie |
| D2 | Wymiary formatu | Na serii, z nadpisaniem w tomie (`null` w tomie = jak seria) | Tylko w tomie: ten sam pomiar wpisywany do 38 tomów Re:Zero |
| D3 | Oznaczenia typu `86a` | **Bez nowego pola.** W bazie nie ma numeru z literą: `86a` to tylko plik `covers/86a_1.webp`, a „86 - Alter” jest osobną serią z tomem 1 | Opcjonalne `volLabel`. Można je dodać później bez migracji |
| D4 | Puste pole grubości | Zapisać `spineMm: null` (nieznana). Regał dalej rysuje domyślne 9 lub 13 | Jak dziś zapisywać 9 lub 13, ale ze źródłem `estimate` |
| D5 | Źródło obecnych grubości | Wszystkie `manual`, bo tak je opisałeś w audycie | 10 tomów z listy niżej jako `estimate` |
| D6 | Nowe pola w panelu | Tylko w oknach edycji: wymiary w serii; ISBN, strony i wymiary w tomie | Na razie bez pól, dopiero ze skanerem |

**D5, tomy do zmierzenia.** Migracja oznacza je jako `manual`, a właściciel zmierzy je i różnice poprawi w panelu po fazie A. Ich grubość jest równa wartości domyślnej z formularza, więc mogła nie być mierzona:
- 9 mm: Wotakoi 1, Elden Ring 1, Ostatni Elf 1 i 2, Bocchi the Rock 1 i 2, Higehiro 5
- 13 mm: Higehiro 1 i 2, Oregairu 2

## Różnice w realizacji

Zaakceptowane przez właściciela: pola liczbowe są tekstowe (`inputmode`) zamiast `type="number"` ze `step`, a „Wydawnictwo”
w edycji serii zajmuje cały wiersz.

## Schemat v2

### Tom (`volumes`)

| Pole | Typ | Null | Skąd wartość |
|---|---|---|---|
| `schemaVersion` | `2` | nie | stała |
| `seriesId` | string | nie | bez zmian |
| `volNumber` | liczba ≥ 0, całkowita lub z końcówką .5 | nie | v1, a dwa tomy z jawnej listy |
| `spineMm` | liczba, 1–99, do 0,1 mm | **tak (D4)** | v1 `width`; potem pomiar lub szacunek |
| `heightMm`, `widthMm` | liczba | tak, `null` = jak seria | migracja: `null` |
| `pages` | liczba całkowita > 0 | tak | migracja: `null`; potem BN lub Open Library |
| `isbn` | string, 13 cyfr bez myślników | tak | migracja: `null`; potem skan lub ręcznie |
| `sources` | mapa pole → źródło | nie, może być `{}` | migracja: `{spineMm: "manual"}` |
| `read`, `coverUrl` | bool, string | nie | bez zmian |
| `note` | string | pola może nie być (dziś ma je 69 tomów) | bez zmian |

`width` znika. **Uwaga na nazwy:** stare `width` to grubość grzbietu, a nowe `widthMm` to szerokość okładki.

### Seria (`series`)

| Pole | Typ | Null | Skąd wartość |
|---|---|---|---|
| `schemaVersion` | `2` | nie | stała |
| `heightMm`, `widthMm` | liczba | tak | migracja: `null` |
| `sources` | mapa | nie, może być `{}` | migracja: `{}` |
| `name`, `shortName`, `type`, `lang`, `publisher`, `order`, `spineColor`, `spineTextColor` | jak dziś | nie | bez zmian |
| `bookcase` | 0–2 | pola może nie być (nowa seria) | bez zmian |

### Źródła i zaufanie

Mapa `sources` obejmuje `spineMm`, `heightMm`, `widthMm` i `pages`.

| Źródło | Znaczenie dla planera |
|---|---|
| `manual` | pomiar, można ufać |
| `bn` | wysokość w pełnych cm, prawdopodobnie w górę: traktować jako górną granicę |
| `openlibrary` | dane z zewnątrz, w praktyce liczba stron |
| `estimate` | szacunek: planer dodaje zapas |

Zasady:
- Wartość i jej źródło zapisuje się razem. Przy `null` nie ma wpisu w `sources`.
- Automat nigdy nie nadpisuje wartości `manual`.
- Wymiar tomu wygrywa z wymiarem serii. Wysokość z BN trafia do serii i tylko wtedy, gdy seria jej nie ma, żeby przybliżenie nie przykryło pomiaru.

## Tomy połówkowe: jawna lista

| ID dokumentu | Seria | Obecny numer | Nowy numer |
|---|---|---|---|
| `AaB61mG9uzxIbqG6H8aW` | My Youth Romantic Comedy Is Wrong, As I Expected | 65 | 6.5 |
| `5PgJGmHKhb2jhxE1wxxU` | My Youth Romantic Comedy Is Wrong, As I Expected | 75 | 7.5 |

- Innych kandydatów nie ma. Poza ciągłą numeracją są tylko te dwa tomy i Bleach 71, który zostaje bez zmian. Tomy 15, 25 i 35 innych serii leżą w środku ciągłych zakresów.
- Zmiana następuje tylko wtedy, gdy zgadza się **i ID, i obecny numer**.
- Nazwy okładek `oregairu_65.webp` i `oregairu_75.webp` zostają, bo wskazują na nie adresy w `coverUrl`.
- Tomy 10.5 i 14.5 dodasz z panelu po wdrożeniu fazy A.

## Wdrożenie

**Faza A: kod czyta v1 i v2, a zapisuje v2**
- Jedna czysta funkcja mapująca v1→v2 służy stronom (w pamięci) i skryptowi (do zapisu). Zawiera listę połówek, więc 6.5 i 7.5 wyświetlą się dobrze już po pushu.
- `schemaVersion: 2` wolno zapisać tylko razem z kompletem pól v2 i usunięciem `width`. Inaczej skrypt pominąłby niepełny dokument.
- „Przeczytane” i przeciąganie zapisują tylko swoje pola i nie zmieniają wersji dokumentu.

**Faza B: migracja**, najwcześniej godzinę po pushu (cache Pages trwa 10 minut). Przed nią zamknij wszystkie stare karty panelu: stary kod obciąłby 6.5 do 6. Gość ze starą stroną zobaczy najwyżej domyślne grubości do odświeżenia.

**Faza C (osobno, po co najmniej tygodniu):** usunięcie obsługi v1 i listy połówek z kodu stron.

## Zmiany w kodzie

Nowy kod trafia do nowych plików, bo nowy eksport w istniejącym pliku mógłby trafić na starą kopię w cache i zatrzymać stronę.

| Plik | Zmiana |
|---|---|
| `js/schema.js` (nowy, bez importów) | `SCHEMA_VERSION`, `HALF_VOLUMES`, mapowanie tomu i serii, budowanie nowego dokumentu, ustawianie wartości razem ze źródłem |
| `js/inputs.js` (nowy, bez importów) | pola formularzy: grubość i wymiary (kropka lub przecinek), strony, ISBN z cyfrą kontrolną (ISBN-10 → 13) |
| `js/deletefield.js` (nowy) | `deleteField` z CDN, ta sama wersja SDK 10.12.0 |
| `js/volumes.js` | `parseVolumeNumber` i `parseBulkVolumes` przyjmują 6.5, a grubość może mieć ułamek. Klucz `width` w wyniku zostaje do fazy C (zgodność ze starym HTML w cache) |
| `index.html` | mapowanie w `loadData`, `spineWidth(v.spineMm, …)` w dwóch miejscach `renderAll`, wersja v1.8. Sortowanie i napisy „Tom 6.5” działają bez zmian |
| `admin.html`, odczyt | mapowanie w `loadSeries`, `loadVolumes` i po `fetchSeriesVolumes`; kolumna w tabeli tomów |
| `admin.html`, zapis | `addSeries`, `bulkAddVolumes`, `addSingleVolume`, `saveEditSeries`, `saveEditVolume`. Znika `parseInt`, dochodzi walidacja w oknie edycji tomu |
| `admin.html`, formularze | etykieta „Grubość grzbietu (mm)”, `step="0.5"` dla numeru, `step="0.1"` i zakres 1–99 dla grubości (dziś 5–40, a Berserk ma 50), pola z D6 |
| `stats.html` | **bez zmian**: nie używa żadnego ze zmienianych pól |
| `scripts/migrate-v2.mjs`, `scripts/lib/migration.mjs` (nowe) | migracja i jej czysta logika |
| `scripts/restore-diff.mjs`, `scripts/lib/diff.mjs` | wycofanie ponad 500 zmian (niżej) |

We wpisie zbiorczym numer przyjmuje tylko kropkę (`6.5 12.5`). `6,5` zostaje błędem z podpowiedzią, bo mogłoby znaczyć „tomy 6 i 5”. Zakresy są tylko całkowite.

Reguły i indeksy Firestore się nie zmieniają, Worker też nie.

## Skrypt migracji

- **Domyślnie dry-run:** liczniki, przykłady zmian, oba wiersze połówek, lista problemów.
- **`--from-backup <plik>`:** próba na lokalnej kopii, bez Firestore.
- **`--apply`:**
  1. Wymaga dzisiejszej kopii identycznej z bazą i interaktywnego terminala.
  2. Prosi o wpisanie liczby zmian, potem o logowanie.
  3. Po zalogowaniu czyta bazę jeszcze raz i przerywa, jeśli się zmieniła.
  4. Zapisuje w paczkach po 400 (400 + 311) i po każdej wypisuje postęp.
  5. Czyta bazę i porównuje ją z oczekiwanym wynikiem.
- **Odmawia zapisu**, gdy trafi na dokument nie do zinterpretowania: zła liczba, nieznana wersja, v2 z pozostałym `width`.
- Dokumenty z `schemaVersion: 2` pomija. Wspólne części bierze z `scripts/lib/backups.mjs`, `firestore.mjs` i `diff.mjs`.

Liczniki kontrolne dla obecnej kopii:

| | Przed | Po |
|---|---|---|
| Serie / tomy | 103 / 608 | 103 / 608 |
| Suma grubości | 8274 mm | 8274 mm |
| Suma numerów | 4811 | 4685 (−58,5 i −67,5) |
| Przeczytane / z okładką / z polem `note` | 283 / 130 / 69 | bez zmian |

## Wynik fazy B (16.12.2026)

Migrację uruchomił właściciel.

| | Plan | Wynik |
|---|---|---|
| Zmigrowane dokumenty | 711 | 711 (103 serie, 608 tomów) |
| Ponowny dry-run | 0 zmian, 711 pominiętych | 0 zmian, 711 pominiętych, 0 problemów |
| Suma grubości | 8274 mm | 8274 mm |
| Suma numerów | 4685 | 4685 |
| Połówki | 6.5 i 7.5 | 6.5 i 7.5 |
| Przeczytane / z okładką / z polem `note` | 283 / 130 / 69 | 283 / 130 / 69 |

- Kopia sprzed migracji (do wycofania, zachować): `backup-2026-12-16-1933.json`.
- Pierwsza kopia v2: `backup-2026-12-16-1939.json`, bez różnic względem bazy.

## Wynik fazy C (18.12.2026, v1.14)

Zrobiona przed 23.12 świadomie (decyzja właściciela): jest jedynym użytkownikiem, zamknął stare karty, a dry-run migracji pokazał 0 zmian, 719 dokumentów v2 (103 serie, 616 tomów) i 0 problemów.

- **Strony czytają tylko v2.** Mapowanie v1→v2 i lista połówek są teraz w `scripts/lib/migration.mjs`, razem z testami.
- **Skrypt migracji zostaje**, bo kopie sprzed 16.12.2026 są w v1. Po przywróceniu takiej kopii trzeba znowu uruchomić `migrate-v2.mjs`. Próba na `backup-2026-12-16-1933.json` po fazie C daje te same liczniki co w tabeli wyżej.
- **Zabezpieczenie (`js/docversion.js`):** dokument bez `schemaVersion: 2` jest pomijany, strony pokazują ich liczbę, a panel listę. Dodawanie tomów do takiej serii i uzupełnianie jej danych kończy się odmową.
- **Usunięte pozostałości:** `seriesGroups` (`js/seriespick.js`), stary `seriesScreen` (`js/scanview.js`), `js/deletefield.js` i `width: deleteField()`, klucz `width` w wyniku `parseBulkVolumes` (teraz `spineMm`), eksport `DEFAULT_SPINE_WIDTH`, nieużywane `findDuplicates`.

**Po pushu:** odczekać 15 minut i odświeżyć strony (Ctrl+F5, na telefonie też). Wcześniej stary HTML z cache może trafić na nowy moduł i strona się nie wczyta. Danym to nie grozi.

## Przerwanie i wycofanie

**Uwaga (od v1.14):** strony nie czytają już v1. Po wycofaniu do kopii sprzed migracji pomijają te dokumenty do ponownej migracji. Opis niżej dotyczy stanu z fazy A.

**Migracja przerwana w połowie:**
- Każda paczka zapisuje się w całości albo wcale, więc część dokumentów jest v1, a część v2. Strona działa normalnie, bo faza A czyta oba formaty.
- Wznowienie: `npm run backup`, potem znowu `--apply`. Skrypt weźmie tylko pozostałe dokumenty.
- Przy zaniku sieci zapis może wisieć. Wtedy Ctrl+C i dry-run, który pokaże prawdziwy stan.

**Wycofanie. Dzisiejszy `restore-diff.mjs` tego nie zrobi:** odmawia powyżej 500 zmian i wymaga ręcznego zatwierdzenia każdej z 711. Dlatego dostanie:
- `--approve-updates` przy `--save-plan`: zatwierdza zmiany pól. Usuwanie i tworzenie dokumentów dalej zatwierdzasz ręcznie.
- Zapis w paczkach. Po przerwaniu robi się nowy plan z pozostałych różnic.

Kolejność wycofania: kopia obecnego stanu → plan względem kopii **sprzed migracji** → dry-run → `--apply`. Cofnie to też późniejsze edycje tych dokumentów, więc najlepiej robić to od razu. Kod fazy A zostaje na stronie. Nie wolno wrócić do v1.7, dopóki w bazie jest v2.

## Kroki i commity

Commit lokalny po każdym kroku, bez push, testy przed każdym commitem.

1. Ta specyfikacja jako `docs/ETAP-2.md`.
2. `js/schema.js` z testami.
3. `js/inputs.js` i parsery z połówkami, z testami.
4. Logika i skrypt migracji z testami, próba na kopii z 15.12.
5. `restore-diff.mjs`: wycofanie w paczkach, z testami.
6. `index.html` na v2.
7. `admin.html` na v2. **STOP: podglądy PNG okien edycji do Twojej oceny.**
8. v1.8, HANDOFF, ARCHITECTURE. **STOP: Twój push fazy A i lista niżej.**
9. Faza B, uruchamiasz Ty. Potem nowa kopia i commit z dokumentami.

## Testy

**`node:test`, zmyślone dane:**
- mapowanie v1→v2, v2 bez zmian, podwójne mapowanie daje to samo; Bleach 71 i zwykły tom 65 nietknięte; lista połówek działa tylko przy zgodnym ID i numerze
- źródła: zmiana wartości daje `manual`, brak zmiany zachowuje źródło, wyczyszczenie usuwa wpis
- parsery: 6.5, 0, `6.5 12.5`; błędy dla 6.3, `6,5` zbiorczo, `1-6.5`. Obecne testy odrzucania 6.5 zmienią się świadomie
- ISBN: poprawny `9788365229939`, błędny `9788365229933`
- migracja: stan mieszany, wznowienie po pierwszej paczce, odmowy, podział 711 dokumentów
- wycofanie: migracja i przywrócenie dają dokładnie stan z kopii

**Poza `npm test`:** próba na prawdziwej kopii z tabelą liczników oraz strony w Firefoksie na atrapie (`tmp/atrapa/`) z danymi v1, v2 i mieszanymi. Ja nie zapisuję niczego do Firestore.

## Do przeklikania przez Ciebie (✎ = zapis, tylko seria „TEST”)

**Przed pushem fazy A, jeszcze na v1.7**
- ✎ Dodaj serię TEST z tomem 1, żeby powstał dokument v1.

**Po pushu, przed migracją** (Ctrl+F5, na stronie widać v1.8)
- Regały wyglądają jak wcześniej, Oregairu pokazuje 6.5 i 7.5 między 6 a 8, Bleach ma tom 71. W tabeli panelu 6.5 i 7.5 będą do migracji na końcu serii, bo sortuje je baza.
- Statystyki pokazują te same liczby.
- ✎ Edytuj tom 1 (v1 → v2): grubość 12.5, po ponownym otwarciu dalej 12.5.
- ✎ Dodaj zbiorczo `2-3` i `6.5 12.5`, potem pojedynczo 7.5. Ponowne dodanie 6.5 jest wykryte jako powtórzenie.
- ✎ Przełącz „przeczytane”, edytuj wymiary serii i ISBN tomu, sprawdź błędny ISBN.
- ✎ Usuń tomy TEST, potem serię. Przeciągania nie testuj, bo zapisuje wszystkie serie.

**Migracja**
- Zamknij karty panelu → `npm run backup`, zapisz nazwę pliku → dry-run: 711 zmian, 2 połówki, 0 problemów → `--apply`.

**Po migracji**
- Ponowny dry-run: 0 zmian, 711 pominiętych.
- Regały, popup Oregairu 6.5, panel i statystyki bez różnic.
- `npm run backup`: pierwsza kopia v2. Kopię sprzed migracji zachowaj.

## Poza zakresem

Integracja skanera, BN i Open Library, szacowanie grubości, planer, B1, B3, B7, ostrzeżenie o duplikacie w oknie edycji, faza C.
