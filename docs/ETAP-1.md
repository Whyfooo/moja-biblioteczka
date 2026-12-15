# Etap 1: bezpieczne renderowanie (XSS) i wspólny moduł

Specyfikacja z 15.12.2026. **Zaakceptowana i wdrożona lokalnie tego samego dnia.**
Różnica względem planu: `firebaseConfig` jest w osobnym `js/config.js`, a nie w `js/common.js`.
Numery linii dotyczą plików HTML z commita `83b5576` (od tamtej pory się nie zmieniły).

## Cel i granice

Dane z bazy przestają trafiać do HTML jako kod, a konfiguracja Firebase i stałe są w jednym miejscu.
Strona ma wyglądać i działać tak samo. Nieuniknione różnice są wypisane w sekcji 6.

Poza zakresem: błędy B1–B7, CSS, responsywność, wydajność, model danych. Bez nowych zależności, bez zapisów do Firestore,
Firebase zostaje w wersji 10.12.0 z CDN.

## Decyzje właściciela (15.12.2026)

Obie zgodnie z rekomendacją. Konfiguracja ma być w osobnym pliku bez importów.

1. **Dozwolone hosty okładek.** Rekomendacja: na razie tylko `whyfooo.github.io`. Wszystkie 130 okładek w kopii z 14.12.2026
   jest właśnie tam. `covers.openlibrary.org` dodamy razem z integracją Open Library. Jeśli wklejasz w panelu linki
   z innych stron, podaj je teraz, bo takie okładki przestaną się wyświetlać.
2. **`scripts/backup.mjs`.** Ma czwartą kopię konfiguracji Firebase. Rekomendacja: niech też bierze ją z `js/common.js`.
   Sprawdzę to uruchomieniem `npm run backup` (tylko odczyt z bazy). Alternatywa: skryptu nie ruszać.

## 1. Wspólny moduł

Jeden plik `js/common.js` nie wystarczy. Node nie importuje modułów z `https://`, więc plik z importem Firebase
nie dałby się testować. Stąd podział na trzy:

| Plik | Zawartość | Kto używa |
|---|---|---|
| `js/common.js` | Czysty JS: bez importów, DOM i sieci. Konfiguracja, stałe, escapowanie, walidacja. | wszystkie strony, testy, ewentualnie `backup.mjs` |
| `js/firebase.js` | `initializeApp`, `getFirestore`. Eksportuje `app`, `db` i potrzebne funkcje Firestore. | wszystkie strony |
| `js/auth.js` | `getAuth(app)`. Eksportuje `auth` i funkcje logowania. | `index.html`, `admin.html` |

`js/auth.js` jest osobno, bo `stats.html` nie ładuje dziś modułu Auth i tak ma zostać. Wersja 10.12.0 będzie wpisana
tylko w `js/`, a nie w każdym HTML-u.

Eksporty `js/common.js`:

| Nazwa | Działanie |
|---|---|
| `firebaseConfig` | Obecny obiekt, bez zmian. |
| `escapeHtml(value)` | Zamienia `&`, `<`, `>`, `"`, `'` na encje. `null` i `undefined` dają pusty tekst. |
| `escapeAttr(value)` | To samo działanie, osobna nazwa dla czytelności. Tylko do atrybutów w cudzysłowie. Nie wystarcza dla URL-i, `style` ani `on*`. |
| `COVER_HOSTS` | Lista dozwolonych hostów okładek. |
| `safeCoverUrl(value)` | Poprawny URL albo `null` (sekcja 2). |
| `safeColor(value, fallback)` | Przepuszcza tylko `#rrggbb`, w innym razie zwraca `fallback`. |
| `DEFAULT_SPINE_WIDTH` | `9` |
| `defaultSpineWidth(type)` | `13` dla `light novel`, w innym razie `9`. |
| `spineWidth(width, type)` | `width`, jeśli jest liczbą większą od 0, w innym razie wartość domyślna dla typu. |
| `docsToArray(snapshot)` | `snapshot.docs.map(d => ({id: d.id, ...d.data()}))`, dziś powtórzone 6 razy. |

