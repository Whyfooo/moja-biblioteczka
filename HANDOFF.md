# HANDOFF: Moja Biblioteczka

Stan na 26.12.2026. Pełny audyt z numerami linii: `AUDIT.md` (lokalny, poza repo, commit bazowy `83b5576`).

## Stan

| Etap | Status |
|---|---|
| Audyt (`AUDIT.md`) | zrobiony, poza repo |
| Etap 0: kopia zapasowa (`scripts/backup.mjs`) | zrobione, kopia z 14.12.2026 zweryfikowana |
| Etap 0: reguły i indeksy w repo | zrobione (tylko odzwierciedlenie konsoli, bez deployu) |
| Etap 0: CLAUDE.md / ARCHITECTURE.md / HANDOFF.md, `.gitignore` | zrobione |
| Worker skanera (`worker/`, `POST /scan`) | **wdrożony** i sprawdzony na żywo 14.12.2026 (deploy robi właściciel), patrz „Worker na produkcji”. Na produkcji jest też `/lookup` z `relatedIsbns` i `shared` oraz `/series` (deploy właściciela 17.12.2026) |
| Etap 3: wszystkie ISBN-y ze skanu, `POST /lookup` z danymi BN i wyborem ISBN-u | zrobione 16.12.2026, potwierdzone na żywo z prawdziwym Mistralem 17.12.2026 (testy etapu 4 na telefonie) |
| Rozpoznanie źródeł metadanych po ISBN (`docs/ISBN-SOURCES.md`) | zrobione, decyzje z 15.12.2026 niżej. BN wdrożona w Workerze (etap 3), Open Library w skanerze (etap 4) |
| Etap 1: bezpieczne renderowanie (XSS), wspólny moduł (`docs/ETAP-1.md`) | zrobione i wypchnięte przez właściciela (`origin/main` = `ce7ecae`). Sprawdzenie ręczne wykazało problemy, patrz „Diagnoza po sprawdzeniu ręcznym” |
| Przywrócenie bazy sprzed testu (`scripts/restore-diff.mjs`) | **zrobione 15.12.2026**: 103 serie, 608 tomów, 0 sierot, 0 różnic względem kopii sprzed testu |
| Etap 1b: poprawki po teście (opis niżej), v1.7 | zrobione i wypchnięte przez właściciela (`origin/main` = `5d8402b`) |
| Etap 2, faza A: strony czytają v1 i v2, zapisują v2 (v1.8), skrypt migracji, wycofanie (`docs/ETAP-2.md`) | zrobione i wypchnięte przez właściciela (`origin/main` = `95784c8`) |
| Etap 2, faza B: migracja bazy (`scripts/migrate-v2.mjs --apply`) | **zrobione 16.12.2026** przez właściciela: 711/711 dokumentów, ponowny dry-run 0 zmian |
| Etap 4: skaner tomów `scan.html` (`docs/ETAP-4.md`) | **zrobione 17.12.2026** (v1.9): Worker wdrożony, strona wypchnięta (`origin/main` = `3302365`), testy na telefonie (Chrome, Android) zaliczone. Wyniki w „Etap 4” |
| Etap 4b: uzupełnianie tomów z bazy i całych serii (`docs/ETAP-4B.md`), v1.10 | **zrobione, na żywej stronie, przetestowane na telefonie 17.12.2026** (Chrome, Android). Odczyt kodów z podglądu i ze zdjęcia działa od v1.11 (test na telefonie 18.12.2026). Opis w „Etap 4b” |
| Etap 4b, ulepszenia po testach (v1.12): pytanie przy niezgodnej serii, autor z okładki, nowości | **zrobione, wypchnięte (`origin/main` = `a3ac38b`) i przetestowane na telefonie 18.12.2026. Etap 4b zamknięty.** Wyniki w `docs/ETAP-4B.md` |
| Etap 4c: kolejność serii przy nowościach (`docs/ETAP-4C.md`), v1.13 | **zrobione, wypchnięte i przetestowane na telefonie 18.12.2026. Etap 4c zamknięty.** Wyniki w `docs/ETAP-4C.md` |
| Etap 5: obrazy, grzbiety ze zdjęć i okładki (`docs/ETAP-5.md`), podetapy 5a–5e | plan zatwierdzony 19.12.2026, **5a (v1.15) wdrożony, przetestowany i zamknięty 19.12.2026**, opis i pomiary w „Etap 5a”. **5b (v1.16) wdrożony, przetestowany i zamknięty 19.12.2026**, opis i wyniki w „Etap 5b”. **5c (v1.17) wypchnięty (`origin/main` = `4a6eb3b`), testy właściciela w toku**, pierwsze pomiary w „Etap 5c”. **Rogi i linie na komputerze (v1.18): gotowe i podpięte lokalnie, STOP przed pushem właściciela.** Plan 5d przepisany: wysokość z linijki, grubość z rzędu |
| Etap 2, faza C: usunięcie obsługi v1 z kodu stron, v1.14 | **zrobione 18.12.2026 i wypchnięte (`origin/main` = `44e60f1`).** Opis w „Etap 2, faza C” |
| Naprawa pozostałych błędów (B1, B3, B4 w edycji serii, B7) | do zrobienia |

## Jak uruchomić

- Strona: dowolny statyczny serwer w katalogu repo albo żywa wersja na GitHub Pages. Nie ma builda. Otwarcie pliku z dysku (`file://`) nie działa.
- Testy: `npm test` (265 testów `node:test`, nie wymagają `npm install`).
- Kopia bazy: `npm install` (raz), potem `npm run backup`. Wynik trafia do `backups/backup-RRRR-MM-DD-GGMM.json` (godzina lokalna, istniejący plik nigdy nie jest nadpisywany). Skrypt kończy się kodem 1, jeśli liczba dokumentów w pliku nie zgadza się z `count()` z serwera.
- Osierocone tomy: `node scripts/cleanup-orphans.mjs` (domyślnie dry-run). Usuwa dopiero z `--apply`, po dzisiejszym `npm run backup`
  i zalogowaniu w terminalu. Tomy serii znanych z kopii pomija, chyba że dostanie `--include-known`.
  `--apply` użyte raz na produkcji 15.12.2026 (65 sierot po teście), bez błędów.
- Porównanie bazy z kopią: `node scripts/restore-diff.mjs --backup <plik>` (domyślnie dry-run). `--save-plan <plik>` zapisuje plan,
  w którym nic nie jest zatwierdzone. `--plan <plik> --apply` wykonuje tylko wpisy z `"approved": true`, z tymi samymi ID, w paczkach po 400 (do 400 zmian to jeden zapis).
  `--approve-updates` przy `--save-plan` zatwierdza od razu wszystkie zmiany pól (wycofanie migracji), ale nie tworzenie ani usuwanie.
  Odmawia, gdy baza zmieniła się od zatwierdzenia albo nie ma dzisiejszej kopii obecnego stanu. `--apply` użyte raz na produkcji 15.12.2026 (38 zmian), bez błędów.
- Migracja do v2 (zostaje na stałe: po przywróceniu kopii sprzed 16.12.2026 trzeba ją uruchomić znowu): `node scripts/migrate-v2.mjs` (domyślnie dry-run), `--from-backup <plik>` (próba na kopii, bez Firestore), `--apply`.
  `--apply` użyte raz na produkcji 16.12.2026 (711 zmian). Wynik: „Etap 2” niżej.
- Worker: w `worker/` `npm install`, `npm test` (77 testów `node:test`), `npm run typecheck`, `npm run dev`. Szczegóły i API w `worker/README.md`.
- Format kopii: `{ projectId, createdAt, counts, collections: { series: [{id, data}], volumes: [...] } }`. Wartości spoza JSON (NaN, Timestamp, referencje) mają postać `{ "__type": ... }`.

## Worker na produkcji

- Adres: `https://moja-biblioteczka-scan.biblioteczka-worker.workers.dev` (endpoint `POST /scan`).
- Sekret `MISTRAL_API_KEY` ustawiony przez `wrangler secret put`.
- Testy na żywo 14.12.2026 (właściciel), oba z odpowiedzią 200:
  - przód okładki → tytuł i tom (ERASED, 1),
  - tył okładki → ISBN 9788380012080, zgodny z egzemplarzem.
- Plik `okladka.jpg` dawał 415, bo nie był JPEG-iem (Worker porównuje sygnaturę bajtów z `Content-Type`). To nie błąd Workera. **Zamknięte.**
- „Zerowa Maria” 6 (trzy numery na okładce) sprawdzona na produkcji 16.12.2026: `isbnsRead: 3`, `chosen: 9788365229939`. **Zamknięte.**
- `workers_dev = true` i `preview_urls = false` są w `wrangler.toml` od 15.12.2026, więc objął je deploy z 17.12.2026.

## Zależności

| Pakiet | Wersja | Po co | Licencja |
|---|---|---|---|
| `firebase` (devDependency) | 10.12.0 (wydana 13.05.2024), przypięta | `scripts/backup.mjs`: ta sama wersja SDK co na stronie (z `gstatic.com`) | Apache-2.0 |
| `jose` (worker, dependency) | 6.2.17 (9.11.2026) | weryfikacja Firebase ID tokena w Workerze (bez zależności własnych) | MIT |
| `wrangler` (worker, dev) | 4.161.0 (12.11.2026) | `wrangler dev` / `types` / `deploy` (ciągnie `workerd`, `esbuild`) | MIT OR Apache-2.0 |
| `typescript` (worker, dev) | 7.0.2 (8.07.2026) | `tsc --noEmit` | Apache-2.0 |

Zależność `firebase` 10.12.0 zatwierdzona przez właściciela wstecznie (14.12.2026). `jose`, `wrangler` i TypeScript wymienia
polecenie Workera (14.12.2026). Wersje wybrane sprzed ≥ 4 tygodni, `--save-exact`, `worker/package-lock.json` w repo.
npm 11 zablokował skrypty `postinstall` `esbuild` i `workerd` (`allowScripts`). Bez nich wszystko działa, bo binaria
przychodzą jako pakiety opcjonalne, i tego nie zmieniano.
Strona ładuje Firebase 10.12.0 i Google Fonts z CDN (nie przez npm).

## Stan bezpieczeństwa (potwierdzony przez właściciela 14.12.2026)

