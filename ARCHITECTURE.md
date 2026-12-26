# Architektura: Moja Biblioteczka

Stan na 26.12.2026. Numery linii z `AUDIT.md` (lokalny plik poza repo) dotyczą commita `83b5576`.

## Struktura plików

| Ścieżka | Rola |
|---|---|
| `index.html` | Publiczne regały (3 regały × 6 półek), wyszukiwarka, filtry, popup tomu, logowanie, tryb admina z drag & drop serii i autozapisem kolejności. |
| `admin.html` | Panel admina: lista serii i tomów, dodawanie (tomy zbiorczo i pojedynczo), edycja w modalach, usuwanie, przełączanie „przeczytane”. |
| `stats.html` | Publiczne statystyki: pierścień postępu, podział według typu i języka, postęp serii. |
| `scan.html` | Skaner tomów na telefon: zdjęcie, rozpoznanie, formularz, zapis. Sam steruje krokami, ekrany są w `js/scanview.js`. Opis niżej, „Skaner”. |
| `js/config.js` | `firebaseConfig` i `WORKER_URL`. Bez żadnych importów, bo czytają go i strony, i `scripts/backup.mjs` w Node. |
| `js/common.js` | Escapowanie, `safeCoverUrl`, `safeColor`, grubości grzbietu, `docsToArray`. Bez importów, DOM i sieci, żeby dało się testować w Node. |
| `js/firebase.js` | Inicjalizacja aplikacji i Firestore (`app`, `db`), funkcje Firestore z CDN. |
| `js/auth.js` | `auth` i funkcje logowania. Osobno, bo `stats.html` nie potrzebuje Auth. |
| `js/schema.js` | Model danych v2: nowe dokumenty (`newVolume`, `newSeries`), `sources`. Bez importów, używa go też migracja. |
| `js/docversion.js` | Czyste: zabezpieczenie przed dokumentami w innym formacie (`splitByVersion`, `requireCurrent`, teksty komunikatów). |
| `js/inputs.js` | Parsery pól panelu: grubość, wymiary, strony, ISBN. `null` = puste, `undefined` = błąd. Bez importów. |
| `js/volumes.js` | Numery tomów: parsowanie wpisu zbiorczego i pola pojedynczego (także 6.5), duplikaty, zapis zakresów, odmiana „tom”. |
| `js/shelves.js` | Kolejność serii: `moveSeries` (przeciąganie), `nextOrder`, `parseOrder`. Bez importów. |
| `js/shelfheight.js` | Czyste: wysokość tomu na rysunku (tom → seria → domyślne 190 mm) i dopisek do popupu. Domyślnej wysokości nigdy nie zapisywać. |
| `js/scanflow.js` | Skaner, czysta logika: sprawdzanie odpowiedzi, następny krok, `ScanError` i wszystkie komunikaty błędów. |
| `js/openlibrary.js`, `js/seriesmatch.js` | Czyste: odczyt odpowiedzi Open Library; dopasowanie serii po ISBN i nazwie, wyszukiwanie, zapis wydawcy. |
| `js/seriespick.js`, `js/publishers.js` | Czyste: ręczny wybór serii. Czy katalog podaje inną serię (`isOtherSeries`); wydawca po prefiksie ISBN (`publisherByIsbn`, tabela prefiksów policzona w BN). |
| `js/seriesrank.js` | Czyste: grupy na górze listy serii (`rankSeries`): kolejny tom, podobne, z sesji, ten sam prefiks ISBN, wydawca. |
| `js/volumeindex.js` | Numery i ISBN-y wszystkich tomów, czytane raz na sesję, z limitem czekania 3 s. Tylko do kolejności listy serii. |
| `js/seriesview.js` | Ekrany wyboru serii: lista z grupami i pytanie przy niezgodnej serii. |
| `js/scandoc.js` | Czyste: pola formularza skanera → dokumenty v2 i plan zapisu (`planSave`). |
| `js/scanview.js` | Ekrany skanera: dane i funkcje na wejściu, element DOM na wyjściu. Tylko `textContent`. |
| `js/photo.js` | Zmniejszanie zdjęcia przez `<img>` i canvas, kamera. |
| `js/scanapi.js` | Zapytania do Workera i Open Library: token, limity czasu, błędy. Token i `fetch` są wstrzykiwane, więc działa w Node. |
| `js/scansave.js` | Firestore skanera: lista serii, transakcja `saveScan`, `previewScan` (tylko odczyt, tryb próbny). |
| `js/complete.js` | Czyste: uzupełnianie tomów z bazy. `findExisting`, co pokazać, co zapisać (`completionPatch`, `rowPatch`), lista całej serii, zmiana numeru tomu. |
| `js/serieslist.js` | Czyste: rekordy BN z `/series` → jeden wpis na tom (`listVolumes`). |
| `js/completeview.js`, `js/completesave.js` | Ekrany uzupełniania; odczyty i transakcje uzupełniania z wersjami próbnymi. |
| `js/barcode.js` | Kody kreskowe z podglądu: `BarcodeDetector` i filtr odczytów. Po 5 błędach z rzędu zgłasza `onBroken` i próbuje dalej, co sekundę. |
| `js/codearea.js` | Gdzie szukać kodu: wycinek wokół ramki w podglądzie, wycinki zdjęcia (`searchParts`, dwa zgodne odczyty, limit 3 s) i decyzja, czy zdjęcie musi jeszcze przeczytać Mistral. |
| `js/previewdiag.js` | Diagnostyka odczytu kodów. Ładowana dynamicznie i tylko w trybie próbnym (`?proba=1`). |
| `js/homography.js`, `js/spine.js` | Czyste: geometria prostokąta na zdjęciu (proporcje, przechył), z ogniskową ze zdjęcia albo 26 mm; rogi startowe i sprawdzenie grzbietu (`planSpine`). |
| `js/row.js` | Czyste: zdjęcie rzędu. Wybór tomów, linie podziału, cięcie (`planRow`), raport pomiarów trybu próbnego (`rowReport`). |
| `js/rowview.js`, `js/rowflow.js`, `js/rowdata.js` | Zdjęcie rzędu: ekrany, przebieg od serii do kolejki, odczyt wszystkich tomów. Ładowane dynamicznie ze `scan.html`. |
| `js/exif.js` | Czyste: czy plik z dysku jest oryginałem z aparatu (`photoWarnings`) i jaką miało ogniskową (`factsOfFile`). Lokalizacji nie czyta. |
| `js/device.js` | Czy to komputer (`pointer: fine`) i czy okno mieści układ z dużą lupą. |
| `js/warp.js` | Canvas: otwarcie zdjęcia w pełnym rozmiarze, obrót, prostowanie, zapis WebP. |
| `js/imageurl.js` | Czyste: jedyne miejsce, które uznaje adres z repo obrazów (`safeSpineUrl`, `ownImageUrl`) i tworzy adres zapasowy. |
| `js/queueflow.js` | Czyste: reguły kolejki zdjęć, decyzja o zapisie do tomu (`planImage`), teksty błędów wysyłki. |
| `js/imagequeue.js` | Kolejka w IndexedDB i jej wersja w pamięci dla trybu próbnego. |
| `js/imagesender.js` | Kiedy i jak wysłać paczkę, co po błędzie, czy obraz jest już na Pages. Sieć i zegar są wstrzykiwane, więc działa w Node. |
| `js/imagesave.js` | Firestore obrazów: odczyt tomu, transakcja paczki, usunięcie zdjęcia i wersje próbne. |
| `js/imageview.js`, `js/imageflow.js` | Ekrany zdjęć i kolejki; przebieg od zdjęcia do kolejki, panel kolejki. |
| `js/serverdata.js` | Odczyty, od których zależy zapis: zawsze z serwera, bez sieci kończą się błędem. |
| `test/` | Testy `node:test` (`npm test`): `common.test.mjs`, `schema.test.mjs`, `docversion.test.mjs`, `inputs.test.mjs`, `migration.test.mjs`, `volumes.test.mjs`, `shelves.test.mjs`, `shelfheight.test.mjs`, `orphans.test.mjs`, `backups.test.mjs`, `diff.test.mjs`, obrazy (`homography`, `spine`, `row`, `exif`, `imageurl`, `queueflow`, `imagesender`), skaner (`scanflow`, `openlibrary`, `seriesmatch`, `scandoc`, `photo`, `scanapi`, `seriespick`, `seriesrank`, `complete`, `serieslist`, `barcode`, `codearea`, `previewdiag`) i strażnik wzorców w HTML `pages.test.mjs`. |
| `covers/` | Okładki `<seria>_<tom>.webp` (kilka `.jpg`, jedna `.WEBP`). Kod się do nich nie odwołuje. Wskazują na nie pełne URL-e w `volumes.coverUrl`. |
| `scripts/backup.mjs` | Kopia `series` i `volumes` do `backups/backup-RRRR-MM-DD-GGMM.json` (web SDK, publiczny odczyt, weryfikacja przez `count()`). |
| `scripts/cleanup-orphans.mjs` | Lista tomów bez serii, z `--apply` usuwanie. Czysta logika w `scripts/lib/orphans.mjs`. |
| `scripts/restore-diff.mjs` | Porównanie bazy z kopią i przywracanie zatwierdzonych różnic. Czysta logika w `scripts/lib/diff.mjs`. |
| `scripts/migrate-v2.mjs` | Migracja v1→v2, domyślnie dry-run. Czysta logika, mapowanie i lista połówek w `scripts/lib/migration.mjs`. **Nie usuwać:** bez niej kopii sprzed 16.12.2026 nie da się użyć ze stroną. |
| `scripts/lib/backups.mjs`, `scripts/lib/firestore.mjs` | Wspólne dla skryptów: nazwy i odczyt kopii; odczyt kolekcji, zapis zmian w paczkach (`writeChanges`) i logowanie właściciela w terminalu. |
| `firestore.rules`, `firestore.indexes.json` | Odzwierciedlenie stanu konsoli Firebase. Nie są deployowane z repo (nie ma `firebase.json`). |
| `package.json`, `package-lock.json` | Zależności tylko dla `scripts/` i skrypt `npm test`. Strona z nich nie korzysta. |
| `backups/`, `tmp/`, `AUDIT.md` | Lokalne, w `.gitignore`. |
| `worker/` | Cloudflare Worker: `POST /scan` (zdjęcie okładki → Mistral → tytuł, tom, wydawca, lista ISBN-ów) i `POST /lookup` (ISBN-y → Biblioteka Narodowa → dane i wybrany ISBN) , `POST /series` (ISBN serii → rekordy jej tomów, w porcjach) oraz `POST /images` (paczka obrazów → jeden commit w repo obrazów). Osobny `package.json`. Używa go `scan.html`. Opis API w `worker/README.md`. |