### Domyślne grubości

| Miejsce | Dziś | Po zmianie |
|---|---|---|
| `index.html:427`, `:482` | `width` albo 9/13 według typu | `spineWidth(v.width, s.type)` |
| `admin.html:542` (zbiorczo) | 9/13 według typu | `defaultSpineWidth(type)` |
| `admin.html:584` (pojedynczo), `:714` (edycja) | zawsze 9, także dla light novel | `DEFAULT_SPINE_WIDTH` |

Ostatni wiersz to znana niespójność. Zostaje celowo, bo jej poprawienie zmienia zapisywane dane.

Na stronach zostają: stałe regałów (`SHELF_W` i inne, używa ich tylko `index.html`), mapy klas, kolorów i etykiet
(na każdej stronie inne) oraz formularze logowania (zachowują się różnie).

### Ścieżki na GitHub Pages

- Importy w HTML: `./js/common.js`. Adres liczy się od strony, więc wychodzi `/moja-biblioteczka/js/common.js`.
  Lokalnie działa tak samo. Importy zaczynające się od `/` są zabronione, bo na Pages wskazałyby zły katalog.
- Nazwy plików tylko małymi literami, bo Pages rozróżnia ich wielkość.
- Pages każe trzymać pliki w cache 10 minut (`max-age=600`). To wdrożenie jest bezpieczne: stary HTML nie potrzebuje
  `js/`, a nowy pobierze pliki pierwszy raz. Przy kolejnych nowy HTML może trafić na stary moduł, więc eksportów nie wolno
  usuwać ani przemianowywać bez zmiany adresu importu (np. `?v=2`). Dopiszę to do ARCHITECTURE.md.

## 2. Escapowanie i walidacja

| Dokąd trafia wartość | Zabezpieczenie |
|---|---|
| Tekst w szablonie HTML | `escapeHtml` |
| Atrybut w cudzysłowie | `escapeAttr` |
| `src`, `href`, `url()` w CSS | `safeCoverUrl`, a w szablonie dodatkowo `escapeAttr` |
| Kolor w `style` | `safeColor` |
| Szerokość w `style` | `spineWidth` (zawsze liczba) |
| `onclick` | Bez danych. Przycisk dostaje `data-action` i `data-id`, a kod szuka rekordu po ID. |

**`safeCoverUrl`** zwraca adres tylko wtedy, gdy wszystkie warunki są spełnione:

1. Wartość jest niepustym tekstem, który `new URL()` potrafi odczytać bez adresu bazowego (ścieżki względne odpadają).
2. Protokół to dokładnie `https:`. Odpadają `http:`, `javascript:`, `data:`, `blob:`, także zapisane wielkimi literami
   albo z ukrytym znakiem nowej linii.
3. Host z portem jest dokładnie na liście. Odpadają `whyfooo.github.io.evil.example`, `whyfooo.github.io@evil.example`
   i niestandardowe porty.
4. Nie ma w nim loginu ani hasła.

W wyniku znaki `'`, `(`, `)` i `\` są zakodowane procentowo. `new URL()` ich nie koduje, a apostrof pozwoliłby wyjść
z `url('…')`. Odrzucony adres działa jak brak okładki. W bazie nic się nie zmienia, a formularz edycji nadal pokazuje
oryginalną wartość, żeby dało się ją poprawić.

**Wpływ na obecne dane** (kopia z 14.12.2026): 130 ze 130 adresów okładek jest na dozwolonym hoście i po normalizacji wygląda
identycznie. Wszystkie kolory 103 serii mają format `#rrggbb`. Wszystkie 608 szerokości to liczby.

## 3. Miejsca do zmiany