- Reguły w konsoli = `firestore.rules`: odczyt publiczny, zapis tylko dla UID właściciela.
- Rejestracja kont w Firebase Auth wyłączona. Istnieje jedno konto (właściciel) i nikt inny nie ma się logować.
- Indeks złożony `volumes: seriesId ↑, volNumber ↑` istnieje = `firestore.indexes.json`.
- Plan Firebase Spark, więc eksport zarządzany jest niedostępny i kopię robi własny skrypt.
- Nie wiadomo jeszcze, czy `apiKey` jest ograniczony do domeny w Google Cloud Console (AUDIT S4).

## Odpowiedzi na pytania z audytu (sekcja 7)

1. Reguły: jak wyżej (zapis tylko dla UID).
2. Auth: rejestracja wyłączona, tylko konto właściciela. Ograniczenie `apiKey` nie jest potwierdzone.
3. Indeks `volumes: seriesId ↑, volNumber ↑` istnieje.
4. GitHub Pages z `main`, repo publiczne.
5. `coverUrl` to pełne adresy `https://whyfooo.github.io/moja-biblioteczka/covers/*.webp`. `berserk_5` ma w bazie dokładnie `.WEBP`, zgodnie z nazwą pliku.
6. Tomy połówkowe dodane ręcznie w konsoli, zapisane jako `65`, `75` (= 6.5, 7.5).
7. `width` to prawdziwe, ręczne pomiary grzbietu w mm. Regały to 3× IKEA Billy, szerokość wewnętrzna półki ok. 75 cm.
8. Dokumenty spoza panelu: tylko tomy połówkowe. Kopia nie wykazała dokumentów bez `order`, `bookcase` ani `seriesId`.
9. Po 9.06.2026 nic nie zmieniano na GitHubie.
10. Loguje się tylko właściciel.
11. Definicja „kolekcji” w planerze (d): **otwarte**.
12. Plan: Spark.

## Stan danych (kopia z 14.12.2026)

- 103 serie, 608 tomów (zgodne z `count()` z serwera).
- Brak osieroconych tomów, brak NaN, wszystkie serie mają `order` i `bookcase`, wszystkie tomy mają `seriesId`, `width` i `volNumber` (liczby całkowite).
- 478 tomów bez `coverUrl`.
- Typy w bazie: `manga`, `light novel`, `special`. Języki: `PL`, `EN`.
- **Bleach tom 71 jest prawdziwy** (seria ma tomy 1–3 i 71). To nie literówka i nie zapis połówkowy.
- **Oregairu (My Youth Romantic Comedy Is Wrong, As I Expected):** w bazie są tomy 1–14 oraz `65` i `75` (= 6.5 i 7.5, poprawione w bazie 16.12.2026).
  Tomów 10.5 i 14.5 celowo nie ma w bazie (właściciel ich wtedy nie miał). Okładki `covers/oregairu_105` i `_145` czekają na dodanie tych tomów.
  **Przy dodawaniu zapisać numer jako 10.5 / 14.5, nie 105 / 145.** Można od v1.8.

## Kluczowe decyzje

- Kopia przez web SDK i publiczny odczyt, bez kluczy serwisowych (plan Spark, brak eksportu zarządzanego).
- Kopia bez `orderBy`, żeby objęła też dokumenty bez pól sortowania. Weryfikacja przez `getCountFromServer`.
- `firebase` z npm w tej samej wersji co strona (10.12.0), bo Node nie importuje modułów z `gstatic.com`.
- Reguły i indeksy są w repo bez `firebase.json`. Deploy z repo nie jest jeszcze skonfigurowany i na razie nie jest zamierzony.
- **Worker:** model `ministral-14b-2512` (dokumentacja Mistrala, 14.12.2026: obsługuje obraz i nie jest przestarzały. Pixtral, `mistral-small-2506` i `mistral-medium-2508` są wycofane, a `mistral-large-2512` przestarzały). Model jest w zmiennej `MISTRAL_MODEL`, więc zmiana nie wymaga zmiany kodu.
- Worker przyjmuje surowe bajty obrazu (`Content-Type: image/...`), nie multipart: jest prościej i nie trzeba parsować formularza.
- Worker sprawdza `Content-Length` i `Content-Type` **przed** tokenem (to tanie i nic nie zdradza). Sygnaturę bajtów i faktyczny rozmiar sprawdza po tokenie.
- Origin spoza listy dostaje 403 bez nagłówków CORS. Zapytania bez `Origin` (curl) przechodzą dalej, bo właściwą bramką jest token.
- `localhost`/`127.0.0.1` na portach 5500 (Live Server) i 8080 są w `ALLOWED_ORIGINS` do testów lokalnych.
- `worker/worker-configuration.d.ts` (ok. 600 KB, generowany przez `wrangler types`) jest w `.gitignore`. `npm run typecheck` generuje go sam.
- `send_metrics = false` w `wrangler.toml` (telemetria Wranglera wyłączona, zgodnie z listą dozwolonych usług).
- `AUDIT.md` zostaje lokalnie (`.gitignore`), poza publicznym repo.
- Wyjątki od szablonu CLAUDE.md (14.12.2026, decyzje właściciela): dane biblioteczki wolno czytać, bo to publiczny katalog. Skrypty zapisujące mają domyślnie `--dry-run`. Testy w `node:test` tylko dla nowej logiki bez UI. Zakaz `git push`. Wersja w `index.html` przy zmianach widocznych dla użytkownika. Nowy kod po angielsku. Lista dozwolonych usług sieciowych. Okładki w `covers/` zostają. Szczegóły w CLAUDE.md.

## Decyzje: metadane po ISBN (właściciel, 15.12.2026)

Pomiary i przykłady odpowiedzi: `docs/ISBN-SOURCES.md`. BN i strategia przy skanie są w etapie 3.

- **Biblioteka Narodowa (BN):** przez Workera, bo nie wysyła nagłówków CORS. Nowy endpoint, wymaga tokena właściciela tak jak `/scan`.
- **Open Library:** z przeglądarki, dla wydań zagranicznych.
- **e-ISBN: pominięty.** Słabe pokrycie, brak liczby stron i wymiarów.
- **Google Books: odrzucony.** Wymaga klucza, a regulamin zabrania trwałego zapisu danych.
- **Strategia przy skanie:** model zwraca **wszystkie** ISBN-y widoczne na zdjęciu. Każdy z prawidłową sumą kontrolną jest
  sprawdzany w BN. Pierwotna reguła („wygrywa ten, którego rekord ma numer tomu”) okazała się niewystarczająca
  i została zastąpiona 16.12.2026, patrz „Etap 3”.
- **Przypadek testowy:** „Zerowa Maria i puste pudełko” 6 ma na okładce trzy numery: ISBN serii, ISBN tekstowy z błędem druku
  (`9788365229933`, zła cyfra kontrolna) i poprawny ISBN pod kodem kreskowym (`9788365229939`). Ma wygrać ostatni.
- **Wysokość z BN** jest w pełnych cm, prawdopodobnie zaokrąglona w górę. Traktować jako przybliżenie, nie pomiar.
- **Haruhi „Dissociation”** to tom 9 cyklu. Właściciel poprawia to ręcznie w panelu.
- **Otwarte:** pokrycie zagranicznych light novel w Open Library sprawdzono na 1 tomie, a w biblioteczce jest ich sporo.
  Przy testach skanera (17.12.2026) doszła jedna angielska manga, „Destroy All Humans” 7: jest ISBN i numer tomu, nie ma liczby stron.

## Etap 1: decyzje i sprawdzenie (15.12.2026)

- Okładki tylko z `whyfooo.github.io` (decyzja właściciela). `covers.openlibrary.org` dojdzie przy integracji Open Library.
- Konfiguracja Firebase w osobnym `js/config.js` bez importów, używa jej też `scripts/backup.mjs` (decyzja właściciela).
- Tabele admina zostały szablonami z escapowaniem, żeby powstawał ten sam HTML. Pojedyncze elementy w `index.html` buduje DOM.
- Panel nadal pozwala zapisać adres okładki z niedozwolonego hosta, ale go nie wyświetli.
- Sprawdzone w Firefoksie na atrapie Firebase: HTML starej i nowej wersji zgodny dla danych z kopii (wszystkie popupy, filtry, sortowania,
  okna edycji), a ładunki XSS nie wykonują się. Na starej wersji się wykonywały. Z prawdziwym Firebase sprawdzone tylko wczytywanie bez logowania.
- Wersja została v1.6, bo wygląd się nie zmienił. Świadome różnice w działaniu: `docs/ETAP-1.md`, sekcja 6.

## Diagnoza po sprawdzeniu ręcznym (15.12.2026)

Porównano `admin.html` i `index.html` z `c8e9f45` i po etapie 1 w Firefoksie, na atrapie bazy. Zachowują się tak samo,
jedyna różnica to naprawione „Usuń” przy „Destroy All Humans”. **Żaden z problemów nie jest regresją etapu 1.** Poprawki: etap 1b.

- **Tomy 1…53 zamiast dwóch:** jeden zapis (wspólny czas utworzenia) z 65 dokumentami: 1–53 i drugi raz 2–13.
  Kliknięcie było więc jedno, a pole tekstowe miało co najmniej dwie linie z zakresami (np. `1-13` i `2-53`). Skąd się wzięły, nie ustalono.
  Firefox przywraca zawartość tego pola po odświeżeniu strony. Kod nie usuwa powtórzeń w obrębie jednego wpisu i nie pokazuje, co doda.
- **Po dodaniu serii** listy „Seria” w obu formularzach tomów nie przechodzą na nową serię, tylko wskazują pierwszą z listy
  albo poprzednio wybraną. Najpewniej tak trafił do „Mushoku Tensei: Jobless Reincarnation” drugi tom 1 (14 mm).
  Pojedyncze dodawanie nie sprawdza powtórzeń.
- **Kolejność 999** przy pustym polu i **seria upuszczona na początek ląduje na końcu** (B2): stare zachowanie.
- **Baza po teście: przywrócona 15.12.2026** (właściciel uruchomił `--apply`). Cofnięto: usunięcie serii „Lord of the mysteries”
  i tomu 2 „Ostatni Elf”, powtórzony tom 1 „Mushoku Tensei”, kolejność 35 serii w regale 2, 65 sierot po „TEST”.
  Kopia końcowa `backups/backup-2026-12-15-1823.json` i odczyt bazy nie różnią się od `backup-2026-12-15-przed-testem.json`.

## Etap 1b: poprawki po teście (15.12.2026)

