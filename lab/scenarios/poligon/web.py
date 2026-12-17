#!/usr/bin/env python3
# "Firma Kowalski" - CELOWO PODATNA aplikacja laboratoryjna Pentest Academy. Tylko w izolowanej VM.
import sqlite3
from html import escape
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

BASE = '/opt/pa-web/pliki/'

db = sqlite3.connect(':memory:', check_same_thread=False)
# sqlmap potrafi zażądać setek MB (RANDOMBLOB) - bez limitu zabija to całą maszynę
db.setlimit(sqlite3.SQLITE_LIMIT_LENGTH, 1_000_000)
db.executescript('''
CREATE TABLE uzytkownicy(login TEXT, haslo TEXT);
INSERT INTO uzytkownicy VALUES('admin','Zq9!nie-zgadniesz-77'),('jan','Lato2026');
CREATE TABLE produkty(id INTEGER, nazwa TEXT, cena INTEGER);
INSERT INTO produkty VALUES(1,'Router',199),(2,'Przełącznik',349),(3,'Kabel',15);
CREATE TABLE sekrety(id INTEGER, flaga TEXT);
INSERT INTO sekrety VALUES(1,'PA{sqlmap_wyciaga_tabele}');
''')

PROFILE = {0: ('administrator', 'PA{idor_cudzy_profil}'), 1: ('jan', 'Lubię rowery.'), 2: ('anna', 'Księgowość, pokój 12.')}


# Wygląd w osobnym pliku, żeby wynik curl został krótki. Bez zewnętrznych fontów i obrazków (offline).
STYL = '''
body{margin:0;background:#f5f6f8;color:#1c2733;font:16px/1.55 system-ui,sans-serif}
header{background:#14284b;display:flex;flex-wrap:wrap;gap:16px;align-items:center;padding:14px 6vw}
header b{color:#fff;font-size:21px;margin-right:auto}header b span{color:#f28c28}
nav{display:flex;flex-wrap:wrap;gap:18px}nav a{color:#dbe4f3;text-decoration:none}nav a:hover{color:#f28c28}
main{max-width:860px;margin:0 auto;padding:32px 20px;min-height:60vh}
h1,h2{color:#14284b;line-height:1.2}a{color:#1d4f9c}
.hero{background:#14284b;color:#fff;border-radius:14px;padding:36px;border-bottom:6px solid #f28c28}.hero h1{color:#fff;margin:0 0 8px}
.cards{display:flex;flex-wrap:wrap;gap:16px;margin-top:24px}.cards .card{flex:1;min-width:180px}
.card{background:#fff;border:1px solid #dde2ea;border-radius:12px;padding:20px;margin-bottom:14px}
.narrow{max-width:380px;margin-left:auto;margin-right:auto}
.icon{font-size:30px}.price{color:#b35c00;font-weight:700}
.avatar{width:64px;height:64px;border-radius:50%;background:#f28c28;color:#14284b;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:700}
.error{border:1px solid #c0392b;background:#fdecea;color:#8e2318;border-radius:10px;padding:2px 16px}
input{display:block;width:100%;box-sizing:border-box;margin:4px 0 14px;padding:10px;border:1px solid #c5ccd8;border-radius:8px;font:inherit}
button{background:#f28c28;color:#14284b;border:0;border-radius:8px;padding:11px 24px;font:inherit;font-weight:700;cursor:pointer}
.paper{background:#fff;box-shadow:0 2px 14px #0002;padding:40px;white-space:pre-wrap}
footer{text-align:center;color:#66707d;font-size:13px;padding:24px}
'''

NAGLOWEK = ('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
            '<title>Firma Kowalski</title><link rel="stylesheet" href="/styl.css">'
            '<header><b>&#9670; <span>Kowalski</span></b><nav><a href="/">Start</a> <a href="/produkt?id=1">Produkty</a> '
            '<a href="/pliki?nazwa=regulamin.txt">Regulamin</a> <a href="/profil?id=1">Mój profil</a> '
            '<a href="/panel">Panel</a> <a href="/login">Logowanie</a></nav></header><main>')
STOPKA = '</main><footer>Firma Kowalski · ul. Przykładowa 12, Poznań · tel. 61 000 00 00</footer>'


def karta(body, klasa=''):
    return f'<div class="card {klasa}">{body}</div>'


def blad(tekst):
    return f'<div class="error"><p>{tekst}</p></div>'


