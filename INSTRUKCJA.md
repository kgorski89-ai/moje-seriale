# Moje seriale: uruchomienie

Zrobisz to raz. Kroki 1–3 wystarczą, żeby korzystać z aplikacji. Krok 4 dodaje kopię na Dysku Google i e-maile o premierach.

## 1. Klucz TMDB (baza filmów i seriali)

1. Załóż konto na <https://www.themoviedb.org/signup> i potwierdź e-mail.
2. Otwórz <https://www.themoviedb.org/settings/api> i poproś o klucz do użytku osobistego, niekomercyjnego.
3. Skopiuj „Klucz API”. Wkleisz go w aplikacji w telefonie.

Klucz zostaje w telefonie i na Twoim koncie Google. Nie wpisuj go do plików w tym folderze, bo są publiczne.

## 2. Adres aplikacji

Aplikacja jest opublikowana pod adresem <https://kgorski89-ai.github.io/moje-seriale/>.
Pliki strony są w folderze `docs`, a repozytorium musi zostać publiczne, bo darmowe konto GitHub inaczej nie pokaże strony.

## 3. Instalacja na Androidzie

1. Otwórz ten adres w Chrome na telefonie.
2. Menu **⋮ → Dodaj do ekranu głównego → Zainstaluj**.
3. Wklej klucz TMDB.
4. Pobierz dane z Trakt: <https://trakt.tv/settings/data> → **Raw Export → Export now**. Link do pliku ZIP przyjdzie e-mailem.
5. W aplikacji: **Ustawienia → Wczytaj plik z Trakt** i wskaż ZIP, bez rozpakowywania.

Import możesz powtarzać. Nic się nie zdubluje.

### Lista tytułów z IMDb lub innej strony (nieobowiązkowe)

1. Na <https://www.imdb.com> otwórz swoją listę i wybierz eksport w prawym górnym rogu.
2. Pobierz gotowy plik ze strony <https://www.imdb.com/exports/>.
3. W aplikacji: **Ustawienia → Wczytaj listę**. Wybierz jedną ze swoich list albo wpisz nazwę nowej. Znajdziesz ją w zakładce **Moje**.

W tym samym miejscu można wkleić tytuły skopiowane skądkolwiek, po jednym w wierszu, np. „Spartacus 2010”.

## 4. Dysk Google

Najwygodniej na komputerze.

1. Otwórz <https://script.new>. Usuń to, co jest w edytorze, i wklej całą zawartość pliku `google/kopia.gs`.
2. Zapisz (Ctrl+S). Adres aplikacji jest już wpisany.
3. U góry wybierz funkcję **uruchom** i kliknij **Uruchom**. Google poprosi o zgodę i ostrzeże, że aplikacja jest niezweryfikowana, bo to Twój prywatny skrypt: **Zaawansowane → Otwórz**.
   Zgoda obejmuje Dysk, Arkusze i wysyłanie e-maili. Skrypt zapisuje tylko w folderze „Moje seriale (kopia)” i pisze tylko do Ciebie.
4. **Wdróż → Nowe wdrożenie → Aplikacja internetowa**. Ustaw „Wykonaj jako: **Ja**” i „Kto ma dostęp: **Wszyscy**”, potem **Wdróż**.
   „Wszyscy” jest potrzebne, żeby telefon mógł wysłać kopię. Bez tajnego klucza skrypt nic nie zapisze ani nie pokaże.
5. Otwórz adres kończący się na `/exec`. Skrypt wyśle Ci e-mail „Moje seriale: połącz telefon”.
6. Otwórz ten e-mail **na telefonie** i dotknij linku w Chrome. Gotowe.

Zachowaj ten e-mail. Po zmianie telefonu ten sam link wczyta całą bibliotekę. Nikomu go nie przesyłaj.

W folderze na Dysku znajdziesz:

- `moje-seriale.json`: aktualna kopia,
- `kopia-ROK-tydzien-NR.json`: starsze kopie z ostatnich 8 tygodni,
- `Moje seriale`: ten sam zbiór jako arkusz do przeglądania. Nie wpisuj tam zmian, bo kolejna kopia je nadpisze.

## Kiedy powstaje kopia

Raz dziennie, gdy używasz aplikacji i coś się zmieniło. Zmiany zrobione później tego samego dnia zapiszą się przy następnym otwarciu, w kolejnym dniu. Przycisk **Zrób kopię teraz** jest w Ustawieniach.

## Gdy liczba odcinków się nie zgadza

Baza TMDB zapisuje odcinki tak, jak pokazał je pierwszy nadawca. Netflix czasem dzieli serial inaczej, np. „Kino oczami Cunk” ma w BBC 3 odcinki po 30 minut, a na Netflixie 6 po 15 minut. Zaznaczaj wtedy odcinki proporcjonalnie, a po obejrzeniu całości wybierz **Zaznacz cały serial**. Podział w bazie sprawdzisz przyciskiem **Więcej → Strona w TMDB**.

## Dla ciekawych: podgląd na komputerze

`python test/serwer.py`, potem <http://localhost:8765> i klucz `test`. Tytuły są wtedy wymyślone.
