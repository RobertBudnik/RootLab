#!/usr/bin/env python3
# Serwer poczty laboratorium (SMTP 25, POP3 110) dla domeny firma.lab. Tylko poczta lokalna, bez przekazywania dalej.
import os
import socketserver
import threading
import time
from email.utils import formatdate

DOMAIN = 'firma.lab'
BOX = '/var/lib/pa-poczta'
USERS = {'kursant': 'kursant', 'admin': None, 'biuro': None, 'flagi': None}
lock = threading.Lock()
# Flagi poza f-stringami: Lima czyta dołączane pliki jak szablony i nie lubi podwójnych klamer.
FLAGA_ODPOWIEDZ = 'PA{wyslales_list_recznie}'
FLAGA_NAGLOWEK = 'PA{naglowki_tez_sa_listem}'


def deliver(user, text):
    d = os.path.join(BOX, user)
    os.makedirs(d, exist_ok=True)
    with lock:
        n = len(os.listdir(d)) + 1
        with open(os.path.join(d, f'{n:04d}.eml'), 'w', encoding='utf-8') as f:
            f.write(text.replace('\r\n', '\n'))


def mailbox(user):
    d = os.path.join(BOX, user)
    if not os.path.isdir(d):
        return []
    out = []
    for name in sorted(os.listdir(d)):
        with open(os.path.join(d, name), encoding='utf-8') as f:
            out.append(f.read().replace('\n', '\r\n'))
    return out


def local(addr):
    addr = addr.strip().strip('<>').lower()
    if '@' not in addr:
        return None
    user, dom = addr.rsplit('@', 1)
    return user if dom == DOMAIN and user in USERS else ('' if dom == DOMAIN else None)


class Line(socketserver.StreamRequestHandler):
    timeout = 300

    def send(self, s):
        self.wfile.write((s + '\r\n').encode())

    def lines(self):
        while True:
            raw = self.rfile.readline(4096)
            if not raw:
                return
            yield raw.decode('utf-8', 'replace').rstrip('\r\n')


class SMTP(Line):
    def handle(self):
        self.send(f'220 poczta.{DOMAIN} ESMTP KowalskiMail 2.1')
        sender, rcpts, helo = None, [], None
        it = self.lines()
        for line in it:
            cmd, _, arg = line.partition(' ')
            cmd = cmd.upper()
            if cmd in ('HELO', 'EHLO'):
                helo = arg or '?'
                if cmd == 'EHLO':
                    self.send(f'250-poczta.{DOMAIN} witaj {helo}')
                    self.send('250-VRFY')
                    self.send('250 HELP')
                else:
                    self.send(f'250 poczta.{DOMAIN} witaj {helo}')
            elif cmd == 'VRFY':
                u = arg.strip().split('@')[0].lower()
                self.send(f'252 {u}@{DOMAIN}' if u in USERS else '550 Nie ma takiego konta')
            elif cmd == 'MAIL' and arg.upper().startswith('FROM:'):
                if not helo:
                    self.send('503 Najpierw HELO')
                    continue
                sender, rcpts = arg[5:].strip().strip('<>'), []
                self.send('250 OK')
            elif cmd == 'RCPT' and arg.upper().startswith('TO:'):
                if sender is None:
                    self.send('503 Najpierw MAIL FROM')
                    continue
                u = local(arg[3:])
                if u is None:
                    self.send('554 Przekazywanie poczty poza firma.lab zabronione')
                elif u == '':
                    self.send('550 Nie ma takiego konta')
                else:
                    rcpts.append(u)
                    self.send('250 OK')
            elif cmd == 'DATA':
                if not rcpts:
                    self.send('503 Najpierw RCPT TO')
                    continue
                self.send('354 Pisz list, zakończ linią z samą kropką')
                body = []
                for l in it:
                    if l == '.':
                        break
                    body.append(l[1:] if l.startswith('..') else l)
                head = f'Received: from {helo} ({self.client_address[0]}) by poczta.{DOMAIN}; {formatdate(localtime=True)}\n' \
                       f'Return-Path: <{sender}>\n'
                text = head + '\n'.join(body) + '\n'
                for u in rcpts:
                    deliver(u, text)
                    if u == 'flagi' and local(sender) == 'kursant':
                        deliver('kursant', f'From: Automat flag <flagi@{DOMAIN}>\nTo: <{sender}>\nSubject: Odp: list dotarl\n'
                                f'Date: {formatdate(localtime=True)}\n\nDotarl Twoj list wyslany recznie. {FLAGA_ODPOWIEDZ}\n')
                self.send('250 OK, list przyjęty')
                sender, rcpts = None, []
            elif cmd == 'RSET':
                sender, rcpts = None, []
                self.send('250 OK')
            elif cmd == 'NOOP':
                self.send('250 OK')
            elif cmd == 'HELP':
                self.send('214 HELO EHLO MAIL RCPT DATA VRFY RSET NOOP QUIT')
            elif cmd == 'QUIT':
                self.send('221 Do widzenia')
                return
            else:
                self.send('500 Nieznane polecenie')


