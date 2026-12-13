#!/usr/bin/env python3
# "Firma Kowalski" - CELOWO PODATNA aplikacja laboratoryjna Pentest Academy. Tylko w izolowanej VM.
import sqlite3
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


class Handler(BaseHTTPRequestHandler):
    server_version = 'KowalskiWeb/1.3'
    sys_version = ''

    def reply(self, body, code=200, headers=(), raw=False):
        data = body.encode() if raw else f'<!doctype html><meta charset="utf-8"><title>Firma Kowalski</title>{body}'.encode()
        self.send_response(code)
        self.send_header('Content-Type', 'text/plain; charset=utf-8' if raw else 'text/html; charset=utf-8')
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
        if p == '/':
            return self.reply('''<h1>Firma Kowalski</h1><!-- TODO: usunąć przed wdrożeniem: PA{czytaj_zrodlo_strony} -->
<ul><li><a href="/profil?id=1">Mój profil</a><li><a href="/pliki?nazwa=regulamin.txt">Regulamin</a>
<li><a href="/produkt?id=1">Produkty</a><li><a href="/panel">Panel</a><li><a href="/login">Logowanie</a></ul>''',
                              headers=[('X-Ukryta-Flaga', 'PA{naglowki_tez_mowia}')])
        if p == '/robots.txt':
            return self.reply('User-agent: *\nDisallow: /tajne-archiwum/\n', raw=True)
        if p == '/tajne-archiwum':
            return self.reply('<p>Archiwum. PA{robots_to_nie_zabezpieczenie}</p>')
        if p == '/backup':
            return self.reply('<h1>Kopie zapasowe</h1><a href="/backup/config.bak">config.bak</a>')
        if p == '/backup/config.bak':
            return self.reply('db_user=kowalski\ndb_pass=Zima2025!\n', raw=True)
        if p == '/panel':
            cookie = SimpleCookie(self.headers.get('Cookie', ''))
            if 'rola' in cookie and cookie['rola'].value == 'admin':
                return self.reply('<p>Witaj, administratorze. PA{ciasteczko_z_rola_admina}</p>')
            return self.reply('<p>Brak dostępu. Twoja rola: gosc.</p>', headers=[('Set-Cookie', 'rola=gosc; Path=/')])
        if p == '/profil':
            found = PROFILE.get(int(q.get('id', 1)) if q.get('id', '1').isdigit() else -1)
            return self.reply(f'<h2>{found[0]}</h2><p>{found[1]}</p>' if found else 'Nie ma takiego profilu', 200 if found else 404)
        if p == '/pliki':
            try:  # celowa dziura: path traversal
                with open(BASE + q.get('nazwa', 'regulamin.txt'), encoding='utf-8', errors='replace') as f:
                    return self.reply(f.read(20000), raw=True)
            except (OSError, ValueError):
                return self.reply('Nie ma takiego pliku', 404)
        if p == '/produkt':
            try:  # celowa dziura: SQL injection
                rows = db.execute(f"SELECT nazwa, cena FROM produkty WHERE id = {q.get('id', '1')}").fetchall()
            except sqlite3.Error as e:
                return self.reply(f'Błąd SQL: {e}', 500)
            return self.reply(''.join(f'<p>{n}: {c} zł</p>' for n, c in rows) or 'Brak produktu')
        if p == '/metoda':
            return self.reply('<p>Ta strona przyjmuje tylko metodę POST.</p>', 405, headers=[('Allow', 'POST')])
        if p == '/stary-adres':
            return self.reply('<p>Przeniesiono.</p>', 302, headers=[('Location', '/nowy-adres?kod=PA{przekierowanie_widac_w_naglowku}')])
        if p == '/nowy-adres':
            return self.reply('<p>Jesteś pod nowym adresem.</p>')
        if p == '/jezyk':
            if self.headers.get('Accept-Language', '').lower().startswith('en'):
                return self.reply('<p>Hello! PA{naglowki_wysyla_przegladarka}</p>')
            return self.reply('<p>Dzień dobry! Ta strona ma też wersję angielską.</p>')
        if p == '/ciasteczko':
            return self.reply('<p>Zapamiętam Twój motyw.</p>', headers=[('Set-Cookie', 'motyw=ciemny; Max-Age=3600; Path=/')])
        if p == '/login':
            return self.reply('<form method="post">Login <input name="login"> Hasło <input name="haslo" type="password"><button>Zaloguj</button></form>')
        self.reply('Nie znaleziono', 404)

    def do_POST(self):
        form = {k: v[0] for k, v in parse_qs(self.rfile.read(min(int(self.headers.get('Content-Length', 0)), 4096)).decode()).items()}
        if urlparse(self.path).path.rstrip('/') == '/metoda':
            return self.reply('<p>Dziękuję za POST. PA{post_to_nie_get}</p>')
        if urlparse(self.path).path != '/login':
            return self.reply('Nie znaleziono', 404)
        try:  # celowa dziura: SQL injection w logowaniu
            row = db.execute(f"SELECT login FROM uzytkownicy WHERE login = '{form.get('login', '')}' AND haslo = '{form.get('haslo', '')}'").fetchone()
        except sqlite3.Error as e:
            return self.reply(f'Błąd SQL: {e}', 500)
        if row:
            return self.reply('<p>Zalogowano jako ' + row[0] + '. PA{logowanie_bez_hasla}</p>')
        self.reply('<p>Zły login lub hasło</p>', 401)


ThreadingHTTPServer(('0.0.0.0', 8000), Handler).serve_forever()
