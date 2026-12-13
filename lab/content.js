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
      ['Co tu działa?', `<p>Atak zaczyna się od pytania: co tu w ogóle działa? <b>Nmap</b> sprawdza porty i rozpoznaje usługi. Umie też tylko sprawdzić, które hosty w sieci żyją.</p><pre>nmap [opcje] &lt;adres lub sieć&gt;</pre>`, [
        ['sn', 'Która opcja nmap wykrywa żywe hosty bez skanowania portów?', '-sn', 'Pomoc nmapa ma sekcję o wykrywaniu hostów. Szukaj „ping scan”.'],
      ]],
      ['Porty i wersje', `<p>Domyślnie nmap skanuje 1000 najpopularniejszych portów. Opcja <code>-p-</code> obejmuje wszystkie 65535, <code>-p</code> z numerem wybrane, a <code>-sV</code> rozpoznaje wersje usług.</p>`, [
        ['ile', 'Przeskanuj wszystkie porty celu. Ile portów TCP jest otwartych?', '8', 'Domyślny skan sprawdza tylko 1000 portów. Każ nmapowi sprawdzić wszystkie.'],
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
  ],
},
];

module.exports = { PATHS };