Plan zatwierdzony przez właściciela. Format danych się nie zmienił.

1. **Dodawanie zbiorcze:** linie `5`, `1-13` (dowolne spacje wokół myślnika) i `5 12` (numer, szerokość 1–99 mm).
   Jedna zła linia blokuje cały wpis, a tekst zostaje w polu. Najwyżej 500 tomów naraz (jeden batch, wszystko albo nic).
   Powtórzenia we wpisie są łączone, podana szerokość wygrywa z domyślną, a dwie różne szerokości tego samego tomu to błąd.
   Przed zapisem `confirm` z liczbą, zakresem i pominiętymi numerami.
2. **Formularze tomów:** po dodaniu serii oba wybierają ją po ID. Pojedynczy ostrzega o powtórzonym numerze (można dodać mimo to),
   przyjmuje tom 0 i odrzuca ułamki. `autocomplete="off"` w obu zakładkach dodawania (Firefox bez tego przywraca pola).
3. **Usuwanie serii (B5):** zablokowane, gdy seria ma tomy.
4. **Przeciąganie (B2):** pozycja to „przed X / po X / koniec” (`moveSeries`). Początek dalszej półki oznacza miejsce przed pierwszą
   serią tej półki, a nie początek regału. Lewy margines i szpary między seriami wstawiają przed następną serię.
   Upuszczenie bez zmiany pozycji nic nie zapisuje.
5. **Kolejność:** puste pole = najwyższa + 1, wpisane 0 zostaje 0. W bazie nie było żadnej serii z 999.

Decyzje techniczne:
- Istniejące tomy sprawdza świeży odczyt (`getDocsFromServer`), bo lista w pamięci może być niepełna, a `getDocs` bez sieci
  potrafi zwrócić pusty wynik zamiast błędu. Błąd odczytu = brak zapisu.
- Nowe funkcje są w nowych plikach (`js/serverdata.js`, `js/volumes.js`, `js/shelves.js`), bo etap 1 jest na żywej stronie,
  a nowy eksport w `js/firebase.js` mógłby trafić na starą kopię z cache Pages.
- Przyciski dodawania są zablokowane od kliknięcia do końca zapisu (też „Dodaj serię”).

Sprawdzone w Firefoksie headless na atrapie (`tmp/atrapa/`, poza repo). Przeciąganie tylko zdarzeniami syntetycznymi, bo headless
nie wysyła `drop` po ruchu myszy (tak samo w starej wersji). Z prawdziwym Firebase sprawdzone tylko odczyty, bez logowania.
**Przeciągania nie testować na produkcji:** każde upuszczenie zapisuje wszystkie serie (B3).

## Etap 2: model danych v2 (15.12.2026)

Specyfikacja, decyzje D1–D6 i lista połówek: `docs/ETAP-2.md`. Schemat: ARCHITECTURE.md, „Model danych”.

**Wynik fazy B (16.12.2026):** zmigrowano 711 z 711 dokumentów (103 serie, 608 tomów), ponowny dry-run: 0 zmian, 711 pominiętych, 0 problemów.
- Suma grubości 8274 mm bez zmian, suma numerów 4811 → 4685 (tylko Oregairu 65 → 6.5 i 75 → 7.5). Przeczytane, okładki i `note` bez zmian.
- **Kopia sprzed migracji: `backups/backup-2026-12-16-1933.json`. Nie usuwać, to kopia do wycofania.**
- Pierwsza kopia v2: `backups/backup-2026-12-16-1939.json`, zgodna z bazą (0 różnic).

**Faza B, wykonane kroki:**
1. Zamknąć wszystkie stare karty panelu (stary kod obciąłby 6.5 do 6).
2. `npm run backup` i zapisać nazwę pliku. To kopia do wycofania.
3. `node scripts/migrate-v2.mjs`: 711 zmian (mniej, jeśli coś edytowano po fazie A), 0 problemów. Zmian numeru 2, chyba że te tomy już zapisano w panelu.
4. `node scripts/migrate-v2.mjs --apply`, potem ponowny dry-run (0 zmian) i `npm run backup`.

**Przerwanie:** do v1.13 strona działała, bo czytała oba formaty; od v1.14 pomija niezmigrowane. Nowy `npm run backup` i znowu `--apply`; skrypt weźmie tylko resztę.

**Wycofanie** (`KOPIA` = `backups/backup-2026-12-16-1933.json`). Cofa też późniejsze edycje tych dokumentów, więc najpierw przejrzeć plan:
1. `npm run backup`
2. `node scripts/restore-diff.mjs --backup KOPIA --save-plan tmp/rollback.json --approve-updates`
3. `node scripts/restore-diff.mjs --backup KOPIA --plan tmp/rollback.json`, a po sprawdzeniu to samo z `--apply`.

**Od v1.14 strony nie czytają v1**, więc po wycofaniu pomijają te dokumenty do ponownej migracji. **Nie wracać do v1.7, dopóki w bazie są dokumenty v2.**

Decyzje techniczne:
- Pola liczbowe w panelu są tekstowe (`inputmode`). Pole `type="number"` potrafi oddać pusty tekst zamiast „12,5” i wartość po cichu by zniknęła.

Sprawdzone: testy, próba migracji na kopii i dry-run na żywej bazie, panel i regały w Firefoksie na atrapie, `index.html` i `stats.html`
na prawdziwej bazie (tylko odczyt). Zapis ze skryptu potwierdziła migracja 16.12.2026.
Zapis v2 z panelu potwierdził właściciel na serii TEST (cała lista z `docs/ETAP-2.md`): grubość 12.5 po ponownym otwarciu,
tomy 6.5 i 7.5, wykryte powtórzenie, odrzucony błędny ISBN. Seria TEST usunięta.
**Jeszcze niepotwierdzone:** wygląd stron po migracji (lista „Po migracji” w `docs/ETAP-2.md`).

**Do zmierzenia przez właściciela (D5):** Wotakoi 1, Elden Ring 1, Ostatni Elf 1–2, Bocchi the Rock 1–2, Higehiro 1, 2 i 5, Oregairu 2.

## Etap 2, faza C: koniec obsługi v1 na stronach (18.12.2026, v1.14)

Zrobiona przed 23.12 decyzją właściciela. Lista usuniętych rzeczy: `docs/ETAP-2.md`, „Wynik fazy C”. Dane, Worker i zależności bez zmian.

- **`migrate-v2.mjs` został** (wcześniejszy plan zakładał usunięcie), a mapowanie i lista połówek przeszły do `scripts/lib/migration.mjs`.
- **Pomijać można tylko przy rysowaniu.** Dodawanie tomów do serii z dokumentem w innym formacie jest odmawiane, bo pominięty tom dałby duplikat.
- **`fetchSeries` oddaje wszystkie serie**, a dzieli je `scan.html`, żeby zmiana nie wymagała nowego eksportu w starym pliku (cache Pages).
- **Sumy „tomów” liczą też tomy v2 pominiętej serii**, tak samo jak dotąd tomy bez serii. Nie ma ich na regale.
- **Sprawdzone:** testy Node; w Firefoksie na atrapie `c1.mjs` (dane v2 i mieszane, 4 strony) i `s1`–`s7.mjs`; próba migracji na kopii z 16.12 (711 zmian, 0 problemów); na prawdziwej bazie tylko odczyt bez logowania (`realc.mjs`): 103 serie, 616 tomów, nic nie pominięto.
- **Niesprawdzone:** zapis z panelu i skanera na prawdziwej bazie w v1.14.
- Stary scenariusz `t6.mjs` w `tmp/atrapa/` (faza A) opiera się na danych v1 i już nie pasuje.

## Etap 3: BN w Workerze i wiele ISBN-ów (16.12.2026)

Plan zatwierdzony przez właściciela. API i tabela wyników: `worker/README.md`. Format danych w Firestore się nie zmienił.

- **Reguła wyboru:** ISBN tomu to taki, którego rekordy w BN wskazują jeden numer tomu i który nie jest opisany jako „seria” lub „całość”.
  Wygrywa, gdy jest dokładnie jeden. Dwa ISBN-y różnych tomów dają `null`, także przy wskazówce z kodu kreskowego.
- **Wybór w Workerze** (widzi pełne rekordy, czysta funkcja z testami), **zatwierdzenie w panelu**.
- **`/scan` zmienił odpowiedź:** zamiast `isbn` są `isbns`, `isbnsRead` i `barcodeIsbn`. Tylko prefiks 978/979, zawsze 13 cyfr.
- **Dwa zapytania na numer** (ISBN-13 i ISBN-10), bo BN ich nie przelicza, a starsza manga ma tylko stary numer.
- **Bez cache odpowiedzi BN.** Dokumentacja Cloudflare (16.12.2026) potwierdza działanie Cache API na własnych domenach, o `*.workers.dev`
  wprost nie mówi, a ograniczenia dla darmowego planu nie podaje. Workers Cache nie obsługuje POST. BN odpowiada w ułamku sekundy, więc zysk byłby mały.
- **Schemat dla Mistrala** używa listy tekstów, a nie obiektów, bo tylko taki przykład pokazuje jego dokumentacja.
- **Bez nowych zależności.** Testy korzystają z przyciętych prawdziwych rekordów BN (CC0) w `worker/test/fixtures/bn.json`.

Sprawdzone: testy z atrapą BN i Mistrala, prawdziwa BN, `wrangler dev` (401, 403, preflight). Poprawną odpowiedź `/lookup` w `wrangler dev`
sprawdzono z podstawionym logowaniem, bez prawdziwego tokena. Nowy prompt z prawdziwym Mistralem potwierdziły testy na telefonie 17.12.2026 („Etap 4”).

Ograniczenia:
- Numer z pola 490 może dotyczyć serii wydawniczej, a nie mangi. Używany jest tylko, gdy 245 nie ma numeru.
- Wydania zbiorcze (`T. 1-2`) wychodzą jako `unnumbered`, a nietypowy zapis stron (część „Berserka”) daje `null`.
- Wydawca jest w zapisie BN („Waneko”, „Wydawnictwo Waneko”), bez ujednolicania z bazą.

## Etap 4: skaner tomów (17.12.2026)

Plan, decyzje i lista testów na telefonie: `docs/ETAP-4.md`. Budowa: ARCHITECTURE, „Skaner”. Wdrożony i wypchnięty przez właściciela 17.12.2026.
Nowe, opcjonalne pole serii `seriesIsbns`. `schemaVersion` zostaje 2, bez migracji, starsza strona to pole ignoruje.

