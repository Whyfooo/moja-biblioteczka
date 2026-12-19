# CLAUDE.md

## Projekt
- **Co to jest:** prywatny katalog mangi i light novel jednej osoby z wizualizacją prawdziwych regałów
  (publiczny podgląd, panel admina, statystyki). Dane w Firestore, strona statyczna.
- **Stack:** cztery strony HTML (`index.html`, `admin.html`, `stats.html`, `scan.html`) z wbudowanym CSS/JS i wspólnymi modułami w `js/`,
  bez builda; Firebase JS SDK 10.12.0 (modularne, z `gstatic.com`): Firestore + Auth e-mail/hasło; plan Spark.
  Skrypty narzędziowe w `scripts/` (Node, `firebase` 10.12.0 z npm).
- **Środowisko:** Windows 11, VS Code, PowerShell (Git Bash dostępny).
- **Komendy:** `npm install` (tylko dla skryptów), `npm run backup` (kopia Firestore do `backups/`),
  `npm test` (testy `node:test`, bez instalacji).
  Stronę wystarczy otworzyć przez dowolny statyczny serwer; builda nie ma.
- **Deploy:** GitHub Pages z gałęzi `main` (repo publiczne). **Push na `main` = zmiana na żywej stronie.**
- **Plan / specyfikacja:** `AUDIT.md` (lokalny, poza repo), `HANDOFF.md`, `ARCHITECTURE.md`.
- **Język:** nowy kod, nazwy i komentarze po angielsku; dokumenty i teksty interfejsu po polsku
  (szczegóły w wyjątku 6 niżej).
- **Zasady specyficzne dla projektu:**
  - **Żadnych zmian w danych Firestore bez świeżej kopii z `npm run backup`** (plik
    `backups/backup-RRRR-MM-DD-GGMM.json` z dzisiejszą datą, skrypt zakończony bez błędu). Dotyczy migracji,
    skryptów naprawczych i ręcznych poprawek w konsoli.
  - Firestore to jedyna, produkcyjna baza. Nie ma środowiska testowego ani emulatora.
  - Niczego nie deployować do Firebase (`firestore.rules`, `firestore.indexes.json`) bez wyraźnej prośby.
    Te pliki odzwierciedlają stan konsoli i muszą być z nią zgodne.
  - `backups/` nigdy nie trafia do repo (jest w `.gitignore`).
  - **Nigdy nie rób `git push`.** Push na `main` to deploy żywej strony i robi go tylko właściciel.

- **Wyjątki od zasad szablonu** (decyzje właściciela z 14.12.2026; mają pierwszeństwo przed sekcjami niżej):
  1. **Dane:** dane biblioteczki (Firestore i `backups/`) to publiczny katalog, nie prywatne dane, bo reguły
     dają publiczny odczyt. Wolno je czytać do analizy i migracji. Do czatu nie wypisuj całych kopii, tylko
     liczniki i przykłady. Zasada „nie czytaj prawdziwych danych użytkownika” obowiązuje dla wszystkiego innego.
  2. **Brak środowiska testowego:** jest tylko produkcyjny Firestore. Każdy skrypt zapisujący do Firestore ma
     tryb `--dry-run`, domyślnie włączony, który tylko wypisuje planowane zmiany. Prawdziwy zapis dopiero po
     świeżym `npm run backup` i zgodzie właściciela. Ręczne testy UI na produkcji są dozwolone, ale każdy zapis
     testowy zgłoś w raporcie i posprzątaj po sobie. Emulator Firebase może kiedyś, nie teraz.
  3. **Testy:** na razie ich nie ma, więc zasada „testy przed commitem” dotyczy tylko kodu, który je ma. Nowa logika
     bez UI (escapowanie, szacowanie grubości, obliczenia planera, migracje) dostaje testy we wbudowanym
     `node:test`, bez nowych zależności. Resztę sprawdza się ręcznie według listy „do sprawdzenia ręcznie” w raporcie.
  4. **Commity:** commit lokalny po każdym kroku, zgodnie z szablonem. Bez `git push` (patrz wyżej).
  5. **Wydanie:** nie ma instalatora ani builda. „Wydanie” to push właściciela na `main`. Przy zmianach
     widocznych dla użytkownika podbij wersję w `index.html` (teraz v1.14) i opisz zmianę w HANDOFF.md.
  6. **Język:** nowy kod (nazwy i komentarze) po angielsku, teksty interfejsu i dokumenty po polsku. Istniejącego
     kodu nie przepisuj tylko z powodu języka. Komunikaty w `scripts/backup.mjs` mogą zostać po polsku.
  7. **Sieć:** dozwolone są Firebase, Worker właściciela (Cloudflare), Mistral przez Workera i źródła metadanych
     po ISBN (Biblioteka Narodowa, Google Books, Open Library). Od etapu 5 (19.12.2026) także obrazy: `api.github.com` (tylko Worker),
     `biblioteczka-obrazy.github.io` oraz `raw.githubusercontent.com` (tylko zaraz po zapisie obrazu, nie jako stałe źródło).
     Wszystko inne tylko za zgodą.
  8. **Grafika:** „tylko oryginalne” dotyczy nowej grafiki, którą tworzysz (UI, ikony). `covers/` to okładki
     własnych egzemplarzy właściciela i zostają.

