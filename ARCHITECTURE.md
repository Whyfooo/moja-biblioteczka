# Architektura: Moja Biblioteczka

Stan na 14.12.2026. Numery linii z `AUDIT.md` (lokalny plik poza repo) dotyczą commita `83b5576`.

## Struktura plików

| Ścieżka | Rola |
|---|---|
| `index.html` | Publiczne regały (3 regały × 6 półek), wyszukiwarka, filtry, popup tomu, logowanie, tryb admina z drag & drop serii i autozapisem kolejności. |
| `admin.html` | Panel admina: lista serii i tomów, dodawanie (tomy zbiorczo i pojedynczo), edycja w modalach, usuwanie, przełączanie „przeczytane”. |
| `stats.html` | Publiczne statystyki: pierścień postępu, podział według typu i języka, postęp serii. |
| `covers/` | Okładki `<seria>_<tom>.webp` (kilka `.jpg`, jedna `.WEBP`). Kod się do nich nie odwołuje. Wskazują na nie pełne URL-e w `volumes.coverUrl`. |
| `scripts/backup.mjs` | Kopia `series` i `volumes` do `backups/backup-RRRR-MM-DD.json` (web SDK, publiczny odczyt, weryfikacja przez `count()`). |
| `firestore.rules`, `firestore.indexes.json` | Odzwierciedlenie stanu konsoli Firebase. Nie są deployowane z repo (nie ma `firebase.json`). |
| `package.json`, `package-lock.json` | Zależności tylko dla `scripts/`. Strona z nich nie korzysta. |
| `backups/`, `tmp/`, `AUDIT.md` | Lokalne, w `.gitignore`. |
| `worker/` | Cloudflare Worker `POST /scan`: zdjęcie okładki → Mistral → `{title, volume, publisher, isbn, confidence}`. Osobny `package.json`. Strona jeszcze go nie używa. Opis API w `worker/README.md`. |

Każda strona HTML zawiera własny CSS, HTML i JS (`<script type="module">`). Nie ma wspólnych modułów. Konfiguracja
Firebase, zmienne CSS, mapy typów i kolorów oraz domyślne grubości grzbietu są skopiowane w każdym pliku.

## Przepływ danych (`index.html`)

1. Init Firebase, rejestracja `onAuthStateChanged`.
2. `loadData()`: dwa `getDocs` czytają całe kolekcje: `series` z `orderBy('order')` i `volumes` z `orderBy('seriesId')`. Brak cache.
3. Serie są przydzielane do regałów według `bookcase`. Seria bez `bookcase` trafia w pamięci do najmniej zapełnionego regału (bez zapisu).
4. `renderAll()` czyści DOM i pakuje tomy po kolei na 6 półek każdego regału z limitem `SHELF_W = 724` px. Szerokość tomu to `width` (albo domyślnie 9 dla mangi i 13 dla light novel) plus 1 px odstępu.
5. Po zalogowaniu `isAdmin = !!user` i ponowne rysowanie z drag & drop.
6. Drop: `performDrop` zmienia tablice w pamięci, a `scheduleSave` po 800 ms zapisuje `bookcase` i `order` **wszystkich** serii jednym `writeBatch`.

`admin.html` i `stats.html` też czytają całe kolekcje i rysują przez `innerHTML`. Admin po każdej zmianie czyta wszystko od nowa.
Lista tomów w adminie używa `orderBy('seriesId'), orderBy('volNumber')`, co wymaga indeksu złożonego.

## Worker skanera (`worker/`)

Moduły w `worker/src/`:

| Plik | Rola |
|---|---|
| `index.ts` | `handle()`: routing, kolejność kontroli, mapowanie błędów na kody HTTP. `deps` pozwala w testach podmienić weryfikację tokena i `fetch`. |
| `cors.ts` | Lista `ALLOWED_ORIGINS` i nagłówki CORS (tylko dla dokładnie pasującego originu). |
| `auth.ts` | `verifyOwner()`: Firebase ID token przez `jose` (RS256, klucze JWK Google securetoken, `iss`, `aud`, `exp`, `sub == OWNER_UID`). |
| `image.ts` | Typ z `Content-Type`, sygnatura bajtów, czytanie z limitem 2 MB, base64. |
| `mistral.ts` | Jedno zapytanie do `chat/completions` z `response_format: json_schema` (strict). |
| `result.ts` | Walidacja odpowiedzi modelu. Złe pola zamienia na `null`, a odpowiedź, która nie jest obiektem JSON, odrzuca. |

