'use strict';
// Mapa drogi: ścieżki kariery -> moduły -> pokoje. Pokój może być w kilku ścieżkach (postęp liczy się raz).
// Pokój bez treści w content.js to zapowiedź: [id, tytuł PL, tytuł EN] i znacznik "wkrótce".
const soon = (id, pl, en) => ({ id, soon: { pl, en } });

const MAP = [
  {
    id: 'podstawy', tier: 'zero', career: null, requires: null,
    title: { pl: 'Podstawy', en: 'Fundamentals' },
    desc: { pl: 'Linux, sieci, internet i strony. Od tego zaczyna każda ścieżka.', en: 'Linux, networking, the web. Every path starts here.' },
    skills: { pl: ['Praca w terminalu Linuksa', 'Adresy IP, porty i protokoły', 'Jak działa HTTP', 'Kodowanie i hashe'], en: ['Working in the Linux terminal', 'IP addresses, ports and protocols', 'How HTTP works', 'Encoding and hashes'] },
    modules: [
      [{ pl: 'Linux', en: 'Linux' }, ['linux', soon('linux-procesy', 'Linux: procesy i usługi', 'Linux: processes and services'), soon('linux-bash', 'Linux: skrypty bash', 'Linux: bash scripts')]],
      [{ pl: 'Sieci', en: 'Networking' }, ['siec', 'ruch', soon('dns', 'DNS: jak nazwy stają się adresami', 'DNS: how names become addresses'), soon('tcp-udp', 'TCP i UDP w praktyce', 'TCP and UDP in practice')]],
      [{ pl: 'Internet i strony', en: 'The web' }, ['http', soon('przegladarka', 'Przeglądarka, ciasteczka i sesje', 'Browsers, cookies and sessions')]],
      [{ pl: 'Kryptografia od podstaw', en: 'Cryptography basics' }, ['krypto', soon('tls', 'Szyfrowanie i certyfikaty TLS', 'Encryption and TLS certificates')]],
    ],
  },
  {
    id: 'pentester', tier: 'basic', career: 'pentester', requires: 'podstawy',
    title: { pl: 'Junior Pentester', en: 'Junior Pentester' },
    desc: { pl: 'Rozpoznanie, usługi, aplikacje webowe, hasła i eskalacja uprawnień. Na końcu raport z testu.', en: 'Recon, services, web apps, passwords and privilege escalation, ending with a test report.' },
    skills: { pl: ['Skanowanie i rozpoznanie usług', 'Podatności aplikacji webowych', 'Łamanie słabych haseł', 'Eskalacja uprawnień w Linuksie', 'Raport z testu'], en: ['Scanning and service recon', 'Web application vulnerabilities', 'Cracking weak passwords', 'Linux privilege escalation', 'Writing a test report'] },
    modules: [
      [{ pl: 'Rozpoznanie', en: 'Recon' }, ['nmap', 'ftp', 'smb', soon('poczta', 'Usługi pocztowe: SMTP i POP3', 'Mail services: SMTP and POP3')]],
      [{ pl: 'Metasploit', en: 'Metasploit' }, ['msf', soon('msf-sesje', 'Metasploit: sesje i moduły pomocnicze', 'Metasploit: sessions and auxiliary modules')]],
      [{ pl: 'Aplikacje webowe', en: 'Web applications' }, ['http', 'enum', 'sesje', 'pliki', 'sqli', 'dvwa', soon('xss', 'XSS: skrypt w cudzej stronie', 'XSS: a script in someone else’s page'), soon('upload', 'Wysyłanie plików bez kontroli', 'Unchecked file uploads')]],
      [{ pl: 'Hasła', en: 'Passwords' }, ['john', 'hydra', soon('wordlisty', 'Listy słów i reguły', 'Wordlists and rules')]],
      [{ pl: 'Eskalacja uprawnień', en: 'Privilege escalation' }, ['sudo', 'suid', 'cron', soon('path', 'Zmienna PATH i zapisywalne pliki', 'PATH and writable files')]],
      [{ pl: 'Raport', en: 'Report' }, [soon('raport', 'Raport z testu penetracyjnego', 'The penetration test report')]],
    ],
  },
  {
    id: 'soc', tier: 'basic', career: 'soc', requires: 'podstawy',
    title: { pl: 'Obrona / SOC', en: 'Defence / SOC' },
    desc: { pl: 'Druga strona: logi, wykrywanie ataków i reagowanie na incydenty.', en: 'The other side: logs, detecting attacks and responding to incidents.' },
    skills: { pl: ['Czytanie logów systemu i serwera WWW', 'Wykrywanie skanowania i zgadywania haseł', 'Analiza ruchu sieciowego', 'Reagowanie na incydent'], en: ['Reading system and web server logs', 'Detecting scans and password guessing', 'Network traffic analysis', 'Incident response'] },
    modules: [
      [{ pl: 'Logi', en: 'Logs' }, [soon('logi-linux', 'Logi systemowe Linuksa', 'Linux system logs'), soon('logi-www', 'Logi serwera WWW', 'Web server logs'), soon('logi-centralne', 'Centralne zbieranie logów', 'Central log collection')]],
      [{ pl: 'Wykrywanie', en: 'Detection' }, [soon('wykryj-skan', 'Wykrywanie skanowania', 'Detecting scans'), soon('wykryj-hasla', 'Wykrywanie zgadywania haseł', 'Detecting password guessing'), soon('reguly', 'Reguły wykrywania', 'Detection rules')]],
      [{ pl: 'Ruch sieciowy', en: 'Network traffic' }, ['ruch', soon('pcap', 'Analiza nagrań ruchu', 'Analysing traffic captures'), soon('dns-ruch', 'Podejrzany ruch DNS', 'Suspicious DNS traffic')]],
      [{ pl: 'Reagowanie', en: 'Response' }, [soon('incydent', 'Reagowanie na incydent', 'Incident response'), soon('raport-incydent', 'Raport z incydentu', 'The incident report')]],
    ],
  },
  {
    id: 'forensics', tier: 'adv', career: 'forensics', requires: 'podstawy',
    title: { pl: 'Web i forensics', en: 'Web and forensics' },
    desc: { pl: 'Zaawansowane podatności webowe i analiza śladów po włamaniu.', en: 'Advanced web vulnerabilities and analysing traces after a break-in.' },
    skills: { pl: ['Zaawansowane podatności webowe', 'Oś czasu zdarzeń', 'Ślady w systemie plików i pamięci', 'Analiza podejrzanych plików'], en: ['Advanced web vulnerabilities', 'Event timelines', 'Traces on disk and in memory', 'Analysing suspicious files'] },
    modules: [
      [{ pl: 'Web zaawansowany', en: 'Advanced web' }, [soon('ssrf', 'SSRF: serwer pyta za Ciebie', 'SSRF: the server asks for you'), soon('jwt', 'Tokeny JWT', 'JWT tokens'), soon('deserializacja', 'Niebezpieczna deserializacja', 'Insecure deserialisation')]],
      [{ pl: 'Kryptografia', en: 'Cryptography' }, ['krypto', 'john']],
      [{ pl: 'Forensics', en: 'Forensics' }, [soon('os-czasu', 'Kopia dysku i oś czasu', 'Disk image and timeline'), soon('pamiec', 'Analiza pamięci', 'Memory analysis'), soon('slady', 'Ślady w systemie plików', 'File system traces'), soon('skrypt', 'Analiza podejrzanego skryptu', 'Analysing a suspicious script'), soon('stego', 'Ukryte dane w plikach', 'Data hidden in files')]],
    ],
  },
];

// Ile zadań ścieżki wymaganej trzeba zrobić, żeby otworzyć następną.
const UNLOCK_SHARE = 0.8;

module.exports = { MAP, UNLOCK_SHARE };