Każda strona HTML zawiera własny CSS, HTML i JS (`<script type="module">`). Wspólny kod
jest w `js/`. Zmienne CSS oraz mapy typów i kolorów są nadal osobno w każdym pliku.

## Przepływ danych (`index.html`)

1. Init Firebase, rejestracja `onAuthStateChanged`.
2. `loadData()`: dwa `getDocs` czytają całe kolekcje: `series` z `orderBy('order')` i `volumes` z `orderBy('seriesId')`. Brak cache. Dokumenty w innym formacie odpadają (`splitByVersion`), a pasek mówi, ile ich było.
3. Serie są przydzielane do regałów według `bookcase`. Seria bez `bookcase` trafia w pamięci do najmniej zapełnionego regału (bez zapisu).
4. `renderAll()` czyści DOM i pakuje tomy po kolei na 6 półek każdego regału z limitem `SHELF_W = 724` px. Szerokość tomu to `spineMm` (albo domyślnie 9 dla mangi i 13 dla light novel) plus 1 px odstępu. Wysokość daje `drawnHeight` (1 px = 1 mm) i nie wpływa na pakowanie. Półka ma co najmniej 217 px i rośnie z najwyższym tomem.
   Zdjęcie grzbietu (`spinePicture`) leży na kolorze i napisie, więc bez niego albo po błędzie widać zwykły grzbiet.
