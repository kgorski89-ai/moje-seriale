# Moje seriale – mapa kodu i zasady

Prywatna PWA na telefon z Androidem: dziennik obejrzanych seriali i filmów, zamiast trakt.tv. Czysty JavaScript (moduły ES), bez frameworka, kroku budowania i AI. Dane są w telefonie, kopia na Dysku Google.

Ogólne zasady dla wszystkich aplikacji: `../ZASADY_APLIKACJI.md`. Przeczytaj je przed większą zmianą. Instrukcja dla Karola: `INSTRUKCJA.md`.

## Gdzie co jest

Najpierw znajdź miejsce wyszukiwaniem, potem czytaj tylko ten fragment. Pliki `app.js` i `views.js` są podzielone nagłówkami `// ───────── Nazwa ─────────`.

| Plik | Co w nim jest | Kiedy tu zajrzeć |
|---|---|---|
| `docs/js/config.js` | numer wersji, adresy TMDB, język i kraj | nowa wersja |
| `docs/js/logic.js` | czysta logika: postęp, premiery, polecenia, statystyki, wagi, dostępność na platformach | reguły i obliczenia |
| `docs/js/store.js` | dane w IndexedDB: `S.user` (biblioteka), `S.set` (ustawienia), `S.cat` (dane z TMDB) | zapis i odczyt, nowe pole |
| `docs/js/tmdb.js` | pytania do TMDB | wyszukiwanie, odcinki, źródła poleceń |
| `docs/js/sekcje.js` | stałe sekcje w „Odkrywaj” | zmiana list tytułów |
| `docs/js/importer.js` | import: ZIP z Trakt, CSV z IMDb, wklejona lista | wczytywanie danych |
| `docs/js/backup.js` | połączenie ze skryptem kopii | kopia, odtwarzanie |
| `docs/js/views.js` | HTML ekranów i okien (`widok…`, `okno…`), nie zmienia danych | treść i układ ekranu |
| `docs/js/app.js` | nawigacja, reakcje na dotknięcia, dymek z „Cofnij” | działanie przycisków |
| `docs/js/html.js` | bezpieczne wstawianie tekstu, ikony | nowa ikona |
| `docs/css/app.css` | wygląd; kolory są zmiennymi w `:root` na początku | styl |
| `docs/sw.js` | praca bez internetu | nowy plik w `docs/` |
| `google/kopia.gs` | skrypt Google: kopia i e-maile o premierach | treść kopii, e-maile |
| `test/` | testy i `serwer.py` z wymyślonymi danymi zamiast TMDB | po każdej zmianie |

## Testy

Uruchom `python test/serwer.py 8765`, otwórz `http://localhost:8765` i wykonaj w konsoli strony:

```js
const r = [];
for (const t of ['testy', 'testy-polecen', 'testy-kopii']) {
  const w = await (await import(`/test/${t}.js`)).default(), b = w.filter(x => !x.startsWith('OK'));
  r.push(`${t}: ${w.length - b.length} z ${w.length}`, ...b);
}
r
```

Testy czyszczą dane podglądu, tylko na localhost. Nowa funkcja i naprawiony błąd dostają test. Prawdziwej bazy TMDB i telefonu testy nie sprawdzają, powiedz o tym Karolowi.

## Publikacja

1. Podbij `WERSJA` w `docs/js/config.js` (jedyne miejsce, widać ją na dole Ustawień).
2. Zapis w Gicie i `git push` na `main`. GitHub Pages publikuje folder `docs/`.
3. Porównaj pliki na stronie z lokalnymi, potem napisz Karolowi, co sprawdzić na telefonie.
4. Zmianę w `google/kopia.gs` Karol wkleja ręcznie. Wdrożenie: Zarządzaj wdrożeniami → Nowa wersja, nigdy „Nowe wdrożenie”.

## Pułapki

- **Repozytorium jest publiczne.** Klucz TMDB i dane połączenia są tylko w telefonie. Folder `prywatne/` i ZIP z Trakt (zawiera token konta) nigdy nie trafiają do Gita ani do odpowiedzi.
- **Wspólny adres z innymi aplikacjami.** Baza nazywa się `moje-seriale`, pamięci `aplikacja-…` i `plakaty-…`. `sw.js` usuwa tylko własne pamięci.
- **Nowy plik w `docs/js/`** dopisz do `PLIKI` w `docs/sw.js`, inaczej aplikacja nie otworzy się bez internetu.
- **Seriale i filmy to osobne zbiory** (`S.user.shows`, `S.user.movies`). Przy zmianie jednego sprawdź, czy drugi też jej potrzebuje.
- **Inna liczba odcinków niż na Netflixie to nie błąd kodu.** TMDB zapisuje podział pierwszego nadawcy, np. „Cunk on Cinema” (335981) ma 3 odcinki BBC zamiast 6 z Netflixa. Inne podziały są w `episode_groups`, ale często puste.
- **Platformy w filtrach.** Listy z TMDB nie mówią, gdzie tytuł jest dostępny, więc `dostepneNa` pyta o każdy osobno (najwyżej 100 z listy, pamięć 7 dni). Sklepy (np. Google Play) są pominięte w `SKLEPY`, obejmuje je „Za dopłatą”.
- **Stare dane muszą działać.** Nowe pola są opcjonalne, nazw zapisanych pól nie zmieniaj.

## Ustalenia Karola

- Prostota przede wszystkim: 4 stopnie ocen, daty obejrzenia niepotrzebne.
- Polecenia w około 80% wynikają z oglądania. Oceny mają mały wpływ, ich brak żadnego. „Nie polecaj” uczy system.
- Filtr platform (29.12.2026): w „Odkrywaj” i „Moje”, platforma = abonament i darmowe. „Za dopłatą” to osobny przycisk, domyślnie wyłączony.
- Interfejs i rozmowa po polsku, w tekstach półpauza (–), nigdy długa pauza.