„Nowe” oznacza miejsce, którego nie ma na liście S2 w AUDIT.

### `index.html`

| Linia | Dane | Zmiana |
|---|---|---|
| 485 | `spineColor`; nowe: `width` | `el.style.width` i `el.style.background` zamiast `cssText`; `safeColor`, `spineWidth` |
| 486 | `spineTextColor`, `shortName`/`name`; nowe: `volNumber` | `<span>` przez DOM: `textContent`, `style.color` z `safeColor` |
| 629 | `type`, `lang` | dwa `<span>` przez DOM, `textContent` |
| 663, 664, 670, 671 | nowe: `spineColor`, `spineTextColor` | `safeColor`. Skryptu się tędy nie wstrzyknie, ale `url(...)` mogłoby wczytać obcy obrazek. |
| 665–667 | `coverUrl`, `name`; nowe: `volNumber`, `coverUrl` w `url('…')` | `safeCoverUrl`, `<img>` przez DOM (`src`, `alt`) |
| 672 | `name`; nowe: `volNumber` | `<div>` przez DOM, teksty i dwa `<br>` |

### `admin.html`

Tabele zostają szablonami z escapowaniem. Dzięki temu powstaje ten sam HTML, a różnica w kodzie jest mała.

| Linia | Dane | Zmiana |
|---|---|---|
| 454–457 | `name`, `type`, `lang`, `publisher` | `escapeHtml` |
| 458 | `spineColor` w `style` i jako tekst | `safeColor` w `style`, `escapeHtml` w tekście |
| 459 | nowe: `order` | `escapeHtml` |
| 461, 462 | nowe: `id`; `name` w `onclick` | `data-action="edit-series"` / `"delete-series"`, `data-id` |
| 469 | nowe: `id`; `name` | `escapeAttr`, `escapeHtml` |
| 494 | `name` albo `seriesId` | `escapeHtml` |
| 495, 501 | nowe: `volNumber`, `width` | `escapeHtml` |
| 497 | nowe: `id`, `read` w `onclick` | `data-action="toggle-read"`, `data-id` |
| 502 | `coverUrl` w `href` | `safeCoverUrl` i `escapeAttr`; odrzucony adres daje „–” |
| 504, 505 | nowe: `id`, `volNumber`; `name` w `onclick` | `data-action="edit-volume"` / `"delete-volume"`, `data-id` |
| 683, 696 | nowe: `coverUrl` i wpisywany tekst w `img.src` | `safeCoverUrl`; odrzucony adres ukrywa podgląd |

Każda z dwóch tabel (`series-tbody`, `volumes-tbody`) dostaje jeden `addEventListener('click')`, podpięty raz. Odczytuje on
`data-action` i `data-id` klikniętego przycisku. Nazwa serii i numer tomu do okna potwierdzenia pochodzą z danych
w pamięci, a nie z HTML. `editSeries`, `deleteSeries`, `editVolume`, `deleteVolume` i `toggleRead` znikają z `window`.

### `stats.html`

| Linia | Dane | Zmiana |
|---|---|---|
| 253 | `lang` | `escapeHtml` |
| 291 | `spineColor` | `safeColor` |
| 292 | `name` w atrybucie i w tekście | `escapeAttr`, `escapeHtml` |

Linia 227 jest w AUDIT, ale nie wymaga zmiany: wstawia tylko etykiety i kolory zapisane w kodzie.
W 254–255 i 293–295 są liczby policzone przez stronę i kolory z kodu.

### Co zostaje bez zmian

- `innerHTML` ze stałym tekstem: `index.html:403, 409`, `admin.html:450, 490`, `stats.html:210, 239, 285`.
- Miejsca już bezpieczne, czyli `textContent`, `.value` i `confirm()`, np. `index.html:626–650`, `admin.html:606, 615, 630–636`.
- Stałe `onclick` w HTML (zakładki, filtry, logowanie). Nie zawierają danych.