5. Po zalogowaniu `isAdmin = !!user` i ponowne rysowanie z drag & drop.
6. Drop: `performDrop` dostaje cel `{caseIdx, before | after}` (bez obu: koniec regału), `moveSeries` zwraca nowe tablice albo `null`, gdy nic się nie zmienia (wtedy bez zapisu). Potem `scheduleSave` po 800 ms zapisuje `bookcase` i `order` **wszystkich** serii jednym `writeBatch`.

`admin.html` i `stats.html` też czytają całe kolekcje i rysują przez `innerHTML`. Admin po każdej zmianie czyta wszystko od nowa.
Lista tomów w adminie używa `orderBy('seriesId'), orderBy('volNumber')`, co wymaga indeksu złożonego.

## Worker: skaner i dane z BN (`worker/`)

Moduły w `worker/src/`:

| Plik | Rola |
|---|---|
| `index.ts` | `handle()`: kolejność kontroli wspólna dla endpointów. Każdy endpoint to wpis w `ENDPOINTS` (limit, typ treści, `run`) i sam mapuje swoje błędy na kody HTTP. `deps` pozwala w testach podmienić weryfikację tokena i `fetch`. |
| `cors.ts` | Lista `ALLOWED_ORIGINS` i nagłówki CORS (tylko dla dokładnie pasującego originu). |
| `auth.ts` | `verifyOwner()`: Firebase ID token przez `jose` (RS256, klucze JWK Google securetoken, `iss`, `aud`, `exp`, `sub == OWNER_UID`). |
| `image.ts` | Typ z `Content-Type`, sygnatura bajtów, czytanie z limitem 2 MB, base64. |
| `mistral.ts` | Jedno zapytanie do `chat/completions` z `response_format: json_schema` (strict). |
| `result.ts` | Walidacja odpowiedzi modelu. Złe pola zamienia na `null`, a odpowiedź, która nie jest obiektem JSON, odrzuca. |
| `isbn.ts` | Suma kontrolna, prefiks 978/979, zamiana ISBN-10 ↔ 13. Odpowiednik `parseIsbn` z `js/inputs.js` (Worker nie importuje z `js/`). |
| `lookup.ts` | Walidacja treści `/lookup` i złożenie całości: zapytania do BN, potem wybór. |
| `bn.ts` | Zapytania do BN i odczyt rekordów MARC, czyszczenie tekstów. |
| `series.ts` | `/series`: walidacja treści i jedna porcja rekordów. |
| `store.ts` | `/images`: sprawdzenie plików (WebP bez metadanych, rozmiary) i nazwy ze skrótem treści. |
| `github.ts` | Git Data API: cała paczka jako jeden commit, bez wymuszania. Rozróżnia odrzucony token i limit. |
| `choose.ts` | Czysta logika: czym jest ISBN (`classify`) i który wybrać (`chooseIsbn`). |
| `upstream.ts` | `UpstreamError`: błąd usługi zewnętrznej, w komunikacie tylko nazwa usługi i rodzaj błędu. |

