# HANDOFF: Moja Biblioteczka

Stan na 15.12.2026. Pełny audyt z numerami linii: `AUDIT.md` (lokalny, poza repo, commit bazowy `83b5576`).

## Stan

| Etap | Status |
|---|---|
| Audyt (`AUDIT.md`) | zrobiony, poza repo |
| Etap 0: kopia zapasowa (`scripts/backup.mjs`) | zrobione, kopia z 14.12.2026 zweryfikowana |
| Etap 0: reguły i indeksy w repo | zrobione (tylko odzwierciedlenie konsoli, bez deployu) |
| Etap 0: CLAUDE.md / ARCHITECTURE.md / HANDOFF.md, `.gitignore` | zrobione |
| Worker skanera (`worker/`, `POST /scan`) | **wdrożony** i sprawdzony na żywo 14.12.2026 (deploy robi właściciel), patrz „Worker na produkcji”. Integracja z panelem: osobny etap, do zrobienia |
| Rozpoznanie źródeł metadanych po ISBN (`docs/ISBN-SOURCES.md`) | zrobione, decyzje z 15.12.2026 niżej. Wdrożenie: do zrobienia |
| Etap 1: bezpieczne renderowanie (XSS), wspólny moduł (`docs/ETAP-1.md`) | zrobione lokalnie 15.12.2026, **bez pusha**. Sprawdzenie ręczne wykazało problemy, patrz „Diagnoza po sprawdzeniu ręcznym” |
| Przywrócenie bazy sprzed testu (`scripts/restore-diff.mjs`) | **zrobione 15.12.2026**: 103 serie, 608 tomów, 0 sierot, 0 różnic względem kopii sprzed testu |
| Etap 1b: poprawki po teście (lista niżej) | zatwierdzone 15.12.2026, do zrobienia w osobnej sesji |
| Naprawa pozostałych błędów B1–B7, model danych v2, migracja numeracji | do zrobienia |

## Jak uruchomić

- Strona: dowolny statyczny serwer w katalogu repo albo żywa wersja na GitHub Pages. Nie ma builda. Otwarcie pliku z dysku (`file://`) nie działa.
- Testy: `npm test` (33 testy `node:test`, nie wymagają `npm install`).
- Kopia bazy: `npm install` (raz), potem `npm run backup`. Wynik trafia do `backups/backup-RRRR-MM-DD-GGMM.json` (godzina lokalna, istniejący plik nigdy nie jest nadpisywany). Skrypt kończy się kodem 1, jeśli liczba dokumentów w pliku nie zgadza się z `count()` z serwera.
- Osierocone tomy: `node scripts/cleanup-orphans.mjs` (domyślnie dry-run). Usuwa dopiero z `--apply`, po dzisiejszym `npm run backup`
  i zalogowaniu w terminalu. Tomy serii znanych z kopii pomija, chyba że dostanie `--include-known`.
  `--apply` użyte raz na produkcji 15.12.2026 (65 sierot po teście), bez błędów.
- Porównanie bazy z kopią: `node scripts/restore-diff.mjs --backup <plik>` (domyślnie dry-run). `--save-plan <plik>` zapisuje plan,
  w którym nic nie jest zatwierdzone. `--plan <plik> --apply` wykonuje tylko wpisy z `"approved": true`, jednym zapisem i z tymi samymi ID.
  Odmawia, gdy baza zmieniła się od zatwierdzenia albo nie ma dzisiejszej kopii obecnego stanu. `--apply` użyte raz na produkcji 15.12.2026 (38 zmian), bez błędów.
- Worker: w `worker/` `npm install`, `npm test` (25 testów `node:test`), `npm run typecheck`, `npm run dev`. Szczegóły i API w `worker/README.md`.
- Format kopii: `{ projectId, createdAt, counts, collections: { series: [{id, data}], volumes: [...] } }`. Wartości spoza JSON (NaN, Timestamp, referencje) mają postać `{ "__type": ... }`.

## Worker na produkcji

- Adres: `https://moja-biblioteczka-scan.biblioteczka-worker.workers.dev` (endpoint `POST /scan`).
- Sekret `MISTRAL_API_KEY` ustawiony przez `wrangler secret put`.
- Testy na żywo 14.12.2026 (właściciel), oba z odpowiedzią 200:
  - przód okładki → tytuł i tom (ERASED, 1),
  - tył okładki → ISBN 9788380012080, zgodny z egzemplarzem.
- Plik `okladka.jpg` dawał 415. Najpewniej w środku nie był JPEG-iem (Worker porównuje sygnaturę bajtów z `Content-Type`),
  więc to raczej nie błąd Workera. **Do sprawdzenia.**
- `workers_dev = true` i `preview_urls = false` są w `wrangler.toml` od 15.12.2026, po ostatnim znanym wdrożeniu. Zadziałają dopiero po następnym deployu.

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
- **Oregairu (My Youth Romantic Comedy Is Wrong, As I Expected):** w bazie są tomy 1–14 oraz `65` i `75` (= 6.5 i 7.5).
  Tomów 10.5 i 14.5 celowo nie ma w bazie (właściciel ich wtedy nie miał). Okładki `covers/oregairu_105` i `_145` czekają na dodanie tych tomów.
  **Przy dodawaniu zapisać numer jako 10.5 / 14.5, nie 105 / 145**, ale dopiero po migracji numeracji.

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

Pomiary i przykłady odpowiedzi: `docs/ISBN-SOURCES.md`. Nic z tego nie jest jeszcze wdrożone.