**Wyniki testów właściciela (17.12.2026, telefon, Chrome na Androidzie):** wszystko zgodnie z planem, tabela w `docs/ETAP-4.md`, „Wyniki testów”.
- **Tryb próbny:** BN z ISBN-em serii i bez niego, przód okładki, Open Library, zdjęcie za daleko, tryb samolotowy.
- **Prawdziwe zapisy:** „Chainsaw Man” 22 i „Zew Nocy” 19, oba stoją poprawnie na regale.
  Kopie sprzed i po (`backup-2026-12-17-0915.json`, `-0927.json`) różnią się tylko tymi dwoma tomami i uzupełnieniem ich serii:
  `seriesIsbns` w „Chainsaw Man”, wysokość 190 mm z BN w „Zew Nocy”.
- **„Chainsaw Man” 23 dodany skanerem**, seria rozpoznana automatycznie po ISBN-ie zapamiętanym przy tomie 22.
- **Zdjęcia poziome działają:** część skanów z 17.12.2026 była pozioma.
- **Zdjęcie aparatem czyta trudne kody znacznie lepiej niż podgląd na żywo.** Ze zdjęć robionych za daleko nie da się odczytać cyfr.
- **„Chainsaw Man” 22 jest w bazie bez ISBN-u, stron i wysokości:** z tyłu czytelny był tylko ISBN serii. Do uzupełnienia w etapie 4b.

**Zrobione inaczej lub ponad plan:**
- Ekrany są w osobnym `js/scanview.js`, a odczyt listy serii w `js/scansave.js` (nie w `js/serverdata.js`, z powodu cache Pages).
- „Anuluj” przy rozpoznawaniu wraca do zdjęcia, a „Anuluj” w formularzu zaczyna nowy tom bez pytania.
- „Wyloguj” ukrywa ekran, ale go nie kasuje: po zalogowaniu wraca to samo zdjęcie lub formularz.
- Gdy zapis trwa ponad 30 s, strona mówi, że nie zna wyniku. Ponowienie jest bezpieczne (to samo ID).
- Błąd sprawdzania niejasnego ISBN-u serii (`unclearIsbns`) jest pomijany po cichu, bo chodzi tylko o wygodę.

**Sprawdzone przed wdrożeniem:** testy Node; w Firefoksie headless na atrapie wszystkie ścieżki z planu, błędy, kamera (sztuczna), obrót EXIF, rozmiar zdjęcia, zapis, ponowienia,
tryb próbny, XSS. Z prawdziwym Firebase tylko odczyty (lista serii, `previewScan`), z prawdziwym Open Library jedno zapytanie.
**Bez odnotowanego wyniku:** zapis nowej serii ze skanera na prawdziwej bazie (sprawdzony tylko na atrapie).

**Ograniczenia:** (powtórzony ISBN w innej serii i podobną nazwę nowej serii wykrywa etap 4b)
Gdy zapis nowej serii dojdzie bez odpowiedzi, a przed ponowieniem wybierzesz inną serię, w bazie zostanie pusta nowa seria (usuń ją w panelu).

**Narzędzia (lokalne, poza repo):** `node tmp/atrapa/s1.mjs` (rozpoznawanie), `s2.mjs` (zapis), `shots.mjs` (podglądy do `tmp/skaner/`). Atrapa udaje Workera, Open Library i transakcje.
Jeśli Firefox nie wystartuje („no bidi”), użyć innego portu (`BIDI_PORT`) i nie zamykać cudzych procesów `firefox.exe`: właściciel ma otwartą własną przeglądarkę.

## Etap 4b: uzupełnianie tomów z bazy (17.12.2026)

Plan, ekrany, zasady i **lista testów na telefonie**: `docs/ETAP-4B.md`. Budowa: ARCHITECTURE, „Skaner”. Format danych bez zmian, starsza wersja strony czyta wszystko.

- **Zasada:** skaner wypełnia tylko puste pola. Żadna istniejąca wartość się nie zmienia, bez względu na źródło. Pilnuje tego transakcja, która czyta dokumenty na nowo.
- **`shared` w `/lookup`:** BN wpisuje czasem ISBN jednego tomu przy kilku (Chainsaw Man, Re: Zero, Jujutsu Kaisen). Wcześniej taki numer uchodził za ISBN serii i skaner mógł go przy niej zapamiętać.
- **`/series` w porcjach po 40 rekordów** (decyzja właściciela): odczyt 81 rekordów zajmował ok. 8 ms, a darmowy plan daje 10 ms procesora na zapytanie.
  Listę tomów składa `js/serieslist.js`. Brak jednej porcji to błąd całości, bo mogłaby ukryć, że ISBN jest wspólny.
- **Cała seria naraz** (decyzja właściciela): po zapisie tomu skaner proponuje pozostałe tomy tej serii, raz na sesję. Pyta tylko o ISBN serii zapisany lub zatwierdzony przy tej serii.
- **Kod kreskowy z podglądu** przez `BarcodeDetector` (decyzja właściciela), bez Mistrala. Liczą się dwa zgodne odczyty, a kod poprzedniego tomu jest pomijany, dopóki nie zniknie z obrazu.
- **Numer tomu ważniejszy od zgadywanego:** gdy ISBN jest już w bazie, a numer pochodzi ze zdjęcia albo z tytułu w Open Library, wygrywa numer z bazy. Pewny numer (BN, wpisany) przy niezgodności daje ekran „Coś się nie zgadza”.
- **Skaner nie doda drugiego egzemplarza** tego samego tomu. W panelu nadal można.
- **Lista serii jest pamiętana do 10 minut** w sesji. Zapis i tak czyta serię na nowo.

**Sprawdzone:** testy Node; w Firefoksie headless na atrapie (`s1`–`s4.mjs`) wszystkie ścieżki, zerwany zapis, zmiana w panelu w trakcie, 10 tomów z rzędu ze sztucznym czytnikiem, tryb próbny, XSS.
`/series` w `wrangler dev` z podstawionym logowaniem na żywej BN. Na prawdziwej bazie **tylko odczyt**: plan dla Chainsaw Man 22 (ISBN `9788383894959`, 192 strony, seria 200 mm)
i 21 pozostałych tomów (18 z ISBN-em).
**Testy na telefonie (17.12.2026, zgłoszone przez właściciela):** działa uzupełnianie tomu, lista serii (Chainsaw Man: 21 tomów, `shared` dla 3, 5 i 11), Jujutsu Kaisen bez błędu limitu procesora,
„ma już wszystko”, Studio JG bez ponownego pytania o serię i Oregairu 14.5 z Open Library. Tabela w `docs/ETAP-4B.md`.
**Prawdziwy zapis:** cała seria Chainsaw Man (przypadkiem poza trybem próbnym). Różnice względem `backup-2026-12-17-0957.json`: 23 dokumenty, czyli seria (`heightMm` 200 z BN) i tomy 1–22
(`isbn`, `pages`, `sources.pages: "bn"`; bez ISBN-u dla 3, 5 i 11). `spineMm` i inne serie bez zmian, zgodnie z oczekiwaniami.

**Odczyt kodów:** w pierwszych testach automat nie złapał z podglądu ani jednego kodu, wszystkie skany poszły przez „Zrób zdjęcie”.
**Przyczyna:** czytnik w Chrome nie znajduje kodu w dużym obrazie, a w wycinku prawie zawsze. Wyniki diagnostyki w `docs/ETAP-4B.md`.

- **Runda 1 (v1.10.1, zrobiona):** skaner mówi, gdy przeglądarka nie ma czytnika albo czytanie zgłasza błędy; po błędach próbuje dalej (wcześniej kończył po cichu).
  W trybie próbnym pod podglądem jest panel `js/previewdiag.js`: próby w całej klatce i w wycinku wokół ramki, wycinek piksel w piksel, kamera, ostrość, zoom, ostatni błąd i ten sam czytnik na zdjęciu z aparatu.
- **Runda 2 (v1.11, potwierdzona na telefonie 18.12.2026, wyniki w `docs/ETAP-4B.md`):** podgląd czyta tylko wycinek wokół ramki (`js/codearea.js`). Cała klatka jest już tylko w panelu, co 5. próba, dla porównania.
  Zdjęcie tyłu z „Zrób zdjęcie” i z „Pstryk” telefon najpierw przeszukuje wycinkami; znaleziony kod idzie prosto do `/lookup`, bez Mistrala.
- **Decyzje techniczne:** sama zmniejszona kopia zdjęcia odrzucona, bo kod nadal zajmowałby w niej małą część obrazu. Kod ze zdjęcia liczy się po dwóch zgodnych odczytach. Po 3 s zdjęcie idzie do Mistrala.
  Gdy katalogi nie wskażą tomu po kodzie (pod kodem jest ISBN serii albo tom jest nowością), zdjęcie czyta jednak Mistral, bo numery wydrukowane obok mogą pomóc.
- **Sprawdzone** na sztucznym czytniku i kamerze w Firefoksie (`tmp/atrapa/s5.mjs`), testami Node i na telefonie właściciela (tryb próbny): 7 tomów z podglądu, 2 ze zdjęcia.

**Ulepszenia po testach v1.11 (v1.12, 18.12.2026)**, opis i lista testów w `docs/ETAP-4B.md`. Format danych bez zmian. Decyzje techniczne:
- **Próg niezgodności:** 0.55 jak w podpowiedziach, ale 0.7 dla nazw krótszych niż 10 znaków, bo „Seraph” (skrót w bazie) i „Erased” mają 0.6. Sprawdzone na 103 nazwach z kopii:
  żadna własna nazwa nie daje fałszywego pytania. Bez pytania przechodzą tylko bliskie nazwy, np. dwie Toradory, dwa Tokyo Ghoule i para „Piekielny Raj” / „Gokurakugai”.
- **Niezgodność liczy się za każdym razem z tytułu i serii**, nie jest zapamiętaną flagą, więc ISBN serii jest odznaczony także przy kolejnych tomach i przy serii rozpoznanej po ISBN-ie tomu.
- **Prefiksy wydawców** w `js/publishers.js` są policzone ze wszystkich rekordów BN tych wydawców. Numery z mniej niż 9 rekordów pominięte (głównie błędy w katalogu). Tenko nie ma tam rekordów.
  Nowy prefiks działa sam, gdy seria z nim ma zapisany `seriesIsbns`; inaczej trzeba go dopisać.