Kolejność w `handle()`: origin spoza listy → 403 bez CORS; ścieżka; `OPTIONS` → 204; metoda; **nagłówki
`Content-Length` (413) i `Content-Type` (415) przed tokenem** (nie zdradzają niczego, a duży plik odpada bez
weryfikacji); token (401/403); czytanie treści z limitem (413); endpoint: sprawdzenie treści (`/scan` 415, `/lookup` 400)
i usługa zewnętrzna (502).

**ISBN serii a ISBN tomu.** Rekord każdego tomu w BN zawiera też ISBN serii, więc zapytanie o ISBN serii zwraca wszystkie tomy,
każdy z numerem. Sam numer tomu w rekordzie niczego nie dowodzi. ISBN tomu to taki, którego rekordy wskazują jeden numer
tomu i który nie ma w polu 020 dopisku „seria” lub „całość”. Wyjątek: numer przy kilku tomach, gdy każdy rekord ma też inny numer opisany jako „seria”, to ISBN tomu wpisany w BN
omyłkowo (`shared`), a nie ISBN serii. Tabela wyników: `worker/README.md`.

**Pola z MARC:** 245 `$n` to numer tomu, a 245 `$a` seria. Gdy 245 nie ma `$n`, numer i seria są w 490 `$v`/`$a`, a 245 `$a` to tytuł tomu
(Bleach). Zakres w `$n` (`T. 1-2`) daje `null` i nie sięga do 490.

Niezmienniki Workera:
- Nigdy nie logować tokenów, klucza, obrazów ani treści odpowiedzi Mistrala i BN (w logach tylko kod HTTP lub rodzaj błędu).
- BN jest pytana dopiero po sprawdzeniu tokena i tylko o numery z poprawną sumą. Worker nie może być otwartym pośrednikiem.
- BN nie przelicza ISBN-10 na 13, a książki sprzed 2007 mają w niej stary numer. Dlatego każdy numer 978 jest sprawdzany w obu formach.
- Błąd jednego zapytania do BN to 502 dla całości, bo brakująca odpowiedź mogłaby wskazać zły ISBN.
- `chosen` i `barcodeIsbn` to propozycje. Zapis zatwierdza właściciel w panelu.
- Darmowy plan Cloudflare: 50 zapytań wychodzących na wywołanie, 6 naraz. `/lookup` robi najwyżej 10, `/series` 2.
- Darmowy plan daje też 10 ms procesora na wywołanie. Odczyt rekordów BN to ok. 0,1 ms na sztukę plus rozruch, dlatego `/series` oddaje najwyżej 40 (`PORTION`).
- Odpowiedzi błędów są ogólne. Szczegóły zostają w kodzie statusu.
- `OWNER_UID` i `FIREBASE_PROJECT_ID` w `wrangler.toml` muszą się zgadzać z `firestore.rules` i `js/config.js`.
- Klient nie dostaje surowej odpowiedzi modelu, tylko wynik `parseScanResult` albo oczyszczone pola z BN. Dane z Workera to nadal dane
  z zewnątrz: przy integracji z panelem obowiązują te same zasady co dla danych z bazy (niżej, „Bezpieczne renderowanie”).

Jak dodać endpoint: obiekt `Endpoint` i wpis w `ENDPOINTS` w `index.ts` (CORS, limit, typ i token sprawdza wspólne `handle()`), test w `worker/test/`.

## Skaner (`scan.html`)

`follow(book, krok)` wykonuje po kolei funkcje ze `STEPS`, każda zwraca następny krok, aż trafi na ekran ze `SCREENS`:

