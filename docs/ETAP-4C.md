# Etap 4c: kolejność serii przy nowościach

**Status (18.12.2026): etap zamknięty.** Wersja v1.13 wdrożona i przetestowana na telefonie.

## Cel

Nowy tom znanej serii, którego BN jeszcze nie zna (np. Zew Nocy 20), ma być na górze listy „Która to seria?”, bez przewijania 36 serii wydawcy.

## Co wyszło z danych (kopia z 18.12.2026, 18:11)

- ISBN ma 43 z 615 tomów, w 8 ze 103 serii. Prefiks `978-83-8434` mają cztery serie, po jednym tomie.
- **Sam prefiks nie wystarcza:** od najnowszego ISBN-u Zew Nocy jest ostatni z tych czterech.
- **Numer tomu wystarcza:** z 36 serii Studio JG tom 20 jest kolejny tylko w Zewie Nocy.
- Niskie numery mówią mało: tom 2 pasuje w Studio JG do 13 serii, tom 3 do 5, wyższe najwyżej do 3.

## Kolejność grup (decyzje właściciela, 18.12.2026)

1. **„Pasuje: kolejny tom N”**: serie tego wydawcy (gdy jest nieznany, wszystkie), które mają poprzedni tom, a tego nie. Liczą się też luki i połówki, tom 1 nigdy. Najwyżej 5 serii; gdy pasuje więcej, grupy nie ma, a te serie stoją na początku grup 4 i 5.
2. **„Najbardziej podobne”**. Stoi przed grupą 1, gdy tytuł podał katalog (BN, Open Library). Tytuł ze zdjęcia może być reklamą, więc tego nie zmienia.
3. **„Z tej sesji”**
4. **„Ten sam prefiks ISBN”**: od najnowszego ISBN-u. Liczba tomów odrzucona, bo wypychałaby na górę długie, zakończone serie.
5. **„Wydawca: …”**, potem wszystkie serie. Żadna seria się nie powtarza.

## Odczyt tomów

- Raz na sesję cała kolekcja `volumes` (615 odczytów z 50 000 dziennie w darmowym planie), bo do kolejnego tomu potrzebne są numery wszystkich tomów.
- Zaczyna się w tle na ekranie przodu okładki albo przed listą serii. Tomy rozpoznane od razu nic nie kosztują.
- Lista czeka najwyżej 3 s. Bez tych danych wygląda jak w v1.12, a po błędzie następny tom próbuje ponownie.
- Tomy zapisane w tej sesji są dopisywane w pamięci. Zmiany z panelu widać dopiero po odświeżeniu skanera.

## Test na telefonie

Po pushu i 15 minutach przerwy, w `scan.html?proba=1`:

| # | Co zrobić | Oczekiwane |
|---|---|---|
| 1 | Zew Nocy 20: kod z podglądu, numer 20 | „Pasuje: kolejny tom 20”, Zew Nocy pierwszy |
| 2 | Chainsaw Man 24 albo inna nowość Waneko | jej seria na górze |
| 3 | nowość z tomem 2 ze Studio JG | bez grupy „Pasuje”, serie z samym tomem 1 na początku grup |
| 4 | „Zmień” serię w formularzu, potem „Anuluj” | formularz wraca z wpisanym tekstem |
| 5 | ERASED 1 | jak dotąd, bez wyraźnego opóźnienia |

**Wyniki (18.12.2026, telefon, tryb próbny, zgłoszone przez właściciela):**

| Test | Wynik |
|---|---|
| Zew Nocy 20: kod z podglądu, numer wpisany ręcznie | działa: seria pierwsza, w grupie „Pasuje: kolejny tom 20” |
| „Pałąc z tobą na tyłach sklepu” | działa: „Najbardziej podobne” na górze, potem „Z tej sesji” i „Ten sam prefiks ISBN” |
| Uzupełnianie istniejących tomów | działa bez zmian |

Nie zgłoszono osobno wyniku punktów 2, 3 i 4.