class POP3(Line):
    def handle(self):
        self.send('+OK KowalskiMail POP3 gotowy')
        user, ok, msgs, deleted = None, False, [], set()
        for line in self.lines():
            cmd, _, arg = line.partition(' ')
            cmd = cmd.upper()
            if cmd == 'USER':
                user, ok = arg.strip().lower(), False
                self.send('+OK podaj hasło')
            elif cmd == 'PASS':
                if user and USERS.get(user) and USERS[user] == arg.strip():
                    ok, msgs = True, mailbox(user)
                    self.send(f'+OK zalogowano, listów: {len(msgs)}')
                else:
                    time.sleep(1)
                    self.send('-ERR złe konto lub hasło')
            elif cmd == 'QUIT':
                self.send('+OK Do widzenia')
                return
            elif not ok:
                self.send('-ERR najpierw USER i PASS')
            elif cmd == 'STAT':
                live = [m for i, m in enumerate(msgs, 1) if i not in deleted]
                self.send(f'+OK {len(live)} {sum(len(m) for m in live)}')
            elif cmd == 'LIST':
                self.send(f'+OK listów: {len(msgs) - len(deleted)}')
                for i, m in enumerate(msgs, 1):
                    if i not in deleted:
                        self.send(f'{i} {len(m)}')
                self.send('.')
            elif cmd in ('RETR', 'TOP'):
                try:
                    i = int(arg.split()[0])
                    m = msgs[i - 1]
                    assert i not in deleted
                except (ValueError, IndexError, AssertionError):
                    self.send('-ERR nie ma takiego listu')
                    continue
                if cmd == 'TOP':
                    m = m.split('\r\n\r\n', 1)[0] + '\r\n'
                self.send(f'+OK {len(m)} bajtów')
                for l in m.rstrip('\r\n').split('\r\n'):
                    self.send('.' + l if l.startswith('.') else l)
                self.send('.')
            elif cmd == 'DELE':
                # Kasowanie tylko na czas sesji: przygotowane listy mają zostać dla kolejnych prób.
                try:
                    deleted.add(int(arg))
                    self.send('+OK oznaczony do usunięcia (laboratorium: wróci przy następnym logowaniu)')
                except ValueError:
                    self.send('-ERR podaj numer')
            elif cmd == 'NOOP':
                self.send('+OK')
            else:
                self.send('-ERR nieznane polecenie')


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def seed():
    if os.path.isdir(os.path.join(BOX, 'kursant')):
        return
    deliver('kursant', f'''Received: from admin.firma.lab (10.20.30.5) by poczta.{DOMAIN}; Mon, 7 Dec 2026 08:00:12 +0100
Return-Path: <admin@{DOMAIN}>
From: Administrator <admin@{DOMAIN}>
To: kursant@{DOMAIN}
Subject: Witaj w poczcie firmowej
Date: Mon, 7 Dec 2026 08:00:12 +0100
X-Flaga: {FLAGA_NAGLOWEK}

Czesc! To Twoja skrzynka. Kazdy list ma naglowki (u gory) i tresc (po pustej linii).
''')
    deliver('kursant', f'''Received: from biuro.firma.lab (10.20.30.7) by poczta.{DOMAIN}; Tue, 8 Dec 2026 10:15:40 +0100
Return-Path: <biuro@{DOMAIN}>
From: Biuro <biuro@{DOMAIN}>
To: kursant@{DOMAIN}
Subject: Spotkanie w czwartek
Date: Tue, 8 Dec 2026 10:15:40 +0100

Spotkanie zespolu w czwartek o 10:00 w sali Orzel.
''')
    deliver('kursant', f'''Received: from mail.tani-hosting.example (mail.tani-hosting.example [198.51.100.99]) by poczta.{DOMAIN}; Wed, 9 Dec 2026 03:12:09 +0100
Return-Path: <noreply-4471@tani-hosting.example>
From: "Dzial IT Firmy Kowalski" <it@{DOMAIN}>
Reply-To: <pomoc-it@kowalski-wsparcie.example>
To: kursant@{DOMAIN}
Subject: PILNE: Twoje haslo wygasa dzisiaj
Date: Wed, 9 Dec 2026 03:12:09 +0100

Twoje haslo wygasa za 2 godziny. Odpowiedz na ten list, podajac obecne haslo, a przedluzymy konto.
''')


if __name__ == '__main__':
    seed()
    for port, handler in ((25, SMTP), (110, POP3)):
        threading.Thread(target=Server(('0.0.0.0', port), handler).serve_forever, daemon=True).start()
    threading.Event().wait()