- **Numer wpisany ręcznie** omija Mistrala po kodzie z podglądu i po wpisanym ISBN-ie. Po zdjęciu tyłu Mistral nadal czyta numery obok kodu (`needsPrintedNumbers`), bo ISBN serii z okładki wskazuje serię bez pytania.
- Pole `author` zwraca Worker, strona go nie używa, więc kolejność deployu i pushu jest dowolna.
- Sprawdzone: testy Node (strona i Worker), `typecheck`, wszystkie scenariusze w Firefoksie na atrapie (`s1`–`s6.mjs`, można równolegle z różnymi `PORT` i `BIDI_PORT`).
- **Test na telefonie (18.12.2026, tryb próbny):** ostrzeżenie ERASED → „Seraph of the End” działa, ISBN serii odznaczony. Nowość Zew Nocy 20 przeszła z kodem z podglądu i numerem wpisanym ręcznie,
  ale serii trzeba było szukać: prefiks `8434` wskazał Studio JG, a „Zew Nocy” jest ostatni z 36 serii tej grupy.
- **Mistral zawodzi przy stylizowanych przodach** (Chainsaw Man, polski Zew Nocy 20) także z nowym promptem. Głównym sposobem dla nowości zostaje numer tomu wpisany ręcznie.

**Nie zgłoszono wyniku:** ostrzeżenie przy nowej serii „Tokyo Ghul”, tryb samolotowy, odległość przy ramce.

**Ograniczenia:** BN nie ma tomu 23 Chainsaw Mana. Seria z dwoma ISBN-ami serii pyta BN tylko o jeden. Wysokość serii pochodzi z pierwszego uzupełnionego tomu.

**Narzędzia (lokalne):** `s3.mjs` (uzupełnianie), `s4.mjs` (kody kreskowe), `shots4b.mjs` (podglądy), `real4.mjs` z `REAL=1` (odczyt prawdziwej bazy, potrzebuje `tmp/csm-list.json`).

## Etap 4c: kolejność serii przy nowościach (18.12.2026)

Opis, decyzje właściciela, liczby i lista testów: `docs/ETAP-4C.md`. Format danych, zapis, Worker i zależności bez zmian.

- **`js/seriesrank.js`** (czysty): kolejność grup. **`js/volumeindex.js`**: numery i ISBN-y wszystkich tomów, czytane raz na sesję, tylko jako podpowiedź.
- **Prefiks nie wystarczył:** wśród serii z `8434` Zew Nocy ma najstarszy ISBN. Na górę wynosi go numer tomu.
- **Decyzje techniczne:** nowy krok `rank` czyta tomy przed listą serii, także po „Zmień” w formularzu. Stare `seriesGroups` usunięte w fazie C.
- **Niezrobione:** `publisherByIsbn` nadal nie uczy się wydawcy z ISBN-ów tomów. Nowy prefiks spoza tabeli i tak działa w grupie „Ten sam prefiks ISBN”.
- **Sprawdzone:** testy Node; w Firefoksie na atrapie `s1`–`s7.mjs` (`s7`: 37 serii, zapis i następny tom, błąd i zawieszenie odczytu) i na telefonie właściciela w trybie próbnym: Zew Nocy 20 pierwszy na liście,
  kolejność grup przy „Pałąc z tobą na tyłach sklepu”, uzupełnianie tomów bez zmian.
- **Do ponownego skanu później:** Zew Nocy 20 i Chainsaw Man 23 są bez stron, bo BN ich jeszcze nie zna (18.12.2026). Gdy BN je doda, skan uzupełni puste pola.

## Etap 5: obrazy (od 19.12.2026)

Plan, decyzje, kroki ręczne i listy testów: `docs/ETAP-5.md`. Obrazy są w osobnym repo `biblioteczka-obrazy/obrazy` (inna organizacja, więc inny origin niż strona).

**Rutyna kopii przed każdą sesją zdjęć** (warto też po niej, gdy kolejka w skanerze jest pusta):
1. `npm run backup` w repo strony: adresy obrazów i pomiary.
2. `git pull --ff-only` w lokalnym klonie repo obrazów (poza folderem strony): same pliki.

Kopia Firestore nie zawiera obrazów, a klon nie wie, do których tomów należą, więc potrzebne są obie.

### Wymiana tokena GitHuba

Potrzebna, gdy skaner mówi, że GitHub odrzucił token (wygasa najpóźniej po 366 dniach) albo że Worker go nie ma. Zdjęcia czekają w kolejce na telefonie: nie czyść danych przeglądarki.
1. GitHub → Twój profil → Settings → Developer settings → Personal access tokens → **Fine-grained tokens**. Stary token usuń (przy wygasłym wystarczy **Regenerate token**, wtedy od razu krok 3).
2. Generate new token: Resource owner **`biblioteczka-obrazy`**, Only select repositories → `obrazy`, Permissions → **Contents: Read and write**, nic więcej.
3. W terminalu, w `worker/`: `npx wrangler secret put GITHUB_TOKEN`. Token wklej dopiero na pytanie programu, nigdy w poleceniu, czacie ani pliku. Osobny deploy nie jest potrzebny.
4. W skanerze stuknij „Ponów”. Zapisz w kalendarzu datę wygaśnięcia nowego tokena.

### Etap 5a: zdjęcie jednego grzbietu (v1.15, 19.12.2026)

**Status: zamknięty 19.12.2026.** Wdrożony, testy w trybie próbnym i prawdziwy zapis przeszły.
Budowa: ARCHITECTURE, „Obrazy”. Dane nadal v2: nowe opcjonalne pola tomu `spineUrl` i `spineRatio`, bez migracji. Nowych zależności nie ma.

**Kolejność:** najpierw deploy Workera, potem push. Przy odwrotnej skaner działa, tylko zdjęcia czekają w kolejce z komunikatem o brakującym deployu.

Decyzje techniczne:
- **Wejście po zapisie tomu** to link w komunikacie nad następnym zdjęciem, a nie osobny ekran, żeby skanowanie tom po tomie nie wymagało dodatkowego stuknięcia.
- **Po powrocie do panelu wysyłka nie działa**, bo robi ją tylko otwarty skaner. Mówi o tym ekran „Zdjęcie w kolejce”. Zdjęcie poczeka do następnego otwarcia.
- **Stan `rejected`** (ponad plan): jeden plik odrzucony przez Workera blokowałby całą kolejkę.
- **Licznik „Zdjęcia: N” w nagłówku** (ponad zatwierdzone podglądy), bo przy podglądzie na żywo panel się nie mieści, a plan wymaga, żeby był zawsze widoczny.
- **Publikacja** jest sprawdzana co 20 s od najstarszego zdjęcia. Każda publikacja zawiera wszystkie obrazy, więc gdy brakuje najstarszego, o resztę nie ma co pytać.
- **„Usuń zdjęcie”** przy niewysłanym zdjęciu usuwa je tylko z kolejki, a obraz z bazy zostaje.

**Sprawdzone:** testy Node strony i Workera; w Firefoksie na atrapie `s8.mjs` (prawdziwy kod Workera, udawany GitHub): wysyłka, podmiana, usunięcie, zerwana odpowiedź, odrzucony token, zamknięta strona, konflikty, tryb próbny, złe adresy, XSS, wejścia ze skanera, panelu i popupu; regresja `s1`–`s7.mjs`.

**Wyniki prawdziwego zapisu (19.12.2026, zgłoszone przez właściciela):**
- Jeden grzbiet przeszedł całą drogę: kolejka, wysłanie, publikacja. Autor commita to „Skaner”, Actions zielone, z publikacją.
- **Podmiana** dodała drugi plik obok pierwszego. **Usunięcie** zostawiło oba pliki w repo i wyczyściło pola tomu, zgodnie z planem.
- **Zabezpieczenia:** `test.html` i `spines/test.html` dają na Pages 404, a próba zmiany workflow tokenem Workera została odrzucona (HTTP 403).
- **Baza:** `restore-diff` po testach pokazał tylko zmiany z „Uzupełnij” przy Maid Skaterze.
- **Poprawione ręcznie:** Kara no Kyoukai (Puste Granice) 3 ma `spineMm` 21. Pierwsze wysokości `manual` w bazie są przy **tomach**, nie przy seriach (sprawdzone w kopii z 19.12.2026, 20:07): Maid Skater 1 ma 180 mm (linijka z testów: 181), Puste Granice 3 ma 180 mm. Obie serie mają nadal 190 mm z BN.

**Pomiary z testów 5a (19.12.2026)**, ważne dla 5d (tabela i wnioski: `docs/ETAP-5.md`, 5d, „Bramka”):
- Maid Skater 1: linijka 181 × 11 mm, `spineRatio` ze zdjęć 15,81 i 15,75 (prawdziwa proporcja 16,45).
- Puste Granice (Kara no Kyoukai) 3: linijka 180 × ok. 21 mm, `spineRatio` 8,40, 8,03 i 8,12 (prawdziwa ok. 8,57). W bazie było 20 mm, poprawione ręcznie na 21.
- Zdjęcia systematycznie dają grzbiet za szeroki o ok. 0,4–1 mm (w jednym zdjęciu 1,4 mm), czyli wysokość zaniżoną o 2–6%. Prawdopodobnie rogi lądują minimalnie na zewnątrz krawędzi. Bramka 5d musi to zmierzyć; do rozważenia poprawka systematyczna albo instrukcja „na krawędzi, raczej do środka”. **26.12.2026:** część tej różnicy to może nie błąd zdjęcia, tylko linijka mierząca samą płaską część grzbietu (patrz „Etap 5c”).
- Grubości w bazie są w pełnych milimetrach i bywają błędne o 1 mm. Kontrola z progiem 1,5 mm słusznie oznaczyłaby Kara no Kyoukai 3 (próg przekraczają dwa z trzech zdjęć).

**Narzędzia (lokalne):** `node tmp/atrapa/s8.mjs`, `shots5a.mjs` (podglądy do `tmp/obrazy/`).

### Etap 5b: regał w prawdziwych proporcjach (v1.16, 19.12.2026)

**Status: zamknięty 19.12.2026.** v1.16 wdrożona i przetestowana. Workera nie trzeba było wdrażać. Format danych bez zmian, strona niczego nowego nie zapisuje.

