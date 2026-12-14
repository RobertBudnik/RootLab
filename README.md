# RootLab

Aplikacja na macOS do nauki testów penetracyjnych i pracy w SOC od zera, po polsku. Każdy pokój ma krótką teorię i zadania, a odpowiedzi zdobywasz na prawdziwych maszynach wirtualnych, które aplikacja sama stawia na Twoim Macu. Bez subskrypcji i bez konta w chmurze.

![Pokój z działającym labem: zadania po lewej, terminal maszyny atakującej po prawej](docs/img/pokoj-lab.png)

## Co jest w środku

- **40 pokoi i 203 zadania** w czterech ścieżkach: Podstawy, Junior Pentester, Obrona / SOC oraz Web i forensics.
- **Laboratorium na Twoim Macu.** Maszyna atakująca z narzędziami Kali, cel z celowo podatnymi usługami i serwer SOC z logami. Działają w prywatnej sieci, niewidocznej z sieci domowej.
- **Ścieżka SOC to jedna sprawa.** Włamanie na serwer web01 badasz od logów, przez nagranie ruchu i dane wynoszone przez DNS, po listę wskaźników włamania i raport.
- **Narzędzia, które sprawdzają pracę.** Reguły wykrywania, lista IOC, raport z incydentu i raport z testu penetracyjnego są oceniane na maszynach labu. Narzędzie mówi, czego brakuje, ale nie podaje odpowiedzi.
- **Postęp jak w grze.** XP, sześć rang, seria dni z wieczornym przypomnieniem, 16 odznak, ranking na tym komputerze i test, którym można pominąć Podstawy.
- **Wygoda.** Wyszukiwarka pokoi, notatki przy każdym pokoju, skróty klawiszowe, jasny i ciemny motyw, większy tekst i wysoki kontrast. Interfejs po polsku i angielsku, treść pokoi po polsku.

| Mapa drogi | Pokój SOC | Profil |
|---|---|---|
| ![Ekran Nauka z mapą drogi](docs/img/nauka.png) | ![Pokój SOC z sesją SSH na serwerze analityka](docs/img/pokoj-soc.png) | ![Profil z odznakami](docs/img/profil.png) |

Opis każdego ekranu ze zrzutami: **[przewodnik po ekranach](docs/EKRANY.md)**.
Jak to działa od środka: **[architektura](docs/ARCHITEKTURA.md)**.

## Wymagania

- Mac z Apple Silicon (M1 lub nowszy) i macOS 13.5 lub nowszy
- co najmniej 8 GB RAM (z 16 GB jest wygodniej)
- ok. 20 GB wolnego miejsca i internet przy pierwszym uruchomieniu; potem lab działa offline

Aplikacja sprawdza te warunki sama i mówi, czego brakuje.

## Instalacja

Najprościej jednym poleceniem w Terminalu. Pobiera najnowsze wydanie z GitHuba, sprawdza jego sumę SHA-256, instaluje RootLab w Aplikacjach i uruchamia go:

```bash
curl -fsSL https://raw.githubusercontent.com/RobertBudnik/try_hack_me_for_beginners/main/skrypty/instaluj.sh | bash
```

Tak zainstalowany RootLab otwiera się od razu, bez wchodzenia w Ustawienia systemowe. Aplikacja nie jest podpisana certyfikatem Apple, ale macOS pyta o zgodę tylko przy plikach pobranych przeglądarką.

