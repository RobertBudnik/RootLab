# Architektura

Jak RootLab jest zbudowany: z jakich części się składa, jak stawia maszyny, jak trzyma dane i jak sprawdza, że zadania da się rozwiązać. Opis ekranów jest w [przewodniku po ekranach](EKRANY.md).

## W skrócie

RootLab to aplikacja [Electron](https://www.electronjs.org) bez frameworka do interfejsu: zwykły HTML, CSS i JavaScript. Maszyny wirtualne stawia [Lima](https://lima-vm.io) na wbudowanej wirtualizacji macOS (`vz`). Cała treść kursu, konta i postępy są lokalne.

```mermaid
flowchart LR
  subgraph Okno["Okno (renderer, sandbox)"]
    APP["app.js<br/>ekrany"]
    PANE["labpane.js<br/>panel labu, xterm.js"]
  end
  PRE["preload.js<br/>window.lab"]
  subgraph Main["Proces główny (Node.js)"]
    IPC["ipc.js"]
    STORE["store.js<br/>konta, XP"]
    ORCH["orchestrator.js<br/>maszyny"]
    REM["reminder.js"]
    PTY["node-pty"]
  end
  subgraph Lima["Lima (vz)"]
    ATT["pa-lab-attacker<br/>Debian + Kali"]
    TGT["pa-lab-target<br/>Ubuntu, podatne usługi"]
    SOC["pa-lab-soc<br/>Ubuntu, logi i dowody"]
  end
  APP --> PRE
  PANE --> PRE
  PRE -->|IPC| IPC
  IPC --> STORE
  IPC --> ORCH
  IPC --> PTY
  REM --> STORE
  ORCH -->|limactl| Lima
  PTY -->|limactl shell| ATT
  ATT --> TGT
  ATT --> SOC
  TGT -->|rsyslog| SOC
```

## Struktura repozytorium

| Ścieżka | Co zawiera |
|---|---|
| `main.js` | start aplikacji: okno, menu, motyw przed pierwszym narysowaniem |
| `preload.js` | most `window.lab`: jedyne funkcje, które okno może wywołać |
| `src/index.html`, `src/style.css` | szkielet okna i style (ciemny, jasny, wysoki kontrast) |
| `src/app.js` | wszystkie ekrany: logowanie, Nauka, ścieżka, pokój, ranking, profil, ustawienia |
| `src/labpane.js` | panel labu i terminal z kartami |
| `src/i18n.js` | teksty interfejsu po polsku i angielsku |
| `lab/ipc.js` | obsługa kanałów IPC, terminal, przypomnienie, sprzątanie przy wyjściu |
| `lab/updater.js` | sprawdzanie, pobieranie i instalacja nowej wersji z GitHuba |
| `lab/orchestrator.js` | cykl życia maszyn: Lima, bazy, kopie, sesja, SOC |
| `lab/store.js` | konta, odpowiedzi, XP, seria, statystyki, notatki |
| `lab/content.js` | treść pokoi: teoria, pytania, odpowiedzi, podpowiedzi |
| `lab/map.js` | mapa drogi: ścieżki, moduły, zapowiedzi, próg odblokowania |
| `lab/badges.js`, `lab/placement.js` | odznaki i test z Podstaw |
| `lab/settings.js`, `lab/reminder.js` | ustawienia i wieczorne przypomnienie |
| `lab/browser.js` | tunele SSH do stron celu |
| `lab/messages.js` | komunikaty silnika labu (logi i błędy) |
| `lab/cli.js` | obsługa labu z terminala |
| `lab/scenarios/poligon/` | definicje maszyn i wszystko, co na nich działa |
| `test/verify-rooms.js` | rozwiązuje każde zadanie na żywym labie |

## Okno i bezpieczeństwo Electrona

Okno działa z `contextIsolation: true` i `sandbox: true`. Nie ma dostępu do Node.js ani do plików. [`preload.js`](../preload.js) wystawia obiekt `window.lab` z konkretnymi funkcjami, a każda z nich wywołuje jeden kanał IPC. Proces główny blokuje nawigację okna (`will-navigate`) i otwiera linki w przeglądarce systemowej.

Odpowiedzi do zadań nie trafiają do okna. `store.content()` wysyła treść pokoju bez listy odpowiedzi, a podpowiedź dopiero po jej odsłonięciu. Odpowiedź ocenia proces główny.

### Kanały IPC

| Grupa | Kanały |
|---|---|
| Konto | `user:get`, `user:register`, `user:login`, `user:logout`, `user:password`, `user:delete`, `user:onboarded` |
| Nauka | `user:answer`, `user:hint`, `user:note`, `user:activity`, `user:leaderboard` |
| Test z Podstaw | `placement:get`, `placement:submit` |
| Kopia postępów | `user:export`, `user:import` |
| Laboratorium | `lab:state`, `lab:preflight`, `lab:start`, `lab:soc`, `lab:extend`, `lab:repair`, `lab:destroy`, `lab:disk`, `lab:browser` |
| Terminal | `term:open`, `term:input`, `term:resize`, `term:close`, `term:menu`, `clip:read`, `clip:write` |
| Aplikacja | `settings:set`, `app:update`, `app:open` |

Proces główny wysyła do okna zdarzenia `lab:change`, `lab:log`, `term:data` i `term:exit`.

## Laboratorium

### Trzy maszyny

| Maszyna | System | Rola |
|---|---|---|
| `attacker` | Debian 13 ARM64 z pakietami Kali (`kali-tools-top10`, nmap, hydra, sqlmap, gobuster, john, smbclient) | terminal kursanta |
| `target` | Ubuntu ARM64 | cel: FTP (vsftpd), SSH, SMTP i POP3, DNS, Samba, strona firmy, DVWA w Dockerze, usługi z flagami, konta do eskalacji uprawnień |
| `soc` | Ubuntu ARM64 | serwer analityka: rsyslog zbierający logi celu, logi spraw, dowody, narzędzia `regula`, `ioc`, `raport` |

Każda maszyna jest opisana plikiem YAML Limy w [`lab/scenarios/poligon/`](../lab/scenarios/poligon/). Usługi celu instaluje [`setup.sh`](../lab/scenarios/poligon/setup.sh), a serwer SOC [`soc-setup.sh`](../lab/scenarios/poligon/soc-setup.sh). Logi, kopię serwera, nagranie ruchu i podejrzane pliki do spraw SOC generują skrypty `soc-*.py` z ustalonym ziarnem losowości, więc każdy kursant dostaje identyczne dowody i te same odpowiedzi.

### Bazy i kopie

```mermaid
sequenceDiagram
  participant U as Kursant
  participant O as orchestrator.js
  participant L as limactl
  U->>O: Uruchom lab
  O->>O: preflight (Apple Silicon, macOS 13.5+, 8 GB RAM, 20 GB dysku)
  alt brak Limy
    O->>O: pobranie Limy i sprawdzenie SHA-256
  end
  loop target, attacker
    alt odcisk bazy się nie zgadza
      O->>L: start pa-base-ROLA (cloud-init, provisioning)
      O->>L: stop, zapis odcisku do .ready
    end
    O->>L: clone pa-base-ROLA → pa-lab-ROLA
    O->>L: start pa-lab-ROLA
  end
  O->>L: shell attacker: curl do celu (czy usługi odpowiadają)
  O->>L: copy raport-testu na maszynę atakującą
  O->>L: copy wskazówki nmap na cel
  O-->>U: lab gotowy, adres celu, czas sesji
```

- **Bazy** (`pa-base-*`) buduje się raz. Provisioning instaluje pakiety i usługi, a potem maszyna zostaje zatrzymana. Po zbudowaniu aplikacja zapisuje **odcisk** bazy: skrót SHA-256 pliku YAML i wszystkich dołączonych do niego plików. Zmiana któregokolwiek z nich w nowej wersji aplikacji powoduje przebudowę tej jednej bazy.
- **Kopie** (`pa-lab-*`) powstają z baz przez `limactl clone` w kilka sekund. Na nich pracuje kursant. „Zakończ i usuń” kasuje tylko kopie.
- **Sesja** trwa 1, 2 albo 4 godziny i można ją przedłużać. Jej koniec zapisany jest w `session.json`. Po ponownym uruchomieniu aplikacji `recover()` wznawia odliczanie albo sprząta kopie, jeśli czas minął.
- **Serwer SOC** dochodzi na żądanie (`enableSoc()`), gdy kursant pierwszy raz wejdzie do pokoju, który go potrzebuje.
- **Narzędzia kursu** na maszynie atakującej (np. `raport-testu`) są kopiowane przy każdym starcie labu zamiast w bazie. Dzięki temu dodanie narzędzia nie wymusza przebudowy obrazu z kilkoma GB narzędzi Kali.
- **Wskazówka nmap** na celu i serwerze SOC, też kopiowana przy każdym starcie. Te maszyny nie mają nmapa, więc `/usr/local/bin/nmap` mówi tylko, że skanuje się z maszyny atakującej (tam `sudo` nie pyta o hasło). Funkcja w `/etc/profile.d` robi to samo dla `sudo nmap`, zamiast pytać o hasło konta, którego kursant nie zna. Inne użycia `sudo` działają bez zmian.
- Na Macach z mniej niż 12 GB RAM kopie dostają mniej pamięci.

Aplikacja dotyka wyłącznie instancji o nazwach `pa-base-*` i `pa-lab-*` z parametrem `paOwner: pentest-academy`. Instancję o takiej nazwie, ale bez tego znacznika, zostawia w spokoju i zgłasza błąd.

### Sieć i izolacja

```mermaid
flowchart TB
  MAC["Twój Mac"] -. "tunel SSH (127.0.0.1)" .-> TGT
  subgraph NET["user-v2: 192.168.104.0/24"]
    ATT["attacker"] --> TGT["target"]
    ATT --> SOC["soc"]
    TGT -->|logi| SOC
  end
  NET -. "zablokowane przez firewall" .-> INT["Internet i sieć domowa"]
```

- Sieć `user-v2` Limy łączy maszyny ze sobą. Nie ma mostka do Wi-Fi ani przekierowań portów, więc maszyny są niewidoczne z sieci lokalnej.
- Na każdej maszynie usługa `pa-firewall` (nftables) wypuszcza ruch tylko do podsieci laboratorium i blokuje bramę Limy. Reguła działa od drugiego startu maszyny, czyli w kopiach; w czasie budowy bazy internet jest potrzebny do instalacji pakietów. Dlatego na działającym labie nie działa `apt`, a wszystkie pakiety muszą trafić do bazy.
- Strony celu (`8000` i `80`) aplikacja udostępnia przez tunel SSH na `127.0.0.1` ([`lab/browser.js`](../lab/browser.js)). Gdy port jest zajęty, wybiera inny i pokazuje go w panelu.

## Treść kursu

### Pokój

Pokoje są w [`lab/content.js`](../lab/content.js). Pokój tworzy funkcja `room(id, tytuł, poziom, minuty, sekcje)`. Sekcja to tytuł, teoria w HTML i lista zadań. Zadanie to `[id, pytanie, odpowiedź albo lista odpowiedzi, podpowiedź]`.

```js
room('nmap', 'Nmap: skanowanie portów', 2, 20, [
  ['Co tu działa', `<p>Teoria w HTML. Składnię polecenia podaje się bez gotowego rozwiązania.</p>`, [
    ['sn', 'Która opcja nmap wykrywa żywe hosty bez skanowania portów?', '-sn', 'Podpowiedź bez gotowego polecenia.'],
  ]],
]),
```

- Identyfikator zadania to `pokój.zadanie` i nie może się powtarzać w obrębie pokoju.
- Odpowiedzi porównuje się bez wielkości liter i bez spacji na końcach.
- Poziom 1, 2 lub 3 daje 10, 20 lub 30 XP za zadanie. Odsłonięta podpowiedź obniża nagrodę o połowę.
- W treści można użyć `{IP}` i `{SOC}`: okno podstawi adresy działającego labu.
- Pokój na serwerze SOC owija się funkcją `soc(...)`. Wtedy pokój pokazuje przycisk włączenia serwera.

### Mapa drogi

[`lab/map.js`](../lab/map.js) układa pokoje w ścieżki i moduły. Pokój może należeć do kilku ścieżek. Zapowiedź tworzy `soon(id, tytuł_pl, tytuł_en)` i pokazuje się jako „Wkrótce”. Ścieżki kariery wymagają 80% zadań z Podstaw (`UNLOCK_SHARE`) albo zdanego testu.

### Jak dodać pokój

1. Dopisz pokój w `lab/content.js` w odpowiedniej grupie.
2. Dodaj jego identyfikator do modułu w `lab/map.js` (albo zamień nim zapowiedź `soon(...)`).
3. Jeśli pokój potrzebuje usługi albo pliku na maszynie, dodaj go w `lab/scenarios/poligon/`. Pamiętaj, że zmiana pliku dołączonego do bazy przebuduje tę bazę u wszystkich po aktualizacji. Pakiety instaluje się tylko w czasie budowy bazy, bo działające maszyny nie mają internetu.
4. Dopisz rozwiązania zadań do `SOLVE` w `test/verify-rooms.js` i uruchom test przy działającym labie.

Lima traktuje dołączone pliki jak szablony Go, więc w plikach z `lab/scenarios/poligon/` nie używaj podwójnych nawiasów klamrowych.

## Dane użytkownika

Wszystko leży w `~/Library/Application Support/pentest-academy-lab/`:

| Plik | Zawartość |
|---|---|
| `konta.json` | konta: skrót hasła (scrypt, losowa sól), rozwiązane zadania z XP i czasem, podpowiedzi, notatki, aktywność, poziom |
| `settings.json` | ustawienia (tylko wartości z listy dozwolonych) |
| `session.json` | czas końca sesji labu i adresy maszyn |
| `pa-base-*.ready` | odciski zbudowanych baz |
| `lima/` | Lima pobrana przez aplikację, jeśli nie było jej w systemie |

`konta.json` zapisuje się atomowo (plik tymczasowy, potem zmiana nazwy) z uprawnieniami `600`. Uszkodzony plik jest kopiowany jako `konta.json.uszkodzony`, zanim aplikacja zacznie od pustej bazy. Kopia postępów z profilu to JSON bez hasła i soli.

Maszyny Limy są w `~/.lima/pa-*`.

## Testy

[`test/verify-rooms.js`](../test/verify-rooms.js) dla każdego zadania ma polecenie, które rozwiązuje je na żywym labie z maszyny atakującej. Skrypt uruchamia wszystkie polecenia w jednej sesji `limactl shell` i sprawdza, czy wynik zawiera jedną z dopuszczalnych odpowiedzi. Brak rozwiązania dla nowego zadania też jest błędem.

```bash
node lab/cli.js start
```

```bash
node lab/cli.js soc
```

```bash
node test/verify-rooms.js
```

Argument zawęża test do zadań o danym prefiksie, np. `node test/verify-rooms.js raport.`

## Budowanie i wydania

Instalator buduje [electron-builder](https://www.electron.build):

```bash
npm run dist
```

Pliki z `lab/scenarios/` są rozpakowywane poza archiwum `app.asar` (`asarUnpack`), bo `limactl` czyta je bezpośrednio z dysku. Tak samo `node-pty`, który ma natywny moduł.

Wydania są na GitHubie jako `.dmg` i `.zip` dla `arm64` (`npm run wydanie` wysyła oba). Aktualizacją zajmuje się `lab/updater.js`:

1. Przy starcie i co 6 godzin aplikacja pyta API GitHuba o najnowsze wydanie i porównuje numery wersji jako liczby.
2. Jeśli aplikacja jest zainstalowana w zapisywalnym folderze (nie z obrazu `.dmg` i nie z ukrytej kopii App Translocation), pasek ma przycisk „Zaktualizuj”. W przeciwnym razie otwiera stronę wydania.
3. „Zaktualizuj” pobiera `RootLab-<wersja>-arm64-mac.zip`, porównuje jego SHA-256 z polem `digest` zwracanym przez GitHuba, rozpakowuje go (`ditto`) i sprawdza identyfikator, wersję i podpis (`codesign --verify`) nowej aplikacji.
4. Przy zamknięciu programu osobny proces czeka, aż RootLab się zamknie, podmienia `RootLab.app` (przy błędzie przywraca starą) i, jeśli kliknięto „Uruchom ponownie”, otwiera nową wersję.

Aplikacja nie jest podpisana certyfikatem Apple. macOS pyta o zgodę („Otwórz mimo to”) tylko przy plikach ze znacznikiem kwarantanny, który dodaje przeglądarka. Pliki pobrane przez samą aplikację i przez `curl` w `skrypty/instaluj.sh` go nie mają, więc aktualizacja i instalacja z Terminala nie wymagają zezwolenia w Ustawieniach systemowych.

Do testów źródło wydań można podmienić zmienną `ROOTLAB_RELEASES_URL` (np. lokalny serwer z plikiem JSON w formacie API GitHuba). Wtedy plik .zip musi pochodzić z tego samego adresu.
