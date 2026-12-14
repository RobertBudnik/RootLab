# Przewodnik po ekranach

Każdy ekran RootLab po kolei: co na nim widać, jak z niego korzystać i jak działa pod spodem. Zrzuty pochodzą z wersji 1.14 i konta pokazowego z kilkoma tygodniami nauki.

Kod interfejsu jest w trzech plikach: [`src/app.js`](../src/app.js) rysuje ekrany, [`src/labpane.js`](../src/labpane.js) obsługuje panel labu i terminal, a [`src/i18n.js`](../src/i18n.js) trzyma teksty po polsku i angielsku. Okno nie ma dostępu do systemu plików ani do Node.js. Każdą operację zleca procesowi głównemu przez kanały IPC opisane w [architekturze](ARCHITEKTURA.md#kanały-ipc).

**Spis ekranów**

1. [Logowanie i zakładanie konta](#1-logowanie-i-zakładanie-konta)
2. [Samouczek](#2-samouczek)
3. [Nauka: mapa drogi](#3-nauka-mapa-drogi)
4. [Wyszukiwarka pokoi](#4-wyszukiwarka-pokoi)
5. [Ścieżka](#5-ścieżka)
6. [Ścieżka zablokowana i test z Podstaw](#6-ścieżka-zablokowana-i-test-z-podstaw)
7. [Pokój z laboratorium](#7-pokój-z-laboratorium)
8. [Odpowiedzi i podpowiedzi](#8-odpowiedzi-i-podpowiedzi)
9. [Pokój SOC](#9-pokój-soc)
10. [Ranking](#10-ranking)
11. [Profil](#11-profil)
12. [Ustawienia](#12-ustawienia)
13. [Jasny motyw i wersja angielska](#13-jasny-motyw-i-wersja-angielska)
14. [Skróty klawiszowe](#14-skróty-klawiszowe)

---

## 1. Logowanie i zakładanie konta

![Ekran logowania z formularzem i podglądem ścieżek](img/logowanie.png)

Pierwszy ekran po uruchomieniu. Po lewej stronie jest krótko, czym jest RootLab: cztery ścieżki z zawodami, do których prowadzą, i przykładowy skan z terminala. Po prawej formularz.

- **Nick i hasło** (min. 6 znaków). Konto istnieje tylko na tym komputerze, więc nie ma e-maila ani resetu hasła przez internet.
- **Twój poziom** ustawia, którą ścieżkę aplikacja podsunie jako pierwszą. Od zera zaczyna od Podstaw, a wyższe poziomy kierują do ścieżek kariery.
- Pod formularzem przełącza się język interfejsu.

**Jak to działa.** Formularz wywołuje `lab.register` albo `lab.login` (kanały `user:register`, `user:login`). Konta są w pliku `konta.json` w `~/Library/Application Support/pentest-academy-lab/`. Hasło jest zapisane jako skrót scrypt z losową solą i porównywane w stałym czasie (`timingSafeEqual`). Podgląd ścieżek rysuje funkcja `statics()` z tej samej mapy, której używa ekran Nauka, więc liczby pokoi i zadań zawsze się zgadzają.

## 2. Samouczek

![Samouczek na pierwszym ekranie nowego konta](img/samouczek.png)

Nowe konto zaczyna od czterech krótkich kart: czym jest laboratorium, jak uruchomić lab, gdzie wpisywać odpowiedzi i jak zdobywać XP. Można go pominąć.

**Jak to działa.** Funkcja `tour()` w `app.js`. Po zamknięciu kanał `user:onboarded` zapisuje w koncie, że samouczek był widziany, więc nie wraca po ponownym zalogowaniu.

## 3. Nauka: mapa drogi

![Ekran Nauka: karta powrotu do pokoju, statystyki i mapa drogi](img/nauka.png)

Ekran główny. Od góry:

- **Karta „Wróć do pokoju”** z ostatnio ruszanym, nieskończonym pokojem i paskiem postępu. Gdy takiego nie ma, karta proponuje pierwszy niedokończony pokój w otwartej ścieżce na Twoim poziomie.
- **Cztery kafelki:** ranga i ile XP brakuje do następnej, suma XP, seria dni i liczba ukończonych pokoi.
- **Wyszukiwarka** (opisana niżej).
- **Mapa drogi:** Podstawy u góry, pod nimi trzy ścieżki kariery. Każda karta pokazuje poziom trudności, zawód, liczbę pokoi (także zapowiedzianych) i postęp. Znacznik „Tu jesteś” stoi przy ścieżce, w której jest proponowany pokój.

**Jak to działa.** `showLearn()` i `nextRoom()` w `app.js`. Mapa ścieżek jest w [`lab/map.js`](../lab/map.js): ścieżka składa się z modułów, a moduł z pokojów albo zapowiedzi oznaczonych `soon()`. Pokoje mogą należeć do kilku ścieżek naraz (np. kryptografia jest w Podstawach i w Forensics), a postęp liczy się raz.

## 4. Wyszukiwarka pokoi

![Wyniki wyszukiwania dla słowa „hasl”](img/wyszukiwarka.png)

Pole nad mapą szuka w tytułach pokoi, nazwach sekcji, treści zadań, nazwach ścieżek i w Twoich notatkach. Wielkość liter i polskie znaki nie mają znaczenia, więc „hasl” znajdzie „hasła” i „hasło”. Kilka słów zawęża wynik.

Przyciski obok filtrują listę: wszystkie pokoje, nieukończone, ukończone albo te z notatkami. Działają też bez wpisanego słowa, np. jako lista wszystkiego, co zostało do zrobienia. W czasie szukania mapa się chowa. Pokoje z zablokowanej ścieżki są wyszarzone i mają opis blokady.

**Jak to działa.** `searchResults()` i `refreshSearch()` w `app.js`. Tekst jest sprowadzany do małych liter bez znaków diakrytycznych (`normalize('NFKD')`). Wyniki odświeżają tylko swój kontener, dzięki czemu pole wyszukiwania nie traci kursora w trakcie pisania.

## 5. Ścieżka

![Ścieżka Junior Pentester z modułami i pokojami](img/sciezka.png)

Po kliknięciu karty na mapie. U góry zawód, opis, postęp i lista umiejętności, których uczy ścieżka. Niżej moduły z pokojami po kolei. Przy każdym pokoju widać szacowany czas, liczbę zadań i pasek postępu. Ukończone mają znaczek ✓, następny do zrobienia ma etykietę „Następny”, a pokoje na serwerze SOC znaczek 🛡️ SOC. Zapowiedzi są wyszarzone z dopiskiem „Wkrótce”.

**Jak to działa.** `showPath()` w `app.js`. Treść ścieżek przychodzi z procesu głównego (`store.content()`) bez odpowiedzi do zadań. Podpowiedź do zadania trafia do okna dopiero po jej odsłonięciu, więc nie da się jej podejrzeć w narzędziach deweloperskich.

## 6. Ścieżka zablokowana i test z Podstaw

| Zablokowana ścieżka | Test z Podstaw |
|---|---|
| ![Ścieżka Junior Pentester zablokowana dla nowego konta](img/sciezka-zablokowana.png) | ![Test z Podstaw: pytania jednokrotnego wyboru](img/test-poziomujacy.png) |

Ścieżki kariery otwierają się po zrobieniu 80% zadań z Podstaw. Kto zna podstawy, może zamiast tego zdać test: 8 pytań z Linuksa, sieci, HTTP i kodowania. Siedem dobrych odpowiedzi otwiera wszystkie ścieżki. Za test nie ma XP, więc nie da się nim nabić rankingu.

**Jak to działa.** `locked()` i `showPlacement()` w `app.js`, pytania i ocena w [`lab/placement.js`](../lab/placement.js). Okno dostaje same pytania (`placement:get`) i wysyła tylko wybrane odpowiedzi (`placement:submit`). Ocenia proces główny, a zdany test zapisuje w koncie (`store.skip`).

## 7. Pokój z laboratorium

![Pokój Nmap: zadania, notatki i panel ukończenia po lewej, terminal maszyny atakującej po prawej](img/pokoj-lab.png)

Tu odbywa się nauka. Okno dzieli się na dwie części.

**Po lewej treść pokoju.** Sekcje rozwijają się jak akordeon. Każda ma krótką teorię, przykładową składnię polecenia (bez gotowego rozwiązania) i pytania. Niżej:

- **Moje notatki:** pole zapisywane samo chwilę po pisaniu i przy wyjściu z pokoju. Obok widać godzinę ostatniego zapisu. Notatki są przeszukiwane i zbierane na profilu.
- **Pokój ukończony:** zdobyte XP, liczba zadań i podpowiedzi oraz przycisk do następnego pokoju.

**Po prawej panel labu.** Przed startem jest tu przycisk „Uruchom lab” i krótka instrukcja. Po starcie panel pokazuje:

- adres celu i czas do końca sesji,
- przyciski otwierające strony celu w przeglądarce (strona firmy i DVWA) przez tunel na `127.0.0.1`,
- „+1 h”, które przedłuża sesję, i „Zakończ i usuń”, które kasuje kopie maszyn (maszyny bazowe zostają),
- terminal maszyny atakującej z kartami (⌘T), kopiowaniem i wklejaniem (⌘C, ⌘V albo menu pod prawym przyciskiem), szukaniem (⌘F) i zmianą czcionki (⌘+, ⌘−, ⌘0).

Gdy coś pójdzie nie tak, panel pokazuje dokładny błąd i dwa przyciski: „Napraw” uruchamia lab od nowa, a „Zbuduj od nowa” przebudowuje maszyny.

**Jak to działa.** Treść rysują `roomPane()` i `question()` w `app.js`, panel labu `src/labpane.js`. Terminal to [xterm.js](https://xtermjs.org) w oknie i [node-pty](https://github.com/microsoft/node-pty) w procesie głównym, który uruchamia `limactl shell` na maszynie atakującej. Dane płyną kanałami `term:open`, `term:input` i `term:data`. Notatki zapisuje kanał `user:note` bez przerysowania strony, a `flushNote()` dopisuje to, co zostało, przy każdym przejściu do innego ekranu.

## 8. Odpowiedzi i podpowiedzi

![Zadanie z błędną odpowiedzią i odsłoniętą podpowiedzią](img/zadanie-podpowiedz.png)

Odpowiedź wpisuje się w pole pod pytaniem. Wielkość liter i spacje na końcach nie mają znaczenia. Zła odpowiedź potrząsa kartą i pokazuje „Jeszcze nie. Spróbuj ponownie.”. Dobra dodaje XP z krótką animacją i zamyka zadanie.

Każde zadanie ma podpowiedź. Podpowiedzi naprowadzają, ale nie zawierają gotowych poleceń. Odsłonięcie podpowiedzi obniża nagrodę za to zadanie o połowę. Za zadania z poziomu 1, 2 i 3 jest odpowiednio 10, 20 i 30 XP.

**Jak to działa.** Kanał `user:answer` porównuje odpowiedź w procesie głównym z listą dopuszczalnych odpowiedzi z `content.js`. Okno nigdy nie zna poprawnej odpowiedzi. Wpisany tekst i komunikaty błędów przetrwają przerysowanie pokoju, np. gdy w tle zmieni się stan labu.

## 9. Pokój SOC

![Pokój o logach Linuksa z sesją SSH na serwerze SOC](img/pokoj-soc.png)

Pokoje ścieżki Obrona / SOC (i część Forensics) potrzebują trzeciej maszyny: serwera analityka. Pierwsze wejście do takiego pokoju pokazuje przycisk „Włącz serwer SOC”. Panel labu dostaje wtedy drugi adres, a w terminalu logujesz się na serwer przez SSH jako `analityk`.

Na serwerze czekają katalogi z materiałem do sprawy: `sprawy` (logi), `dowody` (kopia serwera, nagranie ruchu, podejrzane pliki), `reguly` i `raport`. Są tam też narzędzia, które oceniają pracę: `regula` (reguły wykrywania), `ioc` (lista wskaźników włamania) i `raport` (raport z incydentu). Raport z testu penetracyjnego sprawdza `raport-testu` na maszynie atakującej.

**Jak to działa.** `socNote()` w `app.js` i `enableSoc()` w [`lab/orchestrator.js`](../lab/orchestrator.js). Pierwszy raz buduje się maszyna bazowa SOC (kilka minut), potem tylko jej kopia. Cel wysyła swoje logi do serwera przez rsyslog, więc w pokoju o centralnych logach widać własne ataki.

## 10. Ranking

![Ranking z podium i kartą postępu](img/ranking.png)

Gracze z tego komputera, ułożeni według XP. Przy trzech lub więcej osobach pierwsza trójka stoi na podium. Ranking pokazuje pięć miejsc wokół Ciebie, więc nawet przy wielu kontach widzisz najbliższych rywali. Niżej Twoja karta z rangą, paskiem do następnej rangi i tygodniem serii oraz panel „Jak piąć się w górę”.

**Jak to działa.** `showRank()` w `app.js` i `leaderboard()` w [`lab/store.js`](../lab/store.js). Rangi mają progi 0, 100, 300, 600, 1000 i 1400 XP: Nowicjusz, Adept, Zwiadowca, Junior Pentester, Pentester, Mistrz poligonu.

## 11. Profil

| Odznaki | Notatki i ścieżki | Statystyki |
|---|---|---|
| ![Profil: nagłówek i odznaki](img/profil.png) | ![Profil: seria, postęp ścieżek, konto i notatki](img/profil-notatki.png) | ![Profil: czas pracy, wykres XP i historia](img/profil-statystyki.png) |

Profil zbiera wszystko o koncie:

- **Nagłówek:** ranga, pasek do następnej, seria, liczba zadań i odznak.
- **Odznaki:** 16 odznak, m.in. za pierwszą flagę, pokoje bez podpowiedzi, serię 7 i 30 dni, zadanie rozwiązane w nocy i ukończenie każdej ścieżki. Nieodblokowane są wyszarzone z opisem, jak je zdobyć.
- **Seria i ścieżki:** dni tygodnia z nauką i postęp w każdej ścieżce. Jeden dzień przerwy w tygodniu nie przerywa serii.
- **Konto:** zapis i wczytanie kopii postępów (plik JSON bez hasła) oraz wylogowanie. Wczytanie kopii dodaje zadania i notatki, niczego nie usuwa.
- **Moje notatki:** wszystkie notatki od najnowszej; kliknięcie otwiera pokój.
- **Statystyki:** czas aktywnej pracy (dziś, 7 dni, łącznie), odsetek zadań bez podpowiedzi, wykres XP z 30 dni i historia zadań.

**Jak to działa.** `showProfile()`, `badgesPanel()`, `notesList()` i `statsPanel()` w `app.js`, odznaki w [`lab/badges.js`](../lab/badges.js). Czas pracy liczy się z aktywności: pisania w terminalu i wysyłania odpowiedzi. Przerwy dłuższe niż 5 minut są pomijane.

## 12. Ustawienia

![Ustawienia: język, motyw, tekst, kontrast, przypomnienie, sesja, czcionka terminala](img/ustawienia.png)

- **Język:** polski albo angielski (treść pokoi zostaje po polsku).
- **Motyw:** jak system, jasny albo ciemny.
- **Rozmiar tekstu:** 100, 115 albo 130%. **Wysoki kontrast:** czarne (albo białe w jasnym motywie) tło, białe linie i mocniejsze kolory.
- **Przypomnienie o serii:** powiadomienie macOS o 19, 20 albo 21, jeśli masz serię, a danego dnia nie było zadania. Treść mówi, czy seria przepadnie o północy, czy przetrwa na dniu przerwy. Działa, gdy RootLab jest uruchomiony, także z zamkniętym oknem.
- **Czas sesji labu:** 1, 2 albo 4 godziny. Po tym czasie lab sam się sprząta.
- **Czcionka terminala:** od 11 do 20 px.
- **Miejsce na dysku:** ile zajmują maszyny i przycisk, który usuwa wszystkie (także bazowe).
- Po prawej zmiana hasła i usunięcie konta.

**Jak to działa.** Ustawienia są w `settings.json`, a [`lab/settings.js`](../lab/settings.js) przyjmuje tylko wartości z listy dozwolonych. Przypomnienie to [`lab/reminder.js`](../lab/reminder.js): sprawdza stan co 5 minut i pokazuje najwyżej jedno powiadomienie dziennie.

## 13. Jasny motyw i wersja angielska

| Jasny motyw | Interfejs po angielsku |
|---|---|
| ![Ekran Nauka w jasnym motywie](img/jasny-motyw.png) | ![Ekran Learn po angielsku](img/english.png) |

Przycisk ☀️/🌙 w górnym pasku przełącza motyw od razu i zapisuje wybór. „Jak system” zostaje do wyboru w Ustawieniach. Terminal labu jest ciemny w obu motywach.

**Jak to działa.** Proces główny ustawia `nativeTheme.themeSource`, a CSS reaguje na `prefers-color-scheme`. Dzięki temu okno ma od startu dobry kolor tła i nie mruga przy uruchomieniu.

## 14. Skróty klawiszowe

| Skrót | Działanie |
|---|---|
| `/` albo ⌘K | przejście do wyszukiwarki |
| Esc | wyczyszczenie wyszukiwania, potem powrót: z pokoju do ścieżki, ze ścieżki do mapy |
| ⌘1, ⌘2, ⌘3, ⌘4 | Nauka, Ranking, Profil, Ustawienia |
| ⌘T (w terminalu) | nowa karta terminala |
| ⌘C, ⌘V (w terminalu) | kopiowanie i wklejanie |
| ⌘F (w terminalu) | szukanie w terminalu |
| ⌘+, ⌘−, ⌘0 (w terminalu) | większa, mniejsza i domyślna czcionka |

Gdy piszesz w terminalu albo w polu tekstowym, skróty aplikacji nie przechwytują klawiszy.
