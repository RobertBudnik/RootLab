// Program nauczania: od zera do pentestera. Wszystkie laby to BEZPIECZNE symulacje - nic nie atakuje prawdziwych systemów.
window.STAGES = [
  { id: 0, name: 'Etap 0 · Start', color: '#7ee787' },
  { id: 1, name: 'Etap 1 · Fundamenty', color: '#58a6ff' },
  { id: 2, name: 'Etap 2 · Obrona i narzędzia', color: '#d2a8ff' },
  { id: 3, name: 'Etap 3 · Aplikacje webowe', color: '#ffa657' },
  { id: 4, name: 'Etap 4 · Człowiek i hasła', color: '#ff7b72' },
  { id: 5, name: 'Etap 5 · Profesjonalista', color: '#f2cc60' }
];
const L = (h, body) => ({ h, body });
const Q = (q, a, c, why) => ({ q, a, c, why });
const T = (say, match, out, hint) => ({ say, match: new RegExp(match, 'i'), out, hint });

window.MODULES = [
{ id:'ethics', stage:0, icon:'⚖️', title:'Etyka, prawo i zasady gry',
  intro:'Zanim dotkniesz jakiegokolwiek narzędzia: pentester to osoba, która ma ZGODĘ. Bez zgody to przestępstwo.',
  lessons:[
   L('Autoryzacja jest wszystkim','<p>Pentest zawsze zaczyna się od <b>pisemnej zgody</b> (umowa, Rules of Engagement, zakres - scope). Test poza zakresem, nawet „przypadkiem", to naruszenie prawa (w Polsce m.in. art. 267 i 269b Kodeksu karnego).</p><ul><li><b>Scope</b>: jakie adresy/aplikacje wolno testować</li><li><b>RoE</b>: godziny, dozwolone techniki, zakaz DoS</li><li><b>Kontakt awaryjny</b> po stronie klienta</li></ul>'),
   L('Gdzie ćwiczyć legalnie','<p>Ćwicz tylko na własnych maszynach i platformach stworzonych do tego: <b>TryHackMe</b>, <b>Hack The Box</b>, <b>OverTheWire</b>, <b>PortSwigger Web Security Academy</b>, <b>OWASP Juice Shop</b>, <b>DVWA</b>, własne VM (VirtualBox/UTM).</p>'),
   L('Zasady zawodowe','<ul><li>Dotykaj tylko tego, na co masz zgodę</li><li>Chroń dane klienta, minimalizuj to, co zbierasz</li><li>Zgłaszaj podatności odpowiedzialnie (coordinated disclosure)</li><li>Dokumentuj wszystko - raport jest produktem pentestera</li></ul>')],
  lab:{ intro:'Symulacja: sprawdź zakres zlecenia zanim cokolwiek zrobisz.', tasks:[
   T('Wyświetl plik z zakresem zlecenia: <code>cat scope.txt</code>','^cat\\s+scope\\.txt','IN SCOPE : 10.10.10.0/24 (lab klienta)\nOUT      : 10.10.20.0/24, *.klient.pl (produkcja)\nZAKAZ    : DoS, phishing pracowników\nOKNO     : pn-pt 20:00-06:00','cat scope.txt'),
   T('Sprawdź czy adres 10.10.20.5 jest w zakresie: <code>check 10.10.20.5</code>','^check\\s+10\\.10\\.20\\.5','❌ 10.10.20.5 jest POZA zakresem. NIE testujesz. Zgłoś to opiekunowi zlecenia.','check 10.10.20.5')]},
  quiz:[Q('Co jest absolutnie niezbędne przed rozpoczęciem pentestu?',['Najnowszy skaner','Pisemna zgoda i określony zakres','Zgoda znajomego admina','Konto na VPN'],1,'Bez autoryzacji to przestępstwo, nawet gdy intencje są dobre.'),
        Q('Znalazłeś ciekawy serwer poza zakresem. Co robisz?',['Testuję szybko, tylko lekko','Nie testuję, informuję klienta','Skanuję w nocy','Robię DoS'],1,'Poza scope = ręce precz.')]},

{ id:'networking', stage:1, icon:'🌐', title:'Sieci komputerowe',
  intro:'Sieci to fundament. Jeśli nie rozumiesz jak płyną dane, nie zrozumiesz ataków ani obrony.',
  lessons:[
   L('Model OSI i TCP/IP','<p>7 warstw OSI: Fizyczna, Łącza danych (MAC, switch), Sieciowa (IP, router), Transportowa (TCP/UDP), Sesji, Prezentacji, Aplikacji (HTTP, DNS). W praktyce używa się 4-warstwowego TCP/IP.</p>'),
   L('Adresy i porty','<p><b>IP</b> wskazuje komputer, <b>port</b> usługę. Znane porty: 22 SSH, 53 DNS, 80 HTTP, 443 HTTPS, 445 SMB, 3389 RDP. Maska <code>/24</code> = 256 adresów (254 hostów).</p>'),
   L('DNS, DHCP, NAT, ARP','<ul><li><b>DNS</b> zamienia nazwy na IP</li><li><b>DHCP</b> przydziela adresy</li><li><b>NAT</b> ukrywa sieć prywatną za jednym IP</li><li><b>ARP</b> mapuje IP→MAC w sieci lokalnej</li></ul>')],
  lab:{ intro:'Symulowana sieć domowa.', tasks:[
   T('Pokaż swój adres IP: <code>ip a</code>','^(ip\\s+a|ifconfig)','eth0: inet 192.168.1.23/24 brd 192.168.1.255\n      link/ether 3c:22:fb:aa:10:7e','ip a'),
   T('Sprawdź czy brama odpowiada: <code>ping 192.168.1.1</code>','^ping\\s+(-c\\s*\\d+\\s+)?192\\.168\\.1\\.1','64 bytes from 192.168.1.1: icmp_seq=1 ttl=64 time=1.2 ms\n64 bytes from 192.168.1.1: icmp_seq=2 ttl=64 time=1.1 ms','ping 192.168.1.1'),
   T('Zamień nazwę na IP: <code>nslookup example.com</code>','^(nslookup|dig|host)\\s+example\\.com','Name: example.com\nAddress: 93.184.216.34 (przykład symulowany)','nslookup example.com')]},
  quiz:[Q('Który port domyślnie używa HTTPS?',['80','443','22','53'],1,'HTTPS = 443.'),
        Q('Ile adresów obejmuje sieć /24?',['24','128','256','512'],2,'32-24=8 bitów hosta → 2^8 = 256.'),
        Q('Protokół tłumaczący nazwy domen na IP to:',['ARP','DHCP','DNS','NAT'],2,'DNS.')]},

{ id:'tcpip', stage:1, icon:'🤝', title:'TCP/IP i handshake',
  intro:'Jak naprawdę zestawia się połączenie - to podstawa skanowania portów i analizy ruchu.',
  lessons:[
   L('Trójetapowy handshake','<p>Klient → <b>SYN</b>, serwer → <b>SYN/ACK</b>, klient → <b>ACK</b>. Dopiero potem płyną dane. Zamknięcie: FIN/ACK.</p>'),
   L('TCP vs UDP','<p>TCP: niezawodny, uporządkowany (web, SSH). UDP: szybki, bez gwarancji (DNS, VoIP, gry). Skanery portów różnie badają oba.</p>'),
   L('Flagi TCP','<p>SYN, ACK, FIN, RST, PSH, URG. Odpowiedź <b>RST</b> na SYN zwykle znaczy: port zamknięty. SYN/ACK: otwarty.</p>')],
  lab:{ intro:'Symulacja: obserwuj handshake.', tasks:[
   T('Zobacz nasłuchujące porty na serwerze labowym: <code>ss -tln</code>','^(ss\\s+-\\w*|netstat\\s+-\\w*)','State  Local Address:Port\nLISTEN 0.0.0.0:22   (ssh)\nLISTEN 0.0.0.0:80   (http)','ss -tln'),
   T('Pokaż handshake: <code>trace-handshake lab.local:80</code>','^trace-handshake','1) klient -> serwer  [SYN]\n2) serwer -> klient  [SYN, ACK]\n3) klient -> serwer  [ACK]   ✔ połączenie zestawione','trace-handshake lab.local:80')]},
  quiz:[Q('Kolejność handshake TCP to:',['ACK, SYN, FIN','SYN, SYN/ACK, ACK','SYN, ACK, ACK','FIN, ACK, SYN'],1,'SYN → SYN/ACK → ACK.'),
        Q('Odpowiedź RST na SYN zwykle oznacza, że port jest:',['Otwarty','Filtrowany VPN-em','Zamknięty','Szyfrowany'],2,'Zamknięty.')]},

{ id:'linux', stage:1, icon:'🐧', title:'Linux od podstaw',
  intro:'Większość serwerów i narzędzi security działa na Linuxie. Kali, Parrot, Ubuntu - trzeba tu czuć się jak w domu.',
  lessons:[
   L('System plików','<p><code>/</code> korzeń, <code>/etc</code> konfiguracje, <code>/var/log</code> logi, <code>/home</code> użytkownicy, <code>/tmp</code> pliki tymczasowe, <code>/usr/bin</code> programy.</p>'),
   L('Użytkownicy i uprawnienia','<p><code>ls -l</code> pokazuje np. <code>-rwxr-x---</code>: właściciel rwx, grupa r-x, reszta ---. <code>chmod 750</code> ustawia takie prawa. Root (UID 0) może wszystko. Błędne uprawnienia to klasyczna podatność.</p>'),
   L('Jak zacząć','<p>Zainstaluj VM: <b>UTM</b> lub <b>VirtualBox</b> na Macu + Kali Linux (do nauki) albo Ubuntu. Snapshoty pozwalają eksperymentować bez ryzyka.</p>')],
  lab:{ intro:'Symulowany terminal Linux.', tasks:[
   T('Gdzie jestem? <code>pwd</code>','^pwd$','/home/student','pwd'),
   T('Wypisz pliki: <code>ls -l</code>','^ls(\\s+-\\w+)?$','-rw-r--r-- 1 student student  220 notatki.txt\n-rwx------ 1 student student   90 skrypt.sh\ndrwxr-xr-x 2 student student 4096 projekty','ls -l'),
   T('Pokaż aktualnego użytkownika: <code>whoami</code>','^whoami$','student','whoami'),
   T('Ustaw bezpieczne prawa dla skryptu: <code>chmod 700 skrypt.sh</code>','^chmod\\s+7[05]0\\s+skrypt\\.sh','(ok) skrypt.sh ma teraz -rwx------','chmod 700 skrypt.sh')]},
  quiz:[Q('Gdzie zwykle leżą logi systemowe?',['/etc','/var/log','/usr/bin','/tmp'],1,'/var/log.'),
        Q('Co oznacza chmod 600 pliku?',['Wszyscy czytają','Tylko właściciel czyta i zapisuje','Tylko root wykonuje','Plik jest ukryty'],1,'6=rw dla właściciela, 0 dla reszty.')]},

{ id:'cli', stage:1, icon:'⌨️', title:'Wiersz poleceń i skrypty',
  intro:'Szybkość pentestera to szybkość w terminalu: potoki, grep, skrypty.',
  lessons:[
   L('Najważniejsze komendy','<p><code>cd ls cat less head tail grep find cp mv rm man</code>. Potok <code>|</code> łączy komendy: <code>cat log | grep ERROR | wc -l</code>.</p>'),
   L('Przekierowania','<p><code>&gt;</code> nadpisuje plik, <code>&gt;&gt;</code> dopisuje, <code>2&gt;</code> przekierowuje błędy.</p>'),
   L('Skrypty bash','<p>Pętla: <code>for i in 1 2 3; do echo $i; done</code>. Automatyzacja nudnych zadań to codzienność w security.</p>')],
  lab:{ intro:'Analiza logu serwera (symulacja).', tasks:[
   T('Wyszukaj nieudane logowania: <code>grep "Failed" auth.log</code>','^grep\\s+.?Failed.?\\s+auth\\.log','Dec 12 02:14 Failed password for admin from 203.0.113.9\nDec 12 02:14 Failed password for admin from 203.0.113.9\nDec 12 02:15 Failed password for root from 203.0.113.9','grep "Failed" auth.log'),
   T('Policz je: <code>grep "Failed" auth.log | wc -l</code>','grep.+Failed.+\\|\\s*wc\\s+-l','3','grep "Failed" auth.log | wc -l')]},
  quiz:[Q('Co robi znak | w terminalu?',['Kończy komendę','Przekazuje wyjście jednej komendy do drugiej','Usuwa plik','Komentuje linię'],1,'Potok (pipe).'),
        Q('Która komenda szuka tekstu w pliku?',['find','grep','chmod','ping'],1,'grep.')]},

{ id:'crypto', stage:2, icon:'🔐', title:'Kryptografia',
  intro:'Szyfrowanie chroni poufność. Zrozum różnicę między symetrycznym, asymetrycznym i podpisami.',
  lessons:[
   L('Symetryczne vs asymetryczne','<p><b>Symetryczne</b> (AES): jeden klucz, szybkie. <b>Asymetryczne</b> (RSA, ECC): klucz publiczny i prywatny, służą do wymiany kluczy i podpisów. TLS łączy oba.</p>'),
   L('Szyfr Cezara - zabawka','<p>Przesunięcie liter o N. „MEET AT NOON" przy przesunięciu 3 daje „PHHW DW QRRQ". Łamie się w sekundy - nigdy nie używaj w realu.</p>'),
   L('Zasada Kerckhoffsa','<p>Bezpieczeństwo ma zależeć od klucza, nie od tajności algorytmu. <b>Nie wymyślaj własnej kryptografii</b>.</p>')],
  lab:{ intro:'Zaszyfruj i odszyfruj (symulacja).', tasks:[
   T('Szyfr Cezara: <code>caesar 3 "MEET AT NOON"</code>','^caesar\\s+3\\s+.?MEET AT NOON.?','PHHW DW QRRQ','caesar 3 "MEET AT NOON"'),
   T('Odszyfruj: <code>caesar -3 "PHHW DW QRRQ"</code>','^caesar\\s+-3','MEET AT NOON','caesar -3 "PHHW DW QRRQ"'),
   T('AES w narzędziu: <code>openssl enc -aes-256-cbc -in tajne.txt</code>','^openssl\\s+enc','enter AES-256-CBC encryption password: ****\n(wygenerowano zaszyfrowany plik - bez hasła to bełkot)','openssl enc -aes-256-cbc -in tajne.txt')]},
  quiz:[Q('AES to szyfr:',['Asymetryczny','Symetryczny','Hashujący','Podpisujący'],1,'Symetryczny.'),
        Q('Dlaczego nie piszemy własnej kryptografii?',['Jest nielegalna','Łatwo o subtelne błędy; używa się sprawdzonych bibliotek','Jest zbyt wolna','Nie istnieje'],1,'Błędy implementacyjne to główne źródło słabości.')]},

{ id:'hashing', stage:2, icon:'#️⃣', title:'Hashowanie',
  intro:'Hash to odcisk palca danych: jednokierunkowy i deterministyczny.',
  lessons:[
   L('Własności','<p>Ta sama wiadomość → ten sam hash, drobna zmiana → zupełnie inny, nie da się cofnąć. Używane do integralności plików i przechowywania haseł.</p>'),
   L('Algorytmy','<p>MD5 i SHA-1 są <b>złamane kryptograficznie</b> (kolizje). Używaj SHA-256/SHA-3 do integralności, a do haseł <b>bcrypt / scrypt / Argon2</b> (celowo wolne, z solą).</p>'),
   L('Sól i pieprz','<p><b>Sól</b> to losowy dodatek per użytkownik - uniemożliwia gotowe tablice (rainbow tables).</p>')],
  lab:{ intro:'Policz hashe (wartości prawdziwe).', tasks:[
   T('<code>echo -n hello | sha256sum</code>','^echo\\s+-n\\s+.?hello.?\\s*\\|\\s*sha256sum','2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824  -','echo -n hello | sha256sum'),
   T('<code>echo -n hello | md5sum</code> (zauważ krótszy, słaby hash)','^echo\\s+-n\\s+.?hello.?\\s*\\|\\s*md5sum','5d41402abc4b2a76b9719d911017c592  -','echo -n hello | md5sum')]},
  quiz:[Q('Czego użyjesz do przechowywania haseł?',['MD5','SHA-1','Argon2 / bcrypt z solą','Base64'],2,'Powolne funkcje z solą.'),
        Q('Czy hash można "odszyfrować"?',['Tak, kluczem','Nie, jest jednokierunkowy','Tak, w 1 s','Tylko MD5'],1,'Można go tylko zgadywać.')]},

{ id:'firewalls', stage:2, icon:'🧱', title:'Firewalle',
  intro:'Firewall filtruje ruch według reguł. Zrozumienie ich to klucz do mapowania i obrony sieci.',
  lessons:[
   L('Rodzaje','<p>Bezstanowe (pakiet po pakiecie), stanowe (śledzą połączenia), aplikacyjne/WAF (rozumieją HTTP), NGFW.</p>'),
   L('Zasada domyślnego zakazu','<p>Najpierw <code>DROP</code> wszystko, potem dopuszczaj tylko potrzebne (np. 443). Reguły czytane od góry - kolejność ma znaczenie.</p>')],
  lab:{ intro:'Symulacja reguł iptables.', tasks:[
   T('Pokaż reguły: <code>iptables -L</code>','^(sudo\\s+)?iptables\\s+-L','Chain INPUT (policy DROP)\nACCEPT tcp dpt:22 from 10.0.0.0/24\nACCEPT tcp dpt:443','iptables -L'),
   T('Zezwól na HTTPS: <code>iptables -A INPUT -p tcp --dport 443 -j ACCEPT</code>','iptables\\s+-A\\s+INPUT.+443.+ACCEPT','(ok) reguła dodana','iptables -A INPUT -p tcp --dport 443 -j ACCEPT')]},
  quiz:[Q('Najlepsza polityka domyślna firewalla?',['ACCEPT wszystko','DROP, i dopuszczaj wyjątki','Losowa','Wyłączony'],1,'Default deny.')]},

{ id:'vpn', stage:2, icon:'🛡️', title:'VPN-y',
  intro:'Tunel szyfrowany między dwoma punktami. Chroni transport, nie czyni Cię anonimowym.',
  lessons:[
   L('Jak działa','<p>VPN enkapsuluje ruch w szyfrowanym tunelu (WireGuard, OpenVPN, IPsec). Dostęp zdalny do firmy, łączenie biur, ochrona w publicznym Wi-Fi.</p>'),
   L('Mity','<p>VPN nie daje anonimowości - dostawca widzi Twój ruch. Pentesterzy używają VPN do wejścia do laba klienta lub TryHackMe/HTB.</p>')],
  lab:{ intro:'Symulacja WireGuard.', tasks:[
   T('Podnieś tunel: <code>wg-quick up lab</code>','^(sudo\\s+)?wg-quick\\s+up','[#] ip link add dev lab type wireguard\n[#] ip address add 10.8.0.2/24 dev lab\n(tunel aktywny)','wg-quick up lab')]},
  quiz:[Q('Czy VPN gwarantuje anonimowość?',['Tak, pełną','Nie, chroni transport; dostawca widzi ruch','Tak, jeśli płatny','Tak, z TOR-em zawsze'],1,'To tylko tunel szyfrowany.')]},

{ id:'wireshark', stage:2, icon:'🦈', title:'Wireshark i analiza ruchu',
  intro:'Podglądaj pakiety w sieci, którą masz prawo analizować.',
  lessons:[
   L('Filtry','<p>Filtry wyświetlania: <code>http</code>, <code>dns</code>, <code>ip.addr==10.0.0.5</code>, <code>tcp.port==443</code>. Prawy klik → Follow TCP Stream.</p>'),
   L('Co z tego wynika','<p>Nieszyfrowane protokoły (HTTP, FTP, Telnet) ujawniają hasła w czystym tekście - dlatego wszędzie TLS.</p>')],
  lab:{ intro:'Symulowany plik .pcap.', tasks:[
   T('Odfiltruj DNS: <code>tshark -r ruch.pcap -Y dns</code>','^tshark.+-Y\\s+.?dns','3  0.12  192.168.1.23 -> 8.8.8.8  DNS Standard query A example.com','tshark -r ruch.pcap -Y dns'),
   T('Odfiltruj HTTP: <code>tshark -r ruch.pcap -Y http</code>','^tshark.+-Y\\s+.?http','9  0.40  192.168.1.23 -> 10.0.0.5 HTTP POST /login  (hasło w czystym tekście! brak TLS)','tshark -r ruch.pcap -Y http')]},
  quiz:[Q('Dlaczego Telnet i HTTP są niebezpieczne?',['Są wolne','Ruch jest nieszyfrowany','Są płatne','Używają UDP'],1,'Dane w czystym tekście.')]},

{ id:'sqli', stage:3, icon:'💉', title:'SQL Injection',
  intro:'Wstrzyknięcie SQL powstaje, gdy dane użytkownika trafiają do zapytania jako kod. Uczymy się je rozumieć i ŁATAĆ. Ćwicz wyłącznie na DVWA/Juice Shop/PortSwigger.',
  lessons:[
   L('Na czym polega','<p>Zapytanie sklejane tekstem: <code>"SELECT * FROM users WHERE name=\'" + input + "\'"</code>. Wejście z apostrofem zmienia logikę zapytania.</p>'),
   L('Jak się bronić','<p><b>Zapytania parametryzowane</b> (prepared statements) oddzielają kod od danych. Dodatkowo: ORM, najmniejsze uprawnienia konta DB, walidacja, WAF jako warstwa dodatkowa.</p>'),
   L('Gdzie ćwiczyć','<p>PortSwigger Web Security Academy (darmowe laby SQLi), OWASP Juice Shop, DVWA lokalnie w Dockerze.</p>')],
  lab:{ intro:'Symulacja kodu: wybierz bezpieczną wersję.', tasks:[
   T('Pokaż podatny kod: <code>cat login_bad.py</code>','^cat\\s+login_bad\\.py','query = "SELECT * FROM users WHERE name=\'" + name + "\'"   # ❌ konkatenacja','cat login_bad.py'),
   T('Pokaż poprawny kod: <code>cat login_good.py</code>','^cat\\s+login_good\\.py','cur.execute("SELECT * FROM users WHERE name = ?", (name,))   # ✅ parametr','cat login_good.py')]},
  quiz:[Q('Najskuteczniejsza obrona przed SQLi?',['Ukrycie błędów','Zapytania parametryzowane','Blokowanie apostrofów','Większy serwer'],1,'Prepared statements.')]},

{ id:'xss', stage:3, icon:'📜', title:'Cross-Site Scripting (XSS)',
  intro:'XSS pozwala atakującemu uruchomić skrypt w przeglądarce ofiary. Poznasz rodzaje i obronę.',
  lessons:[
   L('Rodzaje','<p><b>Reflected</b> (w linku), <b>Stored</b> (zapisany np. w komentarzu), <b>DOM-based</b> (w kodzie JS strony).</p>'),
   L('Obrona','<p>Koduj wyjście zależnie od kontekstu (HTML escape), nagłówek <code>Content-Security-Policy</code>, flagi cookies <code>HttpOnly</code> i <code>SameSite</code>, unikaj <code>innerHTML</code>.</p>')],
  lab:{ intro:'Symulacja: bezpieczne wyświetlanie.', tasks:[
   T('Zakoduj znaki HTML: <code>escape "&lt;b&gt;x&lt;/b&gt;"</code>','^escape\\s+','&lt;b&gt;x&lt;/b&gt;   (przeglądarka pokaże tekst, nie wykona tagu)','escape "<b>x</b>"'),
   T('Sprawdź nagłówek CSP: <code>curl -I lab.local</code>','^curl\\s+-I','HTTP/1.1 200 OK\nContent-Security-Policy: default-src \'self\'\nSet-Cookie: sid=...; HttpOnly; Secure; SameSite=Lax','curl -I lab.local')]},
  quiz:[Q('Co robi flaga HttpOnly cookie?',['Szyfruje cookie','Blokuje odczyt cookie z JavaScriptu','Usuwa cookie','Wymusza HTTP'],1,'Utrudnia kradzież sesji przez XSS.')]},

{ id:'phishing', stage:4, icon:'🎣', title:'Phishing i inżynieria społeczna',
  intro:'Najczęstszy wektor wejścia to człowiek. Naucz się rozpoznawać ataki.',
  lessons:[
   L('Sygnały ostrzegawcze','<ul><li>Pilność i groźby („konto zostanie zablokowane")</li><li>Nietypowy nadawca, literówki w domenie (paypa1.com)</li><li>Link, którego adres różni się od tekstu</li><li>Nieoczekiwany załącznik (.exe, makra, .html)</li></ul>'),
   L('Obrona','<p>MFA, filtr poczty, SPF/DKIM/DMARC, szkolenia, kultura „zgłoś podejrzane". Symulacje phishingu na pracownikach robi się <b>tylko z pisemną zgodą</b>.</p>')],
  lab:{ intro:'Zbadaj podejrzaną wiadomość (symulacja).', tasks:[
   T('Odczytaj nagłówki: <code>cat mail.eml</code>','^cat\\s+mail\\.eml','From: "Bank" <alert@bank-secure-login.xyz>\nSPF: FAIL   DKIM: none\nLink: http://bank.pl.verify-account.xyz/login','cat mail.eml'),
   T('Zdecyduj: <code>verdict phishing</code>','^verdict\\s+phishing','✅ Poprawnie! SPF FAIL + obca domena + pilny ton = phishing. Zgłoś do SOC i usuń.','verdict phishing')]},
  quiz:[Q('Co zrobisz z podejrzanym mailem z załącznikiem?',['Otworzę w piaskownicy samodzielnie','Zgłoszę zespołowi bezpieczeństwa i nie otworzę','Prześlę znajomym','Odpowiem nadawcy'],1,'Zgłoś.')]},

{ id:'passwords', stage:4, icon:'🔑', title:'Hasła i ich łamanie (obrona)',
  intro:'Rozumiemy jak łamie się hasła, żeby je dobrze chronić. Łamanie wolno testować tylko na własnych/zleconych hashach.',
  lessons:[
   L('Metody','<p><b>Brute force</b> (wszystkie kombinacje), <b>słownikowy</b>, <b>reguły</b>, <b>credential stuffing</b> (wycieki z innych serwisów). Długość to entropia: 16 znaków losowych >> 8 „skomplikowanych".</p>'),
   L('Dobre praktyki','<p>Menedżer haseł, unikalne hasło na serwis, długie frazy, Argon2/bcrypt po stronie serwera, blokada prób (rate limiting), MFA.</p>')],
  lab:{ intro:'Oszacuj siłę hasła (symulacja).', tasks:[
   T('<code>strength "Haslo123"</code>','^strength\\s+.?Haslo123','⚠ SŁABE: ze słownika + prosty wzorzec. Złamanie < 1 s.','strength "Haslo123"'),
   T('<code>strength "koń-balon-zebra-sosna-47"</code>','^strength\\s+.?ko','✔ MOCNE: długa fraza, ~100 bitów entropii.','strength "koń-balon-zebra-sosna-47"')]},
  quiz:[Q('Które hasło jest lepsze?',['P@ssw0rd!','koń-balon-zebra-sosna-47','12345678','Qwerty1!'],1,'Długość i losowość wygrywają.')]},

{ id:'mfa', stage:4, icon:'📱', title:'MFA - uwierzytelnianie wieloskładnikowe',
  intro:'Hasło + coś, co masz + coś, czym jesteś.',
  lessons:[
   L('Rodzaje','<p>SMS (najsłabsze), TOTP (aplikacje), push, <b>klucze sprzętowe FIDO2/WebAuthn</b> (najlepsze, odporne na phishing).</p>'),
   L('Ataki na MFA','<p>MFA fatigue (spam powiadomień), SIM swap, phishing w czasie rzeczywistym (AiTM). Stąd przewaga FIDO2.</p>')],
  lab:{ intro:'Wygeneruj kod TOTP (symulacja).', tasks:[
   T('<code>totp --secret JBSWY3DPEHPK3PXP</code>','^totp\\s+','Kod: 492 031   (ważny 30 s)','totp --secret JBSWY3DPEHPK3PXP')]},
  quiz:[Q('Najodporniejsze na phishing MFA to:',['SMS','Kod z e-maila','Klucz FIDO2','Pytanie pomocnicze'],2,'FIDO2/WebAuthn wiąże się z domeną.')]},

{ id:'osint', stage:4, icon:'🔎', title:'OSINT',
  intro:'Biały wywiad: informacje publicznie dostępne. Etyka i prawo tu szczególnie ważne.',
  lessons:[
   L('Źródła','<p>WHOIS, DNS, Shodan/Censys, Google dorks, archiwa (Wayback), media społecznościowe, repozytoria publiczne (wycieki kluczy).</p>'),
   L('Granice','<p>Zbieraj tylko to, co jest w zakresie zlecenia i legalne. Dane osobowe są chronione (RODO). OSINT na ludziach bez podstawy to stalking.</p>')],
  lab:{ intro:'Symulowane zapytanie o domenę firmową z zlecenia.', tasks:[
   T('<code>whois klient-lab.example</code>','^whois\\s+','Registrar: ExampleReg\nCreated: 2015-03-02\nName Server: ns1.klient-lab.example','whois klient-lab.example'),
   T('<code>subfinder -d klient-lab.example</code>','^subfinder\\s+','www.klient-lab.example\nvpn.klient-lab.example\ndev.klient-lab.example   <- interesujące, sprawdź czy w scope','subfinder -d klient-lab.example')]},
  quiz:[Q('OSINT dotyczy:',['Włamań do systemów','Informacji publicznie dostępnych','Złośliwego kodu','Tylko mediów społecznościowych'],1,'Biały wywiad z otwartych źródeł.')]},

{ id:'malware', stage:5, icon:'🦠', title:'Analiza malware',
  intro:'Dla obrońców: zrozumieć, co robi podejrzany plik. ZAWSZE w izolowanej maszynie.',
  lessons:[
   L('Analiza statyczna i dynamiczna','<p><b>Statyczna</b>: hashe, strings, nagłówki PE, bez uruchamiania. <b>Dynamiczna</b>: uruchomienie w sandboxie i obserwacja (rejestr, pliki, sieć).</p>'),
   L('Bezpieczeństwo','<p>Odizolowana VM bez dostępu do sieci domowej, snapshoty, nigdy na własnym komputerze. Wskaźniki IOC: hashe, domeny, IP, klucze rejestru.</p>')],
  lab:{ intro:'Symulacja statycznej analizy.', tasks:[
   T('<code>file invoice.pdf.exe</code>','^file\\s+invoice','invoice.pdf.exe: PE32 executable (GUI) Intel 80386  <- to NIE jest PDF!','file invoice.pdf.exe'),
   T('<code>strings invoice.pdf.exe | head</code>','^strings\\s+invoice','vssadmin delete shadows\nHKCU\\...\\Run\nhttp://185.220.x.x/key','strings invoice.pdf.exe | head')]},
  quiz:[Q('Gdzie analizujesz podejrzany plik?',['Na laptopie służbowym','W odizolowanej VM/sandboxie','Na telefonie','W przeglądarce'],1,'Izolacja to podstawa.')]},

{ id:'reverse', stage:5, icon:'🧬', title:'Inżynieria wsteczna',
  intro:'Zrozumienie programu bez kodu źródłowego.',
  lessons:[
   L('Narzędzia','<p><b>Ghidra</b> (darmowa, NSA), <b>IDA</b>, <b>radare2</b>, <b>x64dbg</b>/GDB do debugowania.</p>'),
   L('Podstawy','<p>Asembler (x86/ARM), stos i rejestry, konwencje wywołań, odczyt pseudo-kodu dekompilatora. Ćwicz na crackme i CTF.</p>')],
  lab:{ intro:'Symulacja disasemblacji.', tasks:[
   T('<code>objdump -d crackme | head</code>','^objdump\\s+-d','0x401136: cmp  eax, 0x539\n0x40113b: jne  0x401150   ; zły PIN\n0x40113d: call grant_access','objdump -d crackme | head')]},
  quiz:[Q('Darmowe narzędzie do dekompilacji od NSA to:',['IDA Pro','Ghidra','Wireshark','Burp'],1,'Ghidra.')]},

{ id:'pentest', stage:5, icon:'🎯', title:'Metodologia pentestu i raport',
  intro:'Pentest to proces, nie zestaw narzędzi.',
  lessons:[
   L('Fazy','<ol><li><b>Planowanie</b> i zakres</li><li><b>Rekonesans</b> (pasywny/aktywny)</li><li><b>Skanowanie i enumeracja</b> (nmap)</li><li><b>Analiza podatności</b></li><li><b>Wykorzystanie</b> (w zakresie, kontrolowane)</li><li><b>Post-exploitation</b> (dowód wpływu, bez szkód)</li><li><b>Raport</b> i retest</li></ol>'),
   L('Standardy','<p>PTES, OWASP WSTG, MITRE ATT&amp;CK, NIST SP 800-115. Podatności oceniaj w <b>CVSS</b>.</p>'),
   L('Raport','<p>Streszczenie dla zarządu, opis techniczny, dowody (zrzuty), ocena ryzyka, <b>rekomendacje naprawy</b>. Dobry raport to 50% wartości pentestu.</p>')],
  lab:{ intro:'Symulowany skan hosta z laba (10.10.10.5).', tasks:[
   T('<code>nmap -sV 10.10.10.5</code>','^nmap\\s+.*10\\.10\\.10\\.5','PORT   STATE SERVICE VERSION\n22/tcp open  ssh     OpenSSH 7.2\n80/tcp open  http    Apache 2.4.18 (przestarzały)\n445/tcp open smb     Samba 3.x','nmap -sV 10.10.10.5'),
   T('Oceń ryzyko: <code>cvss Apache 2.4.18</code>','^cvss','Przestarzała wersja - znane CVE, ocena WYSOKA. Rekomendacja: aktualizacja do wspieranej wersji.','cvss Apache 2.4.18')]},
  quiz:[Q('Co jest najważniejszym produktem pentestu?',['Zrzut ekranu shella','Raport z rekomendacjami','Lista haseł','Log skanera'],1,'Klient płaci za wiedzę, jak się naprawić.'),
        Q('Narzędzie do skanowania portów to:',['Nmap','Ghidra','Hashcat','Gimp'],0,'Nmap.')]},

{ id:'ir', stage:5, icon:'🚨', title:'Reagowanie na incydenty',
  intro:'Wykrycie, ograniczenie, usunięcie, odtworzenie, wnioski.',
  lessons:[
   L('Cykl IR (NIST)','<p>Przygotowanie → Wykrycie i analiza → Ograniczenie, eliminacja, odtworzenie → Działania po incydencie (lessons learned).</p>'),
   L('Praktyka','<p>Izoluj host, zachowaj dowody (logi, obraz dysku), zmień hasła/klucze, uszczelnij wektor wejścia, dokumentuj oś czasu.</p>')],
  lab:{ intro:'Symulacja incydentu.', tasks:[
   T('Odizoluj zainfekowany host: <code>isolate host-17</code>','^isolate\\s+','host-17 odłączony od sieci (EDR). Dowody zachowane.','isolate host-17'),
   T('Zablokuj złośliwe IP: <code>block 203.0.113.9</code>','^block\\s+','203.0.113.9 dodany do blokady na firewallu.','block 203.0.113.9')]},
  quiz:[Q('Co po wykryciu incydentu najpierw?',['Wyłączyć logi','Ograniczyć szkody i zachować dowody','Zignorować','Zrestartować wszystko'],1,'Containment + dowody.')]},

{ id:'career', stage:5, icon:'🏆', title:'Ścieżka kariery i certyfikaty',
  intro:'Jak z zera zostać zatrudnionym pentesterem.',
  lessons:[
   L('Plan w skrócie','<ol><li>Fundamenty (te moduły) + Linux/sieci</li><li>TryHackMe → Hack The Box → własny lab</li><li>CTF (picoCTF, HTB CTF)</li><li>Certyfikaty: <b>CompTIA Security+</b> → <b>eJPT</b> → <b>PNPT</b> → <b>OSCP</b></li><li>Portfolio: write-upy, blog, bug bounty (HackerOne, Bugcrowd) na legalnych programach</li><li>Staż / junior w SOC lub pentest</li></ol>'),
   L('Kompetencje miękkie','<p>Pisanie raportów, komunikacja z klientem, etyka i ciągła nauka. Średni czas od zera do pierwszej pracy: 12-24 miesięcy systematycznej nauki.</p>')],
  lab:{ intro:'Zaplanuj swój pierwszy krok.', tasks:[
   T('<code>plan start</code>','^plan\\s+start','Tydzień 1-4: sieci + Linux. Tydzień 5-8: TryHackMe Pre-Security. Miesiąc 3+: Jr Penetration Tester path.','plan start')]},
  quiz:[Q('Legalne miejsce na bug bounty to:',['Dowolna firma bez pytania','Programy HackerOne/Bugcrowd w ich zakresie','Strony rządowe','Konta znajomych'],1,'Tylko programy z zakresem i zasadami.')]}
];