## 4. Testy

`test/common.test.mjs`, wbudowany `node:test`, uruchamiane przez nowy skrypt `npm test`. Wszystkie dane zmyślone.

- **Escapowanie:** `<script>alert(1)</script>`, `<img src=x onerror=alert(1)>`, `"><svg onload=alert(1)>`,
  `" onmouseover="alert(1)`, `');alert(1);//`, `</option></select><script>…`. Do tego tekst już zawierający encje
  (`&amp;` → `&amp;amp;`), polskie znaki i emoji bez zmian, liczby, `0`, `null`, `undefined`.
- **URL, odrzucane:** `javascript:alert(1)`, `JaVaScRiPt:…`, `java\nscript:…`, spacja na początku, `data:text/html,…`,
  `data:image/svg+xml,…`, `blob:`, `file:`, `http://`, `//host/x`, `covers/x.webp`, obcy host, host jako przedrostek
  i jako login, inny port, pusty tekst, wartość niebędąca tekstem.
- **URL, przyjmowane:** adres w obecnym formacie bez zmian, także z `.WEBP`; `'`, `"`, `(`, `)` i `\` w adresie są zakodowane.
- **Kolor:** `#4a7a5a` i `#4A7A5A` przechodzą. `red`, `#fff`, `url(https://…)`, `#000;background:url(…)`, `#000"><script>` i `undefined` nie.
- **Grubości:** domyślne dla każdego typu, `0`, `NaN`, ujemne, tekst z wstrzykniętym CSS.
- **Strażnik na pliki HTML:** test czyta trzy strony i pilnuje, że żaden atrybut `on*` nie zawiera `${`, a konfiguracja
  Firebase nie wróciła do HTML. Nie wykryje każdego pominiętego escapowania, więc nie zastępuje przeglądu.

### Porównanie przed i po

Poza testami w repo sprawdzę strony w Firefoksie bez okna (jest już zainstalowany), na osobnym, tymczasowym profilu.
Kopie stron w `tmp/` dostaną zamiast Firebase atrapę, więc nic nie trafi do bazy, a panel admina da się otworzyć bez logowania.

1. **Dane z kopii zapasowej:** porównanie HTML i zrzutów ekranu starej i nowej wersji trzech stron. Dozwolone są tylko różnice
   z sekcji 6 i zamiana `onclick` na `data-*`.
2. **Zmyślone dane z ładunkami XSS** w każdym polu: żaden skrypt nie może się wykonać. Stara wersja musi na tym samym zestawie
   polec, bo inaczej test niczego nie dowodzi.

Logowania, zapisów i prawdziwego przeciągania to nie obejmuje. Zostają w sekcji 5.

## 5. Sprawdzenie ręczne (właściciel)

Najpierw lokalnie przez Live Server (port 5500), a po pushu pierwsze trzy punkty jeszcze raz na żywej stronie.
Na każdej stronie otwórz konsolę (F12): nie powinno być czerwonych błędów.

Lokalna strona używa **produkcyjnej bazy**. Punkty oznaczone ✎ zapisują dane, więc najpierw zrób `npm run backup`.

**`index.html`, bez logowania**
1. Regały, kolory i napisy na grzbietach wyglądają jak dotąd. Liczniki: 103 serie, 608 tomów (o ile nic nie dodałeś).
2. Kliknij tom z okładką i tom bez okładki. Sprawdź „Spice & Wolf” (znak `&`) i „Destroy All Humans” (apostrof).
3. Strzałki w popupie, klawisze ← → i Esc, zamknięcie kliknięciem w tło.
4. Każdy filtr. Wyszukiwanie „wolf” i czyszczenie krzyżykiem.

**`index.html`, po zalogowaniu**

5. Złe hasło daje komunikat, dobre włącza tryb admina.
6. ✎ Przeciągnij serię za inną i z powrotem. Ma się pojawić „Zapisano ✓”. Znane błędy pozycji (B2) nadal występują.
7. „Panel admina” i „Wyloguj” działają.

