// Dodatkowe moduły i laby. Wszystko to bezpieczne symulacje.
(() => {
const L = (h, body) => ({ h, body }), Q = (q, a, c, why) => ({ q, a, c, why });
const T = (say, match, out, hint) => ({ say, match: new RegExp(match, 'i'), out, hint });
const add = (id, ...tasks) => { const m = MODULES.find(x => x.id === id); m.lab.tasks.push(...tasks); };
// --- dodatkowe zadania w istniejących modułach
add('networking', T('Zobacz tablicę ARP: <code>arp -a</code>','^arp\\s+-a','? (192.168.1.1) at a4:2b:b0:11:22:33 on eth0\n? (192.168.1.40) at 5c:f9:38:aa:bb:cc on eth0','arp -a'),
  T('Prześledź trasę: <code>traceroute example.com</code>','^traceroute\\s+','1  192.168.1.1  1 ms\n2  10.20.0.1    8 ms\n3  ... (symulacja)\n9  93.184.216.34 25 ms','traceroute example.com'));
add('linux', T('Znajdź pliki SUID (typowy cel audytu): <code>find / -perm -4000</code>','^find\\s+/\\s+-perm\\s+-4000','/usr/bin/passwd\n/usr/bin/sudo\n/usr/bin/chsh  (symulacja - sprawdź, czy nie ma nietypowych wpisów)','find / -perm -4000'),
  T('Kto jest zalogowany: <code>who</code>','^who$','student  pts/0  2026-12-13 09:02','who'));
add('cli', T('Wyciągnij unikalne IP z logu: <code>cut -d" " -f3 auth.log | sort | uniq -c</code>','^cut\\s+.*auth\\.log.*sort.*uniq','   3 203.0.113.9\n   1 198.51.100.4','cut -d" " -f3 auth.log | sort | uniq -c'),
  T('Pętla bash: <code>for i in 1 2 3; do echo host-$i; done</code>','^for\\s+i\\s+in','host-1\nhost-2\nhost-3','for i in 1 2 3; do echo host-$i; done'));
add('crypto', T('Zakoduj base64 (to NIE szyfrowanie!): <code>echo -n tajne | base64</code>','^echo\\s+-n\\s+\\S+\\s*\\|\\s*base64','dGFqbmU=','echo -n tajne | base64'));
add('hashing', T('Wygeneruj skrót pliku do weryfikacji pobrania: <code>sha256sum obraz.iso</code>','^sha256sum\\s+','9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08  obraz.iso\n(porównaj z hashem ze strony producenta)','sha256sum obraz.iso'));
add('firewalls', T('Zablokuj IP atakującego: <code>iptables -A INPUT -s 203.0.113.9 -j DROP</code>','iptables\\s+-A\\s+INPUT\\s+-s\\s+203\\.0\\.113\\.9.+DROP','(ok) 203.0.113.9 zablokowany','iptables -A INPUT -s 203.0.113.9 -j DROP'));
add('wireshark', T('Statystyki rozmów: <code>tshark -r ruch.pcap -q -z conv,tcp</code>','^tshark.+conv','192.168.1.23 <-> 10.0.0.5  47 ramek  (podejrzanie dużo żądań)','tshark -r ruch.pcap -q -z conv,tcp'));
add('sqli', T('Zobacz co robi WAF: <code>tail waf.log</code>','^tail\\s+waf\\.log','BLOCK 203.0.113.9 "union select" regula 942100\nBLOCK 203.0.113.9 "or 1=1" regula 942100','tail waf.log'));
add('phishing', T('Sprawdź rekordy SPF domeny: <code>dig TXT firma.example</code>','^dig\\s+TXT','firma.example. TXT "v=spf1 include:_spf.mail.example -all"\n(-all = odrzucaj nieautoryzowane)','dig TXT firma.example'));

// --- nowe moduły
const NEW = [
{ id:'nmap', stage:2, icon:'📡', title:'Nmap i skanowanie portów',
  intro:'Rekonesans aktywny: jakie hosty żyją i jakie usługi wystawiają. Skanuj WYŁĄCZNIE swoje lub zleconych systemów.',
  lessons:[L('Podstawy','<p><code>nmap host</code> skanuje 1000 popularnych portów. <code>-sV</code> wykrywa wersje, <code>-p-</code> wszystkie porty, <code>-sn</code> tylko wykrywanie hostów, <code>-A</code> agresywny (szumi!).</p>'),
   L('Stany portów','<p><b>open</b> usługa nasłuchuje, <b>closed</b> host odpowiada RST, <b>filtered</b> firewall milczy.</p>'),
   L('Skanowanie a prawo','<p>Skanowanie cudzych sieci bez zgody bywa traktowane jako próba włamania. Zawsze trzymaj się scope.</p>')],
  lab:{intro:'Lab: sieć 10.10.10.0/24 (symulacja).', tasks:[
   T('Znajdź żywe hosty: <code>nmap -sn 10.10.10.0/24</code>','^nmap\\s+-sn','Host 10.10.10.1 is up\nHost 10.10.10.5 is up\nHost 10.10.10.9 is up\n3 hosts up','nmap -sn 10.10.10.0/24'),
   T('Zeskanuj porty: <code>nmap -p- 10.10.10.5</code>','^nmap\\s+.*-p-.*10\\.10\\.10\\.5','22/tcp open ssh\n80/tcp open http\n8080/tcp open http-proxy\n3306/tcp open mysql  <- baza wystawiona na zewnątrz!','nmap -p- 10.10.10.5'),
   T('Wykryj wersje: <code>nmap -sV -p 3306 10.10.10.5</code>','^nmap\\s+.*-sV.*3306','3306/tcp open mysql MySQL 5.5.62 (przestarzała)','nmap -sV -p 3306 10.10.10.5')]},
  quiz:[Q('Flaga nmap do wykrywania wersji usług to:',['-sn','-sV','-Pn','-oA'],1,'-sV.'),Q('Port „filtered" oznacza zwykle:',['Zamknięty','Firewall blokuje odpowiedź','Otwarty','Uszkodzony'],1,'Pakiety są gubione przez filtr.')]},

{ id:'http', stage:3, icon:'🕸️', title:'HTTP i narzędzia webowe',
  intro:'Aplikacje webowe to cel numer jeden. Zrozum żądania, nagłówki, ciasteczka i proxy takie jak Burp.',
  lessons:[L('Anatomia żądania','<p>Metoda (GET/POST), ścieżka, nagłówki (Host, Cookie, User-Agent), ciało. Odpowiedź: kod (200, 301, 403, 404, 500) + nagłówki + treść.</p>'),
   L('Bezpieczne nagłówki','<p><code>Strict-Transport-Security</code>, <code>Content-Security-Policy</code>, <code>X-Content-Type-Options</code>, <code>X-Frame-Options</code>. Brak ich to częste znalezisko w raporcie.</p>'),
   L('OWASP Top 10','<p>Lista najczęstszych ryzyk: Broken Access Control, Cryptographic Failures, Injection, Insecure Design, Misconfiguration... Naucz się jej na pamięć.</p>')],
  lab:{intro:'Audyt nagłówków aplikacji laboratoryjnej.', tasks:[
   T('<code>curl -I https://lab.local</code>','^curl\\s+-I\\s+https?://lab\\.local','HTTP/2 200\nServer: Apache/2.4.18\nSet-Cookie: sid=abc123\n(brak HSTS, brak CSP, cookie bez HttpOnly/Secure)','curl -I https://lab.local'),
   T('Sprawdź ukryte ścieżki w robots.txt: <code>curl lab.local/robots.txt</code>','^curl\\s+lab\\.local/robots\\.txt','User-agent: *\nDisallow: /admin\nDisallow: /backup','curl lab.local/robots.txt'),
   T('Oceń: <code>report missing-headers</code>','^report','Znalezisko: Brak nagłówków bezpieczeństwa (Niskie/Średnie). Rekomendacja: dodać HSTS, CSP, flagi cookie.','report missing-headers')]},
  quiz:[Q('Kod 403 oznacza:',['Nie znaleziono','Brak uprawnień','Sukces','Błąd serwera'],1,'Forbidden.'),Q('Który nagłówek wymusza HTTPS?',['CSP','HSTS','CORS','ETag'],1,'Strict-Transport-Security.')]},

{ id:'privesc', stage:5, icon:'⬆️', title:'Eskalacja uprawnień (wykrywanie i obrona)',
  intro:'Po wejściu do systemu atakujący chce więcej praw. Uczymy się szukać takich błędów konfiguracji, żeby je naprawiać.',
  lessons:[L('Typowe wektory','<ul><li>Zbyt szerokie <code>sudo</code></li><li>Pliki SUID z nietypowych katalogów</li><li>Zapisywalne skrypty uruchamiane przez roota (cron)</li><li>Hasła w plikach konfiguracyjnych</li><li>Przestarzałe jądro / usługi</li></ul>'),
   L('Zasada najmniejszych uprawnień','<p>Konta serwisowe tylko z potrzebnymi prawami, brak haseł w plikach, regularne audyty (np. <b>LinPEAS</b> uruchamiany na własnych maszynach).</p>')],
  lab:{intro:'Audyt konfiguracji laboratoryjnego serwera.', tasks:[
   T('Sprawdź uprawnienia sudo: <code>sudo -l</code>','^sudo\\s+-l','User student may run: (root) NOPASSWD: /usr/bin/vim   <- ryzykowne! vim pozwala uruchomić shell','sudo -l'),
   T('Wypisz zadania cron: <code>cat /etc/crontab</code>','^cat\\s+/etc/crontab','*/5 * * * * root /opt/backup.sh   (plik zapisywalny przez wszystkich!)','cat /etc/crontab'),
   T('Napraw: <code>chmod 750 /opt/backup.sh</code>','^chmod\\s+7[05]0\\s+/opt/backup\\.sh','(ok) backup.sh nie jest już zapisywalny dla innych. Ryzyko usunięte.','chmod 750 /opt/backup.sh')]},
  quiz:[Q('Najlepsza praktyka dla kont serwisowych:',['Pełny root','Najmniejsze potrzebne uprawnienia','Wspólne hasło','Brak logowania zdarzeń'],1,'Least privilege.')]},

{ id:'winad', stage:5, icon:'🪟', title:'Windows i Active Directory (podstawy)',
  intro:'W firmach dominują Windows i AD. Zrozum jak działa uwierzytelnianie, grupy i typowe błędy.',
  lessons:[L('Active Directory','<p><b>Domena</b>, <b>kontroler domeny (DC)</b>, użytkownicy, grupy, GPO. Uwierzytelnianie: <b>Kerberos</b> (bilety) i NTLM (starszy, słabszy).</p>'),
   L('Typowe słabości','<p>Słabe hasła, brak MFA, nadmiarowe uprawnienia (Domain Admins), konta serwisowe z SPN i słabym hasłem (Kerberoasting), nieaktualne systemy. Obrona: tiering administracyjny, LAPS, silne polityki haseł, monitoring.</p>')],
  lab:{intro:'Przegląd bezpieczeństwa domeny labowej (symulacja).', tasks:[
   T('Lista członków grupy admin: <code>net group "Domain Admins" /domain</code>','^net\\s+group.+Domain\\s+Admins','Members: Administrator, jkowalski, svc-backup  <- konto serwisowe w Domain Admins to ryzyko','net group "Domain Admins" /domain'),
   T('Sprawdź politykę haseł: <code>net accounts /domain</code>','^net\\s+accounts','Minimum password length: 6   <- za krótko! zalecane 14+\nLockout threshold: Never   <- brak blokady prób','net accounts /domain')]},
  quiz:[Q('Domyślny protokół uwierzytelniania w domenie AD to:',['Kerberos','Telnet','FTP','SNMP'],0,'Kerberos (z fallbackiem NTLM).')]}
];
MODULES.push(...NEW);
// stabilne sortowanie po etapie, żeby "następny moduł" był spójny z paskiem bocznym
const ord = MODULES.map((m,i)=>[m,i]).sort((a,b)=>a[0].stage-b[0].stage||a[1]-b[1]).map(x=>x[0]);
MODULES.length = 0; MODULES.push(...ord);
})();
