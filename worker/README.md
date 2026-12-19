# Worker: skaner okładek (Mistral) i dane z Biblioteki Narodowej

Cloudflare Worker `moja-biblioteczka-scan`, tylko dla zalogowanego właściciela. `/scan` odczytuje zdjęcie okładki modelem
wizyjnym Mistrala, `/lookup` pobiera dane książki z Biblioteki Narodowej (BN) i wskazuje ISBN tomu, `/series` zwraca rekordy całej serii, a `/images` zapisuje obrazy w repo obrazów.
Używa go `scan.html` (przez `js/scanapi.js`).

## API

Wspólne: nagłówek `Authorization: Bearer <Firebase ID token właściciela>`, błędy jako `{ "error": "..." }` bez szczegółów.

| Kod | Kiedy |
|---|---|
| 400 | `/lookup`, `/series`: zły JSON, zła liczba numerów (`/lookup`: 1–5), numer ze złą sumą kontrolną |
| 401 / 403 | brak lub zły token / token innego użytkownika albo origin spoza listy |
| 404 / 405 | inna ścieżka / metoda |
| 429 | `/images`: GitHub każe zwolnić, `retryAfter` to liczba sekund |
| 413 / 415 | za duża treść / zły typ (w `/scan` także bajty niezgodne z typem) |
| 500 | `/scan`: brak klucza Mistrala; `/images`: brak `GITHUB_TOKEN` lub `IMAGE_REPO` |
| 502 | błąd lub timeout Mistrala (30 s) albo BN (10 s); `/images`: `storage unavailable` (GitHub nie działa) lub `storage refused` (zły albo wygasły token, brak dostępu do repo) |

`POST /scan`

- Nagłówek `Content-Type: image/jpeg | image/png | image/webp`.
- Treść: surowe bajty obrazu (nie multipart, nie base64), maks. 2 MB.
- Odpowiedź 200:

| Pole | Znaczenie |
|---|---|
| `title`, `publisher` | tekst albo `null` |
| `author` | autor i rysownik po przecinku albo `null`. Gdy model poda autora także jako tytuł, `title` to `null` |
| `volume` | liczba, także połówka (10.5), albo `null` |
| `isbns` | wszystkie poprawne ISBN-y ze zdjęcia: 13 cyfr, bez powtórzeń, najwyżej 5. Tylko prefiks 978/979, ISBN-10 jest zamieniany na 13 |
| `isbnsRead` | ile różnych numerów odczytał model, razem z błędnymi („odczytano 3, poprawne 2”) |
| `barcodeIsbn` | numer spod kodu kreskowego według modelu albo `null`. Tylko wskazówka |
| `confidence` | 0–1 albo `null` |

Przykład z przeglądarki (strona z dozwolonego originu):

```js
const res = await fetch(WORKER_URL + "/scan", {
  method: "POST",
  headers: { Authorization: "Bearer " + await auth.currentUser.getIdToken(), "Content-Type": file.type },
  body: file,
});
```

`POST /lookup`

- Nagłówek `Content-Type: application/json`, treść do 1 KB: `{ "isbns": ["9788365229878", "9788365229939"], "barcodeIsbn": "9788365229939" }`.
  Od 1 do 5 poprawnych numerów, `barcodeIsbn` jest opcjonalne. Pustej listy ze skanu nie wysyłać, bo to 400.
- Odpowiedź 200:

```json
{ "chosen": "9788365229939", "reason": "single-volume",
  "results": [
    { "isbn": "9788365229878", "kind": "series", "record": { "series": "Zerowa Maria i puste pudełko", "publisher": "Waneko" } },
    { "isbn": "9788365229939", "kind": "volume", "record": {
        "series": "Zerowa Maria i puste pudełko", "volume": 6, "volumeTitle": null, "publisher": "Waneko",
        "year": 2016, "pages": 162, "heightMm": 200, "heightSource": "bn",
        "relatedIsbns": [{ "isbn": "9788365229878", "series": true }] } } ] }
```

- `kind`: `volume` (tom z numerem), `series` (ISBN całej serii), `unnumbered` (rekord bez numeru tomu),
  `shared` (ISBN jednego tomu, który BN przez pomyłkę wpisuje też przy innych; `record` ma `series`, `publisher` i `relatedIsbns`), `none` (nie ma w BN, `record` to `null`).
- `heightMm` pochodzi z pełnych centymetrów, więc to przybliżenie (`heightSource: "bn"`). Każde pole rekordu poza `heightSource` może być `null`, gdy BN go nie ma albo zapis jest nietypowy.
- `relatedIsbns` (rekordy `volume` i `unnumbered`): pozostałe ISBN-y z rekordów tego tomu, najwyżej 10, zwykle ISBN serii. `series: true` znaczy, że BN
  opisuje numer jako „seria” lub „całość”. Przy `false` nie wiadomo, czym jest: trzeba o niego zapytać `/lookup` i sprawdzić, czy `kind` to `series`.
- `chosen` to propozycja do zatwierdzenia w panelu. Znaczenie `reason`:

| `reason` | `chosen` | Sytuacja |
|---|---|---|
| `single-volume` | jest | dokładnie jeden ISBN tomu |
| `single-unnumbered` | jest | brak numeru tomu, jeden rekord `unnumbered`; numer wpisać ręcznie |
| `barcode` | jest | kilka ISBN-ów tego samego rekordu, rozstrzygnął kod kreskowy |
| `same-record` | `null` | jak wyżej, ale bez wskazówki |
| `different-books` | `null` | ISBN-y różnych książek, panel musi zapytać |
| `series-only` | `null` | tylko ISBN serii albo `shared`, ewentualnie obok numerów nieznanych BN (np. świeża premiera) |
| `not-found` | `null` | BN nie zna żadnego numeru |