Możesz też pobrać plik `.dmg` z [najnowszego wydania](https://github.com/RobertBudnik/try_hack_me_for_beginners/releases/latest) i przeciągnąć RootLab do Aplikacji. Wtedy za pierwszym razem trzeba zezwolić na uruchomienie: Ustawienia systemowe → Prywatność i ochrona → „Otwórz mimo to”.

Przy pierwszym starcie RootLab pobiera [Limę](https://lima-vm.io) i w tle buduje maszyny bazowe. Zależnie od łącza trwa to od kilkunastu do kilkudziesięciu minut, a w tym czasie możesz już czytać pokoje. Potem lab startuje w kilkanaście sekund.

## Aktualizacje

RootLab sprawdza GitHuba przy starcie i co 6 godzin. Gdy jest nowsza wersja, u góry okna pojawia się pasek z przyciskiem „Zaktualizuj”. Aplikacja pobiera wtedy nową wersję, sprawdza jej sumę SHA-256 podaną przez GitHuba, a po kliknięciu „Uruchom ponownie” podmienia się i startuje od nowa. Jeśli nie klikniesz, aktualizacja zainstaluje się przy najbliższym zamknięciu programu. Nie trzeba niczego zezwalać w Ustawieniach systemowych.

Przy uruchomieniu z obrazu `.dmg` albo spoza zapisywalnego folderu przycisk otwiera stronę wydania, a nową wersję instaluje polecenie z sekcji Instalacja.

## Ze źródeł

Mac przygotowuje jedno polecenie. Instaluje to, czego brakuje (narzędzia Xcode, Homebrew, Node.js 22.12+, GitHub CLI), loguje do GitHuba, pobiera repozytorium, jeśli masz tylko rozpakowany ZIP, i instaluje zależności:

```bash
bash skrypty/przygotuj-maca.sh
```

Potem w folderze repozytorium:

| Polecenie | Co robi |
|---|---|
| `npm start` | uruchamia RootLab ze źródeł |
| `npm run aktualizuj` | pobiera najnowsze zmiany z GitHuba i zależności |
| `npm run wydanie` | buduje `.dmg` i publikuje wydanie na GitHubie z wersją z `package.json` |
| `npm run dist` | tylko buduje `.dmg` do folderu `dist/` |

Lab da się też obsłużyć bez okna aplikacji:

```bash
node lab/cli.js preflight
```

Dostępne polecenia: `preflight`, `start`, `status`, `extend`, `soc`, `destroy`.

## Bezpieczeństwo

- Maszyny działają w sieci `user-v2` Limy, bez mostka do Wi-Fi i bez przekierowań portów. Z sieci lokalnej są niewidoczne.
- Firewall w każdej maszynie wypuszcza ruch tylko do podsieci laboratorium, więc z labu nie da się zaatakować niczego w internecie. Na maszynie atakującej masz `sudo`, więc ta blokada chroni przed pomyłką, a nie przed celowym obejściem.
- Strony celu (firma i DVWA) otwierają się w zwykłej przeglądarce przez tunel SSH na `127.0.0.1`. Na czas labu każdy program na tym Macu może się z nimi połączyć.
- Konta są lokalne, a hasła zapisane jako skrót scrypt. Nic nie trafia na żaden serwer.

Atakuj wyłącznie maszyny tego laboratorium albo systemy, na które masz pisemną zgodę właściciela.

## Dla autorów treści

- Pokoje i zadania: [`lab/content.js`](lab/content.js), mapa ścieżek: [`lab/map.js`](lab/map.js).
- Maszyny i ich usługi: [`lab/scenarios/poligon/`](lab/scenarios/poligon/).
- Przy działającym labie `node test/verify-rooms.js` rozwiązuje każde zadanie na żywych maszynach i sprawdza, czy odpowiedź się zgadza.

Szczegóły, w tym jak dodać pokój, są w [architekturze](docs/ARCHITEKTURA.md#jak-dodać-pokój).

Wcześniej aplikacja nazywała się Pentest Academy. Konta i maszyny z tamtej wersji działają dalej. Pierwsza wersja, z symulacjami zamiast maszyn, ma tag `symulacje-v1`.

## Licencja

GPL-3.0 lub nowsza, pełny tekst w pliku [LICENSE](LICENSE). Możesz używać, zmieniać i rozpowszechniać kod, ale zmienione wersje muszą zostać udostępnione na tej samej licencji.
