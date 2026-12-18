#!/usr/bin/env python3
# Twoja kopia sklepu firmy. Działa na porcie 8001. Po każdej zmianie w pliku uruchom: sklep-start
import secrets
import socketserver
import sqlite3
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

db = sqlite3.connect(':memory:', check_same_thread=False)
db.execute('CREATE TABLE uzytkownicy(login TEXT, haslo TEXT)')
db.execute('INSERT INTO uzytkownicy VALUES(?, ?)', ('admin', secrets.token_hex(12)))
db.executemany('INSERT INTO uzytkownicy VALUES(?, ?)', [('jan', 'Lato2026'), ("o'neil", 'Zima2026')])

FORMULARZ = '''<h2>Logowanie</h2>
<form method="post">Login <input name="login"> Hasło <input name="haslo" type="password"><button>Zaloguj</button></form>'''


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, body, code=200):
        data = body.encode()
        self.send_response(code)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if urlparse(self.path).path == '/login':
            return self.reply(FORMULARZ)
        self.reply('<h1>Sklep Kowalski</h1><p><a href="/login">Logowanie</a></p>')

    def do_POST(self):
        dlugosc = min(int(self.headers.get('Content-Length', 0)), 4096)
        dane = {k: v[0] for k, v in parse_qs(self.rfile.read(dlugosc).decode()).items()}
        if urlparse(self.path).path != '/login':
            return self.reply('<p>Nie znaleziono</p>', 404)
        login = dane.get('login', '')
        haslo = dane.get('haslo', '')
        zapytanie = f"SELECT login FROM uzytkownicy WHERE login = '{login}' AND haslo = '{haslo}'"
        try:
            row = db.execute(zapytanie).fetchone()
        except sqlite3.Error as e:
            return self.reply(f'<p>Błąd SQL: {e}</p>', 500)
        if not row:
            return self.reply('<p>Zły login lub hasło</p>', 401)
        flaga = ' PA{lata_najpierw_dziura}' if row[0] == 'admin' else ''
        self.reply(f'<p>Zalogowano jako {row[0]}.{flaga}</p>')


class Serwer(ThreadingHTTPServer):
    def server_bind(self):
        # Bez getfqdn(): w laboratorium nie ma DNS i zwykły start czekałby 10 sekund.
        socketserver.TCPServer.server_bind(self)
        self.server_name = 'sklep'
        self.server_port = self.server_address[1]


Serwer(('0.0.0.0', 8001), Handler).serve_forever()