**Wyniki testów (19.12.2026, zgłoszone przez właściciela):**
- **Telefon:** przewijanie w bok, filtry, wyszukiwarka i popup ze strzałkami działają.
- **Komputer:** oznaczenie nieznanej wysokości widać tylko po zalogowaniu.
- **Przeciąganie na produkcji:** seria przeciągnięta tam i z powrotem, `restore-diff` bez różnic w `order` i `bookcase`.
- **Pierwszy prawdziwy grzbiet** (Puste Granice 3) jest widoczny na regale.

Decyzje właściciela (19.12.2026):
- **Oznaczenie nieznanej wysokości:** złota przerywana krawędź 2 px, tylko po zalogowaniu. Wariant biało-czarny 3 px odrzucony. Dotyczy 509 z 616 tomów.
- **„Wysokość nieznana, rysuję 190 mm”** w popupie też tylko po zalogowaniu. Bez logowania linii nie ma wcale (zamiast neutralnego „Wysokość nieznana”), bo odwiedzającemu nic to nie daje. Dopisek „Wysokość ok. 200 mm (BN)” widzą wszyscy.

**Tom wyższy niż półka:** rośnie cała jego półka, a z nią regał. Nic się nie przycina ani nie wystaje. Zwykła półka ma 217 px i mieści tomy do 200 mm; tom 250 mm daje półkę 267 px, a 300 mm 317 px. Pozostałe półki zostają bez zmian, więc półki sąsiednich regałów przestają być na jednej wysokości. Limit to 500 mm, jak w panelu.

- **Diagnostyka podglądu** nie pokazuje się już na ekranach zdjęcia grzbietu i listy konfliktów, a wraca przy skanowaniu kodów.

Decyzje techniczne:
- Wysokość spoza 50–500 mm (limity panelu) jest pomijana, żeby błędny dokument nie rozciągnął półki. Źródła `openlibrary` i `estimate` mają w popupie „ok.”, tak jak `bn`.
- Na ekranie do 860 px regały stoją obok siebie w jednym przewijanym rzędzie, a napis „Regał N” trzyma się lewej krawędzi.
- Półka ma `overflow: clip`. Przy `hidden` wyszukiwarka (`scrollIntoView`) potrafiła przewinąć wnętrze półki i unieść książki o kilka pikseli; to stara usterka, widoczna przy teście wysokich tomów.
- Popup wyższy od ekranu przewija się w środku. Dotąd na małym telefonie był ucięty z obu stron, razem z przyciskiem zamykania.

**Przeciąganie** (`s10.mjs`, przed commitem): 7 rodzajów upuszczenia przy rozmiarze komputera i telefonu, z obrazami i bez. Na komputerze kolejność po każdym kroku jest taka sama jak w v1.15. Zapis zmienia tylko `bookcase` i `order`. Prawdziwa mysz w przeglądarce testowej zaczyna przeciąganie serii, a nie obrazu; samo upuszczenie jest na zdarzeniach syntetycznych, bo headless nie wysyła `drop`. **Na produkcji nadal nie testować** (B3).

Sprawdzone w Firefoksie na atrapie z katalogiem z kopii i zmyślonymi obrazami: ten sam układ tomów na półkach co w v1.15, filtry, wyszukiwarka, popup, strzałki, złe i brakujące adresy obrazów.
Na telefonie (390 px) ucięte było 185 px lewego brzegu regału w v1.15; w v1.16 widać go od krawędzi.

**Wydajność z 616 obrazami** (Firefox bez okna, komputer, serwer lokalny): rysowanie regałów 33 zamiast 18 ms, przy rozmiarze telefonu 25 zamiast 16 ms; przewijanie przy rozmiarze telefonu bez różnicy.
Pierwsze wejście pobiera 325 obrazów przy rozmiarze telefonu i 482 na komputerze, bo `loading="lazy"` bierze też to, co jest blisko ekranu. Prawdziwy telefon i sieć niesprawdzone.

**Narzędzia (lokalne):** z `PICS=1 OLD=tmp/obrazy/index-v115.html` (v1.15 pod `?old=1`): `shots5b.mjs` (podglądy i sprawdzenia), `tall5b.mjs` (wysokie tomy), `s10.mjs` (przeciąganie), `perf5b.mjs` (uruchamiać bez niczego w tle), `cold5b.mjs`. Diagnostyka: `s9.mjs`.

### Etap 5c: zdjęcie rzędu tomów (v1.17, 19.12.2026)

**Status (26.12.2026):** wypchnięty, testy właściciela w toku (lista w `docs/ETAP-5.md`, „Testy 5c”). Workera nie trzeba było wdrażać. Nowych zależności nie ma.

**Wyniki testów, dane do bramki 5d** (zgłoszone przez właściciela):
- **Pierwszy rząd w trybie próbnym:** Oregairu 7–14, leży płasko, 10 tomów (z 7.5 i 10.5), linie ręcznie. Przy starych grubościach z bazy wysokości liczone `spineMm` × `spineRatio` wychodziły 157–200 mm przy identycznych tomach.
- **Wymiary tego rzędu:**

  | Co | Wynik |
  |---|---|
  | wysokość serii, linijka | 209 mm |
  | szerokość dociśniętego rzędu, miarka | **185 mm** |
  | szerokość ze zdjęcia przy 209 mm | 186 mm (ok. +1 mm); w późniejszym podsumowaniu 187 mm |
  | suma starych grubości z bazy | 157 mm (błąd 28 mm) |
  | suma po poprawieniu linijką | 165 mm |

- Grubości tomów 1–14 właściciel poprawił linijką.
- **Powtórzony rząd po poprawkach** (te same 10 tomów, linie ręcznie, 209 mm): zdjęcie 187,3 mm, miarka 185 mm, linijka po grzbiecie 165 mm. Średnia różnica zdjęcie − linijka: środkowe 2,44 mm (8 tomów), skrajne 1,39 mm (2), od 1,21 do 3,54 mm. Wysokość ze środkowych tomów i grubości z linijki: 180,6 zamiast 209 mm. Wszystkie tomy: `docs/ETAP-5.md`, 5d, „Bramka”.
- **Linijka po grzbiecie zaniża grubość.** Mierzy tylko płaską część, a tom na półce zajmuje więcej, bo okładki zaokrąglają się do tyłu. Tu brakuje 185 − 165 = 20 mm na 10 tomach, czyli ok. 2 mm na tom light novel. Dotyczy tomów 1–14 i prawdopodobnie większości bazy. Dla mangi jeszcze niezmierzone.
- **Zdjęcie rzędu mierzy miejsce na półce**, czyli to, czego potrzebują regał i planer. **Decyzja właściciela (26.12.2026):** wysokość tylko z linijki, a rząd daje grubości (`spineMmBasis: 'shelf'`). Plan 5d jest według tego przepisany.

**Dane (nadal v2, bez migracji):** nowe opcjonalne pole tomu `spineRatioFrom`: `single` (zdjęcie jednego grzbietu) albo `row` (wycięty z rzędu). **Brak pola przy `spineRatio` znaczy `single`**, więc tomów z 5a nie trzeba zmieniać w bazie. Pole powstaje i znika razem ze `spineRatio`.
Leży obok, a nie w `sources`, bo zapis z panelu podmienia całą mapę `sources` i stara karta mogłaby je skasować.

Decyzje właściciela (19.12.2026): przycisk „Pasuje”, stała lupa z górą i dołem, serie w kolejności z regałów, wariant „Prosto z regału”. `spineRatio` nadal tylko z linii przesuniętych ręcznie; czy „Pasuje” też może go dawać, rozstrzygnie pomiar.

- `js/row.js` (czyste), `js/rowview.js` (ekrany), `js/rowflow.js` (przebieg), `js/rowdata.js` (odczyt wszystkich tomów do listy serii).
- Kolejka: `rowId` łączy tomy z jednego zdjęcia, a `nextBatch` nigdy nie dzieli rzędu, więc rząd to jeden commit. `ratio: null` znaczy „bez pomiaru”.
- **Prosto z regału:** osobna instrukcja. Skaner pyta, czy boki rzędu są stykiem z sąsiednim tomem tej serii (domyślnie tak), i ostrzega o tomach stojących pomiędzy wybranymi. Lewy bok jest dodany ponad polecenie, bo przy tomach 13–24 stykiem jest też lewa krawędź.
- Wariant jest tylko w raporcie, nie w bazie.

Decyzje techniczne:
- **Linia ma jedno położenie na całej wysokości** (wzdłuż prawdziwego rzędu, z perspektywą). Krzywo stojącego tomu nie da się ująć, stąd instrukcja o dociśnięciu.
- **Jedna linia naraz.** Przy 12 tomach linie dzieli na telefonie ok. 24 px, za mało na osobne uchwyty. Palec w pobliżu bieżącej linii przesuwa ją, stuknięcie dalej wybiera najbliższą.
- **Zatwierdza przycisk „Pasuje”**, a nie stuknięcie w linię, bo przy 24 px łatwo trafić w sąsiednią. Ruch krótszy niż 4 px się nie liczy.
- **Lupa jest widoczna cały czas** i pokazuje oba końce linii, bo „Pasuje” ocenia się bez przeciągania.
- **Moduły rzędu ładują się dopiero po stuknięciu w link** (`import()`), żeby stary plik z cache Pages nie zatrzymał całego skanera.
- **Serie w kolejności z regałów**, żeby iść półka po półce.
- **„Inna wysokość” tylko przy dwóch pomiarach linijką** różnych o ponad 2 mm. Wysokość z BN jest zaokrąglona, więc o niczym nie decyduje.

**Raport w trybie próbnym** (`rowReport`): dla każdego tomu `spineRatio`, grubość ze zdjęcia, z bazy i różnica, średnie osobno dla środkowych, skrajnych i skrajnych przy styku, cały rząd, wysokość ze środkowych i wariant zdjęcia. Tomy obok linii z „Pasuje” są osobno.
**„Poprawka po „Pasuje””** mówi, o ile przesunięto linie wcześniej zatwierdzone. Tylko ona mierzy dokładność zatwierdzania: linia z „Pasuje” stoi tam, gdzie wskazała grubość z bazy, więc sama różnica jest mała także przy złej linii. „Kopiuj wyniki” daje tekst do wklejenia. Milimetry wymagają wysokości z linijki przy serii albo przy dowolnym jej tomie.

