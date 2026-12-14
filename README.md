# RootLab (macOS)
Nauka pentestingu od zera na prawdziwych maszynach, lokalnie i bez subskrypcji. Tylko Maci z Apple Silicon.

40 pokoi i 203 zadania: Linux (procesy, skrypty bash), sieci (DNS, TCP i UDP), HTTP, TLS, poczta (SMTP i POP3), analiza ruchu, Nmap, FTP, SMB,
Metasploit, aplikacje webowe, hasła, eskalacja uprawnień, raport z testu penetracyjnego oraz obrona: logi systemowe, logi WWW, centralne zbieranie logów, wykrywanie skanowania i password sprayingu, własne reguły wykrywania, analiza nagrań ruchu i DNS, reagowanie na incydent i raport z incydentu; forensics: kopia serwera i oś czasu, ślady w systemie plików, ukryte dane w plikach. Konta lokalne, XP, rangi, seria dni i ranking na tym komputerze.

Mapa drogi z czterema ścieżkami kariery (Podstawy, Junior Pentester, Obrona / SOC, Web i forensics), podzielonymi na moduły;
pokoje zapowiedziane są oznaczone „wkrótce”. Kto zna podstawy, może je pominąć testem (7 z 8 dobrych odpowiedzi). Terminal z kartami, schowkiem, szukaniem i zmianą czcionki. Statystyki w profilu
(czas aktywnej pracy, wykres XP, historia). Rozmiar tekstu i wysoki kontrast w Ustawieniach.

Interfejs po polsku i angielsku (treść pokoi na razie tylko po polsku). Wcześniej aplikacja nazywała się Pentest Academy;
konta i maszyny z tamtej wersji działają dalej.

## Pobranie

Gotowy `.dmg` jest w [wydaniach](https://github.com/RobertBudnik/try_hack_me_for_beginners/releases/latest).
Aplikacja nie jest podpisana przez Apple, więc przy pierwszym otwarciu macOS ją zablokuje:
Ustawienia systemowe → Prywatność i ochrona → „Otwórz mimo to”. Aplikacja sama informuje o nowej wersji.

## Uruchomienie

Ze źródeł (Node.js 22.12 lub nowszy): `npm install && npm start`. Instalator: `npm run dist` (`.dmg`, na razie niepodpisany).

## Laboratorium

Aplikacja sama pobiera [Limę](https://lima-vm.io) i stawia dwie maszyny: atakującą (Debian ARM64 + narzędzia Kali)
i cel „poligon” (Ubuntu ARM64 z celowo podatnymi usługami). Pokoje obrony dokładają trzecią maszynę, serwer SOC
(Ubuntu, ok. 4 GB), budowaną przy pierwszym wejściu do takiego pokoju. Cel wysyła na nią swoje logi, więc kursant widzi własne ataki.

- Pierwsze uruchomienie buduje maszyny bazowe w tle (potrzebny internet i ok. 20 GB wolnego miejsca). Potem lab działa bez internetu.
- Lab to kopie baz. „Zakończ i usuń” kasuje kopie, bazy zostają. Po zmianie szablonów bazy budują się od nowa.
- Sesja trwa 1, 2 lub 4 godziny (Ustawienia), można ją przedłużać.
- Gdy lab się wysypie: „Napraw” uruchamia go od nowa, „Zbuduj od nowa” przebudowuje maszyny. W Ustawieniach widać zajęte miejsce i można usunąć wszystkie maszyny.
- Sieć `user-v2`, bez bridge i bez przekierowań portów. Firewall w maszynach wypuszcza ruch tylko do podsieci laboratorium.
  Uczeń ma na maszynie atakującej `sudo`, więc ten firewall chroni przed pomyłką, nie przed celowym obejściem.
- Strony celu otworzysz w zwykłej przeglądarce: firma `http://127.0.0.1:8000`, DVWA `http://127.0.0.1:8080` (tunel SSH tylko na `127.0.0.1`; gdy port jest zajęty, aplikacja pokaże inny). Są celowo dziurawe, więc na czas labu dostęp do nich ma każdy program na tym Macu; z sieci lokalnej są niedostępne.

Bez interfejsu: `node lab/cli.js preflight|start|status|extend|soc|destroy`.

## Dla autora treści

- Zadania: `lab/content.js`, mapa ścieżek: `lab/map.js`. Cel i serwer SOC: `lab/scenarios/poligon/`.
- `node test/verify-rooms.js` przy działającym labie sprawdza, że każde zadanie da się rozwiązać.
- Poprzednia wersja z symulacjami: tag `symulacje-v1`.

Atakuj wyłącznie maszyny tego laboratorium albo systemy, na które masz pisemną zgodę.

## Licencja

GPL-3.0 lub nowsza, pełny tekst w pliku [LICENSE](LICENSE). Możesz używać, zmieniać i rozpowszechniać kod, ale zmienione wersje muszą zostać udostępnione na tej samej licencji.