- **Biblioteka Narodowa (BN):** przez Workera, bo nie wysyła nagłówków CORS. Nowy endpoint, wymaga tokena właściciela tak jak `/scan`.
- **Open Library:** z przeglądarki, dla wydań zagranicznych.
- **e-ISBN: pominięty.** Słabe pokrycie, brak liczby stron i wymiarów.
- **Google Books: odrzucony.** Wymaga klucza, a regulamin zabrania trwałego zapisu danych.
- **Strategia przy skanie:** model zwraca **wszystkie** ISBN-y widoczne na zdjęciu. Każdy z prawidłową sumą kontrolną jest
  sprawdzany w BN i wybierany jest ten, którego rekord ma numer tomu. Dzisiejszy `/scan` zwraca jedno pole `isbn`,
  więc przy integracji zmieni się jego odpowiedź.
- **Przypadek testowy:** „Zerowa Maria i puste pudełko” 6 ma na okładce trzy numery: ISBN serii, ISBN tekstowy z błędem druku
  (`9788365229933`, zła cyfra kontrolna) i poprawny ISBN pod kodem kreskowym (`9788365229939`). Ma wygrać ostatni.
- **Wysokość z BN** jest w pełnych cm, prawdopodobnie zaokrąglona w górę. Traktować jako przybliżenie, nie pomiar.
- **Haruhi „Dissociation”** to tom 9 cyklu. Właściciel poprawia to ręcznie w panelu.
- **Otwarte:** pokrycie zagranicznych light novel w Open Library sprawdzono na 1 tomie, a w biblioteczce jest ich sporo.
  Do sprawdzenia przy integracji.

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
jedyna różnica to naprawione „Usuń” przy „Destroy All Humans”. **Żaden z problemów nie jest regresją etapu 1.** Poprawek jeszcze nie ma.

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

## Etap 1b: poprawki po teście (zatwierdzone przez właściciela 15.12.2026)

Do zrobienia w osobnej sesji. Nie są regresją, te błędy są też na żywej stronie.

1. **Dodawanie zbiorcze:** przed zapisem pytanie z podsumowaniem („Dodać 65 tomów (1–53) do serii X?”), pomijanie powtórzeń także
   w obrębie jednego wpisu, odrzucanie niezrozumiałych linii (dziś `1 - 2` dodaje po cichu tylko tom 1), blokada przycisku podczas zapisu.
2. **Formularze tomów:** po dodaniu serii oba wybierają ją automatycznie. Pojedyncze dodawanie ostrzega o powtórzonym numerze.
   Przeglądarka nie przywraca starych wartości po odświeżeniu.
3. **Usuwanie serii (B5):** blokada, gdy seria ma tomy (decyzja: blokada, nie usuwanie kaskadowe).
4. **Przeciąganie (B2):** poprawna pozycja przy upuszczeniu na początku regału.
5. **Kolejność:** puste pole oznacza „na końcu”, bez pokazywania 999.

## Propozycje

- **Filtr serii w panelu z wpisywaniem / wyszukiwaniem** zamiast samej listy rozwijanej, bo serii jest ponad 100 (właściciel, 15.12.2026).

## Znane problemy (szczegóły w `AUDIT.md`, sekcja 4)

- **Numeracja tomów połówkowych** (`65`/`75` zamiast 6.5/7.5) i `parseInt` w formularzach. Do naprawy w migracji, która będzie osobnym etapem (po kopii!).
- Rozmyte tło okładki w popupie nigdy się nie pokazuje: `openPopup` ustawia `backgroundImage`, a następna linia (`background = ''`) je kasuje. Zostawione, bo naprawa zmienia wygląd.
- **S3:** reguły nie walidują kształtu dokumentów.
- **S4:** nie wiadomo, czy `apiKey` jest ograniczony do domeny.
- **B1:** tomy, które nie mieszczą się na 6. półce regału, znikają bez komunikatu.
- **B2–B3:** błędne pozycje upuszczenia w drag & drop. Zapis kolejności nadpisuje wszystkie serie i nie wycofuje zmian po błędzie.
- **B4:** brak walidacji w adminie (`NaN`, brak limitu zakresu, pusta nazwa).
- **B5:** usunięcie serii zostawia jej tomy (dziś nie ma sierot; gdyby się pojawiły: `scripts/cleanup-orphans.mjs`).
- **B7:** brak obsługi błędów w `admin.html` i `stats.html`.
- **B9:** `covers/berserk_5.WEBP` (wielkie litery, w środku JPEG). Działa, dopóki nikt nie zmieni nazwy pliku.
- **Q1–Q2:** duplikacja CSS (×3). Pakowanie półek jest wymieszane z DOM.
- **P1–P2:** pełne przerysowania, brak cache Firestore.
- **M1–M2:** brak responsywności, drag & drop nie działa na dotyk.
- `SHELF_W = 724` px, a prawdziwa półka ma ok. 750 mm.

## Co dalej (kolejność z AUDIT, sekcja 6)

1. (opcjonalnie) ograniczyć `apiKey` do domeny w Google Cloud Console.
2. Etap 1: sprawdzenie ręczne i push przez właściciela.
3. Błędy B1–B5, B7.
4. Model danych v2 i jedna migracja: numeracja połówkowa, `width` → `spineMm` z ułamkami, nowe pola, **dodanie pola `schemaVersion` do każdego dokumentu** (dziś nie ma wersji schematu). Skrypt migracji z domyślnym `--dry-run` i testami w `node:test`. Przed zapisem `npm run backup` i zgoda właściciela.
5. Telefon (M1–M2).
6. Funkcje a → b → c → d (ISBN, metadane, szacowanie grzbietu, planer półek).
7. Worker: ponowny deploy przez właściciela (nowe ustawienia w `wrangler.toml`), sprawdzenie `okladka.jpg` (415), potem integracja skanera z `admin.html` (po naprawie XSS, bo wynik to dane z zewnątrz).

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
| (ten commit) | 15.12.2026 | HANDOFF: baza przywrócona do stanu sprzed testu |