`shrink → scan → lookup → openlibrary → form → match (→ check → match) → volumes → existing → edit albo complete`, a po drodze `pick` (kilka książek),
`front → askFront` (zdjęcie przodu albo numer) i `rank → chooseSeries` (ręczny wybór serii, wraca do `volumes`). Kod z podglądu zaczyna od razu od `lookup`.
`volumes` pobiera listę serii z BN, `existing` szuka tomu w bazie (także `conflict` i `several`). Po zapisie `rest → offer albo next`. Który krok po czym następuje, decydują czyste funkcje z `js/scanflow.js`.

- `book` to stan jednej książki: co już wiadomo (`draft`), odczyt przodu (`front`), lista serii, ID do zapisu. Następny tom tworzy nowy.
- `session` to stan między tomami, do odświeżenia strony: lista serii (10 min), pamięć tytułów, ostatnio użyte serie (`recent`), listy z BN, licznik, podgląd włączony.
- `rank` dokłada do listy serii tomy z `js/volumeindex.js`. To podpowiedź, która może być niepełna lub nieaktualna: **niczego z niej nie zapisywać ani nie rozstrzygać** (od tego jest `existing`). Każdy nowy zapis tomu w skanerze woła `noteVolume`.
- `draft.titleSource` mówi, skąd jest tytuł. `source` się do tego nie nadaje, bo dotyczy stron i wysokości, a zmienia je lista serii.
- Każdy ręczny wybór serii idzie przez `useSeries`, które w razie niezgodności pyta. Nowe miejsce z wyborem serii też musi z niej korzystać.
- Zmiana numeru lub serii w formularzu wraca do kroku `volumes` z tekstami pól (`texts`) i propozycjami, od których zaczęły (`base`). `mergeTexts` zostawia to, co wpisał właściciel.
- `draft.fromList` mówi, które dane przyszły z listy serii, żeby zmiana numeru je cofnęła (`withNumber`).
- Zdjęcie tyłu (z aparatu i z „Pstryk”): krok `code` szuka kodu w telefonie. Znaleziony idzie prosto do `lookup`, a `book.unread` pamięta zdjęcie. Gdy katalogi nie wskażą tomu (`needsPrintedNumbers`), zdjęcie czyta jednak Mistral.
- **Błąd zatrzymuje się na swoim kroku** i „Spróbuj ponownie” zaczyna od niego, więc błąd BN nie kosztuje drugiego zapytania do Mistrala.
- `show()` przerywa wszystko, co robił poprzedni ekran (`AbortController`), i wyłącza kamerę. Po każdym `await` trzeba sprawdzić `signal.aborted`. Ekrany obrazów wołają je z `isPicture`, żeby nie dostały panelu diagnostyki kodów.
- Po wygaśnięciu sesji ekran jest tylko ukrywany, więc po zalogowaniu zdjęcie i formularz wracają.

Niezmienniki skanera:
- **Uzupełnianie wypełnia tylko pola puste w chwili zapisu.** Transakcja czyta tom i serię na nowo i liczy zmiany od nowa (`completionPatch`, `rowPatch`). Nigdy nie zapisywać wartości policzonych wcześniej.
- Lista całej serii nie dodaje tomów i pyta tylko o ISBN zapisany lub zatwierdzony przy tej serii, bo skan mógł wskazać inną.
- ISBN tomu z listy serii jest używany tylko, gdy BN wpisuje go przy jednym numerze.
- Tom i seria zapisują się jedną transakcją, a serię czyta się w jej środku. Wysokości, którą seria już ma, skaner nie zmienia.
- ID tomu i nowej serii powstają raz na książkę, przed pierwszą próbą zapisu. Ponowienie nadpisuje ten sam dokument, zamiast robić duplikat.
- Tryb próbny (`?proba=1`) nigdy nie wywołuje `saveScan`, `saveCompletion` ani `saveRows`.
- Do `seriesIsbns` trafia tylko numer, który BN uznaje za ISBN serii, i tylko za zgodą właściciela w formularzu.
- Gdy tytuł z katalogu wyraźnie nie pasuje do serii, zgoda na zapis jej ISBN-u jest domyślnie odznaczona (`proposals`), a zgoda dana przy jednej serii nie przechodzi na inną.
- Tytuł ze zdjęcia nie trafia do pamięci tytułów (`rememberTitle`): może być autorem albo reklamą i skierowałby inne książki do złej serii.
- Token idzie tylko do Workera, nigdy do Open Library.

Jak dodać krok: funkcja w `STEPS` (zwraca `{ step, ... }`), napis w `STEP_TEXT`, ewentualny ekran w `SCREENS` i `js/scanview.js`.

## Obrazy (grzbiety)

Plan i decyzje: `docs/ETAP-5.md`. Pliki są w repo `biblioteczka-obrazy/obrazy`, pod innym originem niż strona. Regał rysuje je od v1.16.

