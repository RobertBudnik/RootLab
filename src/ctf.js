// Dane CTF (wygenerowane). Flagi sprawdzane przez SHA-256.
window.CTF=[
 {
  "id": "welcome",
  "cat": "Start",
  "title": "Pierwsza flaga",
  "pts": 10,
  "hint": "Wypisz plik welcome.txt komenda cat.",
  "flagHash": "21b3dd47293dac3e3d780295278ea2f11e594dabbc9a5ae5694b51da6d148c05",
  "fs": {
   "welcome.txt": "Witaj w trybie CTF!\nFlagi maja format FLAG{...}\nTa jest za darmo: FLAG{witaj_w_ctf}"
  },
  "desc": ""
 },
 {
  "id": "hidden",
  "cat": "Linux",
  "title": "Ukryty plik",
  "pts": 15,
  "hint": "Pliki zaczynające się od kropki są ukryte: ls -a",
  "flagHash": "f7035a7ed14e48d53b688752689fee7c3c1839d6698247f98e9ec5190f6901cd",
  "fs": {
   "README": "Nic tu nie ma... czy na pewno? Spróbuj ls -a",
   ".sekret": "FLAG{ukryte_pliki_istnieja}",
   "notatki.txt": "zwykle notatki"
  },
  "desc": ""
 },
 {
  "id": "find",
  "cat": "Linux",
  "title": "Zagubiony klucz",
  "pts": 25,
  "hint": "find . -name \"*.key\"",
  "flagHash": "7a41837894eb23f7f24ec4618b9207290a8b3fc32aa82dda43b76dc8890f3f73",
  "fs": {
   "home/ala/a.txt": "nic",
   "home/ala/docs/b.txt": "nic",
   "home/ala/.cache/klucz/prywatny.key": "FLAG{find_znajdzie_wszystko}",
   "home/tom/c.txt": "nic"
  },
  "desc": ""
 },
 {
  "id": "caesar",
  "cat": "Crypto",
  "title": "Cezar",
  "pts": 20,
  "hint": "Przesuń litery o 3 do tyłu. Pomoc: hint.txt",
  "flagHash": "ec32f427237fbe83ec6ae59dd8300e3056e4efab21a01bbe54d2de1950095bf8",
  "fs": {
   "message.txt": "IODJ{fhcdu_wr_cdedznd}\n(przesuniecie o 3, tylko litery)",
   "hint.txt": "Odszyfruj: tr 'D-ZA-Cd-za-c' 'A-Za-z'"
  },
  "desc": ""
 },
 {
  "id": "b64",
  "cat": "Crypto",
  "title": "Base64",
  "pts": 15,
  "hint": "base64 -d token.txt",
  "flagHash": "4edabf9a21d7da898fc37bee7c0691b081e802429d2e71ea1b6ed38f91796323",
  "fs": {
   "token.txt": "RkxBR3tiYXNlNjRfdG9fbmllX3N6eWZyfQ=="
  },
  "desc": ""
 },
 {
  "id": "hex",
  "cat": "Crypto",
  "title": "Hex",
  "pts": 20,
  "hint": "xxd -r -p dump.txt",
  "flagHash": "7050f097d852671851af87b2c94d931af5733f5392ecb6370146ab6c42d690c3",
  "fs": {
   "dump.txt": "464c41477b6865785f746f5f74796c6b6f5f7a617069737d"
  },
  "desc": ""
 },
 {
  "id": "hash",
  "cat": "Crypto",
  "title": "Słaby hash",
  "pts": 35,
  "hint": "MD5 hasła ze słownika porównaj z hash.txt: echo -n slowo | md5sum",
  "flagHash": "d221713bc2543f92bb86a7b432869a06596d481cbe1ffec205345fa23ac0885a",
  "fs": {
   "hash.txt": "482c811da5d5b4bc6d497ffa98491e38",
   "wordlist.txt": "admin\nqwerty\nletmein\npassword123\ndragon",
   "README": "Znajdz haslo pasujace do hash.txt. Uzyj: echo -n SLOWO | md5sum. Flaga: FLAG{haslo}"
  },
  "desc": ""
 },
 {
  "id": "src",
  "cat": "Web",
  "title": "Źródło strony",
  "pts": 15,
  "hint": "Przeczytaj kod HTML i komentarze.",
  "flagHash": "66d63bdab6c5e27e8b684f571a1230633311aebbee88edd2db75f82651e2b8cb",
  "fs": {
   "page.html": "<html><head><title>Sklep</title></head>\n<body><h1>Witamy</h1>\n<!-- TODO usunac przed produkcja: FLAG{komentarze_w_html_widac} -->\n<p>Zapraszamy!</p></body></html>"
  },
  "desc": ""
 },
 {
  "id": "robots",
  "cat": "Web",
  "title": "robots.txt",
  "pts": 25,
  "hint": "robots.txt wskazuje ukryty katalog.",
  "flagHash": "456bd0d0e84a1db96f107a5924ec353fc2b02b7c382b543df45deab29f68d18e",
  "fs": {
   "robots.txt": "User-agent: *\nDisallow: /admin-8f3a/",
   "admin-8f3a/flag.txt": "FLAG{robots_txt_zdradza_sciezki}",
   "index.html": "<h1>Strona glowna</h1>"
  },
  "desc": ""
 },
 {
  "id": "cookie",
  "cat": "Web",
  "title": "Ciasteczko",
  "pts": 25,
  "hint": "Cookie jest zakodowane base64 (po znaku =).",
  "flagHash": "e04f972d1880a34ffdd18d22b6c9cafc90f9110a875d2be634c36292f4302557",
  "fs": {
   "cookie.txt": "session=eyJ1c2VyIjoiZ3Vlc3QiLCJub3RlIjoiRkxBR3tjaWFzdGVjemthX3RvX25pZV9zZWpmfSJ9"
  },
  "desc": ""
 },
 {
  "id": "log",
  "cat": "Forensics",
  "title": "Atak na logowanie",
  "pts": 35,
  "hint": "Szukaj udanego logowania: grep \" 200\" access.log | grep admin",
  "flagHash": "c2aec79bd2f1dae8315e216b6c348be28d782277d72113fc07fb1acb502255d8",
  "fs": {
   "access.log": "2026-12-12 00:10:00 10.0.0.4 GET /index.html 200\n2026-12-12 01:11:01 10.0.0.9 GET /index.html 200\n2026-12-12 02:12:02 192.168.1.15 GET /index.html 200\n2026-12-12 03:13:03 172.16.3.8 GET /index.html 200\n2026-12-12 04:14:04 10.0.0.4 GET /index.html 200\n2026-12-12 05:15:05 10.0.0.9 GET /index.html 200\n2026-12-12 06:16:06 192.168.1.15 GET /index.html 200\n2026-12-12 07:17:00 172.16.3.8 GET /index.html 200\n2026-12-12 08:18:01 10.0.0.4 GET /index.html 200\n2026-12-12 09:19:02 10.0.0.9 GET /index.html 200\n2026-12-12 00:20:03 192.168.1.15 GET /index.html 200\n2026-12-12 03:14:07 203.0.113.9 POST /login user=admin pass=wrong 401\n2026-12-12 03:14:09 203.0.113.9 POST /login user=admin pass=wrong2 401\n2026-12-12 03:14:12 203.0.113.9 POST /login user=admin pass=FLAG{logi_mowia_prawde} 200\n2026-12-12 01:21:04 172.16.3.8 GET /index.html 200\n2026-12-12 02:22:05 10.0.0.4 GET /index.html 200\n2026-12-12 03:23:06 10.0.0.9 GET /index.html 200\n2026-12-12 04:24:00 192.168.1.15 GET /index.html 200\n2026-12-12 05:25:01 172.16.3.8 GET /index.html 200\n2026-12-12 06:26:02 10.0.0.4 GET /index.html 200\n2026-12-12 07:27:03 10.0.0.9 GET /index.html 200\n2026-12-12 08:28:04 192.168.1.15 GET /index.html 200\n2026-12-12 09:29:05 172.16.3.8 GET /index.html 200\n2026-12-12 00:30:06 10.0.0.4 GET /index.html 200\n2026-12-12 01:31:00 10.0.0.9 GET /index.html 200\n2026-12-12 02:32:01 192.168.1.15 GET /index.html 200\n2026-12-12 03:33:02 172.16.3.8 GET /index.html 200\n2026-12-12 04:34:03 10.0.0.4 GET /index.html 200\n2026-12-12 05:35:04 10.0.0.9 GET /index.html 200"
  },
  "desc": ""
 },
 {
  "id": "net",
  "cat": "Network",
  "title": "Hasło w sieci",
  "pts": 30,
  "hint": "grep password capture.txt",
  "flagHash": "7c0113a24fbb6fdcad3ef196b990aca7b596f3692fb9bf8c1f5cf3ea2dc67927",
  "fs": {
   "capture.txt": "1 192.168.1.23 -> 10.0.0.5 TCP SYN\n2 10.0.0.5 -> 192.168.1.23 TCP SYN,ACK\n3 192.168.1.23 -> 10.0.0.5 TCP ACK\n4 192.168.1.23 -> 10.0.0.5 HTTP GET /login\n5 192.168.1.23 -> 10.0.0.5 HTTP POST /login  body: user=ala&password=FLAG{http_bez_tls_to_blad}\n6 10.0.0.5 -> 192.168.1.23 HTTP 302 Found"
  },
  "desc": ""
 },
 {
  "id": "rev",
  "cat": "Reverse",
  "title": "Sekret w binarce",
  "pts": 30,
  "hint": "strings crackme.bin | grep FLAG",
  "flagHash": "9b60f5c966916af65e610214074cab97b3b82e9b860094d7244464aed82d82a8",
  "fs": {
   "crackme.bin": "ELF...garbage@@##..PIN?..\u0000\u0000Podaj kod:\u0000..FLAG{strings_zdradza_sekrety}\u0000..koniec"
  },
  "desc": ""
 },
 {
  "id": "mail",
  "cat": "Forensics",
  "title": "Nagłówek maila",
  "pts": 40,
  "hint": "Temat jest w base64 (=?UTF-8?B?...?=). Zdekoduj część między B? i ?=",
  "flagHash": "d0046b5694d9cd403b87efce93f94aacd7efa1b23ae2900d2e4d0c86fcbbae86",
  "fs": {
   "mail.eml": "From: sekretariat@firma.pl\nSubject: =?UTF-8?B?RkxBR3tuYWdsb3draV9tYWlsYV9uaWVfa2xhbWlhfQ==?=\nTo: ty@firma.pl\n\nPrzeslij dane."
  },
  "desc": ""
 }
];
window.MD5MAP={"admin":"21232f297a57a5a743894a0e4a801fc3","qwerty":"d8578edf8458ce06fbc5bb76a58c5ca4","letmein":"0d107d09f5bbe40cade3de5c71e9e9b7","password123":"482c811da5d5b4bc6d497ffa98491e38","dragon":"8621ffdbc5698829397d97767ac13db3"};
