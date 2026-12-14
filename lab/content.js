'use strict';
// Ścieżki, pokoje i zadania. {IP} w tekście zastępowane jest adresem celu.
// Zadanie: [id, pytanie, odpowiedź (lub lista), podpowiedź]. Wielkość liter nie ma znaczenia.
const room = (id, title, level, minutes, sections) => {
  const list = sections.map(([name, text, tasks]) => ({
    title: name, text,
    tasks: tasks.map(([tid, question, answer, hint]) => ({ id: `${id}.${tid}`, question, answers: [].concat(answer), hint })),
  }));
  return { id, title, level, minutes, sections: list, tasks: list.flatMap((s) => s.tasks) };
};

// Pokój na serwerze SOC (trzecia maszyna, uruchamiana z pokoju).
const soc = (r) => ({ ...r, machine: 'soc' });

const PATHS = [
{
  id: 'fundamenty', tier: 'zero', title: 'Fundamenty', icon: '🧱', desc: 'Linux, sieci i podglądanie ruchu. Zacznij tutaj, jeśli startujesz od zera.',
  rooms: [
    room('linux', 'Linux: pierwsze kroki', 1, 20, [
      ['Zaloguj się na cel', `<p>Większość serwerów działa na Linuksie, a pentester pracuje w terminalu. Po prawej masz terminal maszyny atakującej. Na cel wchodzi się przez <b>SSH</b>, a adres celu widać nad terminalem.</p><pre>ssh &lt;użytkownik&gt;@&lt;adres&gt;</pre><p>Konto na początek: <code>kursant</code>, hasło <code>kursant</code>. Przy wpisywaniu hasła nic się nie wyświetla, to normalne. Wychodzisz poleceniem <code>exit</code>.</p>`, [
        ['kto', 'Zaloguj się na cel. Co wypisze polecenie whoami?', 'kursant', 'Zaloguj się przez SSH kontem i hasłem z lekcji. Potem polecenie, które mówi „kim jestem”.'],
      ]],
      ['Pliki i katalogi', `<p><code>ls</code> wypisuje pliki (z opcją <code>-a</code> także ukryte, z <code>-l</code> ze szczegółami), <code>cd</code> zmienia katalog, a <code>cat</code> wyświetla plik. Pliki ukryte mają nazwy zaczynające się od kropki.</p>`, [
        ['ukryty', 'W katalogu domowym jest ukryta flaga. Podaj ją.', 'PA{ukryte_pliki_zaczynaja_sie_kropka}', 'Ukryte pliki pokazuje ls z odpowiednią opcją. Nazwa ukrytego pliku zaczyna się od kropki.'],
      ]],
      ['Szukanie i uprawnienia', `<p><code>grep</code> szuka tekstu w pliku, <code>find</code> szuka plików, <code>wc</code> liczy linie, <code>chmod</code> zmienia uprawnienia.</p><pre>grep &lt;tekst&gt; &lt;plik&gt;
find &lt;katalog&gt; -name &lt;wzorzec&gt;
wc -l &lt;plik&gt;
chmod &lt;kto&gt;+&lt;prawo&gt; &lt;plik&gt;</pre>`, [
        ['grep', 'W logi/access.log ktoś próbował wejść z tokenem. Znajdź flagę.', 'PA{grep_znajdzie_wszystko}', 'Przeszukaj plik logu narzędziem z lekcji, szukając słowa z treści pytania.'],
        ['linie', 'Ile linii ma plik logi/access.log?', '401', 'Jedno z poleceń z lekcji liczy linie w pliku.'],
        ['find', 'Gdzieś w projekty/ leży plik z rozszerzeniem .key. Co w nim jest?', 'PA{find_szuka_po_nazwie}', 'Szukaj po nazwie pliku. Rozszerzenie znasz z pytania, resztę zastąp gwiazdką.'],
        ['chmod', 'Pliku dokumenty/zamkniety.txt nie da się przeczytać. Napraw to i podaj flagę.', 'PA{uprawnienia_maja_znaczenie}', 'Brakuje prawa odczytu dla właściciela. Nadaj je, potem wyświetl plik.'],
      ]],
    ]),
    room('siec', 'Sieci: adresy i porty', 1, 15, [
      ['Adresy IP', `<p>Każda maszyna w sieci ma <b>adres IP</b>. Zapis <code>/24</code> oznacza, że pierwsze 24 bity to numer sieci, a ostatnie 8 bitów numeruje hosty. Swoje adresy pokaże <code>ip</code>, a <code>ping</code> sprawdzi, czy host żyje.</p><pre>ip a
ping -c &lt;liczba&gt; &lt;adres&gt;</pre>`, [
        ['interfejs', 'Jak nazywa się interfejs z adresem w sieci laboratorium (ip a)?', 'eth0', 'Szukaj adresu zaczynającego się od 192.168.104.'],
        ['ttl', 'Spinguj cel. Jaka jest wartość ttl w odpowiedzi?', '64', 'Wyślij kilka pakietów ping do celu i przeczytaj odpowiedź. TTL 64 to typowy Linux.'],
        ['maska', 'Ile adresów mieści sieć /24?', '256', '2 do potęgi 8'],
      ]],
      ['Porty i usługi', `<p>Na jednym adresie działa wiele usług, a rozróżnia je numer <b>portu</b>. <code>netcat</code> łączy się z usługą i pozwala rozmawiać z nią ręcznie.</p><pre>nc &lt;adres&gt; &lt;port&gt;</pre>`, [
        ['ssh', 'Na którym porcie domyślnie działa SSH?', '22', 'Lista znanych usług i ich portów jest w pliku /etc/services.'],
        ['nc', 'Na porcie 1337 celu ktoś czeka na rozmowę. Zdobądź flagę.', 'PA{netcat_to_scyzoryk}', 'Połącz się netcatem z tym portem i odpowiedz na pytanie, które zobaczysz.'],
      ]],
    ]),
    room('ruch', 'Analiza ruchu: tcpdump', 1, 15, [
      ['Ruch bez szyfrowania', `<p>Protokoły bez szyfrowania (HTTP, FTP, Telnet) przesyłają hasła jawnym tekstem. Kto widzi ruch, ten je czyta. Na serwerze FTP celu leży nagrany ruch w pliku <code>ruch.pcap</code>.</p><pre>curl -O ftp://&lt;adres&gt;/&lt;plik&gt;
tcpdump -r &lt;plik&gt; -nn</pre>`, [
        ['port', 'Na który port szedł nagrany ruch HTTP?', '8000', 'Odczytaj plik pcap tcpdumpem bez zamiany numerów na nazwy i spójrz na porty.'],
      ]],
      ['Czytanie zawartości', `<p>Opcja <code>-A</code> pokazuje treść pakietów jako tekst. Długi wynik przewijaj przez <code>less</code> (wyjście klawiszem <code>q</code>) albo filtruj przez <code>grep</code>.</p><pre>tcpdump -r &lt;plik&gt; -A | grep &lt;tekst&gt;</pre>`, [
        ['login', 'Jakiego loginu użyto w formularzu logowania?', 'ksiegowa', 'Wyświetl zawartość pakietów jako tekst i odfiltruj nazwę pola z formularza.'],
        ['haslo', 'A jakie było hasło (flaga)?', 'PA{http_leci_otwartym_tekstem}', 'Tak samo jak login, tylko szukasz pola z hasłem.'],
      ]],
    ]),
  ],
},
{
  id: 'rozpoznanie', tier: 'zero', title: 'Rozpoznanie i usługi', icon: '📡', desc: 'Znajdź otwarte porty i wyciągnij z usług to, co zostawiono bez ochrony.',
  rooms: [
    room('nmap', 'Nmap: skanowanie portów', 1, 20, [
      ['Co tu działa?', `<p>Atak zaczyna się od pytania: co tu w ogóle działa? <b>Nmap</b> sprawdza porty i rozpoznaje usługi. Umie też tylko sprawdzić, które hosty w sieci żyją.</p><p>Nmap jest na <b>maszynie atakującej</b>, czyli w terminalu po prawej. Jeśli jesteś zalogowany na celu przez SSH, najpierw wróć poleceniem <code>exit</code>.</p><pre>nmap [opcje] &lt;adres lub sieć&gt;</pre>`, [
        ['sn', 'Która opcja nmap wykrywa żywe hosty bez skanowania portów?', '-sn', 'Pomoc nmapa ma sekcję o wykrywaniu hostów. Szukaj „ping scan”.'],
      ]],
      ['Porty i wersje', `<p>Domyślnie nmap skanuje 1000 najpopularniejszych portów. Opcja <code>-p-</code> obejmuje wszystkie 65535, <code>-p</code> z numerem wybrane, a <code>-sV</code> rozpoznaje wersje usług.</p>`, [
        ['ile', 'Przeskanuj wszystkie porty celu. Ile portów TCP jest otwartych?', '12', 'Domyślny skan sprawdza tylko 1000 portów. Każ nmapowi sprawdzić wszystkie.'],
        ['ftp', 'Jaki program obsługuje FTP (port 21)?', 'vsftpd', 'Wykrywanie wersji usług na jednym porcie.'],
        ['wysoki', 'Usługa na najwyższym porcie przedstawia się flagą. Jaką?', 'PA{skanuj_wszystkie_porty}', 'Domyślny skan jej nie pokaże. Najpierw wszystkie porty, potem połącz się z najwyższym netcatem.'],
      ]],
    ]),
    room('ftp', 'FTP: otwarte drzwi', 1, 15, [
      ['Logowanie anonimowe', `<p>Serwery FTP bywają skonfigurowane z <b>logowaniem anonimowym</b>: specjalny użytkownik i dowolne hasło. Klient <code>ftp</code> ma polecenia <code>ls</code>, <code>get</code> i <code>bye</code>.</p><pre>ftp &lt;adres&gt;</pre>`, [
        ['user', 'Jakiej nazwy użytkownika używa się do logowania anonimowego?', 'anonymous', 'Po angielsku: anonimowy'],
      ]],
      ['Pobieranie plików', `<p><code>curl</code> potrafi wypisać listę plików FTP albo pobrać jeden plik prosto na ekran.</p><pre>curl ftp://&lt;adres&gt;/
curl ftp://&lt;adres&gt;/&lt;plik&gt;</pre>`, [
        ['flaga', 'Pobierz flaga.txt z serwera FTP.', 'PA{anonimowy_ftp_to_otwarte_drzwi}', 'curl pobiera pliki także z serwerów FTP. Adres zaczyna się od ftp://'],
        ['notatka', 'Ktoś zostawił notatkę z hasłem do SSH. Jakie to hasło?', 'Stazysta2026', 'Najpierw wylistuj pliki na serwerze, potem pobierz notatkę.'],
      ]],
    ]),
    room('smb', 'SMB: udziały sieciowe', 2, 15, [
      ['Lista udziałów', `<p><b>SMB</b> to udostępnianie plików (Windows, a na Linuksie Samba). Udział bez hasła to częsty błąd. Opcja <code>-N</code> oznacza: bez hasła.</p><pre>smbclient -L //&lt;adres&gt; -N
rpcclient -U "" -N &lt;adres&gt; -c &lt;polecenie&gt;</pre>`, [
        ['udzial', 'Jak nazywa się udział dostępny bez hasła?', 'publiczny', 'smbclient potrafi wylistować udziały bez hasła.'],
        ['grupa', 'Do jakiej grupy roboczej (workgroup) należy serwer?', 'KOWALSKI', 'rpcclient z pustym użytkownikiem. Szukaj zapytania o informacje LSA.'],
      ]],
      ['Wejście do udziału', `<p>Po wejściu do udziału działają polecenia <code>ls</code>, <code>get</code> i <code>exit</code>.</p><pre>smbclient //&lt;adres&gt;/&lt;udział&gt; -N</pre>`, [
        ['flaga', 'Zdobądź flagę z udziału.', 'PA{smb_bez_hasla}', 'Wejdź do udziału bez hasła i pobierz plik.'],
      ]],
    ]),
    room('msf', 'Metasploit: pierwsze moduły', 2, 20, [
      ['Szukanie modułu', `<p><b>Metasploit</b> to zbiór gotowych modułów. Konsolę uruchamia <code>msfconsole</code> (opcja <code>-q</code> pomija baner, start trwa chwilę). Moduły z <code>auxiliary/scanner</code> tylko sprawdzają usługi.</p>`, [
        ['szukaj', 'Którym poleceniem szuka się modułów w msfconsole?', 'search', 'Po angielsku: szukaj'],
        ['modul', 'Pełna nazwa modułu sprawdzającego anonimowe logowanie FTP?', ['auxiliary/scanner/ftp/ftp_anonymous', 'auxiliary/scanner/ftp/anonymous'], 'Wyszukaj moduły ze słowami ftp i anonymous.'],
      ]],
      ['Uruchomienie modułu', `<p>Moduł wybiera <code>use</code>, ustawienia pokazuje <code>show options</code>, a <code>set</code> je zmienia. Na końcu <code>run</code>.</p><pre>use &lt;moduł&gt;
show options
set &lt;OPCJA&gt; &lt;wartość&gt;
run</pre>`, [
        ['opcja', 'W której opcji podaje się adres celu?', ['RHOSTS', 'RHOST'], 'Polecenie pokazujące opcje modułu.'],
      ]],
    ]),
  ],
},
{
  id: 'web', tier: 'basic', title: 'Aplikacje webowe', icon: '🕸️', desc: 'Od nagłówków HTTP po SQL injection. Przyciski nad terminalem otwierają strony celu.',
  rooms: [
    room('http', 'HTTP: co widzi przeglądarka', 1, 15, [
      ['Nagłówki', `<p>Strona to tekst przesłany przez <b>HTTP</b>: nagłówki i treść. Nagłówki często zdradzają więcej, niż autor chciał. Firmowa aplikacja działa na porcie <b>8000</b>.</p><pre>curl -I http://&lt;adres&gt;:&lt;port&gt;/</pre>`, [
        ['server', 'Jaką wartość ma nagłówek Server?', ['KowalskiWeb/1.3', 'KowalskiWeb/1.3 '], 'curl z opcją, która pokazuje same nagłówki odpowiedzi.'],
        ['naglowek', 'Druga flaga siedzi w nagłówkach odpowiedzi.', 'PA{naglowki_tez_mowia}', 'Obejrzyj nagłówki odpowiedzi strony firmy.'],
      ]],
      ['Źródło strony', `<p>Przeglądarka nie pokazuje komentarzy HTML, ale w źródle są widoczne. <code>curl</code> bez opcji wypisuje samą treść.</p><pre>curl http://&lt;adres&gt;:&lt;port&gt;/</pre>`, [
        ['zrodlo', 'Programista zostawił coś w źródle strony głównej.', 'PA{czytaj_zrodlo_strony}', 'Pobierz kod strony i szukaj komentarza HTML.'],
      ]],
    ]),
    room('enum', 'Enumeracja: ukryte ścieżki', 2, 20, [
      ['robots.txt', `<p>Brak linku nie znaczy, że strony nie ma. <code>robots.txt</code> mówi wyszukiwarkom, czego nie indeksować, i przy okazji wskazuje to atakującemu.</p>`, [
        ['robots', 'Zajrzyj do robots.txt i odwiedź to, czego miał nie widzieć nikt.', 'PA{robots_to_nie_zabezpieczenie}', 'Plik robots.txt w głównym katalogu strony.'],
      ]],
      ['Gobuster', `<p><b>Gobuster</b> zgaduje ścieżki ze słownika. Na maszynie atakującej słownik leży w <code>/usr/share/wordlists/dirb/common.txt</code>.</p><pre>gobuster dir -u &lt;adres strony&gt; -w &lt;słownik&gt;</pre>`, [
        ['katalog', 'Jaki katalog z kopiami znajdzie gobuster?', ['backup', '/backup'], 'Gobuster w trybie katalogów z listą słów z /usr/share/wordlists/dirb/.'],
        ['haslo', 'Jakie hasło do bazy jest w pliku z kopią?', 'Zima2025!', 'Zajrzyj do katalogu znalezionego w poprzednim zadaniu.'],
      ]],
    ]),
    room('sesje', 'Ciasteczka i IDOR', 2, 20, [
      ['Ciasteczka', `<p><b>Ciasteczko</b> to dane, które przeglądarka odsyła serwerowi. Użytkownik może je dowolnie zmienić, więc nie wolno na nim opierać uprawnień. Panel firmy jest pod <code>/panel</code>.</p><pre>curl -i &lt;adres strony&gt;
curl -b '&lt;nazwa&gt;=&lt;wartość&gt;' &lt;adres strony&gt;</pre>`, [
        ['cookie', 'Zostań administratorem panelu i zdobądź flagę.', 'PA{ciasteczko_z_rola_admina}', 'Serwer ustawia ciasteczko z rolą gościa. Wyślij je z inną rolą.'],
      ]],
      ['IDOR', `<p><b>IDOR</b>: serwer pokazuje obiekt o podanym numerze i nie sprawdza, czy masz do niego prawo. Zwróć uwagę na numery w adresach.</p>`, [
        ['idor', 'Twój profil to id=1. Znajdź profil administratora.', 'PA{idor_cudzy_profil}', 'Spróbuj innych numerów, także zera.'],
      ]],
    ]),
    room('pliki', 'Path traversal', 2, 15, [
      ['Czytanie spoza katalogu', `<p>Jeśli aplikacja otwiera plik o nazwie podanej przez użytkownika i jej nie filtruje, sekwencja <code>../</code> pozwala wyjść poza katalog. Aplikacja firmy pokazuje pliki pod adresem <code>/pliki?nazwa=regulamin.txt</code>.</p>`, [
        ['passwd', 'Odczytaj /etc/passwd. Jaką powłokę ma konto root?', '/bin/bash', 'Parametr z nazwą pliku przyjmuje ścieżki. Wyjdź katalogami w górę do /etc.'],
        ['sekret', 'Poziom wyżej niż katalog z regulaminem leży sekret.txt.', 'PA{wyjscie_poza_katalog}', 'Plik leży jeden katalog wyżej niż pliki strony.'],
      ]],
    ]),
    room('sqli', 'SQL injection i sqlmap', 3, 30, [
      ['Logowanie bez hasła', `<p>Gdy dane użytkownika są wklejane prosto do zapytania SQL, można zmienić jego sens. Apostrof zamyka tekst, a <code>-- </code> zamienia resztę w komentarz. Formularz logowania przyjmuje pola <code>login</code> i <code>haslo</code>.</p><pre>curl -d "login=...&amp;haslo=..." http://&lt;adres&gt;:8000/login</pre>`, [
        ['login', 'Zaloguj się na /login bez znajomości hasła.', 'PA{logowanie_bez_hasla}', 'Spraw, żeby warunek w zapytaniu był zawsze prawdziwy, a resztę zapytania zakomentuj.'],
      ]],
      ['sqlmap', `<p><b>sqlmap</b> sam znajduje i wykorzystuje wstrzyknięcie. Podatny parametr ma strona <code>/produkt?id=1</code>. <code>--tables</code> wypisuje tabele, a <code>--dump -T</code> zawartość jednej.</p><pre>sqlmap -u '&lt;adres z parametrem&gt;' --batch --tables
sqlmap -u '&lt;adres z parametrem&gt;' --batch --dump -T &lt;tabela&gt;</pre>`, [
        ['tabela', 'sqlmap: jak nazywa się tabela z tajemnicami?', 'sekrety', 'sqlmap ma opcję wypisującą tabele bazy.'],
        ['flaga', 'Wyciągnij flagę z tej tabeli.', 'PA{sqlmap_wyciaga_tabele}', 'sqlmap potrafi zrzucić zawartość jednej tabeli.'],
      ]],
    ]),
    room('dvwa', 'DVWA: command injection', 3, 30, [
      ['Zaloguj się do DVWA', `<p><b>DVWA</b> (port 80) to aplikacja treningowa z wieloma dziurami. Otwórz ją przyciskiem <b>DVWA</b> nad terminalem.</p>`, [
        ['admin', 'Konto admin ma bardzo popularne hasło. Jakie?', 'password', 'Po angielsku: hasło'],
      ]],
      ['Command injection', `<p>Aplikacja dokleja twój tekst do polecenia systemowego. Średnik rozpoczyna drugie polecenie.</p>`, [
        ['flaga', 'W menu Command Injection odczytaj /var/www/flag.txt.', 'PA{pierwsza_powloka_na_celu}', 'Pole przyjmuje adres IP. Po średniku możesz dopisać drugie polecenie.'],
      ]],
      ['SQL injection w DVWA', `<p>Menu SQL Injection pokazuje dane użytkownika o podanym numerze. <code>UNION SELECT</code> pozwala dokleić własne kolumny, a hashe MD5 łamie <code>john</code>.</p>`, [
        ['gordon', 'W menu SQL Injection wyciągnij hash hasła użytkownika gordonb i złam go.', 'abc123', 'UNION SELECT dołącza do wyniku kolumny z tabeli users. Hash złam Johnem w formacie MD5.'],
      ]],
    ]),
  ],
},
{
  id: 'hasla', tier: 'basic', title: 'Hasła i kryptografia', icon: '🔐', desc: 'Kodowanie to nie szyfrowanie, a słabe hasło to brak hasła.',
  rooms: [
    room('krypto', 'Kodowanie i hashowanie', 1, 10, [
      ['Kodowanie', `<p><b>Kodowanie</b> (base64) da się odwrócić bez klucza, więc niczego nie chroni. Na serwerze FTP leży <code>wiadomosc.b64</code>.</p><pre>curl ftp://&lt;adres&gt;/&lt;plik&gt; | base64 -d</pre>`, [
        ['b64', 'Zdekoduj wiadomosc.b64 z serwera FTP.', 'PA{base64_to_nie_szyfrowanie}', 'Pobierz plik z FTP i zdekoduj base64.'],
      ]],
      ['Hashowanie', `<p><b>Hash</b> (MD5, SHA-256) działa w jedną stronę: można tylko zgadywać wejście i porównywać wynik.</p><pre>echo -n &lt;tekst&gt; | md5sum</pre>`, [
        ['md5', 'Ile znaków szesnastkowych ma hash MD5?', '32', 'Policz MD5 słowa bez znaku nowej linii na końcu.'],
        ['odwr', 'Czy hash można zdekodować tak jak base64? (tak/nie)', 'nie', 'Hash działa w jedną stronę.'],
      ]],
    ]),
    room('john', 'John the Ripper', 2, 15, [
      ['Łamanie hasha', `<p><b>John</b> łamie hashe słownikiem: hashuje kolejne hasła i porównuje. Na FTP leżą <code>hash_marek.txt</code> i słownik <code>hasla.txt</code>.</p><pre>john --format=&lt;format&gt; --wordlist=&lt;słownik&gt; &lt;plik z hashem&gt;</pre>`, [
        ['marek', 'Jakie hasło ma marek?', 'dragon', 'John pokazuje złamane hasła ponownie z opcją --show.'],
      ]],
    ]),
    room('hydra', 'Hydra: zgadywanie logowania', 2, 20, [
      ['Zgadywanie przez sieć', `<p><b>Hydra</b> próbuje haseł na działającej usłudze. Robi to wolniej niż John i zostawia ślady w logach. Konto <code>anna</code> ma hasło z listy <code>hasla.txt</code> (FTP).</p><pre>hydra -l &lt;użytkownik&gt; -P &lt;lista haseł&gt; ssh://&lt;adres&gt; -t 4</pre>`, [
        ['haslo', 'Jakie hasło do SSH ma anna?', 'sunshine', 'Najpierw pobierz listę haseł. Potem Hydra: jeden użytkownik, lista haseł, usługa ssh.'],
      ]],
      ['Użyj hasła', `<p>Odgadnięte hasło to dopiero początek. Zaloguj się i zobacz, co jest na koncie.</p>`, [
        ['raport', 'Zaloguj się jako anna i przeczytaj raport.txt.', 'PA{hydra_odgadla_haslo}', 'Zaloguj się przez SSH znalezionym hasłem i przeczytaj raport.'],
      ]],
    ]),
  ],
},
{
  id: 'eskalacja', tier: 'adv', title: 'Eskalacja uprawnień', icon: '👑', desc: 'Masz zwykłe konto. Zostań rootem na trzy sposoby.',
  rooms: [
    room('sudo', 'sudo: za dużo zaufania', 3, 20, [
      ['Co wolno jako root?', `<p>Zaloguj się przez SSH na konto z notatki znalezionej na FTP. <code>sudo -l</code> pokazuje, co to konto może uruchomić jako root.</p>`, [
        ['co', 'Który program stazysta może uruchomić jako root? (pełna ścieżka)', '/usr/bin/find', 'sudo ma opcję, która wypisuje, co wolno Ci uruchamiać.'],
      ]],
      ['Wykorzystanie', `<p>Wiele programów potrafi uruchamiać inne polecenia. Ściągą jest serwis GTFOBins, a tu wystarczy zajrzeć do <code>man</code> danego programu.</p>`, [
        ['flaga', 'Odczytaj /root/flaga_sudo.txt.', 'PA{sudo_find_daje_roota}', 'find może uruchomić polecenie dla każdego znalezionego pliku. Sprawdź GTFOBins.'],
      ]],
    ]),
    room('suid', 'SUID: program z cudzymi prawami', 3, 20, [
      ['Znajdź program', `<p>Bit <b>SUID</b> sprawia, że program działa z prawami właściciela pliku, a nie osoby, która go uruchomiła. <code>find</code> umie szukać po uprawnieniach.</p><pre>find &lt;katalog&gt; -perm -4000 -type f</pre>`, [
        ['ktory', 'Który program z bitem SUID nie należy do systemu? (pełna ścieżka)', '/usr/local/bin/koder', 'Szukaj w /usr/local.'],
      ]],
      ['Wykorzystaj go', `<p>Sprawdź, jaki to program i co potrafi. Skoro działa jako root, przeczyta to, czego ty nie możesz.</p>`, [
        ['flaga', 'Użyj go, by przeczytać /root/flaga_suid.txt.', 'PA{suid_czyta_jak_root}', 'Program koduje pliki w base64. Odczytaj nim plik roota i zdekoduj wynik.'],
      ]],
    ]),
    room('cron', 'cron: zadania roota', 3, 20, [
      ['Znajdź zadanie', `<p><b>cron</b> uruchamia zadania o zadanych porach. Zadania systemowe opisane są w katalogu <code>/etc/cron.d</code>.</p>`, [
        ['skrypt', 'Jaki skrypt uruchamia cron z prawami roota? (pełna ścieżka)', '/opt/kopie/backup.sh', 'Zadania crona są w /etc/cron.d.'],
      ]],
      ['Zmień skrypt', `<p>Jeśli root uruchamia skrypt, który możesz edytować, wykonasz dowolne polecenie jako root. Uprawnienia sprawdzi <code>ls -l</code>. Na efekt trzeba chwilę poczekać.</p>`, [
        ['flaga', 'Spraw, by skrypt udostępnił ci /root/flaga_cron.txt.', 'PA{cron_wykonal_moj_skrypt}', 'Skrypt uruchamia root, a Ty możesz go edytować. Dopisz skopiowanie flagi tam, gdzie ją przeczytasz, i poczekaj minutę.'],
      ]],
    ]),
    room('raport', 'Raport z testu penetracyjnego', 3, 50, [
      ['Po co raport', `<p>Klient płaci za test, ale dostaje <b>raport</b>. To jedyny trwały wynik całej pracy. Jeśli ustalenia są źle opisane, nikt ich nie naprawi, a następny tester znajdzie to samo.</p><p>Test zaczyna się jednak wcześniej, od <b>zakresu</b>: klient na piśmie określa, co wolno atakować, kiedy i jakimi metodami. Bez tej zgody ten sam skan jest przestępstwem. Raport zaczyna się od przypomnienia zakresu, żeby było jasne, czego nie sprawdzano.</p><p>Stałe części raportu:</p><ul><li><b>Podsumowanie dla zarządu</b>: kilka zdań bez żargonu.</li><li><b>Zakres i zasady</b>: co, kiedy i na czyje zlecenie.</li><li><b>Metodyka</b>: etapy testu.</li><li><b>Ustalenia</b>: każda słabość osobno.</li><li><b>Rekomendacje</b>: kolejność napraw.</li></ul>`, [
        ['zgoda', 'Czego potrzebujesz od właściciela systemu, zanim zaczniesz test? (jedno słowo)', ['zgody', 'zgoda', 'zgodę', 'pisemnej zgody', 'pisemna zgoda', 'pisemną zgodę', 'upoważnienia', 'upoważnienie', 'umowy', 'umowa', 'permission', 'authorization'], 'Bez tego skanowanie cudzego serwera jest przestępstwem.'],
        ['zakres', 'Jak nazywa się część raportu, która mówi, co wolno było testować? (jedno słowo)', ['zakres', 'zakres i zasady', 'scope'], 'Ta sama nazwa pada w opisie powyżej.'],
      ]],
      ['Ocena ryzyka', `<p>Ustalenia mają różną wagę. Klient musi wiedzieć, co naprawić najpierw, dlatego każde dostaje <b>poziom ryzyka</b>: krytyczny, wysoki, średni, niski albo informacyjny. Ryzyko zależy od dwóch rzeczy: jak łatwo słabość wykorzystać (prawdopodobieństwo) i co atakujący dzięki niej zyska.</p><p>Często używa się też liczbowej skali od 0 do 10 z publicznego standardu oceny podatności. Liczba ułatwia porównanie, ale ostatecznie liczy się sytuacja klienta: ta sama słabość na serwerze testowym i na serwerze z danymi klientów to dwa różne ryzyka.</p><p>Ustalenia układa się od najpoważniejszego.</p>`, [
        ['wplyw', 'Ryzyko to połączenie prawdopodobieństwa i… czego? (jedno słowo)', ['wpływu', 'wpływ', 'wplyw', 'wplywu', 'skutku', 'skutków', 'skutki', 'impact'], 'Co atakujący zyska, a firma straci, jeśli słabość zostanie wykorzystana.'],
        ['cvss', 'Jak nazywa się ten standard liczbowej oceny podatności? (skrót)', 'CVSS', 'Common Vulnerability Scoring System.'],
        ['najwyzszy', 'Jaki poziom ryzyka dasz słabości, która pozwala komuś z zewnątrz zostać rootem? (jedno słowo)', ['krytyczny', 'krytyczne', 'critical'], 'Najwyższy poziom na skali z opisu powyżej.'],
      ]],
      ['Jedno ustalenie', `<p>Każde ustalenie ma te same pola:</p><ul><li><b>Poziom</b>: ryzyko z poprzedniej części.</li><li><b>Opis</b>: na czym polega problem i co umożliwia.</li><li><b>Dowód</b>: kroki, po których administrator sam zobaczy problem.</li><li><b>Rekomendacja</b>: jak usunąć <i>przyczynę</i>, a nie tylko skutek.</li></ul><p>Raport trafia do wielu osób i bywa przesyłany dalej. Dlatego zdobytych haseł nie wpisuje się w całości: zostawia się kilka pierwszych znaków, a resztę zastępuje gwiazdkami. Administrator i tak musi je zmienić.</p>`, [
        ['dowod', 'Które pole ustalenia pozwala administratorowi samodzielnie odtworzyć problem? (jedno słowo)', ['dowód', 'dowod', 'kroki', 'proof'], 'To pole zawiera kroki do powtórzenia.'],
        ['maska', 'Co robisz z hasłami w raporcie, zanim go wyślesz? (jedno słowo)', ['maskuję', 'maskuje', 'maskować', 'maskowac', 'zamaskować', 'zamaskowac', 'maskuję je', 'zamaskuj', 'maskowanie', 'ukrywam', 'cenzuruję', 'mask'], 'Zostawiasz kilka znaków, resztę zastępujesz gwiazdkami.'],
      ]],
      ['Napisz raport', `<p>Opisz wszystko, co znalazłeś na celu w ścieżce Pentester: od usług dostępnych bez hasła, przez podatności aplikacji webowych i słabe hasła, po zdobycie roota. Szablon jest na maszynie atakującej w katalogu <code>raport</code>. Skopiuj go pod własną nazwą, uzupełnij i sprawdź narzędziem <code>raport-testu</code>. Narzędzie wskaże brakujące sekcje, niekompletne ustalenia, złą kolejność i niezamaskowane hasła, ale nie podpowie treści.</p><pre>cp &lt;szablon&gt; &lt;twój plik&gt;
nano &lt;twój plik&gt;
raport-testu &lt;twój plik&gt;</pre>`, [
        ['flaga', 'Podaj flagę za raport gotowy do wysłania klientowi.', 'PA{raport_zamyka_test}', 'Potrzeba co najmniej sześciu ustaleń, każde z poziomem, dowodem i rekomendacją, ułożonych od najpoważniejszego. Narzędzie wypisuje, czego jeszcze brakuje.'],
      ]],
    ]),
  ],
},
{
  id: 'podstawy-2', tier: 'zero', title: 'Podstawy: rozszerzenie', icon: '🧭', desc: 'Procesy, skrypty, DNS, TCP i UDP, HTTP w przeglądarce, TLS i poczta.',
  rooms: [
    room('linux-procesy', 'Linux: procesy i usługi', 1, 30, [
      ['Procesy', `<p>Każdy uruchomiony program to <b>proces</b>. Ma numer (PID), właściciela i polecenie, którym go uruchomiono, razem z argumentami. Argumenty widzi każdy użytkownik systemu, więc nie wolno w nich trzymać haseł.</p><pre>ps aux
ps -eo user,pid,args
pgrep -a &lt;fragment nazwy&gt;</pre><p>Zaloguj się na cel jako <code>kursant</code> (tak jak w pokoju o Linuksie).</p>`, [
        ['flaga', 'Na celu działa proces strażnika kopii zapasowych. W jego argumentach jest flaga. Podaj ją.', 'PA{ps_widzi_argumenty}', 'Wypisz wszystkie procesy z pełnymi argumentami i poszukaj słowa „straznik”.'],
        ['kto', 'Jako który użytkownik działa ten proces?', 'nobody', 'ps potrafi pokazać kolumnę z właścicielem procesu.'],
      ]],
      ['Usługi systemd', `<p>Programy działające stale w tle to <b>usługi</b>. W Ubuntu pilnuje ich <b>systemd</b>: uruchamia je przy starcie i podnosi po awarii.</p><pre>systemctl list-units --type=service
systemctl status &lt;usługa&gt;
systemctl show -p &lt;właściwość&gt; &lt;usługa&gt;</pre>`, [
        ['usluga', 'Jak nazywa się jednostka systemd, która uruchamia strażnika? (pełna nazwa, z końcówką)', ['pa-straznik.service', 'pa-straznik'], 'Lista usług jest długa. Przefiltruj ją po słowie z nazwy procesu.'],
        ['opis', 'Jaki opis (Description) ma ta usługa?', 'Straznik kopii zapasowych', 'status pokazuje opis w pierwszej linii, a show potrafi wypisać jedną właściwość.'],
      ]],
      ['Sygnały', `<p>Procesom wysyła się <b>sygnały</b>. <code>kill</code> nie zawsze zabija: domyślnie prosi proces o zakończenie, a inne sygnały mogą znaczyć coś zupełnie innego. Wysyłać sygnały możesz tylko do swoich procesów (chyba że jesteś rootem).</p><pre>kill -l
kill -&lt;SYGNAŁ&gt; &lt;PID&gt;
pkill -&lt;SYGNAŁ&gt; -f &lt;fragment polecenia&gt;</pre>`, [
        ['sygnal', 'Jaki sygnał wysyła kill, gdy nie podasz żadnego? (nazwa)', ['SIGTERM', 'TERM'], 'Numer 15. kill -l zamieni numer na nazwę.'],
        ['zegar', 'Proces zegara należy do kursanta. Wyślij mu sygnał USR1, a zostawi flagę w /tmp/pa-zegar.txt.', 'PA{sygnal_dotarl}', 'Znajdź PID procesu z „zegar” w poleceniu i wyślij mu sygnał o nazwie USR1. Potem odczytaj plik.'],
      ]],
    ]),
    room('linux-bash', 'Linux: skrypty bash', 1, 30, [
      ['Uruchamianie skryptów', `<p>Skrypt to plik z poleceniami. Uruchomisz go na dwa sposoby: podając go interpreterowi albo nadając mu prawo wykonywania i wywołując po ścieżce. Pierwsza linia <code>#!/bin/bash</code> mówi, czym go wykonać. Pliki do tego pokoju są na celu w katalogu <code>bash/</code> kursanta.</p><pre>bash &lt;skrypt&gt;
chmod +x &lt;skrypt&gt; ; ./&lt;skrypt&gt;
echo $?</pre><p><code>$?</code> to kod wyjścia ostatniego polecenia: 0 znaczy sukces, inna liczba błąd.</p>`, [
        ['policz', 'Uruchom skrypt bash/policz.sh. Co wypisze?', 'PA{skrypt_ruszyl}', 'Skrypt nie ma prawa wykonywania. Możesz je nadać albo podać plik interpreterowi.'],
        ['kod', 'Z jakim kodem wyjścia kończy się bash/sprawdz.sh?', '42', 'Zaraz po skrypcie wypisz zmienną ze znakiem zapytania.'],
      ]],
      ['Zmienne', `<p>Zmienna środowiskowa ustawiona przed poleceniem trafia tylko do niego. Skrypt czyta ją jak zwykłą zmienną.</p><pre>ZMIENNA=wartość &lt;polecenie&gt;
cat &lt;skrypt&gt;</pre>`, [
        ['zmienna', 'bash/sekret.sh wypisze flagę tylko z właściwą zmienną. Przeczytaj skrypt i uruchom go poprawnie.', 'PA{zmienne_srodowiskowe}', 'Skrypt porównuje zmienną KLUCZ z jednym słowem. Ustaw ją tylko dla tego uruchomienia.'],
      ]],
      ['Pętle i potoki', `<p>Pętla <code>for</code> powtarza polecenie dla każdego pliku, a potok <code>|</code> przekazuje wynik jednego polecenia do następnego. Często da się to zrobić krócej, jednym poleceniem z odpowiednią opcją.</p><pre>for f in &lt;pliki&gt;; do &lt;polecenie&gt; "$f"; done
&lt;polecenie&gt; | wc -l
awk '&lt;program&gt;' &lt;plik&gt;</pre>`, [
        ['alarm', 'Ile plików w bash/dane zawiera słowo ALARM?', '13', 'grep ma opcję, która wypisuje tylko nazwy pasujących plików. Policz linie wyniku.'],
        ['suma', 'Jaka jest suma wszystkich liczb w bash/liczby.txt?', '5050', 'Pętla dodająca liczby albo awk sumujący pierwszą kolumnę.'],
      ]],
    ]),
    room('dns', 'DNS: jak nazwy stają się adresami', 1, 30, [
      ['Nazwy i adresy', `<p><b>DNS</b> zamienia nazwy (np. <code>www.firma.lab</code>) na adresy IP. Klient pyta serwer DNS, a serwer odpowiada <b>rekordem</b>. Na celu działa serwer DNS strefy <code>firma.lab</code>: pytaj go wprost, podając jego adres na końcu polecenia.</p><pre>host &lt;nazwa&gt; &lt;serwer DNS&gt;
grep -w &lt;usługa&gt; /etc/services</pre>`, [
        ['port', 'Na którym porcie działa DNS?', '53', 'W /etc/services DNS nazywa się „domain”.'],
        ['a', 'Jaki adres IP ma intranet.firma.lab?', '10.20.30.40', 'Zapytaj serwer DNS celu o tę nazwę. Odpowiedź to rekord A.'],
      ]],
      ['Typy rekordów', `<p>Rekordy mają typy: <b>A</b> (adres IPv4), <b>CNAME</b> (alias innej nazwy), <b>MX</b> (serwer poczty domeny), <b>TXT</b> (dowolny tekst, np. do weryfikacji domeny). Typ wybierasz opcją.</p><pre>host -t &lt;TYP&gt; &lt;nazwa&gt; &lt;serwer DNS&gt;</pre>`, [
        ['cname', 'www.firma.lab to alias. Na jaką nazwę wskazuje?', 'serwer.firma.lab', 'Zwykłe zapytanie o www pokaże, że to alias, i dokąd prowadzi.'],
        ['mx', 'Który serwer obsługuje pocztę domeny firma.lab?', 'poczta.firma.lab', 'Pytasz o samą domenę, rekord typu MX.'],
        ['txt', 'Rekord TXT nazwy flaga.firma.lab skrywa flagę. Podaj ją.', 'PA{dns_txt_mowi_wiecej}', 'Rekord typu TXT dla tej nazwy.'],
      ]],
    ]),
    room('tcp-udp', 'TCP i UDP w praktyce', 1, 30, [
      ['TCP', `<p><b>TCP</b> najpierw nawiązuje połączenie w trzech krokach (SYN, odpowiedź, ACK), pilnuje kolejności i powtarza zgubione pakiety. Używają go HTTP, SSH, FTP.</p>`, [
        ['handshake', 'Jaki pakiet wraca od serwera po SYN w trzystopniowym uzgadnianiu TCP?', ['SYN-ACK', 'SYN/ACK', 'SYNACK', 'SYN ACK', 'SYN,ACK'], 'Serwer potwierdza (ACK) i sam też wysyła SYN.'],
      ]],
      ['UDP', `<p><b>UDP</b> nie nawiązuje połączenia: wysyła datagram i nie sprawdza, czy dotarł. Jest szybki i prosty, używają go DNS i gry. Przez to skanowanie UDP jest wolniejsze i wymaga uprawnień roota. Na maszynie atakującej <code>sudo</code> nie pyta o hasło.</p><pre>sudo nmap -sU -p &lt;zakres&gt; &lt;adres&gt;
nc -u &lt;adres&gt; &lt;port&gt;</pre>`, [
        ['port', 'Który port UDP z zakresu 4030-4050 jest otwarty na celu?', '4040', 'Skan UDP tylko tego zakresu, z maszyny atakującej. Bez sudo nmap odmówi.'],
        ['flaga', 'Usługa na tym porcie odpowiada na jedno słowo. Wyślij „hej” i podaj flagę.', 'PA{udp_bez_polaczenia}', 'netcat w trybie UDP. Wpisz słowo i naciśnij Enter.'],
        ['naglowek', 'Ile bajtów ma nagłówek UDP?', '8', 'Cztery pola po 2 bajty: port źródłowy, docelowy, długość, suma kontrolna.'],
      ]],
    ]),
    room('przegladarka', 'Przeglądarka, metody i nagłówki HTTP', 1, 30, [
      ['Metody i kody', `<p>Przeglądarka wysyła <b>żądanie</b> z metodą (najczęściej GET, przy formularzach POST), a serwer odpowiada <b>kodem</b>: 200 dobrze, 3xx przekierowanie, 4xx błąd klienta, 5xx błąd serwera. W curl metodę wybierasz opcją, a <code>-i</code> pokazuje nagłówki odpowiedzi. Strony są na porcie 8000 celu.</p><pre>curl -i &lt;adres&gt;
curl -X &lt;METODA&gt; &lt;adres&gt;</pre>`, [
        ['kod', 'Jaki kod odpowiedzi zwraca /metoda przy zwykłym GET?', '405', 'Pokaż nagłówki odpowiedzi. Kod jest w pierwszej linii.'],
        ['metoda', 'Wyślij do /metoda żądanie metodą, której oczekuje. Podaj flagę.', 'PA{post_to_nie_get}', 'Odpowiedź na GET mówi, której metody użyć.'],
      ]],
      ['Przekierowania', `<p>Kod 302 i nagłówek <code>Location</code> każą przeglądarce iść gdzie indziej. Przeglądarka robi to od razu, więc nie widzisz, co było w odpowiedzi. curl domyślnie nie idzie za przekierowaniem (opcja <code>-L</code> to zmienia).</p>`, [
        ['przekierowanie', '/stary-adres przekierowuje dalej. W adresie docelowym jest flaga.', 'PA{przekierowanie_widac_w_naglowku}', 'Nie idź za przekierowaniem. Obejrzyj nagłówki odpowiedzi.'],
      ]],
      ['Nagłówki i ciasteczka', `<p>Przeglądarka sama dokleja nagłówki, np. preferowany język. Serwer ustawia ciasteczka nagłówkiem <code>Set-Cookie</code>, a przeglądarka odsyła je w nagłówku <code>Cookie</code>.</p><pre>curl -H '&lt;Nagłówek&gt;: &lt;wartość&gt;' &lt;adres&gt;</pre>`, [
        ['jezyk', '/jezyk ma wersję angielską. Poproś o nią nagłówkiem języka i podaj flagę.', 'PA{naglowki_wysyla_przegladarka}', 'Nagłówek Accept-Language z wartością dla angielskiego.'],
        ['ciasteczko', 'Jak nazywa się ciasteczko ustawiane przez /ciasteczko?', 'motyw', 'Nazwa jest w nagłówku Set-Cookie, przed znakiem równości.'],
      ]],
    ]),
    room('tls', 'Szyfrowanie i certyfikaty TLS', 1, 30, [
      ['Szyfrowane połączenie', `<p><b>TLS</b> szyfruje połączenie (to „S” w HTTPS). Na początku serwer pokazuje <b>certyfikat</b>: kto to jest (podmiot), kto to potwierdza (wystawca) i do kiedy. Na celu działa sklep po HTTPS na nietypowym porcie.</p><pre>nmap -p &lt;zakres&gt; &lt;adres&gt;
openssl s_client -connect &lt;adres&gt;:&lt;port&gt;</pre>`, [
        ['port', 'Na którym porcie z zakresu 8400-8500 działa sklep po HTTPS?', '8443', 'Zwykły skan TCP tylko tego zakresu, z maszyny atakującej.'],
        ['wersja', 'Jaką wersję TLS wynegocjowało połączenie?', ['TLSv1.3', 'TLS 1.3', '1.3'], 's_client wypisuje protokół w podsumowaniu połączenia.'],
      ]],
      ['Certyfikat', `<p>Pola certyfikatu: <b>CN</b> (nazwa serwera), <b>O</b> (organizacja), <b>OU</b> (dział). Certyfikat <b>samopodpisany</b> ma tego samego wystawcę co podmiot, więc przeglądarka mu nie ufa.</p><pre>openssl s_client -connect &lt;adres&gt;:&lt;port&gt; | openssl x509 -noout -subject -issuer</pre>`, [
        ['cn', 'Na jaką nazwę (CN) wystawiono certyfikat?', 'sklep.firma.lab', 'Wypisz podmiot (subject) certyfikatu.'],
        ['ou', 'Pole OU certyfikatu zawiera flagę. Podaj ją.', 'PA{certyfikat_mowi_kim_jestem}', 'Ten sam podmiot, pole OU.'],
        ['samo', 'Czy certyfikat jest samopodpisany? (tak/nie)', ['tak', 'yes'], 'Porównaj podmiot (subject) z wystawcą (issuer).'],
      ]],
    ]),
    room('poczta', 'Poczta: SMTP i POP3', 1, 35, [
      ['Jak podróżuje list', `<p>E-mail to kilka prostych protokołów tekstowych. <b>SMTP</b> (port 25) przyjmuje i przekazuje listy. <b>POP3</b> (port 110) pozwala pobrać listy ze skrzynki. Serwer odpowiada na każde polecenie liczbą: 2xx znaczy sukces, 3xx „mów dalej”, 5xx błąd.</p><p>Cel ma serwer poczty dla domeny <code>firma.lab</code> (w pokoju o DNS widziałeś jej rekord MX). Połącz się z nim ręcznie i pisz polecenia jak w rozmowie:</p><pre>nc &lt;adres&gt; &lt;port&gt;
EHLO &lt;twoja nazwa&gt;
VRFY &lt;konto&gt;
QUIT</pre>`, [
        ['program', 'Jak nazywa się program serwera poczty? Przedstawia się w pierwszej linii.', 'KowalskiMail', 'Połącz się z portem SMTP i przeczytaj powitanie, zanim cokolwiek wpiszesz.'],
        ['vrfy', 'Polecenie VRFY sprawdza, czy konto istnieje. Jaki kod dostajesz dla konta, którego NIE ma?', '550', 'Zapytaj o dowolne zmyślone konto.'],
        ['konto', 'Które z kont: szef, biuro, ksiegowosc istnieje?', 'biuro', 'Sprawdź każde po kolei i porównaj kody odpowiedzi.'],
      ]],
      ['Odbierz pocztę', `<p>Skrzynka kursanta (konto <code>kursant</code>, hasło <code>kursant</code>) czeka na porcie POP3. Po zalogowaniu <code>LIST</code> pokazuje numery listów, <code>RETR</code> wypisuje cały list, a <code>TOP &lt;numer&gt; 0</code> same nagłówki.</p><pre>USER &lt;konto&gt;
PASS &lt;hasło&gt;
LIST
RETR &lt;numer&gt;</pre><p>Każdy list ma <b>nagłówki</b> (Od, Do, Temat, Data i wiele innych), potem pustą linię i treść.</p>`, [
        ['temat', 'Jaki temat ma drugi list w skrzynce?', 'Spotkanie w czwartek', 'Linia Subject w nagłówkach listu numer 2.'],
        ['flaga', 'W nagłówkach pierwszego listu ukryto flagę. Podaj ją.', 'PA{naglowki_tez_sa_listem}', 'Przeczytaj wszystkie nagłówki listu numer 1, nie tylko treść.'],
      ]],
      ['Wyślij list ręcznie', `<p>Teraz wyślij list sam, poleceniami SMTP, w tej kolejności: przywitanie, nadawca, odbiorca, treść. Treść zaczyna <code>DATA</code>, a kończy linia z samą kropką.</p><pre>HELO &lt;nazwa&gt;
MAIL FROM:&lt;nadawca&gt;
RCPT TO:&lt;odbiorca&gt;
DATA
.</pre><p>Na adres <code>flagi@firma.lab</code> działa automat: jeśli nadawcą jest <code>kursant@firma.lab</code>, odpisuje na Twoją skrzynkę.</p>`, [
        ['odpowiedz', 'Wyślij list do flagi@firma.lab jako kursant@firma.lab, potem odbierz odpowiedź przez POP3. Jaka flaga w niej jest?', 'PA{wyslales_list_recznie}', 'Odpowiedź automatu trafia na koniec skrzynki. Zaloguj się do POP3 od nowa, żeby ją zobaczyć.'],
        ['przekaz', 'Spróbuj podać odbiorcę spoza firma.lab. Jakim kodem serwer odmawia?', '554', 'Ten sam początek rozmowy, tylko inny adres w poleceniu odbiorcy.'],
        ['nadawca', 'Czy serwer sprawdził, że naprawdę jesteś tym, kogo wpisałeś w MAIL FROM? (tak/nie)', ['nie', 'no'], 'Zastanów się, czy podawałeś gdziekolwiek hasło przy wysyłaniu.'],
      ]],
      ['Fałszywy nadawca', `<p>Skoro SMTP nie sprawdza nadawcy, pole <b>From</b> może być dowolne. Dlatego oszuści podszywają się pod znane adresy. Prawdę zdradzają inne nagłówki: <b>Received</b> (skąd list naprawdę przyszedł), <b>Return-Path</b> (adres z polecenia MAIL FROM) i <b>Reply-To</b> (gdzie trafi odpowiedź).</p><p>Trzeci list w skrzynce udaje dział IT. Przeczytaj jego nagłówki.</p>`, [
        ['ip', 'Z jakiego adresu IP list naprawdę przyszedł?', '198.51.100.99', 'Adres w nawiasach kwadratowych w nagłówku Received.'],
        ['domena', 'Z jakiej domeny pochodzi adres w Return-Path?', 'tani-hosting.example', 'Część adresu po znaku @ w nagłówku Return-Path.'],
        ['odpowiedz-do', 'Na jaki adres trafiłaby Twoja odpowiedź?', 'pomoc-it@kowalski-wsparcie.example', 'Nagłówek Reply-To ma pierwszeństwo przed From.'],
      ]],
    ]),
  ],
},
{
  id: 'obrona', tier: 'basic', title: 'Obrona', icon: '🛡️', desc: 'Logi, wykrywanie ataków, ruch sieciowy i reagowanie na incydent na serwerze SOC.',
  rooms: [
    soc(room('logi-linux', 'Logi systemowe Linuksa', 2, 35, [
      ['Gdzie są logi', `<p>Linux zapisuje zdarzenia w <b>logach</b>. Logowania i użycie sudo trafiają do <code>/var/log/auth.log</code>, a każda linia ma datę, nazwę maszyny, proces i komunikat. Analityk SOC czyta je, żeby odpowiedzieć na pytanie: co się stało i kiedy.</p><p>Na serwerze SOC czeka nagrany log z serwera, który został przejęty. Zaloguj się z maszyny atakującej:</p><pre>ssh analityk@{SOC}</pre><p>Hasło: <code>analityk</code>. Plik: <code>sprawy/auth.log</code>.</p><pre>head &lt;plik&gt;
grep '&lt;tekst&gt;' &lt;plik&gt; | wc -l</pre>`, [
        ['host', 'Jak nazywa się serwer, z którego pochodzi sprawy/auth.log?', 'web01', 'Nazwa maszyny stoi w każdej linii zaraz po dacie i godzinie.'],
        ['nieudane', 'Ile w sumie jest nieudanych logowań (Failed password)?', '165', 'Policz linie z tym komunikatem.'],
      ]],
      ['Kto atakował', `<p>Jedna nieudana próba to pomyłka. Setki prób z jednego adresu to zgadywanie haseł. Żeby to zobaczyć, wytnij adresy z linii i policz, ile razy każdy się powtarza.</p><pre>grep -oE '&lt;wyrażenie&gt;' &lt;plik&gt; | sort | uniq -c | sort -n</pre>`, [
        ['ip', 'Z którego adresu IP było najwięcej nieudanych logowań?', '203.0.113.45', 'Wytnij adres po słowie „from” z nieudanych prób, potem policz powtórzenia.'],
        ['ile', 'Ile nieudanych prób przyszło z tego adresu?', '137', 'Ta sama lista z licznikami: liczba przy tym adresie.'],
        ['drugi', 'Inny adres też próbował zgadywać hasło roota. Który?', '192.0.2.77', 'W tej samej liście szukaj adresu z kilkudziesięcioma próbami.'],
      ]],
      ['Co zrobił po wejściu', `<p>Najważniejsza linia to ta, w której atak się udał. Szukaj udanego logowania z adresu atakującego, a potem patrz, co działo się zaraz po nim.</p>`, [
        ['konto', 'Na które konto atakujący w końcu się zalogował?', 'backup', 'Udane logowanie hasłem to „Accepted password”. Zawęź do adresu atakującego.'],
        ['czas', 'O której godzinie to się stało? (GG:MM:SS)', '02:21:37', 'Godzina jest na początku tej samej linii.'],
        ['nowe', 'Atakujący założył sobie nowe konto. Jak się nazywa?', 'serwis2', 'Szukaj wpisów procesu, który dodaje użytkowników, i polecenia uruchomionego przez sudo.'],
      ]],
    ])),
    soc(room('logi-www', 'Logi serwera WWW', 2, 35, [
      ['Format logu', `<p>Serwer WWW zapisuje każde żądanie w jednej linii: adres klienta, czas, żądanie, kod odpowiedzi, rozmiar i <b>User-Agent</b>, czyli przedstawienie się programu klienta. Nagrany log jest na serwerze SOC w <code>sprawy/access.log</code>.</p><pre>awk '{print $&lt;numer kolumny&gt;}' &lt;plik&gt;</pre><p>Kolumny dzieli spacja: pierwsza to adres klienta, dziewiąta to kod odpowiedzi.</p>`, [
        ['linie', 'Ile żądań zapisano w sprawy/access.log?', '1056', 'Jedno żądanie to jedna linia.'],
        ['ip', 'Który adres IP wysłał najwięcej żądań?', '198.51.100.23', 'Wytnij pierwszą kolumnę i policz powtórzenia.'],
      ]],
      ['Skanowanie katalogów', `<p>Skaner katalogów sprawdza setki adresów w kilkadziesiąt sekund. W logu widać to jako serię kodów <b>404</b> z jednego adresu, często z nazwą narzędzia w User-Agent.</p><pre>grep '&lt;tekst&gt;' &lt;plik&gt; | awk '{print $9}' | sort | uniq -c</pre>`, [
        ['narzedzie', 'Jakim narzędziem skanowano katalogi? (nazwa bez wersji)', 'gobuster', 'Popatrz na ostatnie pole linii z tego adresu.'],
        ['ile404', 'Ile odpowiedzi 404 dostał skaner?', '394', 'Zawęź do linii skanera i policz kody odpowiedzi.'],
        ['plik', 'Jaki plik skaner znalazł (kod 200)? Podaj ścieżkę.', ['/backup.zip', 'backup.zip'], 'Linie skanera z kodem 200.'],
      ]],
      ['Próby wstrzyknięcia SQL', `<p>Po skanie przyszedł drugi program. W adresach żądań widać fragmenty zapytań SQL zakodowane procentowo (<code>%20</code> to spacja, <code>%27</code> to apostrof).</p>`, [
        ['sqlmap', 'Jakiego narzędzia użyto do wstrzykiwania SQL? (nazwa bez wersji)', 'sqlmap', 'Ten sam adres, inny User-Agent.'],
        ['strona', 'Którą stronę atakowano wstrzyknięciem? (ścieżka bez parametrów)', ['/produkt', 'produkt'], 'Popatrz, w którym adresie pojawia się UNION.'],
      ]],
    ])),
    soc(room('logi-centralne', 'Centralne zbieranie logów', 2, 30, [
      ['Jedno miejsce na logi', `<p>Włamywacz często kasuje logi na przejętej maszynie. Dlatego firmy wysyłają je na bieżąco na osobny serwer, do którego atakujący nie ma dostępu. W Linuksie robi to <b>rsyslog</b>. Cel w laboratorium wysyła swoje logi na serwer SOC.</p><pre>ls /etc/rsyslog.d/
cat &lt;plik konfiguracji&gt;</pre>`, [
        ['port', 'Na którym porcie serwer SOC przyjmuje logi?', '514', 'Szukaj słowa port w konfiguracji rsyslog na SOC.'],
        ['katalog', 'W jakim katalogu SOC zapisuje logi z innych maszyn?', ['/var/log/zdalne', '/var/log/zdalne/'], 'Ścieżka jest w szablonie nazwy pliku w tej samej konfiguracji.'],
        ['plik', 'Jak nazywa się plik z logami celu?', 'lima-pa-lab-target.log', 'Wypisz zawartość katalogu z poprzedniego pytania.'],
      ]],
      ['Twoje własne ślady', `<p>Teraz zobacz atak od drugiej strony. Każde Twoje działanie na celu zostawia ślad w logach SOC. Trzymaj otwarte dwie karty terminala: w jednej atakujesz z maszyny atakującej, w drugiej czytasz log na SOC.</p><pre>tail -f &lt;plik&gt;
grep '&lt;tekst&gt;' &lt;plik&gt;</pre>`, [
        ['intruz', 'Spróbuj zalogować się na cel przez SSH jako użytkownik intruz (hasło dowolne). Jakimi dwoma słowami sshd opisał to konto w logu na SOC?', 'Invalid user', 'Szukaj w logu celu na SOC słowa intruz.'],
        ['sciezka', 'Otwórz na celu stronę http://{IP}:8000/szukam-sladu. Jaki kod odpowiedzi zapisał serwer w logu?', '404', 'Szukaj w logu celu na SOC nazwy tej ścieżki.'],
        ['hydra', 'Puść hydrę na SSH konta anna (jak w pokoju o hydrze). Po ataku znajdź w logu SOC udane logowanie anny. Jaką metodą się zalogowała? (słowo po „Accepted”)', 'password', 'Szukaj „Accepted” razem z nazwą konta.'],
      ]],
    ])),
    soc(room('wykryj-skan', 'Wykrywanie skanowania', 2, 40, [
      ['Skan w logu zapory', `<p>Zapora sieciowa może zapisywać każdą próbę połączenia: adres źródłowy (<code>SRC=</code>), port docelowy (<code>DPT=</code>) i decyzję: <b>ACCEPT</b> (przepuszczone) albo <b>DROP</b> (odrzucone). Skaner portów puka do wielu różnych portów jednego serwera, więc w takim logu widać jeden adres przy setkach różnych portów.</p><p>Nagrany log zapory jest na serwerze SOC w <code>sprawy/zapora.log</code>. Zaloguj się z maszyny atakującej: <code>ssh analityk@{SOC}</code>, hasło <code>analityk</code>.</p><pre>grep -o '&lt;przedrostek&gt;[^ ]*' &lt;plik&gt;
sort -u
uniq -c</pre><p>Ważne: liczba linii to nie to samo co liczba <i>różnych</i> portów.</p>`, [
        ['adres', 'Który adres sprawdził najwięcej różnych portów?', '198.51.100.66', 'Dla każdego adresu policz różne wartości DPT, a nie linie.'],
        ['porty', 'Ile różnych portów sprawdził ten adres?', '1000', 'Zawęź log do tego adresu, wytnij porty i usuń powtórzenia.'],
        ['otwarte', 'Ile z tych prób zapora przepuściła (ACCEPT)?', '3', 'Te same linie, tym razem patrz na decyzję zapory.'],
      ]],
      ['Powolny skan', `<p>Sprytniejszy atakujący skanuje powoli, na przykład jeden port co pół godziny. Taki skan ginie wśród zwykłego ruchu, jeśli patrzysz tylko na liczbę linii z jednego adresu. W tym samym logu jest też bardzo aktywny, ale zwyczajny klient strony: dużo linii, ale zawsze ten sam port.</p>`, [
        ['wolny', 'Inny adres skanował powoli przez cały dzień. Który?', '192.0.2.200', 'Szukaj adresu, który ma dużo różnych portów, choć mało linii.'],
        ['wolne-porty', 'Ile różnych portów sprawdził?', '40', 'Ta sama metoda co dla szybkiego skanu.'],
        ['minuty', 'Co ile minut wysyłał kolejną próbę?', '30', 'Porównaj godziny kilku kolejnych linii tego adresu.'],
        ['klient', 'Który adres ma dużo linii, ale tylko jeden port?', '100.64.7.7', 'Policz linie na adres i porównaj z liczbą różnych portów.'],
      ]],
      ['Skan na żywo', `<p>Teraz sam bądź atakującym i zobacz, co widzi obrońca. Cel wysyła swoje logi na serwer SOC (plik celu w <code>/var/log/zdalne/</code>). Z maszyny atakującej uruchom na celu <b>nmap</b> z wykrywaniem wersji usług dla portów 22 i 8000 i poczekaj, aż skończy (to potrwa około półtorej minuty). Potem przeczytaj log celu na SOC.</p><p>Wykrywanie wersji wysyła do usług różne próbki, także takie, których serwer WWW nie rozumie. Serwer WWW celu zapisuje każde żądanie z kodem odpowiedzi.</p>`, [
        ['nazwa', 'Jedno żądanie zdradza skaner już w nazwie ścieżki. Podaj tę nazwę bez cyfr na końcu.', ['nmaplowercheck', '/nmaplowercheck'], 'Szukaj w logu celu żądań GET z Twojego adresu, które dostały 404.'],
        ['plik', 'Inne żądanie pyta o plik z rozszerzeniem .bak, zapisany kodowaniem procentowym. Jaka to nazwa pliku po odkodowaniu?', ['Trinity.txt.bak', 'trinity.txt.bak'], '%6E to litera n, a %2e to kropka. Sama nazwa pliku, bez katalogu.'],
        ['kod', 'Jakim kodem odpowiedzi serwer WWW kwitował próbki, których nie rozumiał?', '400', 'Popatrz na linie z dziwnymi znakami w miejscu żądania.'],
      ]],
    ])),
    soc(room('wykryj-hasla', 'Wykrywanie zgadywania haseł', 2, 35, [
      ['Inny wzór ataku', `<p>W pokoju o logach Linuksa widziałeś zgadywanie haseł: jeden adres, setki prób, kilka kont. Firmy blokują to limitem prób na konto. Atakujący odpowiada odwrotną taktyką: jedno popularne hasło sprawdzane na wielu kontach, po jednej czy dwie próby na konto, z kilku adresów. Żadne konto nie przekracza limitu.</p><p>Na SOC czeka log serwera poczty: <code>sprawy/poczta-auth.log</code>.</p>`, [
        ['nieudane', 'Ile jest wszystkich nieudanych logowań?', '99', 'Policz linie z komunikatem o złym haśle.'],
        ['adresy', 'Ataki przyszły z jednej podsieci 203.0.113.x. Z ilu różnych adresów?', '5', 'Wytnij adresy z nieudanych prób z tej podsieci i usuń powtórzenia.'],
        ['konta', 'Ile różnych kont próbowano z tych adresów?', '40', 'Tym razem wytnij nazwę konta po słowie „for”.'],
        ['razy', 'Ile najwięcej nieudanych prób przypada na jedno konto z tych adresów?', '2', 'Policz powtórzenia nazw kont i spójrz na największą liczbę.'],
      ]],
      ['Atak czy pomyłka', `<p>Nie każda seria błędnych haseł to atak. Pracownik z wciśniętym Caps Lockiem potrafi pomylić się kilkanaście razy z rzędu. Różnica: pomyłka dotyczy jednego konta i zwykle kończy się udanym logowaniem z tego samego, firmowego adresu.</p>`, [
        ['typ', 'Jak po angielsku nazywa się atak „jedno hasło, wiele kont”? (dwa słowa)', 'password spraying', 'Hasło jest „rozpylane” po wielu kontach.'],
        ['pracownik', 'Który adres z sieci firmy (10.x) ma najwięcej nieudanych prób?', '10.0.0.31', 'Policz nieudane próby na adres, tylko dla adresów 10.'],
        ['jego-konto', 'Na które konto się logował?', 'kamil', 'Wszystkie jego próby dotyczą tego samego konta.'],
      ]],
      ['Trafienie', `<p>Spraying wystarczy, że trafi raz. Szukaj udanego logowania z adresu atakującego.</p>`, [
        ['przejete', 'Które konto przejęto?', 'marta', 'Udane logowanie hasłem z podsieci atakującego.'],
        ['skad', 'Z którego adresu?', '203.0.113.12', 'Ta sama linia.'],
        ['czas', 'O której? (GG:MM:SS)', '04:43:36', 'Godzina na początku tej linii. To konto loguje się też później, ale z sieci firmy.'],
      ]],
    ])),
    soc(room('reguly', 'Reguły wykrywania', 3, 45, [
      ['Reguła zamiast ręcznej pracy', `<p>Analityk nie czyta logów linia po linii codziennie od nowa. Zapisuje to, czego szuka, jako <b>regułę</b>, a system sam podnosi alarm. Na serwerze SOC jest proste narzędzie <code>regula</code>, które uruchamia regułę na logu i wypisuje alarmy.</p><p>Reguła to kilka linii <code>klucz: wartość</code>:</p><ul><li><code>plik</code>: który log czytać,</li><li><code>szukaj</code>: tekst, który musi być w linii,</li><li><code>grupuj</code>: według czego grupować, np. słowo <code>from</code> (wartość stoi po nim) albo przedrostek <code>SRC=</code>,</li><li><code>licz</code>: <code>linie</code> albo inny klucz, wtedy liczy <i>różne</i> wartości w grupie,</li><li><code>prog</code>: alarm, gdy wynik grupy jest co najmniej taki.</li></ul><p>Przykład czeka w <code>reguly/przyklad.reg</code>. Narzędzie zna prawdziwe ataki w nagranych logach i na końcu ocenia regułę: ile ataków przegapiła i ile dała fałszywych alarmów. Za regułę bez pomyłek daje flagę.</p><pre>regula &lt;plik reguły&gt;
nano &lt;plik&gt;</pre>`, [
        ['zero', 'Uruchom regułę przykładową. Ile alarmów daje?', '0', 'Wynik jest w linii „Alarmów”.'],
        ['flaga1', 'Popraw próg tak, żeby reguła złapała oba ataki z auth.log, ale nie pomyłkę pracownika. Podaj flagę z oceny.', 'PA{prog_oddziela_atak_od_pomylki}', 'Pracownik pomylił się 3 razy, najmniejszy atak to kilkadziesiąt prób. Próg musi leżeć pomiędzy.'],
      ]],
      ['Liczenie różnych wartości', `<p>Napisz regułę dla <code>sprawy/zapora.log</code>, która wykryje oba skany z pokoju o wykrywaniu skanowania. Najpierw spróbuj liczyć linie i zobacz, co się dzieje, potem zmień, co liczysz.</p>`, [
        ['falszywy', 'Reguła grupująca po adresie i licząca linie z progiem 41: który adres daje fałszywy alarm?', '100.64.7.7', 'Zobacz listę alarmów i porównaj z tym, co wiesz o ruchu z tego pliku.'],
        ['flaga2', 'Napisz regułę, która łapie oba skany i nic więcej. Podaj flagę.', 'PA{licz_rozne_porty}', 'Skan to wiele różnych portów, nie wiele linii.'],
      ]],
      ['Reguła na spraying', `<p>Ostatnia reguła: <code>sprawy/poczta-auth.log</code>. Musi złapać wszystkie pięć adresów z password sprayingu, ale nie pracownika z Caps Lockiem. Zwróć uwagę, że pracownik ma więcej nieudanych prób niż każdy z adresów atakujących.</p>`, [
        ['flaga3', 'Podaj flagę za regułę bez pomyłek.', 'PA{jedno_haslo_wiele_kont}', 'Co odróżnia atakującego od pracownika? Liczba różnych kont, a nie liczba prób.'],
      ]],
    ])),
    soc(room('pcap', 'Analiza nagrań ruchu', 2, 35, [
      ['Nagranie z nocy włamania', `<p>Firmy nagrywają ruch sieciowy ważnych serwerów do plików <b>pcap</b>. Po incydencie takie nagranie pokazuje, z kim serwer rozmawiał i co przesłał. Na serwerze SOC czeka nagranie ruchu web01 z nocy włamania: <code>dowody/ruch-web01.pcap</code>. Zaloguj się z maszyny atakującej: <code>ssh analityk@{SOC}</code>, hasło <code>analityk</code>.</p><p>tcpdump czyta zapisany plik tak samo jak ruch na żywo. Filtr na końcu polecenia zawęża wynik, np. do jednego hosta albo portu.</p><pre>tcpdump -r &lt;plik&gt; -nn
tcpdump -r &lt;plik&gt; -nn host &lt;adres&gt;
tcpdump -r &lt;plik&gt; -nn port &lt;port&gt;</pre>`, [
        ['pakiety', 'Ile pakietów jest w nagraniu?', '139', 'Każdy pakiet to jedna linia wyniku. Policz linie.'],
        ['zewnetrzny', 'Z którym adresem spoza sieci firmy (10.x) rozmawiał serwer?', '203.0.113.45', 'Popatrz na adresy po obu stronach strzałki i szukaj takiego, który nie zaczyna się od 10.'],
      ]],
      ['Co pobrał', `<p>HTTP nie jest szyfrowane, więc w nagraniu widać całe żądania i odpowiedzi. Opcja <code>-A</code> pokazuje treść pakietów jako tekst.</p>`, [
        ['plik', 'Jaki plik serwer pobrał przez HTTP z portu 80?', 'narzedzia.tar.gz', 'Wyświetl treść ruchu na porcie 80 i znajdź linię z GET.'],
        ['program', 'Jakim programem go pobrano? (nazwa z User-Agent, bez wersji)', ['Wget', 'Wget/1.21.4'], 'Nagłówek User-Agent w tym samym żądaniu.'],
        ['rozmiar', 'Ile bajtów miał pobrany plik?', '28000', 'Serwer podaje rozmiar w nagłówku Content-Length odpowiedzi.'],
      ]],
      ['Regularne połączenia', `<p>Program atakującego na przejętym serwerze często co kilka minut pyta swój serwer o nowe polecenia. Takie regularne połączenia to <b>beacon</b>. Łatwo je zauważyć: ten sam adres, ten sam port, równe odstępy czasu.</p>`, [
        ['port', 'Na jaki port szły regularne połączenia?', '8080', 'Odfiltruj ruch do adresu atakującego i porównaj porty docelowe.'],
        ['ile', 'Ile razy serwer pobrał ścieżkę /zadanie?', '6', 'Bez opcji -A każde żądanie to jedna linia z opisem „HTTP: GET”. Z opcją -A widać je dwa razy: w opisie i w treści.'],
        ['minuty', 'Co ile minut się powtarzały?', '5', 'Porównaj czasy kolejnych żądań.'],
        ['dane', 'Jedna odpowiedź zawierała polecenie spakowania pliku. Jakiego? (sama nazwa pliku)', ['klienci.csv', '/srv/kopie/klienci.csv'], 'Przejrzyj treść odpowiedzi z portu 8080. Większość to tylko czekanie.'],
      ]],
    ])),
    soc(room('dns-ruch', 'Podejrzany ruch DNS', 2, 30, [
      ['DNS jako kanał', `<p>Zapory rzadko blokują DNS, bo bez niego nic nie działa. Atakujący to wykorzystuje: wkłada dane do <b>nazw</b>, o które pyta. Serwer DNS atakującego zapisuje każde pytanie, więc odpowiedź nie ma znaczenia, a dane i tak wychodzą. Normalne nazwy są krótkie i czytelne. Wynoszone dane wyglądają jak długi ciąg przypadkowych znaków.</p><p>Pracuj na tym samym nagraniu: <code>dowody/ruch-web01.pcap</code>, port 53.</p>`, [
        ['zapytania', 'Ile w sumie jest zapytań DNS o adres (A?)?', '18', 'Zawęź do portu 53 i policz linie z pytaniem o rekord A.'],
        ['domena', 'Do jakiej domeny szły zapytania z długimi, dziwnymi nazwami?', 'kowalski-wsparcie.example', 'Porównaj nazwy z zapytań. Domena to końcówka po pierwszej kropce.'],
        ['ile', 'Ile było takich zapytań?', '6', 'Policz pytania kończące się tą domeną.'],
        ['odpowiedz', 'Co serwer DNS odpowiadał na te zapytania?', ['NXDomain', 'NXDOMAIN'], 'Popatrz na linie odpowiedzi tuż po tych pytaniach.'],
      ]],
      ['Odczytaj wyniesione dane', `<p>Długie nazwy składają się tylko z cyfr i liter a-f. To zapis <b>szesnastkowy</b>: każde dwa znaki to jeden bajt. Sklej fragmenty w kolejności zapytań i zamień z powrotem na tekst.</p><pre>grep -o '&lt;wyrażenie&gt;'
tr -d '\\n'
xxd -r -p</pre>`, [
        ['kodowanie', 'W jakim zapisie były dane? (słowo po polsku albo angielsku)', ['szesnastkowy', 'szesnastkowo', 'szesnastkowe', 'hex', 'hexadecimal', 'heksadecymalny', 'base16'], 'Jakie znaki występują w nazwach?'],
        ['flaga', 'Odczytaj wyniesione dane. Jaka flaga w nich jest?', 'PA{dns_wynosi_dane}', 'Wytnij pierwszą część każdej nazwy, sklej bez znaków nowej linii i odkoduj.'],
        ['rekordy', 'Ile rekordów miał wykradziony plik według tej wiadomości?', '1842', 'To w tym samym odkodowanym tekście.'],
      ]],
    ])),
    soc(room('incydent', 'Reagowanie na incydent', 3, 40, [
      ['Fazy reagowania', `<p>Reagowanie na incydent ma ustalony porządek, żeby w pośpiechu niczego nie pominąć. Najczęściej używa się faz z wytycznych NIST:</p><ol><li><b>Przygotowanie</b>: plany, kopie zapasowe, nagrywanie logów, zanim cokolwiek się stanie.</li><li><b>Wykrycie i analiza</b>: co się stało, kiedy i jak daleko sięga.</li><li><b>Powstrzymanie</b>: zatrzymanie szkód, np. odcięcie maszyny od sieci.</li><li><b>Usunięcie</b>: wyrzucenie atakującego: jego kont, plików, kluczy i zadań.</li><li><b>Odzyskiwanie</b>: powrót do pracy, np. z czystej kopii, pod obserwacją.</li><li><b>Wnioski</b>: co poprawić, żeby to się nie powtórzyło.</li></ol>`, [
        ['odciecie', 'W której fazie odcinasz przejęty serwer od sieci?', ['powstrzymanie', 'containment'], 'Chodzi o zatrzymanie szkód, zanim zaczniesz sprzątać.'],
        ['usuniecie', 'Kasujesz konto serwis2 i zadanie cron atakującego. Która to faza?', ['usunięcie', 'usuniecie', 'eradication'], 'Wyrzucasz atakującego z systemu.'],
        ['kopia', 'Stawiasz serwer z czystej kopii zapasowej. Która to faza?', ['odzyskiwanie', 'recovery'], 'Powrót do normalnej pracy.'],
        ['wnioski', 'Firma postanawia wymusić silne hasła i logowanie kluczem. Która to faza?', ['wnioski', 'lessons learned'], 'Ostatnia faza, po wszystkim.'],
      ]],
      ['Lista wskaźników (IOC)', `<p><b>IOC</b> (Indicator of Compromise, wskaźnik włamania) to konkretny ślad atakującego: adres, domena, plik, konto, klucz. Lista IOC trafia do zapory, systemu wykrywania i innych zespołów, które szukają tych samych śladów u siebie.</p><p>Zbierz wskaźniki tego włamania z poprzednich pokoi: logów (sprawy/auth.log), kopii serwera i nagrania ruchu. Zapisz je w pliku, po jednym w linii, i oceń narzędziem <code>ioc</code> na serwerze SOC. Uważaj na niewinne wpisy: zablokowanie adresu pracownika albo serwera firmy szkodzi bardziej niż pomaga.</p><pre>nano &lt;plik&gt;
ioc &lt;plik&gt;</pre>`, [
        ['flaga', 'Podaj flagę za kompletną listę bez fałszywych alarmów.', 'PA{lista_ioc_kompletna}', 'Narzędzie mówi, jakiego rodzaju wskaźnika brakuje: adres, domena, konto, skrypt, zadanie cron, klucz.'],
      ]],
      ['Zamknij wszystkie drzwi', `<p>Częsty błąd: zmienić hasło przejętego konta i uznać sprawę za zamkniętą. Atakujący zostawił sobie kilka dróg powrotu. Trzeba zamknąć każdą.</p>`, [
        ['klucz', 'Po zmianie hasła konta backup atakujący nadal może się zalogować. Jaki plik to umożliwia? (nazwa pliku)', ['authorized_keys', '.ssh/authorized_keys', '/home/backup/.ssh/authorized_keys'], 'Logowanie SSH bez hasła.'],
        ['konto', 'Które konto trzeba usunąć?', 'serwis2', 'Konto założone przez atakującego.'],
        ['zapora', 'Jaki adres IP trzeba zablokować na zaporze?', '203.0.113.45', 'Adres, z którego przyszło włamanie i z którym rozmawiał beacon.'],
        ['wyciek', 'Jaki plik z danymi wyciekł? Tę informację trzeba przekazać dalej, np. właścicielom danych.', ['klienci.csv', '/srv/kopie/klienci.csv'], 'Odkodowana wiadomość z pokoju o ruchu DNS.'],
      ]],
    ])),
    soc(room('raport-incydent', 'Raport z incydentu', 3, 45, [
      ['Po co raport', `<p>Incydent kończy się <b>raportem</b>. Czytają go różne osoby: zarząd chce wiedzieć, co się stało i ile to kosztuje, technicy chcą szczegółów, a prawnicy muszą wiedzieć, czyje dane wyciekły. Dlatego raport ma stałe części:</p><ul><li><b>Podsumowanie</b>: kilka zdań dla zarządu, bez żargonu.</li><li><b>Oś czasu</b>: zdarzenia po kolei, z datami.</li><li><b>Wskaźniki (IOC)</b>: ślady atakującego.</li><li><b>Wpływ</b>: co przejęto i co wyciekło.</li><li><b>Działania</b>: co zrobiono w czasie incydentu.</li><li><b>Rekomendacje</b>: co poprawić.</li></ul><p>Raport opiera się tylko na faktach z dowodów. Przypuszczenia oznacza się jako przypuszczenia.</p>`, [
        ['odbiorca', 'Dla kogo jest przede wszystkim podsumowanie na początku raportu? (jedno słowo)', ['zarząd', 'zarzad', 'zarządu', 'kierownictwo', 'management'], 'Kto nie ma czasu czytać szczegółów technicznych, a podejmuje decyzje?'],
        ['data', 'Którego dnia doszło do włamania? (RRRR-MM-DD)', '2026-12-03', 'Data udanego logowania atakującego w sprawy/auth.log.'],
      ]],
      ['Napisz raport', `<p>Opisz sprawę web01 na podstawie wszystkiego, co znalazłeś w pokojach ścieżki SOC: logów, kopii serwera, nagrania ruchu i listy IOC. Szablon leży na serwerze SOC w <code>raport/szablon.md</code>. Skopiuj go pod własną nazwą, uzupełnij każdą sekcję i sprawdź narzędziem <code>raport</code>. Narzędzie powie, której sekcji lub którego faktu brakuje, ale nie podpowie treści.</p><pre>cp &lt;szablon&gt; &lt;twój plik&gt;
nano &lt;twój plik&gt;
raport &lt;twój plik&gt;</pre>`, [
        ['flaga', 'Podaj flagę za kompletny raport.', 'PA{raport_domyka_sprawe}', 'Opisz: kiedy, skąd, na jakie konto i jak wszedł atakujący, co zostawił, co wyniósł i którędy. Fakty znajdziesz w poprzednich pokojach.'],
      ]],
      ['Rekomendacje', `<p>Dobra rekomendacja usuwa przyczynę, a nie tylko skutek. Usunięcie konta serwis2 sprząta po tym ataku, ale nie powstrzyma następnego.</p>`, [
        ['przyczyna', 'Jaka była główna przyczyna włamania? (dwa słowa)', ['słabe hasło', 'slabe haslo', 'słabe hasła', 'weak password'], 'Atakujący zgadł hasło konta backup. O tym koncie pisał też Jan w swoich notatkach.'],
        ['ssh', 'Jak powinno odbywać się logowanie SSH, żeby zgadywanie haseł przestało działać? Logowanie tylko… (jedno słowo)', ['kluczem', 'kluczami', 'klucz', 'klucze'], 'Zamiast hasła w sshd można wymagać czegoś, czego nie da się zgadnąć.'],
        ['monitoring', 'Która technika z pokoju o regułach wykryłaby ten atak na czas? (dwa słowa)', ['reguła wykrywania', 'reguly wykrywania', 'reguła wykrywania zgadywania haseł', 'reguły wykrywania', 'regula wykrywania'], 'Narzędzie z pokoju o regułach zgłasza alarm przy wielu nieudanych logowaniach z jednego adresu.'],
      ]],
    ])),
  ],
},
{
  id: 'analiza', tier: 'adv', title: 'Forensics', icon: '🔍', desc: 'Analiza śladów po włamaniu na kopii serwera i plikach z ukrytymi danymi.',
  rooms: [
    soc(room('os-czasu', 'Kopia dysku i oś czasu', 3, 40, [
      ['Kopia do analizy', `<p>Po włamaniu nie analizuje się oryginalnego serwera. Robi się <b>kopię</b> i pracuje na niej, żeby niczego nie zmienić w dowodach. Na serwerze SOC czeka kopia plików serwera web01, tego samego, którego log czytałeś w pokoju o logach Linuksa: <code>dowody/kopia-web01.tar.gz</code>. Zaloguj się z maszyny atakującej: <code>ssh analityk@{SOC}</code>, hasło <code>analityk</code>.</p><p>Archiwum tar zapamiętuje czas ostatniej zmiany każdego pliku. Rozpakuj je we własnym katalogu.</p><pre>mkdir &lt;katalog&gt;
tar xzf &lt;archiwum&gt; -C &lt;katalog&gt;
find &lt;katalog&gt; -type f</pre>`, [
        ['host', 'Jak nazywa się maszyna, z której pochodzi kopia? (plik etc/hostname)', 'web01', 'Przeczytaj ten plik w rozpakowanej kopii.'],
        ['pliki', 'Ile zwykłych plików (bez katalogów) jest w kopii?', '20', 'Wyszukaj tylko pliki i policz linie wyniku.'],
      ]],
      ['Oś czasu', `<p><b>Oś czasu</b> to lista zdarzeń posortowana według czasu. Najprostsza oś czasu w forensics to pliki posortowane po dacie ostatniej zmiany. Atakujący zmienia pliki po kolei, więc na osi widać jego kroki.</p><pre>find &lt;katalog&gt; -type f -printf '%T+ %p\\n' | sort
find &lt;katalog&gt; -newermt &lt;data&gt;</pre><p>Włamanie nastąpiło 3 grudnia 2026 w nocy.</p>`, [
        ['ile', 'Ile plików zmieniono 3 grudnia 2026?', '8', 'Pokaż tylko pliki nowsze niż początek tego dnia.'],
        ['pierwszy', 'Który plik zmieniono jako pierwszy po włamaniu? Podaj ścieżkę.', ['/home/backup/.ssh/authorized_keys', 'home/backup/.ssh/authorized_keys', 'web01/home/backup/.ssh/authorized_keys', 'authorized_keys', '.ssh/authorized_keys'], 'Pierwsza linia osi czasu z tego dnia.'],
        ['ostatni', 'Który plik zmieniono jako ostatni?', ['/home/backup/.bash_history', 'home/backup/.bash_history', 'web01/home/backup/.bash_history', '.bash_history'], 'Ostatnia linia osi czasu.'],
        ['razem', 'Cztery pliki zmieniły się w tej samej sekundzie. Ile sekund później niż pierwszy plik z 3 grudnia?', '96', 'Odejmij czasy dwóch linii osi czasu. Godziny mogą się różnić od logu, bo maszyna pokazuje czas w swojej strefie, ale różnica zostaje ta sama.'],
      ]],
      ['Kto to zrobił', `<p>Oś czasu mówi <i>co</i> i <i>kiedy</i>. Odpowiedzi na pytanie <i>jak</i> szukaj w historii poleceń, którą bash zapisuje przy wylogowaniu w ukrytym pliku w katalogu domowym.</p>`, [
        ['polecenie', 'Które polecenie z historii zmieniło naraz te cztery pliki? (sama nazwa programu)', ['useradd', 'sudo useradd -m serwis2', 'useradd -m serwis2'], 'Te pliki opisują konta i grupy w systemie.'],
        ['konto', 'Z którego konta wpisywano te polecenia?', 'backup', 'Popatrz, w którym katalogu domowym leży plik z historią.'],
      ]],
    ])),
    soc(room('slady', 'Ślady w systemie plików', 3, 35, [
      ['Ukryte miejsca', `<p>Atakujący zostawia na serwerze swoje pliki: narzędzia, skrypty, klucze. Lubi katalogi, do których każdy może pisać (<code>/tmp</code>, <code>/var/tmp</code>), i nazwy zaczynające się od kropki, bo zwykłe <code>ls</code> ich nie pokazuje. Pracuj na rozpakowanej kopii z pokoju o osi czasu.</p><pre>ls -la &lt;katalog&gt;
find &lt;katalog&gt; -name '.*'</pre>`, [
        ['katalog', 'Jaki ukryty katalog założył atakujący? Podaj pełną ścieżkę na serwerze.', ['/var/tmp/.cache', '/var/tmp/.cache/', 'var/tmp/.cache'], 'Szukaj nazw zaczynających się od kropki w katalogach tymczasowych.'],
        ['skrypt', 'Jak nazywa się skrypt w tym katalogu?', 'aktualizuj.sh', 'Wylistuj zawartość tego katalogu.'],
        ['adres', 'Z jakim adresem IP łączy się skrypt?', ['203.0.113.45', '203.0.113.45:8080'], 'Przeczytaj skrypt.'],
      ]],
      ['Jak przetrwać restart', `<p>Atakujący chce wrócić, nawet gdy ktoś zmieni hasło albo zrestartuje serwer. Takie mechanizmy to <b>persystencja</b>. Dwa najprostsze: zadanie w <b>cron</b> (uruchamiane co jakiś czas) i własny klucz SSH w pliku <code>authorized_keys</code> (logowanie bez hasła).</p>`, [
        ['cron', 'Jak nazywa się plik z zadaniem cron dodany przez atakującego?', ['aktualizacja', '/etc/cron.d/aktualizacja'], 'Porównaj pliki w katalogu cron.d i ich daty.'],
        ['minuty', 'Co ile minut cron uruchamia skrypt?', '5', 'Pierwsze pole wpisu cron to minuty. Ukośnik znaczy „co ile”.'],
        ['klucz', 'Jaki komentarz ma dopisany klucz SSH? (ostatnie pole linii)', 'kali@atak', 'Przeczytaj plik z kluczami konta, na które się włamano.'],
      ]],
      ['Historia poleceń', `<p>Historia poleceń to prawie zeznanie. Pokazuje kolejne kroki atakującego, także te, po których nie został żaden plik.</p>`, [
        ['pobrany', 'Jaki plik atakujący pobrał i potem usunął?', 'narzedzia.tar.gz', 'Szukaj polecenia pobierającego z sieci i polecenia usuwającego.'],
        ['grupa', 'Do jakiej grupy dodał nowe konto serwis2?', 'sudo', 'Szukaj polecenia zmieniającego konto użytkownika. Potwierdzisz to w pliku z grupami.'],
        ['uid', 'Jaki numer UID dostało konto serwis2?', '1002', 'Plik z kontami: trzecie pole linii.'],
      ]],
    ])),
    soc(room('stego', 'Ukryte dane w plikach', 3, 30, [
      ['Plik nie jest tym, czym się wydaje', `<p>Rozszerzenie nazwy pliku to tylko umowa i łatwo je zmienić. Prawdziwy typ zdradzają pierwsze bajty pliku, tzw. <b>sygnatura</b> (magic bytes): PDF zaczyna się od <code>%PDF</code>, ZIP od <code>PK</code>, a PNG od bajtu 89 i liter PNG. Na serwerze SOC czeka plik <code>dowody/faktura.pdf</code> znaleziony u atakującego.</p><pre>file &lt;plik&gt;
xxd &lt;plik&gt; | head</pre>`, [
        ['typ', 'Jakiego typu jest naprawdę plik faktura.pdf? (nazwa formatu)', ['PNG', 'PNG image', 'PNG image data'], 'Zapytaj system o typ pliku zamiast wierzyć nazwie.'],
        ['bajty', 'Podaj pierwsze 4 bajty pliku szesnastkowo (bez spacji).', ['89504e47', '89504E47', '8950 4e47', '89 50 4e 47'], 'Zrzut szesnastkowy pierwszej linii pliku.'],
      ]],
      ['Tekst w środku', `<p>Nawet plik binarny może zawierać zwykły tekst, na przykład komentarz zapisany w obrazku. Program <b>strings</b> wypisuje z pliku wszystkie ciągi czytelnych znaków.</p>`, [
        ['komentarz', 'W obrazku zapisano komentarz z flagą. Podaj ją.', 'PA{strings_widzi_tekst}', 'Wypisz czytelne ciągi z pliku i poszukaj flagi.'],
      ]],
      ['Coś po końcu pliku', `<p>Plik PNG kończy się blokiem <b>IEND</b>. Przeglądarka obrazków ignoruje wszystko, co jest dalej, więc można tam dokleić inne dane, na przykład archiwum ZIP. Obrazek dalej się otwiera, a w środku jest schowek. Program do archiwów ZIP szuka ich spisu treści od końca pliku, więc często poradzi sobie z takim „obrazkiem”.</p><pre>unzip -l &lt;plik&gt;
unzip -p &lt;plik&gt; &lt;nazwa w archiwum&gt;</pre>`, [
        ['nazwa', 'Jak nazywa się plik schowany w doklejonym archiwum?', 'tajne.txt', 'Wypisz zawartość archiwum. Ostrzeżenie o dodatkowych bajtach na początku jest tu spodziewane.'],
        ['flaga', 'Na końcu tego pliku jest flaga. Podaj ją.', 'PA{dane_po_koncu_pliku}', 'Wypisz zawartość schowanego pliku na ekran.'],
      ]],
    ])),
  ],
},
];

module.exports = { PATHS };
