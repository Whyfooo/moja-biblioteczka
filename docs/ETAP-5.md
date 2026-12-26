# Etap 5: obrazy (grzbiety ze zdjęć, okładki)

**Status (19.12.2026):** 5a (v1.15) wdrożony, przetestowany i zamknięty; wyniki prawdziwego zapisu w HANDOFF.md, „Etap 5a”. Wyniki pomiarów są w 5d, przy „Bramce”. 5b (v1.16) wdrożony, przetestowany i zamknięty; wyniki w HANDOFF.md, „Etap 5b”. 5c (v1.17) wypchnięty, testy właściciela w toku (stan na 26.12.2026); pierwszy rząd i propozycje do decyzji są w 5d.

## Kontekst

Regał rysuje dziś kolorowe prostokąty, a 486 z 616 tomów nie ma okładki. Po tym etapie regał pokazuje prawdziwe grzbiety, popupy okładki, a przyszły planer dostaje wysokości serii. Z telefonu nie da się zrobić commita, więc obrazy zapisuje Worker.

**Twoje decyzje (19.12.2026):**
1. Obrazy w **osobnym repo osobnej organizacji**, czyli pod innym originem niż strona.
2. Regał w **prawdziwych proporcjach**: 1 px = 1 mm także w pionie.
3. **Zdjęcie całego rzędu** jako osobny etap, z ręcznymi liniami podziału.
4. **Linijka jest głównym źródłem wysokości**, zdjęcia podpowiadają i kontrolują pomiary.
5. **Kolejka na telefonie**, jeden commit na paczkę, publikacja przez GitHub Actions.

## Podział na etapy

Każdy etap ma osobne testy, wersję, push i STOP. Następny zaczynam dopiero po Twoich testach.

| Etap | Co daje | Deploy Workera |
|---|---|---|
| **5a** (v1.15) | Repo obrazów, `POST /images`, zdjęcie jednego grzbietu, prostowanie, kolejka, podmiana | tak |
| **5b** (v1.16) | Regał w prawdziwych proporcjach, z obrazami, także na telefonie | nie |
| **5c** (v1.17) | Zdjęcie rzędu tomów | nie |
| **5d** (v1.18) | Wysokości serii, kontrola pomiarów, grubość nowych tomów | nie |
| **5e** (v1.19) | Okładki: Open Library i własne zdjęcie | nie |

**Z fotografowaniem całej kolekcji poczekaj do 5c.** Do testów 5a i 5b wystarczy ok. 15 tomów.

## Co wyszło przy sprawdzaniu