**`admin.html`**

8. Tabele serii i tomów się wczytują, filtr serii działa, link „Podgląd” otwiera okładkę.
9. „Edytuj” przy serii i tomie otwiera okno z właściwymi danymi. Zamknij przez „Anuluj”.
10. „Usuń” przy serii i tomie pokazuje pytanie z właściwą nazwą. **Kliknij „Anuluj”.** Sprawdź też tom „Destroy All Humans”.
11. ✎ Przełącz „Przeczytane” na jednym tomie i przełącz z powrotem.
12. ✎ Otwórz edycję tomu z okładką (widać podgląd) i zapisz bez zmian. Pusta szerokość zapisałaby się jako 9, więc jej nie czyść.
13. ✎ Dodaj serię „TEST”, do niej tomy `1-2` zbiorczo i tom 3 pojedynczo. Potem usuń **najpierw trzy tomy, na końcu serię**.

**`stats.html`**

14. Pierścień, paski typów i języków, lista serii, sortowanie i filtr.

## 6. Świadome różnice w działaniu

1. **Okładka spoza listy hostów** nie wyświetli się, a w tabeli będzie „–”. Dziś nie ma takich okładek. Panel nadal pozwoli
   zapisać taki adres i nie ostrzeże.
2. **Podgląd w edycji tomu** pojawi się dopiero przy poprawnym adresie. Dziś podczas pisania widać ikonę zepsutego obrazka.
3. **„Usuń” przy tomie z apostrofem w nazwie serii zacznie działać.** Dziś apostrof psuje kod przycisku i kliknięcie nic nie robi.
   Dotyczy to jednego tomu („Destroy All Humans. They Can't Be Regenerated.”). To ten sam błąd co XSS, więc nie da się go zostawić.
4. **Strona otwarta dwuklikiem z dysku (`file://`) przestanie działać**, bo przeglądarki blokują wtedy importy plików lokalnych.
   Potrzebny jest lokalny serwer, np. Live Server.
5. **Uszkodzone dane** wyglądają inaczej: brak pola daje pusty tekst zamiast „undefined”, a zły kolor daje brak tła. W kopii takich danych nie ma.

Wersja zostaje v1.6, bo nie ma zmian wyglądu ani nowych funkcji.

## 7. Kolejność commitów

1. `js/common.js`, testy, `npm test`.
2. `js/firebase.js`, `js/auth.js`, podłączenie trzech stron, stałe grubości (i `backup.mjs`, jeśli się zgodzisz).
3. `index.html`: miejsca z sekcji 3.
4. `admin.html`: miejsca z sekcji 3 i obsługa kliknięć.
5. `stats.html`: miejsca z sekcji 3, strażnik na pliki HTML.
6. Porównanie przed i po, potem ARCHITECTURE.md, HANDOFF.md i CLAUDE.md (komenda testów, konwencja escapowania).

Kroki 1–5 przechodzą testy przed commitem. Bez `git push`. Ponieważ push to deploy, wypchnij całość naraz po sprawdzeniu lokalnym.

## 8. Propozycje na później (nie robię teraz)

- **Rozmyte tło okładki w popupie nigdy się nie pokazuje.** `index.html:667` ustawia obrazek, a linia 668 (`background = ''`)
  od razu go kasuje. Zostawiam tę kolejność, bo naprawa zmieniłaby wygląd.
- Ostrzeżenie w panelu przy zapisie okładki z niedozwolonego hosta (razem z B4).
- Zamiana stałych `onclick` na `addEventListener`, a potem nagłówek CSP w `<meta>` jako druga linia obrony.
- Walidacja formatu danych w `firestore.rules` (S3).
- Wspólny arkusz CSS (Q1).
- Wydzielenie pakowania półek do czystej funkcji (Q2).