Droga zdjęcia: `takeSpine` (`js/imageflow.js`) → rogi → prostowanie → „było / będzie” → kolejka (IndexedDB) → `createSender` → `POST /images` (jeden commit)
→ `storeImages` (jedna transakcja na paczkę) → sprawdzanie, czy plik jest na Pages → wpis znika z kolejki.

| Stan wpisu | Znaczenie |
|---|---|
| `queued` | tylko na tym urządzeniu |
| `sent` | commit zrobiony i adres w bazie, Pages jeszcze publikuje |
| `conflict` | tom ma w bazie inne zdjęcie, niż właściciel widział jako „było”. Czeka na decyzję |
| `rejected` | Worker nigdy nie przyjmie tego pliku. Odłożony, żeby nie blokował reszty |

- **Wejścia:** link po zapisie tomu i na „Masz już ten tom” w skanerze, przycisk „Grzbiet” w panelu i link w popupie (po zalogowaniu). Dwa ostatnie otwierają `scan.html?tom=<ID>`, z popupu także `&skad=regal`.
- **Rząd:** link „Zdjęcie rzędu grzbietów” na ekranie tyłu okładki → `js/rowflow.js`: seria → ułożenie → rogi → linie → wycięte grzbiety → ta sama kolejka (`images.enqueue`).
- **Wysyłka** trwa w tle każdego ekranu skanera: po 12 zdjęciach, po minucie ciszy, po „Wyślij” i zaraz po otwarciu. Panel kolejki wstawia `images.panel(back)`, a na pozostałych ekranach licznik jest w nagłówku.
- **Po błędzie:** `soft` rusza znowu po powrocie sieci albo nowym zdjęciu, `hard` (token, sesja, konfiguracja) dopiero po „Ponów” lub ponownym otwarciu, limit GitHuba sam po wskazanym czasie.

Niezmienniki obrazów:
- Transakcja zmienia obraz tylko wtedy, gdy w bazie jest nadal ten, który właściciel widział jako „było” (`planImage`). Ten sam adres w bazie znaczy, że poprzednia próba doszła.
- Najpierw commit, potem baza. Odwrotnie w bazie byłby adres pliku, którego nie ma.
- `spineUrl` trafia na stronę tylko przez `safeSpineUrl`. Adres zapasowy (`raw.githubusercontent.com`) nigdy nie trafia do bazy.
- `spineRatio` z rzędu zapisuje się tylko dla tomu, którego obie linie właściciel przesunął (albo to krawędź rzędu). Linia nieruszona lub zatwierdzona pochodzi z `spineMm`, więc potwierdzałaby sama siebie.
- Zdjęcie z pliku, które nie wygląda na oryginał, nigdy nie daje `spineRatio` (`ratio: null` w kolejce), nawet gdy właściciel użyje go mimo ostrzeżenia. Każde nowe wejście zdjęcia ma iść przez `images.openFile`, które sprawdza plik i czyta ogniskową.
- Tomy z jednego zdjęcia mają wspólne `rowId` i idą w jednej paczce. `MAX_ROW` nie może przekroczyć `BATCH_FILES` (pilnuje tego test).
- Wpis w kolejce ma własne `id`. Nowsze zdjęcie tego samego tomu to inny wpis, także gdy starsze jest właśnie wysyłane.
- Usuwanie z kolejki czeka na koniec wysyłki (`inTurn`), a dwie karty nie wysyłają naraz (Web Locks).
- Tryb próbny: kolejka w pamięci, `?dry=1` i tylko odczyty.

## Bezpieczne renderowanie

Każda wartość z bazy, formularza lub zewnętrznego API jest niezaufana. Zabezpieczenie zależy od miejsca:

| Dokąd trafia wartość | Zabezpieczenie |
|---|---|
| Tekst | `textContent`, a w szablonie HTML `escapeHtml` |
| Atrybut w cudzysłowie | `escapeAttr` |
| `src`, `href`, `url()` w CSS | `safeCoverUrl` (tylko `https:` i hosty z `COVER_HOSTS`), w szablonie dodatkowo `escapeAttr` |
| Obraz grzbietu w `src` | `safeSpineUrl` z `js/imageurl.js` (tylko pliki nazwane przez Workera) |
| Kolor w `style` | `safeColor` (tylko `#rrggbb`) |
| Szerokość w `style` | `spineWidth` (zawsze liczba) |
| Atrybut `on*` | nigdy; `data-action` i `data-id`, a obsługa w `rowActions` w `admin.html` |

- **Nowy przycisk w wierszu tabeli admina:** `data-action="nazwa" data-id="${escapeAttr(id)}"` i wpis w `rowActions`.
  Resztę danych funkcja bierze z `allSeries` / `allVolumes` po ID.
- **Nowy host okładek:** dopisać do `COVER_HOSTS` i dodać przypadek w `test/common.test.mjs`.