`POST /series`

- Nagłówek `Content-Type: application/json`, treść do 1 KB: `{ "isbn": "9788380969223", "since": "1000007928889" }`.
  `isbn` to ISBN całej serii, `since` (opcjonalne) to `next` z poprzedniej odpowiedzi.
- Odpowiedź 200, najwyżej 40 rekordów BN:

```json
{ "records": [{ "volume": 22, "volumeTitle": null, "year": 2026, "pages": 192, "heightMm": 200,
                "isbns": [{ "isbn": "9788383894959", "series": false }, { "isbn": "9788380969223", "series": true }] }],
  "next": "1000007928889" }
```

- `next: null` oznacza ostatnią porcję. Jeden tom może mieć kilka rekordów, także w różnych porcjach. Listę tomów składa strona (`js/serieslist.js`).
- Porcje są dlatego, że darmowy plan Cloudflare daje 10 ms procesora na zapytanie, a odczyt 81 rekordów (Jujutsu Kaisen) zajmuje ok. 8 ms.

`POST /images`, z `?dry=1` bez zapisu

- Nagłówek `Content-Type: multipart/form-data`, od 1 do 20 plików, razem do 2 MB. Pole nazywa się `spine.<ID tomu>` albo `cover.<ID tomu>`.
- Tylko nieruchome WebP bez EXIF i XMP. Grzbiet: do 150 KB i 1000 × 800 px. Okładka: do 500 KB i 640 × 960 px.
- Jeden zły plik odrzuca całą paczkę: 400 z `{ "error", "file" }`.
- Odpowiedź 200: `{ "dry": false, "committed": true, "files": [{ "name": "spine.<ID>", "url": "https://biblioteczka-obrazy.github.io/obrazy/spines/<ID>-<skrót>.webp" }] }`.
- Cała paczka to jeden commit (Git Data API). `committed: false` znaczy, że repo miało już te pliki, więc ponowienie jest bezpieczne.
- Nazwa zawiera skrót treści, więc podmiana to zawsze nowy plik, a stary zostaje. Plik jest widoczny na Pages dopiero po przebiegu Actions.
- `dry=1` sprawdza pliki i odczyt repo. Prawa do zapisu potwierdza dopiero prawdziwy zapis.

## Konfiguracja

| Nazwa | Gdzie | Uwagi |
|---|---|---|
| `MISTRAL_API_KEY` | sekret: `npx wrangler secret put MISTRAL_API_KEY`, lokalnie `worker/.dev.vars` | nigdy w repo |
| `GITHUB_TOKEN` | sekret: `npx wrangler secret put GITHUB_TOKEN` | token fine-grained: tylko repo obrazów, tylko „Contents: Read and write”. Kroki w `docs/ETAP-5.md` |
| `IMAGE_REPO` | `wrangler.toml` | `właściciel/nazwa` repo obrazów |
| `FIREBASE_PROJECT_ID` | `wrangler.toml` | `moja-biblioteczka-baa77`, jak w `index.html` |
| `OWNER_UID` | `wrangler.toml` | ten sam UID co w `firestore.rules` |
| `ALLOWED_ORIGINS` | `wrangler.toml` | lista po przecinku, dokładne dopasowanie |
| `MISTRAL_MODEL` | `wrangler.toml` | `ministral-14b-2512` (stan dokumentacji Mistrala z 14.12.2026) |

## Komendy (w `worker/`)

- `npm install`: zależności (przypięte, lockfile w repo).
- `npm test`: testy `node:test` (Node ≥ 23, uruchamia `.ts` bez kompilacji). Bez sieci.
- `npm run typecheck`: `wrangler types` + `tsc --noEmit`.
- `npm run dev`: lokalny serwer `http://127.0.0.1:8787` (wymaga `.dev.vars` tylko do prawdziwego skanu).

## Jak zdobyć własny ID token (do testu ręcznego)

1. Otwórz `admin.html` (żywą stronę albo lokalną) i zaloguj się.
2. W konsoli przeglądarki (F12 → Console) wpisz:
   ```js
   const { getAuth } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js");
   copy(await getAuth().currentUser.getIdToken());
   ```
   `copy()` (Chrome/Edge) wkłada token do schowka i nie wypisuje go w konsoli. Token ważny jest godzinę.
3. Test (PowerShell, w folderze ze zdjęciem; `$t` = wklejony token):
   ```powershell
   $t = Get-Clipboard
   curl.exe -i -X POST http://127.0.0.1:8787/scan -H "Authorization: Bearer $t" -H "Content-Type: image/jpeg" --data-binary "@okladka.jpg"
   ```
4. Skan i dane z BN razem (PowerShell, główny katalog repo, token w schowku, w drugim oknie `npm run dev`):
   ```powershell
   $u = "http://127.0.0.1:8787"   # po deployu: adres workers.dev
   $h = @{ Authorization = "Bearer $(Get-Clipboard)" }
   $s = Invoke-RestMethod "$u/scan" -Method Post -Headers $h -ContentType "image/png" -InFile tmp\zerowa-maria-6.png
   $s | ConvertTo-Json
   $b = @{ isbns = @($s.isbns); barcodeIsbn = $s.barcodeIsbn } | ConvertTo-Json
   Invoke-RestMethod "$u/lookup" -Method Post -Headers $h -ContentType "application/json" -Body $b | ConvertTo-Json -Depth 5
   ```
   Oczekiwane dla „Zerowej Marii” 6: `chosen` = `9788365229939`, `volume` = 6.

Tokenu nie wklejaj do czatu, plików ani zgłoszeń.