class Handler(BaseHTTPRequestHandler):
    server_version = 'KowalskiWeb/1.3'
    sys_version = ''

    def reply(self, body, code=200, headers=(), raw=False, typ='text/plain'):
        data = body.encode() if raw else (NAGLOWEK + body + STOPKA).encode()
        self.send_response(code)
        self.send_header('Content-Type', f'{typ}; charset=utf-8' if raw else 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        for k, v in headers:
            self.send_header(k, v)
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(data)

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        url = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        p = url.path.rstrip('/') or '/'
        if p == '/styl.css':
            return self.reply(STYL, raw=True, typ='text/css')
        if p == '/':
            return self.reply('''<!-- TODO: usunąć przed wdrożeniem: PA{czytaj_zrodlo_strony} -->
<div class="hero"><h1>Sieci dla Twojej firmy</h1><p>Firma Kowalski: sprzęt, montaż i opieka nad siecią.</p></div>
<div class="cards">
<div class="card"><div class="icon">&#128225;</div><h2>Router</h2><p class="price">199 zł</p><a href="/produkt?id=1">Zobacz</a></div>
<div class="card"><div class="icon">&#128256;</div><h2>Przełącznik</h2><p class="price">349 zł</p><a href="/produkt?id=2">Zobacz</a></div>
<div class="card"><div class="icon">&#128268;</div><h2>Kabel</h2><p class="price">15 zł</p><a href="/produkt?id=3">Zobacz</a></div>
</div>''',
                              headers=[('X-Ukryta-Flaga', 'PA{naglowki_tez_mowia}')])
        if p == '/robots.txt':
            return self.reply('User-agent: *\nDisallow: /tajne-archiwum/\n', raw=True)
        if p == '/tajne-archiwum':
            return self.reply('<h1>Archiwum</h1>' + karta('<p>Archiwum. PA{robots_to_nie_zabezpieczenie}</p>'))
        if p == '/backup':
            return self.reply('<h1>Kopie zapasowe</h1><pre>Index of /backup\n\n<a href="/backup/config.bak">config.bak</a></pre>')
        if p == '/backup/config.bak':
            return self.reply('db_user=kowalski\ndb_pass=Zima2025!\n', raw=True)
        if p == '/panel':
            cookie = SimpleCookie(self.headers.get('Cookie', ''))
            if 'rola' in cookie and cookie['rola'].value == 'admin':
                return self.reply('<h1>Panel administratora</h1>' + karta('<p>Witaj, administratorze. PA{ciasteczko_z_rola_admina}</p>'))
            return self.reply(karta('<div class="icon">&#128274;</div><p>Brak dostępu. Twoja rola: gosc.</p>', 'narrow'), headers=[('Set-Cookie', 'rola=gosc; Path=/')])
        if p == '/profil':
            found = PROFILE.get(int(q.get('id', 1)) if q.get('id', '1').isdigit() else -1)
            return self.reply(karta(f'<div class="avatar">{found[0][0].upper()}</div><h2>{found[0]}</h2><p>{found[1]}</p>', 'narrow')
                              if found else blad('Nie ma takiego profilu'), 200 if found else 404)
        if p == '/pliki':
            try:  # celowa dziura: path traversal
                with open(BASE + q.get('nazwa', 'regulamin.txt'), encoding='utf-8', errors='replace') as f:
                    tresc = f.read(20000)
                # Regulamin w przeglądarce wygląda jak dokument. curl i inne pliki dostają surowy tekst.
                if q.get('nazwa', 'regulamin.txt') == 'regulamin.txt' and 'text/html' in self.headers.get('Accept', ''):
                    return self.reply(f'<h1>Regulamin</h1><div class="paper">{escape(tresc)}</div>')
                return self.reply(tresc, raw=True)
            except (OSError, ValueError):
                return self.reply(blad('Nie ma takiego pliku'), 404)
        if p == '/produkt':
            try:  # celowa dziura: SQL injection
                rows = db.execute(f"SELECT nazwa, cena FROM produkty WHERE id = {q.get('id', '1')}").fetchall()
            except sqlite3.Error as e:
                return self.reply(blad(f'Błąd SQL: {e}'), 500)
            return self.reply('<h1>Produkty</h1>' + (''.join(karta(f'<p>{n}: {c} zł</p>') for n, c in rows) or blad('Brak produktu')))
        if p == '/metoda':
            return self.reply(karta('<p>Ta strona przyjmuje tylko metodę POST.</p>'), 405, headers=[('Allow', 'POST')])
        if p == '/stary-adres':
            return self.reply(karta('<p>Przeniesiono.</p>'), 302, headers=[('Location', '/nowy-adres?kod=PA{przekierowanie_widac_w_naglowku}')])
        if p == '/nowy-adres':
            return self.reply(karta('<p>Jesteś pod nowym adresem.</p>'))
        if p == '/jezyk':
            if self.headers.get('Accept-Language', '').lower().startswith('en'):
                return self.reply(karta('<p>Hello! PA{naglowki_wysyla_przegladarka}</p>'))
            return self.reply(karta('<p>Dzień dobry! Ta strona ma też wersję angielską.</p>'))
        if p == '/ciasteczko':
            return self.reply(karta('<p>Zapamiętam Twój motyw.</p>'), headers=[('Set-Cookie', 'motyw=ciemny; Max-Age=3600; Path=/')])
        if p == '/login':
            return self.reply(karta('<h2>Logowanie</h2><form method="post">Login <input name="login"> Hasło <input name="haslo" type="password"><button>Zaloguj</button></form>', 'narrow'))
        self.reply(blad('Nie znaleziono'), 404)

    def do_POST(self):
        form = {k: v[0] for k, v in parse_qs(self.rfile.read(min(int(self.headers.get('Content-Length', 0)), 4096)).decode()).items()}
        if urlparse(self.path).path.rstrip('/') == '/metoda':
            return self.reply(karta('<p>Dziękuję za POST. PA{post_to_nie_get}</p>'))
        if urlparse(self.path).path != '/login':
            return self.reply(blad('Nie znaleziono'), 404)
        try:  # celowa dziura: SQL injection w logowaniu
            row = db.execute(f"SELECT login FROM uzytkownicy WHERE login = '{form.get('login', '')}' AND haslo = '{form.get('haslo', '')}'").fetchone()
        except sqlite3.Error as e:
            return self.reply(blad(f'Błąd SQL: {e}'), 500)
        if row:
            return self.reply(karta('<p>Zalogowano jako ' + row[0] + '. PA{logowanie_bez_hasla}</p>', 'narrow'))
        self.reply(blad('Zły login lub hasło'), 401)


ThreadingHTTPServer(('0.0.0.0', 8000), Handler).serve_forever()