**Sprawdzone:** testy Node; w Firefoksie na atrapie `s11.mjs` (prawdziwy kod Workera, udawany GitHub): od listy serii do zapisu, odrzucony grzbiet, powrót do linii i rogów, jeden commit, źródło pomiaru w bazie, oba warianty, raport, tryb próbny bez zapisów, brak sieci; regresja `s1`–`s9.mjs`.
**Niesprawdzone:** manga, wariant „Prosto z regału”, dokładność „Pasuje”, prawdziwy zapis rzędu, czas procesora Workera przy 12 plikach.

**Narzędzia (lokalne):** `node tmp/atrapa/s11.mjs` (cała ścieżka), `shots5c.mjs` (podglądy).

### Rogi i linie na komputerze (v1.18, 26.12.2026)

**Status:** gotowe lokalnie, **STOP przed pushem właściciela**. Po pushu 15 minut przerwy, bo `js/imageflow.js` potrzebuje nowych eksportów z `js/imageview.js`. Workera nie trzeba wdrażać. Format danych bez zmian, nowych zależności nie ma.

Decyzje właściciela (26.12.2026): układ zatwierdzony; prawdziwa ogniskowa ze zdjęcia, 26 mm tylko bez niej; zdjęcie użyte mimo ostrzeżenia zapisuje sam obraz; w raporcie „w bazie” z podstawą pomiaru i pole na miarkę.

- **Komputer** (`js/device.js`, `pointer: fine`): jedyny przycisk wczytuje plik. Układ ze zdjęciem i dużą lupą od szerokości okna 60rem; w węższym oknie układ jak na telefonie. **Telefon:** aparat jak dotąd, plik pod linkiem „Wczytaj zdjęcie z pliku”.
- **Plik z dysku lub galerii** przechodzi przez `photoWarnings` (`js/exif.js`). Przy ostrzeżeniu „Wybierz inne” albo „Użyj mimo to”, wtedy `ratio: null` w kolejce. Dotychczasowy `spineRatio` tomu też znika, bo należał do starego obrazu. Zdjęć z aparatu nie sprawdzam.
- **Ogniskowa:** `openFile` w `js/imageflow.js` czyta ją raz i przekazuje do `measure`. Wartości spoza 10–300 mm są pomijane. Dotyczy też zdjęć z aparatu telefonu, więc przy pochyleniu proporcje mogą się minimalnie różnić od v1.17 (ok. 0,1–0,6% między 24 a 28 mm).
- **Raport:** „w bazie” pokazuje każdą zapisaną grubość, także szacunek (wcześniej tylko `manual`). Podstawa z `spineMmBasis`; to pole zapisze dopiero 5d. Wpisana wysokość i miarka zostają w pamięci do zamknięcia strony, osobno dla serii i dla zestawu tomów.
- **Pasek trybu próbnego** wypychał układ poza okno o 33 px. Wysokości liczą się teraz z `--window` w `scan.html`.

**Sprawdzone:** testy Node; w Firefoksie na atrapie `s12.mjs` (cała ścieżka na komputerze i telefonie: oryginał, kopia bez EXIF, jeden grzbiet i rząd, zapis w bazie, tryb próbny bez zapisów, 1440 × 900, 1280 × 720, 1024 × 700, wąskie okno), `shotspc.mjs` (klawisze, mysz, raport, XSS) i regresja `s1`–`s11`, `shots5a`, `shots5c`.
**Niesprawdzone:** prawdziwe zdjęcia z telefonu (EXIF tylko zmyślony, także czy telefon wpisuje ogniskową przy zoomie), zwykłe okno przeglądarki: Tab między uchwytami rogów i przejście z linii do przycisków. Firefox bez okna źle przenosi fokus nawet na pustej stronie.

**Do sprawdzenia ręcznie po pushu:**
1. Oryginał zdjęcia rzędu przeniesiony kablem lub dyskiem na komputer, `scan.html?proba=1`: nie powinno być ostrzeżenia, a raport ma podać ogniskową ze zdjęcia.
2. To samo zdjęcie wysłane komunikatorem: ma być ostrzeżenie, a po „Użyj mimo to” informacja, że proporcji nie zapiszę.
3. Mysz, strzałki, Shift i Tab w zwykłym oknie, na rogach i liniach.
4. Raport: wysokość 209, miarka 185, „Kopiuj wyniki”.
5. Telefon: zdjęcie z aparatu jak dotąd i jedno z galerii.
6. Pomiary do bramki 5d: rząd mangi płasko, z regału i powtórzony, z miarką.

**Narzędzia (lokalne):** `node tmp/atrapa/s12.mjs` (telefon) i z `DESK=1` (komputer; `PART=spine|row|trial` dzieli na części), `shotspc.mjs shots|sizes|keys`. Części można puszczać równolegle z różnymi `PORT` i `BIDI_PORT`. `node tmp/round-spines.mjs <kopia>`: serie z podejrzanie równą grubością. `node tmp/focal-sim.mjs`: wpływ ogniskowej i przycięcia.

## Propozycje

- **Szacowanie grzbietu (po zebraniu stron w etapie 4b):** pary (zmierzona grubość, liczba stron) dają mm na stronę, osobno dla wydawcy.
- **Do obserwacji:** „Anuluj” w formularzu skanera bez pytania. Na razie bez zmian.
- **Etap „Obrazy” (właściciel, 16.12.2026):** okładki i grzbiety razem, ze wspólnym zapisem przez commit wykonywany przez Workera, z podglądem i potwierdzeniem.
  - **Okładki:** angielskie z Open Library po angielskim tytule serii i numerze tomu, zapis do `covers/`.
  - **Grzbiet:** po rozpoznaniu tomu w skanerze opcjonalne zdjęcie, ręczne dopasowanie czterech rogów, wyprostowanie perspektywy (transformacja rzutowa, bez zależności),
    zapis małego obrazu. Regał rysuje obraz, a bez niego dotychczasowy kolor.
  - **Grubość ze zdjęcia:** proporcje wyprostowanego grzbietu i znana wysokość tomu dają grubość (źródło np. `photo`, nowa wartość w `sources`).
    Wysokość z BN jest w pełnych cm, więc jej błąd przejdzie na grubość. Nie może nadpisać `manual`.
  - **Tomy, które już są w bazie (wymaganie właściciela):** zdjęcie grzbietu musi dać się dodać i podmienić bez usuwania i ponownego dodawania danych:
    przez skan istniejącego tomu (opcja „Uzupełnij ten tom”, połączona z etapem 4b) oraz z poziomu panelu lub popupu tomu.
- **Czytanie kodów w Firefoksie:** tam nie ma `BarcodeDetector`; ewentualnie ZXing w przypiętej wersji skopiowanej do repo. W Chrome na Androidzie kod jest od etapu 4b, a od v1.11 czyta z wycinka obrazu.
- **Filtr serii w panelu z wpisywaniem / wyszukiwaniem** zamiast samej listy rozwijanej, bo serii jest ponad 100 (właściciel, 15.12.2026).
- **Wybór regału przy dodawaniu serii.** Dziś nowa seria nie ma `bookcase`, więc zawsze ląduje na końcu regału z najmniejszą liczbą serii,
  a pole „Kolejność” prawie nic nie zmienia (właściciel, 15.12.2026).
- Ostrzeżenie o powtórzonym numerze także w oknie edycji tomu (dziś edycja pozwala po cichu zrobić duplikat).

## Znane problemy (szczegóły w `AUDIT.md`, sekcja 4)

- Rozmyte tło okładki w popupie nigdy się nie pokazuje: `openPopup` ustawia `backgroundImage`, a następna linia (`background = ''`) je kasuje. Zostawione, bo naprawa zmienia wygląd.
- **S3:** reguły nie walidują kształtu dokumentów.
- **S4:** nie wiadomo, czy `apiKey` jest ograniczony do domeny.
- **B1:** tomy, które nie mieszczą się na 6. półce regału, znikają bez komunikatu.
- **B3:** zapis kolejności nadpisuje wszystkie serie i nie wycofuje zmian po błędzie.
- **B4:** okno edycji serii pozwala zapisać pustą nazwę. Reszta naprawiona (etap 1b i 2).
- **B7:** brak obsługi błędów w `admin.html` i `stats.html`.
- **B9:** `covers/berserk_5.WEBP` (wielkie litery, w środku JPEG). Działa, dopóki nikt nie zmieni nazwy pliku.
- **Q1–Q2:** duplikacja CSS (×3). Pakowanie półek jest wymieszane z DOM.
- **P1–P2:** pełne przerysowania, brak cache Firestore.
- **M1–M2:** brak responsywności, drag & drop nie działa na dotyk.
- `SHELF_W = 724` px, a prawdziwa półka ma ok. 750 mm.

## Co dalej (kolejność z AUDIT, sekcja 6)

1. (opcjonalnie) ograniczyć `apiKey` do domeny w Google Cloud Console.
2. Faza C: push właściciela, 15 minut przerwy, odświeżenie stron i krótkie sprawdzenie panelu oraz skanera.
3. Oregairu: tom 10.5 jest w bazie od 17.12.2026 (kopia z 9:15), ale bez okładki (`covers/oregairu_105` czeka). Tomu 14.5 w tej kopii nie ma.
4. Błędy B1, B3, B4 (pusta nazwa serii), B7.
5. Telefon (M1–M2).
6. Funkcje a → b → c → d (ISBN, metadane, szacowanie grzbietu, planer półek).
7. Zbieranie stron skanerem (etap 4b zamknięty), potem szacowanie grzbietu. Etap „Obrazy”: kolejność do ustalenia.

## Commity