- **Dane (kopia z 18.12, 20:12):** 616 tomów, 615 ze zmierzoną grubością, wszystkie w pełnych mm. Suma 8361 mm, mediana 11 mm. Wysokość ma 8 ze 103 serii, wszystkie z BN, żadna z linijki.
- **GitHub Pages** ([limity](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)): miękki limit 10 publikacji na godzinę **nie dotyczy własnego workflow GitHub Actions**. Poza tym 1 GB na stronę i 100 GB transferu miesięcznie. Pliki leżą w cache 10 minut.
- **GitHub API** ([limity](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)): najwyżej 80 zapytań tworzących treść na minutę i 500 na godzinę.
- **Organizacja a Pages:** darmowa może publikować publiczne repo. Publikowanie przez członków da się w ustawieniach wyłączyć, więc trzeba to sprawdzić.
- **Organizacja a tokeny** ([zasady](https://docs.github.com/en/organizations/managing-programmatic-access-to-your-organization/setting-a-personal-access-token-policy-for-your-organization)): tokeny fine-grained są domyślnie dozwolone, ważne najwyżej 366 dni. Wymagają zatwierdzenia, ale **token właściciela organizacji zatwierdza się sam**.
- **Open Library:** w próbce 12 tomów dla 9 znalazł się wynik z numerem i okładką, ale nie każdy był właściwy. Dla „Classroom of the Elite” 2 pierwszy był „Year 2, Novel 1”. Brakło Chainsaw Mana 7, Call of the Night 5 i Made in Abyss 4. Wybór musi więc być ręczny.

## Dane (nadal v2, bez migracji)

Nowe pola są opcjonalne, tak jak `seriesIsbns`. Starsza strona je ignoruje, a edycja w panelu ich nie kasuje.

| Pole | Gdzie | Znaczenie |
|---|---|---|
| `spineUrl` | tom | pełny adres obrazu, jak `coverUrl`; brak = kolorowy prostokąt |
| `spineRatio` | tom | zmierzona wysokość / szerokość grzbietu, przed zaokrągleniem do pikseli; w rzędzie tylko przy ręcznie ustawionych liniach (5c) |
| `spineRatioFrom` | tom | skąd jest `spineRatio`: `single` (jeden grzbiet) albo `row` (rząd). Brak pola = `single` (tomy z 5a) |
| `titleEn` | seria | angielski tytuł do szukania okładek (5e) |
| `sources.*` = `photo` | seria, tom | nowe źródło dla `heightMm` i `spineMm` |

- **Nazwa pliku:** `spines/<ID tomu>-<skrót treści>.webp`, tak samo `covers/`. Nadaje ją Worker: ID przechodzi wzór `^[A-Za-z0-9]{20}$`, a skrót to 12 znaków SHA-256.
- **Skrót zastępuje wersję do omijania cache.** Sam dopisek `?v=2` mógłby po podmianie zapamiętać stary obraz pod nowym adresem. Nowa treść to nowy plik, więc Worker nigdy niczego nie nadpisuje, a ponowienie jest bezpieczne.
- **Zgoda na podmianę** jest na telefonie („było / będzie”). Transakcja sprawdza, czy w bazie nadal jest obraz pokazany jako „było”. Jeśli nie, tom zostaje w kolejce z pytaniem.
- Stare pliki zostają w repo. „Usuń zdjęcie” czyści tylko pola tomu.

## Rozmiary

| Obraz | Wymiary | Jeden plik | Całość |
|---|---|---|---|
| Grzbiet | 800 px wysokości, szerokość z proporcji (11 mm to ok. 46 px) | ok. 10–15 KB | **6–9 MB** |
| Okładka | do 640 × 960 px (2× popup) | ok. 130 KB | 486 brakujących: **ok. 65 MB** |

To szacunek z 0,21 bajta na piksel w obecnych okładkach; sprawdzę go na pierwszych zdjęciach. Razem ok. 75 MB, a podmiany dokładają się do historii. Obecne `covers/` (35 MB) zostają w repo strony.

## Adresy obrazów

- **Host:** `https://biblioteczka-obrazy.github.io/obrazy/`. 19.12.2026 pod adresem `github.com/biblioteczka-obrazy` nic nie było, ale czy nazwa jest wolna, pokaże dopiero zakładanie. Inna nazwa zmienia tylko konfigurację.
- **`js/imageurl.js`** przyjmuje wyłącznie `https`, ten host, ścieżkę `/obrazy/(spines|covers)/<20 znaków>-<12 znaków hex>.webp`, bez parametrów. `spineUrl` przechodzi tylko tędy.
- **`COVER_HOSTS`** dostaje nowy host obok `whyfooo.github.io`, bo 130 obecnych okładek zostaje na miejscu.
- **Adres zapasowy** to ten sam plik na `raw.githubusercontent.com/biblioteczka-obrazy/obrazy/main/…`. Używa go tylko telefon, który wysłał obraz, i tylko w stanie „wysłane”, najdłużej 30 minut. Nie trafia do bazy ani na regał u innych; oni przez chwilę widzą kolorowy prostokąt.

## Kolejka na telefonie i publikacja

```
┌──────────────────────────────┐
│ Zdjęcia: 14                  │
│ ● w kolejce    5  [Wyślij]   │
│ ◐ wysłane      7  publikuję… │
│ ✓ opublikowane 2             │
│ ! Berserk 3: zmieniony w tle │
└──────────────────────────────┘
```

| Stan | Znaczenie | Co widać na tym telefonie |
|---|---|---|
| **w kolejce** | obraz leży w pamięci przeglądarki (IndexedDB), przeżywa zamknięcie strony | obraz z kolejki |
| **wysłane** | commit zrobiony, adres zapisany w Firestore | obraz z adresu zapasowego |
| **opublikowane** | telefon sprawdził, że plik jest na Pages | obraz z Pages, wpis znika |

- **Wysyłka** rusza po 12 obrazach, po minucie bez nowego zdjęcia albo po „Wyślij”. Strona musi być otwarta; niewysłane rusza przy następnym otwarciu skanera.
- **Kolejność:** paczka → jeden commit → jedna transakcja Firestore na całą paczkę. Zmieniony w tle tom nie blokuje reszty, tylko czeka na Twoją decyzję.
- Brak sieci, limit GitHuba albo błąd zostawia zdjęcia w kolejce z powodem i przyciskiem „Ponów”.
- Po 15 minutach w stanie „wysłane” skaner mówi, że publikacja się opóźnia, i daje link do zakładki Actions.
- Wyczyszczenie danych przeglądarki kasuje niewysłane zdjęcia, więc licznik jest zawsze widoczny w skanerze.
- Tryb próbny ma osobną kolejkę w pamięci i nigdy nic nie wysyła do zapisu.

**Trwałość pamięci:** przy pierwszym dodaniu zdjęcia do kolejki skaner woła `navigator.storage.persist()`, a przy każdym otwarciu sprawdza `persisted()`. Pod licznikiem widać stan:
- „Pamięć trwała”: przeglądarka sama nie usunie kolejki.
- „Pamięć może zostać wyczyszczona”: przeglądarka odmówiła albo nie ma tej funkcji. Kolejka działa dalej, a skaner radzi wysłać zdjęcia przed zamknięciem strony.

Nawet trwałą pamięć kasuje ręczne wyczyszczenie danych strony.

**Workflow w repo obrazów:** push na `main` kopiuje do pustego katalogu publikacji **wyłącznie zwykłe pliki `spines/*.webp` i `covers/*.webp`** i publikuje tylko ten katalog. README, HTML, podfoldery, dowiązania i wszystko inne zostaje poza Pages. Dopóki nie ma żadnego obrazu, przebieg kończy się bez publikacji.

Workflow ma `concurrency` i `cancel-in-progress: false`. Trwająca publikacja kończy się normalnie, a nowsza paczka zastępuje oczekujący przebieg. Każda publikacja zawiera wszystko, więc pominięty przebieg niczego nie gubi. Gotową treść dostaniesz w `docs/obrazy-pages.yml`. Token nie ma uprawnienia „Workflows”, więc nie może zmienić tego pliku; potwierdzi to test w 5a.

## Worker: `POST /images`

Jedna paczka: `multipart/form-data`, do 20 plików WebP nazwanych `spine.<ID>` lub `cover.<ID>`, razem do 2 MB. Odpowiedź: adres każdego pliku i czy powstał commit. Dopisek `?dry=1` wyłącza zapis.

**Jeden commit przez Git Data API warto zrobić od razu w 5a:**
- **Publikacja:** przy Actions limit 10 na godzinę znika, ale 12 osobnych commitów to i tak do 12 uruchomień, z których część zastąpią nowsze.
- **Wszystko albo nic:** paczka jest cała w repo albo wcale, co upraszcza kolejkę.
- **Zapytania:** 12 plików to ok. 17 zapytań z 50 dozwolonych w darmowym planie. Pliki wysyłam po kolei.
- **Procesor:** grzbiety z rzędu to ok. 150 KB, a `/scan` koduje dziś do 2 MB. Spodziewam się zapasu w limicie 10 ms, ale potwierdzi to test na produkcji. W razie błędu zmniejszam paczkę.
- **Limit 500 zapytań na godzinę:** paczka 12 tomów tworzy 15 obiektów, więc mieści się ok. 33 paczek (400 tomów) na godzinę. Pojedyncze zdjęcia po kilka w paczce zużywają więcej. Po odmowie kolejka czeka tyle, ile każe GitHub.

Szczegóły:
- Nowy wpis w `ENDPOINTS` (`worker/src/index.ts`), więc origin, CORS, token Firebase, Twój UID i limit treści sprawdza wspólne `handle()`. Nowe pliki: `worker/src/store.ts` (walidacja, nazwy) i `worker/src/github.ts` (API). Używam istniejących `matchesSignature`, `toBase64` i `UpstreamError`.
- **Walidacja każdego pliku:** typ, sygnatura i wymiary z nagłówka WebP, limit 150 KB dla grzbietu i 500 KB dla okładki. Plik z EXIF lub XMP jest odrzucany, bo repo jest publiczne. Jeden zły plik odrzuca paczkę i Worker mówi który.
- **Ponowienie:** gdy repo ma już te same pliki, nowego commita nie ma. Gdy ktoś zmienił `main` w trakcie, najwyżej 2 ponowienia, nigdy z wymuszeniem.
- **Błędy:** 400, 413, 415; 429 z czasem oczekiwania; 502 z rozróżnieniem „GitHub nie działa” i „GitHub odrzucił token”.
- Autor commita to neutralna nazwa i adres `noreply`. Tokena i obrazów nie loguję.
- `wrangler.toml`: `IMAGE_REPO = "biblioteczka-obrazy/obrazy"`. Sekret: `GITHUB_TOKEN`.

### Co robisz ręcznie (raz, przed testami 5a)

1. **Organizacja:** GitHub → `+` → New organization → plan **Free** → nazwa `biblioteczka-obrazy`, właściciel: Twoje konto. Nikogo nie zapraszaj.
2. **Repo:** w organizacji New repository → `obrazy`, **Public**, z plikiem README.
3. **Pages:** repo → Settings → Pages → Source: **GitHub Actions**. Jeśli opcji nie ma: ustawienia organizacji → Member privileges → Pages creation → **Public**.
4. **Workflow:** repo → Add file → Create new file → `.github/workflows/pages.yml`, treść z `docs/obrazy-pages.yml`. W zakładce Actions ma się pojawić zielony przebieg (jeszcze bez publikacji, bo nie ma obrazów).
5. **Token:** Twój profil → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token:
   - **Resource owner: `biblioteczka-obrazy`** (nie Twoje konto)
   - Expiration: do 366 dni, z przypomnieniem w kalendarzu
   - Repository access: **Only select repositories** → `obrazy`
   - Permissions → Repository → **Contents: Read and write** (Metadata: Read doda się samo), nic więcej
6. **Zatwierdzenie:** jako właściciel organizacji masz je automatycznie. Sprawdź w ustawieniach organizacji → Personal access tokens, że token jest aktywny. Jeśli czeka w Pending requests, kliknij Approve.
7. **Sekret:** w terminalu, w `worker/`: `npx wrangler secret put GITHUB_TOKEN`. Token wklej **dopiero na pytanie programu**, nigdy w samym poleceniu, czacie ani pliku.
8. `npx wrangler deploy`.
9. **Kopia obrazów:** poza folderem strony `git clone https://github.com/biblioteczka-obrazy/obrazy.git`.

Gdy token wycieknie: usuń go na GitHubie i powtórz kroki 5–7.

## 5a: zdjęcie jednego grzbietu

```
1. ZDJĘCIE              2. ROGI                 3. PODGLĄD
┌──────────────────┐    ┌──────────────────┐    ┌──────────────────┐
│ Chainsaw Man 22  │    │ Ustaw 4 rogi     │    │ Sprawdź grzbiet  │
│ grzbiet 11 mm    │    │  ①───②    (lupa) │    │  było    będzie  │
│                  │    │  │   │    ┌────┐ │    │  ┌─┐      ┌─┐    │
│ Połóż tom, rób   │    │  │   │    │ +  │ │    │  │█│      │▒│    │
│ zdjęcie z góry   │    │  │   │    └────┘ │    │  │█│      │▒│    │
│                  │    │  ④───③           │    │  └─┘      └─┘    │
│ [Zrób zdjęcie]   │    │ [Obróć] [Dalej]  │    │[Popraw][Do kol.] │
└──────────────────┘    └──────────────────┘    └──────────────────┘
```

- **Wejścia:** po zapisie tomu w skanerze, na ekranie „Masz już ten tom” (także gdy tom ma już wszystko), w wierszu tomu w panelu i w popupie po zalogowaniu. Panel i popup otwierają `scan.html?tom=<ID>`, a potem wracasz.
- **Rogi:** duże uchwyty, lupa nad palcem, start z ramki o proporcjach z `spineMm`. Pracuję na pełnym zdjęciu (do 4096 px), bo `shrinkPhoto` zostawiłby za mało pikseli na 11 mm.
- **Prostowanie:** homografia z 4 punktów i próbkowanie dwuliniowe na canvas, bez zależności.
- **Proporcje** liczę z uwzględnieniem perspektywy i typowej ogniskowej telefonu. Zwykły stosunek boków przy przechyleniu o 15° myli się o ok. 3%. Powyżej tego kąta proszę o nowe zdjęcie.
- **Pliki:** nowe `js/homography.js`, `js/spine.js`, `js/imageurl.js`, `js/queueflow.js` (czyste), `js/warp.js` (canvas), `js/imagequeue.js` (IndexedDB), `js/imageview.js` (ekrany), `js/imagesave.js` (Firestore). Zmiany: `scan.html`, `js/scanapi.js` (metoda `images`), `js/common.js` (`COVER_HOSTS`), `admin.html`, `index.html`.

## 5b: regał

**Wysokość tomu na rysunku**, pierwsza znana wartość:

| Skąd | Oznaczenie |
|---|---|
| tom (`heightMm`) | brak |
| seria, źródło `manual` lub `photo` | brak |
| seria, źródło `bn` | w popupie „ok. 200 mm (BN)” |
| nic: domyślne **190 mm** | po zalogowaniu przerywana górna krawędź; w popupie „wysokość nieznana, rysuję 190 mm” |

- Domyślna wysokość służy tylko do rysowania i nigdy nie trafia do bazy. Dziś dotyczy 95 ze 103 serii, dlatego krawędź widzisz tylko Ty. Znika w miarę wpisywania pomiarów.
- Szerokość zostaje `spineMm`, obraz wypełnia prostokąt. Pakowanie zależy tylko od grubości, więc **układ tomów na półkach się nie zmieni**.
- `<img loading="lazy" decoding="async">` o stałym rozmiarze w obecnym `.book`. Kolor i napis zostają pod spodem, więc widać je przy ładowaniu i po błędzie.
- Tom wyższy niż półka podnosi swoją półkę i regał; nic nie jest przycinane.
- Teksty i krawędź o nieznanej wysokości tylko po zalogowaniu (decyzja 19.12.2026).
- Przyciemnianie nieprzeczytanych, filtry, wyszukiwarka i przeciąganie bez zmian.

**Na telefonie (ok. 390 px):** regał ma 760 px, więc widać ok. połowę półki. Dopasowanie do ekranu dałoby tomowi 11 mm ok. 5 px, czyli nic czytelnego. Dlatego:
- skala zostaje 1 px = 1 mm, a regał **przewija się w bok**, regał po regale, zaczynając od lewej krawędzi
- z CSS wynika, że wyśrodkowany regał szerszy od ekranu może mieć dziś ucięty lewy brzeg; sprawdzę to i poprawię
- regał ma ok. 1350 px wysokości, czyli ok. dwóch ekranów
- stuknięcie otwiera popup, a sąsiednie tomy przełączają strzałki, które dziś na wąskim ekranie mogą wypadać poza krawędź; przesunę je na popup
- przeciąganie serii dotykiem nadal nie działa (M2, poza zakresem)

**Najpierw podglądy PNG do oceny (STOP):** komputer i telefon, z obrazami i bez, z oznaczeniem. Dopiero potem podpięcie.

**Wydajność:** pomiar na atrapie z 616 obrazami, bez innych procesów w tle. Po wygaśnięciu cache Pages przeglądarka pyta o każdy widoczny obraz od nowa. Jeśli będzie to widać, zaproponuję rozwiązanie.

**Drobne poprawki do zrobienia w 5b:**
- „Diagnostyka podglądu” ze skanowania kodów jest widoczna pod ekranami zdjęcia grzbietu. Powinna się tam chować. **Zrobione 19.12.2026.**

## 5c: zdjęcie rzędu

```
1. LINIE PODZIAŁU          2. WYCIĘTE GRZBIETY
┌──────────────────────┐   ┌──────────────────────┐
│ ┌──┬──┬───┬──┬──┐    │   │ ▒  ▒  ▒  ▒  ▒        │
│ │ 1│ 2│ 3 │ 4│ 5│    │   │ 1  2  3  4  5        │
│ │  │  │   │  │  │    │   │ ☑  ☑  ☐  ☑  ☑        │
│ └──┴──┴───┴──┴──┘    │   │ stuknij = powiększ   │
│    ◆  ◇   ◇  ◇       │   │                      │
│ ustawione 1 z 4      │   │ [Wróć] [Do kol. (4)] │
└──────────────────────┘   └──────────────────────┘
```

- Wybierasz serię, skaner pokazuje do 12 kolejnych tomów bez zdjęcia. Ściskasz je w tej kolejności i robisz jedno zdjęcie.
- **Cztery rogi** całego rzędu, potem **linie podziału przeciągane ręcznie**, z lupą. `spineMm` daje tylko pozycję startową. Po ustawieniu jednej linii dalsze, jeszcze nieruszone, rozkładają się od niej na nowo, więc błąd grubości nie narasta.
- „Dalej” działa, gdy każda linia jest przesunięta albo zatwierdzona stuknięciem.
- **Podgląd każdego wyciętego grzbietu** z numerem tomu, powiększeniem i odrzuceniem pojedynczego. Odrzucony zostaje na liście do zrobienia.
- **`spineRatio` zapisuje się tylko dla tomu, którego obie linie przesunąłeś ręcznie** (albo jest to krawędź rzędu). Nieruszona linia pochodzi z `spineMm`, więc kontrola pomiaru potwierdzałaby sama siebie. Obraz zapisuje się zawsze.
- Cały rząd idzie do kolejki jako jedna paczka, czyli jeden commit.
- Tomy bez grubości i tomy różnej wysokości robi się pojedynczo. 616 tomów to ok. 100–130 zdjęć.

### 5c na komputerze (polecenie z 26.12.2026, planowane v1.18)

Zdjęcie robi telefon, a rogi i linie można ustawić na komputerze. Kolejka, wysyłka, zapis i tryb próbny bez zmian. Kolejne wersje przesuwają się o jedną: 5d to v1.19, 5e to v1.20.

- **Plik zamiast aparatu:** na komputerze jedyny przycisk, na telefonie link „Wczytaj zdjęcie z pliku”.
- **Układ:** zdjęcie na wysokość okna, obok lupa widoczna cały czas, 1 piksel zdjęcia = 4 punkty ekranu.
- **Klawisze:** strzałki o 1 piksel zdjęcia, z Shift o 10; Tab następny róg lub linia; Enter zatwierdza linię. Zdjęcia większe niż 4096 px są przy otwarciu zmniejszane, więc tam „piksel” dotyczy zmniejszonej kopii.
- **Raport:** gdy serii brakuje wysokości z linijki, pole „Wysokość serii z linijki” liczy grubości i szerokość rzędu od razu. Nic nie zapisuje, a skopiowany tekst mówi, że wysokość wpisano w raporcie.

**Jak rozpoznaję, że plik nie jest oryginałem** (tylko pliki z dysku, tylko ostrzeżenie):

| Sygnał | Ostrzeżenie |
|---|---|
| w EXIF nie ma żadnej ogniskowej | brakuje danych o ogniskowej |
| proporcje pliku inne niż zapisane przez aparat w EXIF | wygląda na przycięte |
| proporcje inne niż 4:3, 3:2 i 16:9 | wygląda na przycięte |
| te same proporcje, inny rozmiar niż w EXIF | zmniejszone albo przycięte z zachowaniem proporcji |
| w EXIF nazwa znanego programu do zdjęć | zapisane programem do zdjęć |

Nie wykryję przycięcia do tych samych proporcji w programie, który poprawia też EXIF.

**Ile to szkodzi (symulacja rzędu 187 × 209 mm).** Przy zdjęciu na wprost nic. Przy pochyleniu:

| Przyczyna | 5° | 15° |
|---|---|---|
| ogniskowa 24 lub 28 mm zamiast zakładanych 26 mm | 0,1% | 0,6% |
| zdjęcie szerokokątne (13 mm) | 1,1% | ok. 9% |
| zoom 2× (52 mm) | 0,3% | 2,6% |
| przycięte 10% z góry | 0,6% | 2,1% |

**Pytania do właściciela:**
1. Czy układ z podglądów `tmp/obrazy/pc-*.png` pasuje?
2. Czy liczyć proporcje z prawdziwej ogniskowej z EXIF, a 26 mm zakładać tylko, gdy jej nie ma? Rekomendacja: tak.
3. Zdjęcie użyte mimo ostrzeżenia: zapisywać sam obraz, bez `spineRatio`? Rekomendacja: tak. Bez decyzji zapis zostaje jak dziś.

## 5d: wysokości i kontrola pomiarów

**Zaufanie: `manual` > `photo` > `bn`.** Automat nigdy nie zmienia `manual`. BN podaje pełne centymetry, prawdopodobnie w górę, więc może zawyżać prawie o 1 cm.

**Ekran „Wysokości serii”** (`scan.html?wysokosci=1`, link w panelu):
- **Wszystkie serie bez wysokości `manual`**, dziś 103. Kolejność: najpierw bez żadnej wysokości, potem z BN, na końcu ze zdjęć. W grupie najpierw serie z największą liczbą tomów; seria bez tomów na samym końcu.
- Pole na pomiar linijką, obok obecna wartość ze źródłem i propozycja ze zdjęć. Po zapisie kursor przechodzi do następnej serii.
- Propozycję możesz przyjąć jako `photo`. Seria zostaje wtedy na liście, aż zmierzysz ją linijką.

**Wysokość ze zdjęć:** tylko tomy z `spineRatio` i grubością `manual`.
1. Odrzucam wyniki odległe od mediany o ponad 12%.
2. Muszą zostać co najmniej 3 tomy i najwyżej 1/4 odrzuconych. Inaczej propozycji nie ma.
3. Wysokość = suma grubości / suma (1 / `spineRatio`), do 1 mm. W symulacji wychodzi dokładniej niż mediana (3 tomy: typowo 1,9 zamiast 2,5 mm). Wynik spoza zakresu od BN − 12 do BN + 3 mm nie jest proponowany.

**Kontrola grubości**, gdy seria ma wysokość `manual`: grubość ze zdjęcia = wysokość / `spineRatio`. Tom jest oznaczony, gdy różni się od `spineMm` o **więcej niż 1,5 mm**. Symulacja na Twoich grubościach:

| Próg | Fałszywe alarmy na 616 tomów | Wykryta pomyłka o 2 mm | o 3 mm |
|---|---|---|---|
| 1 mm | 0–37 | 97–100% | 100% |
| **1,5 mm** | **0–3** | **82–94%** | **100%** |
| 2 mm | 0 | ok. 50% | 97–100% |

Zakresy dotyczą błędu ustawienia rogów 0,15–0,45 mm. Pomyłki o 1 mm zdjęcie zwykle nie wykryje. Dla tomów grubszych niż 30 mm próg to 5% grubości.

**Kontrola wysokości: linijka a zdjęcia** (co najmniej 3 tomy). Prawidłowy pomiar wywoła alarm w ok. 1–3% serii:

| Tomów ze zdjęciem | Próg różnicy |
|---|---|
| 3–4 | 8 mm |
| 5–11 | 6 mm |
| 12 i więcej | 5 mm |

- Gdy wysokość serii się nie zgadza, oznaczam **serię**, a nie wszystkie jej tomy. Tomy porównuję wtedy z wysokością ze zdjęć.
- Oznaczenia liczę na bieżąco i nie zapisuję. Widać je w panelu, na liście „Do sprawdzenia”, z obiema wartościami. Poprawiasz pomiar albo robisz nowe zdjęcie.

**Grubość nowych tomów** = wysokość serii / `spineRatio`, do 0,1 mm, tylko gdy pole jest puste, a wysokość ma źródło `manual` lub `photo`. Spodziewany błąd to ok. 0,3–0,5 mm.

**Bramka:** najpierw 3 serie zmierzone linijką. Zaokrąglone grzbiety i szpary w rzędzie mogą dać stały błąd, którego symulacja nie pokazuje. Przy różnicy ponad 3 mm nie włączam propozycji ani kontroli i wracam do Ciebie.

**Pomiary z testów 5a (19.12.2026)**, linijka a zdjęcia pojedynczych grzbietów:

| Tom | Linijka | Prawdziwa proporcja | `spineRatio` ze zdjęć | Grubość ze zdjęć (wysokość / `spineRatio`) |
|---|---|---|---|---|
| Maid Skater 1 | 181 × 11 mm | 16,45 | 15,81; 15,75 | 11,4; 11,5 mm |
| Puste Granice (Kara no Kyoukai) 3 | 180 × ok. 21 mm (w bazie było 20 mm, poprawione na 21) | ok. 8,57 | 8,40; 8,03; 8,12 | 21,4; 22,4; 22,2 mm |

- **Błąd systematyczny:** także przy prawdziwej grubości zdjęcia dają grzbiet za szeroki o ok. 0,4–1 mm (w jednym zdjęciu 1,4 mm), czyli wysokość zaniżoną o 2–6%. Prawdopodobnie rogi lądują minimalnie na zewnątrz krawędzi.
- **Bramka musi ten błąd zmierzyć.** Do rozważenia: poprawka systematyczna albo instrukcja ustawiania rogów „na krawędzi, raczej do środka”.
- **Pytanie do bramki: czy w rzędzie błąd jest mniejszy?** Wewnętrzna linia leży na styku dwóch grzbietów, więc rant i cień nie powinny jej przesuwać na zewnątrz. Skrajne tomy mają jedną krawędź zewnętrzną, więc spodziewam się ich błędu mniejszego niż przy pojedynczym zdjęciu, ale większego niż środkowych. Szpary między tomami mogą działać odwrotnie i pogrubiać środkowe.
  - **Pomiar (testy 5c, tryb próbny):** co najmniej 2 rzędy po 8–12 tomów z serii z wysokością zmierzoną linijką, **wszystkie linie przesunięte ręcznie**. Raport pokazuje `spineRatio` i różnicę dla każdego tomu oraz średnią osobno dla środkowych i skrajnych. Wyniki: „Kopiuj wyniki”.
  - **Dlaczego średnia:** grubości w bazie są w pełnych mm, więc pojedyncza różnica do ok. 0,5 mm nic nie znaczy.
  - **Decyzja w 5d:** gdy średnia środkowych jest bliska zera, a skrajnych nie, wysokość serii liczyć tylko ze środkowych tomów, a `spineRatio` pojedynczych i skrajnych traktować jako gorszy pomiar albo poprawiać. Rząd od pojedynczego zdjęcia odróżnia pole `spineRatioFrom` (od 5c). **Baza nie zapisuje, czy tom był skrajny ani czy rząd stał na regale.** Jeśli pomiary pokażą, że to ważne, trzeba dodać wartości tego pola przed fotografowaniem całej kolekcji.
  - **Czy „Pasuje” może dawać `spineRatio`?** Rozstrzyga „Poprawka po „Pasuje””, a nie różnica od linijki, która przy tych liniach jest mała z założenia. Propozycja progu: średnio do 0,2 mm i najwyżej 0,5 mm.
  - **Płasko czy z regału?** Ten sam rząd w obu wariantach, porównane średnie środkowych tomów.
- **Grubości w bazie są w pełnych milimetrach i bywają błędne o 1 mm.** Kontrola z progiem 1,5 mm słusznie oznaczyłaby Kara no Kyoukai 3: wobec 20 mm z bazy różnice to 1,4, 2,4 i 2,2 mm, więc próg przekraczają dwa z trzech zdjęć.

### Pierwszy rząd: dane do bramki (26.12.2026)

Oregairu 7–14, 10 tomów light novel, leży płasko, linie ręcznie, wysokość z linijki 209 mm.

| Ten sam rząd | Szerokość | Różnica od miarki |
|---|---|---|
| **miarka, tomy dociśnięte** | **185 mm** | |
| zdjęcie | 186 mm, w późniejszym podsumowaniu 187 mm | +1 do +2 mm (0,5–1%) |
| suma grubości zmierzonych linijką | 165 mm | −20 mm |
| suma starych grubości z bazy | 157 mm | −28 mm |

- **Cały rząd się zgadza.** Błąd 1–2 mm na 185 mm to ok. 0,1–0,2 mm na tom.
- **Linijka po grzbiecie mierzy co innego niż zdjęcie:** tylko płaską część, bez zaokrąglenia okładek. Tu ok. 2 mm mniej na tom.
- **Błąd pojedynczego tomu jest nadal nieznany**, bo nie ma go z czym porównać: linijka nie jest tu wzorcem. Pokaże go ten sam rząd sfotografowany dwa razy (jak bardzo zmieniają się grubości tych samych tomów) albo suwmiarka na 2–3 tomach.
- **Brakuje:** wyników powtórzonego rzędu, rzędu mangi z miarką i wariantu „Prosto z regału”. Bramka wymaga 3 serii, jest jedna.

### Propozycje po pierwszym rzędzie (do decyzji właściciela)

**1. `spineMm` = miejsce na półce.** Tyle milimetrów tom zajmuje w dociśniętym rzędzie, razem z zaokrągleniem okładek, do 0,1 mm.
- Tego potrzebują regał i planer, i to mierzy zdjęcie rzędu.
- Ręcznie: suwmiarka w najszerszym miejscu albo miarka na dociśniętym rzędzie. Nie linijka po grzbiecie.
- Regał dolicza dziś 1 px odstępu na tom i ma półkę 724 zamiast ok. 750 mm. Po przejściu na nowe grubości odstęp i szerokość półki trzeba ustalić razem.
- Pierwszy regał (262 tomy, 3424 mm) ma ok. 650 mm zapasu, czyli najwyżej 2,5 mm na tom (kopia z 19.12.2026). Zanim grubości urosną, warto naprawić B1, bo tomy spoza ostatniej półki znikają bez komunikatu.

**2. Grubość z rzędu zastępuje stare pomiary linijką, ale tylko za zgodą.** O zaufaniu do `spineMm` ma decydować to, co zmierzono. Dla wysokości zostaje `manual` > `photo` > `bn`.

| Zaufanie do `spineMm` | Pomiar | Może go zastąpić |
|---|---|---|
| 1 | ręcznie, miejsce na półce | tylko nowy pomiar ręczny |
| 2 | zdjęcie rzędu, obie linie ręcznie | 1, nowszy rząd |
| 3 | zdjęcie jednego grzbietu | 1, 2 |
| 4 | linijka po grzbiecie i szacunki (cała dzisiejsza baza) | 1, 2, 3 |

- Zgoda raz na rząd: po wycięciu grzbietów tabela „było / będzie” i jeden przycisk. Bez zgody zapisują się same obrazy.
- Warunki: wysokość serii z linijki, obie linie ustawione ręcznie, sprawdzona bramka.
- Niezmiennik „automat nie nadpisuje `manual`” zostaje dla wysokości i dla pomiarów z wiersza 1. Dla wiersza 4 zastępuje go zgoda właściciela.
- Opcjonalne pole „szerokość rzędu miarką” byłoby najlepszą kontrolą: jeden pomiar na rząd, różnica ponad 1,5% to ostrzeżenie.

**3. Stare pomiary oznacza brak nowego pola.** Nowe opcjonalne pole tomu `spineMmBasis: 'shelf'` znaczy „miejsce na półce”. **Brak pola = po grzbiecie albo szacunek.**

| Opcja | Za | Przeciw |
|---|---|---|
| **A. Nowe pole tylko przy nowych pomiarach (rekomendacja)** | bez migracji i bez zapisu w bazie, ta sama zasada co `spineRatioFrom` | „stary” wynika z braku pola |
| B. Nowa wartość w `sources.spineMm` | jedno miejsce na źródło | `manual` znaczyłoby co innego przy grubości i przy wysokości |
| C. Wpisanie „po grzbiecie” do 615 tomów | wszystko wprost | zapis do całej bazy bez nowej informacji |

- Pole leży obok `sources`, a nie w środku, bo zapis z panelu podmienia całą mapę.
- W panelu zmieniona grubość dostaje pole domyślnie, z podpisem „dociśnięty tom, w najszerszym miejscu” i możliwością odznaczenia. Niezmieniona zostaje, jak była.
- Panel pokazuje po zalogowaniu „po grzbiecie” i licznik tomów, które czekają na rząd.
- Starych wartości nie poprawiam o stałe +2 mm. Planer może doliczać poprawkę w obliczeniach, osobno dla light novel i mangi, gdy znamy ją dla obu.

**Skutki dla reszty planu 5d:**
- **„Wysokość ze zdjęć” (suma grubości / suma 1 / `spineRatio`) nie działa na starych grubościach.** Dla tego rzędu dałaby ok. 185 zamiast 209 mm. Z grubości z rzędu też nie może korzystać, bo te same powstają z wysokości. Propozycja: wysokość tylko z linijki, a ze zdjęcia tylko wtedy, gdy rząd zmierzono miarką.
- **Kontrola grubości (próg 1,5 mm)** ma porównywać tylko pomiary „miejsce na półce”. Przy starych oznaczyłaby prawdopodobnie większość tomów light novel.
- **„Błąd systematyczny” z testów 5a** (grzbiet szerszy o 0,4–1 mm) może być w części różnicą definicji, a nie złymi rogami. Poprawki systematycznej nie wprowadzać przed pomiarem mangi.

## 5e: okładki

- **Wejścia:** jak w 5a, przycisk „Okładka”. Zapis przez tę samą kolejkę.
- **Open Library:** szukanie po `titleEn` (w seriach EN domyślnie `name`) i numerze tomu. `titleEn` wpisujesz raz, przy pierwszym szukaniu albo w edycji serii.
- **Wynik:** siatka miniatur z tytułem wydania, pasujący numer na górze, nic nie jest wybrane z góry. Za mała okładka ma ostrzeżenie. Numer czyta istniejące `splitTitle` z `js/openlibrary.js`.
- **Własne zdjęcie przodu:** te same rogi i prostowanie.
- **Ujednolicenie:** wszystkie okładki są w tym samym polu `coverUrl`. 130 obecnych zostaje bez zmian.

**Skąd popup bierze okładkę z Open Library. Decyzja przy 5e:**

| Opcja | Za | Przeciw |
|---|---|---|
| A. Kopia w repo obrazów | szybka, stała, jeden mechanizm | publiczna kopia cudzej grafiki w Twoim repo |
| B. Tylko własne zdjęcia | bez wątpliwości prawnych | najwięcej pracy |
| **C. Bez kopii:** `coverUrl` = `https://covers.openlibrary.org/b/id/<numer>-L.jpg` | nic nie kopiujesz, bez kolejki i tokena | wolniej (przekierowania do archive.org), okładka może zniknąć, obraz bez poprawek, Open Library widzi adresy IP odwiedzających |

Przy C walidacja przyjmuje tylko ten host i ścieżkę `/b/id/<cyfry>-L.jpg`. Moja wstępna rekomendacja to C dla Open Library i własne zdjęcia tam, gdzie wynik jest zły.

## Rutyna kopii (trafi do HANDOFF)

Przed każdą sesją zdjęć:
1. `npm run backup` w repo strony (adresy i pomiary).
2. `git pull --ff-only` w lokalnym klonie repo obrazów (pliki).

Kopia Firestore nie zawiera obrazów, a klon nie wie, do czego służą, więc potrzebne są obie. To samo warto zrobić po sesji, gdy kolejka jest pusta.

## Testy

- **`node:test`, strona:**
  - homografia: kwadrat, perspektywa tam i z powrotem, złe rogi (skrzyżowane, współliniowe)
  - proporcje przy przechyleniu 0–20° i innej ogniskowej
  - adresy: stary i nowy host, cudza organizacja, `..`, parametry, adres zapasowy tylko w stanie „wysłane” i do 30 minut
  - kolejka: przejścia stanów, ponowienie, zmiana w tle, limit GitHuba, podział na paczki
  - linie podziału: przeliczanie nieruszonych, `spineRatio` tylko z linii ręcznych
  - wysokość: 2 i 3 tomy, odstające, zakres BN, kolejność listy; progi po obu stronach granicy; seria oznaczona zamiast tomów
  - zapis: `manual` nietknięte; wybór kandydatów z Open Library
- **`node:test`, Worker (atrapa GitHuba):** 400, 401, 403, 413, 415, 429, 502, zły ID i `../`, EXIF, 21 plików, jeden zły plik w paczce, `dry=1` bez zapisu, ponowienie bez drugiego commita, zmiana `main` w trakcie, wygasły token, żadnego zapytania do GitHuba bez poprawnego tokena Firebase, token nieobecny w logach i odpowiedziach.
- **Firefox na atrapie** (`tmp/atrapa/`): pełne ścieżki, zamknięcie strony z pełną kolejką, pamięć trwała, odmówiona i bez `navigator.storage`, zerwany zapis, tryb próbny bez zapisów, złe adresy, regresja `s1`–`s7.mjs`.
- **Nie sprawdzę sam:** aparatu i wygody rogów na Twoim telefonie, prawdziwego tokena i organizacji, limitu procesora na Cloudflare i czasu publikacji.

## Twoje testy na telefonie

Za każdym razem: deploy (tylko 5a), push, 15 minut przerwy, potem `scan.html?proba=1`. Tryb próbny pokazuje obraz, rozmiar, proporcje i planowane zmiany, a Workera pyta z `dry=1`.

| Etap | Tryb próbny | Prawdziwy zapis (po rutynie kopii) |
|---|---|---|
| 5a | cienki tom 9 mm, gruby LN, krzywe zdjęcie, tryb samolotowy | 1 grzbiet przez wszystkie trzy stany, podmiana, usunięcie; zamknięcie strony z kolejką; potem ok. 15 tomów |
| 5b | nie dotyczy, to tylko odczyt | regał na telefonie i komputerze, przewijanie, filtry, popup |
| 5c | rząd 5 i 12 tomów, przesunięte linie, odrzucony grzbiet | jedna seria (jeden commit), potem reszta kolekcji |
| 5d | 3 serie porównane z linijką | jedna seria; celowo zła grubość o 3 mm ma się oznaczyć, potem poprawka |
| 5e | Jujutsu Kaisen 9 (powinno być), Chainsaw Man 7 (może nie być) | jedna okładka z Open Library, jedna własna |

**Testy 5c, po kolei.** Najpierw zmierz linijką wysokość dwóch serii po 8–12 tomów i wpisz ją w edycji serii w panelu.
1. `scan.html?proba=1` → „Zdjęcie rzędu grzbietów” → seria → „Leży płasko” → zdjęcie i rogi.
2. Linie, które wyglądają dobrze, zatwierdź „Pasuje”. Pozostałe przesuń. „Dalej” → „Kopiuj wyniki”.
3. „Popraw linie” i przesuń **każdą** linię dokładnie na styk. „Dalej” → „Kopiuj wyniki”. Teraz raport ma poprawkę po „Pasuje” i pełne pomiary.
4. Ten sam rząd „Prosto z regału”, od razu ze wszystkimi liniami przesuniętymi ręcznie. „Kopiuj wyniki”.
5. Powtórz 1–4 dla drugiej serii. Przyślij wszystkie wyniki.
6. Krótko: rząd 5 tomów, odznaczony grzbiet, „Do kolejki” i „Wyślij” (tryb próbny nic nie zapisuje).
7. Prawdziwy zapis po rutynie kopii: jedna seria, jeden commit w repo obrazów, potem `restore-diff`. Resztę kolekcji dopiero po decyzji z wyników.

**Dodatkowo w 5a, test zabezpieczeń** (na komputerze, gdy na Pages jest już pierwszy obraz):
1. Na stronie GitHuba dodaj do repo obrazów `test.html` i `spines/test.html`. Po zielonym przebiegu Actions oba adresy na Pages mają dać **404**, a obraz ma nadal działać. Potem usuń oba pliki.
2. Próba zmiany `.github/workflows/pages.yml` tokenem Workera ma się skończyć **odmową**. Polecenie jest pod listą; pyta o token bez pokazywania go i bez zapisu w historii. Gdyby zmiana przeszła, cofnij ją, usuń token i wracamy do planu.
3. W skanerze widać stan pamięci kolejki: trwała albo może zostać wyczyszczona.

Polecenie do punktu 2 (PowerShell, wkleić całość, token podać dopiero na pytanie). Oczekiwany wynik: „Odmowa: HTTP 403” (GitHub może też dać 404).

```powershell
& {
  $s = Read-Host 'Token Workera' -AsSecureString
  $h = @{ Authorization = 'Bearer ' + [Net.NetworkCredential]::new('', $s).Password; Accept = 'application/vnd.github+json' }
  $u = 'https://api.github.com/repos/biblioteczka-obrazy/obrazy/contents/.github/workflows/pages.yml'
  try { $f = Invoke-RestMethod $u -Headers $h } catch { "Nie odczytano pliku, test nieważny: $($_.Exception.Message)"; return }
  $text = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($f.content)) + "`n# test`n"
  $b = @{ message = 'test'; sha = $f.sha; content = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($text)) } | ConvertTo-Json
  try { Invoke-RestMethod $u -Method Put -Headers $h -Body $b -ContentType 'application/json' | Out-Null; 'ZLE: token zmienil workflow. Cofnij commit i usun token.' }
  catch { "Odmowa: HTTP $([int]$_.Exception.Response.StatusCode)" }
}
```

Po zapisie `restore-diff.mjs --backup <kopia>` w trybie dry-run. Różnić się mogą tylko nowe pola (`spineUrl`, `spineRatio`, `spineRatioFrom`, `titleEn`), w 5d także `heightMm` i `spineMm` ze źródłami, w 5e `coverUrl`.

## Ryzyka

- **Wyciek tokena GitHuba** pozwala podmienić lub usunąć obrazy i wgrać do repo dowolne pliki. Chronią przed tym dwie niezależne bariery:
  - **Workflow publikuje tylko `spines/*.webp` i `covers/*.webp`**, więc wgrany HTML nie trafi na Pages, a token nie może zmienić workflow. HTML z końcówką `.webp` zostałby podany jako obraz, nie jako strona.
  - **Inny origin:** nawet strona pod `biblioteczka-obrazy.github.io` nie miałaby dostępu do IndexedDB i sesji Firebase na `whyfooo.github.io`.

  Zostaje ryzyko podmiany grafiki. Naprawia to usunięcie tokena i cofnięcie commita.
- **Ta sama zasada na przyszłość:** każde Twoje repo z Pages pod `whyfooo.github.io` dzieli origin z biblioteczką. Nie publikuj tam niczego niezaufanego.
- **Token wygasa** najpóźniej po 366 dniach. Skaner pokaże wtedy „GitHub odrzucił token”, a zdjęcia poczekają w kolejce.
- **Prawa autorskie:** okładki z Open Library nie są zdjęciami Twoich egzemplarzy. Wyjątek 8 w CLAUDE.md ich nie obejmuje, stąd decyzja przy 5e.
- **Commity są publiczne i trwałe.** Na zdjęciu zostaje tylko wnętrze czterech rogów, bez tła.
- **Wycofanie:** pola są opcjonalne, więc wystarczy cofnąć wersję strony.

## Kroki i commity

Testy przed każdym commitem. Bez pusha i deployu.

1. `docs/ETAP-5.md`: ten plan. `HANDOFF.md`: status i rutyna kopii. `CLAUDE.md`: wyjątek 7 uzupełniony o GitHub API przez Workera, `biblioteczka-obrazy.github.io` i `raw.githubusercontent.com` (tylko zaraz po zapisie). Host Open Library dla okładek dopiero po decyzji w 5e.
2. 5a: Worker `/images` z testami i README, `docs/obrazy-pages.yml`.
3. 5a: czysta logika (`homography`, `spine`, `imageurl`, `queueflow`) z testami.
4. 5a: ekrany i kolejka na atrapie. **STOP: podglądy PNG do oceny.**
5. 5a: wysyłka, zapis, podmiana, tryb próbny, wejścia z panelu i popupu.
6. 5a: v1.15, HANDOFF, ARCHITECTURE. **STOP: Twoje kroki ręczne, deploy, push i testy.**
7. 5b–5e tak samo: logika z testami → podglądy i STOP → podpięcie → dokumenty i STOP.

Bez nowych zależności npm.
