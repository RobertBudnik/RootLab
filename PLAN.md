# PLAN: lokalne laby VM w Pentest Academy (macOS)

Dokument dla nowej sesji Claude Code uruchomionej LOKALNIE na Macu użytkownika (folder tego repozytorium).
Język użytkownika: polski. Teksty w aplikacji po polsku, z angielskimi nazwami narzędzi (nmap, grep...).

## Stan obecny (2026-12-13)
- Aplikacja w całości oparta na żywym labie: `lab/content.js` (5 ścieżek, 19 pokoi, 55 zadań), konta lokalne i ranking (`lab/store.js`), jeden cel „poligon” (`lab/scenarios/poligon`). Symulacje usunięte (tag `symulacje-v1`).
- Następne: podpis .dmg, ranking online (weryfikacja odpowiedzi po stronie serwera), XSS i Burp (pulpit VNC).

## Stan sprzed przebudowy (historyczne)
- Aplikacja Electron (`main.js`, `src/`): 25 modułów (lekcja + symulowany lab + quiz), tryb CTF (14 zadań z wirtualnym shellem w `src/vsh.js`, flagi sprawdzane SHA-256), postępy w localStorage.
- Ikona w `build/`, budowanie: `npm install && npm start`, `npm run dist` (dmg + zip).
- Wszystkie obecne laby to SYMULACJE w pamięci (regexy komend), bez prawdziwych maszyn.

## Cel
Platforma "poduszka startowa" dla początkujących: po kursie użytkownik umie Linuksa, sieci, web i 6 podstawowych narzędzi (Nmap, Burp, Gobuster, Hydra, SQLMap, Metasploit), więc gładko wchodzi w TryHackMe (Pre Security, Jr Pen Tester) i Hack The Box (Starting Point). Wzorzec: TryHackMe, ale WSZYSTKO LOKALNIE.
Aplikacja sama stawia maszyny wirtualne: atakująca (Kali-like) + jeden cel, daje zadania i flagi, a po zakończeniu sprząta.

## Decyzje użytkownika (zatwierdzone)
- Sprzęt: MacBook Air, **Apple Silicon**, **16 GB RAM**. Tylko goście ARM64 (VirtualBox odpada: na Apple Silicon tylko ARM, słabe sterowanie).
- Silnik VM: **Lima** (domyślnie vmType `vz`, Apple Virtualization.framework, macOS 13.5+). Aplikacja instaluje go sama (Homebrew lub binarka) i steruje przez `limactl`.
- Maszyna atakująca: **Debian ARM64 (cloud-init) + metapakiet narzędzi Kali** (oficjalny Kali w Limie niepotwierdzony; ewentualnie opcja do testu później).
- Dostęp do atakującej: **terminal SSH w aplikacji** (xterm.js + node-pty) domyślnie, **pulpit graficzny (VNC)** włączany przyciskiem gdy zadanie tego wymaga.
- Lab: **2 maszyny** (atakująca + jeden cel, Ubuntu ARM64). Sieć prywatna, odizolowana, BEZ bridge do Wi-Fi.
- **Self-destruct:** po zakończeniu usuń kopie robocze, zostaw obrazy bazowe (szybki kolejny start).
- **Licznik 2 godziny** z możliwością przedłużenia; po upływie czasu automatyczne sprzątanie.
- **Windows jako cel: pomijamy** (licencje, brak legalnego automatycznego źródła obrazów ARM). Windows/AD zostaje symulowane.
- Teksty: polski z angielskimi terminami.
- Tylko Maci z Apple Silicon (decyzja użytkownika, 2026-12-13): bez Maców Intel i bez wersji na Windows.

## Mapa scenariuszy (Kali/Debian atakuje cel Ubuntu)
| Etap | Cel (Ubuntu ARM64) | Uczy |
|---|---|---|
| Fundamenty | SSH, FTP, Telnet, SMB | ssh, ftp, smbclient (odpowiedniki Meow/Fawn/Dancing) |
| Sieci | kilka otwartych portów | nmap -sn / -p- / -sV, tcpdump/Wireshark |
| Linux | błędy uprawnień | enumeracja, find, sudo -l, SUID, cron |
| Web | DVWA / Juice Shop (Docker w VM) | Burp, gobuster, sqlmap, XSS, ciasteczka |
| Hasła | usługa ze słabym hasłem | hydra, john/hashcat na własnym hashu |
| CTF | łańcuch skan, web, hasło, flaga | cały proces do raportu |
Sieci/Linux/krypto/hashowanie zostają też jako lekcje i symulacje.

## Architektura (do zrobienia)
1. **Format scenariusza** (YAML/JSON): maszyny (obraz, RAM/CPU, cloud-init), zadania, pytania, flagi (hash), podpowiedzi, limity.
2. **Orkiestrator w procesie głównym Electrona** (`src/lab/` lub `lab/`): sprawdza RAM/dysk/architekturę, instaluje Limę, pobiera obrazy (z weryfikacją SHA-256 i oficjalnych źródeł), tworzy instancje z etykietą aplikacji, stan (start/stop/status), licznik, sprzątanie (tylko własne instancje).
3. **Okno lab** w UI: zadania obok, terminal SSH, adres celu, przycisk "Przedłuż", przycisk "Zakończ i usuń".
4. **Przeniesienie modułów** na prawdziwe scenariusze (tabela wyżej).
5. Bezpieczeństwo: izolowana sieć, nigdy bridge; celowo podatne maszyny nieosiągalne z LAN; sprzątanie przy zamknięciu aplikacji i po awarii.

## Etapy
1. Prototyp: Lima + Ubuntu ARM64 z DVWA (cloud-init) + maszyna atakująca; start i pełne sprzątanie z poziomu aplikacji.
2. Silnik scenariuszy i zadania/flagi w aplikacji, licznik.
3. Okno lab (terminal SSH, opcjonalnie VNC).
4. Migracja istniejących modułów na scenariusze.
5. Później: podpisany i notaryzowany instalator .dmg.

## Do sprawdzenia w prototypie na żywym Macu
- czy cloud-init i Docker działają w obrazach ARM64 w Limie (vz),
- czy dwie instancje Limy widzą się w prywatnej sieci (np. `vzNAT`/user-v2) a nie są wystawione do LAN,
- czas pierwszego i kolejnego startu, zużycie RAM/dysku,
- czy metapakiet Kali na Debianie daje komplet narzędzi (nmap, hydra, sqlmap, gobuster, john),
- czy oficjalny obraz Kali ARM64 da się użyć (opcjonalnie).

## Uwagi dla sesji
- Poprzednia sesja (cloud) nie miała dostępu do Maca i nie testowała uruchamiania VM. Nic z mapy wyżej nie zostało jeszcze uruchomione na prawdziwych maszynach.
- Wszystkie "exploity"/ataki tylko na własne maszyny laboratoryjne tej aplikacji.