---

## Zasady pracy

### Na początku każdej sesji
1. Przeczytaj CLAUDE.md, HANDOFF.md i ARCHITECTURE.md (jeśli istnieją), potem plik planu
   wskazany w poleceniu.
2. Sprawdź `git log`, `git status` i `git diff`. Niezacommitowane zmiany to zwykle niedokończona
   praca z przerwanej sesji: oceń je i dokończ, zanim zaczniesz nowe.
3. **Jeśli pliki zmieniają się w trakcie Twojego czytania albo widać ślady innej działającej
   sesji — nic nie zmieniaj, zatrzymaj się i zapytaj.** Dwie sesje w jednym folderze nadpisują
   sobie pliki.

### Jak pracować
- Realizuj plan **krok po kroku**. **Commit po każdym ukończonym kroku** z opisowym komunikatem.
- Testy przed każdym commitem; nie idź dalej z czerwonymi testami.
- **Nie twierdź, że coś działa, jeśli tego nie sprawdziłeś.** Na koniec wypisz osobno,
  co zostało sprawdzone, a czego nie (lista „do sprawdzenia ręcznie”).
- Gdy robisz coś **inaczej, niż mówi polecenie lub plan**, napisz to wprost i krótko uzasadnij
  („zrobiłem inaczej — do Twojej oceny”). Gdy coś jest poza zakresem — nie rób tego,
  zapisz jako propozycję.
- **Decyzje projektowe należą do użytkownika.** Przy wyborach, które zmieniają wygląd, zakres
  albo format danych: przedstaw 2–3 opcje z rekomendacją i poczekaj na odpowiedź.
  Drobne decyzje techniczne podejmuj sam i zapisuj w HANDOFF.md.
- Przy dużym, nowym zadaniu najpierw **specyfikacja** (bez kodu) i STOP na zatwierdzenie.
- **Praca wizualna** (grafika, UI, style): renderuj podglądy PNG, oglądaj je sam, poprawiaj,
  a potem pokaż użytkownikowi ścieżki do podglądów i **zatrzymaj się na ocenę**, zanim
  zbudujesz na tym kolejne rzeczy. Styl łatwo zmienić na początku, trudno później.
- Gdy kręcisz się w kółko na tym samym problemie — opisz go w HANDOFF.md i idź dalej
  albo zapytaj, zamiast palić limit.

### Bezpieczeństwo
- **Zależności (supply chain):** nowa zależność tylko po zaproponowaniu i **zgodzie
  użytkownika** (nazwa, dokładna wersja, po co, licencja). Przypinaj dokładne wersje,
  commituj lockfile'e, wybieraj wersje wydane co najmniej kilka tygodni temu,
  nie aktualizuj bez prośby. Każdą zależność opisz w HANDOFF.md.