## Model danych (Firestore), wersja 2

**Baza jest w v2 od 16.12.2026, a strony od v1.14 czytają tylko v2.** Dokument bez `schemaVersion: 2` (liczba, dokładnie 2) jest traktowany tak:
- strony go nie rysują i mówią, ile dokumentów pominęły; panel pokazuje ich listę, bez przycisków edycji;
- zapis, który od niego zależy, kończy się odmową (`requireCurrent`, kod `old-format`): dodawanie tomów do takiej serii w panelu i w skanerze, uzupełnianie, dopisywanie danych do serii;
- usuwanie serii liczy tomy w każdym formacie, żeby nie powstały sieroty.

**Przywrócenie kopii sprzed 16.12.2026 (v1):** `restore-diff.mjs`, potem `npm run backup` i `migrate-v2.mjs --apply`. Do końca migracji strony pomijają dokumenty v1.
W v1 grubość grzbietu to `width`, nie ma `schemaVersion` ani pozostałych nowych pól, a tomy 6.5 i 7.5 są zapisane jako 65 i 75.

**`series/{autoId}`**

| Pole | Typ | Uwagi |
|---|---|---|
| `schemaVersion` | `2` | |
| `name` | string | |
| `shortName` | string | napis na grzbiecie |
| `type` | `manga` / `light novel` / `manhwa` / `special` | w bazie obecnie bez `manhwa` |
| `lang` | `PL` / `EN` | |
| `publisher` | string | dowolny tekst, bez normalizacji |
| `heightMm`, `widthMm` | number / null | format tomów serii |
| `sources` | mapa | źródła wartości, niżej |
| `order` | number | pozycja w regale po drag & drop; przy dodaniu z pustym polem najwyższa + 1 |
| `bookcase` | number 0–2 | zapisywany tylko przez drag & drop w `index.html`, nowa seria go nie ma |
| `spineColor`, `spineTextColor` | hex | |
| `seriesIsbns` | lista tekstów | opcjonalne: ISBN-y całej serii, 13 cyfr. Zapisuje skaner, po nich rozpoznaje serię. Brak pola = pusta lista |

**`volumes/{autoId}`**

| Pole | Typ | Uwagi |
|---|---|---|
| `schemaVersion` | `2` | |
| `seriesId` | string | ID dokumentu w `series` |
| `volNumber` | number | całkowity albo połówkowy (6.5) |
| `spineMm` | number / null | **grubość grzbietu w mm**, do 0,1; rysowana jako px. `null` = nieznana, regał rysuje wtedy domyślne 9 lub 13 |
| `heightMm`, `widthMm` | number / null | wymiary okładki; `null` = jak w serii |
| `pages` | number / null | |
| `isbn` | string / null | 13 cyfr bez myślników, sprawdzona cyfra kontrolna |
| `sources` | mapa | źródła wartości, niżej |
| `read` | bool | |
| `coverUrl` | string | pełny URL `https://whyfooo.github.io/moja-biblioteczka/covers/...` albo pusty |
| `note` | string | tylko po edycji tomu, pola może nie być |
| `spineUrl` | string | opcjonalne: pełny adres zdjęcia grzbietu w repo obrazów. Brak pola = kolorowy grzbiet |
| `spineRatio` | number | opcjonalne: zmierzona wysokość / szerokość grzbietu. Usuwane razem ze `spineUrl`. Może go nie być przy zdjęciu z rzędu, gdy linii nie ustawiono ręcznie |
| `spineRatioFrom` | `single` / `row` | opcjonalne: z jakiego zdjęcia jest `spineRatio`. **Brak = `single`.** Powstaje i znika razem z nim |
| `spineMmBasis` | `shelf` | opcjonalne, planowane w 5d: `spineMm` to miejsce na półce. **Brak = pomiar po grzbiecie albo szacunek.** v1.18 tylko czyta je w raporcie, nic go jeszcze nie zapisuje |

`sources` mówi, skąd są `spineMm`, `heightMm`, `widthMm` i `pages`: `manual` (pomiar), `bn` (wysokość w pełnych cm,
prawdopodobnie w górę), `openlibrary`, `estimate` (szacunek). Wartość `null` nie ma wpisu. Zapis ręczny przechodzi przez `withManualSources`.

Kolejność na regale wyznaczają `series.bookcase` i `series.order`, a w obrębie serii `volNumber`. Numer półki nie jest
nigdzie zapisany, bo wynika z pakowania przy rysowaniu.

## Niezmienniki (nie łamać)