Kolejność w `handle()`: origin spoza listy → 403 bez CORS; ścieżka/metoda; `OPTIONS` → 204; **nagłówki
`Content-Length` (413) i `Content-Type` (415) przed tokenem** (nie zdradzają niczego, a duży plik odpada bez
weryfikacji); token (401/403); czytanie treści z limitem (413) i sprawdzenie sygnatury (415); Mistral (502).

Niezmienniki Workera:
- Nigdy nie logować tokenów, klucza, obrazów ani treści odpowiedzi Mistrala (w logach tylko kod HTTP).
- Odpowiedzi błędów są ogólne. Szczegóły zostają w kodzie statusu.
- `OWNER_UID` i `FIREBASE_PROJECT_ID` w `wrangler.toml` muszą się zgadzać z `firestore.rules` i konfiguracją w HTML.
- Klient nie dostaje surowej odpowiedzi modelu, tylko wynik `parseScanResult`. Dane z Workera to nadal dane
  z zewnątrz: przy integracji z panelem wstawiać je przez `textContent` albo escapowanie (AUDIT S2).

Jak dodać endpoint: nowa gałąź w `handle()` przed `/scan`, ta sama kolejność (CORS → auth → wejście), test w `worker/test/`.

## Model danych (Firestore)

**`series/{autoId}`**

| Pole | Typ | Uwagi |
|---|---|---|
| `name` | string | |
| `shortName` | string | napis na grzbiecie |
| `type` | `manga` / `light novel` / `manhwa` / `special` | w bazie obecnie bez `manhwa` |
| `lang` | `PL` / `EN` | |
| `publisher` | string | dowolny tekst, bez normalizacji |
| `order` | number | pozycja w regale po drag & drop; 999 przy dodaniu z admina |
| `bookcase` | number 0–2 | zapisywany tylko przez drag & drop w `index.html` |
| `spineColor`, `spineTextColor` | hex | |

**`volumes/{autoId}`**

| Pole | Typ | Uwagi |
|---|---|---|
| `seriesId` | string | ID dokumentu w `series` |
| `volNumber` | number | formularze używają `parseInt`. Tomy połówkowe są dziś zapisane jako ×10 (`65` = 6.5), patrz HANDOFF. |
| `width` | number (całkowite) | **ręcznie zmierzona grubość grzbietu w mm**, rysowana jako px (1 mm = 1 px) |
| `read` | bool | |
| `coverUrl` | string | pełny URL `https://whyfooo.github.io/moja-biblioteczka/covers/...` albo pusty |
| `note` | string | tylko po edycji tomu |

Kolejność na regale wyznaczają `series.bookcase` i `series.order`, a w obrębie serii `volNumber`. Numer półki nie jest
nigdzie zapisany, bo wynika z pakowania przy rysowaniu. Dokumenty nie mają wersji schematu.

## Niezmienniki (nie łamać)

- **Zapis do Firestore może tylko UID właściciela** (`firestore.rules`). Klient tego nie sprawdza (`isAdmin = !!user`), więc reguły to jedyna ochrona. Nie luzować ich i nie włączać rejestracji w Auth.
- **Odczyt `series` i `volumes` jest publiczny.** Wszystko, co jest w tych kolekcjach, jest jawne. Nie zapisywać tam niczego prywatnego.
- Każda seria musi mieć `order` (a tom `seriesId`), bo `orderBy` pomija dokumenty bez tego pola i znikają one z widoku.
- `seriesId` w tomach odwołuje się do ID dokumentów serii. Nie zmieniać ID istniejących dokumentów.
- `coverUrl` to pełne URL-e do `covers/` na GitHub Pages. Zmiana nazwy lub wielkości liter pliku okładki psuje link (Pages rozróżnia wielkość liter, Windows nie).
- `width` to prawdziwe pomiary. Nie nadpisywać ich wartościami domyślnymi ani szacunkami.
- Indeks `volumes: seriesId ↑, volNumber ↑` musi istnieć, inaczej zakładka „Tomy” w adminie nie wczyta się.
- Konfiguracja Firebase w trzech plikach HTML i w `scripts/backup.mjs` musi być identyczna.

## Pułapki

- Push na `main` od razu zmienia żywą stronę (GitHub Pages, bez builda i bez etapu pośredniego).
- Dane z bazy trafiają do `innerHTML` bez escapowania (AUDIT S2). Każde nowe pole tekstowe wstawiać przez `textContent` albo escapowanie.
- `width` w mm jest rysowane w px. Fizyczna półka ma ok. 750 mm, a kod przyjmuje 724.
- Domyślne grubości grzbietu (9/13) są w 5 miejscach i nie są spójne (AUDIT 3.2).
