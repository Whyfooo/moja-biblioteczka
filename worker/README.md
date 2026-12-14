# Worker: skaner okładek (Mistral)

Cloudflare Worker `moja-biblioteczka-scan`. Przyjmuje zdjęcie okładki od zalogowanego właściciela, wysyła je
do modelu wizyjnego Mistrala i zwraca rozpoznane dane. Strona go jeszcze nie używa (integracja z panelem to osobny etap).

## API

`POST /scan`

- Nagłówki: `Authorization: Bearer <Firebase ID token właściciela>`, `Content-Type: image/jpeg | image/png | image/webp`.
- Treść: surowe bajty obrazu (nie multipart, nie base64), maks. 2 MB.
- Odpowiedź 200: `{ "title": string|null, "volume": number|null, "publisher": string|null, "isbn": string|null, "confidence": number|null }`.
  `volume` może być połówką (10.5). `isbn` to same cyfry (i ewentualnie `X`) z poprawną sumą kontrolną. `confidence` to wartość 0–1.
- Błędy (`{ "error": "..." }` bez szczegółów): 401 brak lub zły token, 403 token innego użytkownika albo origin spoza listy,
  404/405 inna ścieżka lub metoda, 413 za duży plik, 415 zły typ lub bajty niezgodne z typem, 500 brak klucza, 502 błąd Mistrala.

Przykład z przeglądarki (strona z dozwolonego originu):

```js
const res = await fetch(WORKER_URL + "/scan", {
  method: "POST",
  headers: { Authorization: "Bearer " + await auth.currentUser.getIdToken(), "Content-Type": file.type },
  body: file,
});
```

## Konfiguracja

| Nazwa | Gdzie | Uwagi |
|---|---|---|
| `MISTRAL_API_KEY` | sekret: `npx wrangler secret put MISTRAL_API_KEY`, lokalnie `worker/.dev.vars` | nigdy w repo |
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
Tokenu nie wklejaj do czatu, plików ani zgłoszeń.