| Commit | Data | Opis |
|---|---|---|
| `0f98e69` … `83b5576` | 2–9.06.2026 | 55 commitów „Add files via upload” z interfejsu GitHuba (całe pliki podmieniane) |
| `3d512b2` | 14.12.2026 | Etap 0: skrypt kopii, reguły/indeksy w repo, CLAUDE/ARCHITECTURE/HANDOFF, `.gitignore` |
| `3a206c8` | 14.12.2026 | Worker skanera okładek (`worker/`): `POST /scan`, testy, dokumentacja. Bez deployu |
| `37e8334` | 15.12.2026 | Porządki po wdrożeniu Workera: HANDOFF, `workers_dev` i `preview_urls` w `wrangler.toml` |
| `c8e9f45` | 15.12.2026 | Rozpoznanie źródeł metadanych po ISBN (`docs/ISBN-SOURCES.md`) |
| `48e9348` | 15.12.2026 | HANDOFF: decyzje o źródłach ISBN |
| `7fab97f` | 15.12.2026 | Specyfikacja etapu 1 (`docs/ETAP-1.md`) |
| `2876a4d` | 15.12.2026 | `js/config.js`, `js/common.js`, testy, `npm test` |
| `0c1179e` | 15.12.2026 | `js/firebase.js`, `js/auth.js`, strony i skrypt kopii na wspólnej konfiguracji |
| `84022c1` | 15.12.2026 | XSS: `index.html` |
| `596478e` | 15.12.2026 | XSS: `admin.html`, obsługa kliknięć przez `data-action` |
| `0c82b9f` | 15.12.2026 | XSS: `stats.html`, strażnik na pliki HTML |
| `3eae806` | 15.12.2026 | Dokumenty po etapie 1 |
| `046cda8` | 15.12.2026 | `scripts/cleanup-orphans.mjs` z testami, diagnoza w HANDOFF |
| `741e787` | 15.12.2026 | Kopie z godziną w nazwie, bez nadpisywania; wspólne pomocniki skryptów |
| `a9f2fa8` | 15.12.2026 | `scripts/restore-diff.mjs` z testami, etap 1b w HANDOFF |
| `ce7ecae` | 15.12.2026 | HANDOFF: baza przywrócona do stanu sprzed testu |
| `2cfb095` | 15.12.2026 | 1b: dodawanie zbiorcze (`js/volumes.js`, `js/serverdata.js`) |
| `e965ccd` | 15.12.2026 | 1b: formularze tomów |
| `0615d63` | 15.12.2026 | 1b: blokada usuwania serii z tomami |
| `96dc524` | 15.12.2026 | 1b: przeciąganie (`js/shelves.js`) |
| `e7cb99e` | 15.12.2026 | 1b: puste pole kolejności, v1.7 |
| `5d8402b` | 15.12.2026 | Dokumenty po etapie 1b |
| `950567d` | 15.12.2026 | 2: specyfikacja (`docs/ETAP-2.md`) |
| `bcc19f0` | 15.12.2026 | 2: mapowanie v1→v2 (`js/schema.js`) |
| `af13b69` | 15.12.2026 | 2: połówki, ułamki, `js/inputs.js` |
| `fc8f525` | 15.12.2026 | 2: `restore-diff.mjs` w paczkach, `--approve-updates` |
| `02a7615` | 15.12.2026 | 2: `scripts/migrate-v2.mjs` |
| `b60938b` | 15.12.2026 | 2: `index.html` czyta v1 i v2, v1.8 |
| `abc8928` | 15.12.2026 | 2: `admin.html` na v2, nowe pola w oknach edycji |
| `95784c8` | 15.12.2026 | Dokumenty po fazie A |
| `bb3c4f5` | 16.12.2026 | Dokumenty po fazie B (migracja bazy do v2) |
| `57ec547` | 16.12.2026 | HANDOFF: zapis v2 z panelu potwierdzony na serii TEST |
| `1c41a7c` | 16.12.2026 | 3: `/scan` z listą ISBN-ów i nowym promptem |
| `6cf863b` | 16.12.2026 | 3: odczyt rekordów BN i wybór ISBN-u |
| `fe27724` | 16.12.2026 | 3: endpoint `/lookup` |
| `6c9de94` | 16.12.2026 | Dokumenty po etapie 3 |
| `e8e45fa` | 16.12.2026 | 4: plan (`docs/ETAP-4.md`), etap 4b |
| `c7549e7` | 16.12.2026 | 4: `relatedIsbns` w `/lookup` |
| `0ab6638` | 16.12.2026 | 4: `js/scanflow.js`, `js/openlibrary.js` |
| `7de8e31` | 16.12.2026 | 4: `js/seriesmatch.js`, `js/scandoc.js` |
| `8be2808` | 16.12.2026 | 4: `scan.html`, `js/scanview.js` |
| `9b1d34c` | 16.12.2026 | HANDOFF po krokach 1–5 etapu 4, etap „Obrazy” |
| `69e4084` | 16.12.2026 | HANDOFF: zdjęcia grzbietów także dla tomów z bazy |
| `c17c622` | 17.12.2026 | 4: zdjęcia, kamera, zapytania, błędy (`js/photo.js`, `js/scanapi.js`) |
| `c739325` | 17.12.2026 | 4: zapis transakcją, tryb próbny (`js/scansave.js`) |
| `3302365` | 17.12.2026 | 4: link w panelu, v1.9, dokumenty |
| `6a85733` | 17.12.2026 | Wyniki testów etapu 4 na telefonie, propozycje do etapu 4b |
| `b3fb808` | 17.12.2026 | Sprostowania po testach etapu 4 |
| `d2a0158` | 17.12.2026 | 4b: plan (`docs/ETAP-4B.md`) |
| `6b8349d` | 17.12.2026 | 4b: `shared` w `/lookup` |
| `5be80d2` | 17.12.2026 | 4b: endpoint `/series` |
| `b2e6c30` | 17.12.2026 | 4b: `js/complete.js`, pamięć tytułów |
| `a1b89b7` | 17.12.2026 | 4b: ekrany (`js/completeview.js`) |
| `571bc3f` | 17.12.2026 | 4b: `/series` w porcjach, `js/serieslist.js` |
| `d0425a9` | 17.12.2026 | 4b: podpięcie kroków, zapis (`js/completesave.js`) |
| `4291851` | 17.12.2026 | 4b: kody kreskowe (`js/barcode.js`) |
| `841fe7c` | 17.12.2026 | 4b: v1.10, dokumenty |
| `dfc81f7` | 17.12.2026 | Wyniki testów etapu 4b na telefonie |
| `4cc5f3c` | 17.12.2026 | 4b: komunikaty o braku i awarii czytnika kodów |
| `1493216` | 17.12.2026 | 4b: diagnostyka podglądu w trybie próbnym, v1.10.1 |
| `35c62ca` | 17.12.2026 | 4b: kody czytane z wycinków podglądu i zdjęcia, v1.11 |
| `bfc6dbb` | 17.12.2026 | 4b: „Pstryk” też najpierw szuka kodu |
| `65dec12` | 18.12.2026 | Wyniki testów v1.11 na telefonie |
| `e664232` | 18.12.2026 | 4b: pytanie przy niezgodnej serii |
| `6f506d0` | 18.12.2026 | Worker: pole `author`, tytuł bez autora i reklam |
| `3e12387` | 18.12.2026 | 4b: nowości: numer ręcznie, serie z sesji i wydawcy na górze |
| `a3ac38b` | 18.12.2026 | 4b: v1.12, dokumenty |
| `e16a67d` | 18.12.2026 | Wyniki testów v1.12, etap 4b zamknięty |
| `0c6fa3c` | 18.12.2026 | 4c: `js/seriesrank.js` z testami |
| `bcbe806` | 18.12.2026 | 4c: odczyt tomów raz na sesję, nowa kolejność w skanerze |
| `d031a77` | 18.12.2026 | 4c: v1.13, dokumenty |
| `3cbcae1` | 18.12.2026 | Wyniki testów v1.13, etap 4c zamknięty |
| `7afbfb6` | 18.12.2026 | 2C: strony pomijają dokumenty w innym formacie (`js/docversion.js`) |
| `0aff130` | 18.12.2026 | 2C: mapowanie v1 tylko w skrypcie migracji |
| `d5a8564` | 18.12.2026 | 2C: usunięte pozostałości, v1.14 |
| `9934d8b` | 19.12.2026 | 5a: Worker `POST /images`, workflow repo obrazów |
| `fb1ecf2` | 19.12.2026 | 5a: geometria grzbietu, adresy obrazów, zasady kolejki |
| `44e60f1` | 18.12.2026 | Dokumenty po fazie C |
| `b985972` | 19.12.2026 | Plan etapu 5, rutyna kopii |
| `7f55307` | 19.12.2026 | 5a: ekrany zdjęcia i kolejki, jeszcze niepodpięte |
| `40454c3` | 19.12.2026 | 5a: wysyłka kolejki, zapis adresów, usuwanie zdjęcia |
| `32c5cda` | 19.12.2026 | 5a: podpięcie w skanerze, panelu i popupie, poprawki ekranów |
| `e08abe9` | 19.12.2026 | 5a: v1.15, dokumenty |
| `d4bf950` | 19.12.2026 | Dokumenty: publikacja obrazów dobiega do końca, nowsza paczka zastępuje tylko czekającą |
| `a82e7bf` | 19.12.2026 | Wyniki pomiarów z testów 5a, poprawka na 5b |
| `a3eea30` | 19.12.2026 | Wyniki prawdziwego zapisu, 5a zamknięty |
| `a37e167` | 19.12.2026 | 5b: wysokość tomu na rysunku (`js/shelfheight.js`), niepodpięta |
| `3f67331` | 19.12.2026 | 5b: diagnostyka podglądu schowana na ekranach zdjęcia |
| `8b1c1a5` | 19.12.2026 | Dokumenty: 5b czeka na ocenę podglądów |
| `3d8345f` | 19.12.2026 | 5b: regał podpięty, v1.16, dokumenty |
| `13b4b0c` | 19.12.2026 | Wyniki testów 5b, 5b zamknięty |
| `6313399` | 19.12.2026 | 5c: rząd tomów, linie podziału, raport pomiarów (`js/row.js`), niepodpięte |
| `5abf701` | 19.12.2026 | 5c: ekrany rzędu (`js/rowview.js`), niepodpięte |
| `4a6eb3b` | 19.12.2026 | 5c: źródło pomiaru, wariant z regału, podpięcie, v1.17, dokumenty |
| `9017885` | 26.12.2026 | Pierwszy rząd z testów 5c, propozycje do 5d |
| `6242850` | 26.12.2026 | Rozpoznawanie zdjęcia, które nie jest oryginałem (`js/exif.js`), wpisana wysokość w raporcie, niepodpięte |
| `f5165f0` | 26.12.2026 | Ekrany rogów i linii na komputer, wczytanie z pliku, niepodpięte |
| `83cf4c6` | 26.12.2026 | Dokumenty: ekrany na komputer czekają na ocenę |
| `6b2ce44` | 26.12.2026 | Rogi i linie na komputerze podpięte, prawdziwa ogniskowa, raport „w bazie” i miarka, v1.18 |
| (ten commit) | 26.12.2026 | Dokumenty v1.18, dane powtórzonego rzędu, plan 5d od nowa |