- **Zapis do Firestore może tylko UID właściciela** (`firestore.rules`). Klient tego nie sprawdza (`isAdmin = !!user`), więc reguły to jedyna ochrona. Nie luzować ich i nie włączać rejestracji w Auth.
- **Odczyt `series` i `volumes` jest publiczny.** Wszystko, co jest w tych kolekcjach, jest jawne. Nie zapisywać tam niczego prywatnego.
- Każda seria musi mieć `order` (a tom `seriesId`), bo `orderBy` pomija dokumenty bez tego pola i znikają one z widoku.
- `seriesId` w tomach odwołuje się do ID dokumentów serii. Nie zmieniać ID istniejących dokumentów.
- `coverUrl` to pełne URL-e do `covers/` na GitHub Pages. Zmiana nazwy lub wielkości liter pliku okładki psuje link (Pages rozróżnia wielkość liter, Windows nie).
- Wartości ze źródłem `manual` to pomiary. Automat nie może ich nadpisać, a wartości domyślnych nie zapisuje się wcale (`null`).
- `schemaVersion: 2` zapisywać tylko z kompletem pól v2 i bez starego `width`, bo migracja pomija takie dokumenty.
  Zapisy częściowe („przeczytane”, przeciąganie) nie zmieniają wersji.
- Wysokość z BN trafia do serii i tylko wtedy, gdy seria jej nie ma. Wymiar w tomie wygrywa z wymiarem serii.
- Przy migracji tomy połówkowe poprawia tylko jawna lista `HALF_VOLUMES` (`scripts/lib/migration.mjs`), nigdy reguła. Bleach 71 jest prawdziwy.
- Indeks `volumes: seriesId ↑, volNumber ↑` musi istnieć, inaczej zakładka „Tomy” w adminie nie wczyta się.
- Dokumentów w innym formacie nie wolno po cichu pomijać tam, gdzie wynik decyduje o zapisie. Do rysowania `splitByVersion`, przed zapisem `requireCurrent`.
- Seria z tomami nie może zostać usunięta. Panel sprawdza to świeżym odczytem przez `js/serverdata.js`, nie listą w pamięci.
- Konfiguracja Firebase jest tylko w `js/config.js`. Ten plik i `js/common.js` nie mogą niczego importować.
- Wersja SDK w `js/firebase.js`, `js/auth.js`, `js/serverdata.js`, `js/scansave.js`, `js/completesave.js`, `js/imagesave.js`, `js/rowdata.js` i `js/volumeindex.js` musi być ta sama, inaczej załadują się dwie różne kopie Firebase (pilnuje tego test).
- Importy w HTML są względne (`./js/...`). Ścieżka od `/` nie zadziała pod `/moja-biblioteczka/` na Pages.

## Pułapki

- `BarcodeDetector` w Chrome na Androidzie nie widzi kodu w całym dużym obrazie (0 z 416 prób), i nie zgłasza błędu. Zawsze podawać mu wycinek, w którym kod zajmuje co najmniej ok. 1/3 szerokości (`js/codearea.js`).
- `createImageBitmap(plik)` w Firefoksie 162 odrzuca JPEG-i zaczynające się od EXIF, czyli typowe zdjęcia z telefonu. Dlatego `js/photo.js` używa `<img>`.
- Push na `main` od razu zmienia żywą stronę (GitHub Pages, bez builda i bez etapu pośredniego).
- Pages trzyma pliki w cache 10 minut, więc nowy HTML może trafić na stary moduł z `js/`. Brak eksportu zatrzymuje całą stronę,
  dlatego nie usuwać ani nie przemianowywać eksportów (wyjątek: faza C, świadomie, po niej trzeba odczekać 15 minut), a gdy HTML wymaga nowego, zmienić adres importu (np. `?v=2`).
  Wszystkie importy danego pliku muszą mieć wtedy ten sam adres, inaczej moduł załaduje się dwa razy.
  Strażnik w `test/pages.test.mjs` nie przepuszcza dziś `?v=`, więc trzeba go wtedy poprawić.
- Strona nie działa otwarta z dysku (`file://`), bo przeglądarka blokuje importy. Potrzebny lokalny serwer.
- Strażnik w testach łapie tylko znane wzorce. Nowy kod z `innerHTML` trzeba przejrzeć ręcznie.
- **Stare `width` (v1) to grubość grzbietu, a `widthMm` (v2) to szerokość okładki.**
- `.shelf` musi mieć `overflow: clip`, nie samo `hidden`: ukryty element też jest przewijany przez `scrollIntoView` i książki unoszą się nad półkę.
- Obraz w przeciąganej serii musi mieć `draggable = false` i `pointer-events: none`, inaczej przeglądarka przeciąga obraz zamiast serii.
- `spineMm` w mm jest rysowane w px. Fizyczna półka ma ok. 750 mm, a kod przyjmuje 724.
- Domyślne grubości (`js/common.js`) służą tylko do rysowania. Panel ich nie zapisuje.