- **Nie instaluj niczego systemowo.** Gdy brakuje narzędzia — zatrzymaj się i powiedz, co zainstalować.
- **Nie symuluj klawiatury ani myszy w oknach systemu.** Jeśli trzeba coś kliknąć
  (np. okno „Zapisz jako”) — poproś użytkownika.
- **Nigdy nie czytaj prawdziwych danych użytkownika** (katalogi danych aplikacji, kopie zapasowe,
  prywatne pliki). Testuj na zmyślonych danych.
- Pliki testowe i tymczasowe tylko w `tmp/` projektu (w .gitignore); sprzątaj po testach.
- Wersja deweloperska aplikacji ma używać **osobnego katalogu danych** niż wersja zainstalowana.
- Nie dodawaj dostępu do sieci, uprawnień ani zewnętrznych zasobów, jeśli plan tego nie wymaga.
- Projekty graficzne i treści: **tylko oryginalne** — bez kopii rozpoznawalnych postaci,
  logotypów i cudzych projektów; luźne archetypy są w porządku.

### Dane i wydania
- Formaty danych **wersjonowane, z migracjami**. Zmiany formatu łącz przed wydaniem
  (jedna migracja zamiast kilku). Zapis atomowy.
- Przed operacjami, które mogą zmienić dużo danych naraz — automatyczna kopia zapasowa;
  jeśli kopia się nie uda, nic nie zmieniaj.
- **Wydanie:** podbij wersję we wszystkich plikach konfiguracyjnych, zbuduj instalator,
  **nie instaluj go**. Napisz, czy format danych się zmienił (czy starsza wersja otworzy dane).
- Nie usuwaj i nie zmieniaj identyfikatorów elementów, do których odwołują się zapisane dane
  użytkownika — dodawaj nowe; poprawianie wyglądu istniejących jest w porządku.

### Dokumenty — zawsze aktualne, razem z kodem
- **HANDOFF.md:** stan (co zrobione, ze statusem), kluczowe decyzje i dlaczego (też odrzucone
  podejścia), jak uruchomić/testować/budować, znane problemy, co dalej, tabela commitów.
- **ARCHITECTURE.md:** moduły i ich granice, przepływ danych, **niezmienniki, których nie wolno
  złamać**, jak dodać nową rzecz (np. nowe narzędzie, nową część), pułapki na stykach modułów.
- **CLAUDE.md → sekcja „Konwencje”:** styl kodu, styl wizualny, wzorce, jak pisać testy.
- Pisz je z myślą o **kolejnej sesji lub innym modelu**, który przejmie projekt bez Twojej pamięci.
- **Gdy kończy się limit albo kontekst: najpierw dokumenty i commit, potem kolejna funkcja.**

### Raport na koniec
Krótko, w tej kolejności: co zrobione (z numerami commitów) → jak sprawdzone → co zrobione
inaczej niż w poleceniu (do oceny) → ograniczenia / znane problemy → do sprawdzenia ręcznie.

---

## Konwencje
<!-- Uzupełnia się w trakcie pracy: styl kodu, styl wizualny, wzorce, testy. -->
- **Dane w HTML:** żadna wartość z bazy, formularza ani API nie trafia do `innerHTML`, atrybutu, stylu ani URL-a bez funkcji z `js/common.js`
  (tabela w ARCHITECTURE.md, „Bezpieczne renderowanie”). Nigdy nie wstawiać danych do `onclick`.
- **Wspólny kod:** w `js/`. `js/config.js` i `js/common.js` bez importów, bo czyta je też Node.
- **Model danych:** strony czytają tylko v2: do rysowania `splitByVersion`, przed zapisem `requireCurrent` (`js/docversion.js`); nowe dokumenty przez `newVolume` / `newSeries`, edycja przez `withManualSources` (`js/schema.js`).
- **Pola liczbowe w panelu:** `type="text"` z `inputmode` i parser z `js/inputs.js` (`null` = puste, `undefined` = błąd), nigdy `parseInt`.
- **Testy:** `test/*.test.mjs`, zmyślone dane, uruchamiane przez `npm test` przed commitem.
