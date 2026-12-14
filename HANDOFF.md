# HANDOFF: Moja Biblioteczka

Stan na 14.12.2026. Pełny audyt z numerami linii: `AUDIT.md` (lokalny, poza repo, commit bazowy `83b5576`).

## Stan

| Etap | Status |
|---|---|
| Audyt (`AUDIT.md`) | zrobiony, poza repo |
| Etap 0: kopia zapasowa (`scripts/backup.mjs`) | zrobione, kopia z 14.12.2026 zweryfikowana |
| Etap 0: reguły i indeksy w repo | zrobione (tylko odzwierciedlenie konsoli, bez deployu) |
| Etap 0: CLAUDE.md / ARCHITECTURE.md / HANDOFF.md, `.gitignore` | zrobione |
| Worker (`worker/`) | osobna sesja, poza zakresem etapu 0 |
| Naprawa XSS, błędów, model danych v2, migracja numeracji | do zrobienia |

## Jak uruchomić

- Strona: dowolny statyczny serwer w katalogu repo albo żywa wersja na GitHub Pages. Nie ma builda ani testów.
- Kopia bazy: `npm install` (raz), potem `npm run backup`. Wynik trafia do `backups/backup-RRRR-MM-DD.json`. Skrypt kończy się kodem 1, jeśli liczba dokumentów w pliku nie zgadza się z `count()` z serwera.
- Format kopii: `{ projectId, createdAt, counts, collections: { series: [{id, data}], volumes: [...] } }`. Wartości spoza JSON (NaN, Timestamp, referencje) mają postać `{ "__type": ... }`.

## Zależności

| Pakiet | Wersja | Po co | Licencja |
|---|---|---|---|
| `firebase` (devDependency) | 10.12.0 (wydana 13.05.2024), przypięta | `scripts/backup.mjs`: ta sama wersja SDK co na stronie (z `gstatic.com`) | Apache-2.0 |

Zależność `firebase` 10.12.0 zatwierdzona przez właściciela wstecznie (14.12.2026).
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
- `AUDIT.md` zostaje lokalnie (`.gitignore`), poza publicznym repo.
- Wyjątki od szablonu CLAUDE.md (14.12.2026, decyzje właściciela): dane biblioteczki wolno czytać, bo to publiczny katalog. Skrypty zapisujące mają domyślnie `--dry-run`. Testy w `node:test` tylko dla nowej logiki bez UI. Zakaz `git push`. Wersja w `index.html` przy zmianach widocznych dla użytkownika. Nowy kod po angielsku. Lista dozwolonych usług sieciowych. Okładki w `covers/` zostają. Szczegóły w CLAUDE.md.

## Znane problemy (szczegóły w `AUDIT.md`, sekcja 4)

- **Numeracja tomów połówkowych** (`65`/`75` zamiast 6.5/7.5) i `parseInt` w formularzach. Do naprawy w migracji, która będzie osobnym etapem (po kopii!).
- **S2 XSS:** dane z bazy idą do `innerHTML` i do `onclick` budowanego w stringach bez escapowania (wszystkie trzy strony). Naprawić przed importem danych z zewnętrznych API.
- **S3:** reguły nie walidują kształtu dokumentów.
- **S4:** nie wiadomo, czy `apiKey` jest ograniczony do domeny.
- **B1:** tomy, które nie mieszczą się na 6. półce regału, znikają bez komunikatu.
- **B2–B3:** błędne pozycje upuszczenia w drag & drop. Zapis kolejności nadpisuje wszystkie serie i nie wycofuje zmian po błędzie.
- **B4:** brak walidacji w adminie (`NaN`, brak limitu zakresu, pusta nazwa).
- **B5:** usunięcie serii zostawia jej tomy (dziś nie ma sierot).
- **B7:** brak obsługi błędów w `admin.html` i `stats.html`.
- **B9:** `covers/berserk_5.WEBP` (wielkie litery, w środku JPEG). Działa, dopóki nikt nie zmieni nazwy pliku.
- **Q1–Q2:** duplikacja (konfiguracja Firebase ×4 razem ze skryptem, CSS ×3, domyślne grubości w 5 miejscach). Pakowanie półek jest wymieszane z DOM.
- **P1–P2:** pełne przerysowania, brak cache Firestore.
- **M1–M2:** brak responsywności, drag & drop nie działa na dotyk.
- `SHELF_W = 724` px, a prawdziwa półka ma ok. 750 mm.

## Co dalej (kolejność z AUDIT, sekcja 6)

1. (opcjonalnie) ograniczyć `apiKey` do domeny w Google Cloud Console.
2. Naprawa XSS razem ze wspólnym modułem JS/CSS.
3. Błędy B1–B5, B7.
4. Model danych v2 i jedna migracja: numeracja połówkowa, `width` → `spineMm` z ułamkami, nowe pola, **dodanie pola `schemaVersion` do każdego dokumentu** (dziś nie ma wersji schematu). Skrypt migracji z domyślnym `--dry-run` i testami w `node:test`. Przed zapisem `npm run backup` i zgoda właściciela.
5. Telefon (M1–M2).
6. Funkcje a → b → c → d (ISBN, metadane, szacowanie grzbietu, planer półek).

## Commity

| Commit | Data | Opis |
|---|---|---|
| `0f98e69` … `83b5576` | 2–9.06.2026 | 55 commitów „Add files via upload” z interfejsu GitHuba (całe pliki podmieniane) |
| (ten commit) | 14.12.2026 | Etap 0: skrypt kopii, reguły/indeksy w repo, CLAUDE/ARCHITECTURE/HANDOFF, `.gitignore` |
